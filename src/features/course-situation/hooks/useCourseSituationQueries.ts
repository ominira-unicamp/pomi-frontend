import { usePrivateIdentity } from '@pomi/data-client/react'
import { useQuery } from '@tanstack/react-query'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { createCurriculumCatalogDataSource } from '@/catalog/data/curriculumCatalogApi'
import {
  privateQueryKeys,
  publicQueryKeys,
} from '@/integrations/tanstack-query/queryKeys'
import {
  getCourseEvaluationForStudyPeriod,
  listClassesForStudentCourseAttempt,
  listStudentCourseAttempts,
  listStudyPeriods,
} from '@/academic-record/data/studentApi'
import { useStudentAcademicProfile } from '@/features/student/hooks/useStudentAcademicProfile'

const staticSource = createCurriculumCatalogDataSource()

export function useCourseSituationQueries({
  attemptDialogOpen,
  courseId,
  studyPeriodId,
}: {
  attemptDialogOpen: boolean
  courseId: string
  studyPeriodId: string
}) {
  const auth = useOptionalAuth()
  const identity = usePrivateIdentity(auth.sessionSubject)
  const sessionSubject = auth.sessionSubject ?? 'unknown-session'
  const { userId, studentId, userQuery, profileQuery } =
    useStudentAcademicProfile()
  const attemptsQuery = useQuery({
    queryKey: privateQueryKeys.courseAttempts(sessionSubject, userId),
    queryFn: () =>
      identity.withToken(auth.getAccessToken, (token) =>
        listStudentCourseAttempts(userId!, token),
      ),
    enabled: Boolean(userId && auth.sessionSubject),
  })
  const periodsQuery = useQuery({
    queryKey: publicQueryKeys.studyPeriods(),
    queryFn: listStudyPeriods,
    staleTime: 0,
    enabled: auth.isAuthenticated,
  })
  const staticQuery = useQuery({
    queryKey: publicQueryKeys.courseSituationStaticData(),
    meta: {
      publicResources: ['courses', 'catalog-programs', 'catalog-program'],
    },
    queryFn: async () => {
      const result = await staticSource.load()
      if (!result.ok) throw new Error(result.error.code)
      return result.value
    },
    staleTime: 0,
    enabled: auth.isAuthenticated,
  })
  const classesQuery = useQuery({
    meta: { publicResources: ['classes'] },
    queryKey: privateQueryKeys.courseSituationClasses(
      sessionSubject,
      userId,
      courseId,
      studyPeriodId,
    ),
    queryFn: () =>
      listClassesForStudentCourseAttempt(
        Number(courseId),
        Number(studyPeriodId),
      ),
    enabled: attemptDialogOpen && Boolean(courseId && studyPeriodId),
    staleTime: 0,
  })
  const selectedAttemptPeriod = periodsQuery.data?.find(
    (period) => String(period.id) === studyPeriodId,
  )
  const evaluationModeQuery = useQuery({
    meta: { publicResources: ['catalog-courses', 'catalog-course-evaluation'] },
    queryKey: privateQueryKeys.courseSituationEvaluation(
      sessionSubject,
      userId,
      courseId,
      selectedAttemptPeriod?.year,
    ),
    queryFn: () =>
      getCourseEvaluationForStudyPeriod(
        Number(courseId),
        selectedAttemptPeriod!.year,
      ),
    enabled: attemptDialogOpen && Boolean(courseId && selectedAttemptPeriod),
    staleTime: 0,
  })

  return {
    auth,
    identity,
    sessionSubject,
    userId,
    studentId,
    userQuery,
    profileQuery,
    attemptsQuery,
    periodsQuery,
    staticQuery,
    classesQuery,
    evaluationModeQuery,
  }
}
