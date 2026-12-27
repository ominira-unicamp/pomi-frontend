import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Outlet, useRouterState } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { createContext, useContext, useEffect, useRef, useState } from 'react'

import { groupApi } from './data/groupApi'
import { canOrganizeEvents } from './groupNavigation'
import type { Group, OwnGroupMembership } from '@ominira/pomi-sdk/generated/app'
import { UserIdentityState } from '@/features/identity/UserIdentityState'
import { GroupAvatar } from '@/media/IdentityImages'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { AuthRequiredState } from '@/components/AuthRequiredState'
import {
  ErrorState,
  LoadingState,
  PageContainer,
} from '@/components/PageLayout'
import { useUserContext } from '@/features/identity'

type ManagementContext = {
  group: Group
  own: OwnGroupMembership
  userId: number
  refresh: () => void
  invitationSent: boolean
  markInvitationSent: () => void
  clearInvitationNotice: () => void
}
const context = createContext<ManagementContext | null>(null)

export function useGroupManagement() {
  const value = useContext(context)
  if (!value) throw new Error('A página precisa estar na gestão de um grupo.')
  return value
}

export function GroupManagementLayout({ groupId }: { groupId: number }) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const contentRef = useRef<HTMLDivElement>(null)
  const [invitationNotice, setInvitationNotice] = useState<{
    groupId: number
    userId: number
  }>()
  useEffect(() => {
    contentRef.current?.focus()
  }, [pathname])
  const auth = useOptionalAuth()
  const { userId, userQuery } = useUserContext()
  const queryClient = useQueryClient()
  const group = useQuery({
    queryKey: ['public', 'groups', groupId],
    queryFn: () => groupApi.get(groupId),
    enabled: groupId > 0,
    retry: false,
  })
  const memberships = useQuery({
    queryKey: [
      'private',
      auth.sessionSubject,
      'user',
      userId,
      'groups',
      'memberships',
    ],
    queryFn: () => groupApi.ownMemberships(userId!, auth.getAccessToken),
    enabled: Boolean(userId),
    retry: false,
  })
  const own = memberships.data?.find(
    (item) => item.groupId === groupId && !item.leftAt,
  )
  if (!Number.isSafeInteger(groupId) || groupId <= 0)
    return (
      <PageContainer>
        <ErrorState
          title="Grupo inválido"
          description="Confira o endereço e tente novamente."
        />
      </PageContainer>
    )
  if (!auth.initialized || (auth.isAuthenticated && userQuery.isPending))
    return (
      <PageContainer>
        <LoadingState label="Carregando gestão" />
      </PageContainer>
    )
  if (!auth.isAuthenticated)
    return (
      <PageContainer>
        <AuthRequiredState
          title="Entre para gerenciar"
          description="A gestão exige acesso ao grupo."
          onLogin={() => void auth.login(window.location.href)}
        />
      </PageContainer>
    )
  if (!userId)
    return (
      <PageContainer>
        <UserIdentityState query={userQuery} />
      </PageContainer>
    )
  if (group.isPending || memberships.isPending)
    return (
      <PageContainer>
        <LoadingState label="Carregando gestão" />
      </PageContainer>
    )
  if (group.isError || memberships.isError)
    return (
      <PageContainer>
        <ErrorState
          title="Não foi possível abrir a gestão"
          description="O grupo pode não estar disponível ou houve uma falha de carregamento."
        />
      </PageContainer>
    )
  if (!own || own.permissions.length === 0)
    return (
      <PageContainer>
        <ErrorState
          title="Acesso insuficiente"
          description="Sua participação não permite gerenciar este grupo."
        />
      </PageContainer>
    )

  const value: ManagementContext = {
    group: group.data,
    own,
    userId,
    invitationSent:
      invitationNotice?.groupId === groupId &&
      invitationNotice.userId === userId,
    markInvitationSent: () => setInvitationNotice({ groupId, userId }),
    clearInvitationNotice: () => setInvitationNotice(undefined),
    refresh: () => {
      void queryClient.invalidateQueries({ queryKey: ['public', 'groups'] })
      void queryClient.invalidateQueries({
        queryKey: ['public', 'group-memberships'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['public', 'group-events'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['private', auth.sessionSubject, 'user', userId, 'groups'],
      })
    },
  }
  const links = [
    { label: 'Visão geral', to: '/grupos/$groupId/gerenciar', enabled: true },
    {
      label: 'Eventos',
      to: '/grupos/$groupId/gerenciar/eventos',
      enabled: canOrganizeEvents(own.permissions),
    },
    {
      label: 'Pessoas',
      to: '/grupos/$groupId/gerenciar/pessoas',
      enabled:
        own.permissions.includes('MEMBER_MANAGE') ||
        own.permissions.includes('ROLE_MANAGE'),
    },
    {
      label: 'Funções e acessos',
      to: '/grupos/$groupId/gerenciar/acessos',
      enabled: own.permissions.includes('ROLE_MANAGE'),
    },
    {
      label: 'Configurações',
      to: '/grupos/$groupId/gerenciar/perfil',
      enabled:
        own.permissions.includes('GROUP_EDIT') ||
        own.permissions.includes('GROUP_TAG_MANAGE'),
    },
  ] as const
  return (
    <context.Provider value={value}>
      <PageContainer>
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Gerenciamento do grupo
            </p>
            <h1 className="flex items-center gap-3 text-xl font-extrabold sm:text-2xl">
              <GroupAvatar
                mediaId={group.data.avatarMediaId}
                name={group.data.name}
              />
              {group.data.name}
            </h1>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-bold">
            <Link
              to="/meus-grupos"
              className="pomi-focus inline-flex items-center gap-2 text-muted-foreground hover:text-primary"
            >
              <ArrowLeft aria-hidden="true" className="size-4" /> Meus grupos
            </Link>
            <Link
              to="/grupos/$groupId"
              params={{ groupId: String(groupId) }}
              className="pomi-focus text-primary hover:underline"
            >
              Ver página pública
            </Link>
          </div>
        </header>
        <div className="grid gap-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <nav
            aria-label="Gerenciamento do grupo"
            className="flex min-w-0 flex-wrap gap-5 lg:flex-col"
          >
            <div className="flex flex-wrap gap-2 lg:flex-col">
              {links
                .filter((item) => item.enabled)
                .map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    params={{ groupId: String(groupId) }}
                    activeOptions={{
                      exact: item.to === '/grupos/$groupId/gerenciar',
                    }}
                    activeProps={{
                      'aria-current': 'page',
                      className:
                        'bg-primary text-primary-foreground underline underline-offset-4',
                    }}
                    className="pomi-focus rounded-md border border-border px-3 py-2 text-sm font-bold hover:bg-muted"
                  >
                    {item.label}
                  </Link>
                ))}
            </div>
          </nav>
          <div
            ref={contentRef}
            tabIndex={-1}
            role="region"
            aria-label="Conteúdo do espaço de trabalho"
            className="min-w-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
          >
            <Outlet />
          </div>
        </div>
      </PageContainer>
    </context.Provider>
  )
}
