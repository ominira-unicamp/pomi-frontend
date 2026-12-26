import type { Course } from '@ominira/pomi-sdk/generated/data'

export type CoursesView = Readonly<{
  value: Array<Course>
  source?: Readonly<{
    origin: string
    representationVersion: '1'
    scope: 'all'
    revision: string
    acquiredAt: number
    validatedAt?: number
  }>
}>

const indexes = new WeakMap<
  ReadonlyArray<Course>,
  { ids: Map<number, Course>; codes: Map<string, Course> }
>()
function index(courses: ReadonlyArray<Course>) {
  let found = indexes.get(courses)
  if (!found) {
    found = {
      ids: new Map(courses.map((course) => [course.id, course])),
      codes: new Map(
        courses.map((course) => [course.code.toUpperCase(), course]),
      ),
    }
    indexes.set(courses, found)
  }
  return found
}
export const courseByCode = (courses: ReadonlyArray<Course>, code: string) =>
  index(courses).codes.get(code.trim().toUpperCase()) ?? null
export const courseById = (courses: ReadonlyArray<Course>, id: number) =>
  index(courses).ids.get(id) ?? null

export function selectCourses(
  courses: ReadonlyArray<Course>,
  query: {
    search?: string
    unitId?: number
    catalogIds?: ReadonlySet<number>
    tagIds?: ReadonlySet<number>
  },
) {
  const normalize = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase()
      .trim()
  const search = normalize(query.search ?? '')
  return courses
    .filter(
      (course) =>
        (query.unitId == null || course.unitId === query.unitId) &&
        (!query.catalogIds || query.catalogIds.has(course.id)) &&
        (!query.tagIds || query.tagIds.has(course.id)) &&
        (!search ||
          normalize(`${course.code} ${course.name}`).includes(search)),
    )
    .sort((a, b) => a.code.localeCompare(b.code))
}
