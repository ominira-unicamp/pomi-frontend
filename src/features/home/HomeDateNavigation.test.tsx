import { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { HomeDateNavigation } from './HomeDateNavigation'

function Example() {
  const [selected, setSelected] = useState('2026-12-31')
  return (
    <>
      <output aria-label="Data selecionada">{selected}</output>
      <HomeDateNavigation
        today="2026-12-31"
        selectedDate={selected}
        onDateChange={setSelected}
        scheduledDays={['THURSDAY']}
      />
    </>
  )
}

it('keeps one temporal control across weeks and years, opens arbitrary dates and returns to today', async () => {
  render(<Example />)
  expect(screen.queryByRole('button', { name: 'Hoje' })).toBeNull()
  const day = screen.getByRole('button', {
    name: 'quinta-feira, 31 de dezembro',
  })
  expect(day.getAttribute('aria-pressed')).toBe('true')
  expect(day.querySelector('.bg-primary-foreground')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Próxima semana' }))
  expect(screen.getByLabelText('Data selecionada').textContent).toBe(
    '2027-01-07',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Semana anterior' }))
  expect(screen.getByLabelText('Data selecionada').textContent).toBe(
    '2026-12-31',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Escolher data' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Ano'), {
    target: { value: '2027' },
  })
  fireEvent.blur(within(dialog).getByLabelText('Ano'))
  fireEvent.change(within(dialog).getByLabelText('Mês'), {
    target: { value: '0' },
  })
  fireEvent.click(
    within(dialog).getByRole('button', {
      name: 'sexta-feira, 15 de janeiro de 2027',
    }),
  )
  expect(screen.getByLabelText('Data selecionada').textContent).toBe(
    '2027-01-15',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Hoje' }))
  expect(screen.getByLabelText('Data selecionada').textContent).toBe(
    '2026-12-31',
  )
  expect(screen.getAllByRole('button', { name: 'Escolher data' })).toHaveLength(
    1,
  )
})
