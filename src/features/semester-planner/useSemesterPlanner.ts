import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'

import {
  emptyGuide,
  guideFromApi,
  numericId,
} from '@pomi/planner-domain/semester'
import { catalogProgramVariantForSelection } from '@pomi/planner-domain/curriculum'
import { buildSemesterGuideView } from './model/semesterGuideView'

import { useSemesterEligibility } from './hooks/useSemesterEligibility'
import { useSemesterPlanningSession } from './hooks/useSemesterPlanningSession'
import { useSemesterAlternatives } from './hooks/useSemesterAlternatives'
import type { SemesterSessionRegistry } from './application/semesterSessionRegistry'
import type {
  GuideChanges,
  GuideMode,
  SemesterPlannerCommand,
  SemesterPlanningDocument,
  SemesterPlanningGuide,
} from '@pomi/planner-domain/semester'
import type { SemesterDraftBootstrap } from '@/planning-drafts/data/planningDraftBootstrap'
import type { SemesterPlanningVisibility } from '@/features/semester-planner/data/semesterPlanningApi'
import type { SemesterPlanningExportData } from '@/features/semester-planner/model/semesterPlanningExport'
import type { useSemesterPlannerPreferences } from './hooks/useSemesterPlannerPreferences'
import { isPublicOffersSessionValidated } from '@/lib/publicDataRevisions'

import { useOptionalAuth } from '@/auth/AuthProvider'
import {
  deleteSemesterPlanning,
  updateSemesterPlanningVisibility,
} from '@/features/semester-planner/data/semesterPlanningApi'

import { useSemesterPlannerQueries } from '@/features/semester-planner/hooks/useSemesterPlannerQueries'
import { isApprovedStudentCourseAttempt } from '@/academic-record/data/studentApi'

import { semesterDraftBootstrapKey } from '@/planning-drafts/data/planningDraftBootstrap'
import { saveDraftHandoff } from '@/planning-drafts/data/planningDraftHandoff'

import { mostRecentStudyPeriodsFirst } from '@/catalog/model/studyPeriodOrdering'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'
import { useScheduleGridSelection } from '@/features/semester-planner/hooks/useScheduleGridSelection'
import { compareProgramCodes } from '@/catalog/model/programOrdering'

import { useTheme } from '@/components/ThemeProvider'

export function useSemesterPlanner({
  planningId = 'rascunho',
  preferences,
  registry,
}: {
  planningId?: string
  preferences: ReturnType<typeof useSemesterPlannerPreferences>
  registry: SemesterSessionRegistry
}) {
  const { resolvedTheme } = useTheme()
  const [exportData, setExportData] = useState<SemesterPlanningExportData>()
  const auth = useOptionalAuth()
  const sessionSubject = auth.sessionSubject ?? 'anonymous-session'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [draftBootstrap] = useState(() =>
    planningId === 'rascunho'
      ? queryClient.getQueryData<SemesterDraftBootstrap>(
          semesterDraftBootstrapKey,
        )
      : undefined,
  )
  const [studyPeriodId, setStudyPeriodId] = useState<number | undefined>(
    draftBootstrap?.studyPeriodId ?? undefined,
  )
  const [studyPeriodLocked, setStudyPeriodLocked] = useState(
    Boolean(draftBootstrap?.studyPeriodId),
  )
  const [activePlanId, setActivePlanId] = useState<number>()
  const [visibility, setVisibility] =
    useState<SemesterPlanningVisibility>('PRIVATE')
  const [visibilityDraft, setVisibilityDraft] =
    useState<SemesterPlanningVisibility>('PRIVATE')
  const [visibilityDialogOpen, setVisibilityDialogOpen] = useState(false)
  const [selectedClassDetailsId, setSelectedClassDetailsId] = useState<number>()
  const [selectedCourseDetailsId, setSelectedCourseDetailsId] =
    useState<number>()
  const {
    mobileView,
    setMobileView,
    guideTab,
    setGuideTab,
    disciplineView,
    setDisciplineView,
  } = preferences
  const [isSaving, setIsSaving] = useState(false)
  const [saveDraftDialogOpen, setSaveDraftDialogOpen] = useState(false)
  const [guideMode, setGuideMode] = useState<GuideMode>('none')
  const [guideCurriculumId, setGuideCurriculumId] = useState<number | null>()
  const [guideConfigurationOpen, setGuideConfigurationOpen] = useState(false)
  const [configurationMode, setConfigurationMode] = useState<
    'custom_curriculum' | 'program'
  >('custom_curriculum')
  const [manualCourseIds, setManualCourseIds] = useState<ReadonlyArray<number>>(
    [],
  )
  const [manualCourseDialogOpen, setManualCourseDialogOpen] = useState(false)
  const [openedCourseId, setOpenedCourseId] = useState<number>()
  const [addingClass, setAddingClass] = useState(false)
  const [classPickerCourseId, setClassPickerCourseId] = useState('')
  const { filters, updateFilters } = preferences
  const {
    ref: gridSelectionRef,
    activeSelection: activeGridSelection,
    highlightedDayIndexes,
    isDragging: isDraggingGridSelection,
    onPointerDown: handleGridPointerDown,
    onPointerMove: handleGridPointerMove,
    onPointerUp: finishGridSelection,
    onPointerCancel: cancelGridSelection,
  } = useScheduleGridSelection({
    enabled: true,
    filterDays: filters.days,
    filterStart: filters.start,
    filterEnd: filters.end,
    onFilterChange: ({ days: nextDays, start, end }) => {
      updateFilters({ days: nextDays, start, end, timePeriods: [] })
    },
  })
  const [anonymousSuggestionId, setAnonymousSuggestionId] = useState('')
  const [programCatalogId, setProgramCatalogId] = useState('')
  const [programCatalogTouched, setProgramCatalogTouched] = useState(false)
  const [programCatalogProgramId, setProgramCatalogProgramId] = useState('')
  const [programCatalogProgramVariantId, setProgramCatalogProgramVariantId] =
    useState('')
  const [programLanguageId, setProgramLanguageId] = useState('')
  const [anonymousSuggestionCourseIds, setAnonymousSuggestionCourseIds] =
    useState<
      ReadonlyArray<
        Readonly<{ semester: number; courseIds: ReadonlyArray<number> }>
      >
    >()
  const [initialDocument, setDocument] = useState<SemesterPlanningDocument>(
    draftBootstrap ?? {
      name: 'Novo planejamento de semestre',
      studyPeriodId: null,
      curriculumId: null,
      classIds: [],
      guide: emptyGuide(),
    },
  )
  const [error, setError] = useState<string>()
  const flushPending = useRef<(() => Promise<boolean>) | undefined>(undefined)
  const {
    userId,
    studentProfileQuery,
    query,
    refreshOffers,
    catalogListQuery,
    plansQuery,
    courseAttemptsQuery,
    professorEvaluationSummariesQuery,
    curriculaQuery,
    curriculumQuery,
    anonymousCurriculumDataQuery,
    anonymousSuggestionsQuery,
    planQuery,
  } = useSemesterPlannerQueries({
    getAccessToken: auth.getAccessToken,
    authInitialized: auth.initialized,
    studyPeriodId,
    guideCurriculumId,
    anonymousCatalogProgramId: programCatalogProgramId,
    planningId,
    needsCurricula:
      guideConfigurationOpen && configurationMode === 'custom_curriculum',
    needsSavedCurriculum: guideMode === 'custom_curriculum',
    needsPrograms: guideConfigurationOpen || guideMode === 'program',
    programsCatalogId: numericId(programCatalogId) ?? undefined,
    savedProgramId: documentProgramId(initialDocument.guide),
    beforeRefresh: async () => {
      if (flushPending.current && !(await flushPending.current()))
        throw new Error(
          'Salve as alterações pendentes antes de atualizar as ofertas.',
        )
    },
  })
  const { session, state: sessionState } = useSemesterPlanningSession({
    data: query.data,
    initialDocument,
    identity: `${sessionSubject}:${planningId}`,
    sessionSubject,
    userId,
    planningId: activePlanId,
    getAccessToken: auth.getAccessToken,
    onConfirmed: () => undefined,
    registry,
  })
  const alternatives = useSemesterAlternatives({
    session,
    sessionSubject,
    userId,
    activePlanId,
    studyPeriodId,
    getAccessToken: auth.getAccessToken,
    plans: plansQuery.data,
  })
  flushPending.current = session
    ? () => (session.hasPending() ? session.flush() : Promise.resolve(true))
    : undefined
  useEffect(() => {
    registry.setAllowed(
      (plansQuery.data ?? [])
        .filter((plan) => plan.studyPeriodId === studyPeriodId)
        .map((plan) => plan.id),
    )
  }, [registry, plansQuery.data, studyPeriodId])
  const offersEditable =
    !studyPeriodId ||
    Boolean(
      query.data &&
      !query.isFetching &&
      !query.isError &&
      isPublicOffersSessionValidated(studyPeriodId),
    )
  const document = sessionState?.snapshot?.document ?? initialDocument
  const snapshot = sessionState?.snapshot
  useEffect(() => {
    if (
      query.data &&
      filters.courseId &&
      !query.data.courses.some(
        (course) => String(course.id) === filters.courseId,
      )
    ) {
      updateFilters({ courseId: '' })
      setError(
        'O filtro de disciplina foi removido porque ela não está disponível neste período.',
      )
    }
  }, [query.data, filters.courseId])
  useEffect(() => {
    if (studyPeriodId && snapshot && !snapshot.document.studyPeriodId)
      void session?.dispatch({ type: 'selectStudyPeriod', studyPeriodId })
  }, [session, studyPeriodId, snapshot?.document.studyPeriodId])
  const eligibility = useSemesterEligibility({
    data: query.data,
    catalogId: studentProfileQuery.isError
      ? undefined
      : studentProfileQuery.data?.catalogId,
    programId: studentProfileQuery.isError
      ? undefined
      : studentProfileQuery.data?.programId,
    attempts: courseAttemptsQuery.isError
      ? undefined
      : courseAttemptsQuery.data,
    studyPeriodId,
  })
  const professorEvaluationSummaries = useMemo(
    () =>
      new Map(
        (professorEvaluationSummariesQuery.data ?? []).map((summary) => [
          summary.professor.id,
          summary,
        ]),
      ),
    [professorEvaluationSummariesQuery.data],
  )
  const completedCourseIds = useMemo(
    () =>
      new Set(
        (courseAttemptsQuery.data ?? [])
          .filter(isApprovedStudentCourseAttempt)
          .map((attempt) => attempt.courseId),
      ),
    [courseAttemptsQuery.data],
  )
  useEffect(() => {
    if (draftBootstrap)
      queryClient.removeQueries({ queryKey: semesterDraftBootstrapKey })
  }, [draftBootstrap, queryClient])
  useEffect(() => {
    const first = query.data
      ? mostRecentStudyPeriodsFirst(query.data.studyPeriods).at(0)
      : undefined
    if (!studyPeriodId && first) setStudyPeriodId(first.id)
  }, [query.data?.studyPeriods, studyPeriodId])
  useEffect(() => {
    const guide = document.guide
    setGuideMode(guide.mode)
    setGuideCurriculumId(guide.customCurriculumId)
    setAnonymousSuggestionId(
      guide.program.suggestionId ? String(guide.program.suggestionId) : '',
    )
    setProgramCatalogProgramId(
      guide.program.catalogProgramId
        ? String(guide.program.catalogProgramId)
        : '',
    )
    setProgramCatalogProgramVariantId(
      guide.program.catalogProgramVariantId
        ? String(guide.program.catalogProgramVariantId)
        : '',
    )
    setProgramLanguageId(
      guide.program.languageId ? String(guide.program.languageId) : '',
    )
    setManualCourseIds(guide.manualCourseIds)
  }, [document.guide])
  useEffect(() => {
    const profile = studentProfileQuery.data
    if (
      !profile ||
      !guideConfigurationOpen ||
      document.guide.program.catalogProgramId
    )
      return
    if (!programCatalogId && !programCatalogTouched)
      setProgramCatalogId(String(profile.catalogId))
  }, [
    studentProfileQuery.data,
    guideConfigurationOpen,
    document.guide.program.catalogProgramId,
    programCatalogId,
    programCatalogTouched,
  ])
  const anonymousCatalogPrograms = useMemo(
    () => anonymousCurriculumDataQuery.data?.catalogPrograms ?? [],
    [anonymousCurriculumDataQuery.data?.catalogPrograms],
  )
  const anonymousCatalogs = useMemo(
    () =>
      (catalogListQuery.data ?? [])
        .map((item) => ({
          value: String(item.id),
          label: `Catálogo ${item.year}`,
        }))
        .sort((a, b) => b.label.localeCompare(a.label)),
    [catalogListQuery.data],
  )
  const programCatalogPrograms = useMemo(
    () =>
      anonymousCatalogPrograms
        .filter(
          (catalogProgram) => catalogProgram.catalog.id === programCatalogId,
        )
        .sort((left, right) =>
          compareProgramCodes(left.program, right.program),
        ),
    [anonymousCatalogPrograms, programCatalogId],
  )
  const selectedProgramCatalog = useMemo(
    () =>
      anonymousCatalogPrograms.find(
        (catalogProgram) => catalogProgram.id === programCatalogProgramId,
      ),
    [anonymousCatalogPrograms, programCatalogProgramId],
  )
  useEffect(() => {
    const profile = studentProfileQuery.data
    if (
      !profile ||
      !guideConfigurationOpen ||
      document.guide.program.catalogProgramId
    )
      return
    const catalogProgram = anonymousCatalogPrograms.find(
      (item) =>
        Number(item.catalog.id) === profile.catalogId &&
        Number(item.program.id) === profile.programId,
    )
    if (!catalogProgram) return
    if (!programCatalogTouched && !programCatalogProgramId) {
      setProgramCatalogId(String(catalogProgram.catalog.id))
      setProgramCatalogProgramId(String(catalogProgram.id))
      setProgramCatalogProgramVariantId(
        catalogProgramVariantForSelection(
          catalogProgram,
          profile.specializationId,
        )?.id ?? '',
      )
      setProgramLanguageId(
        catalogProgram.languages.some(
          (item) => Number(item.id) === profile.languageId,
        )
          ? String(profile.languageId)
          : '',
      )
    }
  }, [
    anonymousCatalogPrograms,
    guideConfigurationOpen,
    document.guide.program.catalogProgramId,
    programCatalogTouched,
    programCatalogProgramId,
    studentProfileQuery.data,
  ])
  const anonymousSuggestions = anonymousSuggestionsQuery.data ?? []
  const selectedAnonymousSuggestion = anonymousSuggestions.find(
    (suggestion) =>
      Number(suggestion.id) === document.guide.program.suggestionId,
  )
  useEffect(() => {
    if (!programCatalogTouched && document.guide.program.catalogProgramId) {
      const program = anonymousCatalogPrograms.find(
        (item) => Number(item.id) === document.guide.program.catalogProgramId,
      )
      if (program) setProgramCatalogId(String(program.catalog.id))
    }
  }, [anonymousCatalogPrograms, document.guide, programCatalogTouched])
  useEffect(() => {
    setAnonymousSuggestionCourseIds(
      selectedAnonymousSuggestion?.semesters.map((semester) => ({
        semester: semester.semester,
        courseIds: semester.courses.map((course) => Number(course.id)),
      })) ?? [],
    )
  }, [selectedAnonymousSuggestion])
  function updateGuide(next: SemesterPlanningGuide) {
    if (!offersEditable) {
      setError('Atualize as ofertas antes de alterar o guia.')
      return
    }
    setGuideMode(next.mode)
    setGuideCurriculumId(next.customCurriculumId)
    setAnonymousSuggestionId(
      next.program.suggestionId ? String(next.program.suggestionId) : '',
    )
    setProgramCatalogProgramId(
      next.program.catalogProgramId
        ? String(next.program.catalogProgramId)
        : '',
    )
    setProgramCatalogProgramVariantId(
      next.program.catalogProgramVariantId
        ? String(next.program.catalogProgramVariantId)
        : '',
    )
    setProgramLanguageId(
      next.program.languageId ? String(next.program.languageId) : '',
    )
    setManualCourseIds(next.manualCourseIds)
    const programPartial =
      next.program.catalogProgramId !== null &&
      next.program.catalogProgramVariantId === null
    if (programPartial) return
    void dispatch({ type: 'setGuide', guide: next })
  }
  function guideWith(changes: GuideChanges): SemesterPlanningGuide {
    return {
      ...document.guide,
      ...changes,
      program: { ...document.guide.program, ...changes.program },
    }
  }
  const matchingSuggestions = anonymousSuggestions.filter(
    (suggestion) =>
      suggestion.catalogProgramVariantId === programCatalogProgramVariantId,
  )
  useEffect(() => {
    if (!guideConfigurationOpen) return
    const matching = anonymousSuggestions.filter(
      (suggestion) =>
        suggestion.catalogProgramVariantId === programCatalogProgramVariantId,
    )
    if (matching.length === 1) setAnonymousSuggestionId(matching[0].id)
    else if (!matching.some((item) => item.id === anonymousSuggestionId))
      setAnonymousSuggestionId('')
  }, [
    anonymousSuggestionsQuery.data,
    programCatalogProgramVariantId,
    guideConfigurationOpen,
    anonymousSuggestionId,
  ])
  useEffect(() => {
    if (guideConfigurationOpen) return
    const program = document.guide.program
    setProgramCatalogProgramId(String(program.catalogProgramId ?? ''))
    setProgramCatalogProgramVariantId(
      String(program.catalogProgramVariantId ?? ''),
    )
    setProgramLanguageId(String(program.languageId ?? ''))
    setAnonymousSuggestionId(String(program.suggestionId ?? ''))
    const catalog = anonymousCatalogPrograms.find(
      (item) => Number(item.id) === program.catalogProgramId,
    )
    setProgramCatalogId(catalog?.catalog.id ?? '')
    setProgramCatalogTouched(false)
  }, [
    guideConfigurationOpen,
    document.guide,
    anonymousCurriculumDataQuery.data,
  ])
  const loadedView = useMemo(
    () =>
      buildSemesterGuideView({
        data: query.data,
        snapshot,
        document,
        anonymousData: anonymousCurriculumDataQuery.data,
        curriculum: curriculumQuery.data,
        anonymousSuggestionCourseIds,
        suggestionCourses: selectedAnonymousSuggestion?.semesters.flatMap(
          (semester) =>
            semester.courses.map((course) => ({
              ...course,
              id: Number(course.id),
            })),
        ),
        completedCourseIds,
        eligibility,
        filters,
        guideCurriculumId,
        guideMode,
        manualCourseIds,
        programLanguageId: String(document.guide.program.languageId ?? ''),
        programCatalogProgramVariantId: String(
          document.guide.program.catalogProgramVariantId ?? '',
        ),
        selectedProgramCatalog: anonymousCatalogPrograms.find(
          (item) => Number(item.id) === document.guide.program.catalogProgramId,
        ),
      }),
    [
      anonymousCurriculumDataQuery.data,
      anonymousSuggestionCourseIds,
      completedCourseIds,
      eligibility,
      curriculumQuery.data,
      document,
      selectedAnonymousSuggestion,
      anonymousCatalogPrograms,
      filters,
      guideCurriculumId,
      guideMode,
      manualCourseIds,
      programLanguageId,
      programCatalogProgramVariantId,
      query.data,
      selectedProgramCatalog,
      snapshot,
    ],
  )
  async function dispatch(command: SemesterPlannerCommand) {
    if (!session) return
    if (
      !offersEditable &&
      command.type !== 'rename' &&
      command.type !== 'selectStudyPeriod'
    ) {
      setError(
        'Aguarde a atualização das turmas e horários antes de editar o planejamento.',
      )
      return
    }
    const result = await session.dispatch(command)
    if (!result.ok) {
      setError(
        result.error.code === 'courseAlreadyHasClass'
          ? 'Esta disciplina já possui uma turma no planejamento. Escolha “Trocar turma” para substituí-la.'
          : 'Não foi possível concluir a operação.',
      )
      return
    }
    setError(undefined)
  }
  function applyProgramConfiguration() {
    const catalogProgramId = numericId(programCatalogProgramId)
    const catalogProgramVariantId = numericId(programCatalogProgramVariantId)
    if (catalogProgramId && !catalogProgramVariantId) {
      setError('Escolha a modalidade do curso antes de aplicar.')
      return
    }
    const suggestion = matchingSuggestions.find(
      (item) => item.id === anonymousSuggestionId,
    )
    updateGuide(
      guideWith({
        mode: 'program',
        program: {
          catalogProgramId,
          catalogProgramVariantId: catalogProgramId
            ? catalogProgramVariantId
            : null,
          languageId: catalogProgramId ? numericId(programLanguageId) : null,
          suggestionId:
            catalogProgramId && suggestion ? numericId(suggestion.id) : null,
        },
      }),
    )
    setGuideConfigurationOpen(false)
  }
  function changePeriod(nextId: number) {
    if (studyPeriodLocked && nextId !== studyPeriodId) {
      setError(
        'O período do planejamento já foi definido e não pode ser alterado.',
      )
      return
    }
    if (document.classIds.length > 0 && nextId !== studyPeriodId) {
      setError('Remova as turmas atuais antes de trocar o período letivo.')
      return
    }
    if (nextId !== studyPeriodId) setStudyPeriodLocked(true)
    setStudyPeriodId(nextId)
    void dispatch({ type: 'selectStudyPeriod', studyPeriodId: nextId })
  }
  const [draftStorageError, setDraftStorageError] = useState<string>()
  function saveDraft() {
    if (!studyPeriodId) return
    setDraftStorageError(undefined)
    try {
      saveDraftHandoff({
        version: 1,
        kind: 'semester',
        document: {
          ...document,
          studyPeriodId,
          name:
            document.name.trim() ||
            `Planejamento ${(() => {
              const period = query.data?.studyPeriods.find(
                (item) => item.id === studyPeriodId,
              )
              return period ? studyPeriodLabel(period) : ''
            })()}`,
        },
      })
      void auth.login(window.location.href)
    } catch {
      setDraftStorageError(
        'Não foi possível guardar o rascunho neste navegador. Suas escolhas continuam nesta aba; libere o armazenamento e tente novamente.',
      )
    }
  }
  function selectPlan(planId: number) {
    const plan =
      (planQuery.data?.id === planId ? planQuery.data : undefined) ??
      plansQuery.data?.find((item) => item.id === planId)
    if (!plan) return
    setActivePlanId(plan.id)
    setVisibilityDialogOpen(false)
    setGuideConfigurationOpen(false)
    setManualCourseDialogOpen(false)
    setSaveDraftDialogOpen(false)
    setExportData(undefined)
    setSelectedClassDetailsId(undefined)
    setSelectedCourseDetailsId(undefined)
    setOpenedCourseId(undefined)
    setAddingClass(false)
    setClassPickerCourseId('')
    setVisibility(plan.visibility)
    setStudyPeriodLocked(true)
    setStudyPeriodId(plan.studyPeriodId)
    const existingDocument = registry.get(plan.id)?.getState()
      .snapshot?.document
    const nextGuide = existingDocument?.guide ?? guideFromApi(plan.guide)
    setGuideMode(nextGuide.mode)
    setGuideCurriculumId(nextGuide.customCurriculumId)
    setAnonymousSuggestionId(
      nextGuide.program.suggestionId
        ? String(nextGuide.program.suggestionId)
        : '',
    )
    setProgramCatalogTouched(false)
    setProgramCatalogProgramId(
      nextGuide.program.catalogProgramId
        ? String(nextGuide.program.catalogProgramId)
        : '',
    )
    setProgramCatalogProgramVariantId(
      nextGuide.program.catalogProgramVariantId
        ? String(nextGuide.program.catalogProgramVariantId)
        : '',
    )
    setProgramLanguageId(
      nextGuide.program.languageId ? String(nextGuide.program.languageId) : '',
    )
    setManualCourseIds(nextGuide.manualCourseIds)
    setDocument({
      name: existingDocument?.name ?? plan.name,
      studyPeriodId: plan.studyPeriodId,
      curriculumId: nextGuide.customCurriculumId,
      classIds:
        existingDocument?.classIds ?? plan.classes.map((item) => item.id),
      guide: nextGuide,
    })
    setError(undefined)
  }
  async function renamePlan() {
    const name = window.prompt('Nome do planejamento', document.name)?.trim()
    if (!name || name === document.name) return
    await dispatch({ type: 'rename', name })
  }
  function openVisibilityDialog() {
    setVisibilityDraft(visibility)
    setVisibilityDialogOpen(true)
  }
  async function saveVisibility() {
    if (!activePlanId || !userId) return
    try {
      if (session && !(await session.flush())) return
      setIsSaving(true)
      const updated = await updateSemesterPlanningVisibility(
        userId,
        activePlanId,
        visibilityDraft,
        auth.getAccessToken,
      )
      setVisibility(updated.visibility)
      await plansQuery.refetch()
      setVisibilityDialogOpen(false)
      setError(undefined)
    } catch {
      setError('Não foi possível atualizar a publicidade do planejamento.')
    } finally {
      setIsSaving(false)
    }
  }
  async function removePlan() {
    if (!activePlanId || !userId) return
    if (
      !window.confirm(
        `Apagar “${document.name}”? Esta ação não pode ser desfeita.`,
      )
    )
      return
    try {
      if (session && !(await session.flush())) return
      setIsSaving(true)
      await deleteSemesterPlanning(userId, activePlanId, auth.getAccessToken)
      await plansQuery.refetch()
      await navigate({ to: '/planejamentos-de-semestre', replace: true })
    } catch {
      setError('Não foi possível apagar o planejamento.')
    } finally {
      setIsSaving(false)
    }
  }
  useEffect(() => {
    if (planningId === 'rascunho') return
    const targetId = Number(planningId)
    if (!Number.isInteger(targetId) || activePlanId === targetId) return
    selectPlan(targetId)
  }, [activePlanId, planningId, planQuery.data, plansQuery.data])
  return {
    registry,
    alternatives,
    session: {
      studyPeriodId,
      studyPeriodLocked,
      activePlanId,
      visibility,
      visibilityDraft,
      setVisibilityDraft,
      isSaving,
      error,
      session,
      sessionState,
      document,
      snapshot,
      planningId,
    },
    resources: {
      auth,
      query,
      refreshOffers,
      offersEditable,
      plansQuery,
      curriculaQuery,
      curriculumQuery,
      anonymousCurriculumDataQuery,
      anonymousSuggestionsQuery,
      planQuery,
    },
    guide: {
      guideMode,
      setGuideMode,
      guideCurriculumId,
      guideConfigurationOpen,
      setGuideConfigurationOpen,
      guideTab,
      setGuideTab,
      manualCourseIds,
      anonymousSuggestionId,
      setAnonymousSuggestionId,
      programCatalogId,
      setProgramCatalogId,
      setProgramCatalogTouched,
      programCatalogProgramId,
      setProgramCatalogProgramId,
      programCatalogProgramVariantId,
      setProgramCatalogProgramVariantId,
      programLanguageId,
      setProgramLanguageId,
      anonymousSuggestionCourseIds,
      anonymousCatalogPrograms,
      anonymousCatalogs,
      programCatalogPrograms,
      selectedProgramCatalog,
      anonymousSuggestions: matchingSuggestions,
      selectedAnonymousSuggestion,
    },
    selection: {
      selectedClassDetailsId,
      setSelectedClassDetailsId,
      selectedCourseDetailsId,
      setSelectedCourseDetailsId,
      mobileView,
      setMobileView,
      openedCourseId,
      setOpenedCourseId,
      addingClass,
      setAddingClass,
      classPickerCourseId,
      setClassPickerCourseId,
    },
    filters: {
      filters,
      updateFilters,
      gridSelectionRef,
      activeGridSelection,
      highlightedDayIndexes,
      isDraggingGridSelection,
      handleGridPointerDown,
      handleGridPointerMove,
      finishGridSelection,
      cancelGridSelection,
    },
    dialogs: {
      exportData,
      setExportData,
      visibilityDialogOpen,
      setVisibilityDialogOpen,
      saveDraftDialogOpen,
      setSaveDraftDialogOpen,
      manualCourseDialogOpen,
      setManualCourseDialogOpen,
      draftStorageError,
    },
    actions: {
      updateGuide,
      guideWith,
      dispatch,
      applyProgramConfiguration,
      changePeriod,
      saveDraft,
      renamePlan,
      openVisibilityDialog,
      saveVisibility,
      removePlan,
    },
    presentation: {
      resolvedTheme,
      configurationMode,
      setConfigurationMode,
      disciplineView,
      setDisciplineView,
      eligibility,
      professorEvaluationSummaries,
      loadedView,
    },
  }
}

function documentProgramId(guide: SemesterPlanningGuide) {
  return guide.program.catalogProgramId ?? undefined
}
