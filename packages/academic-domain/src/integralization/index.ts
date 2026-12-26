import {
  calculateCp,
  calculateCpe,
  calculateCpex,
  calculateCr,
  calculateExtensionHours,
} from '@pomi/academic-domain/indicators'
import {
  calculateAcademicCoverage,
  createCoverageIndex,
} from '@pomi/academic-domain/coverage'
import { isApprovedOccurrence } from '../occurrence/status'
import {
  calculateElectiveCreditsBalances,
  courseMatchesSelector,
} from '../curriculum/electiveCredits'
import type { AcademicOccurrenceStatus } from '../occurrence/status'
import type { Metric } from '@pomi/academic-domain/indicators'
import type {
  CoverageCourse,
  CoverageIndex,
  CoveragePeriod,
  CoverageProof,
} from '@pomi/academic-domain/coverage'
import type {
  Course,
  CourseId,
  CurriculumBlocks,
  ElectiveCreditsRequirement,
} from '../curriculum/model'

export type { Metric } from '@pomi/academic-domain/indicators'
export type AcademicOccurrence = Readonly<{
  id: string
  courseId: CourseId
  status: AcademicOccurrenceStatus
  approvalAssumption?: 'confirmed' | 'hypothetical'
  evaluationMode: 'GRADE_AND_ATTENDANCE' | 'ATTENDANCE' | 'CONCEPT'
  grade: number | null
  credits: number | null
  origin: 'REGULAR' | 'PROFICIENCY' | 'CREDIT_TRANSFER' | 'UNKNOWN'
  isFromOtherAdmission: boolean
  period: CoveragePeriod | null
  extensionHours: number | null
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
  coverageIndex?: CoverageIndex
  electiveEligibility?: ReadonlyMap<
    ElectiveCreditsRequirement,
    ReadonlySet<CourseId>
  >
  courseDetails: ReadonlyArray<
    Readonly<{
      courseId: CourseId
      evaluationMode: AcademicOccurrence['evaluationMode'] | null
      extensionHours: number | null
    }>
  >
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
      dependsOnHypotheses?: boolean
      proof?: CoverageProof
    }>
  >
  electives: ReadonlyArray<
    Readonly<{
      requirementIndex: number
      label: string
      courseIds: ReadonlyArray<CourseId>
      contributions: ReadonlyArray<
        Readonly<{
          courseId: CourseId
          occurrenceId: string
          allocatedCredits: number
          usefulCredits: number
          hypothetical: boolean
        }>
      >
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
export { isApprovedOccurrence } from '../occurrence/status'
export function evaluateIntegralization(
  input: IntegralizationInput,
): IntegralizationResult {
  if (
    input.occurrences.some(
      (item) =>
        item.approvalAssumption === 'hypothetical' &&
        !isApprovedOccurrence(item.status),
    )
  )
    throw new Error(
      'Uma hipótese de aprovação exige um resultado de aprovação.',
    )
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
  if (!input.completeSelection)
    issues.push('Selecione a modalidade e a língua exigidas pelo currículo.')
  const historical = input.occurrences.filter(
    (item) => item.status !== 'ENROLLED' && item.status !== 'DROPPED',
  )
  const passed = historical.filter((item) => isApprovedOccurrence(item.status))
  const approvalByCourse = new Map<CourseId, AcademicOccurrence>()
  for (const occurrence of [...passed].sort(
    (left, right) =>
      Number(left.approvalAssumption === 'hypothetical') -
        Number(right.approvalAssumption === 'hypothetical') ||
      left.id.localeCompare(right.id),
  )) {
    if (!approvalByCourse.has(occurrence.courseId))
      approvalByCourse.set(occurrence.courseId, occurrence)
  }
  const passedIds = new Set(passed.map((item) => item.courseId))
  const coverageIndex =
    input.coverageIndex ??
    (input.coverageCourses
      ? createCoverageIndex(input.coverageCourses)
      : undefined)
  const coverage = coverageIndex
    ? calculateAcademicCoverage(
        coverageIndex,
        passed.map((item, index) => ({
          id: index + 1,
          occurrenceId: item.id,
          courseId: Number(item.courseId),
          approved: true,
          assumption: item.approvalAssumption ?? 'confirmed',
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
    const confirmedProof = coverage?.general.get(Number(id))
    const proof =
      confirmedProof ?? coverage?.hypotheticalGeneral.get(Number(id))
    const satisfied = passedIds.has(id) || Boolean(proof)
    const confirmedDirect = passed.some(
      (item) =>
        item.courseId === id && item.approvalAssumption !== 'hypothetical',
    )
    mandatory.push({
      courseId: id,
      code: course?.code ?? String(id),
      satisfied,
      dependsOnHypotheses: satisfied && !confirmedProof && !confirmedDirect,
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
  const balances = calculateElectiveCreditsBalances(
    available,
    {
      mandatory: [],
      electives: input.blocks.electives,
    },
    input.electiveEligibility,
  )
  const electives = balances.map((balance) => {
    let remainingUseful = balance.requiredCredits
    const contributions = balance.allocatedCourseIds.map((courseId) => {
      const occurrence = approvalByCourse.get(courseId)!
      const allocatedCredits = courses.get(courseId)!.credits
      const usefulCredits = Math.min(remainingUseful, allocatedCredits)
      remainingUseful -= usefulCredits
      return {
        courseId,
        occurrenceId: occurrence.id,
        allocatedCredits,
        usefulCredits,
        hypothetical: occurrence.approvalAssumption === 'hypothetical',
      }
    })
    return {
      requirementIndex: input.blocks.electives.findIndex(
        (requirement) => requirement === balance.requirement,
      ),
      label:
        input.electiveLabels?.[
          input.blocks.electives.findIndex(
            (requirement) => requirement === balance.requirement,
          )
        ] ??
        `Bloco eletivo ${input.blocks.electives.findIndex((requirement) => requirement === balance.requirement) + 1}`,
      courseIds: balance.allocatedCourseIds,
      contributions,
      allocatedCredits: balance.earnedCredits,
      usefulCredits: Math.min(balance.requiredCredits, balance.earnedCredits),
      excessCredits: Math.max(
        0,
        balance.earnedCredits - balance.requiredCredits,
      ),
      requiredCredits: balance.requiredCredits,
      remainingCredits: balance.remainingCredits,
    }
  })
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
  const cr = calculateCr(historical, courses)
  const { extensionHours, missingHours } = calculateExtensionHours(passed)
  const extensionIssues: Array<string> = []
  if (missingHours)
    extensionIssues.push(
      'Horas de extensão de disciplinas aprovadas não informadas.',
    )
  const cpex = calculateCpex({
    extensionHours,
    requiredHours: input.extensionHoursRequired,
    applicable: input.extensionApplicable,
    limitations: extensionIssues,
  })
  const cpe = calculateCpe(input)
  const cp = calculateCp({
    mandatoryCredits,
    electiveUsefulCredits: earnedCredits - mandatoryCredits,
    requiredCredits: input.totalCredits,
    limitations: [...new Set(issues)],
  })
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
