import { useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { CatalogProgramId } from '@pomi/planner-domain/curriculum'
import { loadPublicCatalogs } from '@/catalog/data/publicCatalogResources'
import { loadProgramOptions } from '@/catalog/data/curriculumCatalogApi'
import {
  getCurriculum,
  listCurricula,
} from '@/features/curriculum-planner/data/curriculumPersistenceApi'
import { loadCurriculumSuggestions } from '@/catalog/data/curriculumSuggestionApi'
import { useStudentAcademicProfile } from '@/features/student/hooks/useStudentAcademicProfile'
import { listStudentCourseAttempts } from '@/academic-record/data/studentApi'
import {
  getSemesterPlanning,
  listSemesterPlannings,
  loadProfessorEvaluationSummaries,
  loadSemesterPlannerStaticData,
  readCachedSemesterPlannerData,
} from '@/features/semester-planner/data/semesterPlanningApi'
import { isPublicOffersSessionValidated } from '@/lib/publicDataRevisions'
import { useOptionalAuth } from '@/auth/AuthProvider'
import {
  privateQueryKeys,
  publicQueryKeys,
} from '@/integrations/tanstack-query/queryKeys'

export function useSemesterPlannerQueries({
  getAccessToken,
  authInitialized,
  studyPeriodId,
  guideCurriculumId,
  anonymousCatalogProgramId,
  planningId,
  needsPrograms = false,
  needsCurricula = false,
  needsSavedCurriculum = false,
  programsCatalogId,
  savedProgramId,
  beforeRefresh,
}: {
  getAccessToken: () => Promise<string>
  authInitialized: boolean
  studyPeriodId?: number
  guideCurriculumId?: number | null
  anonymousCatalogProgramId: string
  planningId?: string
  needsCurricula?: boolean
  needsSavedCurriculum?: boolean
  needsPrograms?: boolean
  programsCatalogId?: number
  savedProgramId?: number
  beforeRefresh?: () => Promise<void>
}) {
  const auth = useOptionalAuth()
  const sessionSubject = auth.sessionSubject ?? 'unknown-session'
  const { userId, profileQuery: studentProfileQuery } =
    useStudentAcademicProfile()
  const queryClient = useQueryClient()
  const forceRefresh = useRef(false)
  const plansQuery = useQuery({
    queryKey: privateQueryKeys.semesterPlannings(sessionSubject, userId),
    queryFn: () => listSemesterPlannings(userId!, getAccessToken),
    enabled: Boolean(userId) && planningId !== 'rascunho',
    retry: false,
  })
  const courseAttemptsQuery = useQuery({
    queryKey: privateQueryKeys.courseAttempts(sessionSubject, userId),
    queryFn: () => listStudentCourseAttempts(userId!, getAccessToken),
    enabled: Boolean(userId),
    refetchOnWindowFocus: true,
    retry: false,
  })
  const numericPlanningId = planningId ? Number(planningId) : undefined
  const planQuery = useQuery({
    queryKey: privateQueryKeys.semesterPlanning(
      sessionSubject,
      userId,
      planningId ?? 'none',
    ),
    queryFn: () =>
      getSemesterPlanning(userId!, numericPlanningId!, getAccessToken),
    enabled:
      Boolean(userId) &&
      planningId !== undefined &&
      planningId !== 'rascunho' &&
      Number.isInteger(numericPlanningId),
    retry: false,
    staleTime: 30_000,
    initialData: () =>
      plansQuery.data?.find((plan) => plan.id === numericPlanningId),
    initialDataUpdatedAt: () => plansQuery.dataUpdatedAt,
  })
  const effectiveStudyPeriodId = studyPeriodId ?? planQuery.data?.studyPeriodId
  const query = useQuery({
    queryKey: publicQueryKeys.semesterPlannerStaticData(effectiveStudyPeriodId),
    meta: {
      publicResources: [
        'courses',
        'study-periods',
        'classes',
        'class-schedules',
      ],
    },
    queryFn: async ({ signal, queryKey }) => {
      await beforeRefresh?.()
      const cached = await readCachedSemesterPlannerData(effectiveStudyPeriodId)
      if (cached && !queryClient.getQueryData(queryKey))
        queryClient.setQueryData(queryKey, cached.data, {
          updatedAt: cached.updatedAt,
        })
      const force = forceRefresh.current
      forceRefresh.current = false
      return loadSemesterPlannerStaticData(effectiveStudyPeriodId, {
        signal,
        force,
      })
    },
    enabled:
      !planningId ||
      planningId === 'rascunho' ||
      effectiveStudyPeriodId != null,
    staleTime: 0,
    refetchOnMount: (cached) =>
      cached.state.isInvalidated ||
      !cached.state.data ||
      !effectiveStudyPeriodId ||
      !isPublicOffersSessionValidated(effectiveStudyPeriodId),
    refetchInterval: false,
  })
  async function refreshOffers() {
    forceRefresh.current = true
    return query.refetch()
  }
  const professorEvaluationSummariesQuery = useQuery({
    queryKey: publicQueryKeys.semesterPlannerProfessorEvaluationSummaries(),
    queryFn: () => loadProfessorEvaluationSummaries(),
    staleTime: 5 * 60_000,
    retry: false,
  })
  const curriculaQuery = useQuery({
    queryKey: privateQueryKeys.curricula(sessionSubject, userId),
    queryFn: () => listCurricula(userId!, getAccessToken),
    enabled: Boolean(userId) && needsCurricula,
    retry: false,
  })
  const curriculumQuery = useQuery({
    queryKey: privateQueryKeys.curriculum(
      sessionSubject,
      userId,
      guideCurriculumId ?? undefined,
    ),
    queryFn: () => getCurriculum(userId!, guideCurriculumId!, getAccessToken),
    enabled: Boolean(userId && guideCurriculumId) && needsSavedCurriculum,
    retry: false,
  })
  const catalogListQuery = useQuery({
    queryKey: ['public', 'catalogs'],
    queryFn: () => loadPublicCatalogs(),
    enabled: authInitialized && needsPrograms,
    staleTime: 0,
    meta: { publicResources: ['catalogs'] },
  })
  const anonymousCurriculumDataQuery = useQuery({
    queryKey: [
      'public',
      'program-options',
      programsCatalogId ?? 'all',
      savedProgramId ?? 'none',
    ],
    meta: { publicResources: ['catalog-programs', 'catalog-program'] },
    queryFn: async () => {
      const result = await loadProgramOptions(
        programsCatalogId ? { catalogId: programsCatalogId } : undefined,
        undefined,
        programsCatalogId ? undefined : savedProgramId,
      )
      if (!result.ok) throw new Error(result.error.code)
      return result.value
    },
    enabled:
      authInitialized &&
      needsPrograms &&
      Boolean(programsCatalogId || savedProgramId),
    staleTime: 0,
  })
  const anonymousSuggestionsQuery = useQuery({
    queryKey: publicQueryKeys.semesterPlannerAnonymousSuggestions(
      anonymousCatalogProgramId,
    ),
    queryFn: () =>
      loadCurriculumSuggestions(anonymousCatalogProgramId as CatalogProgramId),
    enabled: Boolean(anonymousCatalogProgramId),
    retry: false,
  })

  return {
    userId,
    studentProfileQuery,
    query,
    catalogListQuery,
    refreshOffers,
    plansQuery,
    courseAttemptsQuery,
    planQuery,
    professorEvaluationSummariesQuery,
    curriculaQuery,
    curriculumQuery,
    anonymousCurriculumDataQuery,
    anonymousSuggestionsQuery,
  }
}
