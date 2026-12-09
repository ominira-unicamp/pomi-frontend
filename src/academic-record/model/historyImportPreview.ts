import type { StudentCourseAttempt } from '@/academic-record/data/studentApi'
import type {
  StudentHistoryImport,
  StudentHistoryImportCourse,
} from '@/academic-record/historyImport/studentHistoryParser'

export type HistoryImportChange = Readonly<{
  field: string
  current: string
  incoming: string
  effect: 'added' | 'changed' | 'removed' | 'preserved'
}>

export function historyImportPreview(
  value: StudentHistoryImport,
  attempts: ReadonlyArray<StudentCourseAttempt>,
) {
  const seen = new Set<string>()
  return value.semesters.flatMap((semester) =>
    semester.courses.map((course) => {
      const key = `${semester.year}:${semester.yearPeriod}:${course.code}`
      const repeated = seen.has(key)
      seen.add(key)
      const existing = attempts.filter(
        (attempt) =>
          attempt.course.code === course.code &&
          attempt.studyPeriod?.year === semester.year &&
          attempt.studyPeriod.yearPeriod === semester.yearPeriod,
      )
      const changes: Array<HistoryImportChange> = []
      const current = existing.length === 1 ? existing[0] : undefined
      if (current) {
        const compare = (
          field: string,
          incoming: string | number | null | undefined,
          saved: string | number | null | undefined,
          preservesMissing = false,
        ) => {
          const next = incoming === '' ? null : incoming
          const previous = saved === '' ? null : saved
          if ((next == null && previous == null) || next === previous) return
          changes.push({
            field,
            current: previous == null ? 'Não informado' : String(previous),
            incoming: next == null ? 'Não informado' : String(next),
            effect:
              next == null
                ? preservesMissing
                  ? 'preserved'
                  : 'removed'
                : previous == null
                  ? 'added'
                  : 'changed',
          })
        }
        compare('Situação', course.status, current.status)
        compare('Nota', course.grade, current.grade)
        compare(
          'Origem',
          course.origin === 'UNKNOWN' ? null : course.origin,
          current.origin === 'UNKNOWN' ? null : current.origin,
          course.origin === undefined,
        )
        compare(
          'Turma',
          course.classCode,
          current.class?.code,
          course.classCode === undefined,
        )
      }
      const conflict = changes.some((change) => change.effect !== 'added')
      const kind = repeated
        ? ('duplicate' as const)
        : existing.length > 1
          ? ('ambiguous' as const)
          : !current
            ? ('new' as const)
            : conflict
              ? ('conflict' as const)
              : changes.length
                ? ('complement' as const)
                : ('unchanged' as const)
      return { key, semester, course, existing, changes, kind }
    }),
  )
}

export function selectedHistoryImport(
  value: StudentHistoryImport,
  selected: ReadonlySet<string>,
): StudentHistoryImport {
  const sent = new Set<string>()
  return {
    ...value,
    semesters: value.semesters
      .map((semester) => ({
        ...semester,
        courses: semester.courses.filter(
          (course: StudentHistoryImportCourse) => {
            const key = `${semester.year}:${semester.yearPeriod}:${course.code}`
            if (!selected.has(key) || sent.has(key)) return false
            sent.add(key)
            return true
          },
        ),
      }))
      .filter((semester) => semester.courses.length),
  }
}
