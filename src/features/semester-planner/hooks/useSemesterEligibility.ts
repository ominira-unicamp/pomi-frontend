import { useMemo } from 'react'
import { preparePrerequisiteAttempts } from '@pomi/academic-domain/prerequisite/semester'
import { useQuery } from '@tanstack/react-query'
import type { PrerequisiteResult } from '../model/semesterEligibility'
import type { SemesterPlannerStaticData } from '@pomi/planner-domain/semester'
import type { StudentCourseAttempt } from '@/academic-record/data/studentApi'
import { useAcademicCoverage } from '@/academic-record'
import {
  evaluateSemesterPrerequisites,
  evaluateSemesterReservations,
  prerequisiteDependsOnPriorEnrollment,
} from '@/features/semester-planner/model/semesterEligibility'
import {
  loadPublicCatalogCourses,
  loadPublicCatalogs,
} from '@/catalog/data/publicCatalogResources'
import { ruleFromApi } from '@/catalog/data/curriculumPrerequisiteApi'

export function useSemesterEligibility({
  data,
  catalogId,
  programId,
  attempts,
  studyPeriodId,
  userId,
}: {
  userId?: number | null
  data?: SemesterPlannerStaticData
  catalogId?: number | null
  programId?: number | null
  attempts?: ReadonlyArray<StudentCourseAttempt>
  studyPeriodId?: number
}) {
  const catalogQuery = useQuery({
    queryKey: ['public', 'semester-prerequisites', catalogId ?? 'none'],
    meta: { publicResources: ['catalogs', 'catalog-courses'] },
    queryFn: async () => {
      const [catalogs, courses] = await Promise.all([
        loadPublicCatalogs(),
        loadPublicCatalogCourses(catalogId!),
      ])
      const catalog = catalogs.find((item) => item.id === catalogId)
      if (!catalog) throw new Error('Catálogo indisponível')
      const latestCatalog = [...catalogs].sort((a, b) => b.year - a.year)[0]
      return { catalog, courses, latestCatalog }
    },
    enabled: catalogId != null,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
  })
  const latestCatalog = catalogQuery.data?.latestCatalog
  const needsLatestCatalog = Boolean(
    latestCatalog &&
    latestCatalog.id !== catalogId &&
    data?.courses.some(
      (course) =>
        !catalogQuery.data?.courses.some(
          (entry) => entry.courseId === course.id,
        ),
    ),
  )
  const latestCatalogQuery = useQuery({
    queryKey: [
      'public',
      'semester-prerequisites-fallback',
      latestCatalog?.id ?? 'none',
    ],
    meta: { publicResources: ['catalogs', 'catalog-courses'] },
    queryFn: () => loadPublicCatalogCourses(latestCatalog!.id),
    enabled: needsLatestCatalog,
    staleTime: 0,
    retry: false,
  })
  const period = data?.studyPeriods.find((item) => item.id === studyPeriodId)
  const coverage = useAcademicCoverage({
    userId,
    before: period,
    enabled: Boolean(period),
  })
  const catalogData = catalogQuery.data
  const attemptIndex = useMemo(
    () => (attempts ? preparePrerequisiteAttempts(attempts) : undefined),
    [attempts],
  )
  return useMemo(() => {
    const labels = new Map([
      ...(coverage.courseLabels ?? []),
      ...(data?.courses.map((course) => [course.id, course.code] as const) ??
        []),
    ])
    const entries = new Map(
      [
        ...(needsLatestCatalog ? (latestCatalogQuery.data ?? []) : []),
        ...(catalogData?.courses ?? []),
      ].map((course) => [course.courseId, course]),
    )
    const prerequisites = new Map<number, PrerequisiteResult>(
      (data?.courses ?? []).map((course) => {
        const entry = entries.get(course.id)
        const result = evaluateSemesterPrerequisites({
          found: Boolean(entry),
          rule: entry ? ruleFromApi(entry) : undefined,
          attempts: coverage.ready ? attempts : undefined,
          attemptIndex: coverage.ready ? attemptIndex : undefined,
          period,
          courseLabels: labels,
          coverage: coverage.data,
          coverageUnavailable: !coverage.ready,
        })
        if (!catalogData)
          return [
            course.id,
            {
              ...result,
              label:
                catalogId == null
                  ? 'Defina seu catálogo no vínculo acadêmico'
                  : catalogQuery.isError
                    ? 'Pré-requisitos indisponíveis'
                    : 'Carregando pré-requisitos…',
            },
          ] as const
        if (!entry && needsLatestCatalog)
          return [
            course.id,
            {
              ...result,
              label: latestCatalogQuery.isError
                ? 'Pré-requisitos indisponíveis no catálogo mais recente'
                : latestCatalogQuery.data
                  ? 'Disciplina não encontrada no catálogo do aluno nem no mais recente'
                  : 'Consultando pré-requisitos no catálogo mais recente…',
            },
          ] as const
        return [
          course.id,
          { ...result, retry: coverage.error ? coverage.retry : undefined },
        ] as const
      }),
    )
    const conditionalPrerequisites = new Set<number>()
    if (catalogData && coverage.ready && attempts && period) {
      for (const [courseId, result] of prerequisites) {
        const entry = entries.get(courseId)
        if (
          entry &&
          prerequisiteDependsOnPriorEnrollment(
            {
              found: true,
              rule: ruleFromApi(entry),
              attempts,
              period,
              courseLabels: labels,
              coverage: coverage.data,
              coverageUnavailable: false,
            },
            result,
          )
        )
          conditionalPrerequisites.add(courseId)
      }
    }
    const reservations = new Map(
      (data?.classes ?? []).map((item) => [
        item.id,
        evaluateSemesterReservations(item.reservationPrograms, programId),
      ]),
    )
    const prerequisitesReady = Boolean(
      catalogData &&
      attempts &&
      period &&
      coverage.ready &&
      (!needsLatestCatalog ||
        Boolean(latestCatalogQuery.data) ||
        latestCatalogQuery.isError),
    )
    const reservationsReady =
      programId != null &&
      Boolean(
        data?.classes.some((item) => item.reservationPrograms !== undefined),
      )
    return {
      coverage: coverage.ready ? coverage.data : undefined,
      coverageReady: coverage.ready,
      coverageEnabled: Boolean(userId && period),
      coverageError: coverage.error,
      prerequisites,
      conditionalPrerequisites,
      reservations,
      prerequisitesReady,
      reservationsReady,
      prerequisiteHint:
        catalogId == null
          ? 'Defina o catálogo no vínculo acadêmico para verificar os pré-requisitos.'
          : catalogQuery.isError && !catalogData
            ? 'Não foi possível carregar os pré-requisitos do catálogo.'
            : !catalogData
              ? 'Carregando pré-requisitos do catálogo…'
              : attempts === undefined
                ? 'Histórico indisponível ou ainda não carregado.'
                : coverage.error
                  ? 'Não foi possível verificar as continências. Tente atualizar.'
                  : !coverage.ready
                    ? 'Calculando atendimento por continência…'
                    : `Pré-requisitos do catálogo ${catalogData.catalog.year}.`,
      retryCoverage: coverage.retry,
      reservationHint:
        programId == null
          ? 'Defina seu curso no vínculo acadêmico para comparar reservas.'
          : !reservationsReady
            ? 'Reservas indisponíveis para comparar neste semestre.'
            : 'Comparação de reservas por curso; não garante matrícula.',
      acceptedCourseIds: new Set(
        [...prerequisites]
          .filter(([, value]) => value.status === 'satisfied')
          .map(([id]) => id),
      ),
      matchedClassIds: new Set(
        [...reservations]
          .filter(([, value]) => value.status === 'matched')
          .map(([id]) => id),
      ),
    }
  }, [
    data,
    userId,
    catalogId,
    programId,
    attempts,
    attemptIndex,
    studyPeriodId,
    catalogData,
    needsLatestCatalog,
    latestCatalogQuery.data,
    latestCatalogQuery.isError,
    catalogQuery.isError,
    coverage.data,
    coverage.courseLabels,
    coverage.ready,
    coverage.error,
    coverage.retry,
  ])
}
