import {
  scheduleConflicts,
  scheduleDays,
  scheduleMinutes,
} from '@pomi/planner-domain/semester'
import { buildSemesterPlannerSummary } from './semesterPlannerView'
import type {
  ClassMeeting,
  SemesterClass,
  SemesterCourse,
  StudyPeriod,
} from '@pomi/planner-domain/semester'

export type SemesterPlanningExportData = Readonly<{
  name: string
  period: StudyPeriod
  classes: ReadonlyArray<SemesterClass>
  courses: ReadonlyArray<SemesterCourse>
  meetings: ReadonlyArray<ClassMeeting>
}>

export type ExportOptions = {
  model: 'schedule' | 'complete' | 'agenda'
  fullWeek: boolean
  compact: boolean
  rooms: boolean
  times: boolean
  professors: boolean
  legend: boolean
  summary: boolean
  conflictDetails: boolean
  includeName: boolean
  legendTimes: boolean
  reservations: boolean
  aspect: 'auto' | '9:16' | '4:5' | '1:1' | '16:9'
  quality: 1 | 2 | 3
}
export const defaultExportOptions: ExportOptions = {
  model: 'schedule',
  fullWeek: false,
  compact: false,
  rooms: true,
  times: true,
  professors: false,
  legend: false,
  summary: true,
  conflictDetails: false,
  includeName: false,
  legendTimes: false,
  reservations: false,
  aspect: 'auto',
  quality: 2,
}
export const semesterExportHourHeight = 64
export const minimumCompactGapMinutes = 120
export const compactGapHeight = 36
export const exportAspectRatios = {
  '9:16': 9 / 16,
  '4:5': 4 / 5,
  '1:1': 1,
  '16:9': 16 / 9,
}
export const minimumExportBlockHeight = 42
export const exportBlockDetailsHeight = 88
export const maximumInlineRoomLength = 12
export const exportTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

export function buildSemesterPlanningExport(
  data: SemesterPlanningExportData,
  options: ExportOptions = defaultExportOptions,
) {
  const ids = new Set(data.classes.map((item) => item.id))
  const meetings = data.meetings.filter((meeting) => ids.has(meeting.classId))
  const courses = new Map(data.courses.map((course) => [course.id, course]))
  const courseIds = [...new Set(data.classes.map((item) => item.courseId))]
  const entries = data.classes.map((item) => ({
    ...item,
    colorIndex: (courseIds.indexOf(item.courseId) % 4) + 1,
    name: courses.get(item.courseId)?.name ?? item.courseCode,
    credits: courses.get(item.courseId)?.credits,
    meetings: meetings.filter((meeting) => meeting.classId === item.id),
  }))
  const availableDays: ReadonlyArray<
    readonly [ClassMeeting['dayOfWeek'], string]
  > = meetings.some((meeting) => meeting.dayOfWeek === 'SUNDAY')
    ? [...scheduleDays, ['SUNDAY', 'Dom']]
    : scheduleDays
  const days = availableDays.filter(
    ([day]) =>
      (options.fullWeek && options.model !== 'agenda') ||
      meetings.some((meeting) => meeting.dayOfWeek === day),
  )
  const startHour = meetings.length
    ? Math.floor(
        Math.min(...meetings.map((meeting) => scheduleMinutes(meeting.start))) /
          60,
      )
    : 7
  const endHour = meetings.length
    ? Math.max(
        startHour + 1,
        Math.ceil(
          Math.max(...meetings.map((meeting) => scheduleMinutes(meeting.end))) /
            60,
        ),
      )
    : 23
  const startMinute = meetings.length
    ? Math.floor(
        Math.min(...meetings.map((m) => scheduleMinutes(m.start))) / 30,
      ) * 30
    : 7 * 60
  const endMinute = meetings.length
    ? Math.ceil(Math.max(...meetings.map((m) => scheduleMinutes(m.end))) / 30) *
      30
    : 8 * 60
  const hourHeight = Math.max(
    semesterExportHourHeight,
    ...meetings.map(
      (meeting) =>
        (minimumExportBlockHeight * 60) /
        Math.max(
          1,
          scheduleMinutes(meeting.end) - scheduleMinutes(meeting.start),
        ),
    ),
  )
  const occupied = meetings
    .map((m) => [scheduleMinutes(m.start), scheduleMinutes(m.end)])
    .sort((a, b) => a[0] - b[0])
  const gaps: Array<{ start: number; end: number }> = []
  let cursor = startMinute
  for (const [start, end] of occupied) {
    if (options.compact && start - cursor >= minimumCompactGapMinutes)
      gaps.push({ start: cursor, end: start })
    cursor = Math.max(cursor, end)
  }
  const position = (minute: number) =>
    ((minute - startMinute) * hourHeight) / 60 -
    gaps.reduce(
      (total, gap) =>
        total +
        Math.max(0, Math.min(minute, gap.end) - gap.start) *
          (hourHeight / 60 - compactGapHeight / (gap.end - gap.start)),
      0,
    )
  const conflicts: Array<{ first: ClassMeeting; second: ClassMeeting }> = []
  const blocks = days.flatMap(([day], dayIndex) => {
    const sorted = meetings
      .filter((meeting) => meeting.dayOfWeek === day)
      .sort(
        (a, b) =>
          scheduleMinutes(a.start) - scheduleMinutes(b.start) || a.id - b.id,
      )
    const groups: Array<Array<ClassMeeting>> = []
    let groupEnd = -1
    for (const meeting of sorted) {
      const start = scheduleMinutes(meeting.start)
      if (start >= groupEnd) groups.push([])
      groups[groups.length - 1].push(meeting)
      groupEnd = Math.max(
        start >= groupEnd ? -1 : groupEnd,
        scheduleMinutes(meeting.end),
      )
    }
    return groups.flatMap((group) => {
      const laneEnds: Array<number> = []
      const positioned = group.map((meeting) => {
        let lane = laneEnds.findIndex(
          (end) => end <= scheduleMinutes(meeting.start),
        )
        if (lane < 0) lane = laneEnds.length
        laneEnds[lane] = scheduleMinutes(meeting.end)
        return { meeting, lane }
      })
      for (let i = 0; i < group.length; i++) {
        for (let j = i + 1; j < group.length; j++) {
          if (
            group[i].classId !== group[j].classId &&
            scheduleMinutes(group[j].start) < scheduleMinutes(group[i].end)
          )
            conflicts.push({ first: group[i], second: group[j] })
        }
      }
      return positioned.map(({ meeting, lane }) => ({
        ...meeting,
        classItem: entries.find((item) => item.id === meeting.classId)!,
        dayIndex,
        lane,
        lanes: laneEnds.length,
        top: position(scheduleMinutes(meeting.start)),
        height:
          position(scheduleMinutes(meeting.end)) -
          position(scheduleMinutes(meeting.start)),
        hasConflict: group.some(
          (other) =>
            other.classId !== meeting.classId &&
            scheduleMinutes(other.start) < scheduleMinutes(meeting.end) &&
            scheduleMinutes(meeting.start) < scheduleMinutes(other.end),
        ),
      }))
    })
  })
  const domainConflicts = scheduleConflicts(
    {
      courses: data.courses,
      classes: data.classes,
      meetings: data.meetings,
      studyPeriods: [data.period],
    },
    data.classes.map((item) => item.id),
  )
  const summary = buildSemesterPlannerSummary({
    selectedClasses: data.classes,
    coursesById: courses,
    meetings,
    conflicts: domainConflicts,
  })
  const ticks = [
    ...new Set([
      startMinute,
      ...Array.from(
        { length: Math.max(0, endHour - startHour + 1) },
        (_, index) => (startHour + index) * 60,
      ),
      endMinute,
    ]),
  ]
    .sort((a, b) => a - b)
    .filter(
      (minute) =>
        minute >= startMinute &&
        minute <= endMinute &&
        !gaps.some((gap) => minute > gap.start && minute < gap.end),
    )
    .map((minute) => ({ label: exportTime(minute), top: position(minute) }))
  return {
    summary,
    ticks,
    gaps: gaps.map((gap) => ({ ...gap, top: position(gap.start) })),
    width: Math.max(
      1200,
      144 +
        days.length *
          Math.max(
            180,
            ...blocks.map(
              (block) =>
                block.lanes *
                Math.max(
                  144,
                  (block.classItem.courseCode.length +
                    block.classItem.code.length) *
                    10 +
                    48,
                ),
            ),
          ),
    ),
    entries,
    blocks,
    conflicts,
    days,
    startHour,
    endHour,
    height: position(endMinute),
    credits: summary.credits,
  }
}
