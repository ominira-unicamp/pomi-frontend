import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  catalogProgramVariantForSelection,
  suggestionLabel,
} from '@pomi/planner-domain/curriculum'
import { emptyGuide, numericId } from '@pomi/planner-domain/semester'
import {
  createSemesterPlanning,
  loadSemesterPlannerStaticData,
} from './data/semesterPlanningApi'
import type { CatalogProgramId } from '@pomi/planner-domain/curriculum'
import type {
  GuideMode,
  SemesterPlanningDocument,
} from '@pomi/planner-domain/semester'
import type { InitialAcademicSelection } from '@/planning-drafts/components/InitialAcademicSelectionFields'
import type { SemesterDraftBootstrap } from '@/planning-drafts/data/planningDraftBootstrap'
import { loadPublicCatalogs } from '@/catalog/data/publicCatalogResources'
import { isApiError } from '@/api/errors'
import { requireCurrentUserId } from '@/features/identity/identityApi'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { loadProgramOptions } from '@/catalog/data/curriculumCatalogApi'
import { AutocompleteSelect } from '@/components/AutocompleteSelect'
import { ErrorState, LoadingState, PageContainer } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { InitialAcademicSelectionFields } from '@/planning-drafts/components/InitialAcademicSelectionFields'
import { listCurricula } from '@/features/curriculum-planner/data/curriculumPersistenceApi'
import { semesterDraftBootstrapKey } from '@/planning-drafts/data/planningDraftBootstrap'
import { loadCurriculumSuggestions } from '@/catalog/data/curriculumSuggestionApi'
import { mostRecentStudyPeriodsFirst } from '@/catalog/model/studyPeriodOrdering'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'
import { useStudentAcademicProfile } from '@/features/student/hooks/useStudentAcademicProfile'
import {
  privateQueryKeys,
  publicQueryKeys,
} from '@/integrations/tanstack-query/queryKeys'

export function SemesterPlanCreationPage() {
  const auth = useOptionalAuth()
  const sessionSubject = auth.sessionSubject ?? 'unknown-session'
  const lifetime = useMemo(() => ({ active: true }), [sessionSubject])
  const isCurrentSession = () => lifetime.active
  useEffect(() => {
    lifetime.active = true
    return () => {
      lifetime.active = false
    }
  }, [lifetime])
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { userId, profileQuery } = useStudentAcademicProfile()
  const [name, setName] = useState('Novo planejamento de semestre')
  const [studyPeriodId, setStudyPeriodId] = useState('')
  const [guideMode, setGuideMode] = useState<GuideMode>('program')
  const [curriculumId, setCurriculumId] = useState('')
  const [selection, setSelection] = useState<InitialAcademicSelection>({
    catalogId: '',
    programId: '',
    catalogProgramId: '',
    catalogProgramVariantId: '',
    languageId: '',
  })
  const selectionTouched = useRef(false)
  const [suggestionId, setSuggestionId] = useState('')
  const [error, setError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const creationAttempt = useRef<{ subject: string; id?: number } | undefined>(
    undefined,
  )
  const staticQuery = useQuery({
    queryKey: publicQueryKeys.semesterPlannerCreationStaticData(),
    queryFn: ({ signal }) =>
      loadSemesterPlannerStaticData(undefined, { signal }),
    staleTime: 60 * 60_000,
  })
  const catalogListQuery = useQuery({
    queryKey: ['public', 'catalogs'],
    queryFn: () => loadPublicCatalogs(),
    enabled: guideMode === 'program',
    staleTime: 0,
    meta: { publicResources: ['catalogs'] },
  })
  const catalogQuery = useQuery({
    queryKey: ['public', 'program-options', selection.catalogId],
    queryFn: async () => {
      const result = await loadProgramOptions({
        catalogId: Number(selection.catalogId),
      })
      if (!result.ok) throw new Error(result.error.code)
      return result.value
    },
    enabled: guideMode === 'program' && Boolean(selection.catalogId),
    staleTime: 0,
  })
  const curriculaQuery = useQuery({
    queryKey: privateQueryKeys.curricula(sessionSubject, userId),
    queryFn: () => listCurricula(userId!, auth.getAccessToken),
    enabled: guideMode === 'custom_curriculum' && Boolean(userId),
    retry: false,
  })
  const suggestionsQuery = useQuery({
    queryKey: publicQueryKeys.semesterPlannerCreationSuggestions(
      selection.catalogProgramId,
    ),
    queryFn: () =>
      loadCurriculumSuggestions(selection.catalogProgramId as CatalogProgramId),
    enabled: guideMode === 'program' && Boolean(selection.catalogProgramId),
    retry: false,
  })
  const suggestions = (suggestionsQuery.data ?? []).filter(
    (item) =>
      item.catalogProgramVariantId === selection.catalogProgramVariantId,
  )
  const suggestion = suggestions.find((item) => item.id === suggestionId)
  useEffect(() => {
    const latest = mostRecentStudyPeriodsFirst(
      staticQuery.data?.studyPeriods ?? [],
    ).find(
      (item) =>
        item.yearPeriod === 'FIRST_SEMESTER' ||
        item.yearPeriod === 'SECOND_SEMESTER',
    )
    if (latest) setStudyPeriodId((current) => current || String(latest.id))
  }, [staticQuery.data])
  useEffect(() => {
    const profile = profileQuery.data
    if (!profile || selectionTouched.current || selection.catalogProgramId)
      return
    const program = catalogQuery.data?.catalogPrograms.find(
      (item) =>
        Number(item.catalog.id) === profile.catalogId &&
        Number(item.program.id) === profile.programId,
    )
    setSelection({
      catalogId: String(profile.catalogId),
      programId: String(profile.programId),
      catalogProgramId: program?.id ?? '',
      catalogProgramVariantId: program
        ? (catalogProgramVariantForSelection(program, profile.specializationId)
            ?.id ?? '')
        : '',
      languageId: program?.languages.some(
        (item) => Number(item.id) === profile.languageId,
      )
        ? String(profile.languageId)
        : '',
    })
  }, [profileQuery.data, catalogQuery.data, selection.catalogProgramId])
  useEffect(() => {
    const matching = (suggestionsQuery.data ?? []).filter(
      (item) =>
        item.catalogProgramVariantId === selection.catalogProgramVariantId,
    )
    if (matching.length === 1) setSuggestionId(matching[0].id)
    else if (!matching.some((item) => item.id === suggestionId))
      setSuggestionId('')
  }, [suggestionsQuery.data, selection.catalogProgramVariantId, suggestionId])
  const programSelected = Boolean(
    selection.catalogProgramId && selection.catalogProgramVariantId,
  )
  const partialSelection =
    Boolean(
      selection.catalogId || selection.programId || selection.catalogProgramId,
    ) && !programSelected
  const canSubmit =
    Boolean(name.trim() && studyPeriodId) &&
    !submitting &&
    (guideMode === 'custom_curriculum'
      ? Boolean(auth.isAuthenticated)
      : !partialSelection &&
        (!programSelected ||
          (!suggestionsQuery.isPending &&
            !suggestionsQuery.isError &&
            (suggestions.length <= 1 || Boolean(suggestion)))))
  const document: SemesterPlanningDocument = {
    name: name.trim(),
    studyPeriodId: numericId(studyPeriodId),
    curriculumId: numericId(curriculumId),
    classIds: [],
    guide: {
      ...emptyGuide(),
      mode: guideMode,
      customCurriculumId: numericId(curriculumId),
      program: {
        catalogProgramId: programSelected
          ? numericId(selection.catalogProgramId)
          : null,
        catalogProgramVariantId: programSelected
          ? numericId(selection.catalogProgramVariantId)
          : null,
        languageId: programSelected ? numericId(selection.languageId) : null,
        suggestionId:
          programSelected && suggestion ? numericId(suggestion.id) : null,
      },
    },
  }
  async function submit() {
    if (!canSubmit || !document.studyPeriodId) return
    setSubmitting(true)
    setError(undefined)
    try {
      if (!auth.isAuthenticated) {
        queryClient.setQueryData<SemesterDraftBootstrap>(
          semesterDraftBootstrapKey,
          document,
        )
        await navigate({
          to: '/planejamentos-de-semestre/$planejamentoId',
          params: { planejamentoId: 'rascunho' },
        })
        return
      }
      const currentUserId = await requireCurrentUserId(auth.getAccessToken)
      if (!isCurrentSession()) return
      if (creationAttempt.current?.subject === sessionSubject) {
        if (creationAttempt.current.id) {
          await navigate({
            to: '/planejamentos-de-semestre/$planejamentoId',
            params: { planejamentoId: String(creationAttempt.current.id) },
          })
          return
        }
        setError(
          'A criação anterior não foi confirmada. Confira seus planejamentos antes de iniciar outra criação. Suas escolhas foram mantidas.',
        )
        return
      }
      creationAttempt.current = { subject: sessionSubject }
      const created = await createSemesterPlanning(
        currentUserId,
        {
          ...document,
          studyPeriodId: document.studyPeriodId,
        },
        auth.getAccessToken,
      )
      if (!isCurrentSession()) return
      creationAttempt.current = { subject: sessionSubject, id: created.id }
      await navigate({
        to: '/planejamentos-de-semestre/$planejamentoId',
        params: { planejamentoId: String(created.id) },
      })
    } catch (creationError) {
      console.error('[semester-planner] create failed', creationError)
      if (isApiError(creationError) && creationError.status < 500)
        creationAttempt.current = undefined
      setError(
        isApiError(creationError) && creationError.status < 500
          ? 'Não foi possível criar o planejamento. Suas escolhas foram mantidas para uma nova tentativa.'
          : 'Não foi possível confirmar a criação. Suas escolhas foram mantidas. Confira seus planejamentos antes de tentar novamente.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (staticQuery.isLoading)
    return (
      <PageContainer>
        <LoadingState label="Carregando opções do planejamento" />
      </PageContainer>
    )
  if (!staticQuery.data)
    return (
      <PageContainer>
        <ErrorState
          title="Não foi possível iniciar o planejamento"
          description="Períodos e dados acadêmicos não estão disponíveis."
          action={{
            label: 'Tentar novamente',
            onClick: () => void staticQuery.refetch(),
          }}
        />
      </PageContainer>
    )
  return (
    <PageContainer className="py-6 sm:py-8">
      <form
        className="mx-auto max-w-3xl space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <section className="space-y-6 rounded-md border-2 border-strong-border bg-card p-5 shadow-[4px_4px_0_var(--strong-border)] sm:p-7">
          <header>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Novo planejamento de semestre
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Defina os dados iniciais do planejamento.
            </p>
          </header>
          {error && (
            <p role="alert" className="text-sm font-semibold text-destructive">
              {error}
            </p>
          )}
          <div className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-bold">
                <span>Nome</span>
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="space-y-2 text-sm font-bold">
                <span>Período letivo</span>
                <AutocompleteSelect
                  ariaLabel="Período letivo do planejamento"
                  value={studyPeriodId}
                  options={mostRecentStudyPeriodsFirst(
                    staticQuery.data.studyPeriods,
                  ).map((item) => ({
                    value: String(item.id),
                    label: studyPeriodLabel(item),
                  }))}
                  placeholder="Escolha o período"
                  onValueChange={setStudyPeriodId}
                />
              </label>
            </div>
            <p className="text-xs text-muted-foreground">
              O período letivo ficará fixo após a criação.
            </p>
          </div>
          <fieldset
            aria-label="Guia de disciplinas"
            className="space-y-5 border-t border-strong-border/30 pt-5"
          >
            <div>
              <h2 className="text-xl font-extrabold">Guia de disciplinas</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Escolha a referência para organizar suas disciplinas.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Button
                type="button"
                aria-label="Curso"
                aria-pressed={guideMode === 'program'}
                variant={guideMode === 'program' ? 'default' : 'outline'}
                className="h-auto items-start justify-start whitespace-normal p-4 text-left"
                onClick={() => setGuideMode('program')}
              >
                <span>
                  <strong className="block">Curso</strong>
                  <span className="mt-1 block text-xs font-normal">
                    Sugestão por semestre e blocos do curso
                  </span>
                </span>
              </Button>
              <Button
                type="button"
                aria-label="Currículo customizado"
                aria-pressed={guideMode === 'custom_curriculum'}
                variant={
                  guideMode === 'custom_curriculum' ? 'default' : 'outline'
                }
                className="h-auto items-start justify-start whitespace-normal p-4 text-left"
                disabled={!auth.isAuthenticated}
                onClick={() => setGuideMode('custom_curriculum')}
              >
                <span>
                  <strong className="block">Currículo customizado</strong>
                  <span className="mt-1 block text-xs font-normal">
                    Disciplinas de um currículo salvo
                  </span>
                </span>
              </Button>
            </div>
            {!auth.isAuthenticated && (
              <p className="text-xs text-muted-foreground">
                Entre na sua conta para usar um currículo salvo.
              </p>
            )}
            {guideMode === 'program' ? (
              <div className="space-y-4">
                <InitialAcademicSelectionFields
                  programLabel="Curso"
                  staticData={
                    catalogQuery.data ?? { catalogPrograms: [], courses: [] }
                  }
                  catalogOptions={(catalogListQuery.data ?? [])
                    .map((item) => ({
                      value: String(item.id),
                      label: `Catálogo ${item.year}`,
                    }))
                    .sort((a, b) => b.label.localeCompare(a.label))}
                  value={selection}
                  onChange={(next) => {
                    selectionTouched.current = true
                    setSelection(next)
                    setSuggestionId('')
                  }}
                />
                {(catalogQuery.isFetching || catalogListQuery.isFetching) && (
                  <p role="status" className="text-sm text-muted-foreground">
                    Carregando cursos…
                  </p>
                )}
                {catalogListQuery.isError && (
                  <ErrorState
                    title="Não foi possível carregar os catálogos"
                    description="Suas escolhas foram mantidas."
                    action={{
                      label: 'Tentar novamente',
                      onClick: () => void catalogListQuery.refetch(),
                    }}
                  />
                )}
                {catalogQuery.isError && (
                  <ErrorState
                    title="Não foi possível carregar os cursos"
                    description="Suas escolhas foram mantidas."
                    action={{
                      label: 'Tentar novamente',
                      onClick: () => void catalogQuery.refetch(),
                    }}
                  />
                )}
                {programSelected &&
                  (suggestionsQuery.isError ? (
                    <ErrorState
                      title="Não foi possível carregar as sugestões"
                      description="Tente novamente antes de criar o planejamento."
                      action={{
                        label: 'Tentar novamente',
                        onClick: () => void suggestionsQuery.refetch(),
                      }}
                    />
                  ) : suggestionsQuery.isFetching ? (
                    <p role="status">Carregando sugestões…</p>
                  ) : suggestions.length > 0 ? (
                    <label className="block space-y-2 text-sm font-bold">
                      <span>Sugestão curricular</span>
                      <AutocompleteSelect
                        ariaLabel="Sugestão inicial do guia"
                        value={suggestionId}
                        disabled={suggestions.length === 1}
                        options={suggestions.map((item) => ({
                          value: item.id,
                          label: suggestionLabel(item),
                        }))}
                        placeholder="Escolha a sugestão"
                        onValueChange={setSuggestionId}
                      />
                    </label>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Esta modalidade não possui sugestão curricular. O guia
                      mostrará os blocos do curso.
                    </p>
                  ))}
                {!selection.catalogId && (
                  <p className="text-sm text-muted-foreground">
                    Você pode começar sem curso e preencher essa configuração no
                    guia depois.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Você também pode escolher o currículo depois, no guia.
                </p>
                {curriculaQuery.isLoading ? (
                  <LoadingState label="Carregando currículos salvos" />
                ) : curriculaQuery.isError ? (
                  <ErrorState
                    title="Não foi possível carregar seus currículos"
                    description="Suas escolhas foram mantidas."
                    action={{
                      label: 'Tentar novamente',
                      onClick: () => void curriculaQuery.refetch(),
                    }}
                  />
                ) : (
                  <label className="block space-y-2 text-sm font-bold">
                    <span>Currículo salvo</span>
                    <AutocompleteSelect
                      ariaLabel="Currículo inicial do guia"
                      value={curriculumId}
                      options={(curriculaQuery.data ?? []).map((item) => ({
                        value: String(item.id),
                        label: item.name,
                      }))}
                      placeholder="Escolha o currículo"
                      onValueChange={setCurriculumId}
                    />
                  </label>
                )}
                {curriculaQuery.isSuccess && !curriculaQuery.data.length && (
                  <p className="text-sm text-muted-foreground">
                    Você ainda não possui currículos salvos. Use o guia por
                    curso ou crie um planejamento de currículo primeiro.
                  </p>
                )}
              </div>
            )}
          </fieldset>
        </section>
        <div className="flex flex-wrap justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => void navigate({ to: '/planejamentos-de-semestre' })}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={!canSubmit}>
            {submitting
              ? 'Criando…'
              : auth.isAuthenticated
                ? 'Criar planejamento'
                : 'Começar rascunho'}
          </Button>
        </div>
      </form>
    </PageContainer>
  )
}
