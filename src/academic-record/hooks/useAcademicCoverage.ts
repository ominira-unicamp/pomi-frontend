import { usePrivateIdentity } from '@pomi/data-client/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  calculateAcademicCoverage,
  createCoverageIndex,
} from '@pomi/academic-domain/coverage'
import {
  isApprovedStudentCourseAttempt,
  listStudentCourseAttempts,
} from '../data/studentApi'
import type {
  CoverageCourse,
  CoveragePeriod,
} from '@pomi/academic-domain/coverage'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { loadPublicCourses } from '@/catalog/data/publicCatalogResources'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'

export function useAcademicCoverage({
  userId,
  before,
  enabled = true,
}: {
  userId?: number | null
  before?: CoveragePeriod
  enabled?: boolean
}) {
  const auth = useOptionalAuth()
  const context = JSON.stringify([
    auth.sessionSubject,
    userId,
    before?.year,
    before?.yearPeriod,
  ])
  const [confirmed, setConfirmed] = useState<{
    context: string
    data: ReturnType<typeof calculateAcademicCoverage>
    labels: ReadonlyMap<number, string>
  }>()
  const identity = usePrivateIdentity(auth.sessionSubject)
  const active = enabled && Boolean(userId && auth.sessionSubject)
  const history = useQuery({
    queryKey: privateQueryKeys.courseAttempts(
      auth.sessionSubject ?? 'unknown-session',
      userId,
    ),
    queryFn: () =>
      identity.withToken(auth.getAccessToken, (token) =>
        listStudentCourseAttempts(userId!, token),
      ),
    enabled: active,
    refetchOnWindowFocus: true,
    retry: false,
  })
  const courses = useQuery({
    queryKey: ['public', 'academic-coverage', 'courses'],
    queryFn: async () =>
      (await loadPublicCourses())
        .map(
          (course): CoverageCourse => ({
            id: course.id,
            code: course.code,
            containedIn: course.containedIn
              .map((group) => ({
                all: group.all
                  .map((member) => ({
                    courseId: member.courseId,
                    prerequisiteOnly: member.prerequisiteOnly,
                  }))
                  .sort(
                    (a, b) =>
                      a.courseId - b.courseId ||
                      Number(a.prerequisiteOnly) - Number(b.prerequisiteOnly),
                  ),
              }))
              .sort((a, b) =>
                JSON.stringify(a).localeCompare(JSON.stringify(b)),
              ),
          }),
        )
        .sort((a, b) => a.id - b.id),
    meta: { publicResources: ['courses'] },
    enabled: active,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
  })
  const normalizedCourses = courses.data
  const courseSignature = useMemo(
    () => JSON.stringify(normalizedCourses),
    [normalizedCourses],
  )
  const index = useQuery({
    queryKey: ['public', 'academic-coverage', 'index', 1, courseSignature],
    queryFn: () => createCoverageIndex(normalizedCourses!),
    enabled: active && courses.isSuccess && !courses.isFetching,
    staleTime: Infinity,
    retry: false,
  })
  const attempts = useMemo(
    () =>
      history.data
        ?.map((attempt) => ({
          id: attempt.id,
          courseId: attempt.courseId,
          approved: isApprovedStudentCourseAttempt(attempt),
          studyPeriod: attempt.studyPeriod,
        }))
        .sort((a, b) => a.id - b.id),
    [history.data],
  )
  const historySignature = useMemo(() => JSON.stringify(attempts), [attempts])
  const sourcesReady =
    active &&
    history.isSuccess &&
    !history.isFetching &&
    courses.isSuccess &&
    !courses.isFetching &&
    index.isSuccess
  const result = useQuery({
    queryKey: [
      'private',
      auth.sessionSubject ?? 'unknown-session',
      'user',
      userId ?? 'none',
      'academic-coverage',
      1,
      courseSignature,
      historySignature,
      before?.year ?? null,
      before?.yearPeriod ?? null,
    ],
    queryFn: () => calculateAcademicCoverage(index.data!, attempts!, before),
    enabled: sourcesReady,
    staleTime: Infinity,
    retry: false,
  })
  const error = history.error ?? courses.error ?? index.error ?? result.error
  useEffect(() => {
    if (sourcesReady && !error && result.data)
      setConfirmed({ context, data: result.data, labels: index.data.courses })
  }, [context, sourcesReady, error, result.data, index.data])
  const previous =
    active && confirmed?.context === context ? confirmed : undefined
  const available = sourcesReady && !error ? result.data : undefined

  const retry = useCallback(async () => {
    await Promise.all([history.refetch(), courses.refetch()])
    if (index.isError) await index.refetch()
    if (result.isError) await result.refetch()
  }, [
    history.refetch,
    courses.refetch,
    index.isError,
    index.refetch,
    result.isError,
    result.refetch,
  ])
  return {
    data: available ?? previous?.data,
    ready: Boolean(available ?? previous?.data),
    error: previous && !available ? null : error,
    courseLabels: available
      ? index.data?.courses
      : (previous?.labels ?? index.data?.courses),
    retry,
  }
}
