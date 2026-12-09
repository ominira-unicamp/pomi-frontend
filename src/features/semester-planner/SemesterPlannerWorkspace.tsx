import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Info, LayoutGrid, Table2, Trash2 } from 'lucide-react'
import {
  scheduleDays as days,
  matchesGuideCourse,
  numericId,
  selectorLabel,
} from '@pomi/planner-domain/semester'
import {
  catalogProgramVariantForSelection,
  suggestionLabel,
} from '@pomi/planner-domain/curriculum'
import {
  SemesterElectiveBalance,
  SemesterIntegralization,
  useSemesterIntegralization,
} from './components/SemesterIntegralization'

import {
  SemesterEligibilityDetails,
  SemesterPrerequisiteDetails,
} from './components/SemesterEligibilityDetails'

import { SemesterAlternativeSelector } from './components/SemesterAlternativeSelector'
import type {
  SemesterClass,
  SemesterCourse,
} from '@pomi/planner-domain/semester'

import type { useSemesterPlanner } from './useSemesterPlanner'
import type { ComponentProps, FocusEvent, ReactNode } from 'react'
import { ProfessorSummaryTrigger } from '@/features/professors'
import { CourseCoverageExplanation } from '@/academic-record'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { LoadingState, PageContainer } from '@/components/PageLayout'

import { CourseSearchDialog } from '@/components/planning/CourseSearchDialog'
import { AutocompleteSelect } from '@/components/AutocompleteSelect'

import { ClassesGuidePanel } from '@/features/semester-planner/components/ClassesGuidePanel'
import { SemesterPlanningHeader } from '@/features/semester-planner/components/SemesterPlanningHeader'
import { SemesterPlanningExportDialog } from '@/features/semester-planner/components/SemesterPlanningExportDialog'
import { SemesterScheduleGrid } from '@/features/semester-planner/components/SemesterScheduleGrid'
import { PlanningVisibilityDialog } from '@/features/semester-planner/components/PlanningVisibilityDialog'
import { SelectedClassDialog } from '@/features/semester-planner/components/SelectedClassDialog'
import { ClassesFilterToolbar } from '@/features/semester-planner/components/ClassesFilterToolbar'
import { PlannerSelectionTray } from '@/features/semester-planner/components/PlannerSelectionTray'

import { SaveDraftDialog } from '@/planning-drafts/components/SaveDraftDialog'
import { mostRecentStudyPeriodsFirst } from '@/catalog/model/studyPeriodOrdering'

import { CatalogProgramCourseDialog } from '@/catalog/components/CatalogProgramCourseDialog'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { useDesktopLayout } from '@/hooks/useDesktopLayout'
import { aggregateCourseMeetings } from '@/features/semester-planner/model/courseSchedulePreview'

function courseColor() {
  return 'border-border bg-background text-foreground sm:border-strong-border dark:border-border'
}
function createPreviewStore() {
  let state: { hovered?: number; focused?: number; classId?: number } = {}
  const listeners = new Set<() => void>()
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => state,
    set: (
      key: 'hovered' | 'focused' | 'classId',
      value: number | undefined,
    ) => {
      if (state[key] === value) return
      state = { ...state, [key]: value }
      listeners.forEach((listener) => listener())
    },
    clear: () => {
      if (
        state.hovered === undefined &&
        state.focused === undefined &&
        state.classId === undefined
      )
        return
      state = {}
      listeners.forEach((listener) => listener())
    },
  }
}

function ScheduleWithCoursePreview({
  store,
  classesByCourse,
  classById,
  coursesById,
  guideTab,
  ...props
}: ComponentProps<typeof SemesterScheduleGrid> & {
  store: ReturnType<typeof createPreviewStore>
  classesByCourse: ReadonlyMap<number, ReadonlyArray<SemesterClass>>
  classById: ReadonlyMap<number, SemesterClass>
  guideTab: 'classes' | 'disciplines'
}) {
  const preview = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  )
  const meetingsByClass = useMemo(() => {
    const indexed = new Map<number, Array<(typeof props.meetings)[number]>>()
    for (const meeting of props.meetings) {
      const group = indexed.get(meeting.classId) ?? []
      group.push(meeting)
      indexed.set(meeting.classId, group)
    }
    return indexed
  }, [props.meetings])
  const courseId =
    guideTab === 'disciplines'
      ? (preview.hovered ?? preview.focused)
      : undefined
  const course = courseId ? coursesById.get(courseId) : undefined
  const courseClasses = course ? (classesByCourse.get(course.id) ?? []) : []
  return (
    <SemesterScheduleGrid
      {...props}
      coursesById={coursesById}
      previewClass={
        (preview.classId ? classById.get(preview.classId) : undefined) ??
        props.previewClass
      }
      coursePreview={
        course
          ? {
              code: course.code,
              meetings: aggregateCourseMeetings(
                courseClasses.flatMap(
                  (item) => meetingsByClass.get(item.id) ?? [],
                ),
                courseClasses,
              ),
            }
          : undefined
      }
    />
  )
}
function ClassPicker({
  courseCode,
  classes,
  selectedId,
  disabled,
  onSelect,
  onPreview,
}: {
  courseCode: string
  classes: ReadonlyArray<SemesterClass>
  selectedId?: number
  disabled: boolean
  onSelect: (id: number) => Promise<void>
  onPreview: (id: number | undefined) => void
}) {
  const [pending, setPending] = useState<string>()
  const [open, setOpen] = useState(false)
  return (
    <Select
      value={pending ?? String(selectedId ?? '')}
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) onPreview(undefined)
      }}
      disabled={disabled || pending !== undefined || classes.length === 0}
      onValueChange={(value) => {
        setOpen(false)
        onPreview(undefined)
        setPending(value)
        setTimeout(() => {
          void onSelect(Number(value)).finally(() => setPending(undefined))
        }, 0)
      }}
    >
      <SelectTrigger
        aria-label={`Selecionar turma de ${courseCode}`}
        className={`h-full min-h-10 w-full rounded-none border-0 bg-transparent px-2 text-xs data-[placeholder]:text-muted-foreground hover:bg-muted/40 ${classes.length === 0 ? '[&>svg]:hidden' : ''}`}
      >
        <SelectValue
          placeholder={classes.length ? 'Selecionar' : 'Indisponível'}
        />
      </SelectTrigger>
      <SelectContent className="max-w-64 border-border shadow-[3px_3px_0_var(--border)]">
        {[...classes]
          .sort((a, b) =>
            a.code.localeCompare(b.code, 'pt-BR', { numeric: true }),
          )
          .map((item) => (
            <SelectItem
              className="cursor-pointer [&>span:first-child]:truncate"
              key={item.id}
              value={String(item.id)}
              onPointerMove={() => onPreview(item.id)}
              onPointerLeave={() => onPreview(undefined)}
              onFocus={() => onPreview(item.id)}
              onBlur={() => onPreview(undefined)}
            >
              {item.code}
              {item.professors[0]?.name
                ? ` - ${item.professors[0].name.trim()}`
                : ''}
            </SelectItem>
          ))}
      </SelectContent>
    </Select>
  )
}
export function SemesterPlannerWorkspace({
  controller,
}: {
  controller: ReturnType<typeof useSemesterPlanner>
}) {
  const impact = useSemesterIntegralization(controller)
  const desktopLayout = useDesktopLayout()
  const [previewStore] = useState(createPreviewStore)
  const [manualCoursePrefix, setManualCoursePrefix] = useState<string>()
  const [duplicateOpen, setDuplicateOpen] = useState(false)
  const {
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
  } = controller.session
  const {
    auth,
    query,
    refreshOffers,
    offersEditable,
    offersValidated,
    plansQuery,
    curriculaQuery,
    curriculumQuery,
    anonymousCurriculumDataQuery,
    anonymousSuggestionsQuery,
    planQuery,
  } = controller.resources
  useEffect(() => {
    setManualCoursePrefix(undefined)
    setDuplicateOpen(false)
    previewStore.clear()
  }, [planningId, previewStore])
  const {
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
    anonymousCatalogPrograms,
    anonymousCatalogs,
    programOptions,
    programId,
    setProgramId,
    selectedProgramCatalog,
    anonymousSuggestions,
  } = controller.guide
  const {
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
  } = controller.selection
  const {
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
  } = controller.filters
  const {
    exportData,
    setExportData,
    visibilityDialogOpen,
    setVisibilityDialogOpen,
    saveDraftDialogOpen,
    setSaveDraftDialogOpen,
    manualCourseDialogOpen,
    setManualCourseDialogOpen,
    draftStorageError,
  } = controller.dialogs
  const {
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
  } = controller.actions
  const {
    resolvedTheme,
    configurationMode,
    setConfigurationMode,
    disciplineView,
    setDisciplineView,
    eligibility,
    professorEvaluationSummaries,
    loadedView,
  } = controller.presentation
  if (
    planningId !== 'rascunho' &&
    !activePlanId &&
    !planQuery.data &&
    planQuery.isError &&
    !planQuery.isFetching
  ) {
    return (
      <PageContainer size="wide">
        <p>Não foi possível carregar o planejamento.</p>
        <Button onClick={() => void planQuery.refetch()}>
          Tentar novamente
        </Button>
      </PageContainer>
    )
  }
  if (!query.data && (!query.isError || query.isFetching)) {
    return (
      <PageContainer size="wide">
        <h1 className="text-xl font-bold">{document.name}</h1>
        <p>{document.classIds.length} turmas no planejamento salvo.</p>
        <LoadingState label="Carregando planejamento de semestre" />
      </PageContainer>
    )
  }
  if (
    planningId !== 'rascunho' &&
    !activePlanId &&
    !planQuery.data &&
    (planQuery.isLoading || planQuery.isFetching || plansQuery.isLoading)
  ) {
    return (
      <PageContainer size="wide">
        <h1 className="text-xl font-bold">{document.name}</h1>
        <p>{document.classIds.length} turmas no planejamento salvo.</p>
        <LoadingState label="Carregando planejamento de semestre" />
      </PageContainer>
    )
  }
  if (!query.data) {
    return (
      <PageContainer size="wide">
        Não foi possível carregar as ofertas do período.
        <p>
          {document.name} · {document.classIds.length} turmas salvas.
        </p>
        <Button onClick={() => void refreshOffers()}>Tentar novamente</Button>
      </PageContainer>
    )
  }
  if (!snapshot) {
    return (
      <PageContainer size="wide">
        <LoadingState label="Preparando o planejamento" />
      </PageContainer>
    )
  }
  const {
    coveredCourseIds,
    excludedCoverageCourses,
    classById,
    courseById,
    courseClassAvailability,
    coursesForElectiveRequirement,
    detailedConflicts,
    disciplineMatchesFilters,
    disciplineGuideClasses,
    disciplineResultCount,
    filteredGuideClasses,
    guideClassContext,
    hasRestrictiveGuideFilters,
    manualCourseIdSet,
    plannerSummary,
    selectedClassIdsWithConflict,
    selectedIds,
    selectedProgramBlocks,
    suggestionCourseIds,
    visibleDisciplineGroups,
    visibleManualCourses,
  } = loadedView!
  const selectedClassDetails = selectedClassDetailsId
    ? classById.get(selectedClassDetailsId)
    : undefined
  const selectedCourseDetails = selectedCourseDetailsId
    ? courseById.get(selectedCourseDetailsId)
    : undefined
  const visibleProgramBlocks = selectedProgramBlocks
    .map((group) => ({
      ...group,
      mandatoryCourses: group.blocks.mandatory.flatMap((requirement) => {
        const course =
          requirement.selector.type === 'specificCourse'
            ? courseById.get(Number(requirement.selector.courseId))
            : undefined
        return course &&
          !manualCourseIdSet.has(course.id) &&
          !suggestionCourseIds.has(course.id) &&
          disciplineMatchesFilters(course)
          ? [course]
          : []
      }),
      missingRequirements: group.blocks.mandatory.filter(
        (requirement) =>
          requirement.selector.type !== 'specificCourse' ||
          !courseById.has(Number(requirement.selector.courseId)),
      ),
      electives: group.blocks.electives
        .map((requirement, index) => ({
          requirement,
          index,
          broadSelectors: requirement.eligibleCourses.filter(
            (selector) => selector.type !== 'specificCourse',
          ),
          courses: coursesForElectiveRequirement({
            ...requirement,
            eligibleCourses: requirement.eligibleCourses.filter(
              (selector) => selector.type === 'specificCourse',
            ),
          }),
        }))
        .filter(
          (elective) =>
            elective.courses.length > 0 || elective.broadSelectors.length > 0,
        ),
    }))
    .filter(
      (group) =>
        group.mandatoryCourses.length > 0 ||
        group.missingRequirements.length > 0 ||
        group.electives.length > 0,
    )
  const courseDetailsCatalogYear =
    query.data.studyPeriods.find((period) => period.id === studyPeriodId)
      ?.year ??
    mostRecentStudyPeriodsFirst(query.data.studyPeriods).at(0)?.year ??
    new Date().getFullYear()
  const curriculumGuideConfiguration = (
    <div className="space-y-3">
      {!auth.isAuthenticated ? (
        <p className="text-sm text-muted-foreground">
          Entre na sua conta para usar um currículo salvo.
        </p>
      ) : curriculaQuery.isLoading ? (
        <LoadingState label="Carregando currículos salvos" />
      ) : curriculaQuery.isError ? (
        <p role="alert" className="text-sm text-destructive">
          Não foi possível carregar seus currículos.{' '}
          <Button variant="ghost" onClick={() => void curriculaQuery.refetch()}>
            Tentar novamente
          </Button>
        </p>
      ) : (
        <label className="block text-xs font-extrabold">
          Currículo customizado
          <AutocompleteSelect
            ariaLabel="Currículo customizado do guia"
            value={guideCurriculumId ? String(guideCurriculumId) : ''}
            emptyLabel="Definir depois"
            options={(curriculaQuery.data ?? []).map((curriculum) => ({
              value: String(curriculum.id),
              label: curriculum.name,
            }))}
            placeholder="Escolha um currículo salvo"
            onValueChange={(value) => {
              updateGuide(
                guideWith({
                  mode: 'custom_curriculum',
                  customCurriculumId: numericId(value),
                }),
              )
              setGuideConfigurationOpen(false)
            }}
          />
          {!curriculaQuery.data?.length && (
            <span className="mt-2 block font-normal text-muted-foreground">
              Você ainda não possui currículos salvos. Crie um planejamento de
              currículo para usá-lo aqui.
            </span>
          )}
        </label>
      )}
    </div>
  )
  const selectedProgramId =
    programId || selectedProgramCatalog?.program.id || ''
  const courseCatalogMismatch = Boolean(
    programCatalogId &&
    selectedProgramId &&
    !anonymousCatalogPrograms.some(
      (item) =>
        item.catalog.id === programCatalogId &&
        item.program.id === selectedProgramId,
    ),
  )
  const programGuideConfiguration = (
    <div className="space-y-3">
      <label className="block text-xs font-extrabold">
        Catálogo
        <AutocompleteSelect
          ariaLabel="Catálogo do curso"
          value={programCatalogId}
          options={anonymousCatalogs}
          placeholder="Escolha o catálogo"
          onValueChange={(value) => {
            setProgramCatalogTouched(true)
            setProgramCatalogId(value)
            setProgramId(selectedProgramId)
            const nextCatalogProgram = selectedProgramId
              ? anonymousCatalogPrograms.find(
                  (item) =>
                    item.catalog.id === value &&
                    item.program.id === selectedProgramId,
                )
              : undefined
            const nextVariant = nextCatalogProgram
              ? catalogProgramVariantForSelection(nextCatalogProgram)
              : undefined
            setProgramCatalogProgramId(nextCatalogProgram?.id ?? '')
            setProgramCatalogProgramVariantId(nextVariant?.id ?? '')
            setProgramLanguageId('')
            setAnonymousSuggestionId('')
          }}
        />
      </label>
      <label className="block text-xs font-extrabold">
        Curso
        <AutocompleteSelect
          ariaLabel="Curso do guia"
          value={selectedProgramId}
          options={programOptions.map((program) => ({
            value: program.id,
            label: `${program.code} — ${program.name}`,
          }))}
          placeholder="Escolha o curso"
          onValueChange={(value) => {
            const catalogProgram = anonymousCatalogPrograms.find(
              (item) =>
                item.program.id === value &&
                item.catalog.id === programCatalogId,
            )
            setProgramId(value)
            const variant = catalogProgram
              ? catalogProgramVariantForSelection(catalogProgram)
              : undefined
            setProgramCatalogTouched(true)
            setProgramCatalogProgramId(catalogProgram?.id ?? '')
            setProgramCatalogProgramVariantId(variant?.id ?? '')
            setProgramLanguageId('')
            setAnonymousSuggestionId('')
          }}
        />
      </label>
      {courseCatalogMismatch && (
        <p role="status" className="text-sm text-muted-foreground">
          O curso escolhido não está disponível no catálogo selecionado. Escolha
          outro curso ou catálogo.
        </p>
      )}
      {selectedProgramCatalog && selectedProgramCatalog.variants.length > 1 ? (
        <label className="block text-xs font-extrabold">
          Modalidade
          <AutocompleteSelect
            ariaLabel="Modalidade do curso"
            value={programCatalogProgramVariantId}
            emptyLabel="Definir depois"
            options={selectedProgramCatalog.variants.map((variant) => ({
              value: variant.id,
              label:
                variant.specializationId === null
                  ? variant.name
                  : `${variant.code} — ${variant.name}`,
            }))}
            placeholder="Escolha a modalidade"
            onValueChange={(value) => {
              setProgramCatalogProgramVariantId(value)
              setAnonymousSuggestionId('')
            }}
          />
        </label>
      ) : null}
      {Boolean(selectedProgramCatalog?.languages.length) && (
        <label className="block text-xs font-extrabold">
          Língua
          <AutocompleteSelect
            ariaLabel="Língua do curso"
            value={programLanguageId}
            disabled={!selectedProgramCatalog}
            emptyLabel="Sem língua"
            options={(selectedProgramCatalog?.languages ?? []).map(
              (language) => ({ value: language.id, label: language.name }),
            )}
            placeholder={
              selectedProgramCatalog
                ? 'Escolha a língua'
                : 'Escolha um curso primeiro'
            }
            onValueChange={(value) => {
              setProgramLanguageId(value)
            }}
          />
        </label>
      )}
      {anonymousSuggestions.length > 0 && (
        <label className="block text-xs font-extrabold">
          Sugestão curricular
          <AutocompleteSelect
            ariaLabel="Sugestão do curso"
            value={anonymousSuggestionId}
            disabled={
              !programCatalogProgramVariantId ||
              anonymousSuggestionsQuery.isLoading ||
              anonymousSuggestions.length === 1
            }
            emptyLabel="Sem sugestão"
            options={anonymousSuggestions.map((item) => ({
              value: item.id,
              label: suggestionLabel(item),
            }))}
            placeholder={
              anonymousSuggestionsQuery.isLoading
                ? 'Carregando sugestões'
                : anonymousSuggestions.length
                  ? 'Escolha a sugestão'
                  : 'Sem sugestão para esta modalidade'
            }
            onValueChange={setAnonymousSuggestionId}
          />
        </label>
      )}
      {anonymousSuggestionsQuery.isError && (
        <p role="alert" className="text-xs text-destructive">
          Não foi possível carregar as sugestões.{' '}
          <Button
            variant="ghost"
            onClick={() => void anonymousSuggestionsQuery.refetch()}
          >
            Tentar novamente
          </Button>
        </p>
      )}
      {anonymousCurriculumDataQuery.isError && (
        <p role="alert" className="text-xs text-destructive">
          Não foi possível carregar os cursos.{' '}
          <Button
            variant="ghost"
            onClick={() => void anonymousCurriculumDataQuery.refetch()}
          >
            Tentar novamente
          </Button>
        </p>
      )}
      <Button
        className="w-full"
        disabled={
          !offersEditable ||
          !programCatalogProgramId ||
          !programCatalogProgramVariantId ||
          anonymousSuggestionsQuery.isFetching ||
          anonymousSuggestionsQuery.isError
        }
        onClick={applyProgramConfiguration}
      >
        Aplicar curso
      </Button>
    </div>
  )
  const curriculumGuideConfigured = Boolean(guideCurriculumId)
  const programGuideConfigured = Boolean(
    document.guide.program.catalogProgramId,
  )
  const guideSetup = (
    <section className="space-y-3 rounded-md border-2 border-dashed border-strong-border p-3">
      <p className="text-sm font-semibold">
        {guideMode === 'custom_curriculum'
          ? 'Escolha um currículo salvo para preencher este guia.'
          : 'Preencha o curso para mostrar os semestres sugeridos e os blocos de disciplinas.'}
      </p>
      {guideMode === 'program' ? (
        !guideConfigurationOpen && programGuideConfiguration
      ) : (
        <Button
          variant="outline"
          onClick={() => {
            setConfigurationMode(
              guideMode === 'custom_curriculum'
                ? 'custom_curriculum'
                : 'program',
            )
            setGuideConfigurationOpen(true)
          }}
        >
          Configurar guia
        </Button>
      )}
    </section>
  )
  const classAvailabilityStatus = (courseId: number) => {
    const availability = courseClassAvailability.get(courseId) ?? {
      matching: 0,
      total: 0,
    }
    if (availability.total === 0) return 'Sem turmas no semestre'
    if (hasRestrictiveGuideFilters && availability.matching === 0)
      return 'Nenhuma turma atende aos filtros'
    return undefined
  }
  const showCourseClasses = (courseId: number) => {
    updateFilters({ courseId: String(courseId) })
    previewStore.clear()
    setGuideTab('classes')
  }
  const showCourseDetails = (courseId: number) => {
    setSelectedCourseDetailsId(courseId)
  }
  const classesByCourse = new Map<number, typeof query.data.classes>()
  for (const item of disciplineGuideClasses) {
    const group = classesByCourse.get(item.courseId) ?? []
    classesByCourse.set(item.courseId, [...group, item])
  }
  const coursePreviewHandlers = (courseId: number) => ({
    onMouseEnter: () => previewStore.set('hovered', courseId),
    onMouseLeave: () => {
      if (previewStore.getSnapshot().hovered === courseId)
        previewStore.set('hovered', undefined)
    },
    onFocus: () => previewStore.set('focused', courseId),
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null))
        if (previewStore.getSnapshot().focused === courseId)
          previewStore.set('focused', undefined)
    },
  })
  const renderDisciplineCollection = (
    courses: ReadonlyArray<SemesterCourse>,
    extra?: (table: boolean) => ReactNode,
    manual = false,
  ) => {
    if (!courses.length && !extra) return null

    if (!desktopLayout || disciplineView === 'cards') {
      return (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-2">
          {courses.map((course) => (
            <div
              key={course.id}
              {...coursePreviewHandlers(course.id)}
              className={`relative rounded-md border-2 border-border px-2 py-2 text-xs sm:rounded ${courseColor()}`}
            >
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="pomi-focus mr-auto block rounded-sm font-black text-primary hover:text-primary/80"
                  onClick={() => showCourseClasses(course.id)}
                >
                  {course.code}
                </button>
                <button
                  type="button"
                  className="pomi-focus grid size-7 shrink-0 place-items-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label={`Detalhes de ${course.code}`}
                  title="Detalhes da disciplina"
                  onClick={() => showCourseDetails(course.id)}
                >
                  <Info className="size-4" />
                </button>
                {manual && renderRemoveManualCourse(course)}
              </div>
              <button
                type="button"
                className="block w-full text-left"
                onClick={() => showCourseClasses(course.id)}
              >
                <span className="block truncate text-muted-foreground">
                  {course.name}
                </span>
                <span className="block text-muted-foreground">
                  {course.credits} créditos
                </span>
                {classAvailabilityStatus(course.id) && (
                  <span className="block font-semibold text-muted-foreground">
                    {classAvailabilityStatus(course.id)}
                  </span>
                )}
              </button>
              <SemesterPrerequisiteDetails
                result={eligibility.prerequisites.get(course.id)}
              />
            </div>
          ))}
          {extra?.(false)}
        </div>
      )
    }

    return (
      <div>
        <div className="w-full overflow-x-auto xl:-mx-3 xl:w-[calc(100%+1.5rem)]">
          <table className="w-full min-w-[34rem] table-fixed border-collapse text-left text-xs">
            <colgroup>
              <col className="w-16" />
              <col />
              <col className="w-16" />
              <col className="w-28" />
              <col className="w-24" />
            </colgroup>
            <thead className="bg-muted/60 text-muted-foreground">
              <tr>
                <th className="px-2 py-1.5 font-bold">Código</th>
                <th className="px-2 py-1.5 font-bold">Disciplina</th>
                <th className="px-2 py-1.5 font-bold">Créditos</th>
                <th className="px-2 py-1.5 font-bold">Adicionar</th>
                <th className="px-2 py-1.5 text-center font-bold">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {courses.map((course) => (
                <tr
                  key={course.id}
                  className="hover:bg-muted/40"
                  {...coursePreviewHandlers(course.id)}
                >
                  <td className="px-2 py-2 font-black whitespace-nowrap">
                    <button
                      type="button"
                      className="pomi-focus rounded-sm text-primary hover:text-primary/80"
                      onClick={() => showCourseDetails(course.id)}
                    >
                      {course.code}
                    </button>
                  </td>
                  <td className="min-w-0 px-2 py-2 text-muted-foreground">
                    <span className="block truncate" title={course.name}>
                      {course.name}
                    </span>
                    <SemesterPrerequisiteDetails
                      result={eligibility.prerequisites.get(course.id)}
                    />
                    {classAvailabilityStatus(course.id) && (
                      <span className="block truncate font-semibold">
                        {classAvailabilityStatus(course.id)}
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    {course.credits}
                  </td>
                  <td className="p-0">
                    <ClassPicker
                      courseCode={course.code}
                      onPreview={(id) => previewStore.set('classId', id)}
                      classes={classesByCourse.get(course.id) ?? []}
                      selectedId={document.classIds.find(
                        (id) => classById.get(id)?.courseId === course.id,
                      )}
                      disabled={!offersEditable}
                      onSelect={(classId) =>
                        dispatch({
                          type: document.classIds.some(
                            (id) => classById.get(id)?.courseId === course.id,
                          )
                            ? 'replaceClass'
                            : 'addClass',
                          classId,
                        })
                      }
                    />
                  </td>
                  <td className="px-2 py-1 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <Button
                        size="sm"
                        variant="default"
                        className={manual ? 'px-2' : undefined}
                        onClick={() => showCourseClasses(course.id)}
                      >
                        Turmas
                      </Button>
                      {manual && renderRemoveManualCourse(course)}
                    </div>
                  </td>
                </tr>
              ))}
              {extra?.(true)}
            </tbody>
          </table>
        </div>
      </div>
    )
  }
  const renderRemoveManualCourse = (course: SemesterCourse) => (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-7 shrink-0 text-destructive"
      aria-label={`Remover ${course.code} das disciplinas manuais`}
      title="Remover disciplina do guia"
      disabled={!offersEditable}
      onClick={() => {
        updateGuide(
          guideWith({
            manualCourseIds: document.guide.manualCourseIds.filter(
              (courseId) => courseId !== course.id,
            ),
          }),
        )
      }}
    >
      <Trash2 aria-hidden="true" className="size-3.5" />
    </Button>
  )
  const renderManualDisciplineCollection = (
    courses: ReadonlyArray<SemesterCourse>,
  ) => renderDisciplineCollection(courses, undefined, true)
  function showCourseAlternatives(courseId: number) {
    previewStore.clear()
    updateFilters({ courseId: String(courseId) })
    setGuideTab('classes')
    setMobileView('builder')
    setSelectedClassDetailsId(undefined)
  }
  return (
    <PageContainer
      size="wide"
      className="pt-5 pb-8"
      inert={controller.alternatives.transitioning}
      aria-busy={controller.alternatives.transitioning}
    >
      {activePlanId && sessionState && sessionState.saveStatus !== 'clean' && (
        <div
          role="status"
          className="mb-3 flex items-center gap-3 text-sm text-muted-foreground"
        >
          {sessionState.saveStatus === 'error'
            ? 'Não foi possível salvar. Suas alterações continuam nesta tela.'
            : 'Salvando alterações…'}
          {sessionState.saveStatus === 'error' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void session?.flush()
              }}
            >
              Tentar novamente
            </Button>
          )}
        </div>
      )}

      {offersValidated &&
        document.classIds.some((id) => !classById.has(id)) && (
          <Alert>
            <AlertTitle>Turmas indisponíveis nas ofertas atuais</AlertTitle>
            <AlertDescription>
              As seleções foram preservadas:{' '}
              {document.classIds.filter((id) => !classById.has(id)).join(', ')}.
            </AlertDescription>
          </Alert>
        )}
      <SemesterPlanningHeader
        alternativeSelector={
          activePlanId ? (
            <SemesterAlternativeSelector
              {...controller.alternatives}
              name={document.name}
              activePlanId={activePlanId}
              loading={plansQuery.isFetching}
              failed={plansQuery.isError}
              onRetry={() => void plansQuery.refetch()}
              duplicating={duplicateOpen}
              setDuplicating={setDuplicateOpen}
            />
          ) : undefined
        }
        onDuplicate={() => setDuplicateOpen(true)}
        canEditOffers={offersEditable}
        onRefreshOffers={() => void refreshOffers()}
        refreshingOffers={query.isFetching}
        name={document.name}
        planningId={planningId}
        activePlanId={activePlanId}
        studyPeriodId={studyPeriodId}
        studyPeriodLocked={studyPeriodLocked}
        studyPeriods={query.data.studyPeriods}
        guideMode={guideMode}
        isSaving={isSaving}
        onPeriodChange={changePeriod}
        onGuideModeChange={(mode) => {
          if (!offersEditable) return
          setGuideMode(mode)
          void dispatch({
            type: 'setGuide',
            guide: { ...document.guide, mode },
          })
        }}
        onConfigureGuide={() => {
          setConfigurationMode(
            guideMode === 'program' ? 'program' : 'custom_curriculum',
          )
          setGuideConfigurationOpen(true)
        }}
        onOpenSaveDraft={() => setSaveDraftDialogOpen(true)}
        onRename={() => void renamePlan()}
        visibility={visibility}
        onConfigureVisibility={openVisibilityDialog}
        onRemove={() => void removePlan()}
        canExport={
          snapshot.selectedClasses.length > 0 &&
          query.data.studyPeriods.some(
            (period) => period.id === studyPeriodId,
          ) &&
          !query.isFetching
        }
        onExport={() => {
          const period = query.data.studyPeriods.find(
            (item) => item.id === studyPeriodId,
          )
          if (!period) return
          setExportData(
            structuredClone({
              name: document.name,
              period,
              classes: snapshot.selectedClasses,
              courses: [...courseById.values()],
              meetings: query.data.meetings,
            }),
          )
        }}
      />
      {exportData && (
        <SemesterPlanningExportDialog
          data={exportData}
          initialTheme={resolvedTheme}
          onClose={() => setExportData(undefined)}
        />
      )}
      {error && (
        <Alert variant="destructive" className="mb-5">
          <AlertTitle>Não foi possível atualizar o planejamento</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div>
        <div className="sticky top-18 z-30 -mx-1 bg-background px-1 py-2 xl:hidden">
          <div className="grid grid-cols-3 rounded-md border-2 border-border bg-background p-1 [&_button]:shadow-none [&_button:hover]:translate-x-0 [&_button:hover]:translate-y-0 [&_button:hover]:shadow-none">
            <Button
              size="sm"
              variant={mobileView === 'builder' ? 'default' : 'ghost'}
              onClick={() => setMobileView('builder')}
            >
              Montar
            </Button>
            <Button
              size="sm"
              variant={mobileView === 'schedule' ? 'default' : 'ghost'}
              onClick={() => setMobileView('schedule')}
            >
              Horário
            </Button>
            <Button
              size="sm"
              variant={mobileView === 'selection' ? 'default' : 'ghost'}
              onClick={() => setMobileView('selection')}
            >
              Minhas ({snapshot.selectedClasses.length})
            </Button>
          </div>
        </div>
        <div className="xl:flex xl:h-[calc(100svh-6.5rem)] xl:min-h-0 xl:flex-col xl:overflow-hidden xl:rounded-lg xl:border-2 xl:border-strong-border xl:bg-card xl:mb-5">
          <div
            className={mobileView !== 'builder' ? 'hidden xl:block' : undefined}
          >
            <ClassesFilterToolbar
              mode={guideTab}
              filters={filters}
              eligibility={eligibility}
              courses={query.data.courses}
              guideClassContext={guideClassContext}
              onChange={updateFilters}
            />
          </div>
          <div
            className={`${mobileView === 'selection' ? 'hidden xl:grid' : 'grid'} min-h-0 min-w-0 flex-1 grid-cols-1 gap-5 xl:gap-0 xl:grid-cols-[minmax(37rem,6fr)_minmax(28rem,5fr)]`}
          >
            <div
              className={`${mobileView === 'schedule' ? 'block' : 'hidden'} min-h-0 min-w-0 xl:block`}
            >
              <ScheduleWithCoursePreview
                store={previewStore}
                classesByCourse={classesByCourse}
                classById={classById}
                guideTab={guideTab}
                selectedClasses={snapshot.selectedClasses}
                meetings={query.data.meetings}
                coursesById={courseById}
                conflictingClassIds={selectedClassIdsWithConflict}
                filterDays={filters.days}
                timePeriods={filters.timePeriods}
                onToggleFilterDay={(day) =>
                  updateFilters({
                    days: filters.days.includes(day)
                      ? filters.days.filter((item) => item !== day)
                      : days
                          .filter(
                            ([item]) =>
                              item === day || filters.days.includes(item),
                          )
                          .map(([item]) => item),
                  })
                }
                selection={{
                  ref: gridSelectionRef,
                  activeSelection: activeGridSelection,
                  highlightedDayIndexes,
                  isDragging: isDraggingGridSelection,
                  onPointerDown: handleGridPointerDown,
                  onPointerMove: handleGridPointerMove,
                  onPointerUp: finishGridSelection,
                  onPointerCancel: cancelGridSelection,
                }}
                isClassSelectionEnabled
                onSelectedClassClick={setSelectedClassDetailsId}
              />
              {!snapshot.selectedClasses.length && (
                <p className="mt-3 text-center text-sm font-semibold text-muted-foreground">
                  Encontre uma turma em Montar para começar seu horário.
                </p>
              )}
            </div>
            <aside
              className={`${mobileView === 'builder' ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-col lg:h-full xl:flex xl:border-l xl:border-border xl:bg-card`}
            >
              <div className="flex items-center gap-2 border-b border-border pb-3 xl:p-3">
                <div className="grid min-w-0 flex-1 grid-cols-2 [&_button]:shadow-none [&_button:hover]:translate-x-0 [&_button:hover]:translate-y-0 [&_button:hover]:shadow-none">
                  <Button
                    size="sm"
                    variant={guideTab === 'disciplines' ? 'default' : 'ghost'}
                    onClick={() => {
                      previewStore.set('classId', undefined)
                      setGuideTab('disciplines')
                    }}
                  >
                    Disciplinas
                  </Button>
                  <Button
                    size="sm"
                    variant={guideTab === 'classes' ? 'default' : 'ghost'}
                    onClick={() => {
                      previewStore.clear()
                      setGuideTab('classes')
                    }}
                  >
                    Turmas
                  </Button>
                </div>
                {
                  <div
                    className="hidden shrink-0 rounded border border-border p-0.5 sm:flex [&_button]:shadow-none [&_button:hover]:translate-x-0 [&_button:hover]:translate-y-0 [&_button:hover]:shadow-none"
                    role="group"
                    aria-label="Visualização dos resultados"
                  >
                    <Button
                      className="size-7 p-0"
                      size="icon"
                      variant={disciplineView === 'cards' ? 'default' : 'ghost'}
                      aria-label="Visualizar resultados em cards"
                      aria-pressed={disciplineView === 'cards'}
                      title="Cards"
                      onClick={() => setDisciplineView('cards')}
                    >
                      <LayoutGrid className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      className="size-7 p-0"
                      size="icon"
                      variant={disciplineView === 'table' ? 'default' : 'ghost'}
                      aria-label="Visualizar resultados em lista"
                      aria-pressed={disciplineView === 'table'}
                      title="Tabela"
                      onClick={() => setDisciplineView('table')}
                    >
                      <Table2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                }
              </div>
              {guideTab === 'classes' && filters.courseId && (
                <div className="sticky top-32 z-20 flex h-14 items-center gap-3 border-b border-border bg-card px-3 xl:static">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold">
                      Turmas de{' '}
                      {courseById.get(Number(filters.courseId))?.code ??
                        filters.courseId}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {courseById.get(Number(filters.courseId))?.name}
                    </p>
                  </div>
                  <Button
                    className="size-8 p-0"
                    size="icon"
                    variant="ghost"
                    aria-label="Mostrar turmas de todas as disciplinas"
                    onClick={() => updateFilters({ courseId: '' })}
                  >
                    ×
                  </Button>
                </div>
              )}
              <ResponsiveDialog
                open={guideConfigurationOpen}
                onOpenChange={setGuideConfigurationOpen}
                title="Configurar guia"
                dialogContentClassName="sm:max-w-md"
                bodyClassName="space-y-4"
              >
                <div className="mb-4 flex flex-wrap gap-1 rounded-md border-2 border-strong-border p-0.5">
                  <Button
                    size="sm"
                    variant={
                      configurationMode === 'custom_curriculum'
                        ? 'default'
                        : 'ghost'
                    }
                    onClick={() => setConfigurationMode('custom_curriculum')}
                  >
                    Currículo customizado
                  </Button>
                  <Button
                    size="sm"
                    variant={
                      configurationMode === 'program' ? 'default' : 'ghost'
                    }
                    onClick={() => setConfigurationMode('program')}
                  >
                    Curso
                  </Button>
                </div>
                {configurationMode === 'custom_curriculum'
                  ? curriculumGuideConfiguration
                  : programGuideConfiguration}
                {configurationMode === 'program' && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      updateGuide(
                        guideWith({
                          program: {
                            suggestionId: null,
                            catalogProgramId: null,
                            catalogProgramVariantId: null,
                            languageId: null,
                          },
                        }),
                      )
                      setGuideConfigurationOpen(false)
                    }}
                  >
                    Remover configuração de curso
                  </Button>
                )}
              </ResponsiveDialog>
              <CourseSearchDialog
                open={manualCourseDialogOpen}
                onOpenChange={(open) => {
                  setManualCourseDialogOpen(open)
                  if (!open) setManualCoursePrefix(undefined)
                }}
                courses={[...courseById.values()]}
                excludedCourseIds={new Set(manualCourseIds)}
                initialPrefix={manualCoursePrefix}
                title="Adicionar disciplina ao guia"
                description="Escolha uma disciplina para adicionar ao guia."
                searchLabel="Buscar disciplina para o guia"
                disabled={!offersEditable}
                onAdd={(courseId) => {
                  if (!offersEditable || manualCourseIds.includes(courseId))
                    return Promise.resolve(false)
                  updateGuide(
                    guideWith({
                      manualCourseIds: [
                        ...document.guide.manualCourseIds,
                        courseId,
                      ],
                    }),
                  )
                  return Promise.resolve(true)
                }}
              />
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto py-3 xl:p-3">
                {guideTab === 'classes' && !filters.courseId && (
                  <div className="-mt-3 flex h-14 items-center border-b border-border px-3 xl:-mx-3">
                    <div className="min-w-0 flex-1">
                      <AutocompleteSelect
                        ariaLabel="Escolher disciplina para filtrar turmas"
                        value={filters.courseId}
                        options={query.data.courses
                          .filter(
                            (course) =>
                              matchesGuideCourse(course, guideClassContext) &&
                              (!filters.withoutCompleted ||
                                !coveredCourseIds.has(course.id)),
                          )
                          .map((course) => ({
                            value: String(course.id),
                            label: `${course.code} — ${course.name}`,
                          }))}
                        placeholder="Escolher disciplina"
                        fitContainer
                        onValueChange={(courseId) =>
                          updateFilters({ courseId })
                        }
                      />
                    </div>
                  </div>
                )}
                {((guideMode === 'program' && !programGuideConfigured) ||
                  (guideMode === 'custom_curriculum' &&
                    !curriculumGuideConfigured)) &&
                  guideSetup}
                {guideTab === 'classes' ? (
                  <ClassesGuidePanel
                    canEdit={offersEditable}
                    view={desktopLayout ? disciplineView : 'cards'}
                    courses={query.data.courses}
                    classes={filteredGuideClasses}
                    allClasses={query.data.classes}
                    selectedCourseId={
                      filters.courseId ? Number(filters.courseId) : undefined
                    }
                    meetings={query.data.meetings}
                    selectedClassIds={new Set(document.classIds)}
                    professorEvaluationSummaries={professorEvaluationSummaries}
                    eligibility={eligibility}
                    onDispatch={(command) => void dispatch(command)}
                    onPreview={(id) => previewStore.set('classId', id)}
                    onSelectedClassClick={setSelectedClassDetailsId}
                  />
                ) : openedCourseId || addingClass ? (
                  (() => {
                    const selectedCourseId = openedCourseId ?? 0
                    const course = courseById.get(selectedCourseId)
                    const classes = query.data.classes.filter(
                      (classItem) =>
                        classItem.isActive !== false &&
                        classItem.courseId === selectedCourseId,
                    )
                    return (
                      <section className="space-y-3">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setOpenedCourseId(undefined)
                            previewStore.set('classId', undefined)
                            setAddingClass(false)
                          }}
                        >
                          ← Voltar ao guia
                        </Button>
                        {addingClass && (
                          <AutocompleteSelect
                            ariaLabel="Disciplina da turma"
                            value={classPickerCourseId}
                            options={[...courseById.values()].map((item) => ({
                              value: String(item.id),
                              label: `${item.code} — ${item.name} (${item.credits} créditos)`,
                            }))}
                            placeholder="Escolha a disciplina"
                            onValueChange={(value) => {
                              setClassPickerCourseId(value)
                              setOpenedCourseId(
                                value ? Number(value) : undefined,
                              )
                            }}
                          />
                        )}
                        {!course && (
                          <p className="text-sm text-muted-foreground">
                            Escolha uma disciplina para ver as turmas
                            disponíveis.
                          </p>
                        )}
                        {course && (
                          <>
                            <div>
                              <h3 className="font-extrabold">{course.code}</h3>
                              <p className="text-sm text-muted-foreground">
                                {course.name} · {course.credits} créditos
                              </p>
                            </div>
                            {classes.map((classItem) => {
                              const meetings = query.data.meetings.filter(
                                (meeting) => meeting.classId === classItem.id,
                              )
                              const selected = selectedIds.has(classItem.id)
                              const selectedClass = document.classIds.find(
                                (classId) =>
                                  classById.get(classId)?.courseId ===
                                  course.id,
                              )
                              return (
                                <article
                                  key={classItem.id}
                                  className="space-y-2 border-b border-border py-3 last:border-b-0"
                                  onMouseEnter={() =>
                                    previewStore.set('classId', classItem.id)
                                  }
                                  onMouseLeave={() =>
                                    previewStore.set('classId', undefined)
                                  }
                                  onFocus={() =>
                                    previewStore.set('classId', classItem.id)
                                  }
                                  onBlur={() =>
                                    previewStore.set('classId', undefined)
                                  }
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <h4 className="text-sm font-extrabold">
                                        Turma {classItem.code}
                                      </h4>
                                      <p className="text-xs text-muted-foreground">
                                        {classItem.professors.length
                                          ? classItem.professors.map(
                                              (professor, index) => (
                                                <span key={professor.id}>
                                                  {index > 0 && ', '}
                                                  <ProfessorSummaryTrigger
                                                    professor={professor}
                                                  />
                                                </span>
                                              ),
                                            )
                                          : 'Professor não informado'}
                                      </p>
                                    </div>
                                    {selected ? (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() =>
                                          dispatch({
                                            type: 'removeClass',
                                            classId: classItem.id,
                                          })
                                        }
                                      >
                                        Remover
                                      </Button>
                                    ) : (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                          dispatch({
                                            type: selectedClass
                                              ? 'replaceClass'
                                              : 'addClass',
                                            classId: classItem.id,
                                          })
                                        }
                                      >
                                        {selectedClass ? 'Trocar' : 'Adicionar'}
                                      </Button>
                                    )}
                                  </div>
                                  <SemesterEligibilityDetails
                                    prerequisite={eligibility.prerequisites.get(
                                      classItem.courseId,
                                    )}
                                    reservation={eligibility.reservations.get(
                                      classItem.id,
                                    )}
                                    programs={classItem.reservationPrograms}
                                  />
                                  <ul className="space-y-1 text-xs text-muted-foreground">
                                    {meetings.map((meeting) => (
                                      <li key={meeting.id}>
                                        {
                                          days.find(
                                            ([day]) =>
                                              day === meeting.dayOfWeek,
                                          )?.[1]
                                        }{' '}
                                        {meeting.start}–{meeting.end} ·{' '}
                                        {meeting.roomCode}
                                      </li>
                                    ))}
                                  </ul>
                                </article>
                              )
                            })}
                            {!classes.length && (
                              <p className="text-sm text-muted-foreground">
                                Sem turmas disponíveis neste período.
                              </p>
                            )}
                          </>
                        )}
                      </section>
                    )
                  })()
                ) : guideMode === 'custom_curriculum' ? (
                  <>
                    <Button
                      className="w-full border-border"
                      variant="outline"
                      onClick={() => setManualCourseDialogOpen(true)}
                    >
                      + Adicionar disciplina ao guia
                    </Button>
                    {visibleManualCourses.length > 0 && (
                      <section>
                        <h3 className="mb-2 text-xs font-black tracking-[0.12em] text-muted-foreground uppercase">
                          Adicionadas manualmente
                        </h3>
                        {renderManualDisciplineCollection(
                          visibleManualCourses.map(({ course }) => course),
                        )}
                      </section>
                    )}
                    {visibleDisciplineGroups.map((group) => (
                      <section key={group.semester}>
                        <h3 className="mb-2 text-xs font-black tracking-[0.12em] text-muted-foreground uppercase">
                          {group.semester > 0
                            ? `${group.semester}º semestre`
                            : 'Não alocadas'}
                        </h3>
                        {renderDisciplineCollection(
                          group.courses.map(({ course }) => course),
                        )}
                      </section>
                    ))}
                    {!visibleDisciplineGroups.length &&
                      !visibleManualCourses.length &&
                      (curriculumGuideConfigured ? (
                        curriculumQuery.isLoading ? (
                          <LoadingState label="Carregando currículo salvo" />
                        ) : curriculumQuery.isError ? (
                          <p role="alert" className="text-sm text-destructive">
                            Não foi possível carregar o currículo salvo.{' '}
                            <Button
                              variant="ghost"
                              onClick={() => void curriculumQuery.refetch()}
                            >
                              Tentar novamente
                            </Button>
                          </p>
                        ) : (
                          <p className="p-3 text-sm text-muted-foreground">
                            {curriculumQuery.data?.courses.length
                              ? 'Nenhuma disciplina do currículo atende às ofertas e aos filtros atuais.'
                              : 'Este currículo ainda não possui disciplinas.'}
                          </p>
                        )
                      ) : null)}
                  </>
                ) : guideMode === 'program' ? (
                  <>
                    <Button
                      className="w-full border-border"
                      variant="outline"
                      onClick={() => setManualCourseDialogOpen(true)}
                    >
                      + Adicionar disciplina ao guia
                    </Button>
                    {visibleManualCourses.length > 0 && (
                      <section>
                        <h3 className="mb-2 text-xs font-black tracking-[0.12em] text-muted-foreground uppercase">
                          Adicionadas manualmente
                        </h3>
                        {renderManualDisciplineCollection(
                          visibleManualCourses.map(({ course }) => course),
                        )}
                      </section>
                    )}
                    {programGuideConfigured &&
                      anonymousCurriculumDataQuery.isLoading && (
                        <LoadingState label="Carregando dados do curso" />
                      )}
                    {programGuideConfigured &&
                      anonymousCurriculumDataQuery.isError && (
                        <p role="alert" className="text-sm text-destructive">
                          Não foi possível carregar o curso.{' '}
                          <Button
                            variant="ghost"
                            onClick={() =>
                              void anonymousCurriculumDataQuery.refetch()
                            }
                          >
                            Tentar novamente
                          </Button>
                        </p>
                      )}
                    {document.guide.program.suggestionId &&
                      anonymousSuggestionsQuery.isLoading && (
                        <LoadingState label="Carregando sugestão curricular" />
                      )}
                    {document.guide.program.suggestionId &&
                      anonymousSuggestionsQuery.isError && (
                        <p role="alert" className="text-sm text-destructive">
                          Não foi possível carregar os semestres sugeridos.{' '}
                          <Button
                            variant="ghost"
                            onClick={() =>
                              void anonymousSuggestionsQuery.refetch()
                            }
                          >
                            Tentar novamente
                          </Button>
                        </p>
                      )}
                    {!document.guide.program.suggestionId &&
                      programGuideConfigured && (
                        <p className="text-sm text-muted-foreground">
                          Este curso está sem sugestão curricular. As
                          disciplinas estão organizadas pelos blocos do
                          programa.
                        </p>
                      )}
                    {visibleDisciplineGroups.map((group) => (
                      <section key={group.semester}>
                        <h3 className="mb-2 text-xs font-black tracking-[0.12em] text-muted-foreground uppercase">
                          {group.semester}º semestre
                        </h3>
                        {renderDisciplineCollection(
                          group.courses.map(({ course }) => course),
                        )}
                      </section>
                    ))}
                    {visibleProgramBlocks.map((group) => (
                      <section key={group.title} className="space-y-3">
                        <h3 className="text-xs font-black tracking-[0.12em] text-muted-foreground uppercase">
                          {group.title}
                        </h3>
                        {renderDisciplineCollection(group.mandatoryCourses)}
                        {group.missingRequirements.map((requirement, index) => (
                          <span
                            key={`${group.title}-mandatory-${index}`}
                            className="inline-block rounded border-2 border-muted-foreground/50 px-2 py-1 text-xs font-bold text-muted-foreground"
                          >
                            {selectorLabel(requirement.selector)}
                          </span>
                        ))}
                        {group.electives.map(
                          ({ requirement, index, courses, broadSelectors }) => {
                            return (
                              <section
                                key={`${group.title}-elective-${index}`}
                                className="space-y-2"
                              >
                                <h4 className="text-xs font-black tracking-wide text-muted-foreground uppercase">
                                  Eletiva: {requirement.requiredCredits}{' '}
                                  créditos
                                  <SemesterElectiveBalance
                                    impact={impact}
                                    requirement={requirement}
                                    index={index}
                                  />
                                  {broadSelectors.some(
                                    (selector) => selector.type !== 'anyCourse',
                                  )
                                    ? ` · ${broadSelectors
                                        .filter(
                                          (selector) =>
                                            selector.type !== 'anyCourse',
                                        )
                                        .map((selector) =>
                                          selectorLabel(selector),
                                        )
                                        .join(', ')}`
                                    : ''}
                                </h4>
                                {renderDisciplineCollection(
                                  courses,
                                  broadSelectors.length
                                    ? (table) =>
                                        broadSelectors.map(
                                          (selector, selectorIndex) =>
                                            table ? (
                                              <tr
                                                key={`${selectorLabel(selector)}-${selectorIndex}`}
                                              >
                                                <td className="px-2 py-2 font-black text-primary">
                                                  {selector.type === 'prefix'
                                                    ? selectorLabel(selector)
                                                    : 'Livre'}
                                                </td>
                                                <td className="px-2 py-2 text-muted-foreground">
                                                  {selector.type === 'prefix'
                                                    ? 'Escolha uma disciplina deste prefixo'
                                                    : 'Escolha qualquer disciplina'}
                                                </td>
                                                <td className="px-2 py-2 text-muted-foreground">
                                                  —
                                                </td>
                                                <td />
                                                <td className="px-2 py-2 text-center">
                                                  <Button
                                                    size="sm"
                                                    variant="outline"
                                                    aria-label={`Adicionar disciplina · ${selectorLabel(selector)}`}
                                                    disabled={!offersEditable}
                                                    onClick={() => {
                                                      setManualCoursePrefix(
                                                        selector.type ===
                                                          'prefix'
                                                          ? selector.prefix
                                                          : undefined,
                                                      )
                                                      setManualCourseDialogOpen(
                                                        true,
                                                      )
                                                    }}
                                                  >
                                                    Escolher
                                                  </Button>
                                                </td>
                                              </tr>
                                            ) : (
                                              <button
                                                key={`${selectorLabel(selector)}-${selectorIndex}`}
                                                type="button"
                                                aria-label={`Adicionar disciplina ${selectorLabel(selector)}`}
                                                disabled={!offersEditable}
                                                className="pomi-focus min-h-16 rounded-md border-2 border-dashed border-strong-border p-2 text-left text-xs font-bold text-primary hover:bg-accent disabled:opacity-50"
                                                onClick={() => {
                                                  setManualCoursePrefix(
                                                    selector.type === 'prefix'
                                                      ? selector.prefix
                                                      : undefined,
                                                  )
                                                  setManualCourseDialogOpen(
                                                    true,
                                                  )
                                                }}
                                              >
                                                <span className="block">
                                                  + Adicionar disciplina
                                                </span>
                                                <span className="mt-1 block font-normal text-muted-foreground">
                                                  {selectorLabel(selector)}
                                                </span>
                                              </button>
                                            ),
                                        )
                                    : undefined,
                                )}
                              </section>
                            )
                          },
                        )}
                      </section>
                    ))}
                    {!selectedProgramBlocks.length &&
                      !visibleManualCourses.length &&
                      !document.guide.program.suggestionId &&
                      (programGuideConfigured &&
                      !anonymousCurriculumDataQuery.isLoading &&
                      !anonymousCurriculumDataQuery.isError ? (
                        <p className="p-3 text-sm text-muted-foreground">
                          Nenhum bloco disponível para este curso.
                        </p>
                      ) : null)}
                    {selectedProgramBlocks.length > 0 &&
                      disciplineResultCount === 0 &&
                      filters.withoutUnavailable &&
                      hasRestrictiveGuideFilters && (
                        <p className="p-3 text-sm text-muted-foreground">
                          Nenhuma disciplina atende aos filtros aplicados.
                        </p>
                      )}
                  </>
                ) : (
                  <>
                    <Button
                      className="w-full border-border"
                      variant="outline"
                      onClick={() => setManualCourseDialogOpen(true)}
                    >
                      + Adicionar disciplina ao guia
                    </Button>
                    {visibleManualCourses.length > 0 ? (
                      <section>
                        <h3 className="mb-2 text-xs font-black tracking-[0.12em] text-muted-foreground uppercase">
                          Adicionadas manualmente
                        </h3>
                        {renderManualDisciplineCollection(
                          visibleManualCourses.map(({ course }) => course),
                        )}
                      </section>
                    ) : (
                      <p className="p-3 text-sm text-muted-foreground">
                        Adicione uma disciplina manualmente para encontrar suas
                        turmas.
                      </p>
                    )}
                  </>
                )}
                {guideTab === 'disciplines' && filters.withoutCompleted && (
                  <>
                    {eligibility.coverageEnabled &&
                      !eligibility.coverageReady && (
                        <p className="text-xs text-muted-foreground">
                          {eligibility.coverageError
                            ? 'Não foi possível verificar disciplinas atendidas por continência.'
                            : 'Verificando disciplinas atendidas por continência…'}
                          {eligibility.coverageError && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void eligibility.retryCoverage()}
                            >
                              Tentar novamente
                            </Button>
                          )}
                        </p>
                      )}
                    {excludedCoverageCourses.length > 0 && (
                      <section className="space-y-3 border-t border-border pt-4">
                        <h3 className="text-xs font-black tracking-wide">
                          Desconsideradas por continência/equivalência
                        </h3>
                        {excludedCoverageCourses.map(({ course, proof }) => (
                          <div
                            key={course.id}
                            className="space-y-1 border-l-2 border-border pl-3 text-xs"
                          >
                            <h4 className="text-foreground">
                              <span className="font-extrabold">
                                {course.code}
                              </span>
                              {' · '}
                              <span className="font-medium">{course.name}</span>
                            </h4>
                            <div className="text-muted-foreground">
                              <CourseCoverageExplanation
                                proof={proof}
                                summaryPrefix="Atendido por estar contida em"
                              />
                            </div>
                          </div>
                        ))}
                      </section>
                    )}
                  </>
                )}
              </div>
            </aside>
          </div>
        </div>
        <div
          className={mobileView === 'selection' ? 'block' : 'hidden xl:block'}
        >
          <PlannerSelectionTray
            integralization={(hasEnrollmentImpediments) => (
              <SemesterIntegralization
                hasEnrollmentImpediments={hasEnrollmentImpediments}
                impact={impact}
                onConfigure={() => {
                  setConfigurationMode(
                    guideMode === 'custom_curriculum'
                      ? 'custom_curriculum'
                      : 'program',
                  )
                  setGuideConfigurationOpen(true)
                }}
              />
            )}
            summary={plannerSummary}
            conflicts={detailedConflicts}
            selectedClasses={snapshot.selectedClasses}
            coursesById={courseById}
            meetings={query.data.meetings}
            eligibility={eligibility}
            onOpen={setSelectedClassDetailsId}
            onShowAlternatives={showCourseAlternatives}
            onRemove={(classId) =>
              void dispatch({ type: 'removeClass', classId })
            }
          />
        </div>
      </div>
      <SaveDraftDialog
        error={draftStorageError}
        open={saveDraftDialogOpen}
        onOpenChange={setSaveDraftDialogOpen}
        onLogin={saveDraft}
      />
      <PlanningVisibilityDialog
        open={visibilityDialogOpen}
        value={visibilityDraft}
        isSaving={isSaving}
        onOpenChange={setVisibilityDialogOpen}
        onValueChange={setVisibilityDraft}
        onSave={() => void saveVisibility()}
      />
      <SelectedClassDialog
        canEdit={offersEditable}
        classItem={selectedClassDetails}
        course={
          selectedClassDetails
            ? courseById.get(selectedClassDetails.courseId)
            : undefined
        }
        meetings={
          selectedClassDetails
            ? query.data.meetings.filter(
                (meeting) => meeting.classId === selectedClassDetails.id,
              )
            : []
        }
        professorEvaluationSummaries={professorEvaluationSummaries}
        eligibility={eligibility}
        onOpenChange={(open) => {
          if (!open) setSelectedClassDetailsId(undefined)
        }}
        onShowAlternatives={showCourseAlternatives}
        onRemove={(classId) => {
          setSelectedClassDetailsId(undefined)
          void dispatch({ type: 'removeClass', classId })
        }}
      />
      <CatalogProgramCourseDialog
        course={selectedCourseDetails}
        catalogYear={courseDetailsCatalogYear}
        onOpenChange={(open) => {
          if (!open) setSelectedCourseDetailsId(undefined)
        }}
      />
    </PageContainer>
  )
}
