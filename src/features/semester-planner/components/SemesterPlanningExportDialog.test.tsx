import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SemesterPlanningExportDialog } from './SemesterPlanningExportDialog'
import type { SemesterPlanningExportData } from '../model/semesterPlanningExport'

const { toBlob } = vi.hoisted(() => ({ toBlob: vi.fn() }))
vi.mock('html-to-image', () => ({ toBlob }))
vi.mock('@/components/patterns/ResponsiveDialog', () => ({
  ResponsiveDialog: ({
    children,
    footer,
  }: {
    children: React.ReactNode
    footer?: React.ReactNode
  }) => (
    <div role="dialog">
      {children}
      {footer}
    </div>
  ),
}))
const data: SemesterPlanningExportData = {
  name: 'Meu semestre',
  period: { id: 1, year: 2027, yearPeriod: 'FIRST_SEMESTER', startDate: '' },
  courses: [],
  classes: [],
  meetings: [],
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
    callback()
    return 1
  })
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve() },
  })
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = vi.fn().mockReturnValue('blob:png')
      static revokeObjectURL = vi.fn()
    },
  )
  toBlob.mockReset().mockResolvedValue(new Blob(['png'], { type: 'image/png' }))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('semester export dialog', () => {
  it('previews the generated image, switches themes and releases URLs on close', async () => {
    const onClose = vi.fn()
    const { unmount } = render(
      <SemesterPlanningExportDialog
        data={data}
        initialTheme="dark"
        onClose={onClose}
      />,
    )
    expect(
      screen
        .getByRole('button', { name: 'Baixar PNG' })
        .hasAttribute('disabled'),
    ).toBe(true)
    await screen.findByRole('img')
    expect(
      screen.getByRole('combobox', { name: 'Tema da imagem' }).textContent,
    ).toContain('Escuro')
    expect(
      screen.getByRole('link', { name: 'Baixar PNG' }).getAttribute('download'),
    ).toBe('planejamento-2027s1.png')
    fireEvent.click(screen.getByRole('combobox', { name: 'Tema da imagem' }))
    fireEvent.click(screen.getByRole('option', { name: 'Claro' }))
    await waitFor(() => expect(toBlob).toHaveBeenCalledTimes(2))
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:png')
    await screen.findByRole('img', { name: /tema claro/ })
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(onClose).toHaveBeenCalledOnce()
    unmount()
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2)
  })
  it('offers a retry after conversion fails', async () => {
    toBlob.mockRejectedValueOnce(new Error('failed'))
    render(
      <SemesterPlanningExportDialog
        data={data}
        initialTheme="light"
        onClose={vi.fn()}
      />,
    )
    await screen.findByRole('alert')
    expect(screen.queryByRole('link', { name: 'Baixar PNG' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await screen.findByRole('img')
    expect(screen.queryByRole('alert')).toBeNull()
  })
  it('ignores a previous generation that finishes after a theme change', async () => {
    let finishFirst!: (blob: Blob) => void
    toBlob.mockImplementationOnce(
      () =>
        new Promise<Blob>((resolve) => {
          finishFirst = resolve
        }),
    )
    render(
      <SemesterPlanningExportDialog
        data={data}
        initialTheme="light"
        onClose={vi.fn()}
      />,
    )
    await waitFor(() => expect(toBlob).toHaveBeenCalledOnce())
    fireEvent.click(screen.getByRole('combobox', { name: 'Tema da imagem' }))
    fireEvent.click(screen.getByRole('option', { name: 'Escuro' }))
    await screen.findByRole('img', { name: /tema escuro/ })
    await act(async () => {
      finishFirst(new Blob(['old']))
      await Promise.resolve()
    })
    expect(URL.createObjectURL).toHaveBeenCalledOnce()
    expect(screen.getByRole('img').getAttribute('alt')).toContain('escuro')
  })
})

it('updates model defaults, preserves explicit settings and persists only presentation', async () => {
  render(
    <SemesterPlanningExportDialog
      data={data}
      initialTheme="light"
      onClose={vi.fn()}
    />,
  )
  await screen.findByRole('img')
  fireEvent.click(screen.getByRole('combobox', { name: 'Modelo' }))
  fireEvent.click(screen.getByRole('option', { name: 'Completo' }))
  await waitFor(() => expect(toBlob).toHaveBeenCalledTimes(2))
  await screen.findByRole('img')
  fireEvent.click(screen.getByText('Personalizar imagem'))
  expect(
    screen
      .getByRole('checkbox', { name: 'Legenda de disciplinas' })
      .getAttribute('data-state'),
  ).toBe('checked')
  fireEvent.click(screen.getByRole('checkbox', { name: 'Exibir salas' }))
  await screen.findByRole('img')
  fireEvent.click(screen.getByRole('combobox', { name: 'Modelo' }))
  fireEvent.click(screen.getByRole('option', { name: 'Agenda por dia' }))
  await screen.findByRole('img')
  expect(
    screen
      .getByRole('checkbox', { name: 'Exibir salas' })
      .getAttribute('data-state'),
  ).toBe('unchecked')
  expect(
    screen.queryByRole('checkbox', { name: 'Horários nos blocos' }),
  ).toBeNull()
  expect(
    screen
      .getByRole('checkbox', { name: 'Legenda de disciplinas' })
      .getAttribute('data-state'),
  ).toBe('unchecked')
  const stored = localStorage.getItem('pomi-semester-export-v1')!
  expect(JSON.parse(stored)).toEqual({
    model: 'agenda',
    overrides: { rooms: false },
  })
  expect(stored).not.toContain(data.name)
  fireEvent.click(screen.getByRole('button', { name: 'Restaurar padrões' }))
  await screen.findByRole('img')
  expect(
    screen.getByRole('combobox', { name: 'Modelo' }).textContent,
  ).toContain('Horário')
})

it('fills preview width by default and changes zoom without rasterizing again', async () => {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(600)
  render(
    <SemesterPlanningExportDialog
      data={data}
      initialTheme="light"
      onClose={vi.fn()}
    />,
  )
  await screen.findByRole('img')
  expect(
    screen
      .getByRole('region', { name: 'Configurações da exportação' })
      .contains(
        screen.getByRole('combobox', { name: 'Visualização da prévia' }),
      ),
  ).toBe(true)
  expect(screen.getByText(/2400 × 1200 px/)).toBeTruthy()
  expect(screen.getByRole('img').className).toContain('w-full')
  const selectMode = (name: string) => {
    fireEvent.click(
      screen.getByRole('combobox', { name: 'Visualização da prévia' }),
    )
    fireEvent.click(screen.getByRole('option', { name }))
  }
  expect(
    screen.getByRole('combobox', { name: 'Visualização da prévia' })
      .textContent,
  ).toContain('Preencher largura')
  selectMode('Tamanho original')
  expect(screen.getByRole('img').style.width).toBe('1200px')
  selectMode('Imagem inteira')
  expect(screen.getByRole('img').className).toContain('object-contain')
  selectMode('Preencher largura')
  expect(screen.getByRole('img').className).toContain('w-full')
  expect(toBlob).toHaveBeenCalledOnce()
  expect(toBlob.mock.calls[0][1]).toMatchObject({
    width: 1200,
    height: 600,
    pixelRatio: 2,
    skipAutoScale: true,
  })
})

it('refuses excessive canvases and lets the user lower quality without losing options', async () => {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(4500)
  render(
    <SemesterPlanningExportDialog
      data={data}
      initialTheme="light"
      onClose={vi.fn()}
    />,
  )
  expect((await screen.findByRole('alert')).textContent).toContain('8192px')
  expect(toBlob).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Personalizar imagem'))
  fireEvent.click(screen.getByRole('combobox', { name: 'Qualidade' }))
  fireEvent.click(screen.getByRole('option', { name: 'Padrão · 1×' }))
  await screen.findByRole('img')
  expect(toBlob.mock.calls[0][1].pixelRatio).toBe(1)
})

it('explains a fixed aspect limitation instead of exporting cropped content', async () => {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(900)
  render(
    <SemesterPlanningExportDialog
      data={data}
      initialTheme="light"
      onClose={vi.fn()}
    />,
  )
  await screen.findByRole('img')
  fireEvent.click(screen.getByText('Personalizar imagem'))
  fireEvent.click(screen.getByRole('combobox', { name: 'Proporção' }))
  fireEvent.click(screen.getByRole('option', { name: '16:9 · horizontal' }))
  await screen.findByRole('img')
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(1200)
  fireEvent.click(screen.getByRole('combobox', { name: 'Proporção' }))
  fireEvent.click(screen.getByRole('option', { name: '1:1 · quadrada' }))
  await screen.findByRole('img')
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(1300)
  fireEvent.click(screen.getByRole('combobox', { name: 'Proporção' }))
  fireEvent.click(screen.getByRole('option', { name: '16:9 · horizontal' }))
  expect((await screen.findByRole('alert')).textContent).toContain(
    'não cabe nesta proporção',
  )
  expect(screen.queryByRole('link', { name: 'Baixar PNG' })).toBeNull()
})

it('waits for fonts and image decoding and releases pending snapshots on unmount', async () => {
  let finishFonts!: () => void
  let finishImage!: () => void
  let finishBlob!: (blob: Blob) => void
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: {
      ready: new Promise<void>((resolve) => {
        finishFonts = resolve
      }),
    },
  })
  Object.defineProperty(HTMLImageElement.prototype, 'decode', {
    configurable: true,
    value: vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishImage = resolve
        }),
    ),
  })
  toBlob.mockImplementationOnce(
    () =>
      new Promise<Blob>((resolve) => {
        finishBlob = resolve
      }),
  )
  const { unmount } = render(
    <SemesterPlanningExportDialog
      data={data}
      initialTheme="light"
      onClose={vi.fn()}
    />,
  )
  await act(async () => {
    await Promise.resolve()
  })
  expect(toBlob).not.toHaveBeenCalled()
  await act(async () => {
    finishFonts()
    await Promise.resolve()
  })
  await waitFor(() =>
    expect(HTMLImageElement.prototype.decode).toHaveBeenCalled(),
  )
  expect(toBlob).not.toHaveBeenCalled()
  await act(async () => {
    finishImage()
    await Promise.resolve()
  })
  await waitFor(() => expect(toBlob).toHaveBeenCalledOnce())
  unmount()
  await act(async () => {
    finishBlob(new Blob(['late']))
    await Promise.resolve()
  })
  expect(URL.createObjectURL).not.toHaveBeenCalled()
  expect(document.querySelector('.semester-export-stage')).toBeNull()
  delete (HTMLImageElement.prototype as { decode?: unknown }).decode
})
