import { describe, expect, it } from 'vitest'
import {
  groupSelectedConflicts,
  groupSelectedMeetings,
  selectedEnrollmentIssues,
} from './selectedClassPresentation'
import type { DetailedScheduleConflict } from './semesterPlannerView'
import type { SelectionEligibility } from './selectedClassPresentation'

const a = {
  id: 1,
  courseId: 11,
  courseCode: 'MC750',
  code: 'A',
  professors: [],
}
const b = {
  id: 2,
  courseId: 12,
  courseCode: 'CE738',
  code: 'D',
  professors: [],
}
const conflict = (
  day: DetailedScheduleConflict['dayOfWeek'],
  reverse = false,
): DetailedScheduleConflict => ({
  key: day,
  classItem: reverse ? b : a,
  conflictingClass: reverse ? a : b,
  dayOfWeek: day,
  dayLabel: day,
  start: '14:00',
  end: '16:00',
})

describe('selected class presentation', () => {
  it('groups both directions and all occurrences of each conflicting pair', () => {
    const pairs = groupSelectedConflicts([
      conflict('TUESDAY'),
      conflict('TUESDAY', true),
      conflict('THURSDAY'),
    ])
    expect(pairs).toHaveLength(1)
    expect(pairs[0].occurrences).toHaveLength(2)
    expect(groupSelectedMeetings(pairs[0].occurrences)[0].days).toBe('Ter, Qui')
  })
  it('groups matching hours and rooms while preserving distinct locations', () => {
    const groups = groupSelectedMeetings([
      { dayOfWeek: 'TUESDAY', start: '14:00', end: '16:00', roomCode: 'CB01' },
      { dayOfWeek: 'THURSDAY', start: '14:00', end: '16:00', roomCode: 'CB01' },
      { dayOfWeek: 'FRIDAY', start: '14:00', end: '16:00', roomCode: 'CB02' },
      { dayOfWeek: 'MONDAY', start: '08:00', end: '10:00', roomCode: 'CB01' },
    ])
    expect(groups).toHaveLength(3)
    expect(groups[0].days).toBe('Ter, Qui')
    expect(groups[1].roomCode).toBe('CB02')
  })
  it('counts affected classes and keeps conditions and unknown results distinct from blockers', () => {
    const eligibility: SelectionEligibility = {
      prerequisites: new Map([
        [11, { status: 'pending', label: 'Pendente', alternatives: [] }],
        [12, { status: 'pending', label: 'Pendente', alternatives: [] }],
      ]),
      reservations: new Map([[2, { status: 'mismatch', label: 'Restrição' }]]),
      conditionalPrerequisites: new Set([12]),
    }
    expect(selectedEnrollmentIssues([a, b], eligibility)).toEqual({
      blocked: 1,
      conditional: 1,
      reservations: 1,
      authorization: 0,
      unknown: 0,
    })
    expect(selectedEnrollmentIssues([a, b])).toEqual({
      blocked: 0,
      conditional: 0,
      reservations: 0,
      authorization: 0,
      unknown: 0,
    })
  })
})
