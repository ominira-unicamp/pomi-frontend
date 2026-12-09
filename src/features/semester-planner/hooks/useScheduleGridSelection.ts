import { useMemo, useRef, useState } from 'react'
import {
  scheduleDays,
  scheduleRowCount,
  scheduleStartHour,
  selectionFromScheduleFilters,
} from '@pomi/planner-domain/semester'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { GridSelection } from '@pomi/planner-domain/semester'

function clampGridIndex(value: number, max: number) {
  return Math.max(0, Math.min(max, value))
}

export function useScheduleGridSelection({
  enabled,
  filterDays,
  filterStart,
  filterEnd,
  onFilterChange,
}: {
  enabled: boolean
  filterDays: ReadonlyArray<string>
  filterStart: string
  filterEnd: string
  onFilterChange: (filters: {
    days: ReadonlyArray<string>
    start: string
    end: string
  }) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const dragStart = useRef<{ day: number; row: number }>(undefined)
  const timeAxisDrag = useRef(false)
  const movedBetweenCells = useRef(false)
  const [draggedSelection, setDraggedSelection] = useState<GridSelection>()
  const [isDragging, setIsDragging] = useState(false)
  const filterSelection = useMemo(
    () => selectionFromScheduleFilters(filterDays, filterStart, filterEnd),
    [filterDays, filterEnd, filterStart],
  )
  const activeSelection = draggedSelection ?? filterSelection
  const highlightedDayIndexes =
    draggedSelection && timeAxisDrag.current
      ? filterDays.length
        ? filterDays
            .map((day) => scheduleDays.findIndex(([value]) => value === day))
            .filter((index) => index >= 0)
        : scheduleDays.map((_, index) => index)
      : draggedSelection
        ? Array.from(
            { length: draggedSelection.endDay - draggedSelection.startDay + 1 },
            (_, index) => draggedSelection.startDay + index,
          )
        : filterDays.length
          ? filterDays
              .map((day) => scheduleDays.findIndex(([value]) => value === day))
              .filter((index) => index >= 0)
          : activeSelection
            ? Array.from({ length: scheduleDays.length }, (_, index) => index)
            : []

  const gridPoint = (event: ReactPointerEvent<HTMLDivElement>) => {
    const element = ref.current
    if (!element) return undefined
    const rect = element.getBoundingClientRect()
    return {
      day: clampGridIndex(
        Math.floor(
          ((event.clientX - rect.left) / rect.width) * scheduleDays.length,
        ),
        scheduleDays.length - 1,
      ),
      row: clampGridIndex(
        Math.floor(
          ((event.clientY - rect.top) / rect.height) * scheduleRowCount,
        ),
        scheduleRowCount - 1,
      ),
    }
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!enabled || event.button !== 0) return
    const point = gridPoint(event)
    if (!point) return
    timeAxisDrag.current =
      event.clientX < (ref.current?.getBoundingClientRect().left ?? 0)
    dragStart.current = point
    movedBetweenCells.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
    setIsDragging(true)
    setDraggedSelection({
      startDay: point.day,
      endDay: point.day,
      startRow: point.row,
      endRow: point.row + 1,
    })
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStart.current) return
    const point = gridPoint(event)
    if (!point) return
    if (
      point.day !== dragStart.current.day ||
      point.row !== dragStart.current.row
    )
      movedBetweenCells.current = true
    setDraggedSelection({
      startDay: Math.min(dragStart.current.day, point.day),
      endDay: Math.max(dragStart.current.day, point.day),
      startRow: Math.min(dragStart.current.row, point.row),
      endRow: Math.max(dragStart.current.row, point.row) + 1,
    })
  }
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDragging || !draggedSelection) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    const start = `${String(scheduleStartHour + draggedSelection.startRow).padStart(2, '0')}:00`
    const end = `${String(scheduleStartHour + draggedSelection.endRow).padStart(2, '0')}:00`
    const clearHour =
      timeAxisDrag.current &&
      !movedBetweenCells.current &&
      filterStart === start &&
      filterEnd === end
    onFilterChange({
      days: timeAxisDrag.current
        ? filterDays
        : scheduleDays
            .slice(draggedSelection.startDay, draggedSelection.endDay + 1)
            .map(([day]) => day),
      start: clearHour ? '' : start,
      end: clearHour ? '' : end,
    })
    setDraggedSelection(undefined)
    dragStart.current = undefined
    timeAxisDrag.current = false
    setIsDragging(false)
  }
  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    setDraggedSelection(undefined)
    dragStart.current = undefined
    timeAxisDrag.current = false
    setIsDragging(false)
  }

  return {
    ref,
    activeSelection,
    highlightedDayIndexes,
    isDragging,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
  }
}
