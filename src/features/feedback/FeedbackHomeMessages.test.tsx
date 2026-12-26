import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { FeedbackHomeMessages } from './FeedbackHomeMessages'
import { listUserFeedbackReports } from './feedbackReportApi'
import type { FeedbackReport } from './feedbackReportApi'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'

const state = vi.hoisted(() => ({
  userId: 7 as number | null,
  authenticated: true,
}))
vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({
    initialized: true,
    isAuthenticated: state.authenticated,
    sessionSubject: 'home-session',
    getAccessToken: () => Promise.resolve('token'),
  }),
}))
vi.mock('@/features/identity', () => ({
  useUserContext: () => ({
    userId: state.userId,
    userQuery: { data: { userId: state.userId, studentId: null } },
  }),
}))
vi.mock('./feedbackReportApi', () => ({ listUserFeedbackReports: vi.fn() }))
const message = {
  id: 1,
  sequence: 1,
  author: 'TEAM' as const,
  content: 'Mensagem que solicita uma resposta',
  requestedAction: 'REPLY' as const,
  createdAt: '2026-12-26T12:00:00Z',
  confirmedAt: null,
  emailStatus: null,
}
const report: FeedbackReport = {
  id: 1,
  kind: 'BUG',
  target: { type: 'GENERAL' },
  title: 'Problema no planejamento',
  description: 'Relato original do problema',
  status: 'OPEN',
  sourcePath: '/',
  reporterUserId: 7,
  adminMessage: null,
  createdAt: message.createdAt,
  updatedAt: message.createdAt,
  conversation: {
    latestMessage: message,
    pendingMessage: message,
    pendingAction: 'REPLY',
    pendingMessageId: 1,
    hasUserReply: false,
    lastSequence: 1,
    userReadThrough: 1,
    adminReadThrough: 0,
  },
}
function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const root = createRootRoute({ component: () => <Outlet /> })
  const home = createRoute({
    getParentRoute: () => root,
    path: '/',
    component: FeedbackHomeMessages,
  })
  const detail = createRoute({
    getParentRoute: () => root,
    path: '/minhas-solicitacoes',
    component: () => <p>Conversa aberta</p>,
  })
  const router = createRouter({
    routeTree: root.addChildren([home, detail]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { client, router }
}
beforeEach(() => {
  vi.clearAllMocks()
  state.userId = 7
  state.authenticated = true
  vi.mocked(listUserFeedbackReports).mockResolvedValue([report])
})
it('shows an already read pending message without a student and links to its conversation', async () => {
  const { router } = setup()
  await screen.findByRole('heading', { name: 'Mensagens da equipe POMI' })
  expect(screen.getByText(message.content)).toBeTruthy()
  expect(listUserFeedbackReports).toHaveBeenCalledWith(
    7,
    expect.any(Function),
    true,
  )
  fireEvent.click(screen.getByRole('link', { name: 'Abrir conversa' }))
  await screen.findByText('Conversa aberta')
  expect(router.state.location.search).toEqual({ feedback: 1 })
})
it('removes the highlight only after the pending action is resolved', async () => {
  const { client } = setup()
  await screen.findByRole('heading', { name: 'Mensagens da equipe POMI' })
  act(() =>
    client.setQueryData(privateQueryKeys.feedbackReports('home-session', 7), [
      {
        ...report,
        conversation: {
          ...report.conversation,
          pendingAction: null,
          pendingMessage: null,
          pendingMessageId: null,
        },
      },
    ]),
  )
  await waitFor(() =>
    expect(
      screen.queryByRole('heading', { name: 'Mensagens da equipe POMI' }),
    ).toBeNull(),
  )
})
it('does not request private messages for a visitor', async () => {
  state.authenticated = false
  state.userId = null
  setup()
  await act(() => Promise.resolve())
  expect(listUserFeedbackReports).not.toHaveBeenCalled()
})
