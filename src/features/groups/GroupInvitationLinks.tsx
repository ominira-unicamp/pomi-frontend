import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { groupApi } from './data/groupApi'
import { useGroupManagement } from './GroupManagementLayout'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { Button, buttonVariants } from '@/components/ui/button'
import { ErrorState, LoadingState } from '@/components/PageLayout'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'

const availabilityLabels: Record<string, string> = {
  ACTIVE: 'Disponível',
  REVOKED: 'Revogado',
  EXPIRED: 'Expirado',
  EXHAUSTED: 'Limite atingido',
  CREATOR_UNAVAILABLE: 'Criador sem acesso',
  POSITION_UNAVAILABLE: 'Cargo indisponível',
  ROLE_UNAVAILABLE: 'Função alterada ou removida',
  GROUP_UNAVAILABLE: 'Grupo indisponível',
}
export function GroupInvitationLinks() {
  const { group, userId } = useGroupManagement()
  const auth = useOptionalAuth()
  const client = useQueryClient()
  const [page, setPage] = useState(1)
  const [confirmId, setConfirmId] = useState<number>()
  const prefix = [
    'private',
    auth.sessionSubject,
    'user',
    userId,
    'groups',
    group.id,
    'invitation-links',
  ]
  const links = useQuery({
    queryKey: [...prefix, page],
    queryFn: () =>
      groupApi.invitationLinks(userId, group.id, page, auth.getAccessToken),
    retry: false,
  })
  const revoke = useMutation({
    mutationFn: (id: number) =>
      groupApi.revokeInvitationLink(userId, group.id, id, auth.getAccessToken),
    onSuccess: async () => {
      setConfirmId(undefined)
      await client.invalidateQueries({ queryKey: prefix })
    },
  })
  return (
    <section className="space-y-4 border-t border-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-extrabold">Links de convite</h3>
        <Link
          to="/grupos/$groupId/gerenciar/pessoas/links/novo"
          params={{ groupId: String(group.id) }}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          Criar link
        </Link>
      </div>
      <p className="text-sm text-muted-foreground">
        O link pode ser compartilhado. Cada pessoa confirma seu ingresso.
        Convites individuais continuam disponíveis acima.
      </p>
      {links.isPending ? (
        <LoadingState label="Carregando links" />
      ) : links.isError ? (
        <ErrorState
          title="Não foi possível carregar os links"
          description="Tente novamente."
          action={{
            label: 'Tentar novamente',
            onClick: () => void links.refetch(),
          }}
        />
      ) : (
        <>
          {links.data.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum link nesta página.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {links.data.data.map((link) => (
                <li key={link.id} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="font-bold">
                      Link #{link.id} · {availabilityLabels[link.availability]}
                    </p>
                    {!link.revokedAt && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          revoke.reset()
                          setConfirmId(link.id)
                        }}
                      >
                        Revogar
                      </Button>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Válido até{' '}
                    {new Date(link.expiresAt).toLocaleString('pt-BR')} ·{' '}
                    {link.useCount}
                    {link.maxUses ? ` de ${link.maxUses}` : ''} ingresso(s)
                  </p>
                  <p className="text-sm">
                    {link.positionPolicy.defaultPosition?.title ??
                      'Sem cargo predefinido'}{' '}
                    · Cargo{' '}
                    {link.positionPolicy.required ? 'obrigatório' : 'opcional'}
                    {link.positionPolicy.allowSelection
                      ? ' · Permite escolher cargo'
                      : ''}
                    {link.positionPolicy.allowCustom
                      ? ' · Permite escrever cargo'
                      : ''}
                  </p>
                  {link.grantsAdministrativeAccess && (
                    <p className="text-sm">
                      Concede acesso administrativo
                      {link.administrativeRoles
                        ? `: ${link.administrativeRoles.map((role) => role.name).join(', ')}`
                        : '.'}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Anterior
            </Button>
            <span className="text-sm">Página {page}</span>
            <Button
              variant="outline"
              size="sm"
              disabled={!links.data.links.next}
              onClick={() => setPage((p) => p + 1)}
            >
              Próxima
            </Button>
          </div>
        </>
      )}
      <ResponsiveDialog
        open={confirmId !== undefined}
        onOpenChange={(open) => {
          if (!open && !revoke.isPending) setConfirmId(undefined)
        }}
        title="Revogar link?"
        description="Novas pessoas não poderão ingressar por este link. Os vínculos e acessos já concedidos permanecem."
      >
        {revoke.isError && (
          <p role="alert" className="text-sm text-destructive">
            Não foi possível revogar. Atualize e tente novamente.
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            disabled={revoke.isPending}
            onClick={() => setConfirmId(undefined)}
          >
            Cancelar
          </Button>
          <Button
            disabled={revoke.isPending}
            onClick={() => {
              if (confirmId) revoke.mutate(confirmId)
            }}
          >
            {revoke.isPending ? 'Revogando…' : 'Revogar link'}
          </Button>
        </div>
      </ResponsiveDialog>
    </section>
  )
}
