import { notFound } from '@tanstack/react-router'
import {
  disciplineCatalogsQuery,
  disciplineQuery,
  disciplinesQuery,
} from './data/publicPageQueries'
import { selectCatalog } from './CatalogCourseDetails'
import type { QueryClient } from '@tanstack/react-query'
import type { CourseSearch } from './CourseSearchPage'
import { loadPublicPage } from '@/app/ssr/publicLoader'
import { pomiSdk } from '@/api/client'
import {
  loadPublicCatalogCourses,
  loadPublicStudyPeriods,
  loadPublicUnits,
} from '@/catalog/data/publicCatalogResources'
import { publicQueryKeys } from '@/integrations/tanstack-query/queryKeys'

export function loadDisciplineSearch(
  client: QueryClient,
  signal: AbortSignal,
  search: CourseSearch,
) {
  return loadPublicPage(client, signal, async (options) => {
    await Promise.all([
      client.fetchQuery(disciplinesQuery(options)),
      ...(search.unitId
        ? [
            client.fetchQuery({
              queryKey: ['public', 'course-catalog', 'units'],
              queryFn: () => loadPublicUnits(options),
            }),
          ]
        : []),
      ...(search.catalogYear
        ? [
            client.fetchQuery({
              queryKey: [
                'public',
                'course-catalog',
                'catalog-members',
                search.catalogYear,
              ],
              queryFn: () =>
                pomiSdk.data.courses.listAll(
                  {
                    page: 1,
                    pageSize: 1000,
                    filter: { catalogYear: search.catalogYear },
                  },
                  { signal: options.signal },
                ),
            }),
          ]
        : []),
      ...(search.tagId
        ? [
            client.fetchQuery({
              queryKey: [
                'public',
                'course-catalog',
                'tag-members',
                search.tagId,
              ],
              queryFn: () =>
                pomiSdk.app.courseTags.listCoursesForTagAll(
                  search.tagId!,
                  { page: 1, pageSize: 100 },
                  { signal: options.signal },
                ),
            }),
          ]
        : []),
    ])
    return null
  })
}

export function loadDisciplinePage(
  client: QueryClient,
  signal: AbortSignal,
  code: string,
  catalogYear?: number,
  offerings = false,
) {
  return loadPublicPage(client, signal, async (options) => {
    const course = await client.fetchQuery(disciplineQuery(code, options))
    if (!course) throw notFound()
    const catalogs = await client.fetchQuery(
      disciplineCatalogsQuery(course.id, options),
    )
    const selected = selectCatalog(catalogs, catalogYear)
    const ids = [
      ...new Set(
        selected?.prerequisites.any.flatMap((group) =>
          group.all.flatMap((item) =>
            item.type === 'COURSE' && item.course.courseId != null
              ? [item.course.courseId]
              : [],
          ),
        ) ?? [],
      ),
    ].sort((a, b) => a - b)
    if (selected && ids.length) {
      await client.fetchQuery({
        queryKey: ['public', 'prerequisite-labels', selected.catalogId, ids],
        queryFn: async () =>
          new Map(
            (
              await loadPublicCatalogCourses(selected.catalogId, ids, options)
            ).map((item) => [item.courseId, `${item.code} — ${item.name}`]),
          ),
        staleTime: 60_000,
      })
    }
    if (offerings) {
      await Promise.all([
        client.fetchQuery({
          queryKey: publicQueryKeys.studyPeriods(),
          queryFn: () => loadPublicStudyPeriods(options),
          staleTime: 60_000,
        }),
        client.fetchQuery({
          queryKey: ['public', 'course-offerings', course.id],
          queryFn: () =>
            pomiSdk.data.classes.listAll(
              { page: 1, pageSize: 1000, filter: { courseId: course.id } },
              { signal: options.signal },
            ),
          staleTime: 60_000,
        }),
        client.fetchQuery({
          queryKey: ['public', 'course-offering-schedules', course.id],
          queryFn: () =>
            pomiSdk.data.classSchedules.listAll(
              {
                page: 1,
                pageSize: 1000,
                filter: { course: { id: course.id } },
              },
              { signal: options.signal },
            ),
          staleTime: 60_000,
        }),
      ])
    }
    return { code: course.code, name: course.name, credits: course.credits }
  })
}
