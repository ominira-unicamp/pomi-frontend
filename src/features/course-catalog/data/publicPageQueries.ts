import { createCourseQueries, queryOptions } from '@pomi/data-client/react'
import type { PublicLoadOptions } from '@/lib/publicResourceCache'
import { getPublicData } from '@/catalog/data/publicCatalogResources'
import {
  getCourseByCode,
  listAllCourses,
  listCatalogCourses,
} from '@/catalog/data/courseCatalogApi'

const courseQueries = createCourseQueries({
  getCourseByCode: (code, options) =>
    getCourseByCode(code, options?.signal, options),
  loadPublicCourses: listAllCourses,
  coursesView: (options) => getPublicData().coursesView(options),
  adoptCourses: (view, options) => getPublicData().adoptCourses(view, options),
})
export const disciplineQuery = courseQueries.byCode

export const disciplineCatalogsQuery = (
  courseId: number,
  options?: PublicLoadOptions,
) =>
  queryOptions({
    queryKey: ['public', 'course-catalog', 'catalogs', courseId],
    queryFn: ({ signal }) =>
      listCatalogCourses(courseId, {
        ...options,
        signal: options?.signal ?? signal,
      }),
    meta: { publicResources: ['catalog-courses'] },
    staleTime: 60_000,
  })

export const disciplinesQuery = courseQueries.all
