import { act, renderHook, waitFor } from '@testing-library/react'
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
} from '@tanstack/react-query'
import { beforeEach, expect, it, vi } from 'vitest'
import * as domain from '@pomi/planner-domain/academic-coverage'
import { useAcademicCoverage } from './useAcademicCoverage'
import type { ReactNode } from 'react'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'

const mocks = vi.hoisted(() => ({
  history: vi.fn(),
  courses: vi.fn(),
  subject: 'student-a',
}))
vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({
    sessionSubject: mocks.subject,
    getAccessToken: () => Promise.resolve('token'),
  }),
}))
vi.mock('@/catalog/data/publicCatalogResources', () => ({
  loadPublicCourses: mocks.courses,
}))
vi.mock('../data/studentApi', () => ({
  listStudentCourseAttempts: mocks.history,
  isApprovedStudentCourseAttempt: (attempt: { status: string }) =>
    [
      'APPROVED',
      'APPROVED_BY_ATTENDANCE',
      'APPROVED_BY_PROFICIENCY',
      'SUFFICIENT',
    ].includes(attempt.status),
}))
const before = { year: 2027, yearPeriod: 'FIRST_SEMESTER' as const }
const original = [
  {
    id: 1,
    code: 'C1',
    containedIn: [{ all: [{ courseId: 2, prerequisiteOnly: false }] }],
  },
  { id: 2, code: 'C2', containedIn: [] },
]
const history = [
  {
    id: 7,
    courseId: 2,
    status: 'APPROVED',
    studyPeriod: { year: 2026, yearPeriod: 'SECOND_SEMESTER' },
  },
]
function setup() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: 0 },
    },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return { client, wrapper }
}
beforeEach(() => {
  vi.restoreAllMocks()
  mocks.subject = 'student-a'
  mocks.history.mockReset().mockResolvedValue(history)
  mocks.courses.mockReset().mockResolvedValue(original)
})
it('shares source requests and one calculation across simultaneous consumers', async () => {
  const spy = vi.spyOn(domain, 'calculateAcademicCoverage')
  const { wrapper } = setup()
  const { result } = renderHook(
    () => [
      useAcademicCoverage({ userId: 1, before }),
      useAcademicCoverage({ userId: 1, before }),
    ],
    { wrapper },
  )
  await waitFor(() =>
    expect(result.current.every((value) => value.ready)).toBe(true),
  )
  expect(result.current[0].data).toBe(result.current[1].data)
  expect(mocks.history).toHaveBeenCalledTimes(1)
  expect(mocks.courses).toHaveBeenCalledTimes(1)
  expect(spy).toHaveBeenCalledTimes(1)
})
it('preserves confirmation during invalidation and replaces it after recalculation', async () => {
  const { client, wrapper } = setup()
  const { result } = renderHook(
    () => useAcademicCoverage({ userId: 1, before }),
    { wrapper },
  )
  await waitFor(() => expect(result.current.ready).toBe(true))
  expect(result.current.data?.general.has(1)).toBe(true)
  let resolve!: (value: Array<unknown>) => void
  mocks.history.mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done
      }),
  )
  act(() => {
    void client.invalidateQueries({
      queryKey: privateQueryKeys.courseAttempts('student-a', 1),
    })
  })
  await waitFor(() => expect(mocks.history).toHaveBeenCalledTimes(2))
  expect(result.current.ready).toBe(true)
  expect(result.current.data?.general.has(1)).toBe(true)
  await act(() => Promise.resolve(resolve([])))
  await waitFor(() => expect(result.current.ready).toBe(true))
  await waitFor(() => expect(result.current.data?.general.has(1)).toBe(false))
})
it('recomputes when public course relations change', async () => {
  const { client, wrapper } = setup()
  const { result } = renderHook(
    () => useAcademicCoverage({ userId: 1, before }),
    { wrapper },
  )
  await waitFor(() => expect(result.current.ready).toBe(true))
  mocks.courses.mockResolvedValue(
    original.map((course) => ({ ...course, containedIn: [] })),
  )
  await act(async () => {
    await client.invalidateQueries({
      predicate: (query) =>
        Array.isArray(query.meta?.publicResources) &&
        query.meta.publicResources.includes('courses'),
    })
  })
  await waitFor(() => expect(result.current.ready).toBe(true))
  await waitFor(() => expect(result.current.data?.general.has(1)).toBe(false))
})
it('separates users and temporal contexts', async () => {
  const { wrapper } = setup()
  const { result, rerender } = renderHook(
    ({ userId, year }) =>
      useAcademicCoverage({ userId, before: { ...before, year } }),
    { wrapper, initialProps: { userId: 1, year: 2027 } },
  )
  await waitFor(() => expect(result.current.ready).toBe(true))
  rerender({ userId: 1, year: 2026 })
  await waitFor(() => expect(result.current.ready).toBe(true))
  await waitFor(() => expect(result.current.data?.general.has(1)).toBe(false))
  mocks.subject = 'student-b'
  mocks.history.mockResolvedValue([])
  rerender({ userId: 2, year: 2027 })
  expect(result.current.data).toBeUndefined()
  await waitFor(() => expect(result.current.ready).toBe(true))
  await waitFor(() => expect(result.current.data?.general.has(1)).toBe(false))
})
it('treats relation errors as unavailable and supports retry', async () => {
  mocks.courses.mockRejectedValueOnce(new Error('offline'))
  const { wrapper } = setup()
  const { result } = renderHook(
    () => useAcademicCoverage({ userId: 1, before }),
    { wrapper },
  )
  await waitFor(() => expect(result.current.error).toBeTruthy())
  expect(result.current.data).toBeUndefined()
  await act(() => result.current.retry())
  await waitFor(() => expect(result.current.ready).toBe(true))
})
it('retains confirmed results after an invalidated history refresh fails', async () => {
  const { wrapper, client } = setup()
  const { result } = renderHook(
    () => useAcademicCoverage({ userId: 1, before }),
    { wrapper },
  )
  await waitFor(() => expect(result.current.ready).toBe(true))
  mocks.history.mockRejectedValueOnce(new Error('history unavailable'))
  await act(async () => {
    await client.invalidateQueries({
      queryKey: privateQueryKeys.courseAttempts('student-a', 1),
    })
  })
  expect(result.current.error).toBeNull()
  expect(result.current.data?.general.has(1)).toBe(true)
  expect(result.current.ready).toBe(true)
})
it('treats malformed relations as an error rather than an empty coverage', async () => {
  mocks.courses.mockResolvedValueOnce([
    { id: 1, code: 'C1', containedIn: [{ all: [] }] },
  ])
  const { wrapper } = setup()
  const { result } = renderHook(
    () => useAcademicCoverage({ userId: 1, before }),
    { wrapper },
  )
  await waitFor(() => expect(result.current.error).toBeTruthy())
  expect(result.current.ready).toBe(false)
})

it('keeps coverage stable when the browser tab regains focus', async () => {
  const { wrapper } = setup()
  const { result } = renderHook(
    () => useAcademicCoverage({ userId: 1, before }),
    { wrapper },
  )
  await waitFor(() => expect(result.current.ready).toBe(true))
  const confirmed = result.current.data
  await act(async () => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  expect(result.current.data).toBe(confirmed)
  expect(result.current.ready).toBe(true)
  expect(mocks.courses).toHaveBeenCalledTimes(2)
  focusManager.setFocused(undefined)
})

it('retains confirmation throughout background refresh and replaces it with the new calculation', async () => {
  const { client, wrapper } = setup()
  const { result } = renderHook(
    () => useAcademicCoverage({ userId: 1, before }),
    { wrapper },
  )
  await waitFor(() => expect(result.current.ready).toBe(true))
  const confirmed = result.current.data
  let finish!: (value: Array<unknown>) => void
  mocks.history.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  act(() => {
    void client.refetchQueries({
      queryKey: privateQueryKeys.courseAttempts('student-a', 1),
    })
  })
  await waitFor(() => expect(mocks.history).toHaveBeenCalledTimes(2))
  expect(result.current.ready).toBe(true)
  expect(result.current.data).toBe(confirmed)
  await act(() => Promise.resolve(finish([])))
  await waitFor(() => expect(result.current.data?.general.has(1)).toBe(false))
  expect(result.current.ready).toBe(true)
})

it('keeps the confirmed result after a background refresh fails', async () => {
  const { client, wrapper } = setup()
  const { result } = renderHook(
    () => useAcademicCoverage({ userId: 1, before }),
    { wrapper },
  )
  await waitFor(() => expect(result.current.ready).toBe(true))
  const confirmed = result.current.data
  mocks.history.mockRejectedValueOnce(new Error('offline'))
  await act(async () => {
    await client.refetchQueries({
      queryKey: privateQueryKeys.courseAttempts('student-a', 1),
    })
  })
  expect(result.current.ready).toBe(true)
  expect(result.current.data).toBe(confirmed)
  expect(result.current.error).toBeNull()
})

it('keeps coverage available while public resource invalidation refreshes relations', async () => {
  const { client, wrapper } = setup()
  const { result } = renderHook(
    () => useAcademicCoverage({ userId: 1, before }),
    { wrapper },
  )
  await waitFor(() => expect(result.current.ready).toBe(true))
  const confirmed = result.current.data
  let finish!: (value: typeof original) => void
  mocks.courses.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  act(() => {
    void client.invalidateQueries({
      predicate: (query) =>
        Array.isArray(query.meta?.publicResources) &&
        query.meta.publicResources.includes('courses'),
    })
  })
  await waitFor(() => expect(mocks.courses).toHaveBeenCalledTimes(2))
  expect(result.current.data).toBe(confirmed)
  expect(result.current.ready).toBe(true)
  await act(() =>
    Promise.resolve(
      finish(original.map((course) => ({ ...course, containedIn: [] }))),
    ),
  )
  await waitFor(() => expect(result.current.data?.general.has(1)).toBe(false))
  expect(result.current.ready).toBe(true)
})
