import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ClassActions } from './ClassActions'
import type { Class } from '@ominira/pomi-sdk/generated/data'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('adapta as turmas à largura disponível sem perder o acesso ao redimensionar', () => {
  let width = 400
  let resize = () => {}
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(
    () => width,
  )
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(180)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback
      }
      observe() {}
      disconnect() {}
    },
  )
  const items = ['A', 'B-ESPECIAL', 'NOTURNA'].map((code, index) => ({
    id: index + 1,
    code,
    courseCode: 'MC030',
  })) as Array<Class>
  const onOpen = vi.fn()
  render(
    <ClassActions
      items={items}
      context="MC030, 2026 · 2º semestre"
      onOpenClass={onOpen}
    />,
  )
  expect(
    screen.getAllByRole('button', { name: /Consultar turma/ }),
  ).toHaveLength(3)
  act(() => {
    width = 120
    resize()
  })
  expect(screen.queryByRole('button', { name: /Consultar turma/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /3 turmas de MC030/ }))
  fireEvent.click(
    screen.getByRole('button', { name: 'Consultar turma NOTURNA de MC030' }),
  )
  expect(onOpen).toHaveBeenCalledWith(3)
  act(() => {
    width = 400
    resize()
  })
  expect(
    screen.getAllByRole('button', { name: /Consultar turma/ }),
  ).toHaveLength(3)
})
