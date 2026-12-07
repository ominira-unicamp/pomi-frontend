import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { CurriculumPlanningExample } from '@/features/curriculum-planner'
import { SemesterPlanningExample } from '@/features/semester-planner'

export function PlanningCreationCard({
  kind,
}: {
  kind: 'curriculum' | 'semester'
}) {
  const curriculum = kind === 'curriculum'
  const action = curriculum ? 'Criar currículo' : 'Criar horário'
  return (
    <Link
      to={
        curriculum
          ? '/planejamentos-de-curriculo/novo'
          : '/planejamentos-de-semestre/novo'
      }
      aria-label={action}
      className="pomi-focus flex h-full min-w-0 flex-col gap-3 rounded-md border-2 border-strong-border bg-card p-4 shadow-[5px_5px_0_color-mix(in_srgb,var(--primary)_28%,transparent)] transition-colors hover:bg-accent"
    >
      <span className="text-xs text-muted-foreground">Exemplo ilustrativo</span>
      {curriculum ? <CurriculumPlanningExample /> : <SemesterPlanningExample />}
      <span className="font-bold">
        Planejamento de {curriculum ? 'graduação' : 'semestre'}
      </span>
      <span className="flex-1 text-sm text-muted-foreground">
        {curriculum
          ? 'Distribua disciplinas entre semestres e consulte os requisitos curriculares.'
          : 'Compare turmas oferecidas, monte alternativas e identifique conflitos de horário.'}
      </span>
      <span className="inline-flex min-h-9 items-center justify-between font-semibold text-primary">
        {action} <ChevronRight className="size-4" aria-hidden="true" />
      </span>
    </Link>
  )
}
