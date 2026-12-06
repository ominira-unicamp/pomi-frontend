import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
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
it('recomputes after a history mutation and does not expose confirmation during refresh', async () => {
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
  await waitFor(() => expect(result.current.data).toBeUndefined())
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
it('does not retain results after a history refresh failure', async () => {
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
  await waitFor(() => expect(result.current.error).toBeTruthy())
  expect(result.current.data).toBeUndefined()
  expect(result.current.ready).toBe(false)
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
