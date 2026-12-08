import { Pencil } from 'lucide-react'
import type { CurriculumPlannerStaticData } from '@pomi/planner-domain/curriculum'
import type { StudentProfile } from '@/academic-record/data/studentApi'
import { Button } from '@/components/ui/button'

export function AcademicProfileSummary({
  profile,
  data,
  loading,
  onEdit,
  editDisabled,
}: {
  profile?: StudentProfile
  data?: CurriculumPlannerStaticData
  loading: boolean
  onEdit: () => void
  editDisabled?: boolean
}) {
  const program = data?.catalogPrograms.find(
    (item) =>
      Number(item.catalog.id) === profile?.catalogId &&
      Number(item.program.id) === profile.programId,
  )
  const variant = program?.variants.find(
    (item) => item.specializationId === profile?.specializationId,
  )
  return (
    <section
      className="w-full rounded-lg border border-border bg-card p-3 sm:max-w-80"
      aria-label="Vínculo acadêmico"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold">
            {program
              ? `${program.program.code} — ${program.program.name}`
              : loading
                ? 'Carregando vínculo acadêmico'
                : profile
                  ? 'Defina seu curso e ingresso'
                  : 'Sem vínculo acadêmico'}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {program
              ? `Catálogo ${program.catalog.year}`
              : profile?.catalogId
                ? 'Catálogo salvo indisponível para consulta'
                : 'Catálogo não informado'}{' '}
            ·{' '}
            {profile?.entryYear
              ? `Ingresso ${profile.entryYear}`
              : 'Ingresso não informado'}
            {variant?.name && variant.name !== program?.program.name
              ? ` · ${variant.code} — ${variant.name}`
              : ''}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0"
          aria-label="Editar vínculo acadêmico"
          title="Editar vínculo acadêmico"
          onClick={onEdit}
          disabled={loading || editDisabled}
        >
          <Pencil />
        </Button>
      </div>
      {!profile && !loading && (
        <p className="mt-3 text-sm text-muted-foreground">
          Você pode registrar disciplinas, histórico e faltas sem vínculo
          acadêmico.
        </p>
      )}
    </section>
  )
}
