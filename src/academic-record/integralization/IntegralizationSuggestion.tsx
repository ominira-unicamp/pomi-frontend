import { useMemo, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useOpenIntegralizationCourse } from './IntegralizationCourseDetails'
import type { CurriculumSelection } from '@pomi/planner-domain/curriculum'
import type { IntegralizationResult } from '@pomi/planner-domain/integralization'
import type { IntegralizationInput } from '@/academic-record/integralization/model'
import type { VisualPrerequisiteLink } from '@/catalog/model/prerequisiteTreeLayout'
import { loadCurriculumSuggestions } from '@/catalog/data/curriculumSuggestionApi'
import { loadCatalogPrerequisites } from '@/catalog/data/curriculumPrerequisiteApi'
import { publicQueryKeys } from '@/integrations/tanstack-query/queryKeys'
import { PrerequisiteGraph } from '@/catalog/components/CurriculumPrerequisiteGraph'
import { CompactVisual } from '@/components/CompactCourseVisual'
import { Button } from '@/components/ui/button'

export function IntegralizationSuggestion({
  selection,
  catalogYear,
  input,
  result,
  view,
  entryYear,
}: {
  selection: CurriculumSelection
  catalogYear?: number
  input: IntegralizationInput
  result: IntegralizationResult
  view: 'compact' | 'table'
  entryYear?: number
}) {
  const openCourseDetails = useOpenIntegralizationCourse()
  const rootRef = useRef<HTMLDivElement>(null)
  const suggestions = useQuery({
    queryKey: publicQueryKeys.curriculumSuggestions(
      selection.catalogProgramId!,
    ),
    queryFn: () => loadCurriculumSuggestions(selection.catalogProgramId!),
    enabled: Boolean(selection.catalogProgramId),
    staleTime: Infinity,
  })
  const prerequisites = useQuery({
    queryKey: publicQueryKeys.curriculumPrerequisites(catalogYear!),
    queryFn: () => loadCatalogPrerequisites(catalogYear!),
    enabled: Boolean(catalogYear),
    staleTime: Infinity,
    meta: { publicResources: ['catalog-courses'] },
  })
  const completed = useMemo(
    () =>
      new Set([
        ...result.mandatory
          .filter((item) => item.satisfied)
          .flatMap((item) => (item.courseId ? [item.courseId] : [])),
        ...input.occurrences
          .filter((item) =>
            [
              'APPROVED',
              'APPROVED_BY_ATTENDANCE',
              'APPROVED_BY_PROFICIENCY',
              'SUFFICIENT',
            ].includes(item.status),
          )
          .map((item) => item.courseId),
      ]),
    [input, result],
  )
  const links = useMemo<Array<VisualPrerequisiteLink>>(
    () =>
      (prerequisites.data?.rules ?? []).flatMap((rule) =>
        rule.alternatives.flatMap((alternative) =>
          alternative.allOf.flatMap((item) =>
            item.target.type === 'course'
              ? [
                  {
                    prerequisiteCourseId: item.target.courseId,
                    dependentCourseId: rule.courseId,
                    status: 'plannedBefore' as const,
                    alternative: rule.alternatives.length > 1,
                  },
                ]
              : [],
          ),
        ),
      ),
    [prerequisites.data],
  )
  const visible =
    suggestions.data?.filter(
      (item) =>
        item.catalogProgramVariantId === selection.catalogProgramVariantId,
    ) ?? []
  const electiveCreditsBySemester = useMemo(() => {
    const completedElectiveCredits = result.electives.reduce(
      (total, block) => total + block.usefulCredits,
      0,
    )
    const semesterCredits = new Map<number, number>()
    for (const suggestion of visible)
      for (const semester of suggestion.semesters)
        if (!semesterCredits.has(semester.semester))
          semesterCredits.set(semester.semester, semester.electiveCredits)
    let creditsToSubtract = completedElectiveCredits
    return new Map(
      [...semesterCredits.entries()]
        .sort(([left], [right]) => left - right)
        .map(([semester, credits]) => {
          const removed = Math.min(creditsToSubtract, credits)
          creditsToSubtract -= removed
          return [semester, credits - removed]
        }),
    )
  }, [result.electives, visible])
  return (
    <section aria-label="Sugestão curricular" className="space-y-3">
      <h3 className="text-lg font-bold">Sugestão curricular</h3>
      <p className="text-xs text-muted-foreground">
        Distribuição recomendada pelo currículo, com disciplinas já cumpridas
        removidas. Créditos eletivos cumpridos são abatidos dos períodos em
        ordem, começando pelo primeiro. Os períodos não representam uma previsão
        de conclusão.
      </p>
      {suggestions.isPending && (
        <p role="status">Carregando sugestão curricular…</p>
      )}
      {suggestions.isError && (
        <p>
          Não foi possível carregar a sugestão.{' '}
          <Button variant="ghost" onClick={() => void suggestions.refetch()}>
            Tentar novamente
          </Button>
        </p>
      )}
      {suggestions.isSuccess && visible.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Nenhuma proposta disponível para esta modalidade.
        </p>
      )}
      {prerequisites.isError && (
        <p className="text-xs text-muted-foreground">
          Pré-requisitos indisponíveis. A sugestão continua disponível.
        </p>
      )}
      <div ref={rootRef} className="relative">
        <PrerequisiteGraph rootRef={rootRef} links={links} visible />
        <div className="space-y-4">
          {visible.map((suggestion) => (
            <div
              key={suggestion.id}
              role={view === 'table' ? 'table' : undefined}
              aria-label={
                view === 'table'
                  ? 'Sugestão curricular organizada por semestre'
                  : undefined
              }
              className="divide-y-2 divide-strong-border overflow-hidden rounded-md border-2 border-strong-border bg-card"
            >
              {view === 'table' && (
                <div
                  role="row"
                  className="grid bg-muted/60 text-xs font-black uppercase sm:grid-cols-[9rem_1fr]"
                >
                  <div
                    role="columnheader"
                    className="border-b-2 border-border px-3 py-2 sm:border-r-2 sm:border-b-0 sm:border-strong-border"
                  >
                    Semestre
                  </div>
                  <div className="grid grid-cols-[5rem_4rem_1fr] gap-2 border-b-2 border-border px-2 py-2">
                    <span role="columnheader">Código</span>
                    <span role="columnheader">Créditos</span>
                    <span role="columnheader">Nome</span>
                  </div>
                </div>
              )}
              {suggestion.semesters
                .filter(
                  (semester) =>
                    semester.courses.some(
                      (course) => !completed.has(course.id),
                    ) ||
                    (electiveCreditsBySemester.get(semester.semester) ??
                      semester.electiveCredits) > 0,
                )
                .map((semester) => {
                  const courses = semester.courses.filter(
                    (course) => !completed.has(course.id),
                  )
                  return (
                    <div
                      key={semester.semester}
                      role={view === 'table' ? 'rowgroup' : undefined}
                      className="grid sm:grid-cols-[9rem_1fr]"
                    >
                      <div className="border-b border-border bg-primary/5 p-3 text-sm sm:border-r-2 sm:border-b-0 sm:border-strong-border">
                        <h4 className="font-extrabold">
                          {semester.semester}º semestre
                        </h4>
                        <p className="text-xs text-muted-foreground">
                          {entryYear
                            ? `${((semester.semester - 1) % 2) + 1}s${entryYear + Math.floor((semester.semester - 1) / 2)}`
                            : 'Recomendado'}
                        </p>
                      </div>
                      <div
                        className={
                          view === 'compact'
                            ? 'min-w-0 space-y-2 p-3'
                            : 'min-w-0'
                        }
                        data-prerequisite-course-area
                      >
                        <div
                          className={
                            view === 'compact'
                              ? 'flex flex-wrap gap-3'
                              : 'divide-y divide-border'
                          }
                        >
                          {courses.map((course) => {
                            const enrolled = input.occurrences.some(
                              (item) =>
                                item.courseId === course.id &&
                                item.status === 'ENROLLED',
                            )
                            if (view === 'table')
                              return (
                                <div
                                  role="row"
                                  key={course.id}
                                  data-course-id={course.id}
                                  className="grid min-h-10 grid-cols-[5rem_4rem_1fr] items-center gap-2 px-2 py-2 text-sm"
                                >
                                  <span role="cell">
                                    <button
                                      type="button"
                                      onClick={() => openCourseDetails(course)}
                                      className="pomi-focus font-mono font-bold text-primary underline"
                                      aria-label={`${course.code}, ${course.name}${enrolled ? ', cursando' : ', ainda por cursar'}; abrir detalhes e consultar pré-requisitos`}
                                    >
                                      {course.code}
                                    </button>
                                  </span>
                                  <span role="cell">{course.credits}</span>
                                  <span
                                    role="cell"
                                    className="min-w-0 break-words"
                                  >
                                    {course.name}
                                    {enrolled ? ' · Cursando' : ''}
                                  </span>
                                </div>
                              )
                            return (
                              <button
                                key={course.id}
                                type="button"
                                data-course-id={course.id}
                                onClick={() => openCourseDetails(course)}
                                className="pomi-focus relative z-30 rounded-sm [&[data-prerequisite-tree=true]>span]:bg-primary/30 [&[data-prerequisite-active=true]>span]:bg-primary/50"
                                aria-label={`${course.code}, ${course.name}${enrolled ? ', cursando' : ', ainda por cursar'}; abrir detalhes e consultar pré-requisitos`}
                              >
                                <CompactVisual
                                  code={course.code}
                                  credits={course.credits}
                                  planned={enrolled}
                                />
                              </button>
                            )
                          })}
                        </div>
                        {(electiveCreditsBySemester.get(semester.semester) ??
                          semester.electiveCredits) > 0 &&
                          (view === 'table' ? (
                            <div
                              role="row"
                              className="grid min-h-10 grid-cols-[5rem_4rem_1fr] items-center gap-2 border-t border-border px-2 py-2 text-sm text-muted-foreground"
                            >
                              <span role="cell" className="font-semibold">
                                Eletivas
                              </span>
                              <span role="cell" className="tabular-nums">
                                {electiveCreditsBySemester.get(
                                  semester.semester,
                                ) ?? semester.electiveCredits}
                              </span>
                              <span role="cell">
                                Recomendados no currículo original; consulte os
                                saldos dos blocos abaixo.
                              </span>
                            </div>
                          ) : (
                            <p className="text-xs text-muted-foreground">
                              {electiveCreditsBySemester.get(
                                semester.semester,
                              ) ?? semester.electiveCredits}{' '}
                              créditos eletivos recomendados no currículo
                              original; consulte os saldos dos blocos abaixo.
                            </p>
                          ))}
                      </div>
                    </div>
                  )
                })}
              {suggestion.semesters.every(
                (semester) =>
                  semester.courses.every((course) =>
                    completed.has(course.id),
                  ) &&
                  (electiveCreditsBySemester.get(semester.semester) ??
                    semester.electiveCredits) === 0,
              ) && (
                <p className="p-3 text-sm">
                  Todas as disciplinas desta proposta foram cumpridas.
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
