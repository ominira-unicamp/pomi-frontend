import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'

export function HomeResource({
  query,
  label,
  children,
}: {
  query: {
    isPending: boolean
    isError: boolean
    data: unknown
    refetch: () => unknown
  }
  label: string
  children: ReactNode
}) {
  if (query.isPending && query.data === undefined)
    return (
      <p role="status" className="py-3 text-sm text-muted-foreground">
        Carregando {label}…
      </p>
    )
  return (
    <>
      {query.isError && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 py-2 text-sm text-muted-foreground"
        >
          <span>
            {query.data === undefined
              ? `Não foi possível carregar ${label}.`
              : `Não foi possível atualizar ${label}. Os dados anteriores foram mantidos.`}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void query.refetch()}
          >
            Tentar novamente
          </Button>
        </div>
      )}
      {query.data !== undefined && children}
    </>
  )
}
