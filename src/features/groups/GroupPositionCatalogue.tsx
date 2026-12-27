import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useBlocker } from '@tanstack/react-router'
import { useState } from 'react'
import { groupApi } from './data/groupApi'
import { Failure } from './EditorFeedback'
import { useGroupManagement } from './GroupManagementLayout'
import type { GroupPositionDefinition } from '@ominira/pomi-sdk/generated/app'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { LoadingState } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

function DefinitionForm({
  initial,
  pending,
  failed,
  save,
  close,
}: {
  initial?: GroupPositionDefinition
  pending: boolean
  failed: boolean
  save: (name: string, order: number) => void
  close: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [order, setOrder] = useState(String(initial?.sortOrder ?? 0))
  const dirty =
    name !== (initial?.name ?? '') || order !== String(initial?.sortOrder ?? 0)
  useBlocker({
    disabled: !dirty && !pending,
    enableBeforeUnload: dirty || pending,
    shouldBlockFn: () =>
      pending ||
      !window.confirm('Descartar alterações não salvas do cargo público?'),
  })
  return (
    <form
      className="space-y-4 rounded-md border border-border p-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (name.trim() && Number.isSafeInteger(Number(order)))
          save(name.trim(), Number(order))
      }}
    >
      <h4 className="font-bold">
        {initial ? 'Editar cargo do grupo' : 'Cadastrar cargo público'}
      </h4>
      <label className="block text-sm font-bold">
        Nome do cargo
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={120}
          required
        />
      </label>
      <label className="block max-w-40 text-sm font-bold">
        Ordem de exibição
        <Input
          type="number"
          step={1}
          value={order}
          onChange={(event) => setOrder(event.target.value)}
          required
        />
      </label>
      <p className="text-xs text-muted-foreground">
        Renomear altera as escolhas futuras. Os títulos já registrados nos
        vínculos permanecem como estão.
      </p>
      {failed && (
        <Failure message="Não foi possível salvar o cargo. Confira se o nome já existe e se você ainda tem acesso." />
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          disabled={
            pending || !name.trim() || !Number.isSafeInteger(Number(order))
          }
        >
          Salvar cargo do grupo
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={close}
        >
          Cancelar
        </Button>
      </div>
    </form>
  )
}

export function GroupPositionCatalogue() {
  const { group, userId } = useGroupManagement()
  const auth = useOptionalAuth()
  const queryClient = useQueryClient()
  const [active, setActive] = useState(true)
  const [editing, setEditing] = useState<GroupPositionDefinition | 'new'>()
  const [notice, setNotice] = useState('')
  const base = [
    'private',
    auth.sessionSubject,
    'user',
    userId,
    'groups',
    group.id,
  ] as const
  const definitions = useQuery({
    queryKey: [...base, 'position-definitions', active],
    queryFn: () =>
      groupApi.positionDefinitions(
        userId,
        group.id,
        active,
        auth.getAccessToken,
      ),
    retry: false,
  })
  const update = useMutation({
    mutationFn: ({
      id,
      name,
      sortOrder,
      isActive,
    }: {
      id?: number
      name?: string
      sortOrder?: number
      isActive?: boolean
    }) =>
      id
        ? groupApi.updatePositionDefinition(
            userId,
            group.id,
            id,
            { name, sortOrder, isActive },
            auth.getAccessToken,
          )
        : groupApi.createPositionDefinition(
            userId,
            group.id,
            { name: name!, sortOrder },
            auth.getAccessToken,
          ),
    onSuccess: (_value, variables) => {
      setEditing(undefined)
      setNotice(
        variables.isActive === false
          ? 'Cargo desativado. As ocupações anteriores foram preservadas.'
          : variables.isActive === true
            ? 'Cargo reativado.'
            : 'Catálogo atualizado.',
      )
      for (const key of [
        'position-definitions',
        'position-options',
        'invitation-links',
      ])
        void queryClient.invalidateQueries({ queryKey: [...base, key] })
    },
  })
  return (
    <section className="space-y-4" aria-label="Catálogo de cargos públicos">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold">Cargos públicos do grupo</h3>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Cadastre opções para descrever a atuação dos integrantes. Estes
            cargos não concedem permissões. Cada pessoa também pode escrever seu
            próprio cargo.
          </p>
        </div>
        {editing === undefined && (
          <Button
            variant="outline"
            onClick={() => {
              setEditing('new')
              update.reset()
              setNotice('')
            }}
          >
            Cadastrar cargo
          </Button>
        )}
      </div>
      <div className="flex gap-2" aria-label="Estado dos cargos">
        <Button
          variant={active ? 'default' : 'outline'}
          size="sm"
          aria-pressed={active}
          disabled={editing !== undefined || update.isPending}
          onClick={() => setActive(true)}
        >
          Ativos
        </Button>
        <Button
          variant={!active ? 'default' : 'outline'}
          size="sm"
          aria-pressed={!active}
          disabled={editing !== undefined || update.isPending}
          onClick={() => setActive(false)}
        >
          Desativados
        </Button>
      </div>
      {definitions.isPending ? (
        <LoadingState label="Carregando catálogo de cargos" />
      ) : definitions.isError ? (
        <div className="space-y-2">
          <Failure message="Não foi possível carregar o catálogo de cargos." />
          <Button variant="outline" onClick={() => void definitions.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : definitions.data.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {definitions.data.map((definition) => (
            <li
              key={definition.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <p className="font-bold">{definition.name}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={update.isPending || editing !== undefined}
                  onClick={() => {
                    setEditing(definition)
                    update.reset()
                    setNotice('')
                  }}
                >
                  Editar cargo
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={update.isPending || editing !== undefined}
                  onClick={() => {
                    if (
                      definition.isActive &&
                      !window.confirm(
                        `Desativar ${definition.name}? Ocupações existentes serão mantidas. Links com esse cargo fixo deixarão de aceitar novos ingressos.`,
                      )
                    )
                      return
                    update.mutate({
                      id: definition.id,
                      isActive: !definition.isActive,
                    })
                  }}
                >
                  {definition.isActive ? 'Desativar' : 'Reativar'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {active
            ? 'Nenhum cargo cadastrado disponível.'
            : 'Nenhum cargo desativado.'}
        </p>
      )}
      {editing !== undefined && (
        <DefinitionForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? undefined : editing}
          pending={update.isPending}
          failed={update.isError}
          close={() => {
            setEditing(undefined)
            update.reset()
          }}
          save={(name, sortOrder) =>
            update.mutate({
              id: editing === 'new' ? undefined : editing.id,
              name,
              sortOrder,
            })
          }
        />
      )}
      {editing === undefined && update.isError && (
        <Failure message="Não foi possível alterar o estado do cargo." />
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
    </section>
  )
}
