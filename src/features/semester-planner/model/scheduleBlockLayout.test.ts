import { describe, expect, it } from 'vitest'
import { groupClassMeetings, layoutScheduleBlocks } from './scheduleBlockLayout'

describe('schedule block layout', () => {
  it('assigns separate lanes to overlapping classes and reuses them after a meeting ends', () => {
    const blocks = [
      { key: 'a', dayOfWeek: 'MONDAY' as const, start: '10:00', end: '12:00' },
      { key: 'b', dayOfWeek: 'MONDAY' as const, start: '11:00', end: '13:00' },
      { key: 'c', dayOfWeek: 'MONDAY' as const, start: '11:30', end: '12:30' },
      { key: 'd', dayOfWeek: 'MONDAY' as const, start: '12:00', end: '13:00' },
      { key: 'e', dayOfWeek: 'MONDAY' as const, start: '13:00', end: '14:00' },
    ]
    const result = layoutScheduleBlocks(blocks)
    expect([
      result.get('a')?.lane,
      result.get('b')?.lane,
      result.get('c')?.lane,
    ]).toEqual([0, 1, 2])
    expect(result.get('d')).toEqual({ lane: 0, count: 3 })
    expect(result.get('e')).toEqual({ lane: 0, count: 1 })
  })

  it('groups duplicate meetings of the same class and lists their rooms once', () => {
    const base = {
      id: 1,
      classId: 1,
      dayOfWeek: 'MONDAY' as const,
      start: '10:00',
      end: '12:00',
      roomCode: 'CB01',
    }
    expect(
      groupClassMeetings([
        base,
        { ...base, id: 2, roomCode: 'CB02' },
        { ...base, id: 3 },
      ]),
    ).toEqual([{ ...base, roomCode: 'CB01, CB02' }])
  })
})
