import { useQuery } from '@tanstack/react-query'
import { dataRevisionsEnabled } from '@/lib/publicDataRevisions'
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
  const sessionSubject = auth.sessionSubject ?? 'unknown-session'
  const { userId, studentId, userQuery, profileQuery } =
    useStudentAcademicProfile()
  const attemptsQuery = useQuery({
    queryKey: privateQueryKeys.courseAttempts(sessionSubject, userId),
    queryFn: () => listStudentCourseAttempts(userId!, auth.getAccessToken),
    enabled: Boolean(userId),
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
    staleTime: dataRevisionsEnabled ? 0 : 5 * 60_000,
  })
  const selectedAttemptPeriod = periodsQuery.data?.find(
    (period) => String(period.id) === studyPeriodId,
  )
  const evaluationModeQuery = useQuery({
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
