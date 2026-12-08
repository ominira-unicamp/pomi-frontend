import {
  calculateElectiveCreditsBalances,
  courseMatchesSelector,
} from '../curriculum/electiveCredits'
import {
  calculateAcademicCoverage,
  createCoverageIndex,
} from '../academic-coverage'
import type {
  CoverageCourse,
  CoveragePeriod,
  CoverageProof,
} from '../academic-coverage'
import type {
  Course,
  CourseId,
  CurriculumBlocks,
} from '../curriculum/curriculumPlanner'

export type Metric = Readonly<{
  value: number | null
  numerator: number
  denominator: number | null
  status: 'calculated' | 'incomplete' | 'unavailable' | 'notApplicable'
  reasons: ReadonlyArray<string>
}>
export type AcademicOccurrence = Readonly<{
  id: string
  courseId: CourseId
  status: string
  evaluationMode: 'GRADE_AND_ATTENDANCE' | 'ATTENDANCE' | 'CONCEPT'
  grade: number | null
  credits: number | null
  origin: 'REGULAR' | 'PROFICIENCY' | 'CREDIT_TRANSFER' | 'UNKNOWN'
  isFromOtherAdmission: boolean
  period: CoveragePeriod | null
  extensionHours: number | null
}>
export type SimulationCourse = Readonly<{
  courseId: CourseId
  status?: string
  grade?: number | null
}>
export type SimulationPeriod = Readonly<{
  id: string
  label: string
  period?: CoveragePeriod
  academicSemester?: number
  courses: ReadonlyArray<SimulationCourse>
}>
export type IntegralizationInput = Readonly<{
  courses: ReadonlyArray<Course>
  blocks: CurriculumBlocks
  electiveLabels?: ReadonlyArray<string>
  totalCredits: number | null
  maximumSemesters?: number | null
  extensionHoursRequired: number | null
  extensionHoursEstimated?: boolean
  extensionApplicable: boolean
  completeSelection: boolean
  occurrences: ReadonlyArray<AcademicOccurrence>
  coverageCourses?: ReadonlyArray<CoverageCourse>
  courseDetails: ReadonlyArray<
    Readonly<{
      courseId: CourseId
      evaluationMode: AcademicOccurrence['evaluationMode'] | null
      extensionHours: number | null
    }>
  >
  historyAvailable: boolean
  coverageAvailable: boolean
  expectedCredits?: ReadonlyArray<number>
  effectivelyAttendedPeriods?: number | null
  attendedPeriodsEstimated?: boolean
}>
export type IntegralizationResult = Readonly<{
  cr: Metric
  cp: Metric
  cpex: Metric
  cpe: Metric
  earnedCredits: number
  remainingCredits: number | null
  mandatory: ReadonlyArray<
    Readonly<{
      courseId: CourseId | null
      code: string
      satisfied: boolean
      proof?: CoverageProof
    }>
  >
  electives: ReadonlyArray<
    Readonly<{
      requirementIndex: number
      label: string
      courseIds: ReadonlyArray<CourseId>
      allocatedCredits: number
      usefulCredits: number
      excessCredits: number
      requiredCredits: number
      remainingCredits: number
    }>
  >
  extensionHours: number
  issues: ReadonlyArray<string>
  complete: boolean
  unusedApprovals: ReadonlyArray<
    Readonly<{ courseId: CourseId; reason: string }>
  >
}>
export type IntegralizationProjection = Readonly<{
  current: IntegralizationResult
  enrollment: IntegralizationResult
  periods: ReadonlyArray<
    Readonly<{
      id: string
      label: string
      before: IntegralizationResult
      after: IntegralizationResult
    }>
  >
}>
const approved = new Set([
  'APPROVED',
  'APPROVED_BY_ATTENDANCE',
  'APPROVED_BY_PROFICIENCY',
  'SUFFICIENT',
])
const numeric = new Set(['APPROVED', 'FAILED_BY_GRADE'])
export function isApprovedOccurrence(status: string) {
  return approved.has(status)
}
function metric(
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
export function evaluateIntegralization(
  input: IntegralizationInput,
): IntegralizationResult {
  const courses = new Map(input.courses.map((course) => [course.id, course]))
  const issues: Array<string> = []
  const modes = new Map(
    input.courseDetails.map((item) => [item.courseId, item.evaluationMode]),
  )
  const missingEvaluation = [
    ...new Set(
      input.occurrences
        .filter((item) => item.id.includes(':') && !modes.get(item.courseId))
        .map((item) => courses.get(item.courseId)?.code),
    ),
  ]
  if (missingEvaluation.length)
    issues.push(
      `Forma de avaliação não informada no catálogo para ${missingEvaluation.filter(Boolean).join(', ') || 'uma disciplina simulada'}. A simulação considera aprovação por nota e frequência.`,
    )
  if (!input.historyAvailable) issues.push('Histórico indisponível.')
  if (!input.completeSelection)
    issues.push('Selecione a modalidade e a língua exigidas pelo currículo.')
  if (!input.coverageAvailable)
    issues.push(
      'Continências indisponíveis; somente aprovações diretas foram avaliadas.',
    )
  const historical = input.occurrences.filter(
    (item) => item.status !== 'ENROLLED' && item.status !== 'DROPPED',
  )
  const passed = historical.filter((item) => approved.has(item.status))
  const passedIds = new Set(passed.map((item) => item.courseId))
  const coverage = input.coverageCourses
    ? calculateAcademicCoverage(
        createCoverageIndex(input.coverageCourses),
        passed.map((item, index) => ({
          id: index + 1,
          courseId: Number(item.courseId),
          approved: true,
          studyPeriod: item.period,
        })),
      )
    : undefined
  const mandatoryIds = new Set<CourseId>()
  const mandatory: Array<IntegralizationResult['mandatory'][number]> = []
  let mandatoryCredits = 0
  for (const requirement of input.blocks.mandatory) {
    if (requirement.selector.type !== 'specificCourse') {
      issues.push(
        'Requisito obrigatório sem disciplina individual identificada.',
      )
      mandatory.push({
        courseId: null,
        code: 'Requisito não resolvido',
        satisfied: false,
      })
      continue
    }
    const id = requirement.selector.courseId
    if (mandatoryIds.has(id)) continue
    mandatoryIds.add(id)
    const course = courses.get(id)
    const proof = coverage?.general.get(Number(id))
    const satisfied = passedIds.has(id) || Boolean(proof)
    mandatory.push({
      courseId: id,
      code: course?.code ?? String(id),
      satisfied,
      proof,
    })
    if (!course)
      issues.push(
        'Uma disciplina obrigatória não foi encontrada nos dados carregados; seus créditos não puderam ser verificados.',
      )
    else if (satisfied) mandatoryCredits += course.credits
  }
  const proofSourceIds = new Set<CourseId>()
  const proofTargets = new Map<CourseId, CourseId>()
  function consume(proof: CoverageProof, target: CourseId) {
    if (proof.type === 'history') {
      const source = String(proof.courseId) as CourseId
      const previous = proofTargets.get(source)
      if (previous && previous !== target)
        issues.push(
          'Uma continência atende mais de uma obrigatória com a mesma ocorrência; confira o aproveitamento com a DAC.',
        )
      proofTargets.set(source, target)
      proofSourceIds.add(source)
    } else proof.members.forEach((member) => consume(member, target))
  }
  for (const item of mandatory)
    if (item.proof && item.courseId) consume(item.proof, item.courseId)
  const requiredCredits =
    [...mandatoryIds].reduce(
      (sum, id) => sum + (courses.get(id)?.credits ?? 0),
      0,
    ) +
    input.blocks.electives.reduce(
      (sum, block) => sum + block.requiredCredits,
      0,
    )
  if (input.totalCredits != null && requiredCredits !== input.totalCredits)
    issues.push(
      'A soma dos requisitos disponíveis difere do total de créditos do currículo.',
    )
  const available = [...passedIds]
    .filter((id) => !mandatoryIds.has(id) && !proofSourceIds.has(id))
    .flatMap((id) => {
      const course = courses.get(id)
      if (!course) {
        issues.push(
          'Uma disciplina aprovada não foi encontrada nos dados carregados e ficou fora da distribuição de créditos eletivos.',
        )
        return []
      }
      return [course]
    })
  const balances = calculateElectiveCreditsBalances(available, {
    mandatory: [],
    electives: input.blocks.electives,
  })
  const electives = balances.map((balance) => ({
    requirementIndex: input.blocks.electives.indexOf(balance.requirement),
    label:
      input.electiveLabels?.[
        input.blocks.electives.indexOf(balance.requirement)
      ] ??
      `Bloco eletivo ${input.blocks.electives.indexOf(balance.requirement) + 1}`,
    courseIds: balance.eligibleCourseIds,
    allocatedCredits: balance.earnedCredits,
    usefulCredits: Math.min(balance.requiredCredits, balance.earnedCredits),
    excessCredits: Math.max(0, balance.earnedCredits - balance.requiredCredits),
    requiredCredits: balance.requiredCredits,
    remainingCredits: balance.remainingCredits,
  }))
  const assigned = new Set([
    ...mandatoryIds,
    ...proofSourceIds,
    ...electives.flatMap((block) => block.courseIds),
  ])
  const unusedApprovals = available
    .filter((course) => !assigned.has(course.id))
    .map((course) => ({
      courseId: course.id,
      reason: input.blocks.electives.some((block) =>
        block.eligibleCourses.some((selector) =>
          courseMatchesSelector(course, selector),
        ),
      )
        ? 'Não utilizada: os créditos já foram atendidos por outra alocação.'
        : 'Extracurricular neste currículo.',
    }))
  const earnedCredits =
    mandatoryCredits +
    electives.reduce((sum, block) => sum + block.usefulCredits, 0)
  const crIssues: Array<string> = []
  let weightedGrade = 0
  let gradedCredits = 0
  for (const item of historical) {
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
  if (!input.historyAvailable) crIssues.push('Histórico indisponível.')
  let cr = metric(weightedGrade, gradedCredits * 100, [...new Set(crIssues)])
  const uniqueExtension = new Map<CourseId, number | null>()
  for (const item of [...passed].sort(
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
  const extensionIssues = !input.historyAvailable
    ? ['Histórico indisponível.']
    : []
  if ([...uniqueExtension.values()].some((value) => value === null))
    extensionIssues.push(
      'Horas de extensão de disciplinas aprovadas não informadas.',
    )
  let cpex: Metric = input.extensionApplicable
    ? metric(extensionHours, input.extensionHoursRequired, extensionIssues)
    : {
        value: null,
        numerator: 0,
        denominator: null,
        status: 'notApplicable',
        reasons: [],
      }
  const periods = input.effectivelyAttendedPeriods
  const expected = input.expectedCredits
  const cpe =
    periods != null && expected?.length
      ? metric(
          periods > expected.length && input.totalCredits != null
            ? input.totalCredits
            : expected.slice(0, periods).reduce((sum, value) => sum + value, 0),
          input.totalCredits,
        )
      : metric(0, null, [
          'Proposta oficial ou períodos efetivamente cursados não informados.',
        ])
  let cp = metric(earnedCredits, input.totalCredits, [...new Set(issues)])
  if (!input.historyAvailable) {
    cp = { ...cp, value: null, status: 'unavailable' }
    cr = { ...cr, value: null, status: 'unavailable' }
    if (input.extensionApplicable)
      cpex = { ...cpex, value: null, status: 'unavailable' }
  }
  return {
    cr,
    cp,
    cpex,
    cpe,
    earnedCredits,
    remainingCredits:
      input.totalCredits === null
        ? null
        : Math.max(0, input.totalCredits - earnedCredits),
    mandatory,
    electives,
    unusedApprovals,
    extensionHours,
    issues: [...new Set(issues)],
    complete:
      cp.status === 'calculated' &&
      cp.value === 1 &&
      mandatory.every((item) => item.satisfied) &&
      electives.every((item) => item.remainingCredits === 0) &&
      (!input.extensionApplicable ||
        (cpex.status === 'calculated' && cpex.value === 1)),
  }
}
export function projectIntegralization(
  input: IntegralizationInput,
  periods: ReadonlyArray<SimulationPeriod>,
  replaceEnrollmentPeriod?: CoveragePeriod,
): IntegralizationProjection {
  const current = evaluateIntegralization(input)
  const details = new Map(
    input.courseDetails.map((item) => [item.courseId, item]),
  )
  const courses = new Map(input.courses.map((item) => [item.id, item]))
  function hypothetical(
    item: SimulationCourse,
    id: string,
    period: CoveragePeriod | null,
  ): AcademicOccurrence {
    const detail = details.get(item.courseId)
    const mode = detail?.evaluationMode ?? 'GRADE_AND_ATTENDANCE'
    return {
      id,
      courseId: item.courseId,
      status:
        item.status ??
        (mode === 'CONCEPT'
          ? 'SUFFICIENT'
          : mode === 'ATTENDANCE'
            ? 'APPROVED_BY_ATTENDANCE'
            : 'APPROVED'),
      evaluationMode: mode,
      grade: item.grade ?? null,
      credits: courses.get(item.courseId)?.credits ?? null,
      origin: 'REGULAR',
      isFromOtherAdmission: false,
      period,
      extensionHours: detail?.extensionHours ?? null,
    }
  }
  const enrolled = input.occurrences.filter(
    (item) => item.status === 'ENROLLED',
  )
  const enrollment = evaluateIntegralization({
    ...input,
    occurrences: [
      ...input.occurrences.filter((item) => item.status !== 'ENROLLED'),
      ...enrolled.map((item) => ({
        ...item,
        ...hypothetical({ courseId: item.courseId }, item.id, item.period),
      })),
    ],
  })
  const periodNumber = (period: CoveragePeriod) =>
    period.year * 4 +
    ['SUMMER', 'FIRST_SEMESTER', 'WINTER', 'SECOND_SEMESTER'].indexOf(
      period.yearPeriod,
    )
  const first =
    replaceEnrollmentPeriod ?? periods.find((item) => item.period)?.period
  let occurrences = input.occurrences.filter(
    (item) => item.status !== 'ENROLLED',
  )
  for (const item of enrolled) {
    if (
      replaceEnrollmentPeriod &&
      item.period &&
      periodNumber(item.period) === periodNumber(replaceEnrollmentPeriod)
    )
      continue
    if (first && item.period && periodNumber(item.period) < periodNumber(first))
      occurrences = [
        ...occurrences,
        hypothetical({ courseId: item.courseId }, item.id, item.period),
      ]
  }
  const projected = periods.map((period) => {
    const before = evaluateIntegralization({
      ...input,
      occurrences,
      effectivelyAttendedPeriods:
        period.academicSemester == null
          ? input.effectivelyAttendedPeriods
          : period.academicSemester - 1,
    })
    const passed = new Set(
      occurrences
        .filter((item) => approved.has(item.status))
        .map((item) => item.courseId),
    )
    const unique = new Map(period.courses.map((item) => [item.courseId, item]))
    const additional = [...unique.values()]
      .filter((item) => !passed.has(item.courseId))
      .map((item) =>
        hypothetical(
          item,
          `${period.id}:${item.courseId}`,
          period.period ?? null,
        ),
      )
    occurrences = [...occurrences, ...additional]
    return {
      id: period.id,
      label: period.label,
      before,
      after: evaluateIntegralization({
        ...input,
        occurrences,
        effectivelyAttendedPeriods:
          period.academicSemester ?? input.effectivelyAttendedPeriods,
      }),
    }
  })
  return { current, enrollment, periods: projected }
}
export function courseContributes(course: Course, input: IntegralizationInput) {
  return [...input.blocks.mandatory, ...input.blocks.electives].some(
    (requirement) =>
      requirement.type === 'course'
        ? courseMatchesSelector(course, requirement.selector)
        : requirement.eligibleCourses.some((selector) =>
            courseMatchesSelector(course, selector),
          ),
  )
}
