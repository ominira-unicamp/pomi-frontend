import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { groupApi } from './data/groupApi'
import {
  captureInvitationSecret,
  invitationEntryPath,
  preserveInvitationForLogin,
} from './invitationLinkSecret'
import type {
  GroupInvitationLinkPreview,
  PublicGroupInvitationLinkPreview,
} from '@ominira/pomi-sdk/generated/app'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { UserIdentityState, useUserContext } from '@/features/identity'
import {
  LoadingState,
  PageContainer,
  PageHeader,
} from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/patterns/Field'
import { Input } from '@/components/ui/input'

function hasAuthenticatedTerms(
  value: PublicGroupInvitationLinkPreview | GroupInvitationLinkPreview,
): value is GroupInvitationLinkPreview {
  return 'termsVersion' in value && typeof value.termsVersion === 'string'
}

export function AcceptGroupInvitationLinkPage() {
  const auth = useOptionalAuth()
  const { userId, userQuery } = useUserContext()
  const client = useQueryClient()
  const navigate = useNavigate()
  const [secret, setSecret] = useState<string | null>()
  const captured = useRef(false)
  const accepting = useRef(false)
  const [preview, setPreview] = useState<{
    data: PublicGroupInvitationLinkPreview | GroupInvitationLinkPreview
    subject: string | null
  }>()
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0)
  const [loading, setLoading] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [source, setSource] = useState('default')
  const [title, setTitle] = useState('')
  const [chosen, setChosen] = useState<{ id: number; title: string }>()
  useEffect(() => {
    if (captured.current) return
    captured.current = true
    try {
      setSecret(
        captureInvitationSecret(window.location, window.history, {
          getItem: (key) => window.sessionStorage.getItem(key),
          removeItem: (key) => window.sessionStorage.removeItem(key),
        }),
      )
    } catch {
      setSecret(null)
    }
  }, [])
  useEffect(() => {
    if (!secret || !auth.initialized || (auth.isAuthenticated && !userId))
      return
    const controller = new AbortController()
    let active = true
    setLoading(true)
    setPreview(undefined)
    const request =
      userId && auth.isAuthenticated
        ? groupApi.invitationLinkPreview(
            userId,
            secret,
            page,
            auth.getAccessToken,
            controller.signal,
          )
        : groupApi.publicInvitationLinkPreview(secret, controller.signal)
    void request
      .then(
        (data) => {
          if (active)
            setPreview({
              data,
              subject: auth.isAuthenticated
                ? (auth.sessionSubject ?? null)
                : null,
            })
        },
        () => {
          if (active)
            setError(
              'Este convite não está disponível ou não foi possível consultar suas condições. Tente novamente ou solicite um novo link.',
            )
        },
      )
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [
    secret,
    userId,
    auth.initialized,
    auth.isAuthenticated,
    auth.sessionSubject,
    auth.getAccessToken,
    page,
    version,
  ])
  const current =
    preview &&
    preview.subject ===
      (auth.isAuthenticated ? (auth.sessionSubject ?? null) : null)
      ? preview.data
      : undefined
  const full = current && hasAuthenticatedTerms(current) ? current : undefined
  const policy = current?.positionPolicy
  async function login() {
    if (!secret) return
    setError('')
    try {
      preserveInvitationForLogin(window.sessionStorage, secret)
      await auth.login(
        new URL(invitationEntryPath, window.location.origin).href,
      )
    } catch {
      setError(
        'Não foi possível preservar o convite para entrar. Verifique o armazenamento do navegador e tente novamente.',
      )
    }
  }
  async function accept(event: React.FormEvent) {
    event.preventDefault()
    if (!secret || !userId || !full || accepting.current) return
    if (source === 'custom' && (!title.trim() || title.trim().length > 120)) {
      setError('Escreva um cargo de até 120 caracteres.')
      return
    }
    if (source === 'catalogue' && !chosen) {
      setError('Escolha um cargo cadastrado.')
      return
    }
    accepting.current = true
    setPending(true)
    setError('')
    try {
      const position =
        source === 'custom'
          ? { title: title.trim() }
          : source === 'catalogue'
            ? { definitionId: chosen!.id }
            : source === 'none'
              ? null
              : undefined
      const result = await groupApi.acceptInvitationLink(
        userId,
        {
          token: secret,
          termsVersion: full.termsVersion,
          ...(position !== undefined ? { position } : {}),
        },
        auth.getAccessToken,
      )
      setSecret(null)
      await client.invalidateQueries({
        queryKey: [
          'private',
          auth.sessionSubject,
          'user',
          userId,
          'groups',
          'memberships',
        ],
      })
      void navigate({
        to: '/meus-grupos/$groupId',
        search: { entry: result.outcome },
        params: { groupId: String(result.membership.groupId) },
      })
    } catch {
      setError(
        'Não foi possível confirmar o ingresso. Confira as condições atualizadas e tente novamente. Repetir a confirmação não cria outro vínculo.',
      )
      setVersion((value) => value + 1)
    } finally {
      accepting.current = false
      setPending(false)
    }
  }
  return (
    <PageContainer>
      <PageHeader
        title="Convite para grupo"
        description="Consultar este convite não cria uma participação."
      />
      {secret === undefined || (secret && (!auth.initialized || loading)) ? (
        <LoadingState label="Consultando convite" />
      ) : secret === null ? (
        <p role="status">
          O convite não foi encontrado ou expirou neste navegador. Abra o link
          compartilhado novamente.
        </p>
      ) : null}
      {auth.isAuthenticated && !userId && auth.initialized && (
        <UserIdentityState query={userQuery} />
      )}
      {current && (
        <section className="max-w-2xl space-y-5">
          <h2 className="text-2xl font-extrabold">{current.group.name}</h2>
          <p className="text-sm text-muted-foreground">
            Válido até {new Date(current.expiresAt).toLocaleString('pt-BR')}.
            Sua participação começa privada; você decide se deseja torná-la
            pública depois.
          </p>
          <p className="text-sm">
            Cargo {policy!.required ? 'obrigatório' : 'opcional'}
            {policy!.defaultPosition
              ? `: ${policy!.defaultPosition.title}`
              : ''}
            .{' '}
            {policy!.allowSelection
              ? 'Você pode escolher um cargo cadastrado. '
              : ''}
            {policy!.allowCustom ? 'Você pode escrever seu cargo. ' : ''}Cargo
            público descreve atuação e não concede permissões.
          </p>
          {current.grantsAdministrativeAccess && (
            <p className="rounded-md border border-border p-3 text-sm">
              Este convite concede acesso administrativo
              {full
                ? ` pelas funções: ${full.administrativeRoles.map((role) => role.name).join(', ')}`
                : '. Entre para consultar as funções antes de confirmar'}
              .
            </p>
          )}
          {!auth.isAuthenticated ? (
            <Button onClick={() => void login()}>
              Entrar para revisar e confirmar
            </Button>
          ) : (
            full && (
              <form
                className="space-y-4"
                onSubmit={(event) => void accept(event)}
              >
                <Field>
                  <FieldLabel htmlFor="join-position-source">
                    Seu cargo público
                  </FieldLabel>
                  <select
                    id="join-position-source"
                    className="pomi-focus min-h-11 w-full rounded-md border border-input bg-background px-3"
                    disabled={pending}
                    value={source}
                    onChange={(event) => setSource(event.target.value)}
                  >
                    <option value="default">
                      {policy!.defaultPosition
                        ? `Usar ${policy!.defaultPosition.title}`
                        : 'Sem cargo predefinido'}
                    </option>
                    {!policy!.required && (
                      <option value="none">Sem cargo</option>
                    )}
                    {policy!.allowSelection && (
                      <option value="catalogue">Escolher no catálogo</option>
                    )}
                    {policy!.allowCustom && (
                      <option value="custom">Escrever meu cargo</option>
                    )}
                  </select>
                </Field>
                {source === 'custom' && (
                  <Field>
                    <FieldLabel htmlFor="join-custom-position">
                      Nome do cargo
                    </FieldLabel>
                    <Input
                      id="join-custom-position"
                      required
                      maxLength={120}
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      disabled={pending}
                    />
                  </Field>
                )}
                {source === 'catalogue' && (
                  <fieldset disabled={pending} className="space-y-2">
                    <legend className="text-sm font-bold">
                      Cargos cadastrados
                    </legend>
                    {chosen && (
                      <p className="text-sm">Selecionado: {chosen.title}</p>
                    )}
                    {full.positionOptions.data.map((option) => (
                      <label
                        key={option.id}
                        className="flex min-h-11 items-center gap-3 text-sm"
                      >
                        <input
                          type="radio"
                          name="join-catalogue-position"
                          checked={chosen?.id === option.id}
                          onChange={() =>
                            setChosen({ id: option.id, title: option.name })
                          }
                        />
                        {option.name}
                      </label>
                    ))}
                    <div className="flex items-center gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => p - 1)}
                      >
                        Anterior
                      </Button>
                      <span className="text-sm">Página {page}</span>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!full.positionOptions.links.next}
                        onClick={() => setPage((p) => p + 1)}
                      >
                        Próxima
                      </Button>
                    </div>
                  </fieldset>
                )}
                <p className="text-sm text-muted-foreground">
                  Ao confirmar, você ingressa no grupo com as condições acima.
                  Isso não segue o grupo automaticamente.
                </p>
                <Button
                  type="submit"
                  disabled={
                    pending ||
                    (policy!.required &&
                      source === 'default' &&
                      !policy!.defaultPosition)
                  }
                >
                  {pending ? 'Confirmando…' : 'Confirmar ingresso'}
                </Button>
              </form>
            )
          )}
          <Link
            to="/grupos/$groupId"
            params={{ groupId: String(current.group.id) }}
            className="pomi-focus block text-sm font-bold text-primary hover:underline"
          >
            Conhecer o grupo
          </Link>
        </section>
      )}
      {error && (
        <div className="mt-4 space-y-3">
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
          {secret && (
            <Button
              variant="outline"
              disabled={loading || pending}
              onClick={() => setVersion((value) => value + 1)}
            >
              Consultar condições novamente
            </Button>
          )}
        </div>
      )}
    </PageContainer>
  )
}
