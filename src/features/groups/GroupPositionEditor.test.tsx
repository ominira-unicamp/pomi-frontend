import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { GroupPositionEditor } from './GroupPositionEditor'
import { GroupPositionCatalogue } from './GroupPositionCatalogue'
import type { ReactNode } from 'react'

const mocks = vi.hoisted(() => ({
  ownPositions: vi.fn(),
  managedPositions: vi.fn(),
  positionOptions: vi.fn(),
  updateOwnPositions: vi.fn(),
  updateManagedPositions: vi.fn(),
  positionDefinitions: vi.fn(),
  createPositionDefinition: vi.fn(),
  updatePositionDefinition: vi.fn(),
  auth: {
    sessionSubject: 'person-1',
    getAccessToken: vi.fn().mockResolvedValue('token'),
  },
}))
vi.mock('./data/groupApi', () => ({ groupApi: mocks }))
vi.mock('@/auth/AuthProvider', () => ({ useOptionalAuth: () => mocks.auth }))
vi.mock('@tanstack/react-router', () => ({ useBlocker: vi.fn() }))
vi.mock('./GroupManagementLayout', () => ({
  useGroupManagement: () => ({ group: { id: 42 }, userId: 7 }),
}))

function show(children: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  )
  return queryClient
}
const detail = {
  id: 5,
  title: 'Coordenação antiga',
  definitionId: 31,
  startedAt: '2026-01-01T00:00:00.000Z',
  endedAt: null,
  sortOrder: 2,
}
beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  mocks.ownPositions.mockReset().mockResolvedValue([])
  mocks.managedPositions.mockReset().mockResolvedValue([])
  mocks.positionOptions.mockReset().mockResolvedValue([
    {
      id: 31,
      name: 'Coordenação geral',
      sortOrder: 0,
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ])
  mocks.updateOwnPositions
    .mockReset()
    .mockResolvedValue({ upserted: [], removedIds: [] })
  mocks.updateManagedPositions
    .mockReset()
    .mockResolvedValue({ upserted: [], removedIds: [] })
  mocks.positionDefinitions.mockReset().mockResolvedValue([
    {
      id: 31,
      groupId: 42,
      name: 'Coordenação',
      isActive: true,
      sortOrder: 0,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ])
  mocks.createPositionDefinition.mockReset().mockResolvedValue({ id: 32 })
  mocks.updatePositionDefinition.mockReset().mockResolvedValue({ id: 31 })
})
async function add() {
  await waitFor(() =>
    expect(
      screen
        .getByRole('button', { name: 'Adicionar cargo' })
        .hasAttribute('disabled'),
    ).toBe(false),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Adicionar cargo' }))
}
it('sends a self-declared position through the independent positions command without visibility or roles', async () => {
  show(<GroupPositionEditor userId={7} groupId={42} membershipId={9} />)
  await add()
  fireEvent.change(screen.getByRole('textbox', { name: 'Nome do cargo' }), {
    target: { value: '  Tesouraria  ' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar cargo' }))
  await waitFor(() =>
    expect(mocks.updateOwnPositions).toHaveBeenCalledWith(
      7,
      9,
      {
        add: [
          {
            title: 'Tesouraria',
            definitionId: null,
            startedAt: null,
            endedAt: null,
            sortOrder: 0,
          },
        ],
      },
      mocks.auth.getAccessToken,
    ),
  )
  expect(await screen.findByText('Cargo público salvo.')).toBeTruthy()
  expect(mocks.updateManagedPositions).not.toHaveBeenCalled()
})
it('sends only the catalogue identity and leaves its title resolution to the server', async () => {
  show(<GroupPositionEditor userId={7} groupId={42} membershipId={9} managed />)
  await add()
  fireEvent.click(screen.getByRole('radio', { name: 'Cargo do grupo' }))
  fireEvent.change(
    screen.getByRole('combobox', { name: 'Cargo cadastrado pelo grupo' }),
    { target: { value: '31' } },
  )
  fireEvent.click(screen.getByRole('button', { name: 'Salvar cargo' }))
  await waitFor(() =>
    expect(mocks.updateManagedPositions).toHaveBeenCalledWith(
      7,
      42,
      9,
      {
        add: [
          { definitionId: 31, startedAt: null, endedAt: null, sortOrder: 0 },
        ],
      },
      mocks.auth.getAccessToken,
    ),
  )
  expect(mocks.updateOwnPositions).not.toHaveBeenCalled()
})
it('keeps the recorded title and instant when editing a renamed catalogue occupation', async () => {
  mocks.ownPositions.mockResolvedValue([detail])
  show(<GroupPositionEditor userId={7} groupId={42} membershipId={9} />)
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Editar' }).hasAttribute('disabled'),
    ).toBe(false),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
  expect(
    screen.getByText(/Título preservado neste período/).textContent,
  ).toContain('Coordenação antiga')
  fireEvent.click(screen.getByRole('button', { name: 'Salvar cargo' }))
  await waitFor(() =>
    expect(mocks.updateOwnPositions).toHaveBeenCalledWith(
      7,
      9,
      {
        update: [
          { id: 5, startedAt: detail.startedAt, endedAt: null, sortOrder: 2 },
        ],
      },
      mocks.auth.getAccessToken,
    ),
  )
})
it('converts to a custom title only after explicit choice and keeps failures recoverable', async () => {
  mocks.ownPositions.mockResolvedValue([detail])
  mocks.updateOwnPositions.mockRejectedValueOnce(new Error('revoked'))
  show(<GroupPositionEditor userId={7} groupId={42} membershipId={9} />)
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Editar' }).hasAttribute('disabled'),
    ).toBe(false),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
  fireEvent.click(screen.getByRole('radio', { name: 'Escrever cargo' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Nome do cargo' }), {
    target: { value: 'Cargo próprio' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar cargo' }))
  expect(
    await screen.findByText(/Não foi possível salvar o cargo/),
  ).toBeTruthy()
  expect(
    screen.getByRole<HTMLInputElement>('textbox', { name: 'Nome do cargo' })
      .value,
  ).toBe('Cargo próprio')
  expect(mocks.updateOwnPositions.mock.calls[0][2].update[0]).toMatchObject({
    id: 5,
    title: 'Cargo próprio',
    definitionId: null,
  })
})
it('deactivates a definition without editing existing memberships or their titles', async () => {
  show(<GroupPositionCatalogue />)
  fireEvent.click(await screen.findByRole('button', { name: 'Desativar' }))
  await waitFor(() =>
    expect(mocks.updatePositionDefinition).toHaveBeenCalledWith(
      7,
      42,
      31,
      { name: undefined, sortOrder: undefined, isActive: false },
      mocks.auth.getAccessToken,
    ),
  )
  expect(
    await screen.findByText(/As ocupações anteriores foram preservadas/),
  ).toBeTruthy()
  expect(mocks.updateOwnPositions).not.toHaveBeenCalled()
  expect(mocks.updateManagedPositions).not.toHaveBeenCalled()
})
