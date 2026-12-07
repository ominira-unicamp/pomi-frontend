import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { PublicProfile } from '@/social-profile/data/userSocialApi'
import { useCurrentUser } from '@/features/identity/index'
import { isApiError } from '@/api/errors'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { createCurriculumCatalogDataSource } from '@/catalog/data/curriculumCatalogApi'
import { CourseProfilePanel } from '@/features/student/components/CourseProfilePanel'
import {
  createStudentProfile,
  getStudentAcademicProfile,
  patchStudentProfile,
} from '@/academic-record/data/studentApi'
import {
  getPublicProfile,
  updatePublicProfile,
} from '@/social-profile/data/userSocialApi'
import { MediaEditor } from '@/media/MediaEditor'
import { invalidateIdentityImages } from '@/integrations/tanstack-query/invalidateIdentityImages'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { InlineMessage } from '@/components/patterns/InlineMessage'
import { LoadingState } from '@/components/PageLayout'
import { PersonAvatar } from '@/media/IdentityImages'
import { Input } from '@/components/ui/input'
import { Field, FieldLabel } from '@/components/patterns/Field'

export type StepProps = {
  userId: number
  onContinue: () => void
  onDirtyChange: (dirty: boolean) => void
  onSavingChange: (saving: boolean) => void
  onReadyChange: (ready: boolean) => void
  formId: string
}
const catalogSource = createCurriculumCatalogDataSource()

export function AcademicWelcomeStep({
  userId,
  onContinue,
  onDirtyChange,
  onSavingChange,
  onReadyChange,
  formId,
}: StepProps) {
  const auth = useOptionalAuth()
  const current = useCurrentUser()
  const client = useQueryClient()
  const studentId = current.data?.studentId
  const admin = current.data?.roles.includes('ADMIN')
  const dacRa = /^([a-z])(\d{6})@dac\.unicamp\.br$/i.exec(
    String(auth.profile?.email ?? ''),
  )?.[2]
  const eligible = admin || (current.data?.roles.includes('STUDENT') && !!dacRa)
  const [ra, setRa] = useState(dacRa ?? '')
  const [name, setName] = useState('')
  const [identityDirty, setIdentityDirty] = useState(false)
  const [courseDirty, setCourseDirty] = useState(false)
  const [courseValid, setCourseValid] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const profileKey = privateQueryKeys.studentAcademicProfile(
    auth.sessionSubject ?? 'unknown-session',
    userId,
  )
  const profile = useQuery({
    queryKey: [...profileKey, studentId ?? 'none'],
    queryFn: () => getStudentAcademicProfile(userId, auth.getAccessToken),
    enabled: typeof studentId === 'number',
  })
  const catalog = useQuery({
    queryKey: ['public', 'welcome-catalog'],
    queryFn: async () => {
      const result = await catalogSource.load()
      if (!result.ok) throw new Error('Catálogo indisponível.')
      return result.value
    },
    enabled: !!eligible || typeof studentId === 'number',
    staleTime: Infinity,
  })
  useEffect(() => {
    onDirtyChange(identityDirty || courseDirty)
  }, [identityDirty, courseDirty, onDirtyChange])
  useEffect(() => {
    onSavingChange(saving)
  }, [saving, onSavingChange])
  useEffect(() => {
    onReadyChange(
      (!studentId && !eligible) ||
        (catalog.isSuccess &&
          (!studentId || profile.isSuccess) &&
          courseValid &&
          Boolean(studentId || (/^\d{6}$/.test(ra) && name.trim()))),
    )
  }, [
    studentId,
    eligible,
    catalog.isSuccess,
    profile.isSuccess,
    courseValid,
    ra,
    name,
    onReadyChange,
  ])
  if (!studentId && !eligible)
    return (
      <p>
        O vínculo acadêmico exige uma conta de estudante com e-mail DAC
        correspondente ao RA. Você pode continuar e importar seu histórico sem
        esse vínculo.
      </p>
    )
  if (catalog.isError || profile.isError)
    return (
      <div role="alert">
        <p>Não foi possível carregar os dados acadêmicos.</p>
        <Button
          onClick={() => {
            void catalog.refetch()
            if (studentId) void profile.refetch()
          }}
        >
          Tentar novamente
        </Button>
      </div>
    )
  if (catalog.isPending || (studentId && profile.isPending))
    return <LoadingState label="Carregando dados acadêmicos" />
  return (
    <div className="space-y-4">
      <p>
        Seu curso personaliza o guia dos planejamentos e a consulta do
        currículo. O histórico ajuda a identificar o que você já cursou.
      </p>
      {!studentId && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="welcome-ra">RA</FieldLabel>
            <Input
              id="welcome-ra"
              disabled={saving}
              inputMode="numeric"
              maxLength={6}
              value={ra}
              readOnly={!admin}
              onChange={(e) => {
                setRa(e.target.value)
                setIdentityDirty(true)
              }}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="welcome-academic-name">
              Nome acadêmico
            </FieldLabel>
            <Input
              id="welcome-academic-name"
              disabled={saving}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setIdentityDirty(true)
              }}
            />
          </Field>
        </div>
      )}
      {error && <InlineMessage variant="error">{error}</InlineMessage>}
      <p className="text-sm text-muted-foreground">
        O catálogo é a edição das regras do seu currículo. Escolha-o primeiro
        para consultar os cursos e modalidades disponíveis; ele pode ser
        diferente do ano de ingresso.
      </p>
      <CourseProfilePanel
        key={studentId ?? 'new'}
        profile={profile.data}
        catalogPrograms={catalog.data.catalogPrograms}
        programLabel="Curso"
        catalogLabel="Catálogo curricular"
        formId={formId}
        hideActions
        onValidityChange={setCourseValid}
        allowUnchanged
        saveLabel="Salvar e continuar"
        onDirtyChange={setCourseDirty}
        onSavingChange={setSaving}
        onSave={async (values) => {
          setError('')
          try {
            if (studentId && courseDirty)
              await patchStudentProfile(userId, values, auth.getAccessToken)
            else if (!studentId) {
              if (!/^\d{6}$/.test(ra) || !name.trim())
                throw new Error(
                  'Informe um RA de seis dígitos e seu nome acadêmico.',
                )
              await createStudentProfile(
                userId,
                { ...values, ra, name: name.trim() },
                auth.getAccessToken,
              )
            }
          } catch (cause) {
            const message =
              isApiError(cause) && cause.status === 403
                ? 'Esta conta não tem autorização para criar o vínculo com esse RA.'
                : isApiError(cause) && cause.status === 409
                  ? 'Este RA já está vinculado ou a conta já possui um vínculo. Confira os dados e tente novamente.'
                  : cause instanceof Error
                    ? cause.message
                    : 'Não foi possível salvar o vínculo. Verifique o RA, a disponibilidade do vínculo e a autorização da conta.'
            setError(message)
            throw cause
          }
          setIdentityDirty(false)
          setCourseDirty(false)
          onDirtyChange(false)
          onContinue()
          void client.invalidateQueries({ queryKey: profileKey })
          void client.invalidateQueries({
            queryKey: privateQueryKeys.userSocialProfile(
              auth.sessionSubject ?? 'unknown-session',
              userId,
            ),
          })
          void client.invalidateQueries({
            queryKey: privateQueryKeys.currentUser(
              auth.sessionSubject ?? 'unknown-session',
            ),
          })
        }}
      />
    </div>
  )
}

export function useWelcomeProfile(userId: number) {
  const auth = useOptionalAuth()
  return useQuery({
    queryKey: privateQueryKeys.userSocialProfile(
      auth.sessionSubject ?? 'unknown-session',
      userId,
    ),
    queryFn: () => getPublicProfile(userId, auth.getAccessToken),
  })
}

export function ProfileWelcomeStep({
  userId,
  onContinue,
  onDirtyChange,
  onSavingChange,
  onReadyChange,
  formId,
}: StepProps) {
  const auth = useOptionalAuth()
  const client = useQueryClient()
  const profile = useWelcomeProfile(userId)
  const [identity, setIdentity] = useState<{
    displayName: string
    bio: string
  }>()
  const [privacy, setPrivacy] =
    useState<Pick<PublicProfile, 'enabled' | 'currentCoursesVisibility'>>()
  const [photoPending, setPhotoPending] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const value = identity ?? {
    displayName: profile.data?.displayName ?? '',
    bio: profile.data?.bio ?? '',
  }
  const visibility = privacy ?? profile.data
  const identityDirty = Boolean(
    identity &&
    (value.displayName !== profile.data?.displayName ||
      value.bio !== (profile.data.bio ?? '')),
  )
  const privacyDirty = Boolean(
    privacy &&
    (privacy.enabled !== profile.data?.enabled ||
      privacy.currentCoursesVisibility !==
        profile.data.currentCoursesVisibility),
  )
  const valid = Boolean(
    profile.data &&
    value.displayName.trim() &&
    value.displayName.trim().length <= 80 &&
    value.bio.length <= 280 &&
    !photoPending,
  )
  useEffect(
    () => onDirtyChange(identityDirty || privacyDirty || photoPending),
    [identityDirty, privacyDirty, photoPending, onDirtyChange],
  )
  useEffect(
    () => onSavingChange(saving || photoBusy),
    [saving, photoBusy, onSavingChange],
  )
  useEffect(() => onReadyChange(valid), [valid, onReadyChange])
  if (!profile.data || !visibility)
    return (
      <ProfileLoading
        error={profile.isError}
        retry={() => void profile.refetch()}
      />
    )
  return (
    <div className="space-y-6">
      <fieldset disabled={saving}>
        <MediaEditor
          label="Foto do perfil"
          variant="profile"
          target={{ kind: 'userAvatar', userId }}
          mediaId={profile.data.avatarMediaId}
          preset="avatarLarge"
          access="private"
          onPendingChange={setPhotoPending}
          onBusyChange={setPhotoBusy}
          onChanged={() => void profile.refetch()}
        />
      </fieldset>
      <form
        id={formId}
        className="space-y-6"
        onSubmit={async (event) => {
          event.preventDefault()
          if (!valid || saving || photoBusy) return
          setSaving(true)
          setError('')
          try {
            if (identityDirty || privacyDirty) {
              const updated = await updatePublicProfile(
                userId,
                {
                  ...(identityDirty
                    ? {
                        displayName: value.displayName.trim(),
                        bio: value.bio.trim() || null,
                      }
                    : {}),
                  ...(privacyDirty
                    ? {
                        enabled: visibility.enabled,
                        currentCoursesVisibility:
                          visibility.currentCoursesVisibility,
                      }
                    : {}),
                },
                auth.getAccessToken,
              )
              client.setQueryData(
                privateQueryKeys.userSocialProfile(
                  auth.sessionSubject ?? 'unknown-session',
                  userId,
                ),
                updated,
              )
              void invalidateIdentityImages(client)
            }
            setIdentity(undefined)
            setPrivacy(undefined)
            onDirtyChange(false)
            onContinue()
          } catch {
            setError(
              'Não foi possível salvar seu perfil e privacidade. Suas alterações foram mantidas.',
            )
          } finally {
            setSaving(false)
          }
        }}
      >
        <fieldset disabled={saving || photoBusy} className="space-y-4">
          <legend className="mb-3 font-bold">Seu perfil</legend>
          <Field>
            <FieldLabel htmlFor="welcome-display-name">
              Nome de exibição
            </FieldLabel>
            <Input
              id="welcome-display-name"
              maxLength={80}
              value={value.displayName}
              onChange={(event) =>
                setIdentity({ ...value, displayName: event.target.value })
              }
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="welcome-bio">Bio (opcional)</FieldLabel>
            <Textarea
              id="welcome-bio"
              maxLength={280}
              value={value.bio}
              onChange={(event) =>
                setIdentity({ ...value, bio: event.target.value })
              }
            />
          </Field>
        </fieldset>
        <div
          aria-label="Prévia do perfil"
          className="flex items-start gap-3 border-y border-border py-4"
        >
          <PersonAvatar
            mediaId={profile.data.avatarMediaId}
            name={value.displayName || 'Seu nome'}
            access="private"
            alt="Foto na prévia do seu perfil"
          />
          <div className="min-w-0">
            <p className="font-bold break-words">
              {value.displayName || 'Seu nome'}
            </p>
            <p className="whitespace-pre-wrap break-words text-sm">
              {value.bio || 'Sua apresentação aparecerá aqui.'}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Prévia para você. O compartilhamento depende das escolhas abaixo e
              só muda ao salvar.
            </p>
          </div>
        </div>
        <fieldset disabled={saving || photoBusy} className="space-y-4">
          <legend className="mb-3 font-bold">
            Quem pode ver suas informações?
          </legend>
          <label className="grid min-h-11 grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-3">
            <Checkbox
              className="mt-0.5"
              checked={visibility.enabled}
              onCheckedChange={(checked) =>
                setPrivacy({ ...visibility, enabled: checked === true })
              }
            />
            <span>
              Permitir que usuários conectados ao POMI encontrem meu perfil
              <span className="block text-sm text-muted-foreground">
                Compartilha sua foto, bio, interesses, curso, modalidade e
                ingresso. A consulta do perfil exige login no POMI. Seu nome
                ainda pode aparecer em amizades e interações em grupos.
              </span>
            </span>
          </label>
          <fieldset className="space-y-1">
            <legend className="mb-2 font-semibold">
              Quem pode ver suas disciplinas, turmas, horários e salas?
            </legend>
            {(
              [
                ['PRIVATE', 'Somente eu'],
                ['FRIENDS', 'Meus amigos'],
                ['PUBLIC', 'Usuários conectados ao POMI'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex min-h-11 items-center gap-3">
                <input
                  type="radio"
                  name="welcome-courses-visibility"
                  value={key}
                  checked={visibility.currentCoursesVisibility === key}
                  className="pomi-focus size-4 accent-primary"
                  onChange={() =>
                    setPrivacy({ ...visibility, currentCoursesVisibility: key })
                  }
                />
                {label}
              </label>
            ))}
          </fieldset>
          <p className="text-sm text-muted-foreground" role="status">
            {!visibility.enabled
              ? 'Com o perfil oculto, outras pessoas não veem sua grade, mesmo que você selecione amigos ou usuários conectados. A audiência escolhida fica guardada para quando você ativar o perfil.'
              : visibility.currentCoursesVisibility === 'PRIVATE'
                ? 'Seu perfil poderá ser consultado, mas suas disciplinas, turmas, horários e salas ficam visíveis somente para você.'
                : visibility.currentCoursesVisibility === 'FRIENDS'
                  ? 'Seu perfil poderá ser consultado por usuários conectados. Só amizades aceitas poderão ver sua grade.'
                  : 'Usuários conectados ao POMI poderão consultar seu perfil e sua grade.'}
          </p>
        </fieldset>
        {error && <InlineMessage variant="error">{error}</InlineMessage>}
      </form>
    </div>
  )
}

function ProfileLoading({
  error,
  retry,
}: {
  error: boolean
  retry: () => void
}) {
  return error ? (
    <div role="alert">
      <p>Não foi possível carregar seu perfil.</p>
      <Button onClick={retry}>Tentar novamente</Button>
    </div>
  ) : (
    <LoadingState label="Carregando seu perfil" />
  )
}
