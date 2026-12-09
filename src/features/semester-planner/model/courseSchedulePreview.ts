import { scheduleMinutes } from '@pomi/planner-domain/semester'
import type { ClassMeeting, SemesterClass } from '@pomi/planner-domain/semester'

export type CoursePreviewInterval = {
  dayOfWeek: ClassMeeting['dayOfWeek']
  start: string
  end: string
  classCodes: ReadonlyArray<string>
}

export function aggregateCourseMeetings(
  meetings: ReadonlyArray<ClassMeeting>,
  classes: ReadonlyArray<SemesterClass>,
): Array<CoursePreviewInterval> {
  const codes = new Map(classes.map((item) => [item.id, item.code]))
  const filtered = meetings.filter((meeting) => codes.has(meeting.classId))
  const result: Array<CoursePreviewInterval> = []
  const days = [...new Set(filtered.map((meeting) => meeting.dayOfWeek))].sort()
  for (const dayOfWeek of days) {
    const dayMeetings = filtered.filter(
      (meeting) => meeting.dayOfWeek === dayOfWeek,
    )
    const boundaries = [
      ...new Set(
        dayMeetings.flatMap((meeting) => [meeting.start, meeting.end]),
      ),
    ].sort((a, b) => scheduleMinutes(a) - scheduleMinutes(b))
    for (let i = 0; i < boundaries.length - 1; i++) {
      const start = boundaries[i]
      const end = boundaries[i + 1]
      const classCodes = [
        ...new Set(
          dayMeetings
            .filter(
              (meeting) =>
                scheduleMinutes(meeting.start) < scheduleMinutes(end) &&
                scheduleMinutes(meeting.end) > scheduleMinutes(start),
            )
            .map((meeting) => codes.get(meeting.classId)!),
        ),
      ].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }))
      if (!classCodes.length) continue
      const previous = result.at(-1)
      if (
        previous &&
        previous.dayOfWeek === dayOfWeek &&
        previous.end === start &&
        previous.classCodes.join('\0') === classCodes.join('\0')
      ) {
        previous.end = end
      } else {
        result.push({ dayOfWeek, start, end, classCodes })
      }
    }
  }
  return result
}
