import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { DatePickerButton } from './DatePickerButton'

it('opens a localized calendar and selects the date directly without a permanently visible date field', async () => {
  const change = vi.fn()
  render(
    <DatePickerButton
      label="Escolher data"
      value="2026-12-07"
      onChange={change}
    />,
  )
  expect(
    screen.getByRole('button', { name: 'Escolher data' }).textContent,
  ).toContain('07/12/2026')
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Escolher data' }))
  const dialog = await screen.findByRole('dialog')
  const selected = within(dialog).getByRole('button', {
    name: 'segunda-feira, 7 de dezembro de 2026',
  })
  selected.focus()
  fireEvent.keyDown(selected, { key: 'ArrowRight' })
  await waitFor(() =>
    expect(document.activeElement?.getAttribute('aria-label')).toBe(
      'terça-feira, 8 de dezembro de 2026',
    ),
  )
  fireEvent.click(document.activeElement!)
  expect(change).toHaveBeenCalledWith('2026-12-08')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})
