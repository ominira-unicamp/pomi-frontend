import type { SemesterPlanningVisibility } from '@/features/semester-planner/data/semesterPlanningApi'
import { Button } from '@/components/ui/button'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'

const visibilityOptions: ReadonlyArray<{
  value: SemesterPlanningVisibility
  label: string
  description: string
}> = [
  {
    value: 'PRIVATE',
    label: 'Privado',
    description: 'Somente você pode visualizar este planejamento.',
  },
  {
    value: 'FRIENDS',
    label: 'Amigos',
    description: 'Apenas seus amigos podem visualizar este planejamento.',
  },
  {
    value: 'PUBLIC',
    label: 'Público',
    description:
      'Qualquer pessoa com o link pode visualizar este planejamento.',
  },
]

export function PlanningVisibilityDialog({
  open,
  value,
  isSaving,
  onOpenChange,
  onValueChange,
  onSave,
  shareUrl,
  savedVisibility,
  error,
}: {
  open: boolean
  value: SemesterPlanningVisibility
  isSaving: boolean
  onOpenChange: (open: boolean) => void
  onValueChange: (value: SemesterPlanningVisibility) => void
  onSave: () => void
  shareUrl?: string
  savedVisibility?: SemesterPlanningVisibility
  error?: string
}) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => {
        if (!isSaving) onOpenChange(next)
      }}
      title="Configurar publicidade"
      description="Escolha quem poderá visualizar este planejamento de semestre."
      footer={
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            disabled={isSaving}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button disabled={isSaving} onClick={onSave}>
            {isSaving ? 'Salvando…' : 'Salvar publicidade'}
          </Button>
        </div>
      }
    >
      <div className="grid gap-2" role="radiogroup" aria-label="Publicidade">
        {visibilityOptions.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            className={`pomi-focus rounded-md border-2 p-3 text-left transition-colors ${
              value === option.value
                ? 'border-primary bg-primary/10'
                : 'border-border hover:bg-muted'
            }`}
            disabled={isSaving}
            onClick={() => onValueChange(option.value)}
          >
            <span className="block font-black">{option.label}</span>
            <span className="mt-1 block text-sm text-muted-foreground">
              {option.description}
            </span>
          </button>
        ))}
      </div>
      {shareUrl && savedVisibility !== 'PRIVATE' && (
        <div className="mt-4 space-y-2">
          <p className="text-sm text-muted-foreground">
            {savedVisibility === 'FRIENDS'
              ? 'Este link exige acesso por uma conta amiga. '
              : 'Este link permite visualizar o planejamento. '}
            Alterações de visibilidade precisam ser salvas.
          </p>
          <label className="block text-sm font-bold">
            Link do planejamento
            <input
              readOnly
              className="pomi-focus mt-1 w-full rounded-md border border-border bg-background p-2 text-sm font-normal"
              value={shareUrl}
              onFocus={(event) => event.target.select()}
            />
          </label>
        </div>
      )}
      {shareUrl && savedVisibility === 'PRIVATE' && (
        <p className="mt-4 text-sm text-muted-foreground">
          O planejamento está privado. Salve outra visibilidade para
          disponibilizar o link.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </ResponsiveDialog>
  )
}
