import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useScheduleGridSelection } from '@/features/semester-planner/hooks/useScheduleGridSelection'

describe('useScheduleGridSelection', () => {
  it('applies a time and day filter when dragging by touch', () => {
    const onFilterChange = vi.fn()
    const setPointerCapture = vi.fn()
    const { result } = renderHook(() =>
      useScheduleGridSelection({
        enabled: true,
        filterDays: [],
        filterStart: '',
        filterEnd: '',
        onFilterChange,
      }),
    )
    const element = document.createElement('div')
    element.setPointerCapture = setPointerCapture
    element.hasPointerCapture = () => true
    element.releasePointerCapture = vi.fn()
    element.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 600, height: 1600 }) as DOMRect
    Object.defineProperty(result.current.ref, 'current', { value: element })
    const event = {
      button: 0,
      pointerType: 'touch',
      pointerId: 1,
      clientX: 100,
      clientY: 100,
      currentTarget: element,
    } as never

    act(() => result.current.onPointerDown(event))
    act(() =>
      result.current.onPointerMove({
        ...(event as object),
        clientX: 250,
        clientY: 350,
      } as never),
    )
    act(() => result.current.onPointerUp(event))

    expect(setPointerCapture).toHaveBeenCalledWith(1)
    expect(result.current.isDragging).toBe(false)
    expect(onFilterChange).toHaveBeenCalledWith({
      days: ['TUESDAY', 'WEDNESDAY'],
      start: '08:00',
      end: '11:00',
    })
  })

  it('derives the visible selection from schedule filters', () => {
    const { result } = renderHook(() =>
      useScheduleGridSelection({
        enabled: true,
        filterDays: ['MONDAY', 'TUESDAY'],
        filterStart: '08:00',
        filterEnd: '10:00',
        onFilterChange: vi.fn(),
      }),
    )

    expect(result.current.activeSelection).toBeDefined()
    expect(result.current.highlightedDayIndexes).toHaveLength(2)
    act(() =>
      result.current.onPointerCancel({
        currentTarget: {
          hasPointerCapture: () => false,
        },
      } as never),
    )
    expect(result.current.isDragging).toBe(false)
  })

  it('filters hours from the time axis while preserving selected days', () => {
    const onFilterChange = vi.fn()
    const { result } = renderHook(() =>
      useScheduleGridSelection({
        enabled: true,
        filterDays: ['THURSDAY'],
        filterStart: '',
        filterEnd: '',
        onFilterChange,
      }),
    )
    const grid = document.createElement('div')
    grid.getBoundingClientRect = () =>
      ({ left: 100, top: 0, width: 600, height: 1600 }) as DOMRect
    Object.defineProperty(result.current.ref, 'current', { value: grid })
    const axis = document.createElement('div')
    axis.setPointerCapture = vi.fn()
    axis.hasPointerCapture = () => true
    axis.releasePointerCapture = vi.fn()
    const event = {
      button: 0,
      pointerId: 1,
      clientX: 50,
      clientY: 500,
      currentTarget: axis,
    }
    act(() => result.current.onPointerDown(event as never))
    act(() => result.current.onPointerMove({ ...event, clientY: 800 } as never))
    expect(result.current.highlightedDayIndexes).toEqual([3])
    act(() => result.current.onPointerUp(event as never))
    expect(onFilterChange).toHaveBeenCalledWith({
      days: ['THURSDAY'],
      start: '12:00',
      end: '16:00',
    })
  })

  it('clears an already selected single hour when clicked on the time axis', () => {
    const onFilterChange = vi.fn()
    const { result } = renderHook(() =>
      useScheduleGridSelection({
        enabled: true,
        filterDays: ['THURSDAY'],
        filterStart: '19:00',
        filterEnd: '20:00',
        onFilterChange,
      }),
    )
    const grid = document.createElement('div')
    grid.getBoundingClientRect = () =>
      ({ left: 100, top: 0, width: 600, height: 1600 }) as DOMRect
    Object.defineProperty(result.current.ref, 'current', { value: grid })
    const axis = document.createElement('div')
    axis.setPointerCapture = vi.fn()
    axis.hasPointerCapture = () => true
    axis.releasePointerCapture = vi.fn()
    const event = {
      button: 0,
      pointerId: 1,
      clientX: 50,
      clientY: 1200,
      currentTarget: axis,
    }
    act(() => result.current.onPointerDown(event as never))
    act(() => result.current.onPointerUp(event as never))
    expect(onFilterChange).toHaveBeenCalledWith({
      days: ['THURSDAY'],
      start: '',
      end: '',
    })
  })
})
