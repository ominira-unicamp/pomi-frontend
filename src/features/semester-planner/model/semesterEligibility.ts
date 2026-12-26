import { assumePriorEnrollmentApprovals } from '@pomi/planner-domain/semester'
import { evaluateSemesterPrerequisiteAlternatives } from '@pomi/academic-domain/prerequisite/semester'
import type {
  PrerequisiteAttemptIndex,
  SemesterPrerequisiteEvaluation,
} from '@pomi/academic-domain/prerequisite/semester'
import type {
  CoverageProof,
  CoverageResult,
} from '@pomi/academic-domain/coverage'
import type { CoursePrerequisiteRule } from '@pomi/academic-domain/prerequisite/rules'
import type { SemesterClass, StudyPeriod } from '@pomi/planner-domain/semester'
import type { StudentCourseAttempt } from '@/academic-record/data/studentApi'

type PrerequisiteAttempt = Omit<StudentCourseAttempt, 'studyPeriod'> & {
  studyPeriod: StudentCourseAttempt['studyPeriod'] | null
}

export type RequirementStatus =
  | 'satisfied'
  | 'pending'
  | 'unknown'
  | 'authorization'
export type RequirementResult = Readonly<{
  label: string
  status: RequirementStatus
  proof?: CoverageProof
  assumedProof?: CoverageProof
  satisfiedWithAssumptions?: boolean
}>
export type PrerequisiteResult = Readonly<{
  status: RequirementStatus
  label: string
  retry?: () => Promise<void>
  alternatives: ReadonlyArray<ReadonlyArray<RequirementResult>>
  alternativeOutcomes?: SemesterPrerequisiteEvaluation['alternativeOutcomes']
  satisfiedWithAssumptions?: boolean
  dependsOnHypotheses?: boolean
}>
export type ReservationResult = Readonly<{
  status: 'matched' | 'mismatch' | 'empty' | 'unknown'
  label: string
}>

export function evaluateSemesterPrerequisites({
  rule,
  found,
  attempts,
  attemptIndex,
  period,
  courseLabels,
  coverage,
  coverageUnavailable = false,
}: {
  rule?: CoursePrerequisiteRule
  found: boolean
  attempts?: ReadonlyArray<PrerequisiteAttempt>
  attemptIndex?: PrerequisiteAttemptIndex
  period?: StudyPeriod
  coverage?: CoverageResult
  coverageUnavailable?: boolean
  courseLabels: ReadonlyMap<number, string>
}): PrerequisiteResult {
  const unknown = (label: string): PrerequisiteResult => ({
    status: 'unknown',
    label,
    alternatives: [],
  })
  if (!found) return unknown('Disciplina não encontrada no catálogo do aluno')
  if (!rule || rule.alternatives.length === 0)
    return {
      status: 'satisfied',
      label: 'Sem pré-requisitos',
      alternatives: [],
    }
  const evaluation = evaluateSemesterPrerequisiteAlternatives({
    alternatives: rule.alternatives.map((alternative) => ({
      key: alternative.key,
      allOf: alternative.allOf.map(({ target }) =>
        target.type === 'course'
          ? {
              type: 'course' as const,
              courseId: Number(target.courseId),
              fulfillment: target.fulfillment,
            }
          : target.type === 'special' &&
              target.requirementType === 'AUTHORIZATION'
            ? { type: 'authorization' as const }
            : { type: 'unknown' as const },
      ),
    })),
    attempts,
    attemptIndex,
    period,
    coverage,
    coverageUnavailable,
  })
  const itemLabels = rule.alternatives.map((alternative) =>
    alternative.allOf.map(({ target }) => {
      if (target.type === 'special')
        return target.requirementType === 'AUTHORIZATION'
          ? 'AA200 · Depende de autorização'
          : `Coeficiente de progressão ≥ ${target.value / 100} · Não foi possível verificar`
      if (target.type === 'unresolvedCourse')
        return 'Disciplina não identificada'
      const id = Number(target.courseId)
      return `${courseLabels.get(id) ?? `Disciplina ${id}`}${target.fulfillment === 'PARTIAL' ? ' · requisito parcial' : ''}`
    }),
  )
  const alternatives = evaluation.alternatives.map((items, alternativeIndex) =>
    items.map((item, itemIndex) => ({
      ...item,
      label: itemLabels[alternativeIndex][itemIndex],
    })),
  )
  const status = evaluation.status
  const labels: Record<RequirementStatus, string> = {
    satisfied: 'Pré-requisitos atendidos pelo histórico',
    pending: 'Pré-requisitos pendentes no histórico',
    unknown: 'Pré-requisitos: não foi possível verificar',
    authorization: 'Depende de autorização',
  }
  return {
    status,
    label: labels[status],
    alternatives,
    alternativeOutcomes: evaluation.alternativeOutcomes,
    satisfiedWithAssumptions: evaluation.satisfiedWithAssumptions,
    dependsOnHypotheses: evaluation.dependsOnHypotheses,
  }
}

export function prerequisiteDependsOnPriorEnrollment(
  input: Parameters<typeof evaluateSemesterPrerequisites>[0],
  result: PrerequisiteResult,
) {
  if (result.status !== 'pending' || !input.attempts || !input.period)
    return false
  const assumed = assumePriorEnrollmentApprovals(input.attempts, input.period)
  if (assumed === input.attempts) return false
  return (
    evaluateSemesterPrerequisites({
      ...input,
      attempts: assumed,
      attemptIndex: undefined,
    }).satisfiedWithAssumptions === true
  )
}

export function evaluateSemesterReservations(
  reservations: SemesterClass['reservationPrograms'],
  programId?: number | null,
): ReservationResult {
  if (!reservations)
    return { status: 'unknown', label: 'Reservas indisponíveis' }
  if (reservations.length === 0)
    return { status: 'empty', label: 'Nenhuma reserva informada' }
  if (programId == null)
    return {
      status: 'unknown',
      label: 'Defina seu curso para comparar as reservas',
    }
  return reservations.some((program) => program.id === programId)
    ? { status: 'matched', label: 'Reserva contempla seu curso' }
    : {
        status: 'mismatch',
        label: 'Seu curso não consta nas reservas informadas',
      }
}
