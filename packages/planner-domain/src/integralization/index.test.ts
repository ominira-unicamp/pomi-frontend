import { describe, expect, it } from 'vitest'
import { calculateElectiveCreditsBalances } from '@pomi/academic-domain/curriculum/electiveCredits'
import { evaluateIntegralization, projectIntegralization } from './index'
import type { AcademicOccurrence, IntegralizationInput } from './index'
import type {
  Course,
  CourseId,
  CurriculumBlocks,
} from '../curriculum/curriculumPlanner'

const id = (value: number) => String(value) as CourseId
const course = (value: number, credits = 4): Course => ({
  id: id(value),
  code: `MC${100 + value}`,
  name: `Course ${value}`,
  credits,
})
const occurrence = (
  value: number,
  patch: Partial<AcademicOccurrence> = {},
): AcademicOccurrence => ({
  id: String(value),
  courseId: id(value),
  status: 'APPROVED',
  evaluationMode: 'GRADE_AND_ATTENDANCE',
  grade: 8,
  credits: 4,
  origin: 'REGULAR',
  isFromOtherAdmission: false,
  period: { year: 2026, yearPeriod: 'FIRST_SEMESTER' },
  extensionHours: 0,
  ...patch,
})
const input = (
  patch: Partial<IntegralizationInput> = {},
): IntegralizationInput => ({
  courses: [course(1), course(2), course(3)],
  blocks: {
    mandatory: [
      {
        type: 'course',
        source: { type: 'base' },
        selector: { type: 'specificCourse', courseId: id(1) },
      },
    ],
    electives: [
      {
        type: 'electiveCredits',
        source: { type: 'base' },
        requiredCredits: 4,
        eligibleCourses: [{ type: 'specificCourse', courseId: id(2) }],
      },
    ],
  },
  totalCredits: 8,
  extensionApplicable: true,
  extensionHoursRequired: 60,
  completeSelection: true,
  courseDetails: [1, 2, 3].map((value) => ({
    courseId: id(value),
    evaluationMode: 'GRADE_AND_ATTENDANCE',
    extensionHours: value === 2 ? 60 : 0,
  })),
  occurrences: [],
  ...patch,
})
describe('integralization', () => {
  it('preserves the selected approval and useful credit contribution for each elective allocation', () => {
    const result = evaluateIntegralization(
      input({
        occurrences: [
          occurrence(2, { id: 'assumed', approvalAssumption: 'hypothetical' }),
          occurrence(2, { id: 'recorded' }),
        ],
      }),
    )
    expect(result.electives[0].contributions).toEqual([
      {
        courseId: id(2),
        occurrenceId: 'recorded',
        allocatedCredits: 4,
        usefulCredits: 4,
        hypothetical: false,
      },
    ])
    expect(
      result.electives[0].contributions.reduce(
        (sum, item) => sum + item.usefulCredits,
        0,
      ),
    ).toBe(result.electives[0].usefulCredits)
  })
  it('rejects an approval assumption attached to an enrolled occurrence', () => {
    expect(() =>
      evaluateIntegralization(
        input({
          occurrences: [
            occurrence(1, {
              status: 'ENROLLED',
              approvalAssumption: 'hypothetical',
            }),
          ],
        }),
      ),
    ).toThrow('Uma hipótese de aprovação exige um resultado de aprovação.')
  })

  it('allows a simulated failed outcome without turning it into approval', () => {
    const result = projectIntegralization(input(), [
      {
        id: 'future',
        label: 'Futuro',
        courses: [{ courseId: id(1), status: 'FAILED_BY_GRADE', grade: 2 }],
      },
    ])
    expect(result.periods[0].after.cp.value).toBe(0)
    expect(result.periods[0].after.mandatory[0].satisfied).toBe(false)
    expect(result.periods[0].after.cr.value).toBeCloseTo(0.2)
  })
  it('uses explicit hypothetical approvals through containment without declaring them confirmed', () => {
    const base = input({
      occurrences: [
        occurrence(3, { id: 'scenario:3', approvalAssumption: 'hypothetical' }),
      ],
      coverageCourses: [
        {
          id: 1,
          code: 'C1',
          containedIn: [{ all: [{ courseId: 3, prerequisiteOnly: false }] }],
        },
        { id: 2, code: 'C2', containedIn: [] },
        { id: 3, code: 'C3', containedIn: [] },
      ],
    })
    const result = evaluateIntegralization(base)
    expect(result.mandatory[0]).toMatchObject({
      satisfied: true,
      dependsOnHypotheses: true,
      proof: { type: 'containment', members: [{ occurrenceId: 'scenario:3' }] },
    })
    const confirmed = evaluateIntegralization({
      ...base,
      occurrences: [...base.occurrences, occurrence(1)],
    })
    expect(confirmed.mandatory[0]).toMatchObject({
      satisfied: true,
      dependsOnHypotheses: false,
    })
  })
  it('includes numerical failures and extracurricular courses in CR, counting completion once', () => {
    const result = evaluateIntegralization(
      input({
        occurrences: [
          occurrence(1, { id: 'failed', status: 'FAILED_BY_GRADE', grade: 2 }),
          occurrence(1),
          occurrence(3, { grade: 9 }),
        ],
      }),
    )
    expect(result.cr.value).toBeCloseTo(19 / 30)
    expect(result.cp.value).toBe(0.5)
  })
  it('excludes transfers, concepts and attendance failures from CR', () => {
    const result = evaluateIntegralization(
      input({
        occurrences: [
          occurrence(1),
          occurrence(2, { origin: 'CREDIT_TRANSFER', grade: 10 }),
          occurrence(3, { status: 'FAILED_BY_ATTENDANCE', grade: 0 }),
          occurrence(3, {
            status: 'SUFFICIENT',
            evaluationMode: 'CONCEPT',
            grade: null,
          }),
        ],
      }),
    )
    expect(result.cr.value).toBe(0.8)
    expect(result.cp.value).toBe(1)
  })
  it('uses Course.credits for CR regardless of credits imported from history', () => {
    const result = evaluateIntegralization(
      input({
        occurrences: [
          occurrence(1, { credits: 100 }),
          occurrence(2, { grade: 6 }),
        ],
      }),
    )
    expect(result.cr.value).toBe(0.7)
  })
  it('excludes other-admission occurrences from CR but counts them for integralization using catalog credits', () => {
    const result = evaluateIntegralization(
      input({
        occurrences: [
          occurrence(1, { isFromOtherAdmission: true, credits: 100 }),
        ],
      }),
    )
    expect(result.cr.value).toBeNull()
    expect(result.earnedCredits).toBe(4)
  })
  it('does not invent zero when totals, grades or extension data are missing', () => {
    const result = evaluateIntegralization(
      input({
        totalCredits: null,
        occurrences: [occurrence(1, { grade: null, extensionHours: null })],
      }),
    )
    expect(result.cp.status).toBe('unavailable')
    expect(result.cr.value).toBeNull()
    expect(result.cpex.status).toBe('incomplete')
  })
  it('recomputes CPF without extracurricular credits', () => {
    const result = projectIntegralization(
      input({
        occurrences: [
          occurrence(1),
          occurrence(2, { status: 'ENROLLED', grade: null }),
          occurrence(3, { status: 'ENROLLED', grade: null }),
        ],
      }),
      [],
    )
    expect(result.current.cp.value).toBe(0.5)
    expect(result.enrollment.cp.value).toBe(1)
    expect(result.enrollment.cpex.value).toBe(1)
  })
  it('projects cumulatively, deduplicates approvals and requires notes only for CR', () => {
    const result = projectIntegralization(
      input({ occurrences: [occurrence(1)] }),
      [
        {
          id: 'a',
          label: 'a',
          courses: [
            { courseId: id(1) },
            { courseId: id(2) },
            { courseId: id(2) },
          ],
        },
        { id: 'b', label: 'b', courses: [{ courseId: id(2) }] },
      ],
    )
    expect(result.periods[0].after.cp.value).toBe(1)
    expect(result.periods[0].after.cr.status).toBe('incomplete')
    expect(result.periods[1].after.earnedCredits).toBe(8)
    expect(result.periods[0].after.complete).toBe(true)
  })
  it('replaces selected-period enrollment and carries preceding enrollment', () => {
    const result = projectIntegralization(
      input({
        occurrences: [
          occurrence(1, { status: 'ENROLLED' }),
          occurrence(2, {
            status: 'ENROLLED',
            period: { year: 2026, yearPeriod: 'SECOND_SEMESTER' },
          }),
        ],
      }),
      [
        {
          id: 'a',
          label: 'a',
          period: { year: 2026, yearPeriod: 'SECOND_SEMESTER' },
          courses: [],
        },
      ],
      { year: 2026, yearPeriod: 'SECOND_SEMESTER' },
    )
    expect(result.periods[0].before.cp.value).toBe(0.5)
    expect(result.periods[0].after.cp.value).toBe(0.5)
  })
  it('rejects prerequisite-only containment and consumes curricular proof sources', () => {
    const coverageCourses = [
      {
        id: 1,
        code: 'MC101',
        containedIn: [{ all: [{ courseId: 2, prerequisiteOnly: true }] }],
      },
      { id: 2, code: 'MC102', containedIn: [] },
      { id: 3, code: 'MC103', containedIn: [] },
    ]
    expect(
      evaluateIntegralization(
        input({ occurrences: [occurrence(2)], coverageCourses }),
      ).earnedCredits,
    ).toBe(4)
    coverageCourses[0].containedIn[0].all[0].prerequisiteOnly = false
    const result = evaluateIntegralization(
      input({ occurrences: [occurrence(2)], coverageCourses }),
    )
    expect(result.earnedCredits).toBe(4)
    expect(result.electives[0].usefulCredits).toBe(0)
  })
  it('separates extension hours from curricular completion', () => {
    const result = evaluateIntegralization(
      input({ occurrences: [occurrence(3, { extensionHours: 60 })] }),
    )
    expect(result.cp.value).toBe(0)
    expect(result.cpex.value).toBe(1)
    expect(result.complete).toBe(false)
    expect(
      evaluateIntegralization(input({ extensionApplicable: false })).cpex
        .status,
    ).toBe('notApplicable')
  })
})
describe('joint elective allocation', () => {
  const blocks: CurriculumBlocks = {
    mandatory: [],
    electives: [
      {
        type: 'electiveCredits',
        source: { type: 'base' },
        requiredCredits: 6,
        eligibleCourses: [
          { type: 'specificCourse', courseId: id(1) },
          { type: 'specificCourse', courseId: id(2) },
        ],
      },
      {
        type: 'electiveCredits',
        source: { type: 'base' },
        requiredCredits: 4,
        eligibleCourses: [{ type: 'anyCourse' }],
      },
    ],
  }
  it('finds the optimal indivisible assignment where greedy allocation fails', () => {
    const result = calculateElectiveCreditsBalances(
      [course(1, 4), course(2, 6)],
      blocks,
    )
    expect(result.map((item) => item.earnedCredits)).toEqual([6, 4])
    expect(result.flatMap((item) => item.allocatedCourseIds)).toHaveLength(2)
  })
  it('is independent of course order and cannot split surplus across blocks', () => {
    const courses = [course(1, 4), course(2, 6)]
    expect(calculateElectiveCreditsBalances(courses, blocks)).toEqual(
      calculateElectiveCreditsBalances([...courses].reverse(), blocks),
    )
    expect(
      evaluateIntegralization(
        input({
          courses,
          blocks,
          totalCredits: 10,
          occurrences: [occurrence(2, { credits: 6 })],
        }),
      ).earnedCredits,
    ).toBe(6)
  })
})

describe('published report arithmetic', () => {
  it('reconciles the aggregate CP and CPF shown in the reference report without copying personal data', () => {
    const courses = [course(1, 127), course(2, 10), course(3, 103)]
    const base = input({
      courses,
      totalCredits: 240,
      blocks: {
        mandatory: courses.map((item) => ({
          type: 'course',
          source: { type: 'base' },
          selector: { type: 'specificCourse', courseId: item.id },
        })),
        electives: [],
      },
      occurrences: [
        occurrence(1, { credits: 127 }),
        occurrence(2, { credits: 10, status: 'ENROLLED', grade: null }),
      ],
    })
    const result = projectIntegralization(base, [])
    expect(result.current.earnedCredits).toBe(127)
    expect(result.current.cp.value?.toFixed(4)).toBe('0.5292')
    expect(result.enrollment.earnedCredits).toBe(137)
    expect(result.enrollment.cp.value?.toFixed(4)).toBe('0.5708')
  })
  it('uses the official nonlinear CPE curve and saturates after its last regular period', () => {
    const result = evaluateIntegralization(
      input({ expectedCredits: [2, 6], effectivelyAttendedPeriods: 1 }),
    )
    expect(result.cpe.value).toBe(0.25)
    expect(
      evaluateIntegralization(
        input({ expectedCredits: [2, 6], effectivelyAttendedPeriods: 3 }),
      ).cpe.value,
    ).toBe(1)
  })
})
