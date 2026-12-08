import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, GraduationCap, MoreHorizontal, Plus } from 'lucide-react'
import { PlanningSchedulePreview } from './components/PlanningSchedulePreview'
import { PlanningVisibilityDialog } from './components/PlanningVisibilityDialog'
import { SemesterPlanningExportDialog } from './components/SemesterPlanningExportDialog'
import {
  deleteSemesterPlanning,
  listSemesterPlannings,
  updateSemesterPlanningVisibility,
} from './data/semesterPlanningApi'
import {
  alternativePeriod,
  periodOrder,
  planningAlternative,
} from './model/planningAlternatives'
import type {
  PersistedSemesterPlanning,
  SemesterPlanningVisibility,
} from './data/semesterPlanningApi'
import type { PlanningAlternative } from './model/planningAlternatives'
import { getCurrentUser } from '@/features/identity/identityApi'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'
import { useOptionalAuth } from '@/auth/AuthProvider'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageContainer,
} from '@/components/PageLayout'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { ContextualSelect } from '@/components/patterns/ContextualSelect'
import { semesterDraftBootstrapKey } from '@/planning-drafts/data/planningDraftBootstrap'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'
import { pomiSdk } from '@/api/client'
import { useTheme } from '@/components/ThemeProvider'
import { PlanningCreationCard } from '@/features/home/PlanningCreationCard'

const visibilityLabels = {
  PRIVATE: 'Privado',
  FRIENDS: 'Amigos',
  PUBLIC: 'Público',
}
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim()
const periodLabel = (plan: PersistedSemesterPlanning) =>
  studyPeriodLabel({
    year: plan.studyPeriodYear,
    yearPeriod: plan.studyPeriodYearPeriod,
  })
const dateLabel = (value: string) =>
  new Date(value).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
type Action = {
  kind: 'rename' | 'duplicate' | 'delete' | 'share' | 'export'
  item: PlanningAlternative
}

export function SemesterPlanningSelectionPage() {
  const auth = useOptionalAuth()
  const sessionSubject = auth.sessionSubject ?? 'unknown-session'
  const navigate = useNavigate()
  const client = useQueryClient()
  const { resolvedTheme } = useTheme()
  const [search, setSearch] = useState('')
  const [period, setPeriod] = useState('all')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [action, setAction] = useState<Action>()
  const [name, setName] = useState('')
  const [visibility, setVisibility] =
    useState<SemesterPlanningVisibility>('PRIVATE')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const actionTrigger = useRef<HTMLElement | null>(null)
  const [openMenuPlanId, setOpenMenuPlanId] = useState<number | null>(null)
  const touchMenuGesture = useRef<{
    planId: number
    pointerId: number
    x: number
    y: number
    moved: boolean
  } | null>(null)
  const userQuery = useQuery({
    queryKey: privateQueryKeys.currentUser(sessionSubject),
    queryFn: () => getCurrentUser(auth.getAccessToken),
    enabled: auth.initialized && auth.isAuthenticated,
    retry: false,
  })
  const plansKey = privateQueryKeys.semesterPlannings(
    sessionSubject,
    userQuery.data?.userId,
  )
  const plansQuery = useQuery({
    queryKey: plansKey,
    queryFn: () =>
      listSemesterPlannings(userQuery.data!.userId!, auth.getAccessToken),
    enabled: Boolean(userQuery.data?.userId),
    retry: false,
  })
  const alternatives = useMemo(
    () => (plansQuery.data ?? []).map(planningAlternative),
    [plansQuery.data],
  )
  const groups = useMemo(() => {
    const map = new Map<string, Array<PlanningAlternative>>()
    for (const item of alternatives) {
      const key = alternativePeriod(item.plan)
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(item)
    }
    return [...map.entries()].sort(
      (a, b) =>
        b[1][0].plan.studyPeriodYear - a[1][0].plan.studyPeriodYear ||
        periodOrder[b[1][0].plan.studyPeriodYearPeriod] -
          periodOrder[a[1][0].plan.studyPeriodYearPeriod],
    )
  }, [alternatives])
  const relevant = groups[0]?.[0]
  const filtered = groups
    .filter(([key]) => period === 'all' || period === key)
    .map(
      ([key, items]) =>
        [
          key,
          items
            .filter((item) =>
              normalize(item.plan.name).includes(normalize(search)),
            )
            .sort(
              (a, b) =>
                Date.parse(b.plan.updatedAt) - Date.parse(a.plan.updatedAt),
            ),
        ] as const,
    )
    .filter(([, items]) => items.length)
  useEffect(() => {
    if (!auth.initialized || auth.isAuthenticated) return
    if (client.getQueryData(semesterDraftBootstrapKey))
      void navigate({
        to: '/planejamentos-de-semestre/$planejamentoId',
        params: { planejamentoId: 'rascunho' },
        replace: true,
      })
    else void navigate({ to: '/planejamentos-de-semestre/novo', replace: true })
  }, [auth.initialized, auth.isAuthenticated, navigate, client])
  function closeAction() {
    if (saving) return
    setAction(undefined)
    setError(undefined)
    requestAnimationFrame(() => actionTrigger.current?.focus())
  }
  function openAction(kind: Action['kind'], item: PlanningAlternative) {
    setAction({ kind, item })
    setName(
      kind === 'duplicate' ? `Cópia de ${item.plan.name}` : item.plan.name,
    )
    setVisibility(item.plan.visibility)
    setError(undefined)
  }
  async function saveAction() {
    if (!action || saving || !userQuery.data?.userId) return
    const userId = userQuery.data.userId
    setSaving(true)
    setError(undefined)
    try {
      if (action.kind === 'rename')
        await pomiSdk.app.periodPlans.update(
          userId,
          action.item.plan.id,
          { name: name.trim() },
          { getAccessToken: auth.getAccessToken },
        )
      if (action.kind === 'duplicate') {
        const original = action.item.plan
        const copy = await pomiSdk.app.periodPlans.create(
          userId,
          {
            name: name.trim(),
            studyPeriodId: original.studyPeriodId,
            classes: original.classes.map((item) => item.id),
            guide: {
              ...original.guide,
              manualCourseIds: [...original.guide.manualCourseIds],
            },
          },
          { getAccessToken: auth.getAccessToken },
        )
        setNotice(
          `“${copy.name}” criada como alternativa independente. Visibilidade: ${visibilityLabels[copy.visibility]}.`,
        )
      }
      if (action.kind === 'delete')
        await deleteSemesterPlanning(
          userId,
          action.item.plan.id,
          auth.getAccessToken,
        )
      if (action.kind === 'share') {
        const updated = await updateSemesterPlanningVisibility(
          userId,
          action.item.plan.id,
          visibility,
          auth.getAccessToken,
        )
        setAction({ kind: 'share', item: planningAlternative(updated) })
      }
      await client.invalidateQueries({ queryKey: plansKey })
      if (action.kind !== 'share') setAction(undefined)
      requestAnimationFrame(() => actionTrigger.current?.focus())
    } catch {
      setError(
        'Não foi possível concluir a ação. Suas escolhas foram mantidas; tente novamente.',
      )
    } finally {
      setSaving(false)
    }
  }
  function renderItem(item: PlanningAlternative) {
    return (
      <Card
        key={item.plan.id}
        className="relative grid min-w-0 grid-rows-[auto_auto_auto_auto] gap-x-3 gap-y-1 p-4 lg:row-span-4 lg:grid-rows-subgrid"
      >
        <div className="flex min-w-0 items-start gap-2">
          <div className="flex min-h-10 min-w-0 flex-1 items-center">
            <Link
              className="pomi-focus block break-words text-lg font-extrabold leading-snug [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-lg hover:text-primary focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring"
              to="/planejamentos-de-semestre/$planejamentoId"
              params={{ planejamentoId: String(item.plan.id) }}
            >
              {item.plan.name}
            </Link>
          </div>
          <Link
            className="pomi-focus relative z-10 inline-flex min-h-10 shrink-0 items-center text-xs font-bold text-primary"
            to="/planejamentos-de-semestre/$planejamentoId"
            params={{ planejamentoId: String(item.plan.id) }}
          >
            Abrir
          </Link>
          <DropdownMenu
            open={openMenuPlanId === item.plan.id}
            onOpenChange={(open) =>
              setOpenMenuPlanId(open ? item.plan.id : null)
            }
          >
            <DropdownMenuTrigger asChild>
              <Button
                ref={(node) => {
                  if (
                    node &&
                    actionTrigger.current?.dataset.plan === String(item.plan.id)
                  )
                    actionTrigger.current = node
                }}
                data-plan={item.plan.id}
                variant="ghost"
                size="icon"
                className="relative z-10 touch-pan-y"
                aria-label={`Ações de ${item.plan.name}`}
                onFocus={(event) => {
                  actionTrigger.current = event.currentTarget
                }}
                onPointerDownCapture={(event) => {
                  if (event.pointerType !== 'touch') return
                  touchMenuGesture.current = {
                    planId: item.plan.id,
                    pointerId: event.pointerId,
                    x: event.clientX,
                    y: event.clientY,
                    moved: false,
                  }
                  event.stopPropagation()
                }}
                onPointerMoveCapture={(event) => {
                  const gesture = touchMenuGesture.current
                  if (
                    !gesture ||
                    gesture.planId !== item.plan.id ||
                    gesture.pointerId !== event.pointerId
                  )
                    return
                  if (
                    Math.hypot(
                      event.clientX - gesture.x,
                      event.clientY - gesture.y,
                    ) > 10
                  ) {
                    gesture.moved = true
                    setOpenMenuPlanId(null)
                  }
                }}
                onPointerUpCapture={(event) => {
                  const gesture = touchMenuGesture.current
                  if (
                    !gesture ||
                    gesture.planId !== item.plan.id ||
                    gesture.pointerId !== event.pointerId
                  )
                    return
                  event.stopPropagation()
                  if (!gesture.moved)
                    setOpenMenuPlanId((current) =>
                      current === item.plan.id ? null : item.plan.id,
                    )
                  touchMenuGesture.current = null
                }}
                onPointerCancelCapture={() => {
                  if (touchMenuGesture.current?.planId === item.plan.id) {
                    touchMenuGesture.current = null
                    setOpenMenuPlanId(null)
                  }
                }}
              >
                <MoreHorizontal className="size-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() =>
                  void navigate({
                    to: '/planejamentos-de-semestre/$planejamentoId',
                    params: { planejamentoId: String(item.plan.id) },
                  })
                }
              >
                Abrir
              </DropdownMenuItem>
              {(['rename', 'duplicate', 'share', 'export'] as const).map(
                (kind, index) => (
                  <DropdownMenuItem
                    key={kind}
                    disabled={kind === 'export' && !item.meetings.length}
                    onSelect={() => openAction(kind, item)}
                  >
                    {
                      ['Renomear', 'Duplicar', 'Compartilhar', 'Exportar PNG'][
                        index
                      ]
                    }
                  </DropdownMenuItem>
                ),
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive"
                onSelect={() => openAction('delete', item)}
              >
                Excluir
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {item.plan.classes.length ? (
          <PlanningSchedulePreview item={item} />
        ) : (
          <div className="flex min-h-28 flex-col items-center justify-center rounded-md bg-muted/40 p-4 text-center">
            <CalendarDays
              aria-hidden="true"
              className="mb-2 size-6 text-muted-foreground"
            />
            <p className="text-sm font-semibold">Nenhuma turma selecionada</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Abra o planejamento para escolher turmas e montar seu horário.
            </p>
          </div>
        )}
        <div className="min-w-0 pb-2">
          {item.plan.classes.length > 0 && (
            <ul
              aria-label="Turmas selecionadas"
              className="flex flex-wrap gap-1.5"
            >
              {item.plan.classes.map((classItem) => (
                <li
                  key={classItem.id}
                  className="max-w-full rounded-sm border border-border/60 bg-muted px-1.5 py-0.5 text-xs font-bold [overflow-wrap:anywhere]"
                >
                  {classItem.courseCode} · {classItem.code}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-border/40 pt-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <CalendarDays aria-hidden="true" className="size-3.5" />
            {periodLabel(item.plan)}
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <GraduationCap aria-hidden="true" className="size-3.5" />
            {item.credits} {item.credits === 1 ? 'crédito' : 'créditos'}
          </span>
        </div>
      </Card>
    )
  }
  return (
    <PageContainer>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">
            Planejamentos de semestre
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Organize e retome suas alternativas de horário para cada período
            letivo.
          </p>
        </div>
        <Link className={buttonVariants()} to="/planejamentos-de-semestre/novo">
          <Plus className="size-4" />
          Novo planejamento
        </Link>
      </div>
      {notice && (
        <p
          role="status"
          className="mb-4 rounded-md border border-border p-3 text-sm"
        >
          {notice}
        </p>
      )}
      {!auth.initialized ||
      userQuery.isLoading ||
      (Boolean(userQuery.data?.userId) && plansQuery.isLoading) ? (
        <LoadingState label="Carregando planejamentos" />
      ) : userQuery.isError || plansQuery.isError ? (
        <ErrorState
          title="Não foi possível carregar seus planejamentos"
          description="Tente novamente para retomar suas alternativas."
          action={{
            label: 'Tentar novamente',
            onClick: () => {
              if (userQuery.isError) void userQuery.refetch()
              else void plansQuery.refetch()
            },
          }}
        />
      ) : alternatives.length === 0 ? (
        <div className="max-w-md">
          <PlanningCreationCard kind="semester" />
        </div>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_auto]">
            <Input
              className="min-w-0 sm:col-span-2 lg:col-span-1"
              aria-label="Buscar planejamentos pelo nome"
              placeholder="Buscar pelo nome"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <ContextualSelect
              label="Período letivo"
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'all', label: 'Todos os períodos' },
                ...groups.map(([key, items]) => ({
                  value: key,
                  label: periodLabel(items[0].plan),
                })),
              ]}
            />
          </div>
          {!filtered.length && (
            <EmptyState
              title="Nenhum planejamento encontrado"
              description="Tente outro nome ou período."
              action={{
                label: 'Limpar busca e filtro',
                onClick: () => {
                  setSearch('')
                  setPeriod('all')
                },
              }}
            />
          )}
          <div className="space-y-6">
            {filtered.map(([key, items]) => {
              const expanded =
                Boolean(search.trim()) ||
                period !== 'all' ||
                !(collapsed[key] ?? key !== relevant)
              return (
                <section key={key} aria-label={periodLabel(items[0].plan)}>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-2">
                    <button
                      className="pomi-focus flex min-h-10 flex-wrap items-baseline gap-x-2 gap-y-1 text-left"
                      aria-expanded={expanded}
                      onClick={() =>
                        setCollapsed((values) => ({
                          ...values,
                          [key]: expanded,
                        }))
                      }
                    >
                      <span className="text-lg font-extrabold">
                        {expanded ? '▾' : '▸'} {periodLabel(items[0].plan)}
                      </span>
                      <span className="text-sm font-normal text-muted-foreground">
                        {items.length} planejamento
                        {items.length === 1 ? '' : 's'}
                      </span>
                    </button>
                  </div>
                  {expanded && (
                    <div className="grid gap-4 lg:grid-cols-2">
                      {items.map(renderItem)}
                    </div>
                  )}
                </section>
              )
            })}
          </div>
        </>
      )}
      {action && ['rename', 'duplicate', 'delete'].includes(action.kind) && (
        <ResponsiveDialog
          open
          onOpenChange={(open) => {
            if (!open) closeAction()
          }}
          title={
            action.kind === 'rename'
              ? 'Renomear planejamento'
              : action.kind === 'duplicate'
                ? 'Duplicar planejamento'
                : 'Excluir planejamento'
          }
          description={
            action.kind === 'delete'
              ? `Excluir “${action.item.plan.name}” de ${periodLabel(action.item.plan)}? Editado em ${dateLabel(action.item.plan.updatedAt)}, com ${action.item.plan.classes.length} turmas. Esta ação não pode ser desfeita.`
              : action.kind === 'duplicate'
                ? 'A cópia será independente: alterações nela não modificarão o original. O compartilhamento do original não será copiado.'
                : 'Altere o nome para reconhecer esta alternativa.'
          }
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={saving} onClick={closeAction}>
                Cancelar
              </Button>
              <Button
                variant={action.kind === 'delete' ? 'destructive' : 'default'}
                disabled={saving || (action.kind !== 'delete' && !name.trim())}
                onClick={() => void saveAction()}
              >
                {saving
                  ? 'Salvando…'
                  : action.kind === 'delete'
                    ? 'Excluir'
                    : action.kind === 'duplicate'
                      ? 'Criar cópia'
                      : 'Salvar nome'}
              </Button>
            </div>
          }
        >
          {action.kind !== 'delete' && (
            <label className="block space-y-2 text-sm font-bold">
              Nome do planejamento
              <Input
                value={name}
                maxLength={120}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
        </ResponsiveDialog>
      )}
      {action?.kind === 'share' && (
        <>
          <PlanningVisibilityDialog
            open
            value={visibility}
            isSaving={saving}
            savedVisibility={action.item.plan.visibility}
            shareUrl={`${window.location.origin}/planejamentos-de-semestre/compartilhado/${action.item.plan.shareId}`}
            error={error}
            onOpenChange={(open) => {
              if (!open) closeAction()
            }}
            onValueChange={setVisibility}
            onSave={() => void saveAction()}
          />
        </>
      )}
      {action?.kind === 'export' && (
        <SemesterPlanningExportDialog
          data={action.item.data}
          initialTheme={resolvedTheme}
          onClose={closeAction}
        />
      )}
    </PageContainer>
  )
}
