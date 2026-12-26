import { describe, expect, it } from 'vitest'
import { calculateAcademicCoverage, createCoverageIndex } from '../coverage'
import {
  evaluateSemesterPrerequisiteAlternatives,
  preparePrerequisiteAttempts,
} from './semester'

const target = { year: 2026, yearPeriod: 'SECOND_SEMESTER' as const }

describe('semester prerequisite evaluation', () => {
  it('evaluates full requirements from shared coverage without receiving raw history again', () => {
    const coverage = calculateAcademicCoverage(
      createCoverageIndex([
        { id: 1, code: 'A', containedIn: [] },
        { id: 2, code: 'B', containedIn: [] },
      ]),
      [{ id: 1, courseId: 1, approved: true, studyPeriod: null }],
    )
    const alternatives = (courseId: number) => [
      {
        key: String(courseId),
        allOf: [
          { type: 'course' as const, courseId, fulfillment: 'FULL' as const },
        ],
      },
    ]
    expect(
      evaluateSemesterPrerequisiteAlternatives({
        coverage,
        alternatives: alternatives(1),
      }).status,
    ).toBe('satisfied')
    expect(
      evaluateSemesterPrerequisiteAlternatives({
        coverage,
        alternatives: alternatives(2),
      }).status,
    ).toBe('pending')
  })
  it('reuses the same prepared history for independent requirements', () => {
    const attempts = [1, 2].map((courseId) => ({
      id: courseId,
      courseId,
      status: 'APPROVED',
      grade: 8,
      evaluationMode: 'GRADE_AND_ATTENDANCE' as const,
      studyPeriod: { year: 2026, yearPeriod: 'FIRST_SEMESTER' as const },
    }))
    const attemptIndex = preparePrerequisiteAttempts(attempts)
    for (const courseId of [1, 2, 3]) {
      const alternatives = [
        {
          key: String(courseId),
          allOf: [
            { type: 'course' as const, courseId, fulfillment: 'FULL' as const },
          ],
        },
      ]
      const direct = evaluateSemesterPrerequisiteAlternatives({
        alternatives,
        attempts,
        period: target,
      })
      const prepared = evaluateSemesterPrerequisiteAlternatives({
        alternatives,
        attemptIndex,
        period: target,
      })
      expect(prepared).toEqual(direct)
    }
    expect(attemptIndex.get(1)?.[0]).toBe(attempts[0])
  })
  it('does not depend on hypothetical A when confirmed B and C satisfy another alternative', () => {
    const alternatives = [
      {
        key: 'A',
        allOf: [
          {
            type: 'course' as const,
            courseId: 1,
            fulfillment: 'FULL' as const,
          },
        ],
      },
      {
        key: 'B+C',
        allOf: [2, 3].map((courseId) => ({
          type: 'course' as const,
          courseId,
          fulfillment: 'FULL' as const,
        })),
      },
    ]
    const attempts = [1, 2, 3].map((courseId) => ({
      id: courseId,
      courseId,
      status: 'APPROVED',
      grade: 8,
      evaluationMode: 'GRADE_AND_ATTENDANCE' as const,
      studyPeriod: { year: 2026, yearPeriod: 'FIRST_SEMESTER' as const },
      approvalAssumption:
        courseId === 1 ? ('hypothetical' as const) : ('confirmed' as const),
    }))
    const result = evaluateSemesterPrerequisiteAlternatives({
      alternatives,
      attempts,
      period: target,
    })
    expect(result.status).toBe('satisfied')
    expect(result.dependsOnHypotheses).toBe(false)
    expect(result.alternativeOutcomes).toMatchObject([
      { key: 'A', status: 'pending', satisfiedWithAssumptions: true },
      { key: 'B+C', status: 'satisfied', satisfiedWithAssumptions: true },
    ])
    const onlyHypothesis = evaluateSemesterPrerequisiteAlternatives({
      alternatives: alternatives.slice(0, 1),
      attempts,
      period: target,
    })
    expect(onlyHypothesis.status).toBe('pending')
    expect(onlyHypothesis.dependsOnHypotheses).toBe(true)
  })

  it('preserves B and D as pending leaves in distinct fulfillment alternatives', () => {
    const alternatives = [
      [1, 2],
      [3, 4],
    ].map((ids) => ({
      key: ids.join('+'),
      allOf: ids.map((courseId) => ({
        type: 'course' as const,
        courseId,
        fulfillment: 'FULL' as const,
      })),
    }))
    const attempts = [1, 3].map((courseId) => ({
      id: courseId,
      courseId,
      status: 'APPROVED',
      grade: 8,
      evaluationMode: 'GRADE_AND_ATTENDANCE' as const,
      studyPeriod: { year: 2026, yearPeriod: 'FIRST_SEMESTER' as const },
    }))
    const result = evaluateSemesterPrerequisiteAlternatives({
      alternatives,
      attempts,
      period: target,
    })
    expect(
      result.alternatives.map((items) =>
        items
          .filter((item) => item.status === 'pending')
          .map((item) => item.courseId),
      ),
    ).toEqual([[2], [4]])
    expect(result.alternativeOutcomes.map((item) => item.key)).toEqual([
      '1+2',
      '3+4',
    ])
  })
  it('requires every course in one alternative', () => {
    const result = evaluateSemesterPrerequisiteAlternatives({
      alternatives: [
        {
          key: 'A+B',
          allOf: [
            { type: 'course', courseId: 1, fulfillment: 'FULL' },
            { type: 'course', courseId: 2, fulfillment: 'FULL' },
          ],
        },
      ],
      attempts: [
        {
          id: 1,
          courseId: 1,
          status: 'APPROVED',
          grade: 8,
          evaluationMode: 'GRADE_AND_ATTENDANCE',
          studyPeriod: { year: 2026, yearPeriod: 'FIRST_SEMESTER' },
        },
      ],
      period: target,
    })
    expect(result.status).toBe('pending')
    expect(result.alternatives[0]).toMatchObject([
      { courseId: 1, status: 'satisfied' },
      { courseId: 2, status: 'pending' },
    ])
  })

  it('preserves authorization as a separate alternative outcome', () => {
    const result = evaluateSemesterPrerequisiteAlternatives({
      alternatives: [
        { key: 'authorization', allOf: [{ type: 'authorization' }] },
      ],
    })
    expect(result.status).toBe('authorization')
  })
})
