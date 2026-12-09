import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from '@tanstack/react-router'

import type { CourseSearch } from '@/features/course-catalog'
import { publicHead } from '@/app/ssr/seo'
import {
  CourseSearchPage,
  loadDisciplineSearch,
} from '@/features/course-catalog'

export const Route = createFileRoute('/disciplinas/')({
  validateSearch: (search: Record<string, unknown>): CourseSearch => ({
    q: readText(search.q),
    unitId: readPositiveInteger(search.unitId),
    catalogYear: readPositiveInteger(search.catalogYear),
    tagId: readPositiveInteger(search.tagId),
    page: readPositiveInteger(search.page) ?? 1,
  }),
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  ssr: true,
  loaderDeps: ({ search }) => search,
  loader: ({ context, abortController, deps }) =>
    loadDisciplineSearch(context.queryClient, abortController.signal, deps),
  head: () =>
    publicHead(
      'Disciplinas da Unicamp',
      'Consulte ementas, créditos, pré-requisitos e oferecimentos das disciplinas da Unicamp.',
      '/disciplinas',
    ),
  component: DisciplinasIndexRoute,
})

function DisciplinasIndexRoute() {
  const navigate = useNavigate()
  const search = Route.useSearch()
  return (
    <CourseSearchPage
      search={search}
      onSearchChange={(nextSearch, options) =>
        void navigate({ to: '/disciplinas', search: nextSearch, ...options })
      }
    />
  )
}

function readText(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function readPositiveInteger(value: unknown) {
  const number = typeof value === 'string' ? Number(value) : value
  return typeof number === 'number' && Number.isInteger(number) && number > 0
    ? number
    : undefined
}
