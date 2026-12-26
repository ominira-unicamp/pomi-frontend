import { describe, expect, it } from 'vitest'
import {
  calculateAcademicCoverage,
  coverageForCourse,
  createCoverageIndex,
} from './index'
import type { CoverageAttempt, CoverageCourse, CoverageMember } from './index'

const member = (
  courseId: number,
  prerequisiteOnly = false,
): CoverageMember => ({ courseId, prerequisiteOnly })
const course = (
  id: number,
  ...groups: Array<Array<CoverageMember>>
): CoverageCourse => ({
  id,
  code: `C${id}`,
  containedIn: groups.map((all) => ({ all })),
})
const attempt = (
  courseId: number,
  patch: Partial<CoverageAttempt> = {},
): CoverageAttempt => ({
  id: courseId,
  courseId,
  approved: true,
  studyPeriod: { year: 2026, yearPeriod: 'SECOND_SEMESTER' },
  ...patch,
})
const before = { year: 2027, yearPeriod: 'FIRST_SEMESTER' as const }
const run = (
  courses: Array<CoverageCourse>,
  attempts: Array<CoverageAttempt>,
) => calculateAcademicCoverage(createCoverageIndex(courses), attempts, before)

describe('academic coverage', () => {
  it('does not classify another confirmed approval as hypothetical', () => {
    const result = run(
      [course(1)],
      [attempt(1, { id: 1 }), attempt(1, { id: 2 })],
    )
    expect(
      result.alternativesGeneral.get(1)?.map((entry) => entry.hypothetical),
    ).toEqual([false, false])
  })

  it('preserves prerequisite-only derivations only for prerequisite coverage', () => {
    const result = run([course(1, [member(2, true)]), course(2)], [attempt(2)])
    expect(result.alternativesGeneral.has(1)).toBe(false)
    expect(result.alternativesPrerequisites.get(1)).toMatchObject([
      { type: 'containment', memberCourseIds: [2], prerequisiteOnly: true },
    ])
  })

  it('does not confirm a temporally undated hypothetical approval', () => {
    const result = run(
      [course(1)],
      [attempt(1, { studyPeriod: null, assumption: 'hypothetical' })],
    )
    expect(result.general.has(1)).toBe(false)
    expect(result.possibleGeneral.has(1)).toBe(false)
    expect(result.hypotheticalGeneral.has(1)).toBe(false)
  })
  it('preserves direction and direct evidence', () => {
    const result = run([course(1, [member(2)]), course(2)], [attempt(1)])
    expect([...result.general.keys()]).toEqual([1])
    expect(result.direct.get(1)).toMatchObject({
      type: 'history',
      attemptId: 1,
    })
  })
  it('requires every member and accepts independent alternatives', () => {
    const courses = [
      course(1, [member(2), member(3)], [member(4)]),
      course(2),
      course(3),
      course(4),
    ]
    expect(run(courses, [attempt(2)]).general.has(1)).toBe(false)
    expect(run(courses, [attempt(2), attempt(3)]).general.has(1)).toBe(true)
    expect(run(courses, [attempt(4)]).general.has(1)).toBe(true)
  })
  it('propagates branching transitively and keeps the full proof', () => {
    const result = run(
      [
        course(1, [member(2), member(3)]),
        course(2, [member(4)]),
        course(3, [member(5)]),
        course(4),
        course(5),
      ],
      [attempt(4), attempt(5)],
    )
    const proof = result.general.get(1)
    expect(proof).toMatchObject({
      type: 'containment',
      members: [
        { courseId: 2, members: [{ attemptId: 4 }] },
        { courseId: 3, members: [{ attemptId: 5 }] },
      ],
    })
    expect([...result.direct.keys()]).toEqual([4, 5])
  })
  it('does not prove cycles without a historical foundation', () => {
    const courses = [course(1, [member(2)]), course(2, [member(1)])]
    expect(run(courses, []).general.size).toBe(0)
    expect(run(courses, [attempt(2)]).general.get(1)).toMatchObject({
      members: [{ type: 'history' }],
    })
  })
  it('propagates restrictions without contaminating independent unrestricted proofs', () => {
    const courses = [
      course(1, [member(2)]),
      course(2, [member(3, true)], [member(4)]),
      course(3),
      course(4),
    ]
    const restricted = run(courses, [attempt(3)])
    expect(restricted.general.has(1)).toBe(false)
    expect(restricted.prerequisites.get(1)).toMatchObject({
      prerequisiteOnly: true,
    })
    const both = run(courses, [attempt(3), attempt(4)])
    expect(both.general.get(1)).toMatchObject({ prerequisiteOnly: false })
  })
  it('rejects a mixed restricted group for general coverage', () => {
    const result = run(
      [course(1, [member(2), member(3, true)]), course(2), course(3)],
      [attempt(2), attempt(3)],
    )
    expect(result.general.has(1)).toBe(false)
    expect(result.prerequisites.has(1)).toBe(true)
  })
  it('deduplicates alternatives and repeated members', () => {
    const result = run(
      [course(1, [member(2), member(2)], [member(2)]), course(2)],
      [attempt(2)],
    )
    expect(result.general.get(1)).toMatchObject({ members: [{ courseId: 2 }] })
  })
  it('retains both markers on the same member without waiting twice', () => {
    const result = run(
      [course(1, [member(2), member(2, true)]), course(2)],
      [attempt(2)],
    )
    expect(result.prerequisites.has(1)).toBe(true)
    expect(result.general.has(1)).toBe(false)
  })
  it('is deterministic under reordered courses, groups and attempts', () => {
    const a = [course(1, [member(3)], [member(2)]), course(2), course(3)]
    const b = [course(3), course(1, [member(2)], [member(3)]), course(2)]
    expect(run(a, [attempt(3), attempt(2)]).general).toEqual(
      run(b, [attempt(2), attempt(3)]).general,
    )
  })
  it('prefers historical evidence even when a containment is available', () => {
    const result = run(
      [course(1, [member(2)]), course(2)],
      [attempt(1), attempt(2)],
    )
    expect(result.general.get(1)?.type).toBe('history')
  })
  it('excludes equal and later periods', () => {
    const result = run(
      [course(1), course(2), course(3)],
      [
        attempt(1),
        attempt(2, { studyPeriod: before }),
        attempt(3, { studyPeriod: { year: 2027, yearPeriod: 'WINTER' } }),
      ],
    )
    expect([...result.general.keys()]).toEqual([1])
  })
  it('preserves uncertainty through complete sets and prefers confirmed proofs', () => {
    const courses = [
      course(1, [member(2), member(3)], [member(4)]),
      course(2),
      course(3),
      course(4),
    ]
    const unknown = run(courses, [
      attempt(2),
      attempt(3, { studyPeriod: null }),
    ])
    expect(coverageForCourse(unknown, 1, 'prerequisite').status).toBe('unknown')
    expect(
      coverageForCourse(
        run(courses, [attempt(2, { studyPeriod: null })]),
        1,
        'general',
      ).status,
    ).toBe('pending')
    expect(
      coverageForCourse(
        run(courses, [
          attempt(2),
          attempt(3, { studyPeriod: null }),
          attempt(4),
        ]),
        1,
        'general',
      ).status,
    ).toBe('satisfied')
  })
  it('retains confirmed and hypothetical direct evidence without conflating them', () => {
    const result = calculateAcademicCoverage(createCoverageIndex([course(1)]), [
      attempt(1, { id: 10, assumption: 'hypothetical' }),
      attempt(1, { id: 11, assumption: 'confirmed' }),
    ])
    expect(
      result.directAlternatives
        .get(1)
        ?.map((proof) => (proof.type === 'history' ? proof.attemptId : null)),
    ).toEqual([10, 11])
    expect(result.direct.get(1)).toMatchObject({
      type: 'history',
      attemptId: 11,
    })
    expect(coverageForCourse(result, 1, 'general')).toMatchObject({
      status: 'satisfied',
      proof: { type: 'history', attemptId: 11 },
      hypotheticalProof: { type: 'history', attemptId: 11 },
    })
  })

  it('exposes coverage that depends only on an assumed approval separately', () => {
    const result = calculateAcademicCoverage(
      createCoverageIndex([course(1, [member(2)]), course(2)]),
      [attempt(2, { assumption: 'hypothetical' })],
    )
    expect(result.general.has(1)).toBe(false)
    expect(result.hypotheticalGeneral.get(1)).toMatchObject({
      type: 'containment',
      members: [{ attemptId: 2 }],
    })
    expect(coverageForCourse(result, 1, 'general')).toMatchObject({
      status: 'pending',
      hypotheticalProof: { type: 'containment' },
    })
  })
  it('keeps distinct institutional containment alternatives as compact derivations', () => {
    const relations = [
      course(1, [member(2), member(3)], [member(4), member(5)]),
      course(2),
      course(3),
      course(4),
      course(5),
    ]
    const result = calculateAcademicCoverage(createCoverageIndex(relations), [
      attempt(2),
      attempt(3),
      attempt(4),
      attempt(5),
    ])
    expect(result.alternativesGeneral.get(1)).toEqual([
      {
        type: 'containment',
        memberCourseIds: [2, 3],
        prerequisiteOnly: false,
        hypothetical: false,
      },
      {
        type: 'containment',
        memberCourseIds: [4, 5],
        prerequisiteOnly: false,
        hypothetical: false,
      },
    ])
  })
  it('accepts undated approvals only in a current-history context', () => {
    const index = createCoverageIndex([course(1)])
    expect(
      calculateAcademicCoverage(index, [
        attempt(1, { studyPeriod: null }),
      ]).general.has(1),
    ).toBe(true)
    expect(
      calculateAcademicCoverage(index, [
        attempt(1, { approved: false }),
      ]).general.has(1),
    ).toBe(false)
  })
  it('rejects malformed or incomplete relations instead of satisfying them', () => {
    expect(() => createCoverageIndex([course(1, [])])).toThrow()
    expect(() => createCoverageIndex([course(1, [member(2)])])).toThrow()
    expect(() => createCoverageIndex([course(1), course(1)])).toThrow()
    expect(() =>
      createCoverageIndex([{ id: 1, code: 'C1' } as CoverageCourse]),
    ).toThrow()
  })
  it('does not retain derived coverage after evidence is removed', () => {
    const courses = [course(1, [member(2)], [member(3)]), course(2), course(3)]
    expect(run(courses, [attempt(2), attempt(3)]).general.has(1)).toBe(true)
    expect(run(courses, [attempt(3)]).general.has(1)).toBe(true)
    expect(run(courses, []).general.has(1)).toBe(false)
  })
})

it('propagates long chains iteratively without recursive graph traversal', () => {
  const size = 10000
  const courses = Array.from({ length: size }, (_, i) =>
    i + 1 < size ? course(i + 1, [member(i + 2)]) : course(size),
  )
  const result = run(courses, [attempt(size)])
  expect(result.general.size).toBe(size)
  expect(result.prerequisites.get(1)?.type).toBe('containment')
})
