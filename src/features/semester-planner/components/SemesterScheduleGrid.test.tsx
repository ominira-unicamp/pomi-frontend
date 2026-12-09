import { createRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SemesterScheduleGrid } from './SemesterScheduleGrid'
import type { ClassMeeting, SemesterClass } from '@pomi/planner-domain/semester'

describe('SemesterScheduleGrid course preview', () => {
  it('shows aggregated intervals and gives a specific class preview priority', () => {
    const meeting: ClassMeeting = {
      id: 1,
      classId: 1,
      dayOfWeek: 'MONDAY',
      start: '10:00',
      end: '12:00',
      roomCode: '',
    }
    const classItem: SemesterClass = {
      id: 1,
      courseId: 1,
      courseCode: 'MC102',
      code: 'A',
      professors: [],
    }
    const props = {
      selectedClasses: [],
      meetings: [meeting],
      coursesById: new Map(),
      conflictingClassIds: new Set<number>(),
      filterDays: ['MONDAY'],
      timePeriods: [],
      onToggleFilterDay: vi.fn(),
      coursePreview: {
        code: 'MC102',
        meetings: [{ ...meeting, classCodes: ['A'] }],
      },
      selection: {
        ref: createRef<HTMLDivElement>(),
        highlightedDayIndexes: [],
        isDragging: false,
        onPointerDown: vi.fn(),
        onPointerMove: vi.fn(),
        onPointerUp: vi.fn(),
        onPointerCancel: vi.fn(),
      },
      isClassSelectionEnabled: false,
      onSelectedClassClick: vi.fn(),
    }
    const { rerender } = render(<SemesterScheduleGrid {...props} />)
    const monday = screen.getByRole('button', {
      name: 'Filtrar Segunda-feira',
      hidden: true,
    })
    expect(monday.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(monday)
    expect(props.onToggleFilterDay).toHaveBeenCalledWith('MONDAY')
    expect(
      screen.getByLabelText('Horários possíveis de MC102: turmas A'),
    ).toBeTruthy()
    rerender(<SemesterScheduleGrid {...props} previewClass={classItem} />)
    expect(
      screen.queryByLabelText('Horários possíveis de MC102: turmas A'),
    ).toBeNull()
    expect(screen.getByText('MC102 · A')).toBeTruthy()
    rerender(<SemesterScheduleGrid {...props} selectedClasses={[classItem]} />)
    const aggregate = screen.getByLabelText(
      'Horários possíveis de MC102: turmas A',
    )
    const selected = screen.getByTitle('MC102 — Turma A')
    expect(aggregate.style.width).toBe(selected.style.width)
    expect(aggregate.style.left).not.toBe(selected.style.left)
    rerender(
      <SemesterScheduleGrid
        {...props}
        selectedClasses={[classItem]}
        previewClass={classItem}
      />,
    )
    const individual = screen.getByText('MC102 · A', { selector: 'div' })
    expect(individual.style.left).not.toBe(
      screen.getByTitle('MC102 — Turma A').style.left,
    )
    const selection = {
      ...props.selection,
      activeSelection: { startDay: 0, endDay: 0, startRow: 1, endRow: 3 },
      highlightedDayIndexes: [0],
    }
    rerender(<SemesterScheduleGrid {...props} selection={selection} />)
    expect(selection.ref.current?.children).toHaveLength(1)
    fireEvent.pointerDown(selection.ref.current!)
    expect(selection.onPointerDown).not.toHaveBeenCalled()
    rerender(
      <SemesterScheduleGrid
        {...props}
        selection={selection}
        isClassSelectionEnabled
      />,
    )
    fireEvent.pointerDown(selection.ref.current!)
    expect(selection.onPointerDown).toHaveBeenCalledOnce()
    rerender(
      <SemesterScheduleGrid
        {...props}
        filterDays={[]}
        timePeriods={['morning', 'evening']}
      />,
    )
    expect(screen.getByText('08:00').className).toContain('text-primary')
    expect(screen.getByText('14:00').className).not.toContain('text-primary')
    expect(screen.getByText('19:00').className).toContain('text-primary')
    expect(props.selection.ref.current?.children).toHaveLength(2)
    const otherClass = {
      ...classItem,
      id: 2,
      courseId: 2,
      courseCode: 'MA111',
      code: 'B',
    }
    rerender(
      <SemesterScheduleGrid
        {...props}
        coursePreview={undefined}
        selectedClasses={[classItem, otherClass]}
        meetings={[
          { ...meeting, roomCode: 'CB01' },
          { ...meeting, id: 2, roomCode: 'CB02' },
          { ...meeting, id: 3, classId: 2 },
        ]}
      />,
    )
    const firstBlock = screen.getByTitle('MC102 — Turma A')
    const secondBlock = screen.getByTitle('MA111 — Turma B')
    expect(firstBlock.style.left).not.toBe(secondBlock.style.left)
    expect(firstBlock.textContent).toContain('CB01, CB02')
    rerender(
      <SemesterScheduleGrid
        {...props}
        filterDays={[]}
        timePeriods={['evening', 'afternoon']}
      />,
    )
    expect(props.selection.ref.current?.children).toHaveLength(1)
    expect(screen.getByText('14:00').className).toContain('text-primary')
    expect(screen.getByText('19:00').className).toContain('text-primary')
    rerender(
      <SemesterScheduleGrid
        {...props}
        selection={{ ...selection, highlightedDayIndexes: [0, 1, 3] }}
      />,
    )
    expect(props.selection.ref.current?.children).toHaveLength(2)
  })
})
