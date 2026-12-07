import { useQueries, useQuery } from '@tanstack/react-query'
import { periodTitle } from '@pomi/planner-domain/curriculum'
import { getCurriculum } from '../data/curriculumPersistenceApi'
import { CompactVisual } from './CourseCard'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'
import { pomiSdk } from '@/api/client'

export function CurriculumPlanningPreview({
  userId,
  curriculumId,
  currentSemester,
  completedCourseIds = [],
}: {
  userId: number
  curriculumId: number
  currentSemester?: { year: number; semester: 1 | 2 }
  completedCourseIds?: ReadonlyArray<number>
}) {
  const auth = useOptionalAuth()
  const document = useQuery({
    queryKey: privateQueryKeys.curriculum(
      auth.sessionSubject ?? 'unknown-session',
      userId,
      curriculumId,
    ),
    queryFn: () => getCurriculum(userId, curriculumId, auth.getAccessToken),
    retry: false,
  })
  const periods = [...(document.data?.periods ?? [])].sort(
    (left, right) => left.position - right.position,
  )
  const markedIndex = periods.findIndex(
    (period) => period.id === document.data?.currentPeriodId,
  )
  const start = document.data?.planningStart
  const calendarIndex =
    start && currentSemester
      ? (currentSemester.year - start.year) * 2 +
        currentSemester.semester -
        start.semester
      : -1
  const hasCalendar = Boolean(start && currentSemester)
  const calendarCovered =
    hasCalendar && calendarIndex >= 0 && calendarIndex < periods.length
  const currentIndex = hasCalendar
    ? calendarCovered
      ? calendarIndex
      : -1
    : markedIndex
  const anchorIndex =
    hasCalendar && !calendarCovered
      ? Math.max(0, Math.min(calendarIndex, periods.length - 1))
      : currentIndex
  const firstVisibleIndex = Math.max(
    0,
    Math.min(anchorIndex, periods.length - 3),
  )
  const omittedPeriods = Math.max(0, periods.length - 3)
  const visible = periods
    .slice(firstVisibleIndex, firstVisibleIndex + 3)
    .map((period) => ({
      ...period,
      courses: document.data!.courses.filter(
        (course) => course.periodId === period.id,
      ),
    }))
  const ids = [
    ...new Set(
      visible.flatMap((period) =>
        period.courses.slice(0, 4).map((course) => Number(course.courseId)),
      ),
    ),
  ]
    .filter((id) => Number.isSafeInteger(id) && id > 0)
    .sort((left, right) => left - right)
  const courses = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['public', 'course', id],
      queryFn: () => pomiSdk.data.courses.get(id),
      staleTime: 15 * 60_000,
      retry: false,
    })),
  })
  const byId = new Map(
    courses.flatMap((query) =>
      query.data ? [[String(query.data.id), query.data] as const] : [],
    ),
  )

  return (
    <div
      className="flex h-80 w-full min-w-0 flex-col"
      role="group"
      aria-label="Prévia da distribuição das disciplinas pelos períodos"
    >
      {document.isPending ? (
        <p className="grid h-full place-items-center text-sm text-muted-foreground">
          Carregando prévia…
        </p>
      ) : document.isError && !document.data ? (
        <p className="grid h-full place-items-center p-3 text-center text-sm text-muted-foreground">
          Prévia indisponível. O planejamento continua acessível.
        </p>
      ) : periods.length === 0 ? (
        <p className="grid h-full place-items-center text-sm text-muted-foreground">
          Nenhum período planejado.
        </p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 p-1">
          <div className="grid min-h-0 flex-1 grid-cols-3 gap-2">
            {visible.map((period, index) => (
              <div key={period.id} className="min-w-0 space-y-2">
                <div className="min-h-10 border-b border-border/35 pb-2 text-center">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {periodTitle(firstVisibleIndex + index, start ?? undefined)
                      .split(' - ')
                      .map((label) => (
                        <span key={label} className="block">
                          {label}
                        </span>
                      ))}
                  </p>
                </div>
                {period.courses.slice(0, 4).map((item) => {
                  const course = byId.get(item.courseId)
                  return course ? (
                    <CompactVisual
                      key={item.courseId}
                      code={course.code}
                      planned={
                        !completedCourseIds.includes(Number(item.courseId))
                      }
                      className="h-7 w-full max-w-full px-1 text-[11px]"
                    />
                  ) : (
                    <span
                      key={item.courseId}
                      className="block text-xs text-muted-foreground"
                    >
                      {courses.some((query) => query.isError)
                        ? 'Disciplina não identificada'
                        : 'Carregando disciplina…'}
                    </span>
                  )
                })}
                {period.courses.length > 4 && (
                  <p className="text-xs text-muted-foreground">
                    +{period.courses.length - 4} disciplinas
                  </p>
                )}
                {period.courses.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Sem disciplinas planejadas
                  </p>
                )}
              </div>
            ))}
          </div>
          {(omittedPeriods > 0 || (hasCalendar && !calendarCovered)) && (
            <div className="space-y-1 border-t border-border/35 pt-2 text-xs text-muted-foreground">
              {hasCalendar && !calendarCovered && (
                <p>O planejamento não abrange o semestre atual.</p>
              )}
              {omittedPeriods > 0 && (
                <p>
                  +{omittedPeriods}{' '}
                  {omittedPeriods === 1 ? 'outro período' : 'outros períodos'}{' '}
                  no planejamento
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
