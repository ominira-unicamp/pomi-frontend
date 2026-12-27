import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import {
  publicGroupEventInterestCountsQueryOptions,
  publicGroupFollowerCountsQueryOptions,
} from './communityQueries'
import {
  interactionBatches,
  invalidateCommunityVisibility,
  reconcilePublicInteractionCount,
  useGroupInteractions,
} from './interactionQueries'

const mocks = vi.hoisted(() => ({
  followerCounts: vi.fn(),
  interestCounts: vi.fn(),
  followStates: vi.fn(),
  auth: {
    isAuthenticated: false,
    sessionSubject: null as string | null,
    getAccessToken: vi.fn(),
  },
  userId: undefined as number | undefined,
}))
vi.mock('./data/groupApi', () => ({ groupApi: mocks }))
vi.mock('@/auth/AuthProvider', () => ({ useOptionalAuth: () => mocks.auth }))
vi.mock('@/features/identity', () => ({
  useUserContext: () => ({ userId: mocks.userId }),
}))
const client = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } })
beforeEach(() => {
  vi.clearAllMocks()
  mocks.auth.isAuthenticated = false
  mocks.auth.sessionSubject = null
  mocks.userId = undefined
  mocks.followerCounts.mockImplementation((ids: Array<number>) =>
    Promise.resolve({
      data: ids.map((groupId) => ({ groupId, followerCount: 0 })),
    }),
  )
  mocks.interestCounts.mockResolvedValue({
    data: [{ eventId: 1, interestCount: 7 }],
  })
  mocks.followStates.mockResolvedValue({ followingGroupIds: [1] })
})
it('normalizes and partitions IDs into bounded batches without one request per card', () => {
  const batches = interactionBatches([
    ...Array.from({ length: 205 }, (_, i) => 205 - i),
    1,
    0,
    -1,
  ])
  expect(batches.map((batch) => batch.length)).toEqual([100, 100, 5])
  expect(batches[0][0]).toBe(1)
})
it('visitor receives exact zero counts in three batches with no private state requests', async () => {
  function List() {
    const state = useGroupInteractions(
      Array.from({ length: 205 }, (_, i) => i + 1),
    )
    return (
      <p>{state(1).countStatus === 'ready' ? state(1).count : 'loading'}</p>
    )
  }
  const queryClient = client()
  render(
    <QueryClientProvider client={queryClient}>
      <List />
    </QueryClientProvider>,
  )
  await screen.findByText('0')
  expect(mocks.followerCounts).toHaveBeenCalledTimes(3)
  expect(mocks.followStates).not.toHaveBeenCalled()
  expect(
    queryClient
      .getQueryCache()
      .findAll({ queryKey: ['public'] })
      .every((query) => !query.queryKey.includes('person')),
  ).toBe(true)
})
it('uses one private batch per visible set and never equates a failed private read to false', async () => {
  mocks.auth.isAuthenticated = true
  mocks.auth.sessionSubject = 'person'
  mocks.userId = 7
  mocks.followStates.mockRejectedValue(new Error('offline'))
  function List() {
    const state = useGroupInteractions([1, 2])
    return (
      <p>
        {state(1).stateError ? `error:${String(state(1).active)}` : 'loading'}
      </p>
    )
  }
  render(
    <QueryClientProvider client={client()}>
      <List />
    </QueryClientProvider>,
  )
  await screen.findByText('error:undefined')
  expect(mocks.followStates).toHaveBeenCalledTimes(1)
})
it('reconciles overlapping batches and detail from server count without changing description or other timestamps', async () => {
  const q = client()
  const list = publicGroupFollowerCountsQueryOptions([2, 1])
  const detail = publicGroupFollowerCountsQueryOptions([1])
  const untouched = publicGroupFollowerCountsQueryOptions([3])
  const timestamp = Date.now() - 10000
  q.setQueryData(
    list.queryKey,
    {
      data: [
        { groupId: 1, followerCount: 2 },
        { groupId: 2, followerCount: 4 },
      ],
    },
    { updatedAt: timestamp },
  )
  q.setQueryData(detail.queryKey, { data: [{ groupId: 1, followerCount: 2 }] })
  q.setQueryData(untouched.queryKey, {
    data: [{ groupId: 3, followerCount: 9 }],
  })
  q.setQueryData(['public', 'groups', 1], { name: 'Descrição' })
  mocks.followerCounts.mockResolvedValue({
    data: [{ groupId: 1, followerCount: 7 }],
  })
  await reconcilePublicInteractionCount(q, 'group', 1)
  expect(q.getQueryData(list.queryKey)).toEqual({
    data: [
      { groupId: 1, followerCount: 7 },
      { groupId: 2, followerCount: 4 },
    ],
  })
  expect(q.getQueryData(detail.queryKey)).toEqual({
    data: [{ groupId: 1, followerCount: 7 }],
  })
  expect(q.getQueryState(list.queryKey)?.dataUpdatedAt).toBe(timestamp)
  expect(q.getQueryState(untouched.queryKey)?.isInvalidated).toBe(false)
  expect(q.getQueryState(['public', 'groups', 1])?.isInvalidated).toBe(false)
  expect(mocks.followerCounts.mock.calls[0][0]).toEqual([1])
})
it('does not replace a failed aggregate read with zero or undo a committed interaction', async () => {
  const q = client()
  const options = publicGroupEventInterestCountsQueryOptions([1])
  q.setQueryData(options.queryKey, { data: [{ eventId: 1, interestCount: 3 }] })
  mocks.interestCounts.mockRejectedValue(new Error('offline'))
  await expect(reconcilePublicInteractionCount(q, 'event', 1)).rejects.toThrow(
    'offline',
  )
  expect(q.getQueryData(options.queryKey)).toEqual({
    data: [{ eventId: 1, interestCount: 3 }],
  })
})
it('cancels stale in-flight count reads so their later result cannot overwrite reconciliation', async () => {
  const q = client()
  const list = publicGroupFollowerCountsQueryOptions([1, 2])
  q.setQueryData(list.queryKey, { data: [{ groupId: 1, followerCount: 2 }] })
  let resolveOld!: (value: {
    data: Array<{ groupId: number; followerCount: number }>
  }) => void
  mocks.followerCounts
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve
        }),
    )
    .mockResolvedValue({ data: [{ groupId: 1, followerCount: 7 }] })
  const old = q.fetchQuery({ ...list, staleTime: 0 }).catch(() => undefined)
  await waitFor(() => expect(resolveOld).toBeTypeOf('function'))
  await reconcilePublicInteractionCount(q, 'group', 1)
  resolveOld({ data: [{ groupId: 1, followerCount: 2 }] })
  await old
  expect(q.getQueryData(list.queryKey)).toEqual({
    data: [{ groupId: 1, followerCount: 7 }],
  })
})
it('hidden omission removes an aggregate and invalidates only its description', async () => {
  const q = client()
  const list = publicGroupFollowerCountsQueryOptions([1, 2])
  q.setQueryData(list.queryKey, {
    data: [
      { groupId: 1, followerCount: 1 },
      { groupId: 2, followerCount: 2 },
    ],
  })
  q.setQueryData(['public', 'groups', 1], { id: 1 })
  mocks.followerCounts.mockResolvedValue({ data: [] })
  await reconcilePublicInteractionCount(q, 'group', 1)
  expect(q.getQueryData(list.queryKey)).toEqual({
    data: [{ groupId: 2, followerCount: 2 }],
  })
  expect(q.getQueryState(['public', 'groups', 1])?.isInvalidated).toBe(true)
})
it('archive removes cached counts for the group and its already-loaded events without loading a catalogue', async () => {
  const q = client()
  q.setQueryData(
    ['public', 'group-events'],
    [{ id: 11, groupId: 1, startsAt: '2027-01-01' }],
  )
  const groups = publicGroupFollowerCountsQueryOptions([1, 2])
  const events = publicGroupEventInterestCountsQueryOptions([11, 12])
  q.setQueryData(groups.queryKey, {
    data: [
      { groupId: 1, followerCount: 5 },
      { groupId: 2, followerCount: 8 },
    ],
  })
  q.setQueryData(events.queryKey, {
    data: [
      { eventId: 11, interestCount: 3 },
      { eventId: 12, interestCount: 9 },
    ],
  })
  await invalidateCommunityVisibility(q, { groupId: 1 })
  expect(q.getQueryData(groups.queryKey)).toEqual({
    data: [{ groupId: 2, followerCount: 8 }],
  })
  expect(q.getQueryData(events.queryKey)).toEqual({
    data: [{ eventId: 12, interestCount: 9 }],
  })
  expect(mocks.followerCounts).not.toHaveBeenCalled()
  expect(mocks.interestCounts).not.toHaveBeenCalled()
})
