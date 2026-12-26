import { describe, expect, it } from 'vitest'
import { findScheduleConflicts, scheduleMinutes, scheduleOverlap } from './time'

describe('academic schedule time', () => {
  it('returns each conflicting meeting pair with its exact overlap', () => {
    const meetings = [
      { classId: 1, dayOfWeek: 'MONDAY', start: '08:00', end: '10:00' },
      { classId: 1, dayOfWeek: 'MONDAY', start: '14:00', end: '16:00' },
      { classId: 2, dayOfWeek: 'MONDAY', start: '09:00', end: '15:00' },
      { classId: 3, dayOfWeek: 'TUESDAY', start: '09:00', end: '15:00' },
    ]
    const conflicts = findScheduleConflicts(meetings)
    expect(conflicts).toHaveLength(2)
    expect(conflicts.map((item) => item.overlap)).toEqual([
      { startMinute: 540, endMinute: 600 },
      { startMinute: 840, endMinute: 900 },
    ])
    expect(conflicts[0].meeting).toBe(meetings[0])
    expect(conflicts[1].conflictingMeeting).toBe(meetings[2])
  })
  it('converts times to minutes', () => {
    expect(scheduleMinutes('08:30')).toBe(510)
  })

  it('returns the interval shared by overlapping meetings only', () => {
    expect(
      scheduleOverlap(
        { start: '08:00', end: '10:00' },
        { start: '09:30', end: '11:00' },
      ),
    ).toEqual({
      startMinute: 570,
      endMinute: 600,
    })
    expect(
      scheduleOverlap(
        { start: '08:00', end: '09:00' },
        { start: '09:00', end: '10:00' },
      ),
    ).toBeUndefined()
  })
})
