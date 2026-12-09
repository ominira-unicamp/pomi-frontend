import { scheduleDays } from '@pomi/planner-domain/semester'
import type { ClassMeeting, SemesterClass } from '@pomi/planner-domain/semester'
import type {
  PrerequisiteResult,
  ReservationResult,
} from './semesterEligibility'
import type { DetailedScheduleConflict } from './semesterPlannerView'

export type SelectionEligibility = {
  prerequisites: ReadonlyMap<number, PrerequisiteResult>
  reservations: ReadonlyMap<number, ReservationResult>
  conditionalPrerequisites?: ReadonlySet<number>
}
export type SelectedConflictPair = {
  key: string
  classItem: SemesterClass
  conflictingClass: SemesterClass
  occurrences: Array<
    Pick<DetailedScheduleConflict, 'dayOfWeek' | 'start' | 'end'>
  >
}

export function groupSelectedConflicts(
  conflicts: ReadonlyArray<DetailedScheduleConflict>,
) {
  const pairs = new Map<string, SelectedConflictPair>()
  for (const conflict of conflicts) {
    const [classItem, conflictingClass] = [
      conflict.classItem,
      conflict.conflictingClass,
    ].sort((a, b) => a.id - b.id)
    const key = `${classItem.id}:${conflictingClass.id}`
    const pair = pairs.get(key) ?? {
      key,
      classItem,
      conflictingClass,
      occurrences: [],
    }
    if (
      !pair.occurrences.some(
        (item) =>
          item.dayOfWeek === conflict.dayOfWeek &&
          item.start === conflict.start &&
          item.end === conflict.end,
      )
    )
      pair.occurrences.push({
        dayOfWeek: conflict.dayOfWeek,
        start: conflict.start,
        end: conflict.end,
      })
    pairs.set(key, pair)
  }
  return [...pairs.values()]
}

export function groupSelectedMeetings(
  meetings: ReadonlyArray<
    Pick<ClassMeeting, 'dayOfWeek' | 'start' | 'end'> & { roomCode?: string }
  >,
) {
  const groups = new Map<
    string,
    {
      key: string
      days: Set<ClassMeeting['dayOfWeek']>
      start: string
      end: string
      roomCode?: string
    }
  >()
  for (const meeting of meetings) {
    const key = JSON.stringify([
      meeting.start,
      meeting.end,
      meeting.roomCode ?? '',
    ])
    const group = groups.get(key) ?? {
      key,
      days: new Set(),
      start: meeting.start,
      end: meeting.end,
      roomCode: meeting.roomCode,
    }
    group.days.add(meeting.dayOfWeek)
    groups.set(key, group)
  }
  return [...groups.values()].map((group) => ({
    ...group,
    days: scheduleDays
      .filter(([day]) => group.days.has(day))
      .map(([, label]) => label)
      .join(', '),
  }))
}

export function selectedEnrollmentIssues(
  selected: ReadonlyArray<SemesterClass>,
  eligibility?: SelectionEligibility,
) {
  return selected.reduce(
    (counts, item) => {
      const result = eligibility?.prerequisites.get(item.courseId)
      const conditional = eligibility?.conditionalPrerequisites?.has(
        item.courseId,
      )
      if (result?.status === 'pending') {
        if (conditional) counts.conditional++
        else counts.blocked++
      }
      if (result?.status === 'authorization') counts.authorization++
      if (result?.status === 'unknown') counts.unknown++
      if (eligibility?.reservations.get(item.id)?.status === 'mismatch')
        counts.reservations++
      return counts
    },
    {
      blocked: 0,
      conditional: 0,
      authorization: 0,
      unknown: 0,
      reservations: 0,
    },
  )
}
