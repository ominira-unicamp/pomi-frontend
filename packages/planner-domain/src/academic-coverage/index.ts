export type CoveragePeriod = Readonly<{
  year: number
  yearPeriod: 'SUMMER' | 'FIRST_SEMESTER' | 'WINTER' | 'SECOND_SEMESTER'
}>
export type CoverageMember = Readonly<{
  courseId: number
  prerequisiteOnly: boolean
}>
export type CoverageCourse = Readonly<{
  id: number
  code: string
  containedIn: ReadonlyArray<Readonly<{ all: ReadonlyArray<CoverageMember> }>>
}>
export type CoverageAttempt = Readonly<{
  id: number
  courseId: number
  approved: boolean
  studyPeriod: CoveragePeriod | null
}>
export type CoverageProof = Readonly<
  {
    courseId: number
    courseCode: string
  } & (
    | { type: 'history'; attemptId: number; period: CoveragePeriod | null }
    | {
        type: 'containment'
        prerequisiteOnly: boolean
        members: ReadonlyArray<CoverageProof>
      }
  )
>
type Rule = Readonly<{
  target: number
  members: ReadonlyArray<CoverageMember>
}>
export type CoverageIndex = Readonly<{
  courses: ReadonlyMap<number, string>
  rules: ReadonlyArray<Rule>
  dependents: ReadonlyMap<number, ReadonlyArray<number>>
}>
export type CoverageResult = Readonly<{
  direct: ReadonlyMap<number, CoverageProof>
  general: ReadonlyMap<number, CoverageProof>
  prerequisites: ReadonlyMap<number, CoverageProof>
  possibleGeneral: ReadonlyMap<number, CoverageProof>
  possiblePrerequisites: ReadonlyMap<number, CoverageProof>
}>
export type CourseCoverage = Readonly<{
  status: 'satisfied' | 'unknown' | 'pending'
  proof?: CoverageProof
}>
const order = { SUMMER: 0, FIRST_SEMESTER: 1, WINTER: 2, SECOND_SEMESTER: 3 }
export function coveragePeriodPosition(period: CoveragePeriod) {
  return period.year * 4 + order[period.yearPeriod]
}
export function createCoverageIndex(
  input: ReadonlyArray<CoverageCourse>,
): CoverageIndex {
  const courses = new Map(input.map((course) => [course.id, course.code]))
  if (
    courses.size !== input.length ||
    input.some(
      (course) =>
        !Number.isInteger(course.id) || course.id <= 0 || !course.code,
    )
  )
    throw new Error('Disciplinas de continência inválidas')
  const rulesByKey = new Map<string, Rule>()
  for (const course of input) {
    if (!Array.isArray(course.containedIn))
      throw new Error('Continências indisponíveis')
    for (const group of course.containedIn) {
      if (!Array.isArray(group.all) || !group.all.length)
        throw new Error('Alternativa de continência vazia')
      const members = [
        ...new Map<string, CoverageMember>(
          group.all.map((member: CoverageMember) => {
            if (
              !courses.has(member.courseId) ||
              typeof member.prerequisiteOnly !== 'boolean'
            )
              throw new Error('Membro de continência inválido')
            return [
              JSON.stringify([member.courseId, member.prerequisiteOnly]),
              member,
            ] as const
          }),
        ).values(),
      ].sort(
        (a, b) =>
          a.courseId - b.courseId ||
          Number(a.prerequisiteOnly) - Number(b.prerequisiteOnly),
      )
      const rule = { target: course.id, members }
      rulesByKey.set(JSON.stringify(rule), rule)
    }
  }
  const rules = [...rulesByKey.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, rule]) => rule)
  const dependents = new Map<number, Array<number>>()
  rules.forEach((rule, index) => {
    for (const id of new Set(rule.members.map((member) => member.courseId))) {
      const entries = dependents.get(id) ?? []
      entries.push(index)
      dependents.set(id, entries)
    }
  })
  return { courses, rules, dependents }
}
function propagate(
  index: CoverageIndex,
  seeds: ReadonlyMap<number, CoverageProof>,
  restricted: boolean,
) {
  const proofs = new Map(seeds)
  const queue = [...proofs.keys()]
  const remaining = index.rules.map(
    (rule) => new Set(rule.members.map((member) => member.courseId)).size,
  )
  for (const courseId of queue) {
    for (const ruleId of index.dependents.get(courseId) ?? []) {
      const rule = index.rules[ruleId]
      if (
        proofs.has(rule.target) ||
        (!restricted && rule.members.some((member) => member.prerequisiteOnly))
      )
        continue
      remaining[ruleId]--
      if (remaining[ruleId] !== 0) continue
      const members = [
        ...new Set(rule.members.map((member) => member.courseId)),
      ].map((id) => proofs.get(id)!)
      proofs.set(rule.target, {
        type: 'containment',
        courseId: rule.target,
        courseCode: index.courses.get(rule.target)!,
        prerequisiteOnly:
          rule.members.some((member) => member.prerequisiteOnly) ||
          members.some(
            (proof) => proof.type === 'containment' && proof.prerequisiteOnly,
          ),
        members,
      })
      queue.push(rule.target)
    }
  }
  return proofs
}
export function calculateAcademicCoverage(
  index: CoverageIndex,
  attempts: ReadonlyArray<CoverageAttempt>,
  before?: CoveragePeriod,
): CoverageResult {
  const direct = new Map<number, CoverageProof>()
  const unknown = new Map<number, CoverageProof>()
  const sorted = [...attempts].sort(
    (a, b) => a.courseId - b.courseId || a.id - b.id,
  )
  for (const attempt of sorted) {
    if (!attempt.approved) continue
    if (
      before &&
      attempt.studyPeriod &&
      coveragePeriodPosition(attempt.studyPeriod) >=
        coveragePeriodPosition(before)
    )
      continue
    const target = before && !attempt.studyPeriod ? unknown : direct
    if (!target.has(attempt.courseId))
      target.set(attempt.courseId, {
        type: 'history',
        courseId: attempt.courseId,
        courseCode:
          index.courses.get(attempt.courseId) ??
          `Disciplina ${attempt.courseId}`,
        attemptId: attempt.id,
        period: attempt.studyPeriod,
      })
  }
  const possible = new Map([...unknown, ...direct])
  return {
    direct,
    general: propagate(index, direct, false),
    prerequisites: propagate(index, direct, true),
    possibleGeneral: propagate(index, possible, false),
    possiblePrerequisites: propagate(index, possible, true),
  }
}
export function coverageForCourse(
  result: CoverageResult,
  courseId: number,
  purpose: 'general' | 'prerequisite',
): CourseCoverage {
  const confirmed =
    purpose === 'general' ? result.general : result.prerequisites
  const possible =
    purpose === 'general'
      ? result.possibleGeneral
      : result.possiblePrerequisites
  const proof = confirmed.get(courseId)
  if (proof) return { status: 'satisfied', proof }
  const uncertain = possible.get(courseId)
  return uncertain
    ? { status: 'unknown', proof: uncertain }
    : { status: 'pending' }
}
