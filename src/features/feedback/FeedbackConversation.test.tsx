import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FeedbackConversation } from './FeedbackConversation'
import {
  confirmFeedbackMessage,
  getFeedbackConversation,
  markFeedbackRead,
  sendFeedbackMessage,
} from './feedbackReportApi'
import type { FeedbackMessage, FeedbackReportDetail } from './feedbackReportApi'

vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({
    sessionSubject: 'feedback-session',
    getAccessToken: () => Promise.resolve('token'),
  }),
}))
vi.mock('./feedbackReportApi', () => ({
  getFeedbackConversation: vi.fn(),
  markFeedbackRead: vi.fn(),
  sendFeedbackMessage: vi.fn(),
  confirmFeedbackMessage: vi.fn(),
}))
const team: FeedbackMessage = {
  id: 11,
  sequence: 1,
  author: 'TEAM',
  content: 'Consegue testar novamente?',
  requestedAction: 'CONFIRM',
  createdAt: '2026-12-26T10:00:00Z',
  confirmedAt: null,
  emailStatus: null,
}
const report: FeedbackReportDetail = {
  id: 1,
  kind: 'BUG',
  target: { type: 'GENERAL' },
  title: 'Falha de exemplo',
  description: 'Descrição original do problema.',
  status: 'CLOSED',
  adminMessage: 'Mensagem legada preservada',
  sourcePath: '/',
  reporterUserId: 7,
  createdAt: team.createdAt,
  updatedAt: team.createdAt,
  conversation: {
    latestMessage: team,
    pendingMessage: team,
    pendingMessageId: 11,
    pendingAction: 'CONFIRM',
    hasUserReply: false,
    lastSequence: 1,
    userReadThrough: 0,
    adminReadThrough: 0,
  },
}
function setup(userId: number | undefined = 7) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <FeedbackConversation reportId={1} userId={userId} />
    </QueryClientProvider>,
  )
}
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(getFeedbackConversation).mockResolvedValue({
    report,
    messages: [team],
  })
  vi.mocked(markFeedbackRead).mockResolvedValue(undefined)
  vi.mocked(sendFeedbackMessage).mockResolvedValue({
    ...team,
    author: 'USER',
    requestedAction: null,
  })
  vi.mocked(confirmFeedbackMessage).mockResolvedValue({
    ...team,
    confirmedAt: '2026-12-26T11:00:00Z',
  })
})
describe('feedback conversation', () => {
  it('keeps pending confirmation after reading and records explicit confirmation', async () => {
    setup()
    await screen.findByText(team.content)
    await waitFor(() =>
      expect(markFeedbackRead).toHaveBeenCalledWith(
        1,
        1,
        expect.any(Function),
        7,
      ),
    )
    expect(screen.getByRole('button', { name: 'Está tudo certo' })).toBeTruthy()
    expect(screen.getByText(report.adminMessage!)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Está tudo certo' }))
    await screen.findByText('Confirmação registrada.')
    expect(confirmFeedbackMessage).toHaveBeenCalledWith(
      7,
      1,
      11,
      expect.any(Function),
    )
    expect(sendFeedbackMessage).not.toHaveBeenCalled()
  })
  it('focuses the reply and sends it with the loaded reference', async () => {
    setup()
    await screen.findByText(team.content)
    fireEvent.click(
      screen.getByRole('button', { name: 'Ainda tenho um problema' }),
    )
    const input = screen.getByLabelText('Sua resposta')
    expect(document.activeElement).toBe(input)
    fireEvent.change(input, { target: { value: 'Ainda não funciona' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    await screen.findByText('Mensagem enviada.')
    expect(sendFeedbackMessage).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        content: 'Ainda não funciona',
        observedThrough: 1,
        submissionId: expect.any(String),
      }),
      expect.any(Function),
      7,
      'REPLY',
    )
  })
  it('preserves draft and submission identity after a failed request', async () => {
    vi.mocked(sendFeedbackMessage).mockRejectedValueOnce(new Error('offline'))
    setup()
    await screen.findByText(team.content)
    const input = screen.getByLabelText<HTMLTextAreaElement>('Sua resposta')
    fireEvent.change(input, { target: { value: 'Minha resposta' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    await screen.findByText(/Sua mensagem foi preservada/)
    expect(input.value).toBe('Minha resposta')
    const first = vi.mocked(sendFeedbackMessage).mock.calls[0][1]
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    await screen.findByText('Mensagem enviada.')
    expect(vi.mocked(sendFeedbackMessage).mock.calls[1][1]).toEqual(first)
  })
  it('offers response only when the team requires a reply', async () => {
    vi.mocked(getFeedbackConversation).mockResolvedValue({
      report: {
        ...report,
        conversation: { ...report.conversation, pendingAction: 'REPLY' },
      },
      messages: [{ ...team, requestedAction: 'REPLY' }],
    })
    setup()
    await screen.findByText('A equipe aguarda sua resposta')
    expect(screen.queryByRole('button', { name: 'Está tudo certo' })).toBeNull()
  })
})
