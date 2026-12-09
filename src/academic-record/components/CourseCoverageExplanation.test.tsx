import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import {
  calculateAcademicCoverage,
  createCoverageIndex,
} from '@pomi/planner-domain/academic-coverage'
import { SemesterPrerequisiteDetails } from '@/features/semester-planner/components/SemesterEligibilityDetails'
import { SelectedClassesPanel } from '@/features/semester-planner/components/SelectedClassesPanel'
import { ClassesGuidePanel } from '@/features/semester-planner/components/ClassesGuidePanel'

const index = createCoverageIndex([
  {
    id: 1,
    code: 'BASE',
    containedIn: [
      {
        all: [
          { courseId: 2, prerequisiteOnly: false },
          { courseId: 3, prerequisiteOnly: false },
        ],
      },
    ],
  },
  {
    id: 2,
    code: 'INTERMEDIARIA',
    containedIn: [{ all: [{ courseId: 4, prerequisiteOnly: true }] }],
  },
  { id: 3, code: 'OUTRA', containedIn: [] },
  { id: 4, code: 'CURSADA', containedIn: [] },
])
const coverage = calculateAcademicCoverage(
  index,
  [3, 4].map((id) => ({
    id,
    courseId: id,
    approved: true,
    studyPeriod: { year: 2026, yearPeriod: 'SECOND_SEMESTER' },
  })),
)
const result = {
  status: 'satisfied' as const,
  label: 'Pré-requisitos atendidos pelo histórico',
  alternatives: [
    [
      {
        label: 'BASE',
        status: 'satisfied' as const,
        proof: coverage.prerequisites.get(1),
      },
    ],
  ],
}
const item = {
  id: 10,
  code: 'A',
  courseId: 5,
  courseCode: 'DEPENDENTE',
  professors: [],
}
const eligibility = {
  prerequisites: new Map([[5, result]]),
  reservations: new Map(),
}
it('offers the complete branching explanation even for satisfied requirements', async () => {
  render(<SemesterPrerequisiteDetails result={result} />)
  const summary = screen.getByText('Pré-requisitos atendidos · continência')
  fireEvent.click(summary)
  expect(summary.closest('details')?.open).toBe(true)
  expect(screen.queryByText('Alternativa 1')).toBeNull()
  fireEvent.click(
    screen.getByText(
      'BASE: Atendido por estar contida em CURSADA + OUTRA · somente para pré-requisito',
    ),
  )
  expect(
    await screen.findByText(
      'Todos os membros deste conjunto são necessários (E).',
    ),
  ).toBeTruthy()
  expect(
    screen.getByText(
      'INTERMEDIARIA está contida em CURSADA · somente para pré-requisito',
    ),
  ).toBeTruthy()
  expect(screen.getByText('OUTRA')).toBeTruthy()
})
it('shows the same explanation in selected classes and class results', () => {
  render(
    <>
      <SelectedClassesPanel
        selectedClasses={[item]}
        coursesById={new Map()}
        meetings={[]}
        eligibility={eligibility}
        onOpen={vi.fn()}
        onRemove={vi.fn()}
        onShowAlternatives={vi.fn()}
      />
      <ClassesGuidePanel
        courses={[]}
        classes={[item]}
        allClasses={[item]}
        meetings={[]}
        selectedClassIds={new Set()}
        professorEvaluationSummaries={new Map()}
        eligibility={eligibility}
        onDispatch={vi.fn()}
        onPreview={vi.fn()}
      />
    </>,
  )
  expect(
    screen.getAllByText('Pré-requisitos atendidos · continência'),
  ).toHaveLength(2)
})
it('does not attribute a directly satisfied alternative to an uncertain containment in another alternative', () => {
  render(
    <SemesterPrerequisiteDetails
      result={{
        ...result,
        alternatives: [
          [{ label: 'DIRECT', status: 'satisfied' }],
          [
            {
              label: 'BASE',
              status: 'unknown',
              proof: coverage.prerequisites.get(1),
            },
          ],
        ],
      }}
    />,
  )
  expect(
    screen.queryByText('Pré-requisitos atendidos · continência'),
  ).toBeNull()
})
it('omits the containment notice when another alternative is satisfied directly', () => {
  const { container } = render(
    <SemesterPrerequisiteDetails
      result={{
        ...result,
        alternatives: [
          result.alternatives[0],
          [{ label: 'DIRECT', status: 'satisfied' }],
        ],
      }}
    />,
  )
  expect(container.textContent).toBe('')
})
it('offers retry for unavailable coverage', () => {
  const retry = vi.fn().mockResolvedValue(undefined)
  render(
    <SemesterPrerequisiteDetails
      result={{
        status: 'unknown',
        label: 'Não foi possível verificar',
        alternatives: [],
        retry,
      }}
    />,
  )
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Tentar verificar continências novamente',
    }),
  )
  expect(retry).toHaveBeenCalledOnce()
})
