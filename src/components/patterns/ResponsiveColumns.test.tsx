import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { ResponsiveColumns } from './ResponsiveColumns'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('keeps a single mounted section and its state while changing the reading order with available width', () => {
  let width = 500
  let resize = () => {}
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({
      width,
      height: 200,
      top: 0,
      left: 0,
      right: width,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }),
  )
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
  function Counter() {
    const [count, setCount] = useState(0)
    return <button onClick={() => setCount(count + 1)}>Refeição {count}</button>
  }
  render(
    <ResponsiveColumns
      items={[
        { id: 'agenda', column: 'main', content: <p>Agenda</p> },
        { id: 'meals', column: 'secondary', content: <Counter /> },
        { id: 'plans', column: 'main', content: <p>Planos</p> },
      ]}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Refeição 0' }))
  const control = screen.getByRole('button', { name: 'Refeição 1' })
  expect(
    screen.getByText('Agenda').compareDocumentPosition(control) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  width = 1100
  act(() => resize())
  expect(screen.getByRole('button', { name: 'Refeição 1' })).toBe(control)
  expect(
    screen.getByText('Planos').compareDocumentPosition(control) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  width = 500
  act(() => resize())
  expect(screen.getByRole('button', { name: 'Refeição 1' })).toBe(control)
  expect(
    control.compareDocumentPosition(screen.getByText('Planos')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})
