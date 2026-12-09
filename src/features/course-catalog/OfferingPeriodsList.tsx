import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import { OfferingCard } from './OfferingCard'
import { OfferingTable } from './OfferingTable'
import type { Class, ClassSchedule } from '@ominira/pomi-sdk/generated/data'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'

export const OfferingPeriodsList = memo(function OfferingPeriodsList({
  items,
  meetings,
  schedulesReady,
  schedulesError,
  onDetails,
  view = 'cards',
}: {
  view?: 'cards' | 'table'
  items: ReadonlyArray<Class>
  meetings: ReadonlyArray<ClassSchedule>
  schedulesReady: boolean
  schedulesError: boolean
  onDetails: (
    ids: Array<number>,
    description: string,
    trigger: HTMLElement,
  ) => void
}) {
  const listRef = useRef<HTMLDivElement>(null)
  const orderedGroups = useMemo(() => {
    const grouped = new Map<number, Array<Class>>()
    for (const item of items) {
      const group = grouped.get(item.studyPeriodId)
      if (group) group.push(item)
      else grouped.set(item.studyPeriodId, [item])
    }
    const rank = { SUMMER: 0, FIRST_SEMESTER: 1, WINTER: 2, SECOND_SEMESTER: 3 }
    return [...grouped.entries()].sort(
      (a, b) =>
        b[1][0].studyPeriodYear - a[1][0].studyPeriodYear ||
        rank[b[1][0].studyPeriodYearPeriod] -
          rank[a[1][0].studyPeriodYearPeriod],
    )
  }, [items])
  const meetingsByClass = useMemo(() => {
    const indexed = new Map<number, Array<ClassSchedule>>()
    for (const meeting of meetings) {
      const group = indexed.get(meeting.classId)
      if (group) group.push(meeting)
      else indexed.set(meeting.classId, [meeting])
    }
    return indexed
  }, [meetings])
  useLayoutEffect(() => {
    const container = listRef.current
    if (!container) return
    const sections = Array.from(container.children) as Array<HTMLElement>
    const measure = () => {
      if (container.getBoundingClientRect().width === 0) return
      for (const section of sections)
        section.style.contentVisibility = 'visible'
      const heights = sections.map(
        (section) => section.getBoundingClientRect().height,
      )
      for (const [index, section] of sections.entries()) {
        section.style.containIntrinsicSize = `auto ${heights[index]}px`
        section.style.contentVisibility = 'auto'
      }
    }
    let width = container.getBoundingClientRect().width
    measure()
    const observer = new ResizeObserver((entries) => {
      const nextWidth = entries[0]?.contentRect.width
      if (nextWidth === 0 || nextWidth === width) return
      width = nextWidth
      measure()
    })
    observer.observe(container)
    return () => {
      observer.disconnect()
      for (const section of sections) {
        section.style.removeProperty('content-visibility')
        section.style.removeProperty('contain-intrinsic-size')
      }
    }
  }, [orderedGroups, meetingsByClass, schedulesReady, schedulesError, view])
  if (view === 'table') {
    return (
      <OfferingTable
        items={orderedGroups.flatMap(([, entries]) => entries)}
        meetingsByClass={meetingsByClass}
        schedulesReady={schedulesReady}
        schedulesError={schedulesError}
        onDetails={onDetails}
      />
    )
  }
  return (
    <div ref={listRef} className="space-y-8">
      {orderedGroups.map(([id, entries]) => (
        <section
          key={id}
          className="space-y-4"
          aria-labelledby={`offering-period-title-${id}`}
        >
          <h3
            id={`offering-period-title-${id}`}
            className="flex flex-wrap items-center gap-2 border-b border-border pb-3 text-lg font-extrabold"
          >
            {studyPeriodLabel({
              year: entries[0].studyPeriodYear,
              yearPeriod: entries[0].studyPeriodYearPeriod,
            })}
            <span className="text-sm font-medium text-muted-foreground">
              · {entries.length} {entries.length === 1 ? 'turma' : 'turmas'}
            </span>
          </h3>
          <div className="grid items-stretch gap-4 lg:grid-cols-2">
            {entries.map((item) => (
              <OfferingCard
                key={item.id}
                item={item}
                meetings={meetingsByClass.get(item.id) ?? []}
                schedulesReady={schedulesReady}
                schedulesError={schedulesError}
                onDetails={(element) =>
                  onDetails(
                    [item.id],
                    studyPeriodLabel({
                      year: item.studyPeriodYear,
                      yearPeriod: item.studyPeriodYearPeriod,
                    }),
                    element,
                  )
                }
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
})
