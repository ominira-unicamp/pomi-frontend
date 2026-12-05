import { useState, useSyncExternalStore } from 'react'
import { useBlocker, useNavigate } from '@tanstack/react-router'
import type { SemesterSessionRegistry } from '../application/semesterSessionRegistry'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { Button } from '@/components/ui/button'

export function SemesterSessionsGuard({
  registry,
  planningId,
}: {
  registry: SemesterSessionRegistry
  planningId: string
}) {
  const navigate = useNavigate()
  useSyncExternalStore(registry.subscribe, registry.getVersion)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const blocker = useBlocker({
    shouldBlockFn: ({ next }) => {
      const match = /^\/planejamentos-de-semestre\/(\d+)\/?$/.exec(
        next.pathname,
      )
      return (
        registry.hasPending() && !(match && registry.allows(Number(match[1])))
      )
    },
    enableBeforeUnload: () => registry.hasPending(),
    withResolver: true,
  })
  const pending = registry
    .getEntries()
    .filter(({ session }) => session.hasPending())
  return (
    <>
      {pending
        .filter(({ id }) => String(id) !== planningId)
        .map(({ id, session }) => {
          const state = session.getState()
          const name = state.snapshot?.document.name ?? state.confirmed.name
          return (
            <div
              key={id}
              role={state.saveStatus === 'error' ? 'alert' : 'status'}
              className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-5 pt-2 text-sm"
            >
              <span>
                {state.saveStatus === 'error'
                  ? `Não foi possível salvar “${name}”. As alterações foram mantidas.`
                  : `Salvando “${name}”…`}
              </span>
              {state.saveStatus === 'error' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void session.flush()}
                >
                  Tentar salvar
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  void navigate({
                    to: '/planejamentos-de-semestre/$planejamentoId',
                    params: { planejamentoId: String(id) },
                    resetScroll: false,
                  })
                }
              >
                Abrir {name}
              </Button>
            </div>
          )
        })}
      <ResponsiveDialog
        open={blocker.status === 'blocked'}
        onOpenChange={(open) => {
          if (!open && !saving) blocker.reset?.()
        }}
        title="Alterações não salvas"
        description="Há alterações pendentes em seus planejamentos. Salve todas antes de sair."
      >
        {failed && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            Não foi possível salvar todos os planejamentos. Suas alterações
            foram mantidas.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={saving}
            onClick={() => blocker.reset?.()}
          >
            Continuar editando
          </Button>
          <Button
            disabled={saving}
            onClick={() => {
              setSaving(true)
              setFailed(false)
              void registry
                .flushAll()
                .then((ok) => {
                  if (ok) blocker.proceed?.()
                  else setFailed(true)
                })
                .catch(() => setFailed(true))
                .finally(() => setSaving(false))
            }}
          >
            Salvar todas e sair
          </Button>
        </div>
      </ResponsiveDialog>
    </>
  )
}
