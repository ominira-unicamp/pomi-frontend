import { fireEvent, render, screen } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { AutocompleteSelect } from './AutocompleteSelect'
import { Dialog, DialogContent, DialogTitle } from './ui/dialog'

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
    expect(list.className).toContain('relative')
    expect(list.closest('[role="dialog"]')).toBeTruthy()
  })
})
