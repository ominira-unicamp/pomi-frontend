import { isApprovedOccurrence } from '../occurrence/status'
import { coverageForCourse } from '../coverage'
import type { CoveragePeriod, CoverageProof, CoverageResult } from '../coverage'

export type SemesterPrerequisiteItem =
  | Readonly<{
      type: 'course'
      courseId: number
      fulfillment: 'FULL' | 'PARTIAL'
    }>
  | Readonly<{ type: 'authorization' }>
  | Readonly<{ type: 'unknown' }>

export type SemesterPrerequisiteAlternative = Readonly<{
  key: string
  allOf: ReadonlyArray<SemesterPrerequisiteItem>
}>

export type AcademicAttemptForPrerequisite = Readonly<{
  id: number
  courseId: number
  status: string
  approvalAssumption?: 'confirmed' | 'hypothetical'
  grade: number | null
  evaluationMode: 'GRADE_AND_ATTENDANCE' | 'ATTENDANCE' | 'CONCEPT'
  studyPeriod: CoveragePeriod | null
}>

export type PrerequisiteAttemptIndex = ReadonlyMap<
  number,
  ReadonlyArray<AcademicAttemptForPrerequisite>
>

export function preparePrerequisiteAttempts(
  attempts: ReadonlyArray<AcademicAttemptForPrerequisite>,
): PrerequisiteAttemptIndex {
  const index = new Map<number, Array<AcademicAttemptForPrerequisite>>()
  for (const attempt of attempts) {
    const entries = index.get(attempt.courseId) ?? []
    entries.push(attempt)
    index.set(attempt.courseId, entries)
  }
  return index
}

export type SemesterPrerequisiteStatus =
  | 'satisfied'
  | 'pending'
  | 'unknown'
  | 'authorization'

export type SemesterPrerequisiteItemResult = Readonly<{
  courseId?: number
  status: SemesterPrerequisiteStatus
  proof?: CoverageProof
  assumedProof?: CoverageProof
  satisfiedWithAssumptions: boolean
}>

export type SemesterPrerequisiteEvaluation = Readonly<{
  status: SemesterPrerequisiteStatus
  alternatives: ReadonlyArray<ReadonlyArray<SemesterPrerequisiteItemResult>>
  alternativeOutcomes: ReadonlyArray<
    Readonly<{
      key: string
      status: SemesterPrerequisiteStatus
      satisfiedWithAssumptions: boolean
    }>
  >
  satisfiedWithAssumptions: boolean
  dependsOnHypotheses: boolean
}>

const periodOrder = {
  SUMMER: 0,
  FIRST_SEMESTER: 1,
  WINTER: 2,
  SECOND_SEMESTER: 3,
} as const

function position(period: CoveragePeriod) {
  return period.year * 4 + periodOrder[period.yearPeriod]
}

function combineAll(
  items: ReadonlyArray<SemesterPrerequisiteItemResult>,
): SemesterPrerequisiteStatus {
  if (items.some((item) => item.status === 'pending')) return 'pending'
  if (items.some((item) => item.status === 'unknown')) return 'unknown'
  if (items.some((item) => item.status === 'authorization'))
    return 'authorization'
  return 'satisfied'
}

export function evaluateSemesterPrerequisiteAlternatives(input: {
  alternatives: ReadonlyArray<SemesterPrerequisiteAlternative>
  attempts?: ReadonlyArray<AcademicAttemptForPrerequisite>
  attemptIndex?: PrerequisiteAttemptIndex
  period?: CoveragePeriod
  coverage?: CoverageResult
  coverageUnavailable?: boolean
}): SemesterPrerequisiteEvaluation {
  const evaluateItem = (
    item: SemesterPrerequisiteItem,
  ): SemesterPrerequisiteItemResult => {
    if (item.type === 'authorization')
      return { status: 'authorization', satisfiedWithAssumptions: false }
    if (item.type === 'unknown')
      return { status: 'unknown', satisfiedWithAssumptions: false }
    const label: SemesterPrerequisiteItemResult = {
      courseId: item.courseId,
      status: 'pending',
      satisfiedWithAssumptions: false,
    }
    if (
      input.coverage &&
      !input.attempts &&
      !input.attemptIndex &&
      item.fulfillment === 'FULL'
    ) {
      const covered = coverageForCourse(
        input.coverage,
        item.courseId,
        'prerequisite',
      )
      return {
        ...label,
        status: covered.status,
        proof: covered.proof,
        assumedProof: covered.hypotheticalProof,
        satisfiedWithAssumptions:
          covered.status === 'satisfied' || Boolean(covered.hypotheticalProof),
      }
    }
    if ((!input.attempts && !input.attemptIndex) || !input.period)
      return { ...label, status: 'unknown' }
    const covered = input.coverage
      ? coverageForCourse(input.coverage, item.courseId, 'prerequisite')
      : undefined
    let uncertain =
      input.coverageUnavailable === true || covered?.status === 'unknown'
    let assumedProof = covered?.hypotheticalProof
    const attempts = input.attemptIndex
      ? (input.attemptIndex.get(item.courseId) ?? [])
      : (input.attempts ?? [])
    for (const attempt of attempts) {
      if (attempt.courseId !== item.courseId) continue
      const approved = isApprovedOccurrence(attempt.status)
      const partial =
        item.fulfillment === 'PARTIAL' && attempt.status === 'FAILED_BY_GRADE'
      const qualifies =
        approved || (partial && attempt.grade !== null && attempt.grade >= 3)
      if (!qualifies) {
        if (partial && attempt.grade === null) uncertain = true
        continue
      }
      if (attempt.approvalAssumption === 'hypothetical') {
        if (
          attempt.studyPeriod &&
          position(attempt.studyPeriod) < position(input.period)
        )
          assumedProof ??= {
            type: 'history',
            courseId: item.courseId,
            courseCode: `Disciplina ${item.courseId}`,
            attemptId: attempt.id,
            period: attempt.studyPeriod,
          }
        continue
      }
      if (!attempt.studyPeriod) uncertain = true
      else if (position(attempt.studyPeriod) < position(input.period))
        return {
          ...label,
          status: 'satisfied',
          satisfiedWithAssumptions: true,
          proof: {
            type: 'history',
            courseId: item.courseId,
            courseCode: `Disciplina ${item.courseId}`,
            attemptId: attempt.id,
            period: attempt.studyPeriod,
          },
        }
    }
    if (covered?.status === 'satisfied')
      return {
        ...label,
        status: 'satisfied',
        proof: covered.proof,
        satisfiedWithAssumptions: true,
      }
    return {
      ...label,
      status: uncertain ? 'unknown' : 'pending',
      proof: covered?.proof,
      assumedProof,
      satisfiedWithAssumptions: Boolean(assumedProof),
    }
  }
  const alternatives = input.alternatives.map((alternative) =>
    alternative.allOf.map(evaluateItem),
  )
  const states = alternatives.map(combineAll)
  const alternativeOutcomes = alternatives.map((items, index) => ({
    key: input.alternatives[index].key,
    status: states[index],
    satisfiedWithAssumptions: items.every(
      (item) => item.satisfiedWithAssumptions,
    ),
  }))
  const satisfiedWithAssumptions = alternativeOutcomes.some(
    (alternative) => alternative.satisfiedWithAssumptions,
  )
  return {
    status: states.includes('satisfied')
      ? 'satisfied'
      : states.includes('authorization')
        ? 'authorization'
        : states.includes('unknown')
          ? 'unknown'
          : 'pending',
    alternatives,
    alternativeOutcomes,
    satisfiedWithAssumptions,
    dependsOnHypotheses:
      !states.includes('satisfied') && satisfiedWithAssumptions,
  }
}
