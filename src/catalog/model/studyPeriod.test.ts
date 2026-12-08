import { describe, expect, it } from 'vitest'
import { currentStudyPeriod } from './studyPeriod'

describe('currentStudyPeriod', () => {
  it.each([
    ['2026-07-01T02:59:59Z', 2026, 'FIRST_SEMESTER'],
    ['2026-07-01T03:00:00Z', 2026, 'SECOND_SEMESTER'],
    ['2027-01-01T02:59:59Z', 2026, 'SECOND_SEMESTER'],
    ['2027-01-01T03:00:00Z', 2027, 'FIRST_SEMESTER'],
  ])('resolves %s in the academic timezone', (date, year, yearPeriod) => {
    expect(currentStudyPeriod(new Date(date))).toEqual({ year, yearPeriod })
  })
})
