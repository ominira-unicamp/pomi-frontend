import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MediaEditor } from '@/media/MediaEditor'
import { ApiError } from '@/api/errors'

const mocks = vi.hoisted(() => ({
  sessionSubject: 'person-1',
  getAccessToken: vi.fn().mockResolvedValue('token'),
  uploadMedia: vi.fn(),
  removeMedia: vi.fn(),
  pending: vi.fn(),
}))

vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({
    sessionSubject: mocks.sessionSubject,
    getAccessToken: mocks.getAccessToken,
  }),
}))
vi.mock('@/media/mediaApi', () => ({
  mediaUrl: () => '/media/example/avatarSmall',
  readPrivateMedia: vi.fn(),
  uploadMedia: mocks.uploadMedia,
  removeMedia: mocks.removeMedia,
}))

vi.mock('@/media/imageCrop', () => ({
  cropRegion: () => ({ size: 100, left: 0, top: 0 }),
  renderCrop: vi
    .fn()
    .mockResolvedValue(
      new File(['cropped'], 'avatar.png', { type: 'image/png' }),
    ),
}))
vi.mock('@/components/patterns/ResponsiveDialog', () => ({
  ResponsiveDialog: ({
    open,
    children,
    footer,
  }: {
    open: boolean
    children: React.ReactNode
    footer: React.ReactNode
  }) =>
    open ? (
      <div>
        {children}
        {footer}
      </div>
    ) : null,
}))

async function confirmCrop() {
  fireEvent.load(await screen.findByAltText('Prévia do enquadramento'))
  fireEvent.click(screen.getByRole('button', { name: 'Usar imagem' }))
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Usar imagem' })).toBeNull(),
  )
}

function editor(variant?: 'profile') {
  return (
    <MediaEditor
      label="Avatar do estudante"
      variant={variant}
      onPendingChange={mocks.pending}
      target={{ kind: 'userAvatar', userId: 7 }}
      mediaId={null}
      preset="avatarSmall"
      onChanged={vi.fn()}
    />
  )
}

function renderEditor(variant?: 'profile') {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      {editor(variant)}
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  mocks.sessionSubject = 'person-1'
  mocks.uploadMedia.mockReset()
  mocks.removeMedia.mockReset()
  vi.unstubAllGlobals()
})

describe('media editor', () => {
  it('opens the native selector from Alterar foto and saves a preview separately', async () => {
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = () => 'blob:photo'
        static revokeObjectURL = vi.fn()
      },
    )
    mocks.uploadMedia.mockResolvedValue({ mediaId: 'new-photo' })
    renderEditor('profile')
    const input = screen.getByLabelText('Escolher imagem')
    const click = vi.spyOn(input, 'click')
    fireEvent.click(screen.getByRole('button', { name: 'Alterar foto' }))
    expect(click).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'Enviar foto' })).toBeNull()
    fireEvent.change(input, {
      target: {
        files: [new File(['image'], 'photo.png', { type: 'image/png' })],
      },
    })
    await confirmCrop()
    expect(
      await screen.findByAltText('Prévia de avatar do estudante'),
    ).toBeTruthy()
    await waitFor(() => expect(mocks.pending).toHaveBeenLastCalledWith(true))
    fireEvent.click(screen.getByRole('button', { name: 'Enviar foto' }))
    expect(await screen.findByText('Foto atualizada.')).toBeTruthy()
    await waitFor(() => expect(mocks.pending).toHaveBeenLastCalledWith(false))
    expect(screen.queryByAltText('Prévia de avatar do estudante')).toBeNull()
  })

  it('removes the saved photo independently and refreshes the profile', async () => {
    const changed = vi.fn()
    mocks.removeMedia.mockResolvedValue(undefined)
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MediaEditor
          label="Foto do perfil"
          variant="profile"
          target={{ kind: 'userAvatar', userId: 7 }}
          mediaId="saved-photo"
          preset="avatarSmall"
          onChanged={changed}
        />
      </QueryClientProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Remover foto' }))
    expect(await screen.findByText('Foto removida.')).toBeTruthy()
    expect(mocks.removeMedia).toHaveBeenCalledWith(
      { kind: 'userAvatar', userId: 7 },
      mocks.getAccessToken,
    )
    expect(changed).toHaveBeenCalledOnce()
  })

  it('rejects unsupported files before upload in the compact editor', async () => {
    renderEditor('profile')
    fireEvent.change(screen.getByLabelText('Escolher imagem'), {
      target: {
        files: [new File(['text'], 'photo.svg', { type: 'image/svg+xml' })],
      },
    })
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(mocks.uploadMedia).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Enviar foto' })).toBeNull()
  })

  it('revokes local previews on cancel and unmount', async () => {
    const create = vi
      .fn()
      .mockReturnValueOnce('blob:preview-one')
      .mockReturnValueOnce('blob:preview-two')
    const revoke = vi.fn()
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = create
        static revokeObjectURL = revoke
      },
    )
    const view = renderEditor()
    const input = screen.getByLabelText('Escolher imagem')
    fireEvent.change(input, {
      target: { files: [new File(['one'], 'one.png', { type: 'image/png' })] },
    })
    await screen.findByAltText('Prévia do enquadramento')
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:preview-one'))
    fireEvent.change(input, {
      target: { files: [new File(['two'], 'two.png', { type: 'image/png' })] },
    })
    await screen.findByAltText('Prévia do enquadramento')
    view.unmount()
    expect(revoke).toHaveBeenCalledWith('blob:preview-two')
  })

  it('aborts an upload when the authenticated session changes', async () => {
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = () => 'blob:preview'
        static revokeObjectURL = () => {}
      },
    )
    mocks.uploadMedia.mockImplementation(() => new Promise(() => {}))
    const view = renderEditor()
    fireEvent.change(screen.getByLabelText('Escolher imagem'), {
      target: {
        files: [new File(['image'], 'avatar.png', { type: 'image/png' })],
      },
    })
    await confirmCrop()
    fireEvent.click(screen.getByRole('button', { name: 'Enviar imagem' }))
    await waitFor(() => expect(mocks.uploadMedia).toHaveBeenCalledTimes(1))
    const signal = mocks.uploadMedia.mock.calls[0]?.[3] as AbortSignal
    expect(signal.aborted).toBe(false)
    act(() => {
      mocks.sessionSubject = 'person-2'
      view.rerender(
        <QueryClientProvider client={new QueryClient()}>
          {editor()}
        </QueryClientProvider>,
      )
    })
    expect(signal.aborted).toBe(true)
    view.unmount()
  })

  it('explains a media validation failure without losing the selected preview', async () => {
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = () => 'blob:preview'
        static revokeObjectURL = () => {}
      },
    )
    mocks.uploadMedia.mockRejectedValue(new ApiError(422))
    renderEditor()
    fireEvent.change(screen.getByLabelText('Escolher imagem'), {
      target: {
        files: [new File(['image'], 'avatar.png', { type: 'image/png' })],
      },
    })
    await confirmCrop()
    fireEvent.click(screen.getByRole('button', { name: 'Enviar imagem' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'não atende aos formatos ou limites permitidos',
    )
    expect(screen.getByAltText('Prévia de avatar do estudante')).toBeTruthy()
  })
})
