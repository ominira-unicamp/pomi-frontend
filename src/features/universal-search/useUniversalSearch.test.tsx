import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSearchInvalidation, useUniversalSearch } from './useUniversalSearch'
import { indexDocuments } from './model'
import type { ReactNode } from 'react'

const state = vi.hoisted(() => ({
  authenticated: false,
  subject: 'a',
  userId: 7,
  fail: '',
  requests: [] as Array<string>,
  peoplePages: [] as Array<number>,
}))
vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({
    isAuthenticated: state.authenticated,
    sessionSubject: state.subject,
    getAccessToken: () => Promise.resolve('token'),
  }),
}))
vi.mock('@/features/identity', () => ({
  useUserContext: () => ({
    userId: state.userId,
    userQuery: { isPending: false, isError: false, refetch: vi.fn() },
  }),
}))
vi.mock('./data', async () => {
  const { indexDocuments: index } = await import('./model')
  return {
    privateCategories: new Set(['people', 'curricula', 'plans', 'history']),
    appApiUrl: 'app',
    dataApiUrl: 'data',
    loadSearchCategory: vi.fn((category: string) => {
      state.requests.push(category)
      if (category === state.fail) return Promise.reject(new Error('offline'))
      return Promise.resolve(
        index([
          {
            id: `${state.userId}`,
            category: category as 'courses',
            title: 'Cálculo',
            code: 'MA111',
            fields: [{ name: 'Cálculo', code: 'MA111' }],
          },
        ]),
      )
    }),
  }
})
vi.mock('@/api/client', () => ({
  pomiSdk: {
    app: {
      userPeople: {
        list: (_userId: number, input: { page?: number }) => {
          const page = input.page ?? 1
          state.peoplePages.push(page)
          return Promise.resolve({
            data: [{ publicId: `person-${page}`, displayName: `Alan ${page}` }],
            total: 21,
          })
        },
      },
    },
  },
}))
function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return { client, wrapper }
}
beforeEach(() => {
  state.authenticated = false
  state.subject = 'a'
  state.userId = 7
  state.fail = ''
  state.requests = []
  state.peoplePages = []
})
describe('universal search sources', () => {
  it('does not load collections before a valid active query', async () => {
    const { wrapper } = setup()
    const { rerender } = renderHook(
      ({ query, active }) => useUniversalSearch(query, active),
      { wrapper, initialProps: { query: '', active: true } },
    )
    expect(state.requests).toEqual([])
    rerender({ query: 'MA111', active: false })
    expect(state.requests).toEqual([])
    rerender({ query: 'MA111', active: true })
    await waitFor(() => expect(state.requests).toContain('courses'))
    expect(state.requests).not.toContain('curricula')
  })
  it('preserves other results when a category fails and retries it independently', async () => {
    state.fail = 'events'
    const { wrapper } = setup()
    const { result } = renderHook(() => useUniversalSearch('calculo', true), {
      wrapper,
    })
    await waitFor(() =>
      expect(
        result.current.groups.find((group) => group.key === 'events')?.error,
      ).toBe(true),
    )
    expect(
      result.current.groups.find((group) => group.key === 'courses')?.items,
    ).toHaveLength(1)
    state.fail = ''
    act(() =>
      result.current.groups.find((group) => group.key === 'events')?.retry(),
    )
    await waitFor(() =>
      expect(
        result.current.groups.find((group) => group.key === 'events')?.items,
      ).toHaveLength(1),
    )
  })
  it('loads more people pages only when the user requests them', async () => {
    state.authenticated = true
    const { wrapper } = setup()
    const { result } = renderHook(() => useUniversalSearch('alan', true), {
      wrapper,
    })
    const people = () =>
      result.current.groups.find((group) => group.key === 'people')!
    await waitFor(() => expect(people().items).toHaveLength(1))
    expect(state.peoplePages).toEqual([1])
    act(() => people().loadMore?.())
    await waitFor(() => expect(people().items).toHaveLength(2))
    expect(state.peoplePages).toEqual([1, 2])
  })
  it('hides personal results immediately on logout and separates another account', async () => {
    state.authenticated = true
    const { wrapper } = setup()
    const { result, rerender } = renderHook(
      () => useUniversalSearch('calculo', true),
      { wrapper },
    )
    await waitFor(() =>
      expect(
        result.current.groups.find((group) => group.key === 'curricula')
          ?.items[0]?.id,
      ).toBe('7'),
    )
    state.authenticated = false
    rerender()
    expect(
      result.current.groups.find((group) => group.key === 'curricula')?.items,
    ).toEqual([])
    state.authenticated = true
    state.subject = 'b'
    state.userId = 8
    rerender()
    expect(
      result.current.groups.find((group) => group.key === 'curricula')?.items,
    ).toEqual([])
    await waitFor(() =>
      expect(
        result.current.groups.find((group) => group.key === 'curricula')
          ?.items[0]?.id,
      ).toBe('8'),
    )
  })
  it('invalidates saved-plan documents after autosave updates the domain cache', () => {
    const { client, wrapper } = setup()
    const key = ['private', 'a', 7, 'universal-search', 'curricula']
    client.setQueryData(key, indexDocuments([]))
    renderHook(() => useSearchInvalidation(), { wrapper })
    act(() =>
      client.setQueryData(['private', 'a', 'user', 7, 'curricula', 1], {
        name: 'Novo nome',
      }),
    )
    expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  })
  it('invalidates search sources after existing domain invalidations without a loop', async () => {
    const { client, wrapper } = setup()
    const key = ['public', 'universal-search', 'courses']
    client.setQueryData(key, indexDocuments([]))
    renderHook(() => useSearchInvalidation(), { wrapper })
    client.setQueryData(['public', 'tags'], [])
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['public', 'tags'] })
    })
    expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  })
})
