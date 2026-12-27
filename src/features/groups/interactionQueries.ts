import { useQueries } from '@tanstack/react-query'
import {
  normalizedInteractionIds,
  publicGroupEventInterestCountsQueryOptions,
  publicGroupFollowerCountsQueryOptions,
} from './communityQueries'
import { groupApi } from './data/groupApi'
import type { Query, QueryClient } from '@tanstack/react-query'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { useUserContext } from '@/features/identity'

export type InteractionKind = 'group' | 'event'
export type InteractionState = {
  count?: number
  countStatus: 'loading' | 'error' | 'ready' | 'unavailable'
  active?: boolean
  stateError: boolean
  refresh: () => void
}
export function interactionBatches(ids: ReadonlyArray<number>) {
  const normalized = normalizedInteractionIds(ids)
  return Array.from(
    { length: Math.ceil(normalized.length / 100) },
    (_, index) => normalized.slice(index * 100, index * 100 + 100),
  )
}
const publicResource = (kind: InteractionKind) =>
  kind === 'group' ? 'group-follower-counts' : 'group-event-interest-counts'
const privateResource = (kind: InteractionKind) =>
  kind === 'group' ? 'group-follow-states' : 'event-interest-states'
export const interactionStatePrefix = (
  kind: InteractionKind,
  subject: string | null | undefined,
  userId: number | null | undefined,
) => ['private', subject, 'user', userId, privateResource(kind)] as const
export const interactionCollectionPrefix = (
  kind: InteractionKind,
  subject: string | null | undefined,
  userId: number | null | undefined,
) =>
  [
    'private',
    subject,
    'user',
    userId,
    kind === 'group' ? 'group-follows' : 'event-interests',
  ] as const

export function useGroupInteractions(
  ids: ReadonlyArray<number>,
  privateState = true,
) {
  const auth = useOptionalAuth()
  const { userId } = useUserContext()
  const batches = interactionBatches(ids)
  const counts = useQueries({
    queries: batches.map(publicGroupFollowerCountsQueryOptions),
  })
  const states = useQueries({
    queries: batches.map((batch) => ({
      queryKey: [
        ...interactionStatePrefix('group', auth.sessionSubject, userId),
        batch,
      ],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        groupApi.followStates(userId!, batch, auth.getAccessToken, signal),
      enabled: privateState && auth.isAuthenticated && Boolean(userId),
      staleTime: 30_000,
      retry: false,
    })),
  })
  return (id: number): InteractionState => {
    const index = batches.findIndex((batch) => batch.includes(id))
    const count = index < 0 ? undefined : counts.at(index)
    const state = index < 0 ? undefined : states.at(index)
    const value = count?.data?.data.find((item) => item.groupId === id)
    return {
      count: value?.followerCount,
      countStatus: count?.isError
        ? 'error'
        : count?.isPending
          ? 'loading'
          : value
            ? 'ready'
            : 'unavailable',
      active: state?.isSuccess
        ? state.data.followingGroupIds.includes(id)
        : undefined,
      stateError: Boolean(state?.isError),
      refresh: () => {
        void count?.refetch()
        if (userId) void state?.refetch()
      },
    }
  }
}
export function useEventInteractions(
  ids: ReadonlyArray<number>,
  privateState = true,
) {
  const auth = useOptionalAuth()
  const { userId } = useUserContext()
  const batches = interactionBatches(ids)
  const counts = useQueries({
    queries: batches.map(publicGroupEventInterestCountsQueryOptions),
  })
  const states = useQueries({
    queries: batches.map((batch) => ({
      queryKey: [
        ...interactionStatePrefix('event', auth.sessionSubject, userId),
        batch,
      ],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        groupApi.interestStates(userId!, batch, auth.getAccessToken, signal),
      enabled: privateState && auth.isAuthenticated && Boolean(userId),
      staleTime: 30_000,
      retry: false,
    })),
  })
  return (id: number): InteractionState => {
    const index = batches.findIndex((batch) => batch.includes(id))
    const count = index < 0 ? undefined : counts.at(index)
    const state = index < 0 ? undefined : states.at(index)
    const value = count?.data?.data.find((item) => item.eventId === id)
    return {
      count: value?.interestCount,
      countStatus: count?.isError
        ? 'error'
        : count?.isPending
          ? 'loading'
          : value
            ? 'ready'
            : 'unavailable',
      active: state?.isSuccess
        ? state.data.interestedEventIds.includes(id)
        : undefined,
      stateError: Boolean(state?.isError),
      refresh: () => {
        void count?.refetch()
        if (userId) void state?.refetch()
      },
    }
  }
}
function includesId(query: Query, id: number) {
  const ids = query.queryKey.at(-1)
  return Array.isArray(ids) && ids.includes(id)
}

export async function reconcilePublicInteractionCount(
  client: QueryClient,
  kind: InteractionKind,
  id: number,
) {
  const prefix = ['public', publicResource(kind)]
  const predicate = (query: Query) =>
    query.queryKey[0] === prefix[0] &&
    query.queryKey[1] === prefix[1] &&
    includesId(query, id)
  await client.cancelQueries({ predicate })
  await client.invalidateQueries({ predicate, refetchType: 'none' })
  if (kind === 'group') {
    const result = await client.fetchQuery({
      ...publicGroupFollowerCountsQueryOptions([id]),
      staleTime: 0,
    })
    const entry = result.data.find((item) => item.groupId === id)
    for (const query of client.getQueryCache().findAll({ predicate })) {
      const data = query.state.data as typeof result | undefined
      if (!data) continue
      client.setQueryData(
        query.queryKey,
        {
          data: [
            ...data.data.filter((item) => item.groupId !== id),
            ...(entry ? [entry] : []),
          ].sort((a, b) => a.groupId - b.groupId),
        },
        { updatedAt: query.state.dataUpdatedAt },
      )
    }
    if (!entry)
      await client.invalidateQueries({ queryKey: ['public', 'groups', id] })
  } else {
    const result = await client.fetchQuery({
      ...publicGroupEventInterestCountsQueryOptions([id]),
      staleTime: 0,
    })
    const entry = result.data.find((item) => item.eventId === id)
    for (const query of client.getQueryCache().findAll({ predicate })) {
      const data = query.state.data as typeof result | undefined
      if (!data) continue
      client.setQueryData(
        query.queryKey,
        {
          data: [
            ...data.data.filter((item) => item.eventId !== id),
            ...(entry ? [entry] : []),
          ].sort((a, b) => a.eventId - b.eventId),
        },
        { updatedAt: query.state.dataUpdatedAt },
      )
    }
    if (!entry)
      await client.invalidateQueries({
        queryKey: ['public', 'group-events', id],
      })
  }
}

export async function reconcilePrivateInteraction(
  client: QueryClient,
  kind: InteractionKind,
  id: number,
  subject: string | null | undefined,
  userId: number,
  token: () => Promise<string>,
) {
  const prefix = interactionStatePrefix(kind, subject, userId)
  const predicate = (query: Query) =>
    prefix.every((value, index) => query.queryKey[index] === value) &&
    includesId(query, id)
  await client.cancelQueries({ predicate })
  await client.invalidateQueries({ predicate, refetchType: 'none' })
  await client.invalidateQueries({
    queryKey: interactionCollectionPrefix(kind, subject, userId),
  })
  const fresh =
    kind === 'group'
      ? (await groupApi.followStates(userId, [id], token)).followingGroupIds
      : (await groupApi.interestStates(userId, [id], token)).interestedEventIds
  const active = fresh.includes(id)
  for (const query of client.getQueryCache().findAll({ predicate })) {
    const field = kind === 'group' ? 'followingGroupIds' : 'interestedEventIds'
    const previous = query.state.data as
      | Record<string, Array<number>>
      | undefined
    if (!previous) continue
    client.setQueryData(
      query.queryKey,
      {
        [field]: [
          ...previous[field].filter((value) => value !== id),
          ...(active ? [id] : []),
        ].sort((a, b) => a - b),
      },
      { updatedAt: query.state.dataUpdatedAt },
    )
  }
}

export async function invalidateCommunityVisibility(
  client: QueryClient,
  options: { groupId?: number; eventId?: number },
) {
  const eventIds = new Set<number>(options.eventId ? [options.eventId] : [])
  if (options.groupId) {
    for (const query of client.getQueryCache().getAll()) {
      const data = query.state.data
      const items: Array<unknown> = Array.isArray(data)
        ? data
        : data &&
            typeof data === 'object' &&
            'data' in data &&
            Array.isArray(data.data)
          ? data.data
          : []
      for (const item of items) {
        if (
          item &&
          typeof item === 'object' &&
          'groupId' in item &&
          item.groupId === options.groupId &&
          'startsAt' in item &&
          'id' in item &&
          typeof item.id === 'number'
        )
          eventIds.add(item.id)
      }
      if (
        data &&
        typeof data === 'object' &&
        'groupId' in data &&
        data.groupId === options.groupId &&
        'startsAt' in data &&
        'id' in data &&
        typeof data.id === 'number'
      )
        eventIds.add(data.id)
    }
  }
  const predicate = (query: Query) =>
    query.queryKey[0] === 'public' &&
    ((query.queryKey[1] === 'group-follower-counts' &&
      Boolean(options.groupId) &&
      includesId(query, options.groupId!)) ||
      (query.queryKey[1] === 'group-event-interest-counts' &&
        [...eventIds].some((id) => includesId(query, id))))
  await client.cancelQueries({ predicate })
  for (const query of client.getQueryCache().findAll({ predicate })) {
    const data = query.state.data as
      | {
          data: Array<
            | { groupId: number; followerCount: number }
            | { eventId: number; interestCount: number }
          >
        }
      | undefined
    if (!data) continue
    client.setQueryData(
      query.queryKey,
      {
        data: data.data.filter((item) =>
          'groupId' in item
            ? item.groupId !== options.groupId
            : !eventIds.has(item.eventId),
        ),
      },
      { updatedAt: query.state.dataUpdatedAt },
    )
  }
  await client.invalidateQueries({ predicate, refetchType: 'none' })
  await client.invalidateQueries({
    predicate: (query) =>
      query.queryKey[0] === 'private' &&
      (query.queryKey[4] === 'group-follows' ||
        query.queryKey[4] === 'event-interests'),
  })
}
