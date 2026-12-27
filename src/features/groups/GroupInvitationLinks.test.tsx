import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { AcceptGroupInvitationLinkPage } from './AcceptGroupInvitationLinkPage'
import { CreateGroupInvitationLinkPage } from './CreateGroupInvitationLinkPage'
import type { ReactNode } from 'react'

const mocks = vi.hoisted(() => ({
  publicInvitationLinkPreview: vi.fn(),
  invitationLinkPreview: vi.fn(),
  acceptInvitationLink: vi.fn(),
  createInvitationLink: vi.fn(),
  positionDefinitions: vi.fn(),
  roles: vi.fn(),
  navigate: vi.fn(),
  auth: {
    initialized: true,
    isAuthenticated: true,
    sessionSubject: 'person-1' as string | null,
    getAccessToken: vi.fn().mockResolvedValue('access'),
    login: vi.fn(),
  },
  userId: 7 as number | undefined,
  permissions: ['MEMBER_MANAGE', 'ROLE_MANAGE'],
}))
vi.mock('./data/groupApi', () => ({ groupApi: mocks }))
vi.mock('@/auth/AuthProvider', () => ({ useOptionalAuth: () => mocks.auth }))
vi.mock('@/features/identity', () => ({
  useUserContext: () => ({ userId: mocks.userId, userQuery: {} }),
  UserIdentityState: () => <p>Identidade</p>,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mocks.navigate,
  useBlocker: vi.fn(),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))
vi.mock('./GroupManagementLayout', () => ({
  useGroupManagement: () => ({
    group: { id: 42 },
    own: { permissions: mocks.permissions },
    userId: 7,
  }),
}))
const token = 'a'.repeat(43)
const basic = {
  group: { id: 42, name: 'Grupo teste', avatarMediaId: null },
  expiresAt: '2027-01-10T12:00:00Z',
  grantsAdministrativeAccess: false,
  positionPolicy: {
    defaultPosition: null,
    required: false,
    allowSelection: true,
    allowCustom: true,
  },
}
const full = {
  ...basic,
  termsVersion: 'b'.repeat(64),
  administrativeRoles: [],
  positionOptions: {
    data: [{ id: 31, name: 'Coordenação' }],
    total: 1,
    quantity: 1,
    links: { self: '', next: null, prev: null },
  },
}
function show(child: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(<QueryClientProvider client={client}>{child}</QueryClientProvider>)
  return client
}
beforeEach(() => {
  vi.clearAllMocks()
  window.sessionStorage.clear()
  window.history.replaceState({}, '', `/convites/grupos#token=${token}`)
  mocks.auth.isAuthenticated = true
  mocks.auth.sessionSubject = 'person-1'
  mocks.userId = 7
  mocks.permissions = ['MEMBER_MANAGE', 'ROLE_MANAGE']
  mocks.publicInvitationLinkPreview.mockResolvedValue(basic)
  mocks.invitationLinkPreview.mockResolvedValue(full)
  mocks.acceptInvitationLink.mockResolvedValue({
    outcome: 'joined',
    membership: { id: 9, groupId: 42 },
  })
  mocks.positionDefinitions.mockResolvedValue([{ id: 31, name: 'Coordenação' }])
  mocks.roles.mockResolvedValue([{ id: 2, name: 'Gestão' }])
  mocks.createInvitationLink.mockResolvedValue({ token })
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
it('preview strips the secret and never accepts or caches it before explicit confirmation', async () => {
  const client = show(<AcceptGroupInvitationLinkPage />)
  await screen.findByText('Grupo teste')
  expect(window.location.hash).toBe('')
  expect(mocks.acceptInvitationLink).not.toHaveBeenCalled()
  expect(JSON.stringify(client.getQueryCache().getAll())).not.toContain(token)
  fireEvent.change(screen.getByLabelText('Seu cargo público'), {
    target: { value: 'custom' },
  })
  fireEvent.change(screen.getByLabelText('Nome do cargo'), {
    target: { value: 'Meu cargo' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar ingresso' }))
  await waitFor(() =>
    expect(mocks.navigate).toHaveBeenCalledWith({
      to: '/meus-grupos/$groupId',
      search: { entry: 'joined' },
      params: { groupId: '42' },
    }),
  )
  expect(mocks.acceptInvitationLink.mock.calls[0][1]).toEqual({
    token,
    termsVersion: full.termsVersion,
    position: { title: 'Meu cargo' },
  })
  expect(client.getMutationCache().getAll()).toHaveLength(0)
})
it('visitor sees conditions and login preserves a short-lived secret without joining', async () => {
  mocks.auth.isAuthenticated = false
  mocks.auth.sessionSubject = null
  mocks.userId = undefined
  show(<AcceptGroupInvitationLinkPage />)
  await screen.findByText('Grupo teste')
  fireEvent.click(
    screen.getByRole('button', { name: 'Entrar para revisar e confirmar' }),
  )
  await waitFor(() =>
    expect(mocks.auth.login).toHaveBeenCalledWith(
      'http://localhost:5174/convites/grupos',
    ),
  )
  expect(mocks.acceptInvitationLink).not.toHaveBeenCalled()
  expect(
    window.sessionStorage.getItem('pomi.pending-group-invitation'),
  ).toContain(token)
})
it('creation exposes the link once without storing the secret in a mutation cache', async () => {
  const client = show(<CreateGroupInvitationLinkPage />)
  await screen.findByLabelText('Cargo público predefinido')
  fireEvent.change(screen.getByLabelText('Cargo público predefinido'), {
    target: { value: '31' },
  })
  fireEvent.click(screen.getByLabelText('Exigir cargo público'))
  fireEvent.click(
    screen.getByRole('button', { name: 'Criar link com estas condições' }),
  )
  expect(
    (await screen.findByLabelText<HTMLInputElement>('Link compartilhável'))
      .value,
  ).toBe(`http://localhost:5174/convites/grupos#token=${token}`)
  expect(mocks.createInvitationLink.mock.calls[0][2]).toMatchObject({
    defaultPositionDefinitionId: 31,
    positionRequired: true,
    roleIds: [],
    maxUses: null,
    expiresInSeconds: 14 * 86400,
  })
  expect(client.getMutationCache().getAll()).toHaveLength(0)
})
it('member management alone cannot select administrative grants in the creation form', async () => {
  mocks.permissions = ['MEMBER_MANAGE']
  show(<CreateGroupInvitationLinkPage />)
  await screen.findByLabelText('Cargo público predefinido')
  expect(
    screen.queryByText('Funções administrativas atribuídas por você'),
  ).toBeNull()
  expect(mocks.roles).not.toHaveBeenCalled()
})
