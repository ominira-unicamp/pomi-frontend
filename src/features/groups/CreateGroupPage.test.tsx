import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { CreateGroupPage } from './CreateGroupPage'
import type { ReactNode } from 'react'

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  upload: vi.fn(),
  auth: {
    initialized: true,
    isAuthenticated: true,
    sessionSubject: 'person-1',
    getAccessToken: vi.fn().mockResolvedValue('token'),
    login: vi.fn(),
  },
  student: { userId: 7, userQuery: { isPending: false } },
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  useBlocker: vi.fn(),
}))
vi.mock('@/auth/AuthProvider', () => ({ useOptionalAuth: () => mocks.auth }))
vi.mock('@/features/identity', () => ({
  useUserContext: () => mocks.student,
}))
vi.mock('./data/groupApi', () => ({ groupApi: mocks }))
vi.mock('@/media/mediaApi', () => ({ uploadMedia: mocks.upload }))
vi.mock('@/media/ImageCropPicker', () => ({
  ImageCropPicker: ({ onChange }: { onChange: (file: File) => void }) => (
    <button
      type="button"
      onClick={() =>
        onChange(new File(['cropped'], 'avatar.png', { type: 'image/png' }))
      }
    >
      Selecionar foto ajustada
    </button>
  ),
}))
function renderPage() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <CreateGroupPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:photo'
      static revokeObjectURL = vi.fn()
    },
  )
  mocks.upload.mockReset().mockResolvedValue({})
  mocks.create.mockReset().mockResolvedValue({ id: 42 })
})

it('explains public visibility before creation and offers next steps after success', async () => {
  renderPage()
  expect(screen.getByText(/imediatamente visível/)).toBeTruthy()
  fireEvent.change(
    screen.getByRole<HTMLInputElement>('textbox', { name: 'Nome do grupo' }),
    {
      target: { value: 'Coletivo Cultural' },
    },
  )
  fireEvent.click(screen.getByRole('button', { name: 'Criar grupo público' }))
  await waitFor(() =>
    expect(mocks.create).toHaveBeenCalledWith(
      7,
      { name: 'Coletivo Cultural', description: null },
      mocks.auth.getAccessToken,
    ),
  )
  expect(
    await screen.findByRole('heading', { name: 'Seu grupo já está no ar' }),
  ).toBeTruthy()
  expect(screen.getByText('Completar perfil e organizar')).toBeTruthy()
  expect(screen.getByText('Ver perfil público')).toBeTruthy()
})

it('retries only the photo when the group was already created', async () => {
  mocks.upload
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({})
  renderPage()
  fireEvent.change(
    screen.getByRole<HTMLInputElement>('textbox', { name: 'Nome do grupo' }),
    {
      target: { value: 'Grupo' },
    },
  )
  fireEvent.click(
    screen.getByRole('button', { name: 'Selecionar foto ajustada' }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Criar grupo público' }))
  expect(
    await screen.findByText('Grupo criado; não foi possível enviar a imagem.'),
  ).toBeTruthy()
  fireEvent.click(
    screen.getByRole('button', { name: 'Tentar enviar novamente' }),
  )
  await waitFor(() => expect(mocks.upload).toHaveBeenCalledTimes(2))
  expect(mocks.create).toHaveBeenCalledTimes(1)
  expect(mocks.upload.mock.calls[1][0]).toEqual({
    kind: 'groupAvatar',
    userId: 7,
    groupId: 42,
  })
})

it('preserves the form and photo when creating the group fails', async () => {
  mocks.create.mockRejectedValueOnce(new Error('offline'))
  renderPage()
  fireEvent.change(
    screen.getByRole<HTMLInputElement>('textbox', { name: 'Nome do grupo' }),
    {
      target: { value: 'Grupo' },
    },
  )
  fireEvent.click(
    screen.getByRole('button', { name: 'Selecionar foto ajustada' }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Criar grupo público' }))
  await screen.findByRole('alert')
  expect(
    screen.getByRole<HTMLInputElement>('textbox', { name: 'Nome do grupo' })
      .value,
  ).toBe('Grupo')
  expect(screen.getByAltText('Prévia da foto do grupo')).toBeTruthy()
  expect(mocks.upload).not.toHaveBeenCalled()
})
