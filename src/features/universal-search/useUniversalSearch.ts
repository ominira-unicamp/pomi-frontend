import { useCallback, useEffect, useState } from 'react'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import {
  appApiUrl,
  dataApiUrl,
  loadSearchCategory,
  privateCategories,
} from './data'
import {
  indexDocuments,
  normalizeSearch,
  searchCategories,
  searchDocuments,
} from './model'
import type { SearchCategory } from './model'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { useUserContext } from '@/features/identity'
import { pomiSdk } from '@/api/client'

export function useDebouncedSearch(value: string) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), 300)
    return () => window.clearTimeout(timer)
  }, [value])
  return normalizeSearch(value).length < 2 ? value : debounced
}
export function useSearchInvalidation() {
  const client = useQueryClient()
  useEffect(
    () =>
      client.getQueryCache().subscribe((event) => {
        if (
          event.type !== 'updated' ||
          event.query.queryKey.includes('universal-search')
        )
          return
        const manualPlanningUpdate =
          event.action.type === 'success' &&
          event.action.manual &&
          event.query.queryKey[0] === 'private' &&
          event.query.queryKey.some(
            (part: unknown) =>
              part === 'curricula' ||
              part === 'semester-plannings' ||
              part === 'course-attempts',
          )
        if (event.action.type !== 'invalidate' && !manualPlanningUpdate) return
        void client.invalidateQueries({
          predicate: (query) => query.queryKey.includes('universal-search'),
        })
      }),
    [client],
  )
}
export function useUniversalSearch(query: string, active: boolean) {
  const auth = useOptionalAuth()
  const { userId: currentId, userQuery } = useUserContext()
  const userId = auth.isAuthenticated ? (currentId ?? undefined) : undefined
  const term = normalizeSearch(query)
  const valid = term.length >= 2 && query.length <= 120
  const [peoplePageState, setPeoplePageState] = useState({ term: '', count: 1 })
  const peoplePages = peoplePageState.term === term ? peoplePageState.count : 1
  useEffect(() => {
    setPeoplePageState({ term, count: 1 })
  }, [term])
  const select = useCallback(
    (data: {
      documents: ReturnType<typeof indexDocuments>
      total?: number
    }) => ({
      items: searchDocuments(data.documents, term),
      total: data.total,
    }),
    [term],
  )
  const descriptors: Array<{ key: SearchCategory; page: number }> = []
  for (const [key] of searchCategories) {
    if (key === 'people') {
      for (let page = 1; page <= peoplePages; page++)
        descriptors.push({ key, page })
    } else descriptors.push({ key, page: 1 })
  }
  const queries = useQueries({
    queries: descriptors.map(({ key, page }) => {
      const isPrivate = privateCategories.has(key)
      const allowed = !isPrivate || typeof userId === 'number'
      return {
        queryKey: [
          isPrivate ? 'private' : 'public',
          ...(isPrivate ? [auth.sessionSubject, userId] : []),
          'universal-search',
          dataApiUrl,
          appApiUrl,
          key,
          ...(key === 'people' ? [term, page] : []),
        ],
        enabled: active && valid && allowed,
        staleTime: isPrivate ? 30_000 : 60_000,
        gcTime: isPrivate ? 0 : 5 * 60_000,
        retry: false,
        queryFn: async ({ signal }: { signal: AbortSignal }) => {
          if (key === 'people') {
            const result = await pomiSdk.app.userPeople.list(
              userId!,
              {
                query: term,
                page,
                pageSize: 20,
              },
              { signal, getAccessToken: auth.getAccessToken },
            )
            return {
              documents: indexDocuments(
                result.data.map((person) => ({
                  category: 'people' as const,
                  id: person.publicId,
                  title: person.displayName,
                  fields: [{ name: person.displayName, code: person.publicId }],
                })),
              ),
              total: result.total,
            }
          }
          const documents = await loadSearchCategory(key, {
            userId,
            signal,
            getAccessToken: auth.getAccessToken,
          })
          return { documents }
        },
        select,
      }
    }),
  })
  const groups = searchCategories.map(([key, label]) => {
    const matching = descriptors
      .map((descriptor, index) => ({ ...descriptor, source: queries[index] }))
      .filter((item) => item.key === key)
    const source = matching[0].source
    const allowed = !privateCategories.has(key) || typeof userId === 'number'
    const items = matching
      .flatMap((item) => item.source.data?.items ?? [])
      .sort(
        (a, b) =>
          a.rank - b.rank ||
          a.title.localeCompare(b.title, 'pt-BR') ||
          a.id.localeCompare(b.id),
      )
    return {
      key,
      label,
      allowed,
      items: allowed ? items : [],
      total: allowed
        ? (source.data?.total ?? source.data?.items.length ?? 0)
        : 0,
      pending: allowed && source.isPending,
      loadingMore:
        allowed && matching.slice(1).some((item) => item.source.isPending),
      error: allowed && matching.some((item) => item.source.isError),
      refreshing: matching.some((item) => item.source.isFetching),
      retry: () =>
        void Promise.all(
          matching
            .filter((item) => item.source.isError)
            .map((item) => item.source.refetch()),
        ),
      loadMore:
        key === 'people'
          ? () =>
              setPeoplePageState((current) => ({
                term,
                count: current.term === term ? current.count + 1 : 2,
              }))
          : undefined,
    }
  })
  return {
    groups,
    valid,
    authenticated: auth.isAuthenticated,
    identityPending: auth.isAuthenticated && userQuery.isPending,
    identityError: auth.isAuthenticated && userQuery.isError,
    retryIdentity: () => void userQuery.refetch(),
  }
}
