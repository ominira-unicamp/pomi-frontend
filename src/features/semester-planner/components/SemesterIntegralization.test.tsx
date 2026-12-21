import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { projectIntegralization } from '@pomi/planner-domain/integralization'
import {
  SemesterIntegralization,
  semesterElectiveBalances,
} from './SemesterIntegralization'
import type { IntegralizationInput } from '@/academic-record/integralization/model'
import type { CourseId } from '@pomi/planner-domain/curriculum'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))

const id = (value: number) => String(value) as CourseId
const input: IntegralizationInput = {
  courses: [1, 2].map((value) => ({
    id: id(value),
    code: `MC${value}`,
    name: `Disciplina ${value}`,
    credits: 4,
  })),
  blocks: {
    mandatory: [],
    electives: [
      {
        type: 'electiveCredits',
        source: { type: 'base' },
        requiredCredits: 8,
        eligibleCourses: [{ type: 'anyCourse' }],
      },
      {
        type: 'electiveCredits',
        source: { type: 'base' },
        requiredCredits: 4,
        eligibleCourses: [{ type: 'specificCourse', courseId: id(1) }],
      },
    ],
  },
  electiveLabels: ['Mesmo título', 'Mesmo título'],
  totalCredits: 12,
  maximumSemesters: 16,
  extensionHoursRequired: 0,
  extensionApplicable: false,
  completeSelection: true,
  historyAvailable: true,
  coverageAvailable: true,
  occurrences: [],
  courseDetails: [],
}
const period = { year: 2027, yearPeriod: 'FIRST_SEMESTER' as const }
const project = (courses: Array<number>, source = input) =>
  projectIntegralization(
    source,
    [
      {
        id: 'semester',
        label: 'Semestre',
        period,
        courses: courses.map((value) => ({ courseId: id(value) })),
      },
    ],
    period,
  )

describe('semester integralization', () => {
  it('matches reordered elective requirements by identity even with repeated labels', () => {
    const balances = [
      ...semesterElectiveBalances(input, project([1, 2])).values(),
    ]
    expect(balances).toEqual([
      'Faltam 8 créditos → 4 após aprovação',
      'Faltam 4 créditos · Conclui com esta seleção',
    ])
  })
  it('preserves the balance without selection and deduplicates selected courses', () => {
    expect([...semesterElectiveBalances(input, project([])).values()]).toEqual([
      'Faltam 8 créditos',
      'Faltam 4 créditos',
    ])
    expect([
      ...semesterElectiveBalances(input, project([1, 1])).values(),
    ]).toEqual([...semesterElectiveBalances(input, project([1])).values()])
  })
  it('does not invent balances while the projection is unavailable', () => {
    expect(semesterElectiveBalances(input).size).toBe(0)
  })
  it('distinguishes completed history from presumed approval in preceding enrollment', () => {
    const occurrence = {
      id: 'a',
      courseId: id(1),
      status: 'ENROLLED' as const,
      evaluationMode: 'GRADE_AND_ATTENDANCE' as const,
      grade: null,
      credits: 4,
      origin: 'REGULAR' as const,
      isFromOtherAdmission: false,
      period: { year: 2026, yearPeriod: 'SECOND_SEMESTER' as const },
      extensionHours: 0,
    }
    const enrolled = { ...input, occurrences: [occurrence] }
    expect(
      [
        ...semesterElectiveBalances(enrolled, project([], enrolled)).values(),
      ][1],
    ).toBe('Concluído com aprovação nas disciplinas cursando')
    const approved = {
      ...input,
      occurrences: [{ ...occurrence, status: 'APPROVED' as const, grade: 8 }],
    }
    expect(
      [
        ...semesterElectiveBalances(approved, project([], approved)).values(),
      ][1],
    ).toBe('Concluído')
  })
  it('shows a compact result and no report, and hides it without selected classes', () => {
    const projection = project([1, 2])
    const impact = {
      result: projection.periods[0],
      state: undefined,
      balances: semesterElectiveBalances(input, projection),
      partial: false,
      partialReasons: [],
      program: undefined,
      profile: undefined,
      hasSelection: true,
      extensionGain: 0,
    }
    const view = render(
      <SemesterIntegralization impact={impact} onConfigure={vi.fn()} />,
    )
    expect(screen.getByText('+8 créditos')).toBeTruthy()
    expect(screen.getByText('0% → 66,7%')).toBeTruthy()
    const bar = screen.getByRole('img', { name: /Progressão curricular:/ })
    expect(bar.getAttribute('aria-label')).toContain('33,3% restante')
    expect(bar.querySelectorAll('rect')).toHaveLength(2)
    expect(screen.getByText('Créditos úteis adicionais')).toBeTruthy()
    expect(screen.getByText('Obrigatórias atendidas')).toBeTruthy()
    expect(screen.queryByText('Indicadores e prazos')).toBeNull()
    view.rerender(
      <SemesterIntegralization
        impact={{ ...impact, hasSelection: false }}
        onConfigure={vi.fn()}
      />,
    )
    expect(screen.queryByLabelText('Impacto na integralização')).toBeNull()
  })
  it('keeps unavailable results separate from zero and provides guide configuration', () => {
    const configure = vi.fn()
    render(
      <SemesterIntegralization
        impact={{
          result: undefined,
          state:
            'Histórico indisponível para calcular o impacto na integralização.',
          balances: new Map(),
          partial: false,
          partialReasons: [],
          program: undefined,
          profile: undefined,
          hasSelection: true,
          extensionGain: 0,
        }}
        onConfigure={configure}
      />,
    )
    expect(screen.getByRole('status').textContent).toContain(
      'Histórico indisponível',
    )
    expect(screen.queryByText('+0 créditos')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Configurar guia' }))
    expect(configure).toHaveBeenCalledOnce()
  })
  it('shows useful extension gains and explains partial estimates on focus', async () => {
    const projection = project([1])
    render(
      <SemesterIntegralization
        impact={{
          result: projection.periods[0],
          state: undefined,
          balances: new Map(),
          partial: true,
          partialReasons: [...projection.periods[0].after.issues],
          program: undefined,
          profile: undefined,
          hasSelection: true,
          extensionGain: 30,
        }}
        onConfigure={vi.fn()}
      />,
    )
    expect(screen.getByText('+30 h')).toBeTruthy()
    expect(screen.getByText(/Estimativa parcial/)).toBeTruthy()
    const info = screen.getByRole('button', {
      name: 'Por que a estimativa é parcial?',
    })
    fireEvent.focus(info)
    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip.textContent).toContain(projection.periods[0].after.issues[0])
    expect(tooltip.textContent).not.toContain('Histórico indisponível')
  })
  it('keeps assumptions accessible by clicking the information control', async () => {
    const projection = project([1])
    render(
      <SemesterIntegralization
        impact={{
          result: projection.periods[0],
          state: undefined,
          balances: new Map(),
          partial: false,
          partialReasons: [],
          program: undefined,
          profile: undefined,
          hasSelection: true,
          extensionGain: 0,
        }}
        onConfigure={vi.fn()}
      />,
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Premissas do cálculo' }),
    )
    const info = await screen.findByRole('tooltip')
    expect(info.textContent).toContain(
      'não garante aprovação, matrícula ou conclusão oficial',
    )
    expect(screen.queryByText('Estimativa parcial')).toBeNull()
  })
  it('does not invent a progress bar when the curricular total is unavailable', () => {
    const projection = project([1])
    const result = projection.periods[0]
    render(
      <SemesterIntegralization
        impact={{
          result: {
            ...result,
            after: { ...result.after, cp: { ...result.after.cp, value: null } },
          },
          state: undefined,
          balances: new Map(),
          partial: true,
          partialReasons: ['Total de créditos indisponível.'],
          program: undefined,
          profile: undefined,
          hasSelection: true,
          extensionGain: 0,
        }}
        onConfigure={vi.fn()}
      />,
    )
    expect(
      screen.queryByRole('img', { name: /Progressão curricular:/ }),
    ).toBeNull()
    expect(screen.getByText('0% → —')).toBeTruthy()
  })
  it('warns that enrollment blockers remain included without changing the projection', () => {
    const projection = project([1])
    const impact = {
      result: projection.periods[0],
      state: undefined,
      balances: new Map(),
      partial: false,
      partialReasons: [],
      program: undefined,
      profile: undefined,
      hasSelection: true,
      extensionGain: 0,
    }
    const view = render(
      <SemesterIntegralization
        impact={impact}
        onConfigure={vi.fn()}
        hasEnrollmentImpediments
      />,
    )
    expect(
      screen.getByText(
        'A projeção inclui disciplinas com impedimentos de matrícula.',
      ),
    ).toBeTruthy()
    expect(screen.getByText('+4 créditos')).toBeTruthy()
    view.rerender(
      <SemesterIntegralization impact={impact} onConfigure={vi.fn()} />,
    )
    expect(
      screen.queryByText(
        'A projeção inclui disciplinas com impedimentos de matrícula.',
      ),
    ).toBeNull()
    expect(screen.getByText('+4 créditos')).toBeTruthy()
  })
})
