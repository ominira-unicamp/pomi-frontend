import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from '@tanstack/react-router'
import type {
  CatalogProgramNavigationOptions,
  CatalogProgramSearch,
} from '@/features/catalog-program'
import { publicHead } from '@/app/ssr/seo'
import { CatalogProgramPage, loadProgramPage } from '@/features/catalog-program'

export const Route = createFileRoute('/cursos/$programId')({
  validateSearch: (search: Record<string, unknown>): CatalogProgramSearch => ({
    catalogId: readPositiveInteger(search.catalogId),
    programId: readPositiveInteger(search.programId),
    catalogProgramId: readPositiveInteger(search.catalogProgramId),
    catalogProgramVariantId: readPositiveInteger(
      search.catalogProgramVariantId,
    ),
    dependencyCourseId: readPositiveInteger(search.dependencyCourseId),
    tab:
      search.tab === 'proposal' ||
      search.tab === 'dependencies' ||
      search.tab === 'about'
        ? search.tab
        : 'full',
  }),
  search: { middlewares: [stripSearchParams({ tab: 'full' })] },
  ssr: true,
  loaderDeps: ({ search }) => search,
  loader: ({ context, abortController, deps, params }) =>
    loadProgramPage(
      context.queryClient,
      abortController.signal,
      deps,
      params.programId,
    ),
  head: ({ loaderData, params }) =>
    publicHead(
      loaderData
        ? `${loaderData.code} — ${loaderData.name} — Unicamp`
        : 'Curso da Unicamp',
      'Consulte o currículo, disciplinas obrigatórias, eletivas e modalidades deste curso da Unicamp.',
      `/cursos/${params.programId}`,
    ),
  component: CursosDetailsRoute,
})

function CursosDetailsRoute() {
  const navigate = useNavigate()
  const search = Route.useSearch()
  const params = Route.useParams()
  return (
    <CatalogProgramPage
      fixedProgram
      search={{ ...search, programId: Number(params.programId) }}
      onSearchChange={(nextSearch, options?: CatalogProgramNavigationOptions) =>
        void navigate({
          to: '/cursos/$programId',
          params,
          search: nextSearch,
          ...options,
        })
      }
    />
  )
}

function readPositiveInteger(value: unknown) {
  const number = typeof value === 'string' ? Number(value) : value
  return typeof number === 'number' && Number.isInteger(number) && number > 0
    ? number
    : undefined
}
