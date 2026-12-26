import { ApiError } from '@ominira/pomi-sdk'
import type {
  Category,
  Tag,
  TagRelatedCourse,
} from '@ominira/pomi-sdk/generated/app'
import type {
  Catalog,
  CatalogCourse,
  Class,
  ClassSchedule,
  Course,
  Page,
  StudyPeriod,
  Unit,
  listCoursesInput,
} from '@ominira/pomi-sdk/generated/data'
import type { PublicLoadOptions } from '@/lib/publicResourceCache'
import {
  getPublicData,
  loadPublicCatalogs,
  loadPublicClasses,
  loadPublicCourses,
  loadPublicStudyPeriods,
  loadPublicUnits,
} from '@/catalog/data/publicCatalogResources'
import { appApiUrl, pomiSdk } from '@/api/client'
import { publicDataLifetime, publicResources } from '@/lib/publicResourceCache'

export type CoursePage = Page<Course>
export type CourseClass = Class
export type RelatedCourse = TagRelatedCourse
export type {
  Catalog,
  CatalogCourse,
  Category,
  ClassSchedule,
  Course,
  StudyPeriod,
  Tag,
  Unit,
}

type CourseSearchInput = Readonly<{
  q?: string
  unitId?: number
  catalogYear?: number
  tagId?: number
  page: number
  pageSize?: number
}>

function courseSearchInput(input: CourseSearchInput): listCoursesInput {
  return {
    page: input.page,
    pageSize: input.pageSize ?? 20,
    filter: {
      ...(input.q ? { code: input.q } : {}),
      ...(input.unitId ? { unit: { id: input.unitId } } : {}),
      ...(input.catalogYear ? { catalogYear: input.catalogYear } : {}),
      ...(input.tagId ? { tagId: input.tagId } : {}),
    },
  }
}

export const listCourses = (input: CourseSearchInput, signal?: AbortSignal) =>
  getPublicData().listCourses(courseSearchInput(input), { signal })
export const listAllCourses = loadPublicCourses
export const listCoursesInCatalog = (
  catalogYear: number,
  signal?: AbortSignal,
  options?: PublicLoadOptions,
) =>
  getPublicData().listCoursesInCatalog(catalogYear, {
    ...options,
    signal: signal ?? options?.signal,
  })
export async function getCourse(
  courseId: number,
  signal?: AbortSignal,
  options?: PublicLoadOptions,
) {
  const course = await getPublicData().getCourse(courseId, {
    ...options,
    signal: signal ?? options?.signal,
  })
  if (!course) throw new ApiError(404)
  return course
}
export const getCourseByCode = (
  code: string,
  signal?: AbortSignal,
  options?: PublicLoadOptions,
) =>
  getPublicData().getCourseByCode(code, {
    ...options,
    signal: signal ?? options?.signal,
  })
export const listUnits = loadPublicUnits
export const listCatalogs = loadPublicCatalogs
export const listCategories = () => pomiSdk.app.categories.listAll({})
export const listTags = () => pomiSdk.app.tags.listAll({})
export const listCourseTags = (courseId: number) =>
  pomiSdk.app.courseTags.listForCourseAll(courseId, {})
export const listCatalogCourses = (
  courseId: number,
  options?: PublicLoadOptions,
) => getPublicData().listCourseCatalogs(courseId, options)
export const listStudyPeriods = loadPublicStudyPeriods
export const listCourseClasses = (courseId: number, studyPeriodId: number) =>
  loadPublicClasses(studyPeriodId, undefined, courseId)
export const listCourseSchedules = (courseId: number, studyPeriodId: number) =>
  getPublicData().loadCourseSchedules(courseId, studyPeriodId)
export const listRelatedCourses = (tagId: number) =>
  publicResources.load({
    origin: appApiUrl,
    name: 'tag-related-courses',
    parameters: { tagId },
    lifetime: publicDataLifetime.offers,
    load: (signal) =>
      pomiSdk.app.courseTags.listCoursesForTagAll(
        tagId,
        { page: 1, pageSize: 100 },
        { signal },
      ),
  })
export const putCourseTag = (
  courseId: number,
  tagId: number,
  getAccessToken: () => Promise<string>,
) => pomiSdk.app.courseTags.add(courseId, tagId, { getAccessToken })
export const deleteCourseTag = (
  courseId: number,
  tagId: number,
  getAccessToken: () => Promise<string>,
) => pomiSdk.app.courseTags.remove(courseId, tagId, { getAccessToken })
