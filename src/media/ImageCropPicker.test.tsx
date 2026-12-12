import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ImageCropPicker } from './ImageCropPicker'
import type { ReactNode } from 'react'
import type * as CropModule from './imageCrop'

const mocks = vi.hoisted(() => ({ render: vi.fn() }))
vi.mock('./imageCrop', async (importOriginal) => ({
  ...(await importOriginal<typeof CropModule>()),
  renderCrop: mocks.render,
}))
vi.mock('@/components/patterns/ResponsiveDialog', () => ({
  ResponsiveDialog: ({
    open,
    children,
    footer,
  }: {
    open: boolean
    children: ReactNode
    footer: ReactNode
  }) =>
    open ? (
      <div>
        {children}
        {footer}
      </div>
    ) : null,
}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('confirms the chosen crop and restores it after cancelling later adjustments', async () => {
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:original'
      static revokeObjectURL = vi.fn()
    },
  )
  const file = new File(['cropped'], 'avatar.png', { type: 'image/png' })
  mocks.render.mockResolvedValue(file)
  const change = vi.fn()
  render(<ImageCropPicker onChange={change} />)
  fireEvent.change(screen.getByLabelText('Escolher imagem'), {
    target: {
      files: [new File(['original'], 'photo.png', { type: 'image/png' })],
    },
  })
  expect(change).not.toHaveBeenCalled()
  fireEvent.load(await screen.findByAltText('Prévia do enquadramento'))
  fireEvent.change(screen.getByRole('slider', { name: 'Zoom' }), {
    target: { value: '2' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Usar imagem' }))
  await waitFor(() => expect(change).toHaveBeenCalledWith(file))
  fireEvent.click(screen.getByRole('button', { name: 'Ajustar novamente' }))
  fireEvent.change(screen.getByRole('slider', { name: 'Zoom' }), {
    target: { value: '3' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  fireEvent.click(screen.getByRole('button', { name: 'Ajustar novamente' }))
  expect(
    screen.getByRole<HTMLInputElement>('slider', { name: 'Zoom' }).value,
  ).toBe('2')
  expect(change).toHaveBeenCalledTimes(1)
})

it('keeps the editor open when processing fails', async () => {
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:original'
      static revokeObjectURL = vi.fn()
    },
  )
  mocks.render.mockRejectedValueOnce(new Error('canvas'))
  const change = vi.fn()
  render(<ImageCropPicker onChange={change} />)
  fireEvent.change(screen.getByLabelText('Escolher imagem'), {
    target: {
      files: [new File(['original'], 'photo.png', { type: 'image/png' })],
    },
  })
  fireEvent.load(await screen.findByAltText('Prévia do enquadramento'))
  fireEvent.click(screen.getByRole('button', { name: 'Usar imagem' }))
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(change).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Usar imagem' })).toBeTruthy()
})

it('keeps position controls collapsed and synchronizes zoom buttons, slider and restore', async () => {
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:original'
      static revokeObjectURL = vi.fn()
    },
  )
  render(<ImageCropPicker onChange={vi.fn()} />)
  fireEvent.change(screen.getByLabelText('Escolher imagem'), {
    target: {
      files: [new File(['original'], 'photo.png', { type: 'image/png' })],
    },
  })
  fireEvent.load(await screen.findByAltText('Prévia do enquadramento'))
  expect(screen.getByText('Ajustes de posição').closest('details')?.open).toBe(
    false,
  )
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Diminuir zoom' })
      .disabled,
  ).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Aumentar zoom' }))
  expect(
    screen.getByRole<HTMLInputElement>('slider', { name: 'Zoom' }).value,
  ).toBe('1.1')
  expect(screen.getByText('110%')).toBeTruthy()
  fireEvent.change(screen.getByRole('slider', { name: 'Zoom' }), {
    target: { value: '3' },
  })
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Aumentar zoom' })
      .disabled,
  ).toBe(true)
  fireEvent.click(screen.getByText('Ajustes de posição'))
  const details = screen.getByText('Ajustes de posição').closest('details')!
  details.open = true
  fireEvent.change(screen.getByRole('slider', { name: 'Posição horizontal' }), {
    target: { value: '50' },
  })
  fireEvent.keyDown(
    screen.getByRole('group', { name: /Enquadramento da imagem/ }),
    { key: 'ArrowLeft' },
  )
  expect(
    screen.getByRole<HTMLInputElement>('slider', { name: 'Posição horizontal' })
      .value,
  ).toBe('45')
  fireEvent.click(
    screen.getByRole('button', { name: 'Restaurar enquadramento' }),
  )
  expect(
    screen.getByRole<HTMLInputElement>('slider', { name: 'Zoom' }).value,
  ).toBe('1')
  expect(
    screen.getByRole<HTMLInputElement>('slider', { name: 'Posição horizontal' })
      .value,
  ).toBe('0')
  expect(screen.getByAltText('Prévia do enquadramento')).toBeTruthy()
})
