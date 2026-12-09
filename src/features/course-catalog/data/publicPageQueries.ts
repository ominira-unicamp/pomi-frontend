import { queryOptions } from '@tanstack/react-query'
import type { PublicLoadOptions } from '@/lib/publicResourceCache'
import {
  getCourseByCode,
  listAllCourses,
  listCatalogCourses,
} from '@/catalog/data/courseCatalogApi'

export const disciplineQuery = (code: string, options?: PublicLoadOptions) =>
  queryOptions({
    queryKey: ['public', 'course-catalog', 'course-code', code.toUpperCase()],
    queryFn: ({ signal }) => getCourseByCode(code, options?.signal ?? signal),
    meta: { publicResources: ['courses'] },
    staleTime: 60_000,
  })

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

export const disciplinesQuery = (options?: PublicLoadOptions) =>
  queryOptions({
    queryKey: ['public', 'course-catalog', 'all-courses'],
    queryFn: ({ signal }) =>
      listAllCourses({ ...options, signal: options?.signal ?? signal }),
    staleTime: 30 * 60_000,
  })
