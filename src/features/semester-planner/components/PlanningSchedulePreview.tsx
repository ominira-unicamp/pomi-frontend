import { useEffect, useRef, useState } from 'react'
import { scheduleMinutes } from '@pomi/planner-domain/semester'
import { layoutScheduleBlocks } from '../model/scheduleBlockLayout'
import { alternativeScale } from '../model/planningAlternatives'
import type { PlanningAlternative } from '../model/planningAlternatives'
import { cn } from '@/lib/utils'

const days = [
  ['MONDAY', 'Seg'],
  ['TUESDAY', 'Ter'],
  ['WEDNESDAY', 'Qua'],
  ['THURSDAY', 'Qui'],
  ['FRIDAY', 'Sex'],
  ['SATURDAY', 'Sáb'],
  ['SUNDAY', 'Dom'],
] as const

export function PlanningSchedulePreview({
  item,
  className,
}: {
  item: {
    meetings: PlanningAlternative['meetings']
    days: number
    plan: {
      name: string
      classes: ReadonlyArray<{ id: number; courseCode: string; code: string }>
    }
  }
  className?: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 350, height: 224 })
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const measure = () => {
      const { width, height } = container.getBoundingClientRect()
      if (width > 0 && height > 0)
        setSize((previous) =>
          previous.width === width && previous.height === height
            ? previous
            : { width, height },
        )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [])
  const blocks = item.meetings.map((meeting) => ({
    ...meeting,
    key: `${meeting.classId}-${meeting.id}`,
  }))
  const lanes = layoutScheduleBlocks(blocks)
  const occupiedDayIndexes = blocks.map((block) =>
    days.findIndex(([day]) => day === block.dayOfWeek),
  )
  const visibleDays = blocks.length
    ? days.slice(
        Math.min(...occupiedDayIndexes),
        Math.max(...occupiedDayIndexes) + 1,
      )
    : []
  const scale = alternativeScale([item])
  const left = 36
  const right = size.width - 2
  const top = 20
  const height = size.height - top - 12
  const columnWidth = (right - left) / visibleDays.length
  const tickStep = (scale.end - scale.start) / 60 > 18 ? 120 : 60
  const ticks = blocks.length
    ? [
        ...new Set([
          ...Array.from(
            { length: Math.floor((scale.end - scale.start) / tickStep) + 1 },
            (_, index) => scale.start + index * tickStep,
          ),
          scale.end,
        ]),
      ]
    : []
  const timeLabel = (time: number) =>
    `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`
  const meetingLabel = (block: (typeof blocks)[number]) => {
    const course = item.plan.classes.find(
      (value) => value.id === block.classId,
    )!
    return `${course.courseCode} · ${course.code} · ${days.find(([day]) => day === block.dayOfWeek)?.[1]} ${block.start.slice(0, 5)}–${block.end.slice(0, 5)}${lanes.get(block.key)!.count > 1 ? ' · Sobreposição' : ''}`
  }
  return (
    <div
      ref={containerRef}
      className={cn('h-56 w-full min-w-0 sm:h-60', className)}
    >
      {!blocks.length ? (
        <div className="flex h-full items-center justify-center rounded-md bg-muted/30 p-4 text-center text-sm text-muted-foreground">
          Horários indisponíveis para a prévia.
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${size.width} ${size.height}`}
          className="block h-full w-full"
          role="img"
          aria-label={`Grade semanal de ${item.plan.name}. ${item.days} ${item.days === 1 ? 'dia' : 'dias'} com aulas. ${blocks.map(meetingLabel).join('; ')}.`}
        >
          {visibleDays.map(([day, label], index) => (
            <g key={day}>
              <text
                x={left + (index + 0.5) * columnWidth}
                y="10"
                dominantBaseline="middle"
                textAnchor="middle"
                className="fill-muted-foreground text-[11px] font-medium"
              >
                {label}
              </text>
              <line
                x1={left + index * columnWidth}
                x2={left + index * columnWidth}
                y1={top}
                y2={top + height}
                className="stroke-border/20"
              />
            </g>
          ))}
          {ticks.map((time) => {
            const y =
              top + ((time - scale.start) / (scale.end - scale.start)) * height
            return (
              <g key={time}>
                <text
                  x="0"
                  y={y}
                  dominantBaseline="middle"
                  className="fill-muted-foreground text-[10px]"
                >
                  {timeLabel(time)}
                </text>
                <line
                  x1={left}
                  x2={right}
                  y1={y}
                  y2={y}
                  className="stroke-border/20"
                />
              </g>
            )
          })}
          {blocks.map((block) => {
            const day = visibleDays.findIndex(
              ([value]) => value === block.dayOfWeek,
            )
            const lane = lanes.get(block.key)!
            const course = item.plan.classes.find(
              (value) => value.id === block.classId,
            )!
            const x =
              left +
              day * columnWidth +
              (lane.lane * columnWidth) / lane.count +
              2
            const width = columnWidth / lane.count - 4
            const y =
              top +
              ((scheduleMinutes(block.start) - scale.start) /
                (scale.end - scale.start)) *
                height
            const h =
              ((scheduleMinutes(block.end) - scheduleMinutes(block.start)) /
                (scale.end - scale.start)) *
              height
            return (
              <g key={block.key}>
                <title>{meetingLabel(block)}</title>
                <rect
                  x={x}
                  y={y + 1.5}
                  width={Math.max(0, width)}
                  height={Math.max(0, h - 3)}
                  rx="2"
                  className="fill-schedule-1 stroke-primary"
                  strokeWidth="1.5"
                />
                {h >= 12 && width >= 16 && (
                  <foreignObject
                    x={x}
                    y={y}
                    width={width}
                    height={h}
                    className="overflow-hidden"
                  >
                    <div
                      className={cn(
                        'flex h-full items-center justify-center px-0.5 text-center font-mono font-bold leading-none text-schedule-foreground',
                        width < 48 ? 'text-[9px]' : 'text-[11px]',
                      )}
                    >
                      <span className="block min-w-0 max-w-full truncate">
                        {course.courseCode}
                      </span>
                    </div>
                  </foreignObject>
                )}
              </g>
            )
          })}
        </svg>
      )}
    </div>
  )
}
