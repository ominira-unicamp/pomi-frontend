import { render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { PlannerSelectionTray } from './PlannerSelectionTray'

vi.mock('./SelectedClassesPanel', () => ({
  SelectedClassesPanel: () => <div>Listagem preservada</div>,
}))

it('leads with the title and keeps semester totals separate from the curricular summary', () => {
  render(
    <PlannerSelectionTray
      summary={{ disciplines: 1, credits: 4, weeklyMinutes: 120, conflicts: 2 }}
      selectedClasses={[
        {
          id: 1,
          courseId: 2,
          courseCode: 'MC102',
          code: 'A',
          professors: [],
          reservationPrograms: [],
        },
      ]}
      coursesById={new Map()}
      meetings={[]}
      conflicts={[]}
      onOpen={vi.fn()}
      onShowAlternatives={vi.fn()}
      onRemove={vi.fn()}
      integralization={
        <section aria-label="Resumo curricular">Impacto curricular</section>
      }
    />,
  )
  const title = screen.getByRole('heading', { name: 'Minhas turmas (1)' })
  const header = title.closest('header')!
  expect(header.firstElementChild).toBe(title)
  expect(within(header).getByText('créditos')).toBeTruthy()
  expect(within(header).getByText('semanais')).toBeTruthy()
  expect(within(header).queryByText('pares em conflito')).toBeNull()
  expect(within(header).queryByText('disciplinas')).toBeNull()
  expect(within(header).queryByText('Impacto curricular')).toBeNull()
  expect(
    screen.queryByRole('region', { name: 'Viabilidade da matrícula' }),
  ).toBeNull()
  expect(screen.getByText('Listagem preservada')).toBeTruthy()
})

it('summarizes a pair once before the cards and reports enrollment blockers to the projection', () => {
  const a = {
    id: 1,
    courseId: 11,
    courseCode: 'MC750',
    code: 'A',
    professors: [],
  }
  const b = {
    id: 2,
    courseId: 12,
    courseCode: 'CE738',
    code: 'D',
    professors: [],
  }
  const integralization = vi.fn(() => <div>Projeção</div>)
  render(
    <PlannerSelectionTray
      summary={{ disciplines: 2, credits: 8, weeklyMinutes: 240, conflicts: 2 }}
      selectedClasses={[a, b]}
      coursesById={new Map()}
      meetings={[]}
      conflicts={['TUESDAY', 'THURSDAY'].map((day) => ({
        key: day,
        classItem: a,
        conflictingClass: b,
        dayOfWeek: day as 'TUESDAY' | 'THURSDAY',
        dayLabel: day,
        start: '14:00',
        end: '16:00',
      }))}
      onOpen={vi.fn()}
      onRemove={vi.fn()}
      onShowAlternatives={vi.fn()}
      eligibility={{
        prerequisites: new Map([
          [11, { status: 'pending', label: 'Pendentes', alternatives: [] }],
        ]),
        reservations: new Map([
          [2, { status: 'mismatch', label: 'Reserva incompatível' }],
        ]),
      }}
      integralization={integralization}
    />,
  )
  expect(screen.getByText('turma com pré-requisito não cumprido')).toBeTruthy()
  expect(screen.getByText('turma com restrição de reserva')).toBeTruthy()
  expect(screen.getByText('par de turmas em conflito')).toBeTruthy()
  expect(
    screen
      .getByText('par de turmas em conflito')
      .parentElement?.querySelector('dd')?.textContent,
  ).toBe('1')
  expect(
    screen.getAllByRole('button', { name: 'Ver alternativas' }),
  ).toHaveLength(1)
  expect(screen.getByText('Ter, Qui · 14:00–16:00')).toBeTruthy()
  expect(integralization).toHaveBeenCalledWith(true)
  expect(
    screen
      .getByRole('region', { name: 'Viabilidade da matrícula' })
      .compareDocumentPosition(screen.getByText('Listagem preservada')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})
