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
