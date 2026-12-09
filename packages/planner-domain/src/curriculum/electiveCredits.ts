import type {
  Course,
  CourseId,
  CourseSelector,
  CurriculumBlocks,
  ElectiveCreditsRequirement,
} from './curriculumPlanner'

export type ElectiveCreditsBalance = Readonly<{
  requirement: ElectiveCreditsRequirement
  eligibleCourseIds: ReadonlyArray<CourseId>
  earnedCredits: number
  requiredCredits: number
  remainingCredits: number
}>

export function courseMatchesSelector(
  course: Course,
  selector: CourseSelector,
) {
  if (selector.type === 'anyCourse') return true
  if (selector.type === 'specificCourse') return course.id === selector.courseId
  return course.code
    .toUpperCase()
    .startsWith(selector.prefix.trim().toUpperCase())
}

function matchesRequirement(
  course: Course,
  requirement: ElectiveCreditsRequirement,
) {
  return requirement.eligibleCourses.some((selector) =>
    courseMatchesSelector(course, selector),
  )
}

function selectorSpecificity(selector: CourseSelector) {
  if (selector.type === 'specificCourse') return 3
  if (selector.type === 'prefix') return 2
  return 1
}

function requirementSpecificity(requirement: ElectiveCreditsRequirement) {
  return Math.min(...requirement.eligibleCourses.map(selectorSpecificity))
}

export function calculateElectiveCreditsBalances(
  courses: ReadonlyArray<Course>,
  blocks: CurriculumBlocks,
): ReadonlyArray<ElectiveCreditsBalance> {
  const distinctCourses = [
    ...new Map(courses.map((course) => [course.id, course])).values(),
  ]
  const mandatoryCourseIds = new Set(
    distinctCourses
      .filter((course) =>
        blocks.mandatory.some((requirement) =>
          courseMatchesSelector(course, requirement.selector),
        ),
      )
      .map((course) => course.id),
  )
  const requirements = blocks.electives
    .map((requirement, index) => ({ index, requirement }))
    .sort(
      (left, right) =>
        requirementSpecificity(right.requirement) -
          requirementSpecificity(left.requirement) ||
        left.requirement.eligibleCourses.length -
          right.requirement.eligibleCourses.length ||
        left.index - right.index,
    )
  const candidates = distinctCourses
    .filter(
      (course) => !mandatoryCourseIds.has(course.id) && course.credits > 0,
    )
    .map((course) => ({
      course,
      eligible: requirements.flatMap(({ requirement }, index) =>
        matchesRequirement(course, requirement) ? [index] : [],
      ),
    }))
    .filter((item) => item.eligible.length > 0)
    .sort(
      (a, b) =>
        a.eligible.length - b.eligible.length ||
        a.course.code.localeCompare(b.course.code) ||
        a.course.id.localeCompare(b.course.id),
    )
  const required = requirements.map(
    ({ requirement }) => requirement.requiredCredits,
  )
  const suffix = Array.from({ length: candidates.length + 1 }, () =>
    required.map(() => 0),
  )
  for (let i = candidates.length - 1; i >= 0; i--) {
    suffix[i] = suffix[i + 1].map(
      (value, block) =>
        value +
        (candidates[i].eligible.includes(block)
          ? candidates[i].course.credits
          : 0),
    )
  }
  const compare = (a: ReadonlyArray<number>, b: ReadonlyArray<number>) => {
    const total =
      a.reduce((sum, value) => sum + value, 0) -
      b.reduce((sum, value) => sum + value, 0)
    if (total) return total
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]
    return 0
  }
  let best = required.map(() => 0)
  let bestAssignments = candidates.map(() => -1)
  const assignments = candidates.map(() => -1)
  const seen = new Set<string>()
  const search = (position: number, filled: ReadonlyArray<number>) => {
    if (compare(best, required) === 0) return
    const upper = filled.map((value, block) =>
      Math.min(required[block], value + suffix[position][block]),
    )
    if (compare(upper, best) <= 0) return
    const key = `${position}:${filled.join(',')}`
    if (seen.has(key)) return
    seen.add(key)
    if (compare(filled, best) > 0) {
      best = [...filled]
      bestAssignments = assignments.map((block, index) =>
        index < position ? block : -1,
      )
    }
    if (position === candidates.length) return
    const candidate = candidates[position]
    for (const block of candidate.eligible) {
      if (filled[block] >= required[block]) continue
      assignments[position] = block
      const next = [...filled]
      next[block] = Math.min(
        required[block],
        next[block] + candidate.course.credits,
      )
      search(position + 1, next)
    }
    assignments[position] = -1
    search(position + 1, filled)
  }
  search(
    0,
    required.map(() => 0),
  )
  return requirements.map(({ requirement }, block) => {
    const allocated = candidates
      .filter((_, index) => bestAssignments[index] === block)
      .map(({ course }) => course)
    const earnedCredits = allocated.reduce(
      (sum, course) => sum + course.credits,
      0,
    )
    return {
      requirement,
      eligibleCourseIds: allocated.map((course) => course.id),
      earnedCredits,
      requiredCredits: requirement.requiredCredits,
      remainingCredits: Math.max(
        0,
        requirement.requiredCredits - earnedCredits,
      ),
    }
  })
}
