import { useMemo, useState } from 'react'
import { Info } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import type {
  CourseId,
  CurriculumSelection,
  ElectiveCreditsRequirement,
} from '@pomi/planner-domain/curriculum'
import type { IntegralizationProjection } from '@pomi/planner-domain/integralization'
import type { IntegralizationInput } from '@/academic-record/integralization/model'
import type { useSemesterPlanner } from '../useSemesterPlanner'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  useIntegralization,
  useIntegralizationCatalog,
} from '@/academic-record/integralization/useIntegralization'
import {
  buildIntegralizationInput,
  historyCatalogYears,
  programForSelection,
  selectionForProfile,
} from '@/academic-record/integralization/model'
import { loadStaticData } from '@/catalog/data/curriculumPlannerApi'

export function useSemesterIntegralization(
  controller: ReturnType<typeof useSemesterPlanner>,
) {
  const { studentProfileQuery, courseAttemptsQuery, curriculumQuery, query } =
    controller.resources
  const { document, snapshot } = controller.session
  const guide = controller.guide
  const profile = studentProfileQuery.data
  const curriculumSelection =
    guide.guideMode === 'custom_curriculum'
      ? curriculumQuery.data?.selection
      : undefined
  const programSelection =
    guide.guideMode === 'program'
      ? {
          catalogProgramId: guide.programCatalogProgramId,
          catalogProgramVariantId: guide.programCatalogProgramVariantId,
          languageId: guide.programLanguageId,
        }
      : undefined
  const candidate = curriculumSelection ?? programSelection
  const selected = candidate?.catalogProgramId ? candidate : undefined
  const catalogId = selected ? undefined : (profile?.catalogId ?? undefined)
  const programId = selected ? undefined : (profile?.programId ?? undefined)
  const catalog = useQuery({
    queryKey: [
      'public',
      'integralization-semester-program-with-courses',
      selected?.catalogProgramId,
      catalogId,
      programId,
    ],
    enabled: Boolean(selected?.catalogProgramId || (catalogId && programId)),
    meta: {
      publicResources: ['catalog-programs', 'catalog-program', 'courses'],
    },
    retry: false,
    queryFn: async () => {
      const result = await loadStaticData(
        undefined,
        catalogId ? { catalogId } : undefined,
        true,
        programId,
      )
      if (!result.ok) throw new Error('Currículo indisponível')
      return result.value
    },
  })
  const selection: CurriculumSelection = selected
    ? {
        catalogProgramId: selected.catalogProgramId
          ? (String(
              selected.catalogProgramId,
            ) as CurriculumSelection['catalogProgramId'])
          : undefined,
        catalogProgramVariantId: selected.catalogProgramVariantId
          ? (String(
              selected.catalogProgramVariantId,
            ) as CurriculumSelection['catalogProgramVariantId'])
          : undefined,
        languageId: selected.languageId
          ? (String(selected.languageId) as CurriculumSelection['languageId'])
          : undefined,
      }
    : catalog.data
      ? selectionForProfile(catalog.data, profile)
      : {}
  const period = query.data?.studyPeriods.find(
    (item) => item.id === document.studyPeriodId,
  )
  const program = catalog.data
    ? programForSelection(catalog.data, selection)
    : undefined
  const details = useIntegralizationCatalog(
    program ? Number(program.catalog.id) : undefined,
    historyCatalogYears(courseAttemptsQuery.data ?? []),
  )
  const selectionKey = JSON.stringify(selection)
  const input = useMemo(
    () =>
      catalog.data
        ? buildIntegralizationInput({
            data: catalog.data,
            selection: JSON.parse(selectionKey) as CurriculumSelection,
            attempts: courseAttemptsQuery.data ?? [],
            catalog: details.data,
            historyAvailable: courseAttemptsQuery.isSuccess,
          })
        : undefined,
    [
      catalog.data,
      selectionKey,
      courseAttemptsQuery.data,
      courseAttemptsQuery.isSuccess,
      details.data,
    ],
  )
  const courseKey = JSON.stringify(
    [
      ...new Set(
        snapshot?.selectedClasses.map((item) => String(item.courseId)) ?? [],
      ),
    ].sort(),
  )
  const periods = useMemo(
    () => [
      {
        id: String(document.studyPeriodId ?? 'selected'),
        label: 'Semestre planejado',
        period,
        courses: (JSON.parse(courseKey) as Array<string>).map((courseId) => ({
          courseId: courseId as CourseId,
        })),
      },
    ],
    [courseKey, document.studyPeriodId, period],
  )
  const ready = Boolean(
    input && courseAttemptsQuery.isSuccess && details.isSuccess && period,
  )
  const computation = useIntegralization(
    ready ? input : undefined,
    periods,
    period,
  )
  const projection = ready ? computation?.result : undefined
  const result = projection?.periods[0]
  const state =
    catalog.isError ||
    details.isError ||
    courseAttemptsQuery.isError ||
    computation?.error
      ? 'Não foi possível calcular o impacto na integralização.'
      : !selected?.catalogProgramId && !(catalogId && programId)
        ? 'Defina um curso no guia para calcular o impacto na integralização.'
        : !period
          ? 'Defina o período letivo para calcular o impacto.'
          : !input && catalog.isSuccess
            ? 'Complete a seleção de curso e modalidade no guia.'
            : !courseAttemptsQuery.isSuccess &&
                courseAttemptsQuery.fetchStatus === 'idle'
              ? 'Histórico indisponível para calcular o impacto na integralização.'
              : !result
                ? 'Calculando impacto na integralização…'
                : undefined
  const balances = semesterElectiveBalances(input, projection)
  const partialReasons = [
    ...new Set([
      ...(input && !input.completeSelection
        ? ['Selecione a modalidade e a língua exigidas pelo currículo.']
        : []),
      ...(result?.after.issues ?? []),
    ]),
  ]
  return {
    result,
    state,
    balances,
    partial: partialReasons.length > 0,
    partialReasons,
    program,
    profile,
    hasSelection: Boolean(snapshot?.selectedClasses.length),
    extensionGain: result
      ? result.after.extensionHours - result.before.extensionHours
      : 0,
  }
}

export function semesterElectiveBalances(
  input?: IntegralizationInput,
  projection?: IntegralizationProjection,
) {
  const result = projection?.periods[0]
  const balances = new Map<string, string>()
  if (result && input) {
    const sourceIndexes = new Map<string, number>()
    input.blocks.electives.forEach((requirement, position) => {
      const source = JSON.stringify(requirement.source)
      const index = sourceIndexes.get(source) ?? 0
      sourceIndexes.set(source, index + 1)
      const before = result.before.electives.find(
        (item) => item.requirementIndex === position,
      )
      const after = result.after.electives.find(
        (item) => item.requirementIndex === position,
      )
      const current = projection.current.electives.find(
        (item) => item.requirementIndex === position,
      )
      if (!before || !after || !current) return
      balances.set(
        electiveBalanceKey(requirement, index),
        before.remainingCredits === 0 && after.remainingCredits === 0
          ? current.remainingCredits === 0
            ? 'Concluído'
            : 'Concluído com aprovação nas disciplinas cursando'
          : before.remainingCredits === after.remainingCredits
            ? `Faltam ${before.remainingCredits} créditos`
            : after.remainingCredits === 0
              ? `Faltam ${before.remainingCredits} créditos · Conclui com esta seleção`
              : `Faltam ${before.remainingCredits} créditos → ${after.remainingCredits} após aprovação`,
      )
    })
  }
  return balances
}

function electiveBalanceKey(
  requirement: ElectiveCreditsRequirement,
  index: number,
) {
  return `${JSON.stringify(requirement.source)}:${index}`
}

function EstimateInfo({
  reasons,
  partial,
}: {
  reasons: ReadonlyArray<string>
  partial: boolean
}) {
  const [open, setOpen] = useState(false)
  const label = partial
    ? 'Por que a estimativa é parcial?'
    : 'Premissas do cálculo'
  return (
    <span className="inline-flex items-center gap-1 align-middle">
      {partial && <span className="font-semibold">Estimativa parcial</span>}
      <TooltipProvider delayDuration={200}>
        <Tooltip open={open} onOpenChange={setOpen}>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="pomi-focus inline-flex size-6 shrink-0 items-center justify-center rounded-sm hover:text-foreground"
              aria-label={label}
              onClick={() => setOpen(true)}
            >
              <Info className="size-3.5" aria-hidden="true" />
            </button>
          </TooltipTrigger>
          <TooltipContent
            className="max-h-72 max-w-[min(22rem,calc(100vw-2rem))] space-y-2 overflow-y-auto text-xs font-normal"
            side="top"
          >
            <p className="font-semibold">{label}</p>
            {reasons.length > 0 && (
              <ul className="list-disc space-y-1 pl-4">
                {reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
            <p>
              A projeção presume aprovação nas disciplinas selecionadas e nas
              matrículas de períodos anteriores. As disciplinas selecionadas
              substituem a matrícula do período planejado no cálculo.
            </p>
            <p>
              Os créditos úteis dependem dos requisitos e da distribuição entre
              blocos eletivos. Uma aprovação já registrada não acrescenta
              créditos novamente.
            </p>
            <p>
              O resultado não garante aprovação, matrícula ou conclusão oficial
              do curso.
            </p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </span>
  )
}

export function SemesterElectiveBalance({
  impact,
  requirement,
  index,
}: {
  impact: ReturnType<typeof useSemesterIntegralization>
  requirement: ElectiveCreditsRequirement
  index: number
}) {
  const balance = impact.balances.get(electiveBalanceKey(requirement, index))
  return (
    <span className="text-xs font-normal tracking-normal text-muted-foreground normal-case">
      {' · '}
      {balance ?? impact.state ?? 'Saldo indisponível'}
    </span>
  )
}

export function SemesterIntegralization({
  impact,
  onConfigure,
  hasEnrollmentImpediments = false,
}: {
  impact: ReturnType<typeof useSemesterIntegralization>
  onConfigure: () => void
  hasEnrollmentImpediments?: boolean
}) {
  if (!impact.hasSelection) return null
  const { result, program, profile } = impact
  const differentProgram =
    program &&
    (Number(program.catalog.id) !== profile?.catalogId ||
      Number(program.program.id) !== profile.programId)
  const percentage = (value: number | null) =>
    value == null
      ? '—'
      : `${(value * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
  const before = result?.before.cp.value
  const after = result?.after.cp.value
  const base = Math.max(0, Math.min(100, (before ?? 0) * 100))
  const projected = Math.max(0, Math.min(100, (after ?? 0) * 100))
  const gain = result
    ? result.after.earnedCredits - result.before.earnedCredits
    : 0
  return (
    <section
      className="space-y-3 rounded-lg border-2 border-strong-border bg-card p-3 sm:px-4"
      aria-label="Impacto na integralização"
    >
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-0.5">
        <h3 className="text-sm font-bold">Impacto na integralização</h3>
        <Link
          to="/situacao-do-curso"
          search={{ tab: 'curriculum' }}
          className="pomi-focus max-w-40 text-right text-xs text-primary underline sm:max-w-none"
        >
          Ver integralização do curso
          {differentProgram ? ' do vínculo acadêmico' : ''}
        </Link>
        {program && (
          <p className="col-span-2 text-xs text-muted-foreground">
            {program.program.code} · {program.program.name} · Catálogo{' '}
            {program.catalog.year}
          </p>
        )}
      </header>
      {impact.state ? (
        <p role="status" className="text-xs text-muted-foreground">
          {impact.state}
          {!program && (
            <Button variant="ghost" size="sm" onClick={onConfigure}>
              Configurar guia
            </Button>
          )}
        </p>
      ) : (
        result && (
          <>
            <dl className="flex flex-wrap items-start gap-x-6 gap-y-2">
              <div className="min-w-0 flex-1 basis-28">
                <dt className="text-xs text-muted-foreground">
                  Créditos úteis adicionais
                </dt>
                <dd className="mt-0.5 text-base font-bold tabular-nums sm:text-lg">
                  {gain >= 0 ? '+' : ''}
                  {gain} créditos
                </dd>
              </div>
              <div className="min-w-0 flex-1 basis-28">
                <dt className="text-xs text-muted-foreground">
                  Obrigatórias atendidas
                </dt>
                <dd className="mt-0.5 text-base font-bold tabular-nums sm:text-lg">
                  {
                    result.before.mandatory.filter(
                      (item, index) =>
                        !item.satisfied &&
                        result.after.mandatory[index]?.satisfied,
                    ).length
                  }{' '}
                  disciplinas
                </dd>
              </div>
              <div className="min-w-0 flex-[1.5] basis-48">
                <dt className="text-xs text-muted-foreground">
                  Progressão curricular
                </dt>
                <dd className="mt-0.5 text-lg font-extrabold tabular-nums sm:text-xl">
                  {percentage(result.before.cp.value)} →{' '}
                  {percentage(result.after.cp.value)}
                </dd>
              </div>
              {impact.extensionGain > 0 && (
                <div className="min-w-0 flex-1 basis-28">
                  <dt className="text-xs text-muted-foreground">
                    Extensão adicional
                  </dt>
                  <dd className="mt-0.5 text-base font-bold tabular-nums sm:text-lg">
                    +{impact.extensionGain} h
                  </dd>
                </div>
              )}
            </dl>
            {before != null && after != null && (
              <div className="space-y-1.5">
                <svg
                  role="img"
                  aria-label={`Progressão curricular: ${percentage(before)} antes do semestre; ${percentage(after)} após aprovação nas selecionadas; ${percentage(Math.max(0, 1 - after))} restante.`}
                  viewBox="0 0 100 3"
                  preserveAspectRatio="none"
                  className="h-2 w-full overflow-hidden rounded-sm bg-muted"
                >
                  <rect
                    width={Math.min(base, projected)}
                    height="3"
                    className="fill-primary"
                  />
                  {projected > base && (
                    <rect
                      x={base}
                      width={projected - base}
                      height="3"
                      className="fill-primary/35"
                    />
                  )}
                  {projected < base && (
                    <rect
                      x={projected}
                      width={base - projected}
                      height="3"
                      className="fill-destructive/35"
                    />
                  )}
                </svg>
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 bg-primary" aria-hidden="true" />
                    {projected < base ? 'Após seleção' : 'Anterior'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className={
                        projected < base
                          ? 'h-2 w-2 bg-destructive/35'
                          : 'h-2 w-2 bg-primary/35'
                      }
                      aria-hidden="true"
                    />
                    {projected < base ? 'Redução projetada' : 'Com a seleção'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 bg-muted" aria-hidden="true" />
                    Restante
                  </span>
                </p>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              {hasEnrollmentImpediments
                ? 'A projeção inclui disciplinas com impedimentos de matrícula.'
                : 'Estimativa com aprovação nas disciplinas selecionadas e nas matrículas anteriores.'}{' '}
              <EstimateInfo
                partial={impact.partial}
                reasons={impact.partialReasons}
              />
            </p>
          </>
        )
      )}
    </section>
  )
}
