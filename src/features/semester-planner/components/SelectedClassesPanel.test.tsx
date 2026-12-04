import { render, screen } from '@testing-library/react'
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
  expect(screen.getByText('Viola reserva de curso')).toBeTruthy()
})
