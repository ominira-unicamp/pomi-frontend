import {
  scheduleDays as days,
  scheduleEndHour as endHour,
  scheduleRowCount as gridRowCount,
  scheduleMinutes as minutes,
  scheduleStartHour as startHour,
} from '@pomi/planner-domain/semester'
import { useMemo, useState } from 'react'
import type {
  ClassMeeting,
  GridSelection,
  SemesterClass,
  SemesterCourse,
} from '@pomi/planner-domain/semester'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import type { CoursePreviewInterval } from '@/features/semester-planner/model/courseSchedulePreview'
import type { TimePeriod } from '@/features/semester-planner/model/classGuideFilters'
import type { ScheduleLane } from '@/features/semester-planner/model/scheduleBlockLayout'
import { timePeriodRanges } from '@/features/semester-planner/model/classGuideFilters'
import {
  groupClassMeetings,
  layoutScheduleBlocks,
} from '@/features/semester-planner/model/scheduleBlockLayout'

const dayNames: Record<(typeof days)[number][0], string> = {
  MONDAY: 'Segunda-feira',
  TUESDAY: 'Terça-feira',
  WEDNESDAY: 'Quarta-feira',
  THURSDAY: 'Quinta-feira',
  FRIDAY: 'Sexta-feira',
  SATURDAY: 'Sábado',
}

type ScheduleGridSelection = Readonly<{
  ref: RefObject<HTMLDivElement | null>
  activeSelection?: GridSelection
  highlightedDayIndexes: ReadonlyArray<number>
  isDragging: boolean
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void
  onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void
  onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void
  onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => void
}>

export function SemesterScheduleGrid({
  selectedClasses,
  meetings,
  coursesById,
  conflictingClassIds,
  previewClass,
  coursePreview,
  filterDays,
  timePeriods,
  onToggleFilterDay,
  selection,
  isClassSelectionEnabled,
  onSelectedClassClick,
}: {
  selectedClasses: ReadonlyArray<SemesterClass>
  meetings: ReadonlyArray<ClassMeeting>
  coursesById: ReadonlyMap<number, SemesterCourse>
  conflictingClassIds: ReadonlySet<number>
  previewClass?: SemesterClass
  coursePreview?: {
    code: string
    meetings: ReadonlyArray<CoursePreviewInterval>
  }
  filterDays: ReadonlyArray<string>
  timePeriods: ReadonlyArray<TimePeriod>
  onToggleFilterDay: (day: (typeof days)[number][0]) => void
  selection: ScheduleGridSelection
  isClassSelectionEnabled: boolean
  onSelectedClassClick: (classId: number) => void
}) {
  const [selectedDay, setSelectedDay] =
    useState<(typeof days)[number][0]>('MONDAY')
  const [mobileScheduleView, setMobileScheduleView] = useState<'day' | 'week'>(
    'day',
  )
  const meetingsByClassId = useMemo(() => {
    const indexed = new Map<number, Array<ClassMeeting>>()
    for (const meeting of meetings) {
      const group = indexed.get(meeting.classId) ?? []
      group.push(meeting)
      indexed.set(meeting.classId, group)
    }
    for (const [classId, classMeetings] of indexed)
      indexed.set(classId, groupClassMeetings(classMeetings))
    return indexed
  }, [meetings])
  const activeSelection = selection.activeSelection
  const visibleSelections =
    !selection.isDragging && timePeriods.length
      ? timePeriods
          .map((period) => {
            const [start, end] = timePeriodRanges[period]
            return {
              startRow: minutes(start) / 60 - startHour,
              endRow: minutes(end) / 60 - startHour,
            }
          })
          .sort((a, b) => a.startRow - b.startRow)
          .reduce<Array<{ startRow: number; endRow: number }>>(
            (ranges, range) => {
              const previous = ranges.at(-1)
              if (previous && range.startRow <= previous.endRow)
                previous.endRow = Math.max(previous.endRow, range.endRow)
              else ranges.push(range)
              return ranges
            },
            [],
          )
      : activeSelection
        ? [activeSelection]
        : []
  const highlightedDays =
    !selection.isDragging && timePeriods.length && !filterDays.length
      ? days.map((_, index) => index)
      : selection.highlightedDayIndexes
  const dayRanges = [...new Set(highlightedDays)]
    .sort((a, b) => a - b)
    .reduce<Array<{ start: number; end: number }>>((ranges, day) => {
      const previous = ranges.at(-1)
      if (previous && day === previous.end + 1) previous.end = day
      else ranges.push({ start: day, end: day })
      return ranges
    }, [])
  const selectedMeetings = selectedClasses.flatMap(
    (classItem) => meetingsByClassId.get(classItem.id) ?? [],
  )
  const mobileLaneLayout = layoutScheduleBlocks(
    selectedMeetings.map((meeting) => ({
      ...meeting,
      key: `selected-${meeting.id}`,
    })),
  )
  const previewMeetings = previewClass
    ? (meetingsByClassId.get(previewClass.id) ?? [])
    : (coursePreview?.meetings ?? [])
  const laneLayout = layoutScheduleBlocks([
    ...selectedMeetings.map((meeting) => ({
      ...meeting,
      key: `selected-${meeting.id}`,
    })),
    ...previewMeetings.map((meeting) => ({
      ...meeting,
      key: `preview-${meeting.dayOfWeek}-${meeting.start}-${meeting.end}`,
    })),
  ])
  const dayMeetings = selectedClasses
    .flatMap((classItem) =>
      (meetingsByClassId.get(classItem.id) ?? [])
        .filter((meeting) => meeting.dayOfWeek === selectedDay)
        .map((meeting) => ({ classItem, meeting })),
    )
    .sort((a, b) => minutes(a.meeting.start) - minutes(b.meeting.start))
  const weekMeetings = selectedClasses.flatMap((classItem) =>
    (meetingsByClassId.get(classItem.id) ?? []).filter((meeting) =>
      days.some(([day]) => day === meeting.dayOfWeek),
    ),
  )
  const weekStart = weekMeetings.length
    ? Math.floor(
        Math.min(...weekMeetings.map((meeting) => minutes(meeting.start))) /
          120,
      ) * 2
    : startHour
  const weekEnd = weekMeetings.length
    ? Math.ceil(
        Math.max(...weekMeetings.map((meeting) => minutes(meeting.end))) / 120,
      ) * 2
    : endHour
  const weekHours = Math.max(2, weekEnd - weekStart)
  const hourMarkers = Array.from(
    { length: Math.ceil(weekHours / 2) },
    (_, index) => weekStart + index * 2,
  )

  return (
    <>
      <section className="xl:hidden" aria-label="Horário">
        <div
          className="mb-4 grid grid-cols-2 rounded-md border-2 border-border p-1"
          aria-label="Visualização do horário"
        >
          {(['day', 'week'] as const).map((view) => (
            <button
              key={view}
              type="button"
              aria-pressed={mobileScheduleView === view}
              onClick={() => setMobileScheduleView(view)}
              className={`min-h-10 rounded text-sm font-bold ${mobileScheduleView === view ? 'bg-primary text-primary-foreground' : ''}`}
            >
              {view === 'day' ? 'Por dia' : 'Semana'}
            </button>
          ))}
        </div>
        {mobileScheduleView === 'week' ? (
          <>
            <p className="mb-3 text-sm text-muted-foreground">
              Toque em um dia para ver os detalhes.
            </p>
            <div className="grid grid-cols-[2rem_repeat(6,minmax(0,1fr))_2rem]">
              <div />
              {days.map(([, label]) => (
                <div key={label} className="pb-2 text-center text-xs font-bold">
                  {label}
                </div>
              ))}
              <div aria-hidden="true" />
              <div className="relative h-80 text-right text-xs text-muted-foreground">
                {hourMarkers.map((hour) => (
                  <span
                    key={hour}
                    className="absolute right-1"
                    style={{
                      top: `${((hour - weekStart) / weekHours) * 100}%`,
                    }}
                  >
                    {String(hour).padStart(2, '0')}
                  </span>
                ))}
              </div>
              {days.map(([day, label]) => (
                <button
                  key={day}
                  type="button"
                  aria-label={`Ver ${label}`}
                  onClick={() => {
                    setSelectedDay(day)
                    setMobileScheduleView('day')
                  }}
                  className="relative h-80 border-l border-border bg-background text-left"
                >
                  {hourMarkers.map((hour) => (
                    <span
                      key={hour}
                      className="absolute left-0 w-full border-t border-border"
                      style={{
                        top: `${((hour - weekStart) / weekHours) * 100}%`,
                      }}
                    />
                  ))}
                  {selectedClasses.flatMap((classItem) =>
                    (meetingsByClassId.get(classItem.id) ?? [])
                      .filter((meeting) => meeting.dayOfWeek === day)
                      .map((meeting) => {
                        const { lane, count } = mobileLaneLayout.get(
                          `selected-${meeting.id}`,
                        )!
                        return (
                          <span
                            key={meeting.id}
                            title={`${classItem.courseCode} · Turma ${classItem.code} · ${meeting.start}–${meeting.end}`}
                            className={`absolute truncate rounded border bg-primary/20 px-0.5 text-[10px] font-bold ${conflictingClassIds.has(classItem.id) ? 'border-destructive' : 'border-primary'}`}
                            style={{
                              left: `calc(${(lane / count) * 100}% + 2px)`,
                              width: `calc(${100 / count}% - 4px)`,
                              top: `${((minutes(meeting.start) - weekStart * 60) / (weekHours * 60)) * 100}%`,
                              height: `${((minutes(meeting.end) - minutes(meeting.start)) / (weekHours * 60)) * 100}%`,
                            }}
                          >
                            {classItem.courseCode}
                          </span>
                        )
                      }),
                  )}
                </button>
              ))}
              <div aria-hidden="true" />
            </div>
          </>
        ) : (
          <>
            <div
              className="grid grid-cols-6 gap-1"
              role="group"
              aria-label="Escolher dia"
            >
              {days.map(([day, label]) => {
                const count = new Set(
                  weekMeetings
                    .filter((meeting) => meeting.dayOfWeek === day)
                    .map((meeting) => meeting.classId),
                ).size
                return (
                  <button
                    key={day}
                    type="button"
                    aria-label={`${dayNames[day]}, ${count} ${count === 1 ? 'turma' : 'turmas'}`}
                    aria-pressed={selectedDay === day}
                    onClick={() => setSelectedDay(day)}
                    className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-md text-sm font-bold ${selectedDay === day ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-muted'}`}
                  >
                    {label}
                    <span
                      aria-hidden="true"
                      className={`text-xs font-medium ${selectedDay === day ? 'text-primary-foreground' : 'text-muted-foreground'}`}
                    >
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>
            <h3 className="mt-4 text-sm font-extrabold">
              {dayNames[selectedDay]}
            </h3>
            <div className="mt-2 space-y-2" aria-live="polite">
              {dayMeetings.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nenhuma turma neste dia.
                </p>
              ) : (
                dayMeetings.map(({ classItem, meeting }) => (
                  <button
                    key={meeting.id}
                    type="button"
                    onClick={() => onSelectedClassClick(classItem.id)}
                    className="flex w-full gap-3 rounded-md border-2 border-border bg-background p-3 text-left"
                  >
                    <span className="shrink-0 text-sm font-bold">
                      {meeting.start}–{meeting.end}
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className="block font-bold">
                        {classItem.courseCode} · Turma {classItem.code}
                      </span>
                      <span className="block text-muted-foreground">
                        {coursesById.get(classItem.courseId)?.name}
                      </span>
                      {meeting.roomCode && (
                        <span className="block text-muted-foreground">
                          {meeting.roomCode}
                        </span>
                      )}
                      {conflictingClassIds.has(classItem.id) && (
                        <span className="block font-bold text-destructive">
                          Conflito de horário
                        </span>
                      )}
                    </span>
                  </button>
                ))
              )}
            </div>
          </>
        )}
      </section>
      <section className="hidden h-[32rem] min-w-0 overflow-auto rounded-lg border-2 border-border bg-card xl:block xl:h-full xl:rounded-none xl:border-0">
        <div className="flex h-full min-w-[37rem] flex-col">
          <div className="grid shrink-0 grid-cols-[3.5rem_repeat(6,minmax(5.5rem,1fr))]">
            <div className="sticky left-0 z-20 border-b border-border/50 bg-muted/30" />
            {days.map(([day, label]) => (
              <button
                key={day}
                type="button"
                aria-label={`Filtrar ${dayNames[day]}`}
                aria-pressed={filterDays.includes(day)}
                onClick={() => onToggleFilterDay(day)}
                className={`pomi-focus border-b border-l border-border/50 py-2 text-center text-xs font-extrabold tracking-wide hover:bg-muted ${filterDays.includes(day) ? 'bg-primary/10 text-primary' : 'bg-muted/30 text-muted-foreground'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="relative grid min-h-0 flex-1 grid-cols-[3.5rem_repeat(6,minmax(5.5rem,1fr))]">
              <div
                className={`relative sticky left-0 z-10 grid select-none bg-muted/20 ${isClassSelectionEnabled ? 'touch-none' : ''}`}
                onPointerDown={
                  isClassSelectionEnabled ? selection.onPointerDown : undefined
                }
                onPointerMove={
                  isClassSelectionEnabled ? selection.onPointerMove : undefined
                }
                onPointerUp={
                  isClassSelectionEnabled ? selection.onPointerUp : undefined
                }
                onPointerCancel={
                  isClassSelectionEnabled
                    ? selection.onPointerCancel
                    : undefined
                }
                style={{
                  gridTemplateRows: `repeat(${endHour - startHour}, minmax(0, 1fr))`,
                }}
              >
                {Array.from({ length: endHour - startHour }, (_, index) => (
                  <div
                    key={index}
                    className={`border-b border-border/40 pr-2 pt-1 text-right text-xs hover:bg-muted ${visibleSelections.some((range) => index >= range.startRow && index < range.endRow) ? 'bg-primary/10 text-primary' : 'text-muted-foreground'}`}
                  >
                    {String(startHour + index).padStart(2, '0')}:00
                  </div>
                ))}
              </div>
              {days.map(([day]) => (
                <div
                  key={day}
                  className="grid border-l border-border/40"
                  style={{
                    gridTemplateRows: `repeat(${endHour - startHour}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: endHour - startHour }, (_, index) => (
                    <div key={index} className="border-b border-border/40" />
                  ))}
                </div>
              ))}
              <div
                ref={selection.ref}
                className={`absolute inset-y-0 left-[3.5rem] right-0 z-[1] select-none ${isClassSelectionEnabled ? 'touch-none' : 'pointer-events-none'} ${selection.isDragging ? 'cursor-crosshair' : ''}`}
                onPointerDown={
                  isClassSelectionEnabled ? selection.onPointerDown : undefined
                }
                onPointerMove={
                  isClassSelectionEnabled ? selection.onPointerMove : undefined
                }
                onPointerUp={
                  isClassSelectionEnabled ? selection.onPointerUp : undefined
                }
                onPointerCancel={
                  isClassSelectionEnabled
                    ? selection.onPointerCancel
                    : undefined
                }
              >
                {visibleSelections.flatMap((range) =>
                  dayRanges.map((dayRange) => (
                    <div
                      key={`${dayRange.start}-${dayRange.end}-${range.startRow}-${range.endRow}`}
                      className="pointer-events-none absolute rounded border border-primary/35 bg-primary/5"
                      style={{
                        left: `${(dayRange.start / days.length) * 100}%`,
                        width: `${((dayRange.end - dayRange.start + 1) / days.length) * 100}%`,
                        top: `${(range.startRow / gridRowCount) * 100}%`,
                        height: `${((range.endRow - range.startRow) / gridRowCount) * 100}%`,
                      }}
                    />
                  )),
                )}
              </div>
              {!previewClass &&
                coursePreview?.meetings.map((meeting) => (
                  <CoursePreviewBlock
                    key={`${meeting.dayOfWeek}-${meeting.start}`}
                    code={coursePreview.code}
                    meeting={meeting}
                    layout={laneLayout.get(
                      `preview-${meeting.dayOfWeek}-${meeting.start}-${meeting.end}`,
                    )}
                  />
                ))}
              {selectedClasses.flatMap((classItem) =>
                (meetingsByClassId.get(classItem.id) ?? []).map((meeting) => (
                  <ScheduleClassBlock
                    key={meeting.id}
                    classItem={classItem}
                    meeting={meeting}
                    course={coursesById.get(classItem.courseId)}
                    hasConflict={conflictingClassIds.has(classItem.id)}
                    layout={laneLayout.get(`selected-${meeting.id}`)}
                    onClick={() => onSelectedClassClick(classItem.id)}
                  />
                )),
              )}
              {previewClass &&
                (meetingsByClassId.get(previewClass.id) ?? []).map(
                  (meeting) => (
                    <ScheduleClassBlock
                      key={`preview-${meeting.id}`}
                      classItem={previewClass}
                      meeting={meeting}
                      preview
                      layout={laneLayout.get(
                        `preview-${meeting.dayOfWeek}-${meeting.start}-${meeting.end}`,
                      )}
                    />
                  ),
                )}
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

function CoursePreviewBlock({
  code,
  meeting,
  layout,
}: {
  code: string
  meeting: CoursePreviewInterval
  layout?: ScheduleLane
}) {
  const dayIndex = days.findIndex(([day]) => day === meeting.dayOfWeek)
  if (dayIndex < 0) return null
  return (
    <div
      aria-label={`Horários possíveis de ${code}: turmas ${meeting.classCodes.join(', ')}`}
      className="pointer-events-none absolute z-20 overflow-hidden rounded border-2 border-dashed border-primary bg-primary/10 p-1 text-left text-[11px] font-bold opacity-45"
      style={{
        ...laneStyle(dayIndex, layout),
        top: `${((minutes(meeting.start) - startHour * 60) / ((endHour - startHour) * 60)) * 100}%`,
        height: `${((minutes(meeting.end) - minutes(meeting.start)) / ((endHour - startHour) * 60)) * 100}%`,
      }}
    >
      {code} · {meeting.classCodes.join(', ')}
    </div>
  )
}

function ScheduleClassBlock({
  classItem,
  meeting,
  course,
  hasConflict = false,
  preview = false,
  layout,
  onClick,
}: {
  classItem: SemesterClass
  meeting: ClassMeeting
  course?: SemesterCourse
  hasConflict?: boolean
  preview?: boolean
  layout?: ScheduleLane
  onClick?: () => void
}) {
  const dayIndex = days.findIndex(([day]) => day === meeting.dayOfWeek)
  const top =
    ((minutes(meeting.start) - startHour * 60) / ((endHour - startHour) * 60)) *
    100
  const height =
    ((minutes(meeting.end) - minutes(meeting.start)) /
      ((endHour - startHour) * 60)) *
    100
  const className = `absolute overflow-hidden rounded-md border border-primary bg-primary/10 px-1.5 py-1 text-left text-[11px] font-bold ${preview ? 'pointer-events-none z-20 border-dashed opacity-45' : `z-10 shadow-sm ${hasConflict ? 'ring-2 ring-destructive' : ''}`}`
  const style = {
    ...laneStyle(dayIndex, layout),
    top: `${top}%`,
    height: `${height}%`,
  }

  if (preview) {
    return (
      <div className={className} style={style}>
        {classItem.courseCode} · {classItem.code}
      </div>
    )
  }

  return (
    <button
      className={className}
      style={style}
      title={`${course?.name ?? classItem.courseCode} — Turma ${classItem.code}`}
      onClick={onClick}
    >
      <span className="block truncate">
        {classItem.courseCode} · {classItem.code}
      </span>
      <span className="block truncate font-medium">{meeting.roomCode}</span>
    </button>
  )
}

function laneStyle(dayIndex: number, layout?: ScheduleLane) {
  const { lane, count } = layout ?? { lane: 0, count: 1 }
  return {
    left: `calc(3.5rem + (${dayIndex} + ${lane / count}) * (100% - 3.5rem) / 6 + 3px)`,
    width: `calc((100% - 3.5rem) / ${6 * count} - 6px)`,
  }
}
