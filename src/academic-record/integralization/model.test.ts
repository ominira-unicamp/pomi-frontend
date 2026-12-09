import { describe, expect, it } from 'vitest'
import { projectIntegralization } from '@pomi/planner-domain/integralization'
import {
  buildIntegralizationInput,
  withoutCompletedCourseOccurrences,
} from './model'

import type { IntegralizationInput } from '@pomi/planner-domain/integralization'
import type { CourseId } from '@pomi/planner-domain/curriculum'

const completedCourseId = 'course-1' as CourseId
const plannedCourseId = 'course-2' as CourseId

const input: IntegralizationInput = {
  courses: [
    { id: completedCourseId, code: 'MC101', name: 'Completed', credits: 4 },
    { id: plannedCourseId, code: 'MC102', name: 'Planned', credits: 4 },
  ],
  blocks: {
    mandatory: [completedCourseId, plannedCourseId].map((courseId) => ({
      type: 'course' as const,
      source: { type: 'base' as const },
      selector: { type: 'specificCourse' as const, courseId },
    })),
    electives: [],
  },
  totalCredits: 8,
  extensionApplicable: false,
  extensionHoursRequired: null,
  completeSelection: true,
  historyAvailable: true,
  coverageAvailable: true,
  courseDetails: [completedCourseId, plannedCourseId].map((courseId) => ({
    courseId,
    evaluationMode: 'GRADE_AND_ATTENDANCE' as const,
    extensionHours: null,
  })),
  occurrences: [
    {
      id: 'completed-attempt',
      courseId: completedCourseId,
      status: 'APPROVED',
      evaluationMode: 'GRADE_AND_ATTENDANCE',
      grade: 8,
      credits: 4,
      origin: 'REGULAR',
      isFromOtherAdmission: false,
      period: null,
      extensionHours: null,
    },
  ],
}

describe('withoutCompletedCourseOccurrences', () => {
  it('excludes completed courses from the projected semester CP', () => {
    const projectionInput = withoutCompletedCourseOccurrences(input, [
      completedCourseId,
    ])
    const projection = projectIntegralization(projectionInput, [
      {
        id: 'period-1',
        label: '1º semestre',
        courses: [{ courseId: plannedCourseId }],
      },
    ])

    expect(projection.current.cp.numerator).toBe(0)
    expect(projection.periods[0]?.after.cp.numerator).toBe(4)
    expect(projection.periods[0]?.after.cp.value).toBe(0.5)
  })
})

it.each([
  [2023, null, 3210, 321, true],
  [2024, null, 3210, 321, true],
  [2023, 330, 3210, 330, false],
  [2025, null, 3210, null, false],
  [2022, null, 3210, null, false],
  [2024, null, null, null, false],
  [2024, 0, 3210, 0, false],
])(
  'resolves extension requirement for catalog %s and published hours %s',
  (year, published, total, expected, estimated) => {
    const blocks = { mandatory: [], electives: [] }
    const program = {
      id: 'program' as import('@pomi/planner-domain/curriculum').CatalogProgramId,
      title: 'Computação',
      catalog: {
        id: 'catalog' as import('@pomi/planner-domain/curriculum').CatalogId,
        year: year as number,
      },
      program: {
        id: '42' as import('@pomi/planner-domain/curriculum').ProgramId,
        code: '42',
        name: 'Computação',
      },
      baseBlocks: blocks,
      languages: [],
      variants: [
        {
          id: 'variant' as import('@pomi/planner-domain/curriculum').CatalogProgramVariantId,
          specializationId: null,
          code: '42',
          name: 'Computação',
          blocks,
          information: {
            integralizationCredits: 214,
            integralizationSupervisedHours: total as number | null,
            integralizationExtensionHours: published as number | null,
            integralizationSemesters: 10,
            integralizationMaximumSemesters: 16,
            professionalDescription: null,
            recognitionDescription: null,
          },
        },
      ],
    }
    const result = buildIntegralizationInput({
      data: { courses: [], catalogPrograms: [program] },
      selection: { catalogProgramId: program.id },
      attempts: [],
      historyAvailable: true,
    })
    expect(result?.extensionHoursRequired).toBe(expected)
    expect(result?.extensionHoursEstimated).toBe(estimated)
  },
)
