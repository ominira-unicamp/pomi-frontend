import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { HistoryImportDialog } from './HistoryImportDialog'
import type { StudentCourseAttempt } from '@/academic-record/data/studentApi'
import type { StudentHistoryParseResult } from '@/academic-record/historyImport/studentHistoryParser'

const layout = vi.hoisted(() => ({ desktop: true }))
vi.mock('@/hooks/useDesktopLayout', () => ({
  useDesktopLayout: () => layout.desktop,
}))
const value = {
  value: {
    format: 'pomi-student-history',
    version: 1,
    student: { ra: '123456' },
    semesters: [
      {
        year: 2026,
        yearPeriod: 'FIRST_SEMESTER',
        courses: [
          {
            code: 'MC102',
            name: 'Algoritmos',
            status: 'APPROVED',
            grade: 8,
            credits: 6,
          },
          {
            code: 'MC202',
            name: 'Estruturas',
            status: 'APPROVED',
            grade: 9,
            credits: 6,
          },
          {
            code: 'MC302',
            name: 'Programação',
            status: 'APPROVED',
            grade: 7,
            credits: 6,
          },
        ],
      },
    ],
  },
  warnings: [],
} as unknown as StudentHistoryParseResult
const attempts = [
  {
    id: 1,
    course: { code: 'MC202', credits: 6 },
    status: 'APPROVED',
    grade: null,
    class: null,
    studyPeriod: { year: 2026, yearPeriod: 'FIRST_SEMESTER' },
  },
  {
    id: 2,
    course: { code: 'MC302', credits: 6 },
    status: 'APPROVED',
    grade: 5,
    class: null,
    studyPeriod: { year: 2026, yearPeriod: 'FIRST_SEMESTER' },
  },
] as unknown as Array<StudentCourseAttempt>

describe('history import review', () => {
  it('keeps deselected creations visible and sends complements plus explicitly selected conflicts', () => {
    const confirm = vi.fn()
    render(
      <HistoryImportDialog
        value={value}
        attempts={attempts}
        importing={false}
        onOpenChange={vi.fn()}
        onConfirm={confirm}
      />,
    )
    const newItems = screen.getByRole('region', {
      name: 'Novos registros',
    })
    fireEvent.click(
      within(newItems).getByRole('checkbox', { name: /Importar MC102/ }),
    )
    expect(within(newItems).getByText('MC102 — Algoritmos')).toBeTruthy()
    expect(
      within(newItems)
        .getByRole('checkbox', { name: /Importar MC102/ })
        .getAttribute('aria-checked'),
    ).toBe('false')
    const conflicts = screen.getByRole('region', { name: 'Divergências' })
    fireEvent.click(
      within(conflicts).getByRole('checkbox', { name: /Importar MC302/ }),
    )
    expect(
      within(conflicts)
        .getByRole('checkbox', { name: /Importar MC302/ })
        .getAttribute('aria-checked'),
    ).toBe('true')
    fireEvent.click(
      screen.getByRole('button', { name: 'Importar 2 registros' }),
    )
    expect(
      confirm.mock.calls[0][0].semesters[0].courses.map(
        (course: { code: string }) => course.code,
      ),
    ).toEqual(['MC202', 'MC302'])
  })
  it('expands comparison independently and supports clearing and restoring a group', () => {
    render(
      <HistoryImportDialog
        value={value}
        attempts={attempts}
        importing={false}
        onOpenChange={vi.fn()}
        onConfirm={vi.fn()}
      />,
    )
    const complements = screen.getByRole('region', {
      name: 'Completar registros',
    })
    const checkbox = within(complements).getByRole('checkbox', {
      name: /Importar MC202/,
    })
    expect(within(complements).queryByText('Ver comparação')).toBeNull()
    expect(checkbox.getAttribute('aria-checked')).toBe('true')
    expect(within(complements).getByText('Preencher nota: 9')).toBeTruthy()
    fireEvent.click(
      within(complements).getByRole('checkbox', { name: /Selecionar todos/ }),
    )
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Novos registros' })).getByRole(
        'checkbox',
        { name: /Selecionar todos/ },
      ),
    )
    expect(screen.getByText('Nenhum registro selecionado')).toBeTruthy()
    expect(
      screen
        .getByRole('button', { name: 'Importar 0 registros' })
        .hasAttribute('disabled'),
    ).toBe(true)
    fireEvent.click(
      within(complements).getByRole('checkbox', { name: /Selecionar todos/ }),
    )
    expect(
      screen
        .getByRole('button', { name: 'Importar 1 registro' })
        .hasAttribute('disabled'),
    ).toBe(false)
  })

  it('locks selection while saving and omits comparison access', () => {
    render(
      <HistoryImportDialog
        value={value}
        attempts={attempts}
        importing
        onOpenChange={vi.fn()}
        onConfirm={vi.fn()}
      />,
    )
    expect(
      screen
        .getAllByRole('checkbox')
        .every((checkbox) => checkbox.hasAttribute('disabled')),
    ).toBe(true)
    expect(
      screen
        .getByRole('button', { name: 'Salvando…' })
        .hasAttribute('disabled'),
    ).toBe(true)
    expect(screen.queryByText('Ver comparação')).toBeNull()
  })
  it('explains removals, preservation and additional fields in the mobile sheet', () => {
    layout.desktop = false
    try {
      const changed = structuredClone(attempts)
      changed[1] = {
        ...changed[1],
        grade: 5,
        origin: 'REGULAR',
        class: { code: 'B' },
      } as unknown as StudentCourseAttempt
      const incoming = { ...structuredClone(value) }
      incoming.value = {
        ...incoming.value,
        semesters: incoming.value.semesters.map((semester) => ({
          ...semester,
          courses: semester.courses.map((course, index) =>
            index === 2 ? { ...course, grade: null } : course,
          ),
        })),
      }
      render(
        <HistoryImportDialog
          value={incoming}
          attempts={changed}
          importing={false}
          onOpenChange={vi.fn()}
          onConfirm={vi.fn()}
        />,
      )
      const conflicts = screen.getByRole('region', { name: 'Divergências' })
      expect(
        within(conflicts).getByText(/Nota: o valor atual será removido/),
      ).toBeTruthy()
      expect(
        within(conflicts).getByText(/Origem: o valor atual será mantido/),
      ).toBeTruthy()
      expect(within(conflicts).getByText(/\+1 campos/)).toBeTruthy()
      expect(within(conflicts).queryByText('Ver comparação')).toBeNull()
      expect(
        screen.getByRole('button', { name: 'Importar 2 registros' }),
      ).toBeTruthy()
    } finally {
      layout.desktop = true
    }
  })

  it('keeps duplicates and ambiguous matches out of the payload', () => {
    const incoming = { ...structuredClone(value) }
    incoming.value = {
      ...incoming.value,
      semesters: incoming.value.semesters.map((semester) => ({
        ...semester,
        courses: [...semester.courses, semester.courses[0]],
      })),
    }
    const confirm = vi.fn()
    render(
      <HistoryImportDialog
        value={incoming}
        attempts={[...attempts, { ...attempts[1], id: 3 }]}
        importing={false}
        onOpenChange={vi.fn()}
        onConfirm={confirm}
      />,
    )
    const manual = screen.getByRole('region', {
      name: 'Requerem revisão manual',
    })
    expect(within(manual).queryByRole('checkbox')).toBeNull()
    const repeated = screen
      .getByText('Repetidos no arquivo (1)')
      .closest('details')!
    expect(repeated.open).toBe(false)
    expect(within(repeated).queryByRole('checkbox')).toBeNull()
    fireEvent.click(
      screen.getByRole('button', { name: 'Importar 2 registros' }),
    )
    expect(
      confirm.mock.calls[0][0].semesters[0].courses.map(
        (course: { code: string }) => course.code,
      ),
    ).toEqual(['MC102', 'MC202'])
  })
})
