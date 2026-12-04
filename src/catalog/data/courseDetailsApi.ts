import type { CatalogCourse } from '@/catalog/data/courseCatalogApi'
import { dataRevisionsEnabled } from '@/lib/publicDataRevisions'
import {
  loadPublicCatalogCourses,
  loadPublicCatalogs,
} from '@/catalog/data/publicCatalogResources'
import { pomiSdk } from '@/api/client'

export type CatalogCourseDetails = CatalogCourse

export async function getCatalogCourseDetails(
  courseId: number,
  catalogYear: number,
  signal?: AbortSignal,
): Promise<CatalogCourseDetails | null> {
  if (dataRevisionsEnabled) {
    const catalogs = await loadPublicCatalogs({ signal })
    const catalog = catalogs.find((item) => item.year === catalogYear)
    if (!catalog) return null
    const courses = await loadPublicCatalogCourses(catalog.id, [courseId], {
      signal,
    })
    return courses.find((item) => item.courseId === courseId) ?? null
  }
  const courses = await pomiSdk.data.catalogCourses.listAll(
    {
      page: 1,
      pageSize: 100,
      filter: { courseId, catalogYear },
    },
    { signal },
  )
  return courses.find((course) => course.catalogYear === catalogYear) ?? null
}
