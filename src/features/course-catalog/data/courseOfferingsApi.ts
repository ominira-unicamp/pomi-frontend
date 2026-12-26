import type { PublicLoadOptions } from '@/lib/publicResourceCache'
import { getPublicData } from '@/catalog/data/publicCatalogResources'

export const loadCourseOfferings = (
  courseId: number,
  signal?: AbortSignal,
  options?: PublicLoadOptions,
) =>
  getPublicData().loadCourseOfferings(courseId, {
    ...options,
    signal: signal ?? options?.signal,
  })
export const loadCourseOfferingSchedules = (
  courseId: number,
  signal?: AbortSignal,
  options?: PublicLoadOptions,
) =>
  getPublicData().loadCourseOfferingSchedules(courseId, {
    ...options,
    signal: signal ?? options?.signal,
  })
