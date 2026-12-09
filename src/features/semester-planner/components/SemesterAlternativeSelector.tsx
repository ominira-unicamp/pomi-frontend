import { useEffect, useState } from 'react'
import { Check, ChevronDown, LoaderCircle } from 'lucide-react'
import type { useSemesterAlternatives } from '../hooks/useSemesterAlternatives'
import { Button } from '@/components/ui/button'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function SemesterAlternativeSelector({
  name,
  activePlanId,
  alternatives,
  transitioning,
  error,
  transition,
  loading,
  failed,
  onRetry,
  duplicating,
  setDuplicating,
}: ReturnType<typeof useSemesterAlternatives> & {
  name: string
  activePlanId: number
  loading: boolean
  failed: boolean
  onRetry: () => void
  duplicating: boolean
  setDuplicating: (open: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const [copyName, setCopyName] = useState('')
  useEffect(() => {
    if (duplicating) setCopyName(`Cópia de ${name}`)
  }, [duplicating])
  function setDuplicateOpen(next: boolean) {
    if (next) setCopyName(`Cópia de ${name}`)
    setDuplicating(next)
  }
  return (
    <>
      <DropdownMenu
        open={open}
        onOpenChange={(next) => {
          if (!transitioning) setOpen(next)
        }}
      >
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={transitioning}
            className="pomi-focus inline-flex max-w-full items-center gap-2 rounded-sm text-left font-inherit hover:text-primary"
            aria-label={name}
            aria-busy={transitioning}
          >
            <span className="min-w-0 break-words">{name}</span>
            {transitioning && (
              <LoaderCircle
                className="size-4 shrink-0 animate-spin"
                aria-hidden="true"
              />
            )}
            <ChevronDown className="size-5 shrink-0" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="max-h-[min(70dvh,32rem)] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto"
        >
          {transitioning && (
            <p role="status" className="px-2 py-2 text-sm">
              Salvando e abrindo alternativa…
            </p>
          )}
          {error && (
            <p role="alert" className="px-2 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          {loading && (
            <p role="status" className="px-2 py-2 text-sm">
              Carregando alternativas…
            </p>
          )}
          {failed && (
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault()
                onRetry()
              }}
            >
              Tentar carregar novamente
            </DropdownMenuItem>
          )}
          {alternatives.map((plan) => {
            const current = plan.id === activePlanId
            return (
              <DropdownMenuItem
                key={plan.id}
                disabled={transitioning || current}
                aria-current={current ? 'true' : undefined}
                className="items-start"
                onSelect={(event) => {
                  event.preventDefault()
                  void transition(plan.id)
                }}
              >
                <span className="min-w-0 flex-1 break-words">
                  {current ? name : plan.name}
                </span>
                {current && <Check aria-hidden="true" />}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      <ResponsiveDialog
        open={duplicating}
        onOpenChange={(next) => {
          if (!transitioning) setDuplicateOpen(next)
        }}
        title="Duplicar alternativa atual"
        description="A cópia terá as turmas e a configuração do guia atuais. Será criada como um planejamento privado e independente."
      >
        {transitioning && (
          <p role="status" className="mb-3 text-sm">
            Salvando e abrindo alternativa…
          </p>
        )}
        {error && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void transition({ name: copyName })
          }}
          className="space-y-4"
        >
          <label className="grid gap-2 text-sm font-semibold">
            Nome da alternativa
            <input
              required
              className="h-10 min-w-0 rounded-md border-2 border-border bg-background px-3"
              value={copyName}
              disabled={transitioning}
              onChange={(event) => setCopyName(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={transitioning || !copyName.trim()}>
              Criar e abrir alternativa
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={transitioning}
              onClick={() => setDuplicating(false)}
            >
              Cancelar
            </Button>
          </div>
        </form>
      </ResponsiveDialog>
    </>
  )
}
