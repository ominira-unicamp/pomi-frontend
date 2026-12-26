import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  evaluateIntegralization,
  projectIntegralization,
} from '@pomi/planner-domain/integralization'
import { IntegralizationSuggestion } from './IntegralizationSuggestion'
import { IntegralizationReport, metricLabel } from './IntegralizationReport'
import { IntegralizationCourseDetailsProvider } from './IntegralizationCourseDetails'
import type {
  CatalogProgramId,
  CatalogProgramVariantId,
  CourseId,
} from '@pomi/planner-domain/curriculum'
import type { Metric } from '@pomi/planner-domain/integralization'
import type { IntegralizationInput } from '@/academic-record/integralization/model'
import type { ReactNode } from 'react'
import { publicQueryKeys } from '@/integrations/tanstack-query/queryKeys'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    ...props
  }: {
    children: ReactNode
    'aria-label'?: string
  }) => (
    <a href="/test" aria-label={props['aria-label']}>
      {children}
    </a>
  ),
}))
vi.mock('@/catalog/components/CurriculumPrerequisiteGraph', () => ({
  PrerequisiteGraph: () => null,
}))
vi.mock('@/catalog/components/CatalogProgramCourseDialog', () => ({
  CatalogProgramCourseDialog: ({
    course,
  }: {
    course?: { code: string; name: string }
  }) =>
    course ? (
      <div role="dialog" aria-label={`${course.code} — ${course.name}`} />
    ) : null,
}))
const first = '1' as CourseId
const second = '2' as CourseId
const input: IntegralizationInput = {
  courses: [
    { id: first, code: 'MC102', name: 'Algoritmos', credits: 4 },
    { id: second, code: 'MC202', name: 'Estruturas', credits: 4 },
  ],
  blocks: {
    mandatory: [
      {
        type: 'course',
        source: { type: 'base' },
        selector: { type: 'specificCourse', courseId: first },
      },
    ],
    electives: [
      {
        type: 'electiveCredits',
        source: { type: 'base' },
        requiredCredits: 4,
        eligibleCourses: [{ type: 'specificCourse', courseId: second }],
      },
    ],
  },
  totalCredits: 8,
  extensionHoursRequired: null,
  extensionApplicable: false,
  completeSelection: true,
  historyAvailable: true,
  coverageAvailable: true,
  occurrences: [
    {
      id: '1',
      courseId: first,
      status: 'APPROVED',
      evaluationMode: 'GRADE_AND_ATTENDANCE',
      grade: 8,
      credits: 4,
      origin: 'REGULAR',
      isFromOtherAdmission: false,
      period: null,
      extensionHours: 0,
    },
  ],
  courseDetails: [
    {
      courseId: first,
      evaluationMode: 'GRADE_AND_ATTENDANCE',
      extensionHours: 0,
    },
    {
      courseId: second,
      evaluationMode: 'GRADE_AND_ATTENDANCE',
      extensionHours: 0,
    },
  ],
}
describe('curricular progress presentation', () => {
  it('filters completed suggestion courses, preserves semester numbers and keeps enrolled courses in both views', () => {
    const programId = '1' as CatalogProgramId
    const variantId = '1' as CatalogProgramVariantId
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    client.setQueryData(publicQueryKeys.curriculumSuggestions(programId), [
      {
        id: '1',
        catalogProgramId: programId,
        catalogProgramVariantId: variantId,
        semesters: [
          { semester: 1, electiveCredits: 0, courses: [input.courses[0]] },
          { semester: 3, electiveCredits: 0, courses: [input.courses[1]] },
        ],
      },
    ])
    client.setQueryData(publicQueryKeys.curriculumPrerequisites(2023), {
      rules: [
        {
          courseId: second,
          alternatives: [
            {
              key: 'a',
              allOf: [{ target: { type: 'course', courseId: first } }],
            },
          ],
        },
      ],
    })
    const enrolled: IntegralizationInput = {
      ...input,
      occurrences: [
        ...input.occurrences,
        {
          ...input.occurrences[0],
          id: '2',
          courseId: second,
          status: 'ENROLLED',
          grade: null,
        },
      ],
    }
    const renderView = (view: 'compact' | 'table') => (
      <QueryClientProvider client={client}>
        <IntegralizationCourseDetailsProvider catalogYear={2023}>
          <IntegralizationSuggestion
            selection={{
              catalogProgramId: programId,
              catalogProgramVariantId: variantId,
            }}
            catalogYear={2023}
            input={enrolled}
            result={evaluateIntegralization(enrolled)}
            view={view}
            entryYear={2027}
          />
        </IntegralizationCourseDetailsProvider>
      </QueryClientProvider>
    )
    const { rerender } = render(renderView('compact'))
    expect(screen.queryByText('1º semestre')).toBeNull()
    expect(screen.getByText('3º semestre')).toBeTruthy()
    expect(screen.getByText('1s2028')).toBeTruthy()
    fireEvent.click(
      screen.getByRole('button', { name: /MC202, Estruturas, cursando/ }),
    )
    expect(screen.queryByText('MC102 (cumprido)')).toBeNull()
    expect(screen.queryByText(/Pré-requisitos$/)).toBeNull()
    expect(
      screen.getByRole('dialog', { name: 'MC202 — Estruturas' }),
    ).toBeTruthy()
    rerender(renderView('table'))
    expect(screen.getByRole('table')).toBeTruthy()
    expect(
      screen
        .getByRole('rowgroup')
        .querySelector('[data-prerequisite-course-area]')
        ?.className.includes('space-y-2'),
    ).toBe(false)
    expect(screen.getAllByText('Código')).toHaveLength(1)
    expect(
      screen.getByRole('button', { name: /MC202, Estruturas, cursando/ }),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: /MC102/ })).toBeNull()
    client.clear()
  })
  it('subtracts completed elective credits from the recommended semesters from top to bottom', () => {
    const programId = '1' as CatalogProgramId
    const variantId = '1' as CatalogProgramVariantId
    const electiveInput: IntegralizationInput = {
      ...input,
      occurrences: [
        ...input.occurrences,
        {
          id: '2',
          courseId: second,
          status: 'APPROVED',
          evaluationMode: 'GRADE_AND_ATTENDANCE',
          grade: 8,
          credits: 4,
          origin: 'REGULAR',
          isFromOtherAdmission: false,
          period: null,
          extensionHours: 0,
        },
      ],
    }
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    client.setQueryData(publicQueryKeys.curriculumSuggestions(programId), [
      {
        id: '1',
        catalogProgramId: programId,
        catalogProgramVariantId: variantId,
        semesters: [
          { semester: 1, electiveCredits: 4, courses: [] },
          { semester: 2, electiveCredits: 4, courses: [] },
        ],
      },
    ])
    client.setQueryData(publicQueryKeys.curriculumPrerequisites(2023), {
      rules: [],
    })
    render(
      <QueryClientProvider client={client}>
        <IntegralizationSuggestion
          selection={{
            catalogProgramId: programId,
            catalogProgramVariantId: variantId,
          }}
          catalogYear={2023}
          input={electiveInput}
          result={evaluateIntegralization(electiveInput)}
          view="table"
        />
      </QueryClientProvider>,
    )
    expect(screen.queryByText('1º semestre')).toBeNull()
    expect(screen.getByText('2º semestre')).toBeTruthy()
    expect(screen.getByRole('cell', { name: 'Eletivas' })).toBeTruthy()
    expect(screen.getByRole('cell', { name: '4' })).toBeTruthy()
    expect(
      screen.getByRole('cell', {
        name: 'Recomendados no currículo original; consulte os saldos dos blocos abaixo.',
      }),
    ).toBeTruthy()
    client.clear()
  })
  it('distinguishes zero, unavailable and not applicable metrics', () => {
    const metric: Metric = {
      value: 0,
      numerator: 0,
      denominator: 8,
      status: 'calculated',
      reasons: [],
    }
    expect(metricLabel(metric)).toBe('0,0000')
    expect(metricLabel({ ...metric, value: null, status: 'unavailable' })).toBe(
      'Indisponível',
    )
    expect(
      metricLabel({ ...metric, value: null, status: 'notApplicable' }),
    ).toBe('Não se aplica')
  })
  it('keeps confirmed progress distinct from a future scenario and does not invent grades', () => {
    const projection = projectIntegralization(input, [
      {
        id: 'future',
        label: '2027 · 1º semestre',
        courses: [{ courseId: second }],
      },
    ])
    render(
      <IntegralizationReport
        input={input}
        projection={projection}
        simulation
      />,
    )
    expect(screen.getByText('50%')).toBeTruthy()
    expect(screen.getByText('100%')).toBeTruthy()
    expect(screen.getByText('Sem notas/dados suficientes')).toBeTruthy()
    expect(screen.getByText('CPF')).toBeTruthy()
    expect(evaluateIntegralization(input).earnedCredits).toBe(4)
    expect(input.occurrences).toHaveLength(1)
  })
  it('shows pending requirements and finite eligible options without expansion', () => {
    render(
      <IntegralizationReport
        input={input}
        projection={projectIntegralization(input, [])}
      />,
    )
    const block = screen.getByRole('region', { name: 'Bloco eletivo 1' })
    expect(
      within(block).getByText('Nenhuma disciplina utilizada neste bloco.'),
    ).toBeTruthy()
    expect(
      within(block).getByRole('button', { name: /MC202, Estruturas/ }),
    ).toBeTruthy()
    expect(
      screen.getByText('Consultar obrigatórias cumpridas (1)'),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Pendentes' }))
    expect(
      screen.getByRole('region', { name: 'Disciplinas obrigatórias' }),
    ).toBeTruthy()
  })
  it('presents the current course situation with CPF, enrollment contribution and both requirement views', () => {
    const enrolled: IntegralizationInput = {
      ...input,
      occurrences: [
        ...input.occurrences,
        {
          id: '2',
          courseId: second,
          status: 'ENROLLED',
          evaluationMode: 'GRADE_AND_ATTENDANCE',
          grade: null,
          credits: 4,
          origin: 'REGULAR',
          isFromOtherAdmission: false,
          period: { year: 2026, yearPeriod: 'FIRST_SEMESTER' },
          extensionHours: 0,
        },
      ],
    }
    render(
      <IntegralizationReport
        input={enrolled}
        projection={projectIntegralization(enrolled, [
          {
            id: 'hypothetical',
            label: '2027 · 1º semestre',
            courses: [{ courseId: second }],
          },
        ])}
        periods={[
          {
            id: 'hypothetical',
            label: '2027 · 1º semestre',
            courses: [{ courseId: second }],
          },
        ]}
        simulation
        courseSituation
      />,
    )
    expect(screen.getByText('Atual · CP')).toBeTruthy()
    expect(
      screen.getByText('Se aprovado nas disciplinas em curso · CPF'),
    ).toBeTruthy()
    expect(screen.getByText('Requisitos curriculares')).toBeTruthy()
    expect(screen.getByText(/cumprido com essa aprovação/)).toBeTruthy()
    expect(screen.queryByText('Evolução na matrícula atual')).toBeNull()
    expect(screen.queryByText('Evolução por semestre')).toBeNull()
    expect(screen.queryByText('Última etapa do cenário:')).toBeNull()
    expect(
      screen
        .getByRole('button', { name: 'Pendentes' })
        .getAttribute('aria-pressed'),
    ).toBe('true')
    expect(screen.getByRole('region', { name: 'Bloco eletivo 1' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Todos' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tabela' }))
    expect(screen.getByRole('table')).toBeTruthy()
    expect(
      screen.getByRole('button', { name: /MC202, Estruturas/ }),
    ).toBeTruthy()
  })
  it('counts enrolled mandatory courses and retains the filter when switching views', () => {
    const enrolled: IntegralizationInput = {
      ...input,
      occurrences: [
        {
          ...input.occurrences[0],
          status: 'ENROLLED',
          grade: null,
        },
      ],
    }
    render(
      <IntegralizationReport
        input={enrolled}
        projection={projectIntegralization(enrolled, [])}
        courseSituation
      />,
    )
    const mandatory = screen.getByRole('region', {
      name: 'Disciplinas obrigatórias',
    })
    expect(within(mandatory).getByText(/1 cursando/)).toBeTruthy()
    expect(
      within(mandatory).getByText(/Cursando · podem cumprir se aprovadas/),
    ).toBeTruthy()
    expect(
      screen
        .getByRole('button', { name: 'Pendentes' })
        .getAttribute('aria-pressed'),
    ).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Tabela' }))
    expect(
      screen
        .getByRole('button', { name: 'Pendentes' })
        .getAttribute('aria-pressed'),
    ).toBe('true')
    expect(
      within(mandatory).getByRole('button', { name: /MC102, Algoritmos/ }),
    ).toBeTruthy()
  })
  it('lists elective options before enrolled and completed courses', () => {
    const third = '3' as CourseId
    const fourth = '4' as CourseId
    const enrolled: IntegralizationInput = {
      ...input,
      courses: [
        ...input.courses,
        { id: third, code: 'MC302', name: 'Computação', credits: 4 },
        { id: fourth, code: 'MC402', name: 'Sistemas', credits: 4 },
      ],
      blocks: {
        ...input.blocks,
        electives: [
          {
            ...input.blocks.electives[0],
            requiredCredits: 12,
            eligibleCourses: [
              { type: 'specificCourse', courseId: second },
              { type: 'specificCourse', courseId: third },
              { type: 'specificCourse', courseId: fourth },
            ],
          },
        ],
      },
      totalCredits: 16,
      occurrences: [
        ...input.occurrences,
        {
          ...input.occurrences[0],
          id: '3',
          courseId: third,
        },
        {
          ...input.occurrences[0],
          id: '2',
          courseId: second,
          status: 'ENROLLED',
          grade: null,
        },
      ],
      courseDetails: [
        ...input.courseDetails,
        {
          courseId: third,
          evaluationMode: 'GRADE_AND_ATTENDANCE',
          extensionHours: 0,
        },
        {
          courseId: fourth,
          evaluationMode: 'GRADE_AND_ATTENDANCE',
          extensionHours: 0,
        },
      ],
    }
    render(
      <IntegralizationReport
        input={enrolled}
        projection={projectIntegralization(enrolled, [])}
        courseSituation
      />,
    )
    const block = within(
      screen.getByRole('region', { name: 'Bloco eletivo 1' }),
    )
    const eligible = block.getByRole('heading', {
      name: 'Disciplinas elegíveis (1)',
    })
    const inProgress = block.getByRole('heading', {
      name: 'Disciplinas cursando (1)',
    })
    const completed = block.getByRole('heading', {
      name: 'Disciplinas já cumpridas (1)',
    })
    expect(
      Boolean(
        eligible.compareDocumentPosition(inProgress) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true)
    expect(
      Boolean(
        inProgress.compareDocumentPosition(completed) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true)
  })
  it('does not enumerate the whole catalog for free choice requirements', () => {
    const free = {
      ...input,
      blocks: {
        ...input.blocks,
        electives: [
          {
            ...input.blocks.electives[0],
            eligibleCourses: [{ type: 'anyCourse' as const }],
          },
        ],
      },
    }
    render(
      <IntegralizationReport
        input={free}
        projection={projectIntegralization(free, [])}
      />,
    )
    expect(screen.getByText('Elegibilidade: Qualquer disciplina.')).toBeTruthy()
    expect(
      screen.queryByRole('link', { name: 'Explorar disciplinas elegíveis' }),
    ).toBeNull()
    expect(screen.queryByRole('link', { name: /MC202, Estruturas/ })).toBeNull()
  })
  it('expands prefix electives into a paginated-style course list', () => {
    const prefixInput: IntegralizationInput = {
      ...input,
      courses: [
        input.courses[0],
        { ...input.courses[1], code: 'EP201' },
        { id: '3' as CourseId, code: 'EP202', name: 'Sistemas', credits: 4 },
      ],
      blocks: {
        ...input.blocks,
        electives: [
          {
            ...input.blocks.electives[0],
            eligibleCourses: [{ type: 'prefix', prefix: 'EP' }],
          },
        ],
      },
    }
    render(
      <IntegralizationReport
        input={prefixInput}
        projection={projectIntegralization(prefixInput, [])}
        courseSituation
        catalogYear={2023}
      />,
    )
    const block = within(
      screen.getByRole('region', { name: 'Bloco eletivo 1' }),
    )
    const prefixToggle = block.getByRole('button', {
      name: /EP---\s*Qualquer disciplina com este prefixo \(2\)/,
    })
    expect(prefixToggle.getAttribute('aria-expanded')).toBe('false')
    expect(block.queryByRole('link', { name: 'EP201' })).toBeNull()
    fireEvent.click(prefixToggle)
    expect(prefixToggle.getAttribute('aria-expanded')).toBe('true')
    expect(block.getByRole('button', { name: 'EP201' })).toBeTruthy()
    expect(block.getByRole('button', { name: 'EP202' })).toBeTruthy()
    fireEvent.click(block.getByRole('button', { name: 'EP201' }))
    expect(
      screen.getByRole('dialog', { name: 'EP201 — Estruturas' }),
    ).toBeTruthy()
    expect(
      block.queryByRole('link', { name: 'Explorar disciplinas elegíveis' }),
    ).toBeNull()
  })
  it('respects curricular order even when allocation results have a different order', () => {
    const ordered = {
      ...input,
      electiveLabels: ['Primeiro', 'Segundo'],
      blocks: {
        ...input.blocks,
        electives: [
          { ...input.blocks.electives[0] },
          { ...input.blocks.electives[0] },
        ],
      },
    }
    const projection = projectIntegralization(ordered, [])
    render(
      <IntegralizationReport
        input={ordered}
        projection={{
          ...projection,
          current: {
            ...projection.current,
            electives: [...projection.current.electives].reverse(),
          },
        }}
      />,
    )
    const headings = screen
      .getAllByRole('heading', { level: 4 })
      .map((heading) => heading.textContent)
    expect(headings.indexOf('Primeiro')).toBeLessThan(
      headings.indexOf('Segundo'),
    )
  })
  it('keeps hypothetical stages tabular without presenting them as realized history', () => {
    const periods = [
      {
        id: 'past',
        label: '2024 · 1º semestre',
        period: { year: 2024, yearPeriod: 'FIRST_SEMESTER' as const },
        courses: [{ courseId: second }],
      },
    ]
    render(
      <IntegralizationReport
        input={input}
        projection={projectIntegralization(input, periods)}
        periods={periods}
        simulation
      />,
    )
    expect(screen.getByRole('table')).toBeTruthy()
    expect(screen.getByText(/não reconstituem o CP histórico/)).toBeTruthy()
    expect(screen.queryByText('Realizado')).toBeNull()
    expect(screen.getByText('Conclusão do curso: não determinada')).toBeTruthy()
    expect(
      screen.queryByRole('heading', { name: 'Disciplinas consideradas' }),
    ).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '2024 · 1º semestre' }))
    expect(
      screen.getByRole('heading', { name: 'Disciplinas consideradas (1)' }),
    ).toBeTruthy()
  })
  it('exposes the enrollment assumption that changes the starting base of a dated scenario', () => {
    const enrolled: IntegralizationInput = {
      ...input,
      occurrences: [
        ...input.occurrences,
        {
          ...input.occurrences[0],
          id: '2',
          courseId: second,
          status: 'ENROLLED',
          grade: null,
          period: { year: 2026, yearPeriod: 'FIRST_SEMESTER' },
        },
      ],
    }
    const periods = [
      {
        id: 'future',
        label: '2027 · 1º semestre',
        period: { year: 2027, yearPeriod: 'FIRST_SEMESTER' as const },
        courses: [],
      },
    ]
    render(
      <IntegralizationReport
        input={enrolled}
        projection={projectIntegralization(enrolled, periods)}
        periods={periods}
        simulation
      />,
    )
    const table = screen.getByRole('table')
    expect(
      within(table).getByText('Base do cenário · matrículas anteriores'),
    ).toBeTruthy()
    expect(within(table).getByText('Aprovação presumida')).toBeTruthy()
    expect(within(table).getByRole('cell', { name: '4' })).toBeTruthy()
  })
  it('does not substitute zeros or an empty history when confirmed records are unavailable', () => {
    const missing = { ...input, historyAvailable: false }
    render(
      <IntegralizationReport
        input={missing}
        projection={projectIntegralization(missing, [])}
      />,
    )
    expect(
      screen.getByText(/Histórico indisponível. Créditos cumpridos/),
    ).toBeTruthy()
    expect(
      screen.queryByRole('region', { name: 'Progressão curricular' }),
    ).toBeNull()
  })
})
