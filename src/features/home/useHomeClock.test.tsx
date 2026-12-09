import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useHomeClock } from './useHomeClock'
import { academicDateKey } from '@/academic-record/absences/studentAbsences'

afterEach(() => vi.useRealTimers())
it('crosses midnight in the academic timezone and refreshes on return to the tab', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-08T02:59:45Z'))
  const { result, unmount } = renderHook(useHomeClock)
  expect(academicDateKey(result.current)).toBe('2026-12-07')
  act(() => vi.advanceTimersByTime(30_000))
  expect(academicDateKey(result.current)).toBe('2026-12-08')
  vi.setSystemTime(new Date('2026-12-08T14:00:00Z'))
  act(() => window.dispatchEvent(new Event('focus')))
  expect(result.current.toISOString()).toBe('2026-12-08T14:00:00.000Z')
  unmount()
  expect(vi.getTimerCount()).toBe(0)
})
