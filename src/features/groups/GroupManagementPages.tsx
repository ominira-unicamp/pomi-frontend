import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'

import { invalidateCommunityVisibility } from './interactionQueries'
import { groupApi } from './data/groupApi'
import { ProfileEditor } from './GroupProfileEditor'
import { useGroupManagement } from './GroupManagementLayout'
import { canOrganizeEvents } from './groupNavigation'
import {
  eventTime,
  statusLabel,
  useManagedEvents,
} from './eventManagementQueries'
import {
  hasPendingInvitation,
  useManagedInvitations,
} from './peopleManagementQueries'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { ErrorState } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'

const allowed = {
  profile: ['GROUP_EDIT', 'GROUP_TAG_MANAGE'],
  people: ['MEMBER_MANAGE', 'ROLE_MANAGE'],
  access: ['ROLE_MANAGE'],
  events: ['EVENT_CREATE', 'EVENT_EDIT', 'EVENT_PUBLISH'],
} as const

type Section = keyof typeof allowed
function Denied({ section }: { section: Section }) {
  const { own } = useGroupManagement()
  return own.permissions.some((permission) =>
    (allowed[section] as ReadonlyArray<string>).includes(permission),
  ) ? null : (
    <ErrorState
      title="Acesso insuficiente"
      description="Você não tem permissão para esta tarefa neste grupo."
    />
  )
}

export function GroupManagementHome() {
  const { group, own } = useGroupManagement()
  const events = useManagedEvents()
  const invitations = useManagedInvitations()
  const now = Date.now()
  const upcoming = (events.query.data ?? [])
    .filter(
      (event) =>
        event.status === 'DRAFT' ||
        (event.status === 'PUBLISHED' && eventTime(event, now).order === 0),
    )
    .sort((a, b) => eventTime(a, now).time - eventTime(b, now).time)
    .slice(0, 3)
  const pendingInvitations = (invitations.data ?? []).filter(
    hasPendingInvitation,
  )
  const links = [
    {
      label: 'Eventos',
      description: 'Consulte e organize os eventos do grupo.',
      to: '/grupos/$groupId/gerenciar/eventos',
      enabled: canOrganizeEvents(own.permissions),
    },
    {
      label: 'Pessoas',
      description: 'Consulte integrantes e convites.',
      to: '/grupos/$groupId/gerenciar/pessoas',
      enabled:
        own.permissions.includes('MEMBER_MANAGE') ||
        own.permissions.includes('ROLE_MANAGE'),
    },
    {
      label: 'Funções e acessos',
      description: 'Gerencie funções administrativas.',
      to: '/grupos/$groupId/gerenciar/acessos',
      enabled: own.permissions.includes('ROLE_MANAGE'),
    },
    {
      label: 'Configurações',
      description: 'Edite as informações públicas do grupo.',
      to: '/grupos/$groupId/gerenciar/perfil',
      enabled:
        own.permissions.includes('GROUP_EDIT') ||
        own.permissions.includes('GROUP_TAG_MANAGE'),
    },
  ] as const
  return (
    <section className="space-y-5">
      <h2 className="text-2xl font-extrabold">Visão geral</h2>
      <div className="flex flex-wrap gap-3">
        {own.permissions.includes('EVENT_CREATE') && (
          <Link
            to="/grupos/$groupId/gerenciar/eventos/novo"
            params={{ groupId: String(group.id) }}
            className="pomi-focus font-bold text-primary hover:underline"
          >
            Novo evento
          </Link>
        )}
        {own.permissions.includes('MEMBER_MANAGE') && (
          <Link
            to="/grupos/$groupId/gerenciar/pessoas/convidar"
            params={{ groupId: String(group.id) }}
            className="pomi-focus font-bold text-primary hover:underline"
          >
            Convidar pessoa
          </Link>
        )}
      </div>
      {events.allowed && (
        <section className="space-y-2 border-t border-border pt-4">
          <h3 className="text-lg font-extrabold">
            Próximos eventos e rascunhos
          </h3>
          {events.query.isPending ? (
            <p role="status">Carregando eventos...</p>
          ) : events.query.isError ? (
            <p role="alert">Não foi possível carregar os eventos.</p>
          ) : upcoming.length ? (
            <ul className="space-y-2">
              {upcoming.map((event) => (
                <li key={event.id}>
                  <Link
                    to="/grupos/$groupId/gerenciar/eventos/$eventId"
                    params={{
                      groupId: String(group.id),
                      eventId: String(event.id),
                    }}
                    className="pomi-focus font-bold text-primary hover:underline"
                  >
                    {event.name}
                  </Link>
                  <span className="ml-2 text-sm text-muted-foreground">
                    {statusLabel[event.status]}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Nenhum evento próximo ou rascunho.
            </p>
          )}
        </section>
      )}
      {own.permissions.includes('MEMBER_MANAGE') && (
        <section className="space-y-2 border-t border-border pt-4">
          <h3 className="text-lg font-extrabold">Convites pendentes</h3>
          {invitations.isPending ? (
            <p role="status">Carregando convites...</p>
          ) : invitations.isError ? (
            <p role="alert">Não foi possível carregar os convites.</p>
          ) : pendingInvitations.length ? (
            <Link
              to="/grupos/$groupId/gerenciar/pessoas"
              params={{ groupId: String(group.id) }}
              search={{ view: 'invitations' }}
              className="pomi-focus text-sm font-bold text-primary hover:underline"
            >
              {pendingInvitations.length}{' '}
              {pendingInvitations.length === 1
                ? 'convite pendente'
                : 'convites pendentes'}
            </Link>
          ) : (
            <p className="text-sm text-muted-foreground">
              Nenhum convite pendente.
            </p>
          )}
        </section>
      )}
      <ul className="divide-y divide-border border-y border-border">
        {links
          .filter((item) => item.enabled)
          .map((item) => (
            <li key={item.to} className="py-4">
              <Link
                to={item.to}
                params={{ groupId: String(group.id) }}
                className="pomi-focus font-bold text-primary hover:underline"
              >
                {item.label}
              </Link>
              <p className="mt-1 text-sm text-muted-foreground">
                {item.description}
              </p>
            </li>
          ))}
      </ul>
    </section>
  )
}

export function GroupProfileManagementPage() {
  const { group, own, userId, refresh } = useGroupManagement()
  const client = useQueryClient()
  const auth = useOptionalAuth()
  const navigate = useNavigate()
  const archive = useMutation({
    mutationFn: () => groupApi.archive(userId, group.id, auth.getAccessToken),
    onSuccess: async () => {
      await invalidateCommunityVisibility(client, { groupId: group.id })
      refresh()
      void navigate({ to: '/meus-grupos' })
    },
  })
  if (
    !own.permissions.includes('GROUP_EDIT') &&
    !own.permissions.includes('GROUP_TAG_MANAGE')
  )
    return <Denied section="profile" />
  return (
    <section className="space-y-10">
      <div>
        <h2 className="text-2xl font-extrabold">Configurações</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          O que você salvar aqui aparece no perfil público do grupo.
        </p>
      </div>
      <ProfileEditor
        group={group}
        userId={userId}
        permissions={own.permissions}
        refresh={refresh}
      />
      {own.permissions.includes('GROUP_EDIT') && (
        <section className="border-t border-border pt-8">
          <h3 className="text-lg font-extrabold">Arquivar grupo</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            O grupo, seus membros públicos e eventos deixarão de aparecer nas
            consultas públicas. Não há restauração disponível.
          </p>
          <Button
            variant="outline"
            className="mt-4"
            disabled={archive.isPending}
            onClick={() => {
              if (
                window.confirm(
                  `Arquivar ${group.name}? Esta ação não pode ser desfeita pela interface.`,
                )
              )
                archive.mutate()
            }}
          >
            Arquivar grupo
          </Button>
          {archive.isError && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              Não foi possível arquivar o grupo.
            </p>
          )}
        </section>
      )}
    </section>
  )
}
