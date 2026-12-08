import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { AutocompleteSelect } from './AutocompleteSelect'
import { Dialog, DialogContent, DialogTitle } from './ui/dialog'
import { Sheet, SheetContent, SheetTitle } from './ui/sheet'

describe('AutocompleteSelect', () => {
  const originalScrollIntoView = Object.getOwnPropertyDescriptor(
    Element.prototype,
    'scrollIntoView',
  )
  beforeAll(() => {
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    })
  })
  afterAll(() => {
    if (originalScrollIntoView)
      Object.defineProperty(
        Element.prototype,
        'scrollIntoView',
        originalScrollIntoView,
      )
    else Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  })

  it('matches options without requiring accents', () => {
    render(
      <AutocompleteSelect
        ariaLabel="Programa"
        value=""
        options={[
          { value: '1', label: 'Ciência da Computação' },
          { value: '2', label: 'Engenharia Mecânica' },
        ]}
        onValueChange={vi.fn()}
      />,
    )

    const input = screen.getByRole('combobox', { name: 'Programa' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'ciencia' } })

    expect(screen.getByText('Ciência da Computação')).toBeTruthy()
    expect(screen.queryByText('Engenharia Mecânica')).toBeNull()
  })

  it('keeps a clicked selection closed when wrapped in a label', () => {
    function Selection() {
      const [value, setValue] = useState('')
      return (
        <label>
          Catálogo
          <AutocompleteSelect
            ariaLabel="Catálogo"
            value={value}
            options={[
              { value: '1', label: 'Catálogo 2027' },
              { value: '2', label: 'Catálogo 2026' },
            ]}
            onValueChange={setValue}
          />
        </label>
      )
    }
    render(<Selection />)
    const input = screen.getByRole<HTMLInputElement>('combobox', {
      name: 'Catálogo',
    })
    fireEvent.focus(input)
    const option = screen.getByRole('option', { name: 'Catálogo 2026' })
    const click = createEvent.click(option)
    fireEvent(option, click)
    expect(click.defaultPrevented).toBe(true)
    expect(input.value).toBe('Catálogo 2026')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('shows searchable options immediately in a single-selection view', () => {
    const onValueChange = vi.fn()
    render(
      <AutocompleteSelect
        alwaysOpen
        ariaLabel="Disciplina"
        value="1"
        options={[
          { value: '1', label: 'Álgebra' },
          { value: '2', label: 'Cálculo' },
        ]}
        emptyLabel="Todas as disciplinas"
        onValueChange={onValueChange}
      />,
    )
    const input = screen.getByRole('combobox', { name: 'Disciplina' })
    expect(screen.getByRole('option', { name: 'Álgebra' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'Cálculo' })).toBeTruthy()
    fireEvent.change(input, { target: { value: 'calculo' } })
    expect(screen.queryByRole('option', { name: 'Álgebra' })).toBeNull()
    fireEvent.change(input, { target: { value: '' } })
    expect(onValueChange).not.toHaveBeenCalled()
    expect(screen.getByRole('option', { name: 'Álgebra' })).toBeTruthy()
  })

  it('selects an option inside a modal', async () => {
    const onValueChange = vi.fn()
    const onOpenChange = vi.fn()

    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>Selecionar programa</DialogTitle>
          <AutocompleteSelect
            ariaLabel="Programa"
            value=""
            options={[{ value: '1', label: 'Ciência da Computação' }]}
            onValueChange={onValueChange}
          />
        </DialogContent>
      </Dialog>,
    )

    fireEvent.focus(screen.getByRole('combobox', { name: 'Programa' }))
    const option = screen.getByRole('option', {
      name: 'Ciência da Computação',
    })
    expect(option.closest('[role="dialog"]')).toBeTruthy()
    await new Promise((resolve) => setTimeout(resolve, 10))
    fireEvent.pointerDown(option)
    fireEvent.click(option)

    expect(onValueChange).toHaveBeenCalledWith('1')
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('keeps its options scrollable inside a modal', () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Selecionar programa</DialogTitle>
          <AutocompleteSelect
            ariaLabel="Programa"
            value=""
            options={Array.from({ length: 20 }, (_, index) => ({
              value: String(index),
              label: `Programa ${index}`,
            }))}
            onValueChange={vi.fn()}
          />
        </DialogContent>
      </Dialog>,
    )

    fireEvent.focus(screen.getByRole('combobox', { name: 'Programa' }))
    const list = screen.getByRole('listbox')

    expect(list.className).toContain('overflow-y-auto')
    expect(list.className).toContain('absolute')
    expect(list.closest('[role="dialog"]')).toBeTruthy()
  })
  it.each(['dialog', 'sheet'] as const)(
    'overlays options and closes them first with Escape in a %s',
    (surface) => {
      const onOpenChange = vi.fn()
      const content = (
        <>
          <AutocompleteSelect
            ariaLabel="Disciplina"
            value=""
            options={[{ value: '1', label: 'Cálculo' }]}
            onValueChange={vi.fn()}
          />
          <button type="button">Salvar</button>
        </>
      )
      render(
        surface === 'dialog' ? (
          <Dialog open onOpenChange={onOpenChange}>
            <DialogContent>
              <DialogTitle>Adicionar</DialogTitle>
              {content}
            </DialogContent>
          </Dialog>
        ) : (
          <Sheet open onOpenChange={onOpenChange}>
            <SheetContent side="bottom">
              <SheetTitle>Adicionar</SheetTitle>
              {content}
            </SheetContent>
          </Sheet>
        ),
      )
      const input = screen.getByRole('combobox', { name: 'Disciplina' })
      fireEvent.focus(input)
      expect(screen.getByRole('listbox').className).toContain('absolute')
      input.focus()
      fireEvent.keyDown(input, { key: 'Escape' })
      expect(screen.queryByRole('listbox')).toBeNull()
      expect(onOpenChange).not.toHaveBeenCalled()
      fireEvent.click(input)
      expect(screen.getByRole('listbox')).toBeTruthy()
    },
  )
  it('chooses the larger available space and updates after scrolling', () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Adicionar</DialogTitle>
          <AutocompleteSelect
            ariaLabel="Disciplina"
            value=""
            options={[{ value: '1', label: 'Cálculo' }]}
            onValueChange={vi.fn()}
          />
        </DialogContent>
      </Dialog>,
    )
    const input = screen.getByRole('combobox', { name: 'Disciplina' })
    const anchor = input.closest('[cmdk-root]') as HTMLElement
    const bounds = vi.spyOn(anchor, 'getBoundingClientRect')
    bounds.mockReturnValue({
      top: 600,
      bottom: 640,
      height: 40,
      left: 0,
      right: 300,
      width: 300,
      x: 0,
      y: 600,
      toJSON: () => ({}),
    })
    fireEvent.focus(input)
    expect(screen.getByRole('listbox').className).toContain('bottom-full')
    bounds.mockReturnValue({
      top: 30,
      bottom: 70,
      height: 40,
      left: 0,
      right: 300,
      width: 300,
      x: 0,
      y: 30,
      toJSON: () => ({}),
    })
    fireEvent.scroll(window)
    expect(screen.getByRole('listbox').className).not.toContain('bottom-full')
    bounds.mockRestore()
  })

  it('expands a compact modal instead of clipping its options', () => {
    render(
      <Dialog open>
        <DialogContent style={{ overflowY: 'auto' }}>
          <DialogTitle>Adicionar disciplina</DialogTitle>
          <AutocompleteSelect
            ariaLabel="Disciplina"
            value=""
            options={Array.from({ length: 20 }, (_, index) => ({
              value: String(index),
              label: `MC${index}`,
            }))}
            onValueChange={vi.fn()}
          />
        </DialogContent>
      </Dialog>,
    )
    const dialog = screen.getByRole('dialog')
    const input = screen.getByRole('combobox', { name: 'Disciplina' })
    const anchor = input.closest('[cmdk-root]') as HTMLElement
    const dialogBounds = vi.spyOn(dialog, 'getBoundingClientRect')
    const anchorBounds = vi.spyOn(anchor, 'getBoundingClientRect')
    dialogBounds.mockReturnValue(new DOMRect(0, 250, 400, 160))
    anchorBounds.mockReturnValue(new DOMRect(0, 330, 350, 40))
    fireEvent.focus(input)
    expect(screen.getByRole('listbox').className).toContain('relative')
    expect(screen.getByRole('listbox').style.height).toBe('234px')

    dialogBounds.mockReturnValue(new DOMRect(0, 0, 400, 700))
    anchorBounds.mockReturnValue(new DOMRect(0, 30, 350, 40))
    fireEvent.scroll(window)
    expect(screen.getByRole('listbox').className).toContain('relative')

    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
    fireEvent.click(input)
    expect(screen.getByRole('listbox').className).toContain('absolute')
    dialogBounds.mockRestore()
    anchorBounds.mockRestore()
  })
})
