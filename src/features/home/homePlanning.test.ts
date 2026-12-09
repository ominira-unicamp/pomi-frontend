import { describe, expect, it } from 'vitest'
import { featuredCurriculum, featuredSemester } from './homePlanning'
import type { PersistedSemesterPlanning } from '@/features/semester-planner/data/semesterPlanningApi'

const period = { year: 2026, yearPeriod: 'SECOND_SEMESTER' } as const
function plan(id: number, year: number, updatedAt: string) {
  return {
    id,
    studyPeriodYear: year,
    studyPeriodYearPeriod: 'SECOND_SEMESTER',
    updatedAt,
  } as PersistedSemesterPlanning
}

describe('home planning selection', () => {
  it('keeps the favorite explicit even when another curriculum was changed later', () => {
    expect(
      featuredCurriculum([
        { id: 1, isFavorite: false, updatedAt: '2026-12-07' },
        { id: 2, isFavorite: true, updatedAt: '2026-01-01' },
      ])?.id,
    ).toBe(2)
  })
  it('sorts by actual updates without trusting response order and handles missing dates deterministically', () => {
    expect(
      featuredCurriculum([
        { id: 1, isFavorite: false },
        { id: 2, isFavorite: false, updatedAt: '2026-12-07' },
      ])?.id,
    ).toBe(2)
    expect(
      featuredCurriculum([
        { id: 5, isFavorite: false, updatedAt: 'invalid' },
        { id: 2, isFavorite: false },
      ])?.id,
    ).toBe(2)
  })
  it('falls back to the current period, then the most recently updated alternative', () => {
    expect(
      featuredSemester(
        [
          plan(1, 2027, '2026-12-07'),
          plan(2, 2026, '2026-11-01'),
          plan(3, 2026, '2026-12-01'),
        ],
        period,
      )?.id,
    ).toBe(3)
    expect(
      featuredSemester(
        [plan(1, 2027, '2026-12-07'), plan(4, 2025, '2026-12-06')],
        period,
      )?.id,
    ).toBe(1)
  })
  it.each([
    [
      { year: 2026, yearPeriod: 'FIRST_SEMESTER' as const },
      2026,
      'SECOND_SEMESTER' as const,
    ],
    [
      { year: 2026, yearPeriod: 'SECOND_SEMESTER' as const },
      2027,
      'FIRST_SEMESTER' as const,
    ],
  ])(
    'prefers the next semester and its most recently edited plan, including the year transition: %j',
    (current, year, yearPeriod) => {
      const next = {
        ...plan(2, year, '2026-10-01'),
        studyPeriodYearPeriod: yearPeriod,
      }
      expect(
        featuredSemester(
          [
            {
              ...plan(1, current.year, '2026-12-07'),
              studyPeriodYearPeriod: current.yearPeriod,
            },
            next,
            { ...next, id: 3, updatedAt: '2026-11-01' },
            plan(4, 2030, '2026-12-08'),
          ],
          current,
        )?.id,
      ).toBe(3)
    },
  )
})
