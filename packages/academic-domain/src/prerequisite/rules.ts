import type { CourseId } from '../curriculum/model'

export type PrerequisiteFulfillment = 'FULL' | 'PARTIAL'

export type SpecialRequirementType = 'AUTHORIZATION' | 'PROGRESSION_COEFFICIENT'

export type PrerequisiteTarget =
  | Readonly<{
      type: 'course'
      courseId: CourseId
      fulfillment: PrerequisiteFulfillment
    }>
  | Readonly<{
      type: 'unresolvedCourse'
      fulfillment: PrerequisiteFulfillment
    }>
  | Readonly<{
      type: 'special'
      requirementType: SpecialRequirementType
      value: number
    }>

export type PrerequisiteItem = Readonly<{ target: PrerequisiteTarget }>

export function specialRequirementCode(
  type: SpecialRequirementType,
  value: number,
) {
  if (type === 'AUTHORIZATION') return 'AA200'
  return `AA4${String(value).padStart(2, '0')}`
}

export type PrerequisiteAlternative = Readonly<{
  key: string
  allOf: ReadonlyArray<PrerequisiteItem>
}>

export type CoursePrerequisiteRule = Readonly<{
  courseId: CourseId
  alternatives: ReadonlyArray<PrerequisiteAlternative>
}>

export function prerequisiteAlternativeKey(
  items: ReadonlyArray<PrerequisiteItem>,
) {
  return items
    .map((item) => {
      const target = item.target
      if (target.type === 'course')
        return `course:${target.courseId}:${target.fulfillment}`
      if (target.type === 'unresolvedCourse')
        return `unresolved-course:${target.fulfillment}`
      return `special:${target.requirementType}:${target.value}`
    })
    .sort()
    .join('+')
}
