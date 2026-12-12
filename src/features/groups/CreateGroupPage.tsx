import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useBlocker } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { groupApi } from './data/groupApi'
import { ImageCropPicker } from '@/media/ImageCropPicker'
import { uploadMedia } from '@/media/mediaApi'
import { invalidateIdentityImages } from '@/integrations/tanstack-query/invalidateIdentityImages'
import { UserIdentityState } from '@/features/identity/UserIdentityState'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { AuthRequiredState } from '@/components/AuthRequiredState'
import {
  LoadingState,
  PageContainer,
  PageHeader,
} from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useUserContext } from '@/features/identity'

export function CreateGroupPage() {
  const auth = useOptionalAuth()
  const { userId, userQuery } = useUserContext()
  const queryClient = useQueryClient()
  const uploadController = useRef<AbortController | null>(null)
  const [photoVersion, setPhotoVersion] = useState(0)
  const [photo, setPhoto] = useState<File>()
  const [preview, setPreview] = useState('')
  const [editingPhoto, setEditingPhoto] = useState(false)
  useEffect(() => {
    if (!photo) {
      setPreview('')
      return
    }
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])
  useEffect(() => {
    setPhoto(undefined)
    return () => {
      uploadController.current?.abort()
    }
  }, [auth.sessionSubject])
  const photoUpload = useMutation({
    mutationFn: ({ groupId, file }: { groupId: number; file: File }) => {
      const controller = new AbortController()
      uploadController.current = controller
      return uploadMedia(
        { kind: 'groupAvatar', userId: userId!, groupId },
        file,
        auth.getAccessToken,
        controller.signal,
      )
    },
    onSuccess: () => {
      setPhoto(undefined)
      void invalidateIdentityImages(queryClient)
      void queryClient.invalidateQueries({ queryKey: ['public', 'groups'] })
    },
  })
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const create = useMutation({
    mutationFn: () =>
      groupApi.create(
        userId!,
        { name: name.trim(), description: description.trim() || null },
        auth.getAccessToken,
      ),
    onSuccess: (group) => {
      if (photo) photoUpload.mutate({ groupId: group.id, file: photo })
      void queryClient.invalidateQueries({ queryKey: ['public', 'groups'] })
      void queryClient.invalidateQueries({
        queryKey: ['private', auth.sessionSubject, 'user', userId, 'groups'],
      })
    },
  })
  const dirty =
    (!create.data && (name.length > 0 || description.length > 0)) ||
    Boolean(photo) ||
    editingPhoto
  useBlocker({
    disabled: !dirty,
    enableBeforeUnload: dirty,
    shouldBlockFn: () =>
      !window.confirm(
        create.data
          ? 'Descartar a foto ainda não enviada?'
          : 'Descartar o grupo ainda não criado?',
      ),
  })
  if (!auth.initialized || (auth.isAuthenticated && userQuery.isPending))
    return (
      <PageContainer>
        <LoadingState label="Preparando criação" />
      </PageContainer>
    )
  if (!auth.isAuthenticated)
    return (
      <PageContainer>
        <AuthRequiredState
          title="Entre para criar um grupo"
          description="A criação precisa ser associada à sua conta."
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
  if (create.data)
    return (
      <PageContainer>
        <PageHeader
          eyebrow="Grupo criado"
          title="Seu grupo já está no ar"
          description="O perfil está público. Você recebeu acesso inicial para organizar as próximas atividades."
        />
        {photoUpload.isPending && (
          <p role="status">Grupo criado. Enviando foto…</p>
        )}
        {photoUpload.isError && photo && (
          <div className="mb-6 space-y-3">
            <p role="alert">Grupo criado; não foi possível enviar a imagem.</p>
            <Button
              type="button"
              onClick={() =>
                photoUpload.mutate({ groupId: create.data.id, file: photo })
              }
            >
              Tentar enviar novamente
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setPhoto(undefined)
                photoUpload.reset()
              }}
            >
              Continuar sem foto
            </Button>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            to="/grupos/$groupId/gerenciar"
            params={{ groupId: String(create.data.id) }}
            className="pomi-focus rounded-md border-2 border-strong-border p-5 hover:border-primary"
          >
            <strong>Completar perfil e organizar</strong>
            <p className="mt-2 text-sm text-muted-foreground">
              Adicione contatos, links, assuntos, convide pessoas ou prepare um
              evento.
            </p>
          </Link>
          <Link
            to="/grupos/$groupId"
            params={{ groupId: String(create.data.id) }}
            className="pomi-focus rounded-md border-2 border-strong-border p-5 hover:border-primary"
          >
            <strong>Ver perfil público</strong>
            <p className="mt-2 text-sm text-muted-foreground">
              Confira como o grupo aparece para visitantes.
            </p>
          </Link>
        </div>
      </PageContainer>
    )
  return (
    <PageContainer>
      <Link
        to="/meus-grupos"
        className="pomi-focus mb-6 inline-flex items-center gap-2 text-sm font-bold text-muted-foreground hover:text-primary"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> Meus grupos
      </Link>
      <PageHeader
        eyebrow="Comunidade"
        title="Criar grupo"
        description="Comece pelo essencial. Você poderá completar o perfil e organizar pessoas e eventos depois."
      />
      <form
        className="max-w-2xl space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          if (name.trim() && !create.isPending && !editingPhoto) create.mutate()
        }}
      >
        <section className="space-y-3" aria-label="Foto do grupo (opcional)">
          <h2 className="text-sm font-bold">Foto do grupo (opcional)</h2>
          {preview && (
            <img
              src={preview}
              alt="Prévia da foto do grupo"
              className="size-20 rounded-full object-cover"
            />
          )}
          <ImageCropPicker
            key={`${auth.sessionSubject}:${photoVersion}`}
            resetKey={auth.sessionSubject ?? undefined}
            disabled={create.isPending}
            onEditingChange={setEditingPhoto}
            onChange={setPhoto}
          />
          {photo && (
            <Button
              type="button"
              variant="outline"
              disabled={create.isPending}
              onClick={() => {
                setPhoto(undefined)
                setPhotoVersion((value) => value + 1)
              }}
            >
              Remover seleção
            </Button>
          )}
        </section>
        <label className="block space-y-2 text-sm font-bold">
          <span>Nome do grupo</span>
          <Input
            value={name}
            maxLength={160}
            required
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="block space-y-2 text-sm font-bold">
          <span>
            Descrição{' '}
            <span className="font-normal text-muted-foreground">
              (opcional)
            </span>
          </span>
          <Textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <p className="rounded-md border border-border bg-muted p-4 text-sm">
          Ao criar, o grupo ficará imediatamente visível para todos. Você será
          membro e receberá as permissões iniciais de gestão.
        </p>
        {create.isError && (
          <p role="alert" className="text-sm text-destructive">
            Não foi possível criar o grupo. Confira os dados e tente novamente.
          </p>
        )}
        <Button
          type="submit"
          disabled={create.isPending || editingPhoto || !name.trim()}
        >
          {create.isPending ? 'Criando…' : 'Criar grupo público'}
        </Button>
      </form>
    </PageContainer>
  )
}
