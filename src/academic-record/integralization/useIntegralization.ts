import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { withIntegralizationAvailability } from './sourceAvailability'
import {
  buildIntegralizationInput,
  estimateAttendedPeriods,
  historyCatalogYears,
  withoutCompletedCourseOccurrences,
} from './model'
import type {
  IntegralizationProjection,
  SimulationPeriod,
} from '@pomi/planner-domain/integralization'
import type { IntegralizationInput } from '@/academic-record/integralization/model'
import type {
  IntegralizationAttempt,
  IntegralizationCatalogData,
} from './model'
import type {
  CatalogProgramId,
  CatalogProgramVariantId,
  CourseId,
  CurriculumPlannerStaticData,
  CurriculumSelection,
} from '@pomi/planner-domain/curriculum'
import { loadCurriculumSuggestions } from '@/catalog/data/curriculumSuggestionApi'
import {
  loadPublicCatalogCourses,
  loadPublicCatalogs,
  loadPublicCourses,
} from '@/catalog/data/publicCatalogResources'

export function useIntegralizationCatalog(
  catalogId?: number,
  years: ReadonlyArray<number> = [],
) {
  const yearKey = [...new Set(years)].sort().join(',')
  return useQuery({
    queryKey: ['public', 'integralization-catalog', catalogId, yearKey],
    meta: { publicResources: ['catalogs', 'catalog-courses', 'courses'] },
    enabled: Boolean(catalogId),
    retry: false,
    staleTime: 0,
    queryFn: async (): Promise<IntegralizationCatalogData> => {
      const [entries, catalogs, courses] = await Promise.all([
        loadPublicCatalogCourses(catalogId!),
        loadPublicCatalogs(),
        loadPublicCourses(),
      ])
      const historical = await Promise.all(
        yearKey
          .split(',')
          .filter(Boolean)
          .map(async (year) => {
            const catalog = catalogs.find((item) => item.year === Number(year))
            if (!catalog) return { year: Number(year), entries: [] }
            try {
              return {
                year: Number(year),
                entries:
                  catalog.id === catalogId
                    ? entries
                    : await loadPublicCatalogCourses(catalog.id),
              }
            } catch {
              return { year: Number(year), entries: [] }
            }
          }),
      )
      return {
        entries,
        historical,
        coverageCourses: courses.map((course) => ({
          id: course.id,
          code: course.code,
          containedIn: course.containedIn,
        })),
      }
    },
  })
}
export function useIntegralization(
  input: IntegralizationInput | undefined,
  periods: ReadonlyArray<SimulationPeriod>,
  replaceEnrollmentPeriod?: SimulationPeriod['period'],
) {
  const payload = useMemo(
    () => (input ? { input, periods, replaceEnrollmentPeriod } : undefined),
    [input, periods, replaceEnrollmentPeriod],
  )
  const [computed, setComputed] = useState<{
    payload: typeof payload
    result?: IntegralizationProjection
    error?: string
  }>()
  useEffect(() => {
    if (!payload) return
    let worker: Worker
    try {
      worker = new Worker(
        new URL('./integralization.worker.ts', import.meta.url),
        { type: 'module' },
      )
    } catch {
      setComputed({
        payload,
        error: 'O navegador não disponibilizou o cálculo da integralização.',
      })
      return
    }
    worker.onmessage = (
      event: MessageEvent<{
        result?: IntegralizationProjection
        error?: string
      }>,
    ) => {
      worker.terminate()
      setComputed({
        payload,
        ...event.data,
        result: event.data.result
          ? withIntegralizationAvailability(event.data.result, payload.input)
          : undefined,
      })
    }
    worker.onerror = () => {
      worker.terminate()
      setComputed({
        payload,
        error:
          'Não foi possível calcular a integralização. Atualize a página para tentar novamente.',
      })
    }
    worker.postMessage(payload)
    return () => worker.terminate()
  }, [payload])
  return computed?.payload === payload ? computed : undefined
}

export function useIntegralizationProjection({
  data,
  selection,
  attempts,
  historyAvailable,
  periods = [],
  replaceEnrollmentPeriod,
  completedCourseIds,
  entryYear,
}: {
  data?: CurriculumPlannerStaticData
  selection?: CurriculumSelection
  attempts: ReadonlyArray<IntegralizationAttempt>
  historyAvailable: boolean
  periods?: ReadonlyArray<SimulationPeriod>
  replaceEnrollmentPeriod?: SimulationPeriod['period']
  completedCourseIds?: ReadonlyArray<CourseId>
  entryYear?: number
}) {
  const program = data?.catalogPrograms.find(
    (item) => item.id === selection?.catalogProgramId,
  )
  const catalog = useIntegralizationCatalog(
    program ? Number(program.catalog.id) : undefined,
    historyCatalogYears(attempts),
  )
  const expected = useIntegralizationExpectedCredits(
    selection?.catalogProgramId,
    selection?.catalogProgramVariantId ??
      (program?.variants.length === 1 ? program.variants[0].id : undefined),
  )
  const attendedPeriods = estimateAttendedPeriods(entryYear)
  const input = useMemo(() => {
    if (!data || !selection) return undefined
    const value = buildIntegralizationInput({
      data,
      selection,
      attempts,
      catalog: catalog.data,
      historyAvailable,
    })
    return value
      ? {
          ...value,
          expectedCredits: expected.data ?? undefined,
          effectivelyAttendedPeriods: attendedPeriods,
          attendedPeriodsEstimated: attendedPeriods !== undefined,
        }
      : undefined
  }, [
    data,
    selection,
    attempts,
    catalog.data,
    historyAvailable,
    expected.data,
    attendedPeriods,
  ])
  const projectionInput = useMemo(
    () =>
      input && completedCourseIds?.length
        ? withoutCompletedCourseOccurrences(input, completedCourseIds)
        : input,
    [input, completedCourseIds],
  )
  const computation = useIntegralization(
    projectionInput,
    periods,
    replaceEnrollmentPeriod,
  )
  return { input, computation, catalogError: catalog.isError }
}

export function useIntegralizationExpectedCredits(
  programId?: CatalogProgramId,
  variantId?: CatalogProgramVariantId,
) {
  return useQuery({
    queryKey: [
      'public',
      'integralization-expected-credits',
      programId,
      variantId,
    ],
    meta: { publicResources: ['suggestions'] },
    enabled: Boolean(programId && variantId),
    retry: false,
    queryFn: async () => {
      const suggestions = await loadCurriculumSuggestions(programId!)
      const selected = suggestions.find(
        (item) => item.catalogProgramVariantId === variantId,
      )
      if (!selected) return null
      return [...selected.semesters]
        .sort((a, b) => a.semester - b.semester)
        .map(
          (period) =>
            period.electiveCredits +
            period.courses.reduce((sum, course) => sum + course.credits, 0),
        )
    },
  })
}
