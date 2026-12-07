import type { GroupEvent } from '@ominira/pomi-sdk/generated/app'

export function eventPeriod(
  event: Pick<GroupEvent, 'startsAt' | 'endsAt'>,
  now: number,
): 'upcoming' | 'ongoing' | 'past' | 'undated' {
  if (!event.startsAt) return 'undated'
  if (new Date(event.startsAt).getTime() > now) return 'upcoming'
  if (event.endsAt && new Date(event.endsAt).getTime() > now) return 'ongoing'
  return 'past'
}

export function selectHomeEvents(
  events: ReadonlyArray<GroupEvent>,
  now: number,
) {
  const future = events
    .filter((event) =>
      ['upcoming', 'ongoing'].includes(eventPeriod(event, now)),
    )
    .sort(
      (left, right) =>
        Date.parse(left.startsAt!) - Date.parse(right.startsAt!) ||
        left.id - right.id,
    )
  const nearby = future.filter(
    (event) =>
      eventPeriod(event, now) === 'ongoing' ||
      Date.parse(event.startsAt!) <= now + 30 * 86_400_000,
  )
  return nearby.length ? nearby.slice(0, 3) : future.slice(0, 1)
}
