import { describe, expect, it } from 'vitest'
import type { GroupEvent } from '@ominira/pomi-sdk/generated/app'
import { eventPeriod, selectHomeEvents } from '@/features/groups/eventTiming'

const now = Date.parse('2026-11-12T15:00:00Z')

describe('event timing', () => {
  it.each([
    { startsAt: null, endsAt: null, expected: 'undated' },
    { startsAt: '2026-11-13T15:00:00Z', endsAt: null, expected: 'upcoming' },
    {
      startsAt: '2026-11-12T15:00:00Z',
      endsAt: '2026-11-12T16:00:00Z',
      expected: 'ongoing',
    },
    {
      startsAt: '2026-11-11T15:00:00Z',
      endsAt: '2026-11-13T15:00:00Z',
      expected: 'ongoing',
    },
    {
      startsAt: '2026-11-11T15:00:00Z',
      endsAt: '2026-11-12T15:00:00Z',
      expected: 'past',
    },
    { startsAt: '2026-11-11T15:00:00Z', endsAt: null, expected: 'past' },
    { startsAt: null, endsAt: '2026-11-13T15:00:00Z', expected: 'undated' },
  ])(
    'classifies $startsAt / $endsAt as $expected',
    ({ startsAt, endsAt, expected }) => {
      expect(eventPeriod({ startsAt, endsAt }, now)).toBe(expected)
    },
  )
})

it('prioritizes the thirty-day window and falls back to only the next distant event', () => {
  const event = (id: number, days: number) =>
    ({
      id,
      startsAt: new Date(now + days * 86_400_000).toISOString(),
      endsAt: null,
    }) as GroupEvent
  expect(
    selectHomeEvents(
      [event(1, 40), event(2, 10), event(3, 20), event(4, -1)],
      now,
    ).map((item) => item.id),
  ).toEqual([2, 3])
  expect(
    selectHomeEvents([event(1, 50), event(2, 40)], now).map((item) => item.id),
  ).toEqual([2])
  expect(
    selectHomeEvents(
      [
        { ...event(1, -2), endsAt: new Date(now + 86_400_000).toISOString() },
        event(2, 10),
      ],
      now,
    ).map((item) => item.id),
  ).toEqual([1, 2])
})
