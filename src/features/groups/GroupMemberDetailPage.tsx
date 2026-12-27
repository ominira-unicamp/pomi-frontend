import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { GroupPositionEditor } from './GroupPositionEditor'
import type { ManagedGroupMembership } from '@ominira/pomi-sdk/generated/app'
import { groupApi } from '@/features/groups/data/groupApi'
import { Failure } from '@/features/groups/EditorFeedback'
import { useGroupManagement } from '@/features/groups/GroupManagementLayout'
import {
  formatEventDate,
  formatGroupDate,
} from '@/features/groups/presentation'
import { PersonAvatar } from '@/media/IdentityImages'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { ErrorState, LoadingState } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import {
  peoplePath,
  useManagedMembers,
} from '@/features/groups/peopleManagementQueries'

function MemberRoleAssignments({ member }: { member: ManagedGroupMembership }) {
  const { group, userId, refresh } = useGroupManagement()
  const auth = useOptionalAuth()
  const roles = useQuery({
    queryKey: [
      'private',
      auth.sessionSubject,
      'user',
      userId,
      'groups',
      group.id,
      'roles',
    ],
    queryFn: () => groupApi.roles(userId, group.id, auth.getAccessToken),
    retry: false,
  })
  const update = useMutation({
    mutationFn: ({ id, assigned }: { id: number; assigned: boolean }) =>
      groupApi.updateMember(
        userId,
        group.id,
        member.id,
        { roles: assigned ? { remove: [id] } : { add: [id] } },
        auth.getAccessToken,
      ),
    onSuccess: refresh,
  })

  if (roles.isPending) return <LoadingState label="Carregando funções" />
  if (roles.isError)
    return (
      <div className="space-y-2">
        <Failure message="Não foi possível carregar as funções." />
        <Button variant="outline" onClick={() => void roles.refetch()}>
          Tentar novamente
        </Button>
      </div>
    )
  if (!roles.data.length)
    return (
      <p className="text-sm text-muted-foreground">
        Nenhuma função cadastrada.
      </p>
    )

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-border rounded-md border border-border">
        {roles.data.map((role) => {
          const assigned = member.roles.some((item) => item.id === role.id)
          return (
            <li
              key={role.id}
              className="flex flex-wrap items-center justify-between gap-2 p-4"
            >
              <div>
                <p className="font-bold">{role.name}</p>
                <p className="text-sm text-muted-foreground">
                  {role.permissions.length}{' '}
                  {role.permissions.length === 1 ? 'permissão' : 'permissões'}
                </p>
              </div>
              <Button
                size="sm"
                variant={assigned ? 'outline' : 'default'}
                disabled={update.isPending}
                onClick={() => {
                  if (
                    assigned &&
                    !window.confirm(
                      `Retirar ${role.name} de ${member.studentName}?`,
                    )
                  )
                    return
                  update.mutate({ id: role.id, assigned })
                }}
              >
                {assigned ? 'Remover função' : 'Atribuir função'}
              </Button>
            </li>
          )
        })}
      </ul>
      {update.isSuccess && <p role="status">Funções atualizadas.</p>}
      {update.isError && (
        <Failure message="Não foi possível alterar as funções. A última pessoa capaz de gerenciar acessos precisa manter essa capacidade." />
      )}
    </div>
  )
}

export function GroupMemberDetailPage({
  membershipId,
}: {
  membershipId: number
}) {
  const { group, own, userId, refresh } = useGroupManagement()
  const auth = useOptionalAuth()
  const { query, allowed } = useManagedMembers()
  const member = query.data?.find((item) => item.id === membershipId)
  const canManage =
    own.permissions.includes('MEMBER_MANAGE') &&
    Boolean(member && !member.leftAt)
  const update = useMutation({
    mutationFn: (body: Parameters<typeof groupApi.updateMember>[3]) =>
      groupApi.updateMember(
        userId,
        group.id,
        membershipId,
        body,
        auth.getAccessToken,
      ),
    onSuccess: refresh,
  })
  if (!allowed)
    return (
      <ErrorState
        title="Acesso insuficiente"
        description="Você não pode consultar este vínculo."
      />
    )
  if (query.isPending) return <LoadingState label="Carregando vínculo" />
  if (query.isError || !member)
    return (
      <ErrorState
        title="Vínculo indisponível"
        description="Confira o endereço ou sua permissão."
      />
    )
  return (
    <section className="max-w-3xl space-y-7">
      <Link
        to={peoplePath}
        params={{ groupId: String(group.id) }}
        className="pomi-focus text-sm font-bold text-primary hover:underline"
      >
        ← Pessoas
      </Link>
      <div>
        <h2 className="flex items-center gap-3 text-2xl font-extrabold">
          <PersonAvatar
            mediaId={member.avatarMediaId}
            name={member.studentName}
          />
          {member.studentName}
        </h2>
        <p className="text-sm text-muted-foreground">
          {member.leftAt
            ? `Vínculo encerrado em ${formatGroupDate(member.leftAt)}`
            : `Participa desde ${formatGroupDate(member.joinedAt)}`}{' '}
          · {member.isPublic ? 'Participação pública' : 'Participação privada'}
        </p>
      </div>
      {canManage ? (
        <GroupPositionEditor
          userId={userId}
          groupId={group.id}
          membershipId={member.id}
          managed
        />
      ) : (
        <section className="space-y-3">
          <h3 className="text-lg font-extrabold">Cargos públicos</h3>
          {member.positions.length ? (
            <ul className="space-y-2">
              {member.positions.map((position) => (
                <li
                  key={position.id}
                  className="rounded-md border border-border p-4"
                >
                  <p className="font-bold">{position.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {position.startedAt
                      ? formatEventDate(position.startedAt)
                      : 'Início não informado'}{' '}
                    ·{' '}
                    {position.endedAt
                      ? formatEventDate(position.endedAt)
                      : 'Fim não informado'}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Nenhum cargo público informado.
            </p>
          )}
        </section>
      )}
      <section className="border-t border-border pt-6">
        <h3 className="text-lg font-extrabold">Funções de gestão</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Funções concedem permissões; cargos públicos não concedem acesso.
        </p>
        <p className="mt-2 text-sm">
          {member.roles.map((role) => role.name).join(', ') ||
            'Nenhuma função atribuída'}
        </p>
        {own.permissions.includes('ROLE_MANAGE') && !member.leftAt && (
          <div className="mt-3">
            <MemberRoleAssignments member={member} />
          </div>
        )}
      </section>
      {canManage && (
        <section className="border-t border-border pt-6">
          <h3 className="text-lg font-extrabold">Encerrar vínculo</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            A pessoa deixará de fazer parte do grupo. Cargos e funções atuais
            deixarão de valer. Esta operação não é uma edição de cargo.
          </p>
          <Button
            className="mt-3"
            variant="outline"
            disabled={update.isPending}
            onClick={() => {
              if (
                window.confirm(
                  `Encerrar o vínculo de ${member.studentName} com ${group.name}?`,
                )
              )
                update.mutate({ leave: true })
            }}
          >
            {member.id === own.id ? 'Sair do grupo' : 'Encerrar vínculo'}
          </Button>
        </section>
      )}
      {update.isSuccess && <p role="status">Vínculo atualizado.</p>}
      {update.isError && (
        <Failure message="Não foi possível atualizar o vínculo. A última pessoa capaz de gerenciar acessos não pode perder essa capacidade." />
      )}
    </section>
  )
}
