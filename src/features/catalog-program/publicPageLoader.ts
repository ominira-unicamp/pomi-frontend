import { notFound, redirect } from '@tanstack/react-router'
import { curriculumCatalogQuery } from './publicPageQueries'
import type { QueryClient } from '@tanstack/react-query'
import type { CatalogProgramSearch } from './CatalogProgramPage'
import { ApiError } from '@/api/errors'
import { pomiSdk } from '@/api/client'
import { loadPublicPage } from '@/app/ssr/publicLoader'
import { loadCurriculumSuggestions } from '@/catalog/data/curriculumSuggestionApi'
import { loadCatalogPrerequisites } from '@/catalog/data/curriculumPrerequisiteApi'
import { publicQueryKeys } from '@/integrations/tanstack-query/queryKeys'

export function loadProgramPage(
  client: QueryClient,
  signal: AbortSignal,
  search: CatalogProgramSearch,
  programId?: string,
) {
  return loadPublicPage(
    client,
    signal,
    async (options) => {
      if (
        programId !== undefined &&
        (!/^\d+$/.test(programId) || Number(programId) <= 0)
      )
        throw notFound()
      if (
        programId === undefined &&
        (search.programId || search.catalogProgramId)
      ) {
        let destination = search.programId
        if (!destination && search.catalogProgramId) {
          try {
            destination = (
              await pomiSdk.data.catalogPrograms.get(search.catalogProgramId, {
                signal: options.signal,
              })
            ).programId
          } catch (error) {
            if (error instanceof ApiError && error.status === 404)
              throw notFound()
            throw error
          }
        }
        if (destination)
          throw redirect({
            to: '/cursos/$programId',
            params: { programId: String(destination) },
            search: {
              ...search,
              programId: undefined,
              catalogProgramId: undefined,
            },
            statusCode: 301,
          })
      }
      const data = await client.fetchQuery(
        curriculumCatalogQuery(
          options,
          programId === undefined ? undefined : Number(programId),
          programId === undefined,
        ),
      )
      if (programId === undefined) return null
      const programs = data.catalogPrograms.filter(
        (item) => item.program.id === programId,
      )
      if (!programs.length) throw notFound()
      const selected = [...programs]
        .sort((a, b) => b.catalog.year - a.catalog.year)
        .find(
          (item) =>
            search.catalogId === undefined ||
            Number(item.catalog.id) === search.catalogId,
        )
      if (!selected) throw notFound()
      if (search.tab === 'proposal')
        await client.fetchQuery({
          queryKey: publicQueryKeys.curriculumSuggestions(selected.id),
          queryFn: () => loadCurriculumSuggestions(selected.id, options),
          staleTime: 60_000,
        })
      if (search.tab === 'dependencies')
        await client.fetchQuery({
          queryKey: publicQueryKeys.curriculumPrerequisites(
            selected.catalog.year,
          ),
          queryFn: () =>
            loadCatalogPrerequisites(selected.catalog.year, options),
          staleTime: 60_000,
        })
      return { name: selected.program.name, code: selected.program.code }
    },
    30_000,
  )
}
