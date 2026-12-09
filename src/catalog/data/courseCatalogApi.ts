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
  loadPublicCatalogs,
  loadPublicClasses,
  loadPublicCourses,
  loadPublicStudyPeriods,
  loadPublicUnits,
} from '@/catalog/data/publicCatalogResources'
import { readPublicDataRevision } from '@/lib/publicDataRevisions'
import { appApiUrl, dataApiUrl, pomiSdk } from '@/api/client'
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
  pomiSdk.data.courses.list(courseSearchInput(input), { signal })
export const listAllCourses = loadPublicCourses
export const listCoursesInCatalog = (
  catalogYear: number,
  signal?: AbortSignal,
) =>
  pomiSdk.data.courses.listAll(
    { page: 1, pageSize: 1000, filter: { catalogYear } },
    { signal },
  )
export const getCourse = (courseId: number, signal?: AbortSignal) =>
  signal
    ? pomiSdk.data.courses.get(courseId, { signal })
    : pomiSdk.data.courses.get(courseId)
export async function getCourseByCode(code: string, signal?: AbortSignal) {
  const normalized = code.trim().toUpperCase()
  const courses = await pomiSdk.data.courses.listAll(
    { page: 1, pageSize: 100, filter: { code: normalized } },
    { signal },
  )
  return (
    courses.find((course) => course.code.toUpperCase() === normalized) ?? null
  )
}
export const listUnits = loadPublicUnits
export const listCatalogs = loadPublicCatalogs
export const listCategories = () => pomiSdk.app.categories.listAll({})
export const listTags = () => pomiSdk.app.tags.listAll({})
export const listCourseTags = (courseId: number) =>
  pomiSdk.app.courseTags.listForCourseAll(courseId, {})
export const listCatalogCourses = (
  courseId: number,
  options?: PublicLoadOptions,
) =>
  (options?.context?.resources ?? publicResources).load(
    {
      origin: dataApiUrl,
      name: 'catalog-courses',
      parameters: { courseId },
      revision: () =>
        (
          options?.context?.revisions.readPublicDataRevision ??
          readPublicDataRevision
        )('catalog-courses', undefined, true),
      load: (signal) =>
        pomiSdk.data.catalogCourses.listAll(
          { page: 1, pageSize: 100, filter: { courseId } },
          { signal },
        ),
    },
    options,
  )
export const listStudyPeriods = loadPublicStudyPeriods
export const listCourseClasses = (courseId: number, studyPeriodId: number) =>
  loadPublicClasses(studyPeriodId, undefined, courseId)
export const listCourseSchedules = (courseId: number, studyPeriodId: number) =>
  publicResources.load({
    origin: dataApiUrl,
    name: 'class-schedules',
    parameters: { courseId, studyPeriodId },
    revision: (force) =>
      readPublicDataRevision('class-schedules', studyPeriodId, force),
    load: (signal) =>
      pomiSdk.data.classSchedules.listAll(
        {
          page: 1,
          pageSize: 100,
          filter: {
            course: { id: courseId },
            studyPeriod: { id: studyPeriodId },
          },
        },
        { signal },
      ),
  })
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
