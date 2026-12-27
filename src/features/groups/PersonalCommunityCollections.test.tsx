import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import {
  FollowedGroupsSection,
  InterestedEventsSection,
  PersonalEventFallback,
} from './PersonalCommunityCollections'
import type { ReactNode } from 'react'

const mocks = vi.hoisted(() => ({
  followedGroups: vi.fn(),
  interestedEvents: vi.fn(),
  followerCounts: vi.fn(),
  interestCounts: vi.fn(),
  unfollow: vi.fn(),
  removeInterest: vi.fn(),
  followStates: vi.fn(),
  interestStates: vi.fn(),
  auth: {
    initialized: true,
    isAuthenticated: true,
    sessionSubject: 'person',
    getAccessToken: vi.fn(),
    login: vi.fn(),
  },
}))
vi.mock('./data/groupApi', () => ({ groupApi: mocks }))
vi.mock('@/auth/AuthProvider', () => ({ useOptionalAuth: () => mocks.auth }))
vi.mock('@/features/identity', () => ({
  useUserContext: () => ({ userId: 7, userQuery: {} }),
  UserIdentityState: () => <p>Identidade</p>,
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))
const page = (data: Array<unknown>) => ({
  data,
  total: data.length,
  quantity: data.length,
  links: { next: null },
})
function show(component: ReactNode) {
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      {component}
    </QueryClientProvider>,
  )
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.auth.isAuthenticated = true
  mocks.followedGroups.mockResolvedValue(
    page([{ groupId: 42, availability: 'unavailable', group: null }]),
  )
  mocks.interestedEvents.mockResolvedValue(
    page([
      {
        eventId: 12,
        availability: 'cancelled',
        event: {
          id: 12,
          name: 'Evento cancelado',
          startsAt: '2027-01-01T12:00:00Z',
          endsAt: null,
          location: 'Campus',
          group: { id: 42, name: 'Grupo' },
          status: 'CANCELLED',
        },
      },
    ]),
  )
  mocks.followerCounts.mockResolvedValue({ data: [] })
  mocks.interestCounts.mockResolvedValue({ data: [] })
  mocks.followStates.mockResolvedValue({ followingGroupIds: [] })
  mocks.interestStates.mockResolvedValue({ interestedEventIds: [] })
  mocks.unfollow.mockResolvedValue(undefined)
  mocks.removeInterest.mockResolvedValue(undefined)
})
it('allows removing an unavailable followed group without showing hidden content or aggregate', async () => {
  show(<FollowedGroupsSection />)
  await screen.findByText('Grupo indisponível')
  fireEvent.click(screen.getByRole('button', { name: 'Deixar de seguir' }))
  await waitFor(() =>
    expect(mocks.unfollow).toHaveBeenCalledWith(
      7,
      42,
      mocks.auth.getAccessToken,
    ),
  )
  expect(screen.queryByText(/seguidores/)).toBeNull()
  expect(mocks.followedGroups.mock.calls[0][1]).toBe(1)
})
it('cancelled personal interests remain removable without requesting or showing an aggregate', async () => {
  show(<InterestedEventsSection period="unavailable" />)
  await screen.findByText('Evento cancelado')
  expect(mocks.interestedEvents.mock.calls[0][1]).toEqual({
    period: 'unavailable',
    page: 1,
    pageSize: 20,
  })
  expect(mocks.interestCounts).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Remover interesse' }))
  await waitFor(() =>
    expect(mocks.removeInterest).toHaveBeenCalledWith(
      7,
      12,
      mocks.auth.getAccessToken,
    ),
  )
  expect(screen.queryByText(/pessoas interessadas/)).toBeNull()
})
it('detail fallback reads only a prior personal relation and preserves public unavailability', async () => {
  show(<PersonalEventFallback eventId={12} />)
  await screen.findByText('Evento cancelado')
  expect(mocks.interestedEvents.mock.calls[0][1]).toEqual({
    filter: { eventId: 12 },
  })
  expect(screen.getByText(/Este evento foi cancelado/)).toBeTruthy()
  expect(mocks.interestCounts).not.toHaveBeenCalled()
})
