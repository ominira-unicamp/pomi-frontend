import { queryOptions } from '@tanstack/react-query'
import { groupApi } from './data/groupApi'

export const publicEventsQueryOptions = () =>
  queryOptions({
    queryKey: ['public', 'group-events'],
    queryFn: groupApi.listEvents,
    staleTime: 60_000,
  })

export const groupInvitationsQueryOptions = (
  sessionSubject: string,
  userId: number | null | undefined,
  token: () => Promise<string>,
) =>
  queryOptions({
    queryKey: [
      'private',
      sessionSubject,
      'user',
      userId,
      'groups',
      'invitations',
    ],
    queryFn: () => groupApi.invitations(userId!, token),
    enabled: Boolean(userId),
    retry: false,
  })

export const groupMembershipsQueryOptions = (
  sessionSubject: string,
  userId: number | null | undefined,
  token: () => Promise<string>,
) =>
  queryOptions({
    queryKey: [
      'private',
      sessionSubject,
      'user',
      userId,
      'groups',
      'memberships',
    ],
    queryFn: () => groupApi.ownMemberships(userId!, token),
    enabled: Boolean(userId),
    retry: false,
  })

export const normalizedInteractionIds = (ids: ReadonlyArray<number>) =>
  [...new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0))].sort(
    (a, b) => a - b,
  )

export const publicGroupFollowerCountsQueryOptions = (
  ids: ReadonlyArray<number>,
) => {
  const normalized = normalizedInteractionIds(ids)
  return queryOptions({
    queryKey: ['public', 'group-follower-counts', normalized] as const,
    queryFn: ({ signal }) => groupApi.followerCounts(normalized, signal),
    enabled: normalized.length > 0,
    staleTime: 30_000,
    retry: false,
  })
}

export const publicGroupEventInterestCountsQueryOptions = (
  ids: ReadonlyArray<number>,
) => {
  const normalized = normalizedInteractionIds(ids)
  return queryOptions({
    queryKey: ['public', 'group-event-interest-counts', normalized] as const,
    queryFn: ({ signal }) => groupApi.interestCounts(normalized, signal),
    enabled: normalized.length > 0,
    staleTime: 30_000,
    retry: false,
  })
}
