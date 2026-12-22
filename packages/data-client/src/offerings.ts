import type { Class, ClassSchedule } from '@ominira/pomi-sdk/generated/data'

const classes = new WeakMap<ReadonlyArray<Class>, Map<string, Array<Class>>>()
const schedules = new WeakMap<
  ReadonlyArray<ClassSchedule>,
  Map<string, Array<ClassSchedule>>
>()
export function selectClasses(
  source: ReadonlyArray<Class>,
  courseId?: number,
  includeInactive = false,
) {
  let index = classes.get(source)
  if (!index) {
    index = new Map()
    classes.set(source, index)
  }
  const key = `${courseId ?? 'all'}:${includeInactive}`
  let found = index.get(key)
  if (!found) {
    found = source.filter(
      (item) =>
        (courseId === undefined || item.courseId === courseId) &&
        (includeInactive || item.isActive),
    )
    index.set(key, found)
  }
  return found
}
export function schedulesForCourse(
  source: ReadonlyArray<ClassSchedule>,
  courseId: number,
) {
  let index = schedules.get(source)
  if (!index) {
    index = new Map()
    schedules.set(source, index)
  }
  const key = `course:${courseId}`
  let found = index.get(key)
  if (!found) {
    found = source.filter((item) => item.courseId === courseId)
    index.set(key, found)
  }
  return found
}
export function schedulesForClass(
  source: ReadonlyArray<ClassSchedule>,
  classId: number,
) {
  let index = schedules.get(source)
  if (!index) {
    index = new Map()
    schedules.set(source, index)
  }
  const key = `class:${classId}`
  let found = index.get(key)
  if (!found) {
    found = source.filter((item) => item.classId === classId)
    index.set(key, found)
  }
  return found
}
