import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { CommunityInteraction } from './CommunityInteraction'
import type { InteractionState } from './interactionQueries'

const mocks = vi.hoisted(() => ({
  follow: vi.fn(),
  unfollow: vi.fn(),
  markInterest: vi.fn(),
  removeInterest: vi.fn(),
  reconcilePublicInteractionCount: vi.fn(),
  reconcilePrivateInteraction: vi.fn(),
  auth: {
    isAuthenticated: true,
    sessionSubject: 'person',
    getAccessToken: vi.fn(),
    login: vi.fn(),
  },
}))
vi.mock('./data/groupApi', () => ({ groupApi: mocks }))
vi.mock('./interactionQueries', () => ({
  reconcilePublicInteractionCount: mocks.reconcilePublicInteractionCount,
  reconcilePrivateInteraction: mocks.reconcilePrivateInteraction,
}))
vi.mock('@/auth/AuthProvider', () => ({ useOptionalAuth: () => mocks.auth }))
vi.mock('@/features/identity', () => ({
  useUserContext: () => ({ userId: 7 }),
}))
const state: InteractionState = {
  count: 0,
  countStatus: 'ready',
  active: false,
  stateError: false,
  refresh: vi.fn(),
}
function show(
  props: Partial<React.ComponentProps<typeof CommunityInteraction>> = {},
) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <CommunityInteraction kind="group" id={42} state={state} {...props} />
    </QueryClientProvider>,
  )
  return client
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.auth.isAuthenticated = true
  for (const name of [
    'follow',
    'unfollow',
    'markInterest',
    'removeInterest',
    'reconcilePublicInteractionCount',
    'reconcilePrivateInteraction',
  ] as const)
    mocks[name].mockReset().mockResolvedValue(undefined)
})
it('shows zero publicly and follows only after explicit action with both cache reconciliations', async () => {
  const client = show()
  expect(screen.getByText('0 seguidores')).toBeTruthy()
  expect(mocks.follow).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Seguir grupo' }))
  await screen.findByText('Você está seguindo.')
  expect(mocks.follow).toHaveBeenCalledWith(7, 42, mocks.auth.getAccessToken)
  expect(mocks.reconcilePublicInteractionCount).toHaveBeenCalledWith(
    client,
    'group',
    42,
  )
  expect(mocks.reconcilePrivateInteraction).toHaveBeenCalledWith(
    client,
    'group',
    42,
    'person',
    7,
    mocks.auth.getAccessToken,
  )
})
it('visitor sees the same count and login action without private mutation', () => {
  mocks.auth.isAuthenticated = false
  show()
  expect(screen.getByText('0 seguidores')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Entrar para seguir' }))
  expect(mocks.auth.login).toHaveBeenCalled()
  expect(mocks.follow).not.toHaveBeenCalled()
})
it('does not assume a private read error means inactive', () => {
  show({ state: { ...state, active: undefined, stateError: true } })
  expect(screen.queryByRole('button', { name: 'Seguir grupo' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Consultar meu estado' }))
  expect(state.refresh).toHaveBeenCalled()
})
it('keeps mutation success when the public count refresh fails', async () => {
  mocks.reconcilePublicInteractionCount.mockRejectedValue(new Error('offline'))
  show()
  fireEvent.click(screen.getByRole('button', { name: 'Seguir grupo' }))
  await screen.findByText(/Alteração concluída/)
  expect(mocks.follow).toHaveBeenCalledTimes(1)
  expect(screen.getByText('0 seguidores')).toBeTruthy()
})
it('reconciles an uncertain mutation rather than automatically repeating it', async () => {
  mocks.follow.mockRejectedValue(new Error('timeout'))
  show()
  fireEvent.click(screen.getByRole('button', { name: 'Seguir grupo' }))
  await screen.findByText(/Não foi possível confirmar/)
  expect(mocks.reconcilePublicInteractionCount).toHaveBeenCalledTimes(1)
  expect(mocks.reconcilePrivateInteraction).toHaveBeenCalledTimes(1)
  expect(mocks.follow).toHaveBeenCalledTimes(1)
})
it('interest is explicitly distinguished from presence and can be removed when hidden', async () => {
  show({
    kind: 'event',
    state: { ...state, active: true, count: 5 },
    hidden: true,
  })
  expect(screen.queryByText('5 pessoas interessadas')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Remover interesse' }))
  await screen.findByText('Interesse removido.')
  expect(mocks.removeInterest).toHaveBeenCalledWith(
    7,
    42,
    mocks.auth.getAccessToken,
  )
})
it('prevents new interest after the cutoff while preserving removal of an old interest', () => {
  show({
    kind: 'event',
    event: { startsAt: '2020-01-01T12:00:00Z', endsAt: null },
  })
  expect(
    screen
      .getByRole('button', { name: 'Tenho interesse' })
      .hasAttribute('disabled'),
  ).toBe(true)
  expect(mocks.markInterest).not.toHaveBeenCalled()
})
it('prevents double submission while a mutation is pending', async () => {
  let resolve!: () => void
  mocks.follow.mockImplementation(
    () =>
      new Promise<void>((done) => {
        resolve = done
      }),
  )
  show()
  fireEvent.click(screen.getByRole('button', { name: 'Seguir grupo' }))
  await waitFor(() =>
    expect(
      screen
        .getByRole('button', { name: 'Atualizando…' })
        .hasAttribute('disabled'),
    ).toBe(true),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Atualizando…' }))
  expect(mocks.follow).toHaveBeenCalledTimes(1)
  resolve()
  await screen.findByText('Você está seguindo.')
})
