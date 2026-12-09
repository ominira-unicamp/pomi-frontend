import { dataApiUrl, pomiSdk } from '@/api/client'
import { publicDataLifetime, publicResources } from '@/lib/publicResourceCache'

export const loadCourseOfferings = (courseId: number, signal?: AbortSignal) =>
  publicResources.load(
    {
      origin: dataApiUrl,
      name: 'classes',
      parameters: { courseId },
      lifetime: publicDataLifetime.offers,
      load: (requestSignal) =>
        pomiSdk.data.classes.listAll(
          { page: 1, pageSize: 1000, filter: { courseId } },
          { signal: requestSignal },
        ),
    },
    { signal },
  )

export const loadCourseOfferingSchedules = (
  courseId: number,
  signal?: AbortSignal,
) =>
  publicResources.load(
    {
      origin: dataApiUrl,
      name: 'class-schedules',
      parameters: { courseId },
      lifetime: publicDataLifetime.offers,
      load: (requestSignal) =>
        pomiSdk.data.classSchedules.listAll(
          { page: 1, pageSize: 1000, filter: { course: { id: courseId } } },
          { signal: requestSignal },
        ),
    },
    { signal },
  )
