import { describe, expect, it } from 'vitest'
import {
  buildSemesterPlanningExport,
  compactGapHeight,
  defaultExportOptions,
} from './semesterPlanningExport'
import { semesterExportReferenceFixture as fixture } from './fixtures/semesterExportFixture'

const compact = { ...defaultExportOptions, compact: true }
describe('PNG layout with the reference planning', () => {
  it('uses the real summary rules for credits, hours and conflicts', () => {
    const model = buildSemesterPlanningExport(fixture)
    expect(model.summary).toEqual({
      disciplines: 9,
      credits: 34,
      weeklyMinutes: 1920,
      conflicts: 2,
    })
    expect(model.days.map(([day]) => day)).toEqual([
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
    ])
    expect(model.ticks.at(-1)?.label).toBe('23:00')
    expect(model.ticks.at(-1)?.top).toBe(model.height)
    expect(model.gaps).toEqual([])
    expect(model.blocks).toHaveLength(fixture.meetings.length)
    expect(model.blocks.filter((b) => b.hasConflict)).toHaveLength(4)
  })
  it('compacts only globally free intervals and keeps proportional class durations', () => {
    const regular = buildSemesterPlanningExport(fixture)
    const model = buildSemesterPlanningExport(fixture, compact)
    expect(model.gaps.map(({ start, end }) => [start, end])).toEqual([
      [720, 840],
      [960, 1140],
    ])
    expect(model.height).toBe(regular.height - 5 * 64 + 2 * compactGapHeight)
    for (const block of model.blocks) {
      const original = regular.blocks.find((b) => b.id === block.id)!
      expect(block.height).toBe(original.height)
      expect(block.classItem.colorIndex).toBe(original.classItem.colorIndex)
    }
    const thursdayNoon = model.blocks.find(
      (b) => b.dayOfWeek === 'THURSDAY' && b.end === '12:00',
    )!
    expect(thursdayNoon.top + thursdayNoon.height).toBe(model.gaps[0].top)
    const tuesdayOverlap = model.blocks.filter(
      (b) => b.dayOfWeek === 'TUESDAY' && b.hasConflict,
    )
    expect(tuesdayOverlap[0].top).toBe(tuesdayOverlap[1].top)
  })
  it('does not compact a short free interval or a gap occupied on another day', () => {
    const model = buildSemesterPlanningExport(
      {
        ...fixture,
        meetings: [
          { ...fixture.meetings[0], start: '08:15', end: '09:45' },
          { ...fixture.meetings[1], start: '10:30', end: '11:15' },
          {
            ...fixture.meetings[2],
            dayOfWeek: 'FRIDAY',
            start: '09:45',
            end: '10:30',
          },
        ],
      },
      compact,
    )
    expect(model.gaps).toEqual([])
    expect(model.ticks[0].label).toBe('08:00')
    expect(model.ticks.at(-1)?.label).toBe('11:30')
  })
  it('increases logical width and time scale rather than shrinking dense identifiers', () => {
    const model = buildSemesterPlanningExport({
      ...fixture,
      meetings: fixture.classes.map((item, index) => ({
        ...fixture.meetings[0],
        id: index + 1,
        classId: item.id,
        start: '08:05',
        end: '08:15',
      })),
    })
    expect(model.blocks.every((b) => b.lanes === 9 && b.height >= 38)).toBe(
      true,
    )
    expect(model.width).toBeGreaterThan(1200)
    expect(model.summary.conflicts).toBe(36)
  })
  it('keeps touching blocks and their different rooms distinct', () => {
    const model = buildSemesterPlanningExport({
      ...fixture,
      meetings: [
        {
          ...fixture.meetings[0],
          start: '08:30',
          end: '09:15',
          roomCode: 'PB01',
        },
        {
          ...fixture.meetings[0],
          id: 999,
          start: '09:15',
          end: '10:45',
          roomCode: 'PB02',
        },
      ],
    })
    expect(model.blocks).toHaveLength(2)
    expect(model.blocks[0].top + model.blocks[0].height).toBe(
      model.blocks[1].top,
    )
    expect(model.conflicts).toEqual([])
    expect(model.blocks.map((b) => b.roomCode)).toEqual(['PB01', 'PB02'])
  })
  it('keeps unselected meetings out of the export and its metrics', () => {
    const model = buildSemesterPlanningExport({
      ...fixture,
      meetings: [
        ...fixture.meetings,
        {
          ...fixture.meetings[0],
          id: 9999,
          classId: 9999,
          dayOfWeek: 'SATURDAY',
          start: '00:00',
          end: '23:59',
        },
      ],
    })
    expect(model.summary).toEqual(buildSemesterPlanningExport(fixture).summary)
    expect(model.days).toHaveLength(4)
  })
  it('produces valid empty data and preserves unscheduled classes', () => {
    const model = buildSemesterPlanningExport(
      { ...fixture, meetings: [] },
      compact,
    )
    expect(model.days).toEqual([])
    expect(model.blocks).toEqual([])
    expect(model.entries).toHaveLength(9)
    expect(Number.isFinite(model.width)).toBe(true)
    expect(Number.isFinite(model.height)).toBe(true)
  })
})

it.each([
  ['08:15', '09:45', '08:00', '10:00'],
  ['14:30', '16:00', '14:30', '16:00'],
  ['19:10', '22:50', '19:00', '23:00'],
])(
  'bounds a single occupied period %s–%s without an additional final hour',
  (start, end, firstTick, lastTick) => {
    const model = buildSemesterPlanningExport({
      ...fixture,
      meetings: [{ ...fixture.meetings[0], start, end }],
    })
    expect(model.ticks[0].label).toBe(firstTick)
    expect(model.ticks.at(-1)?.label).toBe(lastTick)
    expect(model.ticks.at(-1)?.top).toBe(model.height)
    expect(model.blocks[0].lanes).toBe(1)
  },
)

it('preserves chronology and positions across the entire academic week', () => {
  const days = [
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ] as const
  const model = buildSemesterPlanningExport(
    {
      ...fixture,
      meetings: days.map((dayOfWeek, index) => ({
        ...fixture.meetings[0],
        id: index + 1,
        dayOfWeek,
        start: '08:00',
        end: '10:00',
      })),
    },
    compact,
  )
  expect(model.days.map(([day]) => day)).toEqual(days)
  expect(model.blocks.map((block) => block.dayIndex)).toEqual([
    0, 1, 2, 3, 4, 5,
  ])
  expect(model.blocks.every((block) => block.top === 0)).toBe(true)
  expect(model.gaps).toEqual([])
})
