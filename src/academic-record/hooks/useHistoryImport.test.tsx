import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { useHistoryImport } from '@/academic-record/hooks/useHistoryImport'

const mocks = vi.hoisted(() => ({ parse: vi.fn(), save: vi.fn() }))
vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({
    sessionSubject: 'subject',
    getAccessToken: () => Promise.resolve('token'),
  }),
}))
vi.mock('@/academic-record/historyImport/studentHistoryParser', () => ({
  parseStudentHistoryPdf: mocks.parse,
}))
vi.mock('@/academic-record/data/studentApi', () => ({
  importStudentHistory: mocks.save,
}))
const value = {
  format: 'pomi.student-history',
  version: 1,
  student: { ra: '123456', name: 'Aluno' },
  semesters: [],
} as never
const parsed = { value, warnings: [] }
const summary = { created: 2, updated: 1, skipped: 0, warnings: [] }
function setup() {
  const client = new QueryClient()
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const hook = renderHook(() => useHistoryImport(7), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
  return { ...hook, invalidate }
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.parse.mockResolvedValue(parsed)
  mocks.save.mockResolvedValue(summary)
})
it('previews before sending and imports for the account without requiring a Student', async () => {
  const { result, invalidate } = setup()
  await act(() => result.current.parse(new File(['pdf'], 'history.pdf')))
  expect(result.current.pending).toEqual(parsed)
  expect(mocks.save).not.toHaveBeenCalled()
  await act(() => result.current.confirm(value))
  expect(mocks.save).toHaveBeenCalledWith(7, value, expect.any(Function))
  expect(result.current.pending).toBeUndefined()
  expect(result.current.summary).toEqual(summary)
  expect(invalidate).toHaveBeenCalled()
})
it('retains the preview after failure and allows retry', async () => {
  mocks.save.mockRejectedValueOnce(new Error('offline'))
  const { result } = setup()
  await act(() => result.current.parse(new File([], 'history.pdf')))
  await act(() => result.current.confirm(value))
  expect(result.current.pending).toEqual(parsed)
  expect(result.current.error).toBe('offline')
  await act(() => result.current.confirm(value))
  expect(result.current.summary).toEqual(summary)
})
it('retries only missing classes and reports the fallback without counting it as skipped', async () => {
  const course = {
    code: 'MC019',
    classCode: 'A',
    status: 'APPROVED',
    grade: null,
  }
  const semester = {
    year: 2026,
    yearPeriod: 'SUMMER',
    courses: [
      course,
      { ...course, code: 'EX074' },
      { ...course, code: 'MC001' },
    ],
  }
  const input = {
    ...parsed,
    value: {
      format: 'pomi-student-history',
      version: 1,
      student: { ra: '123456' },
      semesters: [semester],
    },
  }
  const missingClass = {
    year: 2026,
    yearPeriod: 'SUMMER',
    code: 'MC019',
    message: 'Turma não encontrada.',
  }
  const missingCourse = {
    ...missingClass,
    code: 'EX074',
    message: 'Disciplina não encontrada no catálogo local.',
  }
  mocks.save
    .mockResolvedValueOnce({
      created: 1,
      updated: 0,
      skipped: 2,
      warnings: [missingClass, missingCourse],
    })
    .mockResolvedValueOnce({ created: 1, updated: 0, skipped: 0, warnings: [] })
  const { result } = setup()
  await act(() => result.current.parse(new File([], 'history.pdf')))
  await act(() => result.current.confirm(input.value as never))
  expect(mocks.save).toHaveBeenNthCalledWith(
    1,
    7,
    input.value,
    expect.any(Function),
  )
  expect(mocks.save).toHaveBeenNthCalledWith(
    2,
    7,
    {
      ...input.value,
      semesters: [
        {
          ...semester,
          courses: [{ code: 'MC019', status: 'APPROVED', grade: null }],
        },
      ],
    },
    expect.any(Function),
  )
  expect(result.current.summary).toEqual({
    created: 2,
    updated: 0,
    skipped: 1,
    warnings: [
      {
        ...missingClass,
        message: 'Turma não encontrada. Nova tentativa sem turma.',
      },
      missingCourse,
    ],
  })
})
it('blocks concurrent submissions and does not resend after success', async () => {
  let resolve!: (value: typeof summary) => void
  mocks.save.mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done
      }),
  )
  const { result } = setup()
  await act(() => result.current.parse(new File([], 'history.pdf')))
  let saving!: Promise<void>
  act(() => {
    saving = result.current.confirm(value)
    void result.current.confirm(value)
  })
  expect(mocks.save).toHaveBeenCalledTimes(1)
  await act(async () => {
    resolve(summary)
    await saving
  })
  await act(() => result.current.confirm(value))
  expect(mocks.save).toHaveBeenCalledTimes(1)
})
it('reports unreadable files without sending records', async () => {
  mocks.parse.mockRejectedValueOnce(new Error('PDF inválido'))
  const { result } = setup()
  await act(() => result.current.parse(new File([], 'bad.pdf')))
  await waitFor(() => expect(result.current.error).toBe('PDF inválido'))
  expect(mocks.save).not.toHaveBeenCalled()
})
