import { scheduleMinutes } from '@pomi/planner-domain/semester'
import type { ClassMeeting } from '@pomi/planner-domain/semester'

type Interval = Pick<ClassMeeting, 'dayOfWeek' | 'start' | 'end'> & {
  key: string
}
export type ScheduleLane = { lane: number; count: number }

export function layoutScheduleBlocks(
  blocks: ReadonlyArray<Interval>,
): Map<string, ScheduleLane> {
  const result = new Map<string, ScheduleLane>()
  for (const day of new Set(blocks.map((block) => block.dayOfWeek))) {
    const sorted = blocks
      .filter((block) => block.dayOfWeek === day)
      .sort(
        (a, b) =>
          scheduleMinutes(a.start) - scheduleMinutes(b.start) ||
          scheduleMinutes(a.end) - scheduleMinutes(b.end) ||
          a.key.localeCompare(b.key),
      )
    let group: Array<{ key: string; lane: number }> = []
    let laneEnds: Array<number> = []
    let groupEnd = -1
    const flush = () => {
      for (const item of group)
        result.set(item.key, { lane: item.lane, count: laneEnds.length })
      group = []
      laneEnds = []
    }
    for (const block of sorted) {
      const start = scheduleMinutes(block.start)
      const end = scheduleMinutes(block.end)
      if (group.length && start >= groupEnd) flush()
      let lane = laneEnds.findIndex((previousEnd) => previousEnd <= start)
      if (lane < 0) {
        lane = laneEnds.length
        laneEnds.push(end)
      } else laneEnds[lane] = end
      group.push({ key: block.key, lane })
      groupEnd = Math.max(groupEnd, end)
    }
    flush()
  }
  return result
}

export function groupClassMeetings(
  meetings: ReadonlyArray<ClassMeeting>,
): Array<ClassMeeting> {
  const groups = new Map<string, ClassMeeting>()
  for (const meeting of meetings) {
    const key = `${meeting.classId}:${meeting.dayOfWeek}:${meeting.start}:${meeting.end}`
    const previous = groups.get(key)
    if (!previous) groups.set(key, meeting)
    else {
      const rooms = [
        ...new Set(
          [previous.roomCode, meeting.roomCode]
            .flatMap((room) => room.split(', '))
            .filter(Boolean),
        ),
      ]
      groups.set(key, { ...previous, roomCode: rooms.join(', ') })
    }
  }
  return [...groups.values()]
}
