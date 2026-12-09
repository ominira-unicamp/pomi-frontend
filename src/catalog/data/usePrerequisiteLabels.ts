import { useQuery } from '@tanstack/react-query'
import type { CatalogCourse, Course } from '@ominira/pomi-sdk/generated/data'
import { publicDataLifetime } from '@/lib/publicResourceCache'
import {
  loadPublicCatalogCourses,
  readPersistedPublicResource,
} from '@/catalog/data/publicCatalogResources'

export function usePrerequisiteLabels(catalog?: CatalogCourse, enabled = true) {
  const ids = [
    ...new Set(
      catalog?.prerequisites.any.flatMap((group) =>
        group.all.flatMap((item) =>
          item.type === 'COURSE' && item.course.courseId != null
            ? [item.course.courseId]
            : [],
        ),
      ) ?? [],
    ),
  ].sort((a, b) => a - b)
  return useQuery({
    queryKey: ['public', 'prerequisite-labels', catalog?.catalogId, ids],
    meta: { publicResources: ['courses', 'catalog-courses'] },
    queryFn: async ({ signal }) => {
      const cached = await readPersistedPublicResource<Array<Course>>('courses')
      const labels = new Map(
        (cached && cached.updatedAt + publicDataLifetime.stable > Date.now()
          ? cached.value
          : []
        )
          .filter((course) => ids.includes(course.id))
          .map((course) => [course.id, `${course.code} — ${course.name}`]),
      )
      const missing = ids.filter((id) => !labels.has(id))
      const courses = await loadPublicCatalogCourses(
        catalog!.catalogId,
        missing,
        { signal },
      )
      for (const course of courses)
        labels.set(course.courseId, `${course.code} — ${course.name}`)
      return labels
    },
    enabled: enabled && Boolean(catalog && ids.length),
    staleTime: 60_000,
  })
}
