import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useBlocker } from '@tanstack/react-router'
import { useId, useState } from 'react'
import { groupApi } from './data/groupApi'
import { displayLocalDateTime, preserveUnchangedInstant } from './dateFields'
import { Failure } from './EditorFeedback'
import { LocalDateTimeField } from './LocalDateTimeField'
import { formatEventDate } from './presentation'
import type {
  GroupPositionDetail,
  GroupPositionOption,
  updateUserGroupPositionsInput,
} from '@ominira/pomi-sdk/generated/app'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { LoadingState } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Changes = updateUserGroupPositionsInput['body']
type Context = {
  userId: number
  groupId: number
  membershipId: number
  managed?: boolean
}

function PositionForm({
  position,
  options,
  save,
  close,
  pending,
  failed,
}: {
  position?: GroupPositionDetail
  options: ReadonlyArray<GroupPositionOption>
  save: (changes: Changes) => void
  close: () => void
  pending: boolean
  failed: boolean
}) {
  const fieldId = useId()
  const initialStart = displayLocalDateTime(position?.startedAt ?? null)
  const initialEnd = displayLocalDateTime(position?.endedAt ?? null)
  const [title, setTitle] = useState(position?.title ?? '')
  const [source, setSource] = useState(
    position?.definitionId ? 'catalogue' : 'custom',
  )
  const [definitionId, setDefinitionId] = useState(
    String(position?.definitionId ?? ''),
  )
  const [sourceChanged, setSourceChanged] = useState(false)
  const [startDate, setStartDate] = useState(initialStart.date)
  const [startTime, setStartTime] = useState(initialStart.time)
  const [endDate, setEndDate] = useState(initialEnd.date)
  const [endTime, setEndTime] = useState(initialEnd.time)
  const [sortOrder, setSortOrder] = useState(String(position?.sortOrder ?? 0))
  const [error, setError] = useState('')
  const dirty =
    sourceChanged ||
    title !== (position?.title ?? '') ||
    startDate !== initialStart.date ||
    startTime !== initialStart.time ||
    endDate !== initialEnd.date ||
    endTime !== initialEnd.time ||
    sortOrder !== String(position?.sortOrder ?? 0)
  useBlocker({
    disabled: !dirty,
    enableBeforeUnload: dirty,
    shouldBlockFn: () =>
      !window.confirm('Descartar alterações não salvas do cargo?'),
  })
  const keepsReference = Boolean(position?.definitionId && !sourceChanged)
  return (
    <form
      className="space-y-4 rounded-md border border-border p-4"
      onSubmit={(event) => {
        event.preventDefault()
        const start = preserveUnchangedInstant(
          startDate,
          startTime,
          position?.startedAt ?? null,
        )
        const end = preserveUnchangedInstant(
          endDate,
          endTime,
          position?.endedAt ?? null,
        )
        if (start.error || end.error) {
          setError(start.error ? `Início: ${start.error}` : `Fim: ${end.error}`)
          return
        }
        if (
          start.value &&
          end.value &&
          Date.parse(end.value) < Date.parse(start.value)
        ) {
          setError('O fim não pode anteceder o início.')
          return
        }
        if (!Number.isSafeInteger(Number(sortOrder))) {
          setError('A ordem deve ser um número inteiro.')
          return
        }
        const selected = Number(definitionId)
        if (
          source === 'catalogue' &&
          !keepsReference &&
          (!selected || !options.some((option) => option.id === selected))
        ) {
          setError('Escolha um cargo disponível do grupo.')
          return
        }
        if (source === 'custom' && !title.trim()) {
          setError('Escreva o nome do cargo.')
          return
        }
        const fields = {
          startedAt: start.value,
          endedAt: end.value,
          sortOrder: Number(sortOrder),
        }
        const value = keepsReference
          ? fields
          : source === 'catalogue'
            ? { ...fields, definitionId: selected }
            : { ...fields, definitionId: null, title: title.trim() }
        setError('')
        save(
          position
            ? { update: [{ id: position.id, ...value }] }
            : { add: [value] },
        )
      }}
    >
      <h4 className="font-extrabold">
        {position ? 'Editar cargo público' : 'Adicionar cargo público'}
      </h4>
      <fieldset className="space-y-2">
        <legend className="text-sm font-bold">Como informar o cargo</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex min-h-10 items-center gap-2">
            <input
              type="radio"
              name={`${fieldId}-source`}
              checked={source === 'catalogue'}
              onChange={() => {
                setSource('catalogue')
                setSourceChanged(true)
              }}
            />{' '}
            Cargo do grupo
          </label>
          <label className="flex min-h-10 items-center gap-2">
            <input
              type="radio"
              name={`${fieldId}-source`}
              checked={source === 'custom'}
              onChange={() => {
                setSource('custom')
                setSourceChanged(true)
              }}
            />{' '}
            Escrever cargo
          </label>
        </div>
      </fieldset>
      {source === 'custom' ? (
        <label className="block text-sm font-bold">
          Nome do cargo
          <Input
            value={title}
            maxLength={120}
            required
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
      ) : (
        <div className="space-y-2">
          <label
            htmlFor={`${fieldId}-definition`}
            className="block text-sm font-bold"
          >
            Cargo cadastrado pelo grupo
          </label>
          <select
            id={`${fieldId}-definition`}
            value={definitionId}
            className="pomi-focus min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm"
            onChange={(event) => {
              setDefinitionId(event.target.value)
              setSourceChanged(true)
            }}
          >
            <option value="">Escolha um cargo</option>
            {position?.definitionId &&
              !options.some(
                (option) => option.id === position.definitionId,
              ) && (
                <option value={position.definitionId} disabled>
                  {position.title} · desativado
                </option>
              )}
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
          {keepsReference && (
            <p className="text-xs text-muted-foreground">
              Título preservado neste período: {position?.title}. Editar datas
              não altera esse nome.
            </p>
          )}
          {keepsReference &&
            options.some(
              (option) =>
                option.id === position?.definitionId &&
                option.name !== position.title,
            ) && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSourceChanged(true)}
              >
                Usar nome atual do catálogo
              </Button>
            )}
          {!options.length && (
            <p className="text-sm text-muted-foreground">
              O grupo não tem cargos disponíveis. Você pode escrever seu cargo.
            </p>
          )}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <LocalDateTimeField
          label="Início (opcional)"
          date={startDate}
          time={startTime}
          onDateChange={setStartDate}
          onTimeChange={setStartTime}
        />
        <LocalDateTimeField
          label="Fim (opcional)"
          date={endDate}
          time={endTime}
          onDateChange={setEndDate}
          onTimeChange={setEndTime}
        />
      </div>
      <label className="block max-w-40 text-sm font-bold">
        Ordem de exibição
        <Input
          type="number"
          step={1}
          value={sortOrder}
          onChange={(event) => setSortOrder(event.target.value)}
          required
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {failed && (
        <Failure message="Não foi possível salvar o cargo. Confira os dados e sua permissão." />
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          Salvar cargo
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={close}
        >
          Fechar edição
        </Button>
      </div>
    </form>
  )
}

export function GroupPositionEditor({
  userId,
  groupId,
  membershipId,
  managed = false,
}: Context) {
  const auth = useOptionalAuth()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<number | 'new'>()
  const [notice, setNotice] = useState('')
  const base = [
    'private',
    auth.sessionSubject,
    'user',
    userId,
    'groups',
  ] as const
  const positionKey = [
    ...base,
    groupId,
    'positions',
    membershipId,
    managed ? 'managed' : 'own',
  ]
  const positions = useQuery({
    queryKey: positionKey,
    queryFn: () =>
      managed
        ? groupApi.managedPositions(
            userId,
            groupId,
            membershipId,
            auth.getAccessToken,
          )
        : groupApi.ownPositions(userId, membershipId, auth.getAccessToken),
    retry: false,
  })
  const options = useQuery({
    queryKey: [...base, groupId, 'position-options'],
    queryFn: () =>
      groupApi.positionOptions(userId, groupId, auth.getAccessToken),
    retry: false,
  })
  const mutation = useMutation({
    mutationFn: (body: Changes) =>
      managed
        ? groupApi.updateManagedPositions(
            userId,
            groupId,
            membershipId,
            body,
            auth.getAccessToken,
          )
        : groupApi.updateOwnPositions(
            userId,
            membershipId,
            body,
            auth.getAccessToken,
          ),
    onSuccess: (_result, changes) => {
      setEditing(undefined)
      setNotice(
        changes.remove?.length
          ? 'Cargo público removido.'
          : 'Cargo público salvo.',
      )
      void queryClient.invalidateQueries({ queryKey: positionKey })
      void queryClient.invalidateQueries({ queryKey: [...base, 'memberships'] })
      void queryClient.invalidateQueries({
        queryKey: [...base, groupId, 'members'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['public', 'groups', groupId, 'members'],
      })
      void queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === 'public' &&
          query.queryKey[1] === 'group-memberships' &&
          Array.isArray(query.state.data) &&
          query.state.data.some(
            (row: unknown) =>
              typeof row === 'object' &&
              row !== null &&
              'id' in row &&
              row.id === membershipId &&
              'groupId' in row &&
              row.groupId === groupId,
          ),
      })
    },
  })
  return (
    <section className="space-y-3" aria-label="Cargos públicos">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-extrabold">Cargos públicos</h3>
        {editing === undefined && (
          <Button
            size="sm"
            variant="outline"
            disabled={
              positions.isPending ||
              positions.isError ||
              options.isPending ||
              options.isError
            }
            onClick={() => {
              mutation.reset()
              setEditing('new')
              setNotice('')
            }}
          >
            Adicionar cargo
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Cargos descrevem sua atuação e não concedem acesso administrativo. A
        visibilidade do vínculo é uma escolha separada.
      </p>
      {positions.isPending ? (
        <LoadingState label="Carregando cargos" />
      ) : positions.isError ? (
        <div className="space-y-2">
          <Failure message="Não foi possível carregar os cargos." />
          <Button variant="outline" onClick={() => void positions.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : positions.data.length ? (
        <ul className="space-y-2">
          {positions.data.map((position) => (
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
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={
                    mutation.isPending ||
                    editing !== undefined ||
                    options.isPending ||
                    options.isError
                  }
                  onClick={() => {
                    mutation.reset()
                    setEditing(position.id)
                    setNotice('')
                  }}
                >
                  Editar
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={mutation.isPending || editing !== undefined}
                  onClick={() => {
                    if (window.confirm(`Remover o cargo ${position.title}?`))
                      mutation.mutate({ remove: [position.id] })
                  }}
                >
                  Remover cargo
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nenhum cargo público informado.
        </p>
      )}
      {options.isError && (
        <div className="space-y-2">
          <Failure message="Não foi possível carregar as opções de cargos do grupo." />
          <Button variant="outline" onClick={() => void options.refetch()}>
            Tentar opções novamente
          </Button>
        </div>
      )}
      {editing !== undefined && (
        <PositionForm
          key={String(editing)}
          position={
            editing === 'new'
              ? undefined
              : positions.data?.find((position) => position.id === editing)
          }
          options={options.data ?? []}
          save={(changes) => mutation.mutate(changes)}
          close={() => {
            setEditing(undefined)
            mutation.reset()
          }}
          pending={mutation.isPending}
          failed={mutation.isError}
        />
      )}
      {editing === undefined && mutation.isError && (
        <Failure message="Não foi possível remover o cargo. Confira sua permissão e tente novamente." />
      )}
      {notice && (
        <p role="status" className="text-sm font-semibold">
          {notice}
        </p>
      )}
    </section>
  )
}
