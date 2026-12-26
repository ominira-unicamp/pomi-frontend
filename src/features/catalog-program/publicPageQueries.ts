import { queryOptions } from '@tanstack/react-query'
import type { PublicLoadOptions } from '@/lib/publicResourceCache'
import { loadCurriculumCatalog } from '@/catalog/data/curriculumCatalogApi'
import { publicQueryKeys } from '@/integrations/tanstack-query/queryKeys'

export const curriculumCatalogQuery = (
  options?: PublicLoadOptions,
  programId?: number,
  summary = false,
) =>
  queryOptions({
    queryKey: summary
      ? ['public', 'catalog-program-index']
      : programId
        ? ['public', 'catalog-program-page', programId]
        : publicQueryKeys.curriculumCatalog(),
    queryFn: async ({ signal }) => {
      const result = await loadCurriculumCatalog(
        { ...options, signal: options?.signal ?? signal },
        programId ? { programId } : undefined,
        !summary,
      )
      if (!result.ok)
        throw new Error(result.error.code, { cause: result.error.cause })
      if (!summary) return result.value
      const latest = new Map<
        string,
        (typeof result.value.catalogPrograms)[number]
      >()
      for (const program of result.value.catalogPrograms) {
        const previous = latest.get(program.program.id)
        if (!previous || previous.catalog.year < program.catalog.year)
          latest.set(program.program.id, program)
      }
      return {
        ...result.value,
        courses: [],
        catalogPrograms: [...latest.values()].map((program) => ({
          ...program,
          baseBlocks: { mandatory: [], electives: [] },
          variants: [],
          languages: [],
        })),
      }
    },
    meta: {
      publicResources: ['courses', 'catalog-programs', 'catalog-program'],
    },
    staleTime: 60_000,
  })
