import type { CatalogCourse } from '@/catalog/data/courseCatalogApi'
import {
  loadPublicCatalogCourses,
  loadPublicCatalogs,
} from '@/catalog/data/publicCatalogResources'

export type CatalogCourseDetails = CatalogCourse

export async function getCatalogCourseDetails(
  courseId: number,
  catalogYear: number,
  signal?: AbortSignal,
): Promise<CatalogCourseDetails | null> {
  {
    const catalogs = await loadPublicCatalogs({ signal })
    const catalog = catalogs.find((item) => item.year === catalogYear)
    if (!catalog) return null
    const courses = await loadPublicCatalogCourses(catalog.id, [courseId], {
      signal,
    })
    return courses.find((item) => item.courseId === courseId) ?? null
  }
}
