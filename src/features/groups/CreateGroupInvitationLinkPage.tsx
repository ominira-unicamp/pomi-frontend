import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useBlocker } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { groupApi } from './data/groupApi'
import { useGroupManagement } from './GroupManagementLayout'
import { invitationLinkUrl } from './invitationLinkSecret'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Field,
  FieldDescription,
  FieldLabel,
} from '@/components/patterns/Field'
import { ErrorState, LoadingState } from '@/components/PageLayout'

export function CreateGroupInvitationLinkPage() {
  const { group, own, userId } = useGroupManagement()
  const auth = useOptionalAuth()
  const client = useQueryClient()
  const [definition, setDefinition] = useState('')
  const [required, setRequired] = useState(false)
  const [selection, setSelection] = useState(false)
  const [custom, setCustom] = useState(false)
  const [roleIds, setRoleIds] = useState<Array<number>>([])
  const [days, setDays] = useState('14')
  const [limit, setLimit] = useState('')
  const [url, setUrl] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const creating = useRef(false)
  const canManage = own.permissions.includes('MEMBER_MANAGE')
  const canDelegate = own.permissions.includes('ROLE_MANAGE')
  const definitions = useQuery({
    queryKey: [
      'private',
      auth.sessionSubject,
      'user',
      userId,
      'groups',
      group.id,
      'position-definitions',
      true,
    ],
    queryFn: () =>
      groupApi.positionDefinitions(userId, group.id, true, auth.getAccessToken),
    enabled: canManage,
  })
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
    enabled: canManage && canDelegate,
  })
  const dirty =
    Boolean(url && !copied) ||
    Boolean(
      !url &&
      (definition ||
        required ||
        selection ||
        custom ||
        roleIds.length ||
        days !== '14' ||
        limit),
    )
  useBlocker({
    shouldBlockFn: () =>
      (pending || dirty) &&
      !window.confirm(
        url
          ? 'O link é exibido apenas agora. Sair sem guardá-lo?'
          : 'Descartar a configuração do link?',
      ),
    enableBeforeUnload: pending || dirty,
  })
  async function create(event: React.FormEvent) {
    event.preventDefault()
    if (creating.current) return
    const duration = Number(days)
    const maxUses = limit ? Number(limit) : null
    if (
      !Number.isFinite(duration) ||
      duration < 1 / 24 ||
      duration > 90 ||
      (maxUses !== null &&
        (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 10000))
    ) {
      setError('Confira a validade e o limite de utilizações.')
      return
    }
    if (
      required &&
      !definition &&
      !custom &&
      (!selection || !definitions.data?.length)
    ) {
      setError(
        'Ofereça um cargo predefinido, seleção disponível ou texto livre para exigir cargo.',
      )
      return
    }
    creating.current = true
    setPending(true)
    setError('')
    try {
      const result = await groupApi.createInvitationLink(
        userId,
        group.id,
        {
          defaultPositionDefinitionId: definition ? Number(definition) : null,
          positionRequired: required,
          allowPositionSelection: selection,
          allowCustomPosition: custom,
          roleIds: canDelegate ? roleIds : [],
          expiresInSeconds: Math.round(duration * 86400),
          maxUses,
        },
        auth.getAccessToken,
      )
      setUrl(invitationLinkUrl(window.location.origin, result.token))
      void client.invalidateQueries({
        queryKey: [
          'private',
          auth.sessionSubject,
          'user',
          userId,
          'groups',
          group.id,
          'invitation-links',
        ],
      })
    } catch {
      setError(
        'Não foi possível confirmar a criação. Confira os links existentes antes de tentar novamente; o endereço de um link criado não pode ser recuperado.',
      )
    } finally {
      creating.current = false
      setPending(false)
    }
  }
  if (!canManage)
    return (
      <ErrorState
        title="Acesso insuficiente"
        description="Gerenciar pessoas é necessário para criar links."
      />
    )
  if (definitions.isPending || (canDelegate && roles.isPending))
    return <LoadingState label="Carregando opções do convite" />
  if (definitions.isError || (canDelegate && roles.isError))
    return (
      <ErrorState
        title="Não foi possível carregar as opções"
        description="Atualize os cargos e funções antes de criar o link."
      />
    )
  return (
    <section className="max-w-2xl space-y-5">
      <Link
        to="/grupos/$groupId/gerenciar/pessoas"
        params={{ groupId: String(group.id) }}
        search={{ view: 'invitations' }}
        className={buttonVariants({ variant: 'ghost', size: 'sm' })}
      >
        Voltar aos convites
      </Link>
      <h2 className="text-2xl font-extrabold">
        {url ? 'Link criado' : 'Criar link de convite'}
      </h2>
      {url ? (
        <div className="space-y-4">
          <p>
            Guarde este endereço agora. Ele não poderá ser consultado novamente.
          </p>
          <Field>
            <FieldLabel htmlFor="created-invitation-link">
              Link compartilhável
            </FieldLabel>
            <Input
              id="created-invitation-link"
              readOnly
              value={url}
              onFocus={(event) => event.target.select()}
            />
          </Field>
          <Button
            onClick={() => {
              void navigator.clipboard.writeText(url).then(
                () => setCopied(true),
                () => setError('Selecione e copie o endereço manualmente.'),
              )
            }}
          >
            Copiar link
          </Button>
          {copied && <p role="status">Link copiado.</p>}
        </div>
      ) : (
        <form onSubmit={(event) => void create(event)} className="space-y-5">
          <p className="text-sm text-muted-foreground">
            Cada pessoa verá as condições e confirmará o ingresso. Cargo público
            não concede acesso administrativo.
          </p>
          <Field>
            <FieldLabel htmlFor="link-position">
              Cargo público predefinido
            </FieldLabel>
            <select
              id="link-position"
              className="pomi-focus min-h-11 w-full rounded-md border border-input bg-background px-3"
              value={definition}
              onChange={(event) => setDefinition(event.target.value)}
              disabled={pending}
            >
              <option value="">Sem cargo predefinido</option>
              {definitions.data.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <fieldset disabled={pending} className="space-y-3">
            <legend className="mb-2 text-sm font-bold">
              Escolha do cargo no ingresso
            </legend>
            {[
              {
                label: 'Exigir cargo público',
                value: required,
                set: setRequired,
              },
              {
                label: 'Permitir escolher cargo cadastrado pelo grupo',
                value: selection,
                set: setSelection,
              },
              {
                label: 'Permitir escrever cargo livremente',
                value: custom,
                set: setCustom,
              },
            ].map((option) => (
              <label
                key={option.label}
                className="flex min-h-11 items-center gap-3 text-sm"
              >
                <input
                  type="checkbox"
                  checked={option.value}
                  onChange={(event) => option.set(event.target.checked)}
                />
                {option.label}
              </label>
            ))}
          </fieldset>
          {canDelegate && (
            <fieldset disabled={pending} className="space-y-2">
              <legend className="text-sm font-bold">
                Funções administrativas atribuídas por você
              </legend>
              <p className="text-xs text-muted-foreground">
                Essas funções serão concedidas no ingresso. A pessoa convidada
                não pode escolher outras.
              </p>
              {roles.data?.map((role) => (
                <label
                  key={role.id}
                  className="flex min-h-11 items-center gap-3 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={roleIds.includes(role.id)}
                    onChange={(event) =>
                      setRoleIds((ids) =>
                        event.target.checked
                          ? [...ids, role.id]
                          : ids.filter((id) => id !== role.id),
                      )
                    }
                  />
                  {role.name}
                </label>
              ))}
            </fieldset>
          )}
          <Field>
            <FieldLabel htmlFor="link-days">Validade em dias</FieldLabel>
            <Input
              id="link-days"
              type="number"
              min={1 / 24}
              max={90}
              step="any"
              required
              value={days}
              onChange={(event) => setDays(event.target.value)}
              disabled={pending}
            />
            <FieldDescription>
              De uma hora a 90 dias. Padrão: 14 dias.
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="link-limit">
              Máximo de ingressos (opcional)
            </FieldLabel>
            <Input
              id="link-limit"
              type="number"
              min={1}
              max={10000}
              value={limit}
              onChange={(event) => setLimit(event.target.value)}
              disabled={pending}
            />
            <FieldDescription>
              Vazio permite várias pessoas durante a validade. Repetir o próprio
              resgate não consome outro ingresso.
            </FieldDescription>
          </Field>
          <p className="rounded-md border border-border p-3 text-sm">
            Cargo {required ? 'obrigatório' : 'opcional'}
            {definition
              ? `: ${definitions.data.find((item) => item.id === Number(definition))?.name}`
              : ''}
            . {selection ? 'Pode escolher no catálogo. ' : ''}
            {custom ? 'Pode escrever livremente. ' : ''}
            {roleIds.length
              ? `${roleIds.length} função(ões) administrativa(s). `
              : 'Sem função administrativa. '}
            Validade: {days} dia(s). Limite:{' '}
            {limit || 'sem limite de ingressos'}.
          </p>
          <Button type="submit" disabled={pending}>
            {pending ? 'Criando…' : 'Criar link com estas condições'}
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  )
}
