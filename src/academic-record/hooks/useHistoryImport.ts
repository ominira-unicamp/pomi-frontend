import { usePrivateIdentity } from '@pomi/data-client/react'
import { invalidateStudentAttempts } from '@pomi/data-client/private'
import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type {
  StudentHistoryImport,
  StudentHistoryImportSummary,
} from '@/academic-record/data/studentApi'
import type { StudentHistoryParseResult } from '@/academic-record/historyImport/studentHistoryParser'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { importStudentHistory } from '@/academic-record/data/studentApi'
import { parseStudentHistoryPdf } from '@/academic-record/historyImport/studentHistoryParser'

async function importWithClassFallback(
  userId: number,
  value: StudentHistoryImport,
  getAccessToken: () => Promise<string>,
): Promise<StudentHistoryImportSummary> {
  const initial = await importStudentHistory(userId, value, getAccessToken)
  const key = (
    year: number | null,
    period: string | null,
    code: string | null,
  ) => JSON.stringify([year, period, code])
  const missingClass = initial.warnings.filter(
    (warning) => warning.message === 'Turma não encontrada.',
  )
  if (missingClass.length === 0) return initial

  const missingKeys = new Set(
    missingClass.map(({ year, yearPeriod, code }) =>
      key(year, yearPeriod, code),
    ),
  )
  const retriedKeys = new Set<string>()
  const semesters = value.semesters
    .map((semester) => ({
      ...semester,
      courses: semester.courses.flatMap(({ classCode, ...course }) => {
        const courseKey = key(semester.year, semester.yearPeriod, course.code)
        if (
          classCode == null ||
          !missingKeys.has(courseKey) ||
          retriedKeys.has(courseKey)
        )
          return []
        retriedKeys.add(courseKey)
        return [course]
      }),
    }))
    .filter((semester) => semester.courses.length > 0)
  if (semesters.length === 0) return initial

  const retriedWarnings = new Set(
    missingClass.filter(({ year, yearPeriod, code }) =>
      retriedKeys.has(key(year, yearPeriod, code)),
    ),
  )
  try {
    const retry = await importStudentHistory(
      userId,
      { ...value, semesters },
      getAccessToken,
    )
    return {
      created: initial.created + retry.created,
      updated: initial.updated + retry.updated,
      skipped: initial.skipped - retriedWarnings.size + retry.skipped,
      warnings: [
        ...initial.warnings.map((warning) =>
          retriedWarnings.has(warning)
            ? {
                ...warning,
                message: 'Turma não encontrada. Nova tentativa sem turma.',
              }
            : warning,
        ),
        ...retry.warnings,
      ],
    }
  } catch {
    return {
      ...initial,
      warnings: initial.warnings.map((warning) =>
        retriedWarnings.has(warning)
          ? {
              ...warning,
              message:
                'Turma não encontrada. Não foi possível confirmar a tentativa sem turma.',
            }
          : warning,
      ),
    }
  }
}

export function useHistoryImport(
  userId: number | null | undefined,
  onSummary?: (summary: StudentHistoryImportSummary) => void,
) {
  const auth = useOptionalAuth()
  const identity = usePrivateIdentity(auth.sessionSubject)
  const client = useQueryClient()
  const lock = useRef(false)
  const [pending, setPending] = useState<StudentHistoryParseResult>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [summary, setSummary] = useState<StudentHistoryImportSummary>()
  async function parse(file: File) {
    if (!userId || lock.current) return
    lock.current = true
    setBusy(true)
    setError(undefined)
    try {
      setPending(await parseStudentHistoryPdf(file))
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível ler o histórico escolar.',
      )
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  async function confirm(value: StudentHistoryImport) {
    if (!userId || lock.current || !pending) return
    lock.current = true
    setBusy(true)
    setError(undefined)
    try {
      const result = await identity.withToken(auth.getAccessToken, (token) =>
        importWithClassFallback(userId, value, token),
      )
      setPending(undefined)
      setSummary(result)
      onSummary?.(result)
      void invalidateStudentAttempts(client, auth.sessionSubject!, userId)
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível salvar o histórico escolar.',
      )
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { pending, setPending, busy, error, summary, parse, confirm }
}
