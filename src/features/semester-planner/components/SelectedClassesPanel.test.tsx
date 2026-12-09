import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { SelectedClassesPanel } from './SelectedClassesPanel'

it('shows pending prerequisites and reservation mismatch for selected classes', () => {
  render(
    <SelectedClassesPanel
      selectedClasses={[
        {
          id: 1,
          courseId: 2,
          courseCode: 'MC102',
          code: 'A',
          professors: [],
          reservationPrograms: [{ id: 1, code: 34, name: 'Computação' }],
        },
      ]}
      coursesById={new Map()}
      meetings={[]}
      eligibility={{
        prerequisites: new Map([
          [
            2,
            {
              status: 'pending',
              label: 'Pré-requisitos pendentes no histórico',
              alternatives: [],
            },
          ],
        ]),
        reservations: new Map([
          [1, { status: 'mismatch', label: 'Reserva incompatível' }],
        ]),
      }}
      onOpen={vi.fn()}
      onShowAlternatives={vi.fn()}
      onRemove={vi.fn()}
    />,
  )
  expect(screen.getByText('Pré-requisitos pendentes no histórico')).toBeTruthy()
  expect(screen.getByText('Reserva de curso não atendida')).toBeTruthy()
  expect(screen.getByText('Pré-requisito não cumprido')).toBeTruthy()
})

it('keeps cards, credits, grouped schedules and both actions available on every viewport', () => {
  const onOpen = vi.fn(),
    onRemove = vi.fn(),
    onShowAlternatives = vi.fn()
  render(
    <SelectedClassesPanel
      selectedClasses={[
        { id: 1, courseId: 2, courseCode: 'MC102', code: 'A', professors: [] },
      ]}
      coursesById={
        new Map([
          [
            2,
            {
              id: 2,
              code: 'MC102',
              name: 'Algoritmos e Programação de Computadores',
              credits: 6,
            },
          ],
        ])
      }
      meetings={[
        {
          id: 1,
          classId: 1,
          dayOfWeek: 'TUESDAY',
          start: '08:00',
          end: '10:00',
          roomCode: 'CB01',
        },
        {
          id: 2,
          classId: 1,
          dayOfWeek: 'THURSDAY',
          start: '08:00',
          end: '10:00',
          roomCode: 'CB01',
        },
      ]}
      onOpen={onOpen}
      onRemove={onRemove}
      onShowAlternatives={onShowAlternatives}
    />,
  )
  expect(screen.getByRole('article', { name: 'MC102 · Turma A' })).toBeTruthy()
  expect(screen.getByText('6 créditos')).toBeTruthy()
  expect(
    screen.getByText('Algoritmos e Programação de Computadores'),
  ).toBeTruthy()
  const schedule = screen.getByText('Ter, Qui · 08:00–10:00').parentElement!
  expect(within(schedule).getByText('CB01')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Trocar' }))
  fireEvent.click(screen.getByRole('button', { name: 'Remover' }))
  fireEvent.click(screen.getByRole('button', { name: 'MC102 · Turma A' }))
  expect(onShowAlternatives).toHaveBeenCalledWith(2)
  expect(onRemove).toHaveBeenCalledWith(1)
  expect(onOpen).toHaveBeenCalledWith(1)
  expect(screen.queryByText('Pré-requisito não cumprido')).toBeNull()
  expect(screen.getByRole('article').querySelector('div.border-t')).toBeNull()
})

it('shows a conflict on both affected cards and keeps a conditional prerequisite distinct from a blocker', () => {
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
  render(
    <SelectedClassesPanel
      selectedClasses={[a, b]}
      coursesById={new Map()}
      meetings={[]}
      eligibility={{
        prerequisites: new Map([
          [11, { status: 'pending', label: 'Pendente', alternatives: [] }],
        ]),
        reservations: new Map(),
        conditionalPrerequisites: new Set([11]),
      }}
      conflicts={[
        { key: '1:2', classItem: a, conflictingClass: b, occurrences: [] },
      ]}
      onOpen={vi.fn()}
      onShowAlternatives={vi.fn()}
      onRemove={vi.fn()}
    />,
  )
  expect(screen.getByText('Conflito com CE738 · Turma D')).toBeTruthy()
  expect(screen.getByText('Conflito com MC750 · Turma A')).toBeTruthy()
  expect(
    screen.getByText('Pré-requisito depende de aprovação anterior'),
  ).toBeTruthy()
  expect(screen.queryByText('Pré-requisito não cumprido')).toBeNull()
})

it('lists effective blockers before reservation restrictions and identifies conflicts compactly', () => {
  const a = {
    id: 1,
    courseId: 11,
    courseCode: 'MC750',
    code: 'A',
    professors: [],
    reservationPrograms: [{ id: 1, code: 34, name: 'Computação' }],
  }
  const b = {
    id: 2,
    courseId: 12,
    courseCode: 'CE738',
    code: 'D',
    professors: [],
  }
  render(
    <SelectedClassesPanel
      selectedClasses={[a, b]}
      coursesById={new Map()}
      meetings={[]}
      eligibility={{
        prerequisites: new Map([
          [11, { status: 'pending', label: 'Pendentes', alternatives: [] }],
        ]),
        reservations: new Map([
          [1, { status: 'mismatch', label: 'Reserva incompatível' }],
        ]),
      }}
      conflicts={[
        { key: '1:2', classItem: a, conflictingClass: b, occurrences: [] },
      ]}
      onOpen={vi.fn()}
      onShowAlternatives={vi.fn()}
      onRemove={vi.fn()}
    />,
  )
  const card = screen.getByRole('article', { name: 'MC750 · Turma A' })
  const blocker = within(card).getByText('Pré-requisito não cumprido')
  const conflict = within(card).getByText('Conflito com CE738 · Turma D')
  const reservation = within(card).getByText('Reserva de curso não atendida')
  expect(
    blocker.compareDocumentPosition(conflict) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    conflict.compareDocumentPosition(reservation) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

it('sinaliza turma inativa preservada e permite sua remoção', () => {
  const onRemove = vi.fn()
  render(
    <SelectedClassesPanel
      selectedClasses={[
        {
          id: 77,
          courseId: 2,
          courseCode: 'MC102',
          code: 'X',
          isActive: false,
          professors: [],
        },
      ]}
      coursesById={new Map()}
      meetings={[]}
      onOpen={vi.fn()}
      onShowAlternatives={vi.fn()}
      onRemove={onRemove}
    />,
  )
  expect(screen.getByText('Turma inativa')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /remover/i }))
  expect(onRemove).toHaveBeenCalledWith(77)
})
