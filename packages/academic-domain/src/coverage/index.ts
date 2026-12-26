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
export type CoverageAttempt = Readonly<
  {
    id: number
    courseId: number
    occurrenceId?: string
    studyPeriod: CoveragePeriod | null
  } & (
    | { approved: false; assumption?: never }
    | { approved: true; assumption?: 'confirmed' | 'hypothetical' }
  )
>
export type CoverageProof = Readonly<
  {
    courseId: number
    courseCode: string
  } & (
    | {
        type: 'history'
        attemptId: number
        occurrenceId?: string
        period: CoveragePeriod | null
      }
    | {
        type: 'containment'
        prerequisiteOnly: boolean
        members: ReadonlyArray<CoverageProof>
      }
  )
>
export type CoverageDerivation = Readonly<
  | { type: 'attempt'; proof: CoverageProof; hypothetical: boolean }
  | {
      type: 'containment'
      memberCourseIds: ReadonlyArray<number>
      prerequisiteOnly: boolean
      hypothetical: boolean
    }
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
  directAlternatives: ReadonlyMap<number, ReadonlyArray<CoverageProof>>
  general: ReadonlyMap<number, CoverageProof>
  prerequisites: ReadonlyMap<number, CoverageProof>
  possibleGeneral: ReadonlyMap<number, CoverageProof>
  possiblePrerequisites: ReadonlyMap<number, CoverageProof>
  hypotheticalGeneral: ReadonlyMap<number, CoverageProof>
  hypotheticalPrerequisites: ReadonlyMap<number, CoverageProof>
  alternativesGeneral: ReadonlyMap<number, ReadonlyArray<CoverageDerivation>>
  alternativesPrerequisites: ReadonlyMap<
    number,
    ReadonlyArray<CoverageDerivation>
  >
}>
export type CourseCoverage = Readonly<{
  status: 'satisfied' | 'unknown' | 'pending'
  proof?: CoverageProof
  hypotheticalProof?: CoverageProof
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
  const hypothetical = new Map<number, CoverageProof>()
  const directAlternatives = new Map<number, Array<CoverageProof>>()
  const hypotheticalProofs = new Set<CoverageProof>()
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
    const proof: CoverageProof = {
      type: 'history',
      courseId: attempt.courseId,
      courseCode:
        index.courses.get(attempt.courseId) ?? `Disciplina ${attempt.courseId}`,
      attemptId: attempt.id,
      ...(attempt.occurrenceId ? { occurrenceId: attempt.occurrenceId } : {}),
      period: attempt.studyPeriod,
    }
    if (attempt.assumption === 'hypothetical') {
      hypotheticalProofs.add(proof)
      if (before && !attempt.studyPeriod) continue
      if (!hypothetical.has(attempt.courseId))
        hypothetical.set(attempt.courseId, proof)
    }
    if (target === direct && attempt.assumption === 'hypothetical') {
      const alternatives = directAlternatives.get(attempt.courseId) ?? []
      alternatives.push(proof)
      directAlternatives.set(attempt.courseId, alternatives)
      continue
    }
    if (!target.has(attempt.courseId)) target.set(attempt.courseId, proof)
    if (target === direct) {
      const alternatives = directAlternatives.get(attempt.courseId) ?? []
      alternatives.push(proof)
      directAlternatives.set(attempt.courseId, alternatives)
    }
  }
  const possible = new Map([...unknown, ...direct])
  const general = propagate(index, direct, false)
  const prerequisites = propagate(index, direct, true)
  const hypotheticalSeeds = new Map([...hypothetical, ...direct])
  const hypotheticalGeneral = hypothetical.size
    ? propagate(index, hypotheticalSeeds, false)
    : general
  const hypotheticalPrerequisites = hypothetical.size
    ? propagate(index, hypotheticalSeeds, true)
    : prerequisites
  const derivations = (restricted: boolean) => {
    const accepted = restricted
      ? hypotheticalPrerequisites
      : hypotheticalGeneral
    const confirmed = restricted ? prerequisites : general
    const alternatives = new Map<number, Array<CoverageDerivation>>()
    for (const [courseId, proofs] of directAlternatives) {
      alternatives.set(
        courseId,
        proofs.map((proof) => ({
          type: 'attempt',
          proof,
          hypothetical: hypotheticalProofs.has(proof),
        })),
      )
    }
    for (const rule of index.rules) {
      if (!restricted && rule.members.some((member) => member.prerequisiteOnly))
        continue
      const memberCourseIds = [
        ...new Set(rule.members.map((member) => member.courseId)),
      ]
      if (
        !accepted.has(rule.target) ||
        memberCourseIds.some((id) => !accepted.has(id))
      )
        continue
      const entries = alternatives.get(rule.target) ?? []
      entries.push({
        type: 'containment',
        memberCourseIds,
        prerequisiteOnly: rule.members.some(
          (member) => member.prerequisiteOnly,
        ),
        hypothetical:
          !confirmed.has(rule.target) ||
          memberCourseIds.some((id) => !confirmed.has(id)),
      })
      alternatives.set(rule.target, entries)
    }
    return alternatives
  }
  return {
    direct,
    directAlternatives,
    general,
    prerequisites,
    possibleGeneral: propagate(index, possible, false),
    possiblePrerequisites: propagate(index, possible, true),
    hypotheticalGeneral,
    hypotheticalPrerequisites,
    alternativesGeneral: derivations(false),
    alternativesPrerequisites: derivations(true),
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
  const hypotheticalProof = (
    purpose === 'general'
      ? result.hypotheticalGeneral
      : result.hypotheticalPrerequisites
  ).get(courseId)
  const proof = confirmed.get(courseId)
  if (proof) return { status: 'satisfied', proof, hypotheticalProof }
  const uncertain = possible.get(courseId)
  return uncertain
    ? { status: 'unknown', proof: uncertain, hypotheticalProof }
    : { status: 'pending', hypotheticalProof }
}
