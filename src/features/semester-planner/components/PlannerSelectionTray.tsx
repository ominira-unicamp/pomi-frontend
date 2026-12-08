import { AlertTriangle, BookOpen, Clock3, GraduationCap } from 'lucide-react'
import {
  groupSelectedConflicts,
  groupSelectedMeetings,
  selectedEnrollmentIssues,
} from '../model/selectedClassPresentation'
import type { ReactNode } from 'react'
import type {
  ClassMeeting,
  SemesterClass,
  SemesterCourse,
} from '@pomi/planner-domain/semester'

import type {
  DetailedScheduleConflict,
  SemesterPlannerSummary,
} from '@/features/semester-planner/model/semesterPlannerView'
import type { SelectionEligibility } from '../model/selectedClassPresentation'
import { formatPlanningDuration } from '@/features/semester-planner/model/semesterPlannerView'
import { SelectedClassesPanel } from '@/features/semester-planner/components/SelectedClassesPanel'
import { Button } from '@/components/ui/button'

export function PlannerSelectionTray({
  summary,
  integralization,
  conflicts,
  selectedClasses,
  coursesById,
  meetings,
  eligibility,
  onOpen,
  onShowAlternatives,
  onRemove,
}: {
  integralization?: ReactNode | ((hasImpediments: boolean) => ReactNode)
  summary: SemesterPlannerSummary
  conflicts: ReadonlyArray<DetailedScheduleConflict>
  selectedClasses: ReadonlyArray<SemesterClass>
  coursesById: ReadonlyMap<number, SemesterCourse>
  meetings: ReadonlyArray<ClassMeeting>
  eligibility?: SelectionEligibility
  onOpen: (classId: number) => void
  onShowAlternatives: (courseId: number) => void
  onRemove: (classId: number) => void
}) {
  const pairs = groupSelectedConflicts(conflicts)
  const issues = selectedEnrollmentIssues(selectedClasses, eligibility)
  const hasImpediments = issues.blocked > 0 || pairs.length > 0
  const hasIssues =
    hasImpediments ||
    issues.conditional > 0 ||
    issues.authorization > 0 ||
    issues.reservations > 0 ||
    issues.unknown > 0
  const issueIndicators = [
    {
      value: issues.blocked,
      label:
        issues.blocked === 1
          ? 'turma com pré-requisito não cumprido'
          : 'turmas com pré-requisitos não cumpridos',
      tone: 'text-destructive',
    },
    {
      value: pairs.length,
      label:
        pairs.length === 1
          ? 'par de turmas em conflito'
          : 'pares de turmas em conflito',
      tone: 'text-destructive',
    },
    {
      value: issues.reservations,
      label:
        issues.reservations === 1
          ? 'turma com restrição de reserva'
          : 'turmas com restrições de reserva',
      tone: 'text-warning',
    },
    {
      value: issues.conditional,
      label:
        issues.conditional === 1
          ? 'turma depende de aprovação anterior'
          : 'turmas dependem de aprovação anterior',
      tone: 'text-warning',
    },
    {
      value: issues.authorization,
      label:
        issues.authorization === 1
          ? 'turma depende de autorização'
          : 'turmas dependem de autorização',
      tone: 'text-warning',
    },
    {
      value: issues.unknown,
      label:
        issues.unknown === 1
          ? 'turma com pré-requisitos não verificados'
          : 'turmas com pré-requisitos não verificados',
      tone: 'text-muted-foreground',
    },
  ].filter((item) => item.value > 0)
  return (
    <section className="mt-5 space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="flex items-center gap-2 text-base font-extrabold">
          <BookOpen className="size-4" aria-hidden="true" />
          Minhas turmas ({selectedClasses.length})
        </h2>
        <SummaryItems summary={{ ...summary, conflicts: pairs.length }} />
      </header>
      {typeof integralization === 'function'
        ? integralization(hasImpediments)
        : integralization}
      {hasIssues && (
        <section
          className="space-y-2 border-y border-border py-2"
          aria-label="Viabilidade da matrícula"
        >
          <h3 className="text-sm font-bold">Viabilidade da matrícula</h3>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-x-5 gap-y-2">
            {issueIndicators.map((item) => (
              <div
                key={item.label}
                className="flex min-w-0 items-baseline gap-2"
              >
                <dt className="order-2 min-w-0 text-xs text-muted-foreground">
                  {item.label}
                </dt>
                <dd
                  className={`order-1 shrink-0 text-xl font-extrabold tabular-nums ${item.tone}`}
                >
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
          {pairs.length > 0 && (
            <div className="space-y-2 pt-1">
              <h4 className="text-xs font-bold">Conflitos de horário</h4>
              {pairs.map((pair) => (
                <div
                  key={pair.key}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-3 gap-y-1 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-destructive">
                      {pair.classItem.courseCode} · Turma {pair.classItem.code}{' '}
                      × {pair.conflictingClass.courseCode} · Turma{' '}
                      {pair.conflictingClass.code}
                    </p>
                    {groupSelectedMeetings(pair.occurrences).map((meeting) => (
                      <p key={meeting.key} className="text-muted-foreground">
                        {meeting.days} · {meeting.start}–{meeting.end}
                      </p>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="min-h-9 self-end"
                    onClick={() => onShowAlternatives(pair.classItem.courseId)}
                  >
                    Ver alternativas
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      <SelectedClassesPanel
        selectedClasses={selectedClasses}
        coursesById={coursesById}
        meetings={meetings}
        eligibility={eligibility}
        conflicts={pairs}
        onOpen={onOpen}
        onShowAlternatives={onShowAlternatives}
        onRemove={onRemove}
      />
    </section>
  )
}

function SummaryItems({ summary }: { summary: SemesterPlannerSummary }) {
  const items = [
    [GraduationCap, summary.credits, 'créditos'],
    [Clock3, formatPlanningDuration(summary.weeklyMinutes), 'semanais'],
    [
      AlertTriangle,
      summary.conflicts,
      summary.conflicts === 1 ? 'par em conflito' : 'pares em conflito',
    ],
  ] as const
  return (
    <span className="flex flex-wrap items-center gap-3 sm:gap-5">
      {items.map(
        ([Icon, value, label], index) =>
          (index !== 2 || summary.conflicts > 0) && (
            <span
              key={label}
              className={`inline-flex items-center gap-1 text-xs ${index === 2 && summary.conflicts > 0 ? 'text-destructive' : ''}`}
            >
              <Icon className="size-4" aria-hidden="true" />
              <strong>{value}</strong>
              <span
                className={
                  index === 2 && summary.conflicts > 0
                    ? undefined
                    : 'text-muted-foreground'
                }
              >
                {label}
              </span>
            </span>
          ),
      )}
    </span>
  )
}
