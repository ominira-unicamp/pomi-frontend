import {
  Outlet,
  createFileRoute,
  redirect,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router'
import type { CourseDetailsSearch } from '@/features/course-catalog'
import { loadPublicPage } from '@/app/ssr/publicLoader'
import { publicHead } from '@/app/ssr/seo'

import { readReturnTo } from '@/lib/navigation'
import {
  CourseDetailsPage,
  loadDisciplinePage,
  resolveCourseCode,
} from '@/features/course-catalog'

type CourseDetailsRouteSearch = CourseDetailsSearch

export const Route = createFileRoute('/disciplinas/$courseCode')({
  validateSearch: (
    search: Record<string, unknown>,
  ): CourseDetailsRouteSearch => ({
    catalogYear: readPositiveInteger(search.catalogYear),
    periodId: readPositiveInteger(search.periodId),
    returnTo: readReturnTo(search.returnTo),
  }),
  beforeLoad: async ({
    params,
    search,
    location,
    context,
    abortController,
  }) => {
    const courseCode = await loadPublicPage(
      context.queryClient,
      abortController.signal,
      (options) => resolveCourseCode(params.courseCode, options.signal, options),
    )
    if (courseCode !== params.courseCode) {
      throw redirect({
        to: location.pathname.endsWith('/oferecimentos')
          ? '/disciplinas/$courseCode/oferecimentos'
          : '/disciplinas/$courseCode',
        params: { courseCode },
        search,
        replace: true,
        statusCode: 301,
      })
    }
  },
  ssr: true,
  loaderDeps: ({ search }) => ({
    catalogYear: search.catalogYear,
    periodId: search.periodId,
  }),
  loader: ({ context, abortController, params, deps, location }) =>
    loadDisciplinePage(
      context.queryClient,
      abortController.signal,
      params.courseCode,
      deps.catalogYear,
      location.pathname.endsWith('/oferecimentos'),
    ),
  head: ({ loaderData, match, matches }) => {
    const offerings = matches.some((item) =>
      String(item.routeId).endsWith('/oferecimentos'),
    )
    const path = `/disciplinas/${loaderData?.code ?? match.params.courseCode}${offerings ? '/oferecimentos' : ''}`
    return publicHead(
      loaderData
        ? `${loaderData.code} — ${loaderData.name}${offerings ? ' — Oferecimentos' : ''}`
        : 'Disciplina',
      loaderData
        ? `${loaderData.name} na Unicamp: ${loaderData.credits} créditos. Consulte ementa, pré-requisitos, turmas e horários.`
        : 'Consulte disciplinas da Unicamp.',
      path,
    )
  },
  component: DisciplinasDetailsRoute,
})

function DisciplinasDetailsRoute() {
  const navigate = useNavigate()
  const params = Route.useParams()
  const search = Route.useSearch()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const courseCode = params.courseCode
  const tab = pathname.endsWith('/oferecimentos') ? 'offerings' : 'information'
  const destination =
    tab === 'offerings'
      ? '/disciplinas/$courseCode/oferecimentos'
      : '/disciplinas/$courseCode'
  return (
    <>
      <CourseDetailsPage
        key={courseCode}
        courseCode={courseCode}
        tab={tab}
        search={search}
        onTabChange={(nextTab) =>
          void navigate({
            to:
              nextTab === 'offerings'
                ? '/disciplinas/$courseCode/oferecimentos'
                : '/disciplinas/$courseCode',
            params,
            search: {
              catalogYear: search.catalogYear,
              periodId: search.periodId,
              returnTo: search.returnTo,
            },
            resetScroll: false,
          })
        }
        onSearchChange={(nextSearch) =>
          void navigate({
            to: destination,
            params,
            search: {
              catalogYear: nextSearch.catalogYear,
              periodId: nextSearch.periodId,
              returnTo: nextSearch.returnTo,
            },
            replace: true,
            resetScroll: false,
          })
        }
      />
      <Outlet />
    </>
  )
}

function readPositiveInteger(value: unknown) {
  const number = typeof value === 'string' ? Number(value) : value
  return typeof number === 'number' && Number.isInteger(number) && number > 0
    ? number
    : undefined
}
