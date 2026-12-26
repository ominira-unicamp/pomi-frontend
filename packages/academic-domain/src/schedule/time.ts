export function scheduleMinutes(value: string) {
  const [hours, minute] = value.split(':').map(Number)
  return hours * 60 + minute
}

export function scheduleOverlap(
  left: Readonly<{ start: string; end: string }>,
  right: Readonly<{ start: string; end: string }>,
) {
  const startMinute = Math.max(
    scheduleMinutes(left.start),
    scheduleMinutes(right.start),
  )
  const endMinute = Math.min(
    scheduleMinutes(left.end),
    scheduleMinutes(right.end),
  )
  return startMinute < endMinute ? { startMinute, endMinute } : undefined
}

export function findScheduleConflicts<
  TMeeting extends Readonly<{
    classId: number
    dayOfWeek: string
    start: string
    end: string
  }>,
>(meetings: ReadonlyArray<TMeeting>) {
  const conflicts: Array<
    Readonly<{
      meeting: TMeeting
      conflictingMeeting: TMeeting
      overlap: { startMinute: number; endMinute: number }
    }>
  > = []
  for (let index = 0; index < meetings.length; index += 1) {
    const meeting = meetings[index]
    for (
      let otherIndex = index + 1;
      otherIndex < meetings.length;
      otherIndex += 1
    ) {
      const conflictingMeeting = meetings[otherIndex]
      if (
        meeting.classId === conflictingMeeting.classId ||
        meeting.dayOfWeek !== conflictingMeeting.dayOfWeek
      )
        continue
      const overlap = scheduleOverlap(meeting, conflictingMeeting)
      if (overlap) conflicts.push({ meeting, conflictingMeeting, overlap })
    }
  }
  return conflicts
}
