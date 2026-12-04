import { describe, expect, it } from 'vitest'
import { aggregateCourseMeetings } from './courseSchedulePreview'
import type { ClassMeeting } from '@pomi/planner-domain/semester'

function meeting(
  id: number,
  classId: number,
  dayOfWeek: ClassMeeting['dayOfWeek'],
  start: string,
  end: string,
): ClassMeeting {
  return { id, classId, dayOfWeek, start, end, roomCode: '' }
}

describe('aggregateCourseMeetings', () => {
  const classes = [
    { id: 1, courseId: 1, courseCode: 'MC102', code: 'A', professors: [] },
    { id: 2, courseId: 1, courseCode: 'MC102', code: 'B', professors: [] },
  ]
  it('unites overlapping and consecutive meetings by day for matching classes', () => {
    const meetings = [
      meeting(1, 1, 'MONDAY', '10:00', '12:00'),
      meeting(2, 2, 'MONDAY', '11:00', '13:00'),
      meeting(3, 2, 'MONDAY', '13:00', '14:00'),
      meeting(4, 1, 'MONDAY', '16:00', '17:00'),
      meeting(5, 2, 'TUESDAY', '10:00', '12:00'),
      meeting(6, 3, 'MONDAY', '09:00', '18:00'),
      meeting(7, 2, 'MONDAY', '10:00', '12:00'),
    ]
    expect(
      aggregateCourseMeetings(meetings, classes).map(
        ({ dayOfWeek, start, end, classCodes }) => [
          dayOfWeek,
          start,
          end,
          classCodes,
        ],
      ),
    ).toEqual([
      ['MONDAY', '10:00', '12:00', ['A', 'B']],
      ['MONDAY', '12:00', '14:00', ['B']],
      ['MONDAY', '16:00', '17:00', ['A']],
      ['TUESDAY', '10:00', '12:00', ['B']],
    ])
    expect(meetings[0].end).toBe('12:00')
  })

  it('returns no preview when there are no matching meetings', () => {
    expect(
      aggregateCourseMeetings(
        [meeting(1, 1, 'MONDAY', '10:00', '12:00')],
        [classes[1]],
      ),
    ).toEqual([])
  })
})
