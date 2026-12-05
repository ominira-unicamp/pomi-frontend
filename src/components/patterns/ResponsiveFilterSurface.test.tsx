import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { ResponsiveFilterSurface } from './ResponsiveFilterSurface'
import { FiltersButton } from './AppliedFilters'

function mockDesktop(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    () =>
      ({
        matches,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as MediaQueryList,
  )
}

describe('ResponsiveFilterSurface', () => {
  it('opens a modal dialog from its desktop trigger', () => {
    mockDesktop(true)
    render(<SurfaceHarness />)

    expect(screen.queryByText('Lista de propriedades')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Abrir filtros' }))

    expect(screen.getByText('Lista de propriedades')).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('uses one bottom sheet on mobile', () => {
    mockDesktop(false)
    render(
      <ResponsiveFilterSurface
        open
        onOpenChange={vi.fn()}
        title="Nenhum filtro"
        trigger={<button>Abrir filtros</button>}
      >
        <p>Lista de propriedades</p>
      </ResponsiveFilterSurface>,
    )

    expect(screen.getByRole('dialog', { name: 'Nenhum filtro' })).toBeTruthy()
  })
})

function SurfaceHarness() {
  const [open, setOpen] = useState(false)
  return (
    <ResponsiveFilterSurface
      open={open}
      onOpenChange={setOpen}
      title="Filtros"
      trigger={<button>Abrir filtros</button>}
    >
      <p>Lista de propriedades</p>
    </ResponsiveFilterSurface>
  )
}

it('restaura o foco no botão compartilhado de filtros após fechar', async () => {
  mockDesktop(true)
  render(<SharedTriggerHarness />)
  const trigger = screen.getByRole('button', { name: 'Filtros' })
  fireEvent.click(trigger)
  fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
  await waitFor(() => expect(document.activeElement).toBe(trigger))
})
function SharedTriggerHarness() {
  const [open, setOpen] = useState(false)
  return (
    <ResponsiveFilterSurface
      open={open}
      onOpenChange={setOpen}
      title="Filtros"
      trigger={<FiltersButton count={0} />}
    >
      <p>Conteúdo fictício</p>
    </ResponsiveFilterSurface>
  )
}
