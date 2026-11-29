import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'

import {
  catalogProgramVariantForSelection,
  suggestionLabel,
} from '@pomi/planner-domain/curriculum'
import type { CatalogProgramId } from '@pomi/planner-domain/curriculum'
import type { InitialAcademicSelection } from '@/planning-drafts/components/InitialAcademicSelectionFields'
import type { SemesterDraftBootstrap } from '@/planning-drafts/data/planningDraftBootstrap'
import type { SemesterPlanningDocument } from '@pomi/planner-domain/semester'
import { loadPublicCatalogs } from '@/catalog/data/publicCatalogResources'
import { isApiError } from '@/api/errors'
import { requireCurrentUserId } from '@/features/identity/identityApi'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { loadProgramOptions } from '@/catalog/data/curriculumCatalogApi'
import { AutocompleteSelect } from '@/components/AutocompleteSelect'
import { CreationWizard } from '@/components/CreationWizard'
import {
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
} from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { InitialAcademicSelectionFields } from '@/planning-drafts/components/InitialAcademicSelectionFields'
import { listCurricula } from '@/features/curriculum-planner/data/curriculumPersistenceApi'
import { semesterDraftBootstrapKey } from '@/planning-drafts/data/planningDraftBootstrap'
import { loadCurriculumSuggestions } from '@/catalog/data/curriculumSuggestionApi'
import {
  createSemesterPlanning,
  loadSemesterPlannerStaticData,
} from '@/features/semester-planner/data/semesterPlanningApi'

import { mostRecentStudyPeriodsFirst } from '@/catalog/model/studyPeriodOrdering'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'
import { useStudentAcademicProfile } from '@/features/student/hooks/useStudentAcademicProfile'
import {
  privateQueryKeys,
  publicQueryKeys,
} from '@/integrations/tanstack-query/queryKeys'

const steps = ['Identificação', 'Guia de disciplinas', 'Revisão']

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
  const [step, setStep] = useState(0)
  const [name, setName] = useState('Novo planejamento de semestre')
  const [studyPeriodId, setStudyPeriodId] = useState('')
  const [guideMode, setGuideMode] = useState<'none' | 'curriculum' | 'program'>(
    'none',
  )
  const [curriculumSource, setCurriculumSource] = useState<
    'saved' | 'suggestion'
  >('suggestion')
  const [curriculumId, setCurriculumId] = useState('')
  const [selection, setSelection] = useState<InitialAcademicSelection>({
    catalogId: '',
    programId: '',
    catalogProgramId: '',
    catalogProgramVariantId: '',
    languageId: '',
  })
  const [programSelection, setProgramSelection] =
    useState<InitialAcademicSelection | null>(null)
  const programValues = programSelection ?? selection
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
  const needsPrograms =
    step >= 1 &&
    guideMode !== 'none' &&
    (guideMode === 'program' || curriculumSource === 'suggestion')
  const selectedCatalogId =
    guideMode === 'program' ? programValues.catalogId : selection.catalogId
  const catalogListQuery = useQuery({
    queryKey: ['public', 'catalogs'],
    queryFn: () => loadPublicCatalogs(),
    enabled: needsPrograms,
    staleTime: 0,
    meta: { publicResources: ['catalogs'] },
  })
  const catalogQuery = useQuery({
    queryKey: ['public', 'program-options', selectedCatalogId],
    queryFn: async () => {
      const result = await loadProgramOptions({
        catalogId: Number(selectedCatalogId),
      })
      if (!result.ok) throw new Error(result.error.code)
      return result.value
    },
    staleTime: 0,
    enabled: needsPrograms && Boolean(selectedCatalogId),
  })
  const curriculaQuery = useQuery({
    queryKey: privateQueryKeys.curricula(sessionSubject, userId),
    queryFn: () => listCurricula(userId!, auth.getAccessToken),
    enabled: step >= 1 && guideMode === 'curriculum' && Boolean(userId),
    retry: false,
  })
  const suggestionsQuery = useQuery({
    queryKey: publicQueryKeys.semesterPlannerCreationSuggestions(
      selection.catalogProgramId,
    ),
    queryFn: () =>
      loadCurriculumSuggestions(selection.catalogProgramId as CatalogProgramId),
    enabled:
      step >= 1 &&
      guideMode === 'curriculum' &&
      curriculumSource === 'suggestion' &&
      Boolean(selection.catalogProgramId),
    retry: false,
  })
  const programsData = catalogQuery.data ?? { catalogPrograms: [], courses: [] }
  const catalogOptions = (catalogListQuery.data ?? [])
    .map((item) => ({ value: String(item.id), label: `Catálogo ${item.year}` }))
    .sort((a, b) => b.label.localeCompare(a.label))
  const suggestions = suggestionsQuery.data ?? []
  const suggestion = suggestions.find((item) => item.id === suggestionId)

  useEffect(() => {
    const latestPeriod = mostRecentStudyPeriodsFirst(
      staticQuery.data?.studyPeriods ?? [],
    ).find(
      (period) =>
        period.yearPeriod === 'FIRST_SEMESTER' ||
        period.yearPeriod === 'SECOND_SEMESTER',
    )
    if (latestPeriod)
      setStudyPeriodId((selected) => selected || String(latestPeriod.id))
  }, [staticQuery.data])

  useEffect(() => {
    if (suggestions.length === 1) setSuggestionId(suggestions[0].id)
    else if (!suggestions.some((item) => item.id === suggestionId))
      setSuggestionId('')
  }, [suggestionId, suggestions])

  useEffect(() => {
    const profile = profileQuery.data
    if (!profile || selection.catalogId) return
    setSelection((current) => ({
      ...current,
      catalogId: String(profile.catalogId),
      programId: String(profile.programId),
    }))
  }, [profileQuery.data, selection.catalogId])
  useEffect(() => {
    const profile = profileQuery.data
    if (!profile || selection.catalogProgramId || !catalogQuery.data) return
    const catalogProgram = catalogQuery.data.catalogPrograms.find(
      (item) =>
        Number(item.catalog.id) === profile.catalogId &&
        Number(item.program.id) === profile.programId,
    )
    if (!catalogProgram) return
    setSelection({
      catalogId: catalogProgram.catalog.id,
      programId: catalogProgram.program.id,
      catalogProgramId: catalogProgram.id,
      catalogProgramVariantId:
        catalogProgramVariantForSelection(
          catalogProgram,
          profile.specializationId,
        )?.id ?? '',
      languageId: catalogProgram.languages.some(
        (item) => Number(item.id) === profile.languageId,
      )
        ? String(profile.languageId)
        : '',
    })
  }, [catalogQuery.data, profileQuery.data, selection.catalogProgramId])

  useEffect(() => {
    if (!catalogQuery.data) return
    const reconcile = (
      current: InitialAcademicSelection,
    ): InitialAcademicSelection => {
      if (!current.catalogId || !current.programId || current.catalogProgramId)
        return current
      const program = catalogQuery.data.catalogPrograms.find(
        (item) =>
          item.catalog.id === current.catalogId &&
          item.program.id === current.programId,
      )
      return program
        ? {
            ...current,
            catalogProgramId: program.id,
            catalogProgramVariantId:
              catalogProgramVariantForSelection(program)?.id ?? '',
          }
        : current
    }
    setSelection(reconcile)
    setProgramSelection((current) => (current ? reconcile(current) : current))
  }, [catalogQuery.data])
  const validFirstStep = Boolean(name.trim() && studyPeriodId)
  const programSelectionComplete =
    !programSelection?.catalogProgramId ||
    Boolean(programSelection.catalogProgramVariantId)
  const validGuideStep =
    programSelectionComplete &&
    (guideMode === 'none' ||
      (guideMode === 'program' &&
        Boolean(
          programValues.catalogProgramId &&
          programValues.catalogProgramVariantId,
        )) ||
      (guideMode === 'curriculum' &&
        (curriculumSource === 'saved'
          ? Boolean(curriculumId)
          : Boolean(suggestion))))
  const generatedDocument: SemesterPlanningDocument = {
    name: name.trim(),
    studyPeriodId: studyPeriodId ? Number(studyPeriodId) : null,
    curriculumId:
      curriculumSource === 'saved' && curriculumId
        ? Number(curriculumId)
        : null,
    classIds: [],
    guide: {
      mode: guideMode,
      curriculum: {
        source:
          curriculumSource === 'saved'
            ? curriculumId
              ? 'saved'
              : null
            : suggestion
              ? 'suggestion'
              : null,
        curriculumId:
          curriculumSource === 'saved' && curriculumId
            ? Number(curriculumId)
            : null,
        suggestionId:
          curriculumSource === 'suggestion' && suggestion
            ? Number(suggestion.id)
            : null,
        suggestionCatalogProgramId:
          curriculumSource === 'suggestion' && selection.catalogProgramId
            ? Number(selection.catalogProgramId)
            : null,
      },
      program: {
        catalogProgramId:
          programSelection && programValues.catalogProgramId
            ? Number(programValues.catalogProgramId)
            : null,
        catalogProgramVariantId:
          programSelection && programValues.catalogProgramVariantId
            ? Number(programValues.catalogProgramVariantId)
            : null,
        languageId: programValues.languageId
          ? Number(programValues.languageId)
          : null,
      },
      manualCourseIds: [],
    },
  }
  const document = generatedDocument

  async function submit() {
    if (!validFirstStep || !validGuideStep || !document.studyPeriodId) return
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
        />
      </PageContainer>
    )

  const selectedPeriod = staticQuery.data.studyPeriods.find(
    (item) => String(item.id) === studyPeriodId,
  )
  const selectedCatalogProgram = catalogQuery.data?.catalogPrograms.find(
    (item) => item.id === selection.catalogProgramId,
  )
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Planejamento acadêmico"
        title="Novo planejamento de semestre"
        description="Escolha o período e como o guia deve apresentar as disciplinas disponíveis."
      />
      {error && (
        <p
          role="alert"
          className="mb-5 rounded-md border-2 border-destructive p-3 text-sm font-semibold text-destructive"
        >
          {error}
        </p>
      )}
      <CreationWizard
        step={step}
        steps={steps}
        canContinue={
          step === 0 ? validFirstStep : step === 1 ? validGuideStep : true
        }
        isSubmitting={submitting}
        submitLabel={
          auth.isAuthenticated ? 'Criar planejamento' : 'Criar rascunho'
        }
        onBack={() => setStep((current) => current - 1)}
        onCancel={() => void navigate({ to: '/planejamentos-de-semestre' })}
        onContinue={() =>
          step < 2 ? setStep((current) => current + 1) : void submit()
        }
      >
        {step === 0 && (
          <div className="space-y-5">
            <StepTitle
              title="Identificação e período"
              description="O período determina quais turmas e horários estarão disponíveis e ficará fixo depois da criação."
            />
            <label className="block space-y-2 text-sm font-bold">
              <span>Nome</span>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <span className="block text-xs font-normal text-muted-foreground">
                Use um nome que ajude a comparar esta alternativa com outros
                horários.
              </span>
            </label>
            <label className="block space-y-2 text-sm font-bold">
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
              <span className="block text-xs font-normal text-muted-foreground">
                Somente turmas oferecidas neste período poderão ser adicionadas.
              </span>
            </label>
          </div>
        )}
        {step === 1 && (
          <div className="space-y-6">
            <StepTitle
              title="Guia de disciplinas"
              description="O guia filtra o que aparece como opção; ele não adiciona nenhuma turma automaticamente."
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <GuideChoice
                active={guideMode === 'curriculum'}
                title="Currículo"
                description="Mostra disciplinas de um currículo salvo ou de uma sugestão oficial."
                onClick={() => setGuideMode('curriculum')}
              />
              <GuideChoice
                active={guideMode === 'program'}
                title="Programa"
                description="Mostra disciplinas que atendem aos blocos do programa escolhido."
                onClick={() => {
                  setProgramSelection(programValues)
                  setGuideMode('program')
                }}
              />
              <GuideChoice
                active={guideMode === 'none'}
                title="Nenhum"
                description="Começa com seleção livre para adicionar disciplinas manualmente."
                onClick={() => setGuideMode('none')}
              />
            </div>
            {guideMode !== 'none' &&
              (catalogQuery.isLoading || catalogListQuery.isLoading) && (
                <LoadingState label="Carregando programas" />
              )}
            {guideMode !== 'none' && catalogListQuery.isError && (
              <ErrorState
                title="Não foi possível carregar os catálogos"
                description="Suas escolhas foram preservadas."
                action={{
                  label: 'Tentar novamente',
                  onClick: () => void catalogListQuery.refetch(),
                }}
              />
            )}
            {guideMode !== 'none' && catalogQuery.isError && (
              <ErrorState
                title="Não foi possível carregar os programas"
                description="Suas escolhas foram preservadas."
                action={{
                  label: 'Tentar novamente',
                  onClick: () => void catalogQuery.refetch(),
                }}
              />
            )}
            {guideMode === 'curriculum' && (
              <div className="space-y-5 border-t border-strong-border/30 pt-5">
                {auth.isAuthenticated &&
                  (curriculaQuery.data?.length ?? 0) > 0 && (
                    <div className="flex gap-2">
                      <Button
                        variant={
                          curriculumSource === 'saved' ? 'default' : 'outline'
                        }
                        onClick={() => setCurriculumSource('saved')}
                      >
                        Currículo salvo
                      </Button>
                      <Button
                        variant={
                          curriculumSource === 'suggestion'
                            ? 'default'
                            : 'outline'
                        }
                        onClick={() => setCurriculumSource('suggestion')}
                      >
                        Sugestão curricular
                      </Button>
                    </div>
                  )}
                {curriculumSource === 'saved' && auth.isAuthenticated ? (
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
                    <span className="block text-xs font-normal text-muted-foreground">
                      O guia usa as disciplinas já organizadas nesse
                      planejamento curricular.
                    </span>
                  </label>
                ) : (
                  <>
                    <InitialAcademicSelectionFields
                      staticData={programsData}
                      catalogOptions={catalogOptions}
                      value={selection}
                      showSpecialization={false}
                      showLanguage={false}
                      onChange={(next) => {
                        setSelection(next)
                        setSuggestionId('')
                      }}
                    />
                    <label className="block space-y-2 text-sm font-bold">
                      <span>Sugestão</span>
                      <AutocompleteSelect
                        ariaLabel="Sugestão inicial do guia"
                        value={suggestionId}
                        disabled={
                          !selection.catalogProgramId ||
                          suggestions.length === 1
                        }
                        options={suggestions.map((item) => ({
                          value: item.id,
                          label: suggestionLabel(item),
                        }))}
                        placeholder={
                          selection.catalogProgramId
                            ? 'Escolha a sugestão'
                            : 'Escolha catálogo e programa primeiro'
                        }
                        onValueChange={setSuggestionId}
                      />
                      <span className="block text-xs font-normal text-muted-foreground">
                        A sugestão define quais disciplinas aparecem organizadas
                        por semestre.
                      </span>
                    </label>
                  </>
                )}
              </div>
            )}
            {guideMode === 'program' && (
              <div className="border-t border-strong-border/30 pt-5">
                <InitialAcademicSelectionFields
                  staticData={programsData}
                  catalogOptions={catalogOptions}
                  value={programValues}
                  onChange={setProgramSelection}
                />
                <Button
                  variant="outline"
                  onClick={() => {
                    setProgramSelection({
                      catalogId: '',
                      programId: '',
                      catalogProgramId: '',
                      catalogProgramVariantId: '',
                      languageId: '',
                    })
                    setGuideMode('none')
                  }}
                >
                  Remover configuração de programa
                </Button>
                {!validGuideStep && (
                  <p
                    role="status"
                    className="mt-4 text-sm text-muted-foreground"
                  >
                    Para usar o guia por programa, selecione catálogo, programa,
                    modalidade, quando disponível. A língua é opcional. Se essas
                    opções não estiverem disponíveis, escolha outro programa ou
                    use o guia Nenhum.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
        {step === 2 && (
          <div className="space-y-5">
            <StepTitle
              title="Revise o planejamento"
              description="O planejamento será criado somente ao confirmar esta etapa."
            />
            <dl className="divide-y divide-strong-border/20">
              <ReviewRow label="Nome" value={name} />
              <ReviewRow
                label="Período"
                value={selectedPeriod ? studyPeriodLabel(selectedPeriod) : ''}
              />
              <ReviewRow
                label="Guia"
                value={
                  guideMode === 'none'
                    ? 'Nenhum — seleção livre'
                    : guideMode === 'program'
                      ? `Programa${selectedCatalogProgram ? ` — ${selectedCatalogProgram.program.code} ${selectedCatalogProgram.program.name}` : ''}`
                      : curriculumSource === 'saved'
                        ? `Currículo salvo — ${curriculaQuery.data?.find((item) => String(item.id) === curriculumId)?.name ?? ''}`
                        : `Sugestão curricular — ${suggestion ? suggestionLabel(suggestion) : ''}`
                }
              />
            </dl>
          </div>
        )}
      </CreationWizard>
    </PageContainer>
  )
}

function StepTitle({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div>
      <h2 className="text-xl font-extrabold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
  )
}

function GuideChoice({
  active,
  title,
  description,
  onClick,
}: {
  active: boolean
  title: string
  description: string
  onClick: () => void
}) {
  return (
    <Button
      type="button"
      variant={active ? 'default' : 'outline'}
      className="h-auto items-start justify-start whitespace-normal p-4 text-left"
      onClick={onClick}
    >
      <span>
        <strong className="block">{title}</strong>
        <span className="mt-1 block text-xs font-normal">{description}</span>
      </span>
    </Button>
  )
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]">
      <dt className="text-sm font-bold">{label}</dt>
      <dd className="text-sm text-muted-foreground">{value}</dd>
    </div>
  )
}
