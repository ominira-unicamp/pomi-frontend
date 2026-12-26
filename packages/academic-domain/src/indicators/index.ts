export type Metric = Readonly<{
  value: number | null
  numerator: number
  denominator: number | null
  status: 'calculated' | 'incomplete' | 'unavailable' | 'notApplicable'
  reasons: ReadonlyArray<string>
}>

export function calculateCp(input: {
  mandatoryCredits: number
  electiveUsefulCredits: number
  requiredCredits: number | null
  limitations?: ReadonlyArray<string>
}): Metric {
  return metric(
    input.mandatoryCredits + input.electiveUsefulCredits,
    input.requiredCredits,
    input.limitations,
  )
}

export function calculateCpex(input: {
  extensionHours: number
  requiredHours: number | null
  applicable: boolean
  limitations?: ReadonlyArray<string>
}): Metric {
  return input.applicable
    ? metric(input.extensionHours, input.requiredHours, input.limitations)
    : {
        value: null,
        numerator: 0,
        denominator: null,
        status: 'notApplicable',
        reasons: [],
      }
}
export function metric(
  numerator: number,
  denominator: number | null,
  reasons: ReadonlyArray<string> = [],
  clamp = true,
): Metric {
  const available = denominator !== null && denominator > 0
  return {
    value: available
      ? clamp
        ? Math.min(1, numerator / denominator)
        : numerator / denominator
      : null,
    numerator,
    denominator,
    status: !available
      ? 'unavailable'
      : reasons.length
        ? 'incomplete'
        : 'calculated',
    reasons,
  }
}
type GradeOccurrence = Readonly<{
  courseId: string
  status: string
  evaluationMode: string
  origin: string
  isFromOtherAdmission: boolean
  grade: number | null
}>

const numeric = new Set(['APPROVED', 'FAILED_BY_GRADE'])

export function calculateCr(
  occurrences: ReadonlyArray<GradeOccurrence>,
  courses: ReadonlyMap<string, Readonly<{ credits: number }>>,
): Metric {
  const crIssues: Array<string> = []
  let weightedGrade = 0
  let gradedCredits = 0
  for (const item of occurrences) {
    if (
      item.evaluationMode !== 'GRADE_AND_ATTENDANCE' ||
      !numeric.has(item.status) ||
      item.origin === 'CREDIT_TRANSFER' ||
      item.origin === 'PROFICIENCY' ||
      item.isFromOtherAdmission
    )
      continue
    if (item.origin === 'UNKNOWN')
      crIssues.push('Origem de ocorrência não informada.')
    const credits = courses.get(item.courseId)?.credits
    if (item.grade === null || credits == null) {
      crIssues.push('Nota ou créditos da disciplina não informados.')
      continue
    }
    if (
      !Number.isFinite(item.grade) ||
      item.grade < 0 ||
      item.grade > 10 ||
      (item.status === 'APPROVED' && item.grade < 5) ||
      (item.status === 'FAILED_BY_GRADE' && item.grade >= 5)
    ) {
      crIssues.push('Nota incompatível com o resultado da ocorrência.')
      continue
    }
    weightedGrade += Math.round(item.grade * 10) * credits
    gradedCredits += credits
  }

  return metric(weightedGrade, gradedCredits * 100, [...new Set(crIssues)])
}

export function calculateExtensionHours(
  approvedOccurrences: ReadonlyArray<
    Readonly<{
      id: string
      courseId: string
      period: {
        year: number
        yearPeriod: 'SUMMER' | 'FIRST_SEMESTER' | 'WINTER' | 'SECOND_SEMESTER'
      } | null
      extensionHours: number | null
    }>
  >,
) {
  const uniqueExtension = new Map<string, number | null>()
  for (const item of [...approvedOccurrences].sort(
    (a, b) =>
      (a.period
        ? a.period.year * 4 +
          ['SUMMER', 'FIRST_SEMESTER', 'WINTER', 'SECOND_SEMESTER'].indexOf(
            a.period.yearPeriod,
          )
        : Number.MAX_SAFE_INTEGER) -
        (b.period
          ? b.period.year * 4 +
            ['SUMMER', 'FIRST_SEMESTER', 'WINTER', 'SECOND_SEMESTER'].indexOf(
              b.period.yearPeriod,
            )
          : Number.MAX_SAFE_INTEGER) || a.id.localeCompare(b.id),
  )) {
    const previous = uniqueExtension.get(item.courseId)
    if (!uniqueExtension.has(item.courseId) || previous === null)
      uniqueExtension.set(item.courseId, item.extensionHours)
  }
  const extensionHours = [...uniqueExtension.values()].reduce<number>(
    (sum, value) => sum + (value ?? 0),
    0,
  )
  return {
    extensionHours,
    missingHours: [...uniqueExtension.values()].some((value) => value === null),
  }
}

export function calculateCpe(input: {
  effectivelyAttendedPeriods?: number | null
  expectedCredits?: ReadonlyArray<number>
  totalCredits: number | null
}): Metric {
  const periods = input.effectivelyAttendedPeriods
  const expected = input.expectedCredits
  return periods != null && expected?.length
    ? metric(
        periods > expected.length && input.totalCredits != null
          ? input.totalCredits
          : expected.slice(0, periods).reduce((sum, value) => sum + value, 0),
        input.totalCredits,
      )
    : metric(0, null, [
        'Proposta oficial ou períodos efetivamente cursados não informados.',
      ])
}
