import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  Rows3,
  Table2,
} from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { courseMatchesSelector } from '@pomi/planner-domain/curriculum'
import { isApprovedOccurrence } from '@pomi/planner-domain/integralization'
import { IntegralizationDetails } from './IntegralizationDetails'
import { IntegralizationSuggestion } from './IntegralizationSuggestion'
import {
  IntegralizationCourseDetailsProvider,
  useOpenIntegralizationCourse,
} from './IntegralizationCourseDetails'
import type {
  IntegralizationInput,
  IntegralizationProjection,
  IntegralizationResult,
  Metric,
  SimulationPeriod,
} from '@pomi/planner-domain/integralization'
import type {
  CourseId,
  CurriculumSelection,
} from '@pomi/planner-domain/curriculum'
import { CompactVisual } from '@/components/CompactCourseVisual'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'

const CourseSituationView = createContext(false)

export function metricLabel(metric: Metric) {
  if (metric.status === 'notApplicable') return 'Não se aplica'
  if (metric.value === null) return 'Indisponível'
  return `${metric.status === 'incomplete' ? '≈ ' : ''}${metric.value.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`
}
function percent(metric: Metric) {
  return metric.value == null
    ? metricLabel(metric)
    : `${metric.status === 'incomplete' ? '≈ ' : ''}${(metric.value * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}
function courseSituationMetricLabel(metric?: Metric) {
  if (!metric) return '—'
  if (metric.status === 'notApplicable') return 'Não se aplica'
  return metric.value == null ? '—' : metricLabel(metric)
}
function courseSituationPercent(metric: Metric) {
  if (metric.status === 'notApplicable') return 'Não se aplica'
  return metric.value == null ? '—' : percent(metric)
}
export function IntegralizationIndicators({
  result,
  enrollment,
  hypothetical = false,
  current,
  courseSituation = false,
  cpeEstimated = false,
}: {
  result: IntegralizationResult
  enrollment?: IntegralizationResult
  hypothetical?: boolean
  current?: IntegralizationResult
  courseSituation?: boolean
  cpeEstimated?: boolean
}) {
  const metrics: Array<[string, string, Metric | undefined]> = [
    ['CP', 'Progressão atual', current?.cp ?? result.cp],
    ...(hypothetical
      ? [
          ['CP projetado', 'Ao final do cenário', result.cp] as [
            string,
            string,
            Metric,
          ],
        ]
      : []),
    ['CPF', 'Se aprovado nas disciplinas em curso', enrollment?.cp],
    ['CR', 'Coeficiente de rendimento', current?.cr ?? result.cr],
    [
      'CPE',
      hypothetical ? 'Progressão esperada no cenário' : 'Progressão esperada',
      result.cpe,
    ],
    [
      'CRP',
      courseSituation
        ? 'Rendimento padronizado · dados da turma indisponíveis'
        : 'Rendimento padronizado',
      undefined,
    ],
    ...(!courseSituation
      ? [
          ['CPEx', 'Extensão confirmada', current?.cpex ?? result.cpex] as [
            string,
            string,
            Metric,
          ],
          [
            'CPFEx',
            'Extensão se aprovado nas disciplinas em curso',
            enrollment?.cpex,
          ] as [string, string, Metric | undefined],
        ]
      : []),
    ...(hypothetical
      ? [
          ['CPEx projetado', 'Extensão no cenário', result.cpex] as [
            string,
            string,
            Metric,
          ],
        ]
      : []),
    ...(hypothetical
      ? [
          ['CR projetado', 'Depende das notas estimadas', result.cr] as [
            string,
            string,
            Metric,
          ],
        ]
      : []),
  ]
  return (
    <dl
      className={
        courseSituation
          ? 'flex flex-wrap gap-x-6 gap-y-2'
          : 'grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3 lg:grid-cols-5'
      }
    >
      {metrics
        .filter(
          ([label]) =>
            !courseSituation || !['CP', 'CPF', 'CRP'].includes(label),
        )
        .map(([label, description, metric]) => (
          <div
            key={label}
            className={
              courseSituation
                ? 'flex flex-wrap items-baseline gap-x-2 gap-y-0.5'
                : undefined
            }
          >
            <dt className="text-xs text-muted-foreground">
              <span className="font-bold text-foreground">{label}</span> ·{' '}
              {description}
              {label === 'CPE' && cpeEstimated && metric?.value != null && (
                <Dialog>
                  <DialogTrigger asChild>
                    <button
                      type="button"
                      className="pomi-focus ml-1 inline-flex align-middle"
                      aria-label="Sobre a estimativa do CPE"
                    >
                      <Info className="size-3.5" aria-hidden="true" />
                    </button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Estimativa do CPE</DialogTitle>
                      <DialogDescription>
                        CPE estimado a partir do ano de ingresso até o semestre
                        atual, considerando ingresso no 1º semestre e sem
                        considerar trancamentos.
                      </DialogDescription>
                    </DialogHeader>
                  </DialogContent>
                </Dialog>
              )}
            </dt>
            <dd
              className={
                courseSituation
                  ? 'text-sm font-bold tabular-nums'
                  : 'mt-0.5 text-base font-bold tabular-nums'
              }
              title={metric?.reasons.join(' ')}
            >
              {label === 'CRP'
                ? '—'
                : label === 'CR projetado' && metric?.status !== 'calculated'
                  ? 'Sem notas/dados suficientes'
                  : courseSituation &&
                      metric?.value === null &&
                      metric.status !== 'notApplicable'
                    ? '—'
                    : metric
                      ? metricLabel(metric)
                      : '—'}
            </dd>
            {!metric && label === 'CRP' && (
              <dd className="text-xs text-muted-foreground">
                Depende do CR médio e desvio padrão da turma.
              </dd>
            )}
            {courseSituation &&
              metric?.value === null &&
              metric.status !== 'notApplicable' &&
              metric.reasons.length > 0 && (
                <dd className="w-full text-xs text-muted-foreground">
                  {metric.reasons.join(' ')}
                </dd>
              )}
            {courseSituation && label === 'CPF' && !metric && (
              <dd className="text-xs text-muted-foreground">
                Sem disciplinas cursando na matrícula atual.
              </dd>
            )}
          </div>
        ))}
    </dl>
  )
}
export function IntegralizationProgress({
  result,
  enrollment,
  projected = false,
  courseSituation = false,
}: {
  result: IntegralizationResult
  enrollment?: IntegralizationResult
  projected?: boolean
  courseSituation?: boolean
}) {
  const gain = enrollment ? enrollment.earnedCredits - result.earnedCredits : 0
  const base = Math.max(0, Math.min(100, (result.cp.value ?? 0) * 100))
  const after = Math.max(
    0,
    Math.min(100, (enrollment?.cp.value ?? result.cp.value ?? 0) * 100),
  )
  return (
    <section
      aria-label="Progressão curricular"
      className={courseSituation ? 'order-0 min-w-0 space-y-2' : 'space-y-2'}
    >
      {courseSituation ? (
        <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold text-muted-foreground">
              Atual · CP
            </h3>
            <p className="mt-0.5 text-base font-bold tabular-nums">
              {courseSituationPercent(result.cp)}
            </p>
            <p className="text-sm tabular-nums">
              {result.earnedCredits} / {result.cp.denominator ?? '—'} créditos
              úteis ·{' '}
              {result.remainingCredits == null
                ? 'Saldo indisponível'
                : `${result.remainingCredits} créditos restantes`}
            </p>
            {result.cp.value == null && result.cp.reasons.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {result.cp.reasons.join(' ')}
              </p>
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-muted-foreground">
              Se aprovado nas disciplinas em curso · CPF
            </h3>
            {enrollment ? (
              <>
                <p className="mt-0.5 text-base font-bold tabular-nums">
                  {courseSituationPercent(enrollment.cp)}
                </p>
                <p className="text-sm tabular-nums">
                  {enrollment.earnedCredits} /{' '}
                  {enrollment.cp.denominator ?? '—'} créditos úteis ·{' '}
                  {enrollment.remainingCredits == null
                    ? 'Saldo indisponível'
                    : `${enrollment.remainingCredits} créditos restantes`}
                </p>
                {enrollment.cp.value == null &&
                  enrollment.cp.reasons.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {enrollment.cp.reasons.join(' ')}
                    </p>
                  )}
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                Sem disciplinas cursando.
              </p>
            )}
          </div>
        </div>
      ) : (
        <>
          <h3 className="font-bold">Progressão curricular</h3>
          <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
            <p className="text-3xl font-extrabold tabular-nums">
              {percent(result.cp)}{' '}
              <span className="text-xs font-normal text-muted-foreground">
                atual
              </span>
            </p>
            <p className="text-sm tabular-nums">
              {result.earnedCredits} / {result.cp.denominator ?? '—'} créditos
              úteis cumpridos
            </p>
          </div>
          {enrollment && (
            <p className="text-sm tabular-nums">
              <strong>{percent(enrollment.cp)}</strong>{' '}
              {projected
                ? 'no cenário · CP projetado'
                : 'se aprovado nas disciplinas em curso · CPF'}{' '}
              · {gain >= 0 ? '+' : ''}
              {gain} créditos úteis
            </p>
          )}
        </>
      )}
      {result.cp.value != null && (
        <svg
          role="img"
          aria-label={`${result.earnedCredits} créditos úteis cumpridos${enrollment ? (courseSituation ? (after > base ? `; ${gain} adicionais úteis se aprovado nas disciplinas em curso` : '') : `; ${gain} adicionais projetados`) : ''}; ${enrollment?.remainingCredits ?? result.remainingCredits ?? 'saldo indisponível'} restantes`}
          viewBox="0 0 100 3"
          preserveAspectRatio="none"
          className="h-3 w-full overflow-hidden rounded-sm bg-muted"
        >
          <rect
            width={
              !courseSituation && enrollment && after < base ? after : base
            }
            height="3"
            className="fill-primary"
          />
          {after > base && (
            <rect
              x={base}
              width={after - base}
              height="3"
              className="fill-primary/35"
            />
          )}
          {!courseSituation && after < base && (
            <rect
              x={after}
              width={base - after}
              height="3"
              className="fill-destructive/50"
            />
          )}
        </svg>
      )}
      {!courseSituation && (
        <p className="text-sm text-muted-foreground">
          {result.remainingCredits == null
            ? 'Saldo atual indisponível'
            : `${result.remainingCredits} créditos restantes hoje`}
          {enrollment &&
            ` · ${enrollment.remainingCredits ?? 'saldo indisponível'} ${projected ? 'ao final do cenário' : 'se aprovado nas disciplinas em curso'}`}
        </p>
      )}
      {enrollment && (!courseSituation || after >= base) && (
        <p className="text-xs text-muted-foreground">
          <span className="inline-flex flex-wrap gap-x-4 gap-y-1">
            {courseSituation ? (
              <>
                <span>
                  <span className="mr-1 inline-block h-2 w-3 bg-primary" />
                  Cumpridos
                </span>
                <span>
                  <span className="mr-1 inline-block h-2 w-3 bg-primary/35" />
                  Se aprovado nas disciplinas em curso
                </span>
                <span>
                  <span className="mr-1 inline-block h-2 w-3 bg-muted" />
                  Restantes
                </span>
              </>
            ) : (
              <span>
                Barra: cumpridos ·{' '}
                {gain < 0 ? 'redução projetada' : 'adicionais úteis projetados'}{' '}
                · restantes.
              </span>
            )}
          </span>
        </p>
      )}
      {courseSituation && (!enrollment || after < base) && (
        <p className="text-xs text-muted-foreground">
          <span className="mr-1 inline-block h-2 w-3 bg-primary" />
          Créditos úteis cumpridos
          <span className="mx-2 inline-block h-2 w-3 bg-muted" />
          Saldo curricular
        </p>
      )}
      {courseSituation && enrollment && after < base && (
        <p className="text-xs text-muted-foreground">
          A alocação considerando aprovação nas disciplinas em curso redistribui
          créditos entre requisitos; compare os valores de CP e CPF acima.
        </p>
      )}
      {result.cp.status === 'incomplete' && (
        <p className="text-xs text-muted-foreground">
          Resultado parcial: {result.cp.reasons.join(' ')}
        </p>
      )}
    </section>
  )
}
function CourseToken({
  id,
  input,
  state,
  inProgress = false,
}: {
  id: string
  input: IntegralizationInput
  state?: string
  inProgress?: boolean
}) {
  const openCourseDetails = useOpenIntegralizationCourse()
  const course = input.courses.find((item) => item.id === id)
  if (!course)
    return <span className="text-sm">{id} · dados indisponíveis</span>
  return (
    <button
      type="button"
      onClick={() => openCourseDetails(course)}
      className="pomi-focus inline-flex rounded-sm"
      title={`${course.code} · ${course.name} · ${course.credits} créditos${state ? ` · ${state}` : ''}`}
      aria-label={`${course.code}, ${course.name}, ${course.credits} créditos${state ? `, ${state}` : ''}`}
    >
      <CompactVisual
        code={course.code}
        credits={course.credits}
        planned={state === 'Contemplada pelo cenário' || inProgress}
      />
    </button>
  )
}
function CourseGroup({
  title,
  ids,
  input,
  state,
  view = 'compact',
}: {
  title: string
  ids: ReadonlyArray<string>
  input: IntegralizationInput
  state?: string
  view?: 'compact' | 'table'
}) {
  const status = state ?? title
  const openCourseDetails = useOpenIntegralizationCourse()
  if (!ids.length) return null
  if (view === 'table')
    return (
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-muted-foreground">
          {title} ({ids.length})
        </h4>
        <div className="max-w-full overflow-hidden rounded-md border-2 border-border">
          <table className="w-full table-fixed border-collapse bg-card text-left text-sm">
            <colgroup>
              <col className="w-20 sm:w-36" />
              <col className="w-16 sm:w-28" />
              <col />
            </colgroup>
            <thead className="bg-muted/60 text-xs font-black uppercase tracking-[0.08em]">
              <tr>
                <th className="border-b-2 border-border px-2 py-2 sm:px-3">
                  Código
                </th>
                <th className="border-b-2 border-border px-2 py-2 sm:px-3">
                  Créditos
                </th>
                <th className="border-b-2 border-border px-2 py-2 sm:px-3">
                  Nome
                </th>
              </tr>
            </thead>
            <tbody>
              {ids.map((id, index) => {
                const course = input.courses.find((item) => item.id === id)
                return (
                  <tr
                    key={`${id}:${index}`}
                    className="border-b border-border last:border-0"
                  >
                    <td className="px-2 py-2 font-mono text-xs font-black sm:px-3">
                      {course ? (
                        <button
                          type="button"
                          onClick={() => openCourseDetails(course)}
                          className="pomi-focus rounded-sm text-primary underline"
                          aria-label={`${course.code}, ${course.name}, ${course.credits} créditos, ${status}`}
                        >
                          {course.code}
                        </button>
                      ) : (
                        id
                      )}
                    </td>
                    <td className="px-2 py-2 font-semibold tabular-nums sm:px-3">
                      {course?.credits ?? '—'}
                    </td>
                    <td className="break-words px-2 py-2 font-semibold sm:px-3">
                      {course?.name ?? 'Dados indisponíveis'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    )
  return (
    <div className="space-y-2">
      <h4 className="text-xs font-semibold text-muted-foreground">
        {title} ({ids.length})
      </h4>
      <div className="flex flex-wrap gap-2">
        {ids.map((id, index) => (
          <CourseToken
            key={`${id}:${index}`}
            id={id}
            input={input}
            state={status}
            inProgress={title.startsWith('Cursando')}
          />
        ))}
      </div>
    </div>
  )
}
function EligibleCourses({
  input,
  index,
  label,
  allocated,
  showAll = false,
  view = 'compact',
}: {
  input: IntegralizationInput
  index: number
  label: string
  allocated: ReadonlyArray<CourseId>
  showAll?: boolean
  view?: 'compact' | 'table'
}) {
  const courseSituation = useContext(CourseSituationView)
  const [search, setSearch] = useState('')
  const [all, setAll] = useState(false)
  const requirement = input.blocks.electives[index]
  const generic = requirement.eligibleCourses.some(
    (selector) =>
      selector.type === 'anyCourse' ||
      (!courseSituation && selector.type !== 'specificCourse'),
  )
  const prefixes = requirement.eligibleCourses.flatMap((selector) =>
    selector.type === 'prefix' ? [selector.prefix.trim().toUpperCase()] : [],
  )
  const eligible = useMemo(
    () =>
      generic
        ? []
        : input.courses.filter(
            (course) =>
              !allocated.includes(course.id) &&
              requirement.eligibleCourses.some((selector) =>
                courseMatchesSelector(course, selector),
              ),
          ),
    [input, requirement, allocated, generic],
  )
  if (generic)
    return (
      <div className="space-y-1 text-sm">
        <p className="text-muted-foreground">
          Elegibilidade:{' '}
          {requirement.eligibleCourses
            .map((selector) =>
              selector.type === 'anyCourse'
                ? 'Qualquer disciplina'
                : selector.type === 'prefix'
                  ? `Prefixo ${selector.prefix}`
                  : (input.courses.find(
                      (course) => course.id === selector.courseId,
                    )?.code ?? 'Disciplina com dados indisponíveis'),
            )
            .join(' · ')}
          .
        </p>
        {!requirement.eligibleCourses.some(
          (selector) => selector.type === 'anyCourse',
        ) && (
          <Link
            to="/disciplinas"
            search={{
              page: 1,
              q:
                requirement.eligibleCourses.length === 1 &&
                requirement.eligibleCourses[0].type === 'prefix'
                  ? requirement.eligibleCourses[0].prefix
                  : undefined,
            }}
            className="pomi-focus text-primary underline"
          >
            Explorar disciplinas elegíveis
          </Link>
        )}
      </div>
    )
  const matches = eligible.filter((course) =>
    `${course.code} ${course.name}`
      .toLocaleLowerCase('pt-BR')
      .includes(search.toLocaleLowerCase('pt-BR')),
  )
  if (courseSituation && prefixes.length) {
    const individualEligible = eligible.filter(
      (course) =>
        !prefixes.some((prefix) =>
          course.code.toUpperCase().startsWith(prefix),
        ),
    )
    return (
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-muted-foreground">
          Disciplinas elegíveis ({eligible.length})
        </h4>
        <div className="space-y-2">
          {prefixes.map((prefix) => (
            <PrefixEligibleCourses
              key={prefix}
              prefix={prefix}
              courses={eligible.filter((course) =>
                course.code.toUpperCase().startsWith(prefix),
              )}
              view={view}
            />
          ))}
        </div>
        {individualEligible.length > 0 && (
          <CourseGroup
            title="Outras disciplinas elegíveis"
            ids={individualEligible.map((course) => course.id)}
            input={input}
            state="Elegível; não implica alocação nem oferta"
            view={view}
          />
        )}
      </div>
    )
  }
  if (view === 'table')
    return (
      <CourseGroup
        title="Disciplinas elegíveis"
        ids={matches.map((course) => course.id)}
        input={input}
        state="Elegível; não implica alocação nem oferta"
        view="table"
      />
    )
  return (
    <div className="space-y-2">
      <h4 className="text-xs font-semibold text-muted-foreground">
        Disciplinas elegíveis ({eligible.length})
      </h4>
      {eligible.length > 40 && !showAll && (
        <Input
          aria-label={`Buscar elegíveis em ${label}`}
          placeholder="Filtrar por código ou nome"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      <div className="flex flex-wrap gap-2">
        {matches.slice(0, all || showAll ? undefined : 40).map((course) => (
          <CourseToken
            key={course.id}
            id={course.id}
            input={input}
            state="Elegível; não implica alocação nem oferta"
          />
        ))}
      </div>
      {!matches.length && (
        <p className="text-xs text-muted-foreground">
          Nenhuma outra disciplina elegível identificada nos dados disponíveis.
        </p>
      )}
      {!all && !showAll && matches.length > 40 && (
        <Button size="sm" variant="ghost" onClick={() => setAll(true)}>
          Consultar todas as {matches.length} elegíveis deste bloco
        </Button>
      )}
      {requirement.eligibleCourses.some(
        (selector) =>
          selector.type === 'specificCourse' &&
          !input.courses.some((course) => course.id === selector.courseId),
      ) && (
        <p className="text-xs text-muted-foreground">
          Há disciplinas elegíveis com dados indisponíveis.
        </p>
      )}
    </div>
  )
}

const prefixCoursePageSize = 10

function PrefixEligibleCourses({
  prefix,
  courses,
  view,
}: {
  prefix: string
  courses: IntegralizationInput['courses']
  view: 'compact' | 'table'
}) {
  const openCourseDetails = useOpenIntegralizationCourse()
  const [expanded, setExpanded] = useState(false)
  const [page, setPage] = useState(1)
  const totalPages = Math.max(
    1,
    Math.ceil(courses.length / prefixCoursePageSize),
  )
  const visibleCourses = courses.slice(
    (page - 1) * prefixCoursePageSize,
    page * prefixCoursePageSize,
  )
  const contentId = `eligible-prefix-${prefix.toLowerCase()}`

  useEffect(() => setPage(1), [prefix])

  return (
    <div className="space-y-2">
      <button
        type="button"
        className={
          view === 'table'
            ? 'pomi-focus flex min-h-11 w-full items-center justify-between gap-3 border-b border-border px-3 py-2 text-left hover:bg-muted/40'
            : 'pomi-focus flex min-h-11 w-full items-center justify-between gap-3 rounded-md border-2 border-border bg-background px-3 py-2 text-left hover:bg-muted/40'
        }
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={() => setExpanded((current) => !current)}
      >
        <span className="min-w-0">
          <span className="mr-3 font-mono font-bold">{prefix}---</span>
          <span className="text-sm text-muted-foreground">
            Qualquer disciplina com este prefixo ({courses.length})
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-4 shrink-0 transition-transform${expanded ? ' rotate-180' : ''}`}
        />
      </button>
      {expanded && (
        <div id={contentId} className="space-y-3 pl-2 sm:pl-4">
          {courses.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma disciplina encontrada para o prefixo {prefix}.
            </p>
          ) : (
            <div className="max-w-full overflow-hidden rounded-md border-2 border-border">
              <table className="w-full table-fixed border-collapse bg-card text-left text-sm">
                <colgroup>
                  <col className="w-20 sm:w-36" />
                  <col className="w-16 sm:w-28" />
                  <col />
                </colgroup>
                <thead className="bg-muted/60 text-xs font-black tracking-[0.08em] uppercase">
                  <tr>
                    <th className="border-b-2 border-border px-2 py-2 sm:px-3">
                      Código
                    </th>
                    <th className="border-b-2 border-border px-2 py-2 sm:px-3">
                      Créditos
                    </th>
                    <th className="border-b-2 border-border px-2 py-2 sm:px-3">
                      Nome
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleCourses.map((course) => (
                    <tr
                      key={course.id}
                      className="border-b border-border last:border-0"
                    >
                      <td className="px-2 py-2 font-mono font-bold sm:px-3">
                        <button
                          type="button"
                          onClick={() => openCourseDetails(course)}
                          className="pomi-focus rounded-sm text-primary underline"
                        >
                          {course.code}
                        </button>
                      </td>
                      <td className="px-2 py-2 font-semibold tabular-nums sm:px-3">
                        {course.credits}
                      </td>
                      <td className="break-words px-2 py-2 font-semibold sm:px-3">
                        {course.name}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {totalPages > 1 && (
            <nav
              className="flex flex-wrap items-center justify-center gap-3"
              aria-label={`Paginação das disciplinas do prefixo ${prefix}`}
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                <ChevronLeft /> Anterior
              </Button>
              <span className="text-sm font-bold">
                Página {page} de {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Próxima <ChevronRight />
              </Button>
            </nav>
          )}
        </div>
      )}
    </div>
  )
}
function orderedElectives(
  result: IntegralizationResult,
  input: IntegralizationInput,
) {
  return input.blocks.electives.flatMap((requirement, index) => {
    const label = input.electiveLabels?.[index] ?? `Bloco eletivo ${index + 1}`
    const block = result.electives.find((item) => item.label === label)
    return block ? [{ block, requirement, index }] : []
  })
}
export function IntegralizationRequirements({
  result,
  input,
  reference,
  enrollment,
  courseSituation = false,
  selection,
  catalogYear,
  entryYear,
}: {
  result: IntegralizationResult
  input: IntegralizationInput
  reference?: IntegralizationResult
  enrollment?: IntegralizationResult
  courseSituation?: boolean
  selection?: CurriculumSelection
  catalogYear?: number
  entryYear?: number
}) {
  const [filter, setFilter] = useState(
    courseSituation ? 'pending-current' : 'all',
  )
  const [view, setView] = useState<'compact' | 'table'>('compact')
  const confirmed = reference ?? result
  const fulfilled = confirmed.mandatory.filter((item) => item.satisfied)
  const pending = confirmed.mandatory.filter((item) => !item.satisfied)
  const projected = reference
    ? pending.filter((item) =>
        result.mandatory.some(
          (other) => other.courseId === item.courseId && other.satisfied,
        ),
      )
    : []
  const enrolledSatisfied =
    courseSituation && enrollment
      ? pending.filter((item) =>
          enrollment.mandatory.some(
            (other) => other.courseId === item.courseId && other.satisfied,
          ),
        )
      : []
  const remaining = pending.filter(
    (item) => !projected.includes(item) && !enrolledSatisfied.includes(item),
  )
  const studying = (courseSituation ? pending : remaining).filter(
    (item) =>
      item.courseId &&
      input.occurrences.some(
        (occurrence) =>
          occurrence.courseId === item.courseId &&
          occurrence.status === 'ENROLLED',
      ),
  )
  const notStudied = remaining.filter((item) => !studying.includes(item))
  const ids = (items: typeof pending) =>
    items.map((item) => item.courseId ?? item.code)
  const blocks = orderedElectives(result, input)
  const electiveAfter = (label: string) =>
    enrollment?.electives.find((item) => item.label === label)
  const visibleBlocks = blocks.filter(({ block }) => {
    if (filter === 'all') return true
    if (
      courseSituation &&
      (!input.completeSelection || !input.coverageAvailable)
    )
      return true
    if (filter === 'pending' || filter === 'pending-current')
      return block.remainingCredits > 0
    if (filter === 'pending-enrollment')
      return (
        (electiveAfter(block.label)?.remainingCredits ??
          block.remainingCredits) > 0
      )
    return Boolean(
      reference?.electives.some(
        (before) =>
          before.label === block.label &&
          (before.usefulCredits !== block.usefulCredits ||
            before.courseIds.join() !== block.courseIds.join()),
      ),
    )
  })
  return (
    <div className="space-y-6">
      {courseSituation && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold">Disciplinas</h3>
          <div
            className="flex rounded-md border-2 border-border p-0.5"
            role="group"
            aria-label="Visualização dos requisitos"
          >
            <Button
              size="sm"
              className="shadow-none hover:shadow-none"
              variant={view === 'compact' ? 'default' : 'ghost'}
              aria-pressed={view === 'compact'}
              onClick={() => setView('compact')}
            >
              <Rows3 /> Snip
            </Button>
            <Button
              size="sm"
              className="shadow-none hover:shadow-none"
              variant={view === 'table' ? 'default' : 'ghost'}
              aria-pressed={view === 'table'}
              onClick={() => setView('table')}
            >
              <Table2 /> Tabela
            </Button>
          </div>
        </div>
      )}
      {courseSituation && selection && (
        <IntegralizationSuggestion
          selection={selection}
          catalogYear={catalogYear}
          input={input}
          result={result}
          view={view}
          entryYear={entryYear}
        />
      )}
      {courseSituation && (
        <h3 className="text-lg font-bold">Requisitos curriculares</h3>
      )}
      <section
        aria-label="Disciplinas obrigatórias"
        className="space-y-3 border-t border-border pt-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="font-bold">Disciplinas obrigatórias</h4>
          <p className="text-sm text-muted-foreground">
            {fulfilled.length}/{confirmed.mandatory.length} cumpridas
            {reference
              ? ` · ${projected.length} contempladas pelo cenário · ${remaining.length} pendentes`
              : courseSituation && enrollment
                ? ` · ${studying.length} cursando · ${remaining.length} ainda necessárias mesmo com aprovação nas disciplinas em curso`
                : ` · ${pending.length} pendentes`}
          </p>
        </div>
        <CourseGroup
          title={
            reference
              ? 'Ainda pendentes'
              : courseSituation
                ? 'Ainda preciso cursar'
                : 'Ainda não cumpridas'
          }
          ids={ids(notStudied)}
          input={input}
          view={view}
        />
        <CourseGroup
          title={
            courseSituation
              ? 'Cursando · podem cumprir se aprovadas'
              : 'Cursando'
          }
          ids={ids(
            courseSituation
              ? studying.filter((item) => enrolledSatisfied.includes(item))
              : studying,
          )}
          input={input}
          view={view}
        />
        {courseSituation && (
          <CourseGroup
            title="Cursando · cumprimento não identificado"
            ids={ids(
              studying.filter((item) => !enrolledSatisfied.includes(item)),
            )}
            input={input}
            view={view}
          />
        )}
        {enrollment &&
          studying.some(
            (item) =>
              !enrollment.mandatory.some(
                (other) => other.courseId === item.courseId && other.satisfied,
              ),
          ) && (
            <p className="text-xs text-muted-foreground">
              Nem toda matrícula garante cumprimento destes requisitos no
              cálculo disponível.
            </p>
          )}
        <CourseGroup
          title="Contempladas pelo cenário"
          ids={ids(projected)}
          input={input}
          state="Contemplada pelo cenário"
          view={view}
        />
        {!remaining.length && enrolledSatisfied.length > 0 && (
          <p className="text-sm">
            As obrigatórias restantes serão cumpridas se houver aprovação na
            matrícula atual.
          </p>
        )}
        {!remaining.length && enrolledSatisfied.length === 0 && (
          <p className="text-sm">
            {reference
              ? 'Todas as obrigatórias contempladas no cenário; aprovações futuras são hipotéticas.'
              : 'Todas as obrigatórias cumpridas no histórico confirmado.'}
          </p>
        )}
        {fulfilled.length > 0 && (
          <IntegralizationDetails
            summary={
              <summary className="pomi-focus cursor-pointer text-sm text-primary">
                Consultar obrigatórias cumpridas ({fulfilled.length})
              </summary>
            }
          >
            {() => (
              <div className="pt-2">
                <CourseGroup
                  title="Histórico confirmado"
                  ids={ids(fulfilled)}
                  input={input}
                  view={view}
                />
              </div>
            )}
          </IntegralizationDetails>
        )}
      </section>
      <section
        aria-label="Blocos de eletivas"
        className="space-y-3 border-t border-border pt-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold">Blocos de eletivas</h3>
          <div
            className="flex rounded-md border-2 border-border p-0.5 [&_button]:shadow-none [&_button:hover]:translate-x-0 [&_button:hover]:translate-y-0 [&_button:hover]:shadow-none"
            role="group"
            aria-label="Filtrar blocos eletivos"
          >
            {(courseSituation
              ? [
                  ['all', 'Todos'],
                  ['pending-current', 'Pendentes'],
                ]
              : [
                  ['all', 'Todos'],
                  ['pending', 'Pendentes'],
                  ...(reference ? [['changed', 'Alterados no cenário']] : []),
                ]
            ).map(([value, label]) => (
              <Button
                key={value}
                size="sm"
                className="shadow-none hover:shadow-none"
                variant={filter === value ? 'default' : 'ghost'}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Utilizadas são alocadas pelo cálculo. Elegíveis são opções; não
          indicam alocação nem disponibilidade de matrícula. A distribuição é
          uma estimativa do POMI.
        </p>
        {courseSituation &&
          (!input.completeSelection || !input.coverageAvailable) && (
            <p className="text-xs text-muted-foreground">
              A seleção curricular está incompleta ou dados de equivalência não
              estão disponíveis; por isso, os filtros mantêm todos os blocos
              visíveis.
            </p>
          )}
        {!blocks.length && (
          <p className="text-sm text-muted-foreground">
            Nenhum bloco eletivo informado neste currículo.
          </p>
        )}
        <div className="divide-y divide-border">
          {visibleBlocks.map(({ block, requirement, index }, visibleIndex) => {
            const before = reference?.electives.find(
              (item) => item.label === block.label,
            )
            const changed = Boolean(
              before &&
              (before.usefulCredits !== block.usefulCredits ||
                before.courseIds.join() !== block.courseIds.join()),
            )
            const afterEnrollment = electiveAfter(block.label)
            const pendingAfterEnrollment = afterEnrollment
              ? afterEnrollment.remainingCredits > 0
              : block.remainingCredits > 0
            const showEligibleInline = courseSituation
              ? pendingAfterEnrollment
              : block.remainingCredits > 0
            const source =
              requirement.source.type === 'base'
                ? 'Núcleo comum'
                : requirement.source.type === 'variant'
                  ? 'Modalidade'
                  : 'Língua'
            const sourceTitle =
              input.electiveLabels?.[index]?.split(' · ')[0] ?? source
            const previousSourceTitle = visibleBlocks[visibleIndex - 1]
              ? (input.electiveLabels?.[
                  visibleBlocks[visibleIndex - 1].index
                ]?.split(' · ')[0] ?? '')
              : ''
            const usedConfirmed = block.courseIds.filter((id) =>
              input.occurrences.some(
                (item) =>
                  item.courseId === id && isApprovedOccurrence(item.status),
              ),
            )
            const usedProjected = block.courseIds.filter(
              (id) => !usedConfirmed.includes(id),
            )
            const electiveNumber = Number(
              block.label.match(/Bloco eletivo (\d+)/)?.[1],
            )
            const roman = [
              'I',
              'II',
              'III',
              'IV',
              'V',
              'VI',
              'VII',
              'VIII',
              'IX',
              'X',
            ][electiveNumber - 1]
            const moves =
              before?.courseIds
                .filter((id) => !block.courseIds.includes(id))
                .map((id) => ({
                  id,
                  target: result.electives.find((other) =>
                    other.courseIds.includes(id),
                  )?.label,
                })) ?? []
            return (
              <div key={index}>
                {courseSituation && sourceTitle !== previousSourceTitle && (
                  <h4 className="mb-3 border-b-2 border-primary pt-4 pb-2 text-sm font-black tracking-[0.08em] uppercase">
                    {source === 'Núcleo comum' ? 'Base' : sourceTitle}
                  </h4>
                )}
                <section
                  aria-label={block.label}
                  className="space-y-3 py-4 first:pt-1"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    {courseSituation ? (
                      <h5 className="text-sm font-bold">
                        {roman ? `Disciplinas eletivas ${roman}` : block.label}
                      </h5>
                    ) : (
                      <h4 className="text-sm font-bold">{block.label}</h4>
                    )}
                    <p className="text-sm font-semibold tabular-nums">
                      {block.usefulCredits} / {block.requiredCredits} créditos
                      úteis
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {!courseSituation && `${source} · `}
                    {!courseSituation &&
                      (block.remainingCredits
                        ? `Faltam ${block.remainingCredits} créditos`
                        : reference
                          ? 'Contemplado no cenário'
                          : 'Cumprido')}
                    {courseSituation &&
                      afterEnrollment &&
                      afterEnrollment.remainingCredits !==
                        block.remainingCredits && (
                        <>
                          {' '}
                          {afterEnrollment.usefulCredits}/
                          {afterEnrollment.requiredCredits} se aprovado nas
                          disciplinas em curso ·{' '}
                          {afterEnrollment.remainingCredits > 0
                            ? 'pendente mesmo com essa aprovação'
                            : block.remainingCredits > 0
                              ? 'cumprido com essa aprovação'
                              : 'permanece cumprido'}
                        </>
                      )}
                    {block.excessCredits > 0
                      ? courseSituation
                        ? ` · ${block.excessCredits} crédito${block.excessCredits === 1 ? '' : 's'} excedente${block.excessCredits === 1 ? '' : 's'}`
                        : ` · ${block.allocatedCredits} alocados · ${block.excessCredits} excedentes`
                      : ''}
                    {changed && before
                      ? ` · Variação: ${block.usefulCredits - before.usefulCredits >= 0 ? '+' : ''}${block.usefulCredits - before.usefulCredits} créditos úteis`
                      : ''}
                  </p>
                  {showEligibleInline ? (
                    <EligibleCourses
                      input={input}
                      index={index}
                      label={block.label}
                      allocated={
                        courseSituation
                          ? [
                              ...block.courseIds,
                              ...(afterEnrollment?.courseIds ?? []),
                            ]
                          : block.courseIds
                      }
                      showAll={courseSituation && pendingAfterEnrollment}
                      view={view}
                    />
                  ) : (
                    <IntegralizationDetails
                      summary={
                        <summary className="pomi-focus cursor-pointer text-xs text-primary">
                          Consultar elegíveis deste bloco
                        </summary>
                      }
                    >
                      {() => (
                        <div className="pt-2">
                          <EligibleCourses
                            input={input}
                            index={index}
                            label={block.label}
                            allocated={
                              courseSituation
                                ? [
                                    ...block.courseIds,
                                    ...(afterEnrollment?.courseIds ?? []),
                                  ]
                                : block.courseIds
                            }
                            view={view}
                          />
                        </div>
                      )}
                    </IntegralizationDetails>
                  )}
                  {enrollment && (
                    <CourseGroup
                      title={
                        courseSituation
                          ? 'Disciplinas cursando'
                          : 'Cursando · alocação se aprovado nas disciplinas em curso'
                      }
                      ids={
                        enrollment.electives
                          .find((other) => other.label === block.label)
                          ?.courseIds.filter(
                            (id) =>
                              !block.courseIds.includes(id) &&
                              input.occurrences.some(
                                (occurrence) =>
                                  occurrence.courseId === id &&
                                  occurrence.status === 'ENROLLED',
                              ),
                          ) ?? []
                      }
                      input={input}
                      view={view}
                    />
                  )}
                  {block.courseIds.length ? (
                    <>
                      <CourseGroup
                        title={
                          courseSituation
                            ? 'Disciplinas já cumpridas'
                            : 'Utilizadas · histórico confirmado'
                        }
                        ids={usedConfirmed}
                        input={input}
                        view={view}
                      />
                      <CourseGroup
                        title="Utilizadas · cenário hipotético"
                        ids={usedProjected}
                        input={input}
                        state="Contemplada pelo cenário"
                        view={view}
                      />
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {courseSituation
                        ? 'Nenhuma disciplina já cumprida neste bloco.'
                        : 'Nenhuma disciplina utilizada neste bloco.'}
                    </p>
                  )}
                  {reference?.electives.flatMap((other) =>
                    other.label === block.label
                      ? []
                      : other.courseIds
                          .filter(
                            (id) =>
                              block.courseIds.includes(id) &&
                              !before?.courseIds.includes(id),
                          )
                          .map((id) => (
                            <p
                              key={`${other.label}:${id}`}
                              className="text-xs text-muted-foreground"
                            >
                              {input.courses.find((course) => course.id === id)
                                ?.code ?? id}
                              : {other.label} → {block.label}. Motivo individual
                              não fornecido pelo cálculo.
                            </p>
                          )),
                  )}
                  {moves.map(({ id, target }) => (
                    <p key={id} className="text-xs text-muted-foreground">
                      {input.courses.find((course) => course.id === id)?.code ??
                        id}
                      : {block.label} → {target ?? 'sem alocação'}. Motivo
                      individual não fornecido pelo cálculo.
                    </p>
                  ))}
                </section>
              </div>
            )
          })}
        </div>
        {filter !== 'all' && visibleBlocks.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhum bloco neste filtro.
          </p>
        )}
      </section>
      {result.unusedApprovals.length > 0 && (
        <IntegralizationDetails
          summary={
            <summary className="pomi-focus cursor-pointer text-sm">
              Aprovações sem créditos úteis nesta alocação (
              {result.unusedApprovals.length})
            </summary>
          }
        >
          {() => (
            <div className="space-y-2 pt-3">
              {result.unusedApprovals.map((item) => (
                <div
                  key={item.courseId}
                  className="flex flex-wrap items-center gap-2"
                >
                  <CourseToken id={item.courseId} input={input} />
                  <span className="text-xs text-muted-foreground">
                    {item.reason}
                  </span>
                </div>
              ))}
            </div>
          )}
        </IntegralizationDetails>
      )}
    </div>
  )
}
function EnrollmentEvolution({
  projection,
  input,
}: {
  projection: IntegralizationProjection
  input: IntegralizationInput
}) {
  const enrolled = input.occurrences.filter(
    (item) => item.status === 'ENROLLED',
  )
  const credits = enrolled.every((item) => item.credits != null)
    ? enrolled.reduce((sum, item) => sum + (item.credits ?? 0), 0)
    : null
  return (
    <section
      aria-label="Evolução na matrícula atual"
      className="space-y-3 border-t border-border pt-4"
    >
      <h3 className="font-bold">Evolução na matrícula atual</h3>
      <div className="max-w-full overflow-x-auto">
        <table className="w-full text-left text-xs tabular-nums">
          <caption className="sr-only">
            Comparação da base confirmada com a matrícula atual
          </caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th className="py-2 pr-2">Referência</th>
              <th className="p-2 text-right">Créditos matriculados</th>
              <th className="p-2 text-right">Úteis adicionais</th>
              <th className="py-2 pl-2 text-right">Progressão</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border">
              <th className="py-2 pr-2 font-medium">Histórico confirmado</th>
              <td className="p-2 text-right">—</td>
              <td className="p-2 text-right">—</td>
              <td className="py-2 pl-2 text-right">
                CP {metricLabel(projection.current.cp)}
              </td>
            </tr>
            <tr>
              <th className="py-2 pr-2 font-medium">
                Matrícula atual · aprovação presumida
              </th>
              <td className="p-2 text-right">{credits ?? '—'}</td>
              <td className="p-2 text-right">
                {projection.enrollment.earnedCredits -
                  projection.current.earnedCredits}
              </td>
              <td className="py-2 pl-2 text-right">
                CPF {metricLabel(projection.enrollment.cp)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Reconstrução histórica por semestre indisponível. Esta comparação
        representa a matrícula, sem atribuir resultados realizados a períodos
        passados.
      </p>
    </section>
  )
}

function SemesterEvolution({
  projection,
  input,
  periods,
}: {
  projection: IntegralizationProjection
  input: IntegralizationInput
  periods: ReadonlyArray<SimulationPeriod>
}) {
  const [expanded, setExpanded] = useState<string>()
  return (
    <section
      aria-label="Evolução por semestre"
      className="space-y-3 border-t border-border pt-4"
    >
      <h3 className="font-bold">Evolução por semestre</h3>
      <p className="text-xs text-muted-foreground">
        Projeção cumulativa sobre o histórico confirmado atual, incluindo
        matrículas anteriores que o motor presume aprovadas. Datas dos cenários
        identificam suas etapas; não reconstituem o CP histórico ao final desses
        semestres.
      </p>
      <div className="max-w-full overflow-x-auto">
        <table className="w-full text-left text-xs tabular-nums">
          <caption className="sr-only">
            Etapas hipotéticas sobre a base atual
          </caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th className="py-2 pr-2">Período / etapa</th>
              <th className="p-2 text-right">Créditos previstos</th>
              <th className="p-2 text-right">Úteis adicionais</th>
              <th className="p-2 text-right">CP acumulado</th>
              <th className="py-2 pl-2">Estado</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border">
              <th className="py-2 pr-2 font-medium">Base atual</th>
              <td className="p-2 text-right">—</td>
              <td className="p-2 text-right">—</td>
              <td className="p-2 text-right">
                {metricLabel(projection.current.cp)}
              </td>
              <td className="py-2 pl-2">Confirmado</td>
            </tr>
            {projection.periods[0] &&
              projection.periods[0].before.earnedCredits !==
                projection.current.earnedCredits && (
                <tr className="border-b border-border">
                  <th className="py-2 pr-2 font-medium">
                    Base do cenário · matrículas anteriores
                  </th>
                  <td className="p-2 text-right">—</td>
                  <td className="p-2 text-right">
                    {projection.periods[0].before.earnedCredits -
                      projection.current.earnedCredits}
                  </td>
                  <td className="p-2 text-right">
                    {metricLabel(projection.periods[0].before.cp)}
                  </td>
                  <td className="py-2 pl-2">Aprovação presumida</td>
                </tr>
              )}
            {projection.periods.map((period) => {
              const source = periods.find((item) => item.id === period.id)
              const credits =
                source &&
                source.courses.every((course) =>
                  input.courses.some((item) => item.id === course.courseId),
                )
                  ? [
                      ...new Set(
                        source.courses.map((course) => course.courseId),
                      ),
                    ].reduce(
                      (sum, id) =>
                        sum +
                        (input.courses.find((course) => course.id === id)
                          ?.credits ?? 0),
                      0,
                    )
                  : null
              return (
                <SemesterRows
                  key={period.id}
                  period={period}
                  source={source}
                  input={input}
                  credits={credits}
                  open={expanded === period.id}
                  onToggle={() =>
                    setExpanded(expanded === period.id ? undefined : period.id)
                  }
                />
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
function SemesterRows({
  period,
  source,
  input,
  credits,
  open,
  onToggle,
}: {
  period: IntegralizationProjection['periods'][number]
  source?: SimulationPeriod
  input: IntegralizationInput
  credits: number | null
  open: boolean
  onToggle: () => void
}) {
  return (
    <>
      <tr className="border-b border-border">
        <th className="py-2 pr-2 font-medium">
          <button
            className="pomi-focus rounded-sm text-left text-primary underline"
            onClick={onToggle}
            aria-expanded={open}
          >
            {period.label}
          </button>
        </th>
        <td className="p-2 text-right">{credits ?? '—'}</td>
        <td className="p-2 text-right">
          {period.after.earnedCredits - period.before.earnedCredits}
        </td>
        <td className="p-2 text-right">{metricLabel(period.after.cp)}</td>
        <td className="py-2 pl-2">Hipotético</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={5} className="space-y-2 bg-muted/30 p-3">
            <CourseGroup
              title="Disciplinas consideradas"
              ids={source?.courses.map((course) => course.courseId) ?? []}
              input={input}
            />
            <p>
              CP: {metricLabel(period.before.cp)} →{' '}
              {metricLabel(period.after.cp)} · Extensão:{' '}
              {period.before.extensionHours} → {period.after.extensionHours} h
            </p>
            {source?.courses.some(
              (course) => course.status || course.grade != null,
            ) && (
              <ul className="space-y-1">
                {source.courses
                  .filter((course) => course.status || course.grade != null)
                  .map((course) => (
                    <li key={course.courseId}>
                      {input.courses.find((item) => item.id === course.courseId)
                        ?.code ?? course.courseId}{' '}
                      · resultado hipotético:{' '}
                      {course.status
                        ? ((
                            {
                              APPROVED: 'Aprovada',
                              FAILED_BY_GRADE: 'Reprovada por nota',
                              FAILED_BY_ATTENDANCE: 'Reprovada por frequência',
                              APPROVED_BY_ATTENDANCE: 'Aprovada por frequência',
                              APPROVED_BY_PROFICIENCY:
                                'Aprovada por proficiência',
                              SUFFICIENT: 'Suficiente',
                              INSUFFICIENT: 'Insuficiente',
                              DROPPED: 'Desistência',
                            } as Record<string, string>
                          )[course.status] ?? 'Resultado informado')
                        : 'aprovação presumida'}
                      {course.grade != null ? ` · nota ${course.grade}` : ''}
                    </li>
                  ))}
              </ul>
            )}
            <p>
              Aprovações já registradas não acrescentam créditos novamente. As
              disciplinas adicionadas ao cenário são consideradas aprovadas, sem
              nota estimada.
            </p>
            {period.after.electives
              .filter((block) =>
                period.before.electives.some(
                  (before) =>
                    before.label === block.label &&
                    (before.usefulCredits !== block.usefulCredits ||
                      before.courseIds.join() !== block.courseIds.join()),
                ),
              )
              .map((block) => (
                <p key={block.label}>
                  {block.label}:{' '}
                  {
                    period.before.electives.find(
                      (before) => before.label === block.label,
                    )?.usefulCredits
                  }{' '}
                  → {block.usefulCredits} créditos úteis
                </p>
              ))}
          </td>
        </tr>
      )}
    </>
  )
}
export function IntegralizationReport({
  projection,
  input,
  expanded = false,
  simulation = false,
  periods = [],
  catalogYear,
  courseSituation = false,
  selection,
  entryYear,
}: {
  projection: IntegralizationProjection
  input: IntegralizationInput
  expanded?: boolean
  simulation?: boolean
  periods?: ReadonlyArray<SimulationPeriod>
  catalogYear?: number
  courseSituation?: boolean
  selection?: CurriculumSelection
  entryYear?: number
}) {
  if (!input.historyAvailable)
    return (
      <p className="text-sm text-muted-foreground">
        Histórico indisponível. Créditos cumpridos e pendências individuais
        ainda não podem ser confirmados.
        {!courseSituation &&
          ' O cenário pode ser editado enquanto os registros são carregados.'}
      </p>
    )
  const selected =
    simulation && !courseSituation
      ? (projection.periods.at(-1)?.after ?? projection.current)
      : projection.current
  const hasEnrollment = input.occurrences.some(
    (item) => item.status === 'ENROLLED',
  )
  const issues = [
    ...new Set([
      ...selected.issues,
      ...selected.cr.reasons,
      ...selected.cpex.reasons,
      ...selected.cpe.reasons,
    ]),
  ]
  return (
    <IntegralizationCourseDetailsProvider catalogYear={catalogYear}>
      <CourseSituationView.Provider value={courseSituation}>
        <div
          className={
            courseSituation
              ? 'flex min-w-0 flex-col gap-3'
              : 'min-w-0 space-y-5'
          }
        >
          {courseSituation && (
            <section
              className="order-1 space-y-1"
              aria-label="Resumo das pendências"
            >
              <p className="text-sm">
                {
                  projection.current.mandatory.filter((item) => !item.satisfied)
                    .length
                }{' '}
                obrigatórias pendentes
                {' · '}
                {
                  projection.current.electives.filter(
                    (block) => block.remainingCredits > 0,
                  ).length
                }{' '}
                blocos eletivos com saldo.
              </p>
              {projection.current.issues.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Resultado parcial: há dados ou requisitos que precisam de
                  conferência nas seções abaixo.
                </p>
              )}
            </section>
          )}
          <IntegralizationProgress
            result={projection.current}
            enrollment={
              simulation && !courseSituation
                ? selected
                : hasEnrollment
                  ? projection.enrollment
                  : undefined
            }
            projected={simulation && !courseSituation}
            courseSituation={courseSituation}
          />
          <div className={courseSituation ? 'order-3 space-y-2' : ''}>
            <IntegralizationIndicators
              result={selected}
              current={
                simulation && !courseSituation ? projection.current : undefined
              }
              enrollment={hasEnrollment ? projection.enrollment : undefined}
              hypothetical={simulation && !courseSituation}
              courseSituation={courseSituation}
              cpeEstimated={input.attendedPeriodsEstimated}
            />
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
              <p>
                Prazo máximo de referência:{' '}
                {input.maximumSemesters == null
                  ? 'Indisponível'
                  : courseSituation
                    ? `${input.maximumSemesters} semestres letivos`
                    : `${input.maximumSemesters} semestres regulares`}
              </p>
              <p>Conclusão do curso: não determinada</p>
            </div>
          </div>
          <div
            className={courseSituation ? 'order-4 min-w-0 lg:col-span-2' : ''}
          >
            <IntegralizationRequirements
              result={selected}
              input={input}
              reference={
                simulation && !courseSituation ? projection.current : undefined
              }
              enrollment={
                (!simulation || courseSituation) && hasEnrollment
                  ? projection.enrollment
                  : undefined
              }
              courseSituation={courseSituation}
              selection={selection}
              entryYear={entryYear}
              catalogYear={catalogYear}
            />
          </div>
          <div
            aria-label="Extensão curricular"
            className={
              courseSituation
                ? 'order-2 min-w-0 space-y-2 border-t border-border pt-2'
                : 'space-y-2 border-t border-border pt-4'
            }
          >
            <h3
              className={
                courseSituation
                  ? 'text-xs font-semibold text-muted-foreground'
                  : 'font-bold'
              }
            >
              Extensão curricular
            </h3>
            {input.extensionHoursEstimated && (
              <p className="text-xs text-muted-foreground">
                A Unicamp não publica a exigência de extensão na página deste
                curso e catálogo. O POMI estima 10% da carga horária do curso;
                CPEx e CPFEx usam essa estimativa.
              </p>
            )}
            {input.extensionApplicable ? (
              courseSituation ? (
                <>
                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm tabular-nums">
                    <p>
                      <strong>{projection.current.extensionHours} h</strong> /{' '}
                      {input.extensionHoursRequired == null
                        ? 'exigência indisponível'
                        : `${input.extensionHoursRequired} h ${input.extensionHoursEstimated ? 'estimadas' : 'exigidas'}`}
                      {projection.current.cpex.reasons.length
                        ? ' · dados parciais'
                        : ''}
                    </p>
                    {hasEnrollment && (
                      <p>
                        <span className="text-muted-foreground">
                          Se aprovado nas disciplinas em curso:
                        </span>{' '}
                        <strong>
                          {projection.enrollment.extensionHours} h
                        </strong>
                      </p>
                    )}
                    <p>
                      <span className="text-muted-foreground">CPEx</span>{' '}
                      <strong>
                        {courseSituationMetricLabel(projection.current.cpex)}
                      </strong>
                    </p>
                    <p>
                      <span className="text-muted-foreground">CPFEx</span>{' '}
                      <strong>
                        {hasEnrollment
                          ? courseSituationMetricLabel(
                              projection.enrollment.cpex,
                            )
                          : '—'}
                      </strong>
                      {!hasEnrollment && ' · sem matrícula atual'}
                    </p>
                  </div>
                  {projection.current.cpex.value == null &&
                    projection.current.cpex.reasons.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {projection.current.cpex.reasons.join(' ')}
                      </p>
                    )}
                  {input.extensionHoursRequired != null && (
                    <p className="text-xs text-muted-foreground">
                      {selected.cpex.reasons.length
                        ? 'Saldo indisponível porque os dados de extensão estão parciais.'
                        : `${Math.max(0, input.extensionHoursRequired - (hasEnrollment ? projection.enrollment.extensionHours : projection.current.extensionHours))} horas restantes${hasEnrollment ? ' se aprovado nas disciplinas em curso' : ''}.`}
                    </p>
                  )}
                  {input.extensionHoursRequired == null && (
                    <p className="text-xs text-muted-foreground">
                      A exigência de horas não está disponível no currículo
                      carregado.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-sm tabular-nums">
                    {`${projection.current.extensionHours} horas ${projection.current.cpex.reasons.length ? 'identificadas (dados parciais)' : 'confirmadas'}`}{' '}
                    ·{' '}
                    {input.extensionHoursRequired == null
                      ? 'Exigência indisponível'
                      : `${input.extensionHoursRequired} exigidas · ${selected.cpex.reasons.length ? 'saldo indisponível: dados parciais' : `${Math.max(0, input.extensionHoursRequired - selected.extensionHours)} restantes ${simulation ? 'no cenário' : 'hoje'}`}`}
                  </p>
                  {(simulation || hasEnrollment) && (
                    <p className="text-sm text-muted-foreground">
                      {simulation
                        ? selected.extensionHours
                        : projection.enrollment.extensionHours}{' '}
                      horas{' '}
                      {simulation
                        ? 'no cenário'
                        : 'se aprovado nas disciplinas em curso'}
                      .
                    </p>
                  )}
                  {input.extensionHoursRequired == null && (
                    <p className="text-xs text-muted-foreground">
                      Sem a exigência oficial não é possível calcular a
                      proporção cumprida.
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Horas de extensão não substituem requisitos curriculares em
                    créditos.
                  </p>
                </>
              )
            ) : (
              <p className="text-sm text-muted-foreground">
                Não se aplica a este currículo.
              </p>
            )}
          </div>
          {!courseSituation && simulation && projection.periods.length > 0 && (
            <SemesterEvolution
              projection={projection}
              input={input}
              periods={periods}
            />
          )}
          {!courseSituation && !simulation && hasEnrollment && (
            <EnrollmentEvolution projection={projection} input={input} />
          )}
          {!courseSituation && simulation && (
            <p className="text-xs text-muted-foreground">
              Última etapa do cenário:{' '}
              {projection.periods.at(-1)?.label ?? 'Nenhuma'}.{' '}
              {selected.complete
                ? 'Os requisitos avaliáveis estão contemplados nas hipóteses; isso não certifica conclusão oficial.'
                : 'Há requisitos pendentes ou dados insuficientes; conclusão não determinada.'}
            </p>
          )}
          <IntegralizationDetails
            initiallyOpen={expanded}
            className="order-5 border-t border-border pt-4 text-sm lg:col-span-2"
            summary={
              <summary className="pomi-focus cursor-pointer font-bold">
                Sobre os cálculos e fontes
                {issues.length ? ` · ${issues.length} observações` : ''}
              </summary>
            }
          >
            {() => (
              <div className="space-y-3 pt-3 text-muted-foreground">
                <p>
                  {courseSituation
                    ? 'Estimativa do POMI, sem certificação oficial. Não altera o histórico acadêmico. Referências: currículo do catálogo selecionado, registros acadêmicos e relatório de integralização da DAC para conferência.'
                    : 'Estimativa do POMI, sem certificação oficial. Não altera histórico, vínculo ou planejamento de origem. Referências: currículo do catálogo selecionado, registros acadêmicos e relatório de integralização da DAC para conferência.'}
                </p>
                <p>
                  {courseSituation
                    ? 'CP = créditos úteis / exigidos. CPF considera aprovação na matrícula atual. CPEx e CPFEx usam horas de extensão. CR usa notas numéricas ponderadas por créditos. CPE depende da proposta e dos períodos efetivamente cursados.'
                    : 'CP = créditos úteis / exigidos. CPF considera aprovação na matrícula atual. CP projetado corresponde às hipóteses acumuladas do cenário. CPEx e CPFEx usam horas de extensão. CR usa notas numéricas ponderadas por créditos; CR projetado exige notas suficientes. CPE depende da proposta e dos períodos efetivamente cursados. CRP não é fornecido pelo cálculo.'}
                </p>
                <p>
                  O cálculo redistribui disciplinas para maximizar créditos
                  úteis sem dividi-las entre blocos. Elegibilidade não implica
                  utilização simultânea em vários requisitos. Excedentes não são
                  repartidos entre blocos. Não foram validados integralmente
                  desempates e arredondamentos da DAC.
                </p>
                <p>
                  O prazo máximo é uma referência curricular, não uma data
                  limite individual.
                  {!courseSituation &&
                    ' A última etapa simulada não determina o semestre de conclusão.'}
                </p>
                <ul className="list-disc space-y-1 pl-5">
                  {issues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              </div>
            )}
          </IntegralizationDetails>
        </div>
      </CourseSituationView.Provider>
    </IntegralizationCourseDetailsProvider>
  )
}
