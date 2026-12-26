import type {
  CatalogProgramId,
  CatalogProgramOption,
  CatalogProgramVariantId,
  Course,
  CourseId,
  CurriculumDefinition,
  CurriculumRequirement,
  CurriculumSelection,
  LanguageId,
  OpaqueId,
} from '@pomi/academic-domain/curriculum/model'

export * from '@pomi/academic-domain/curriculum/model'

export type PlanningPeriodId = OpaqueId<'PlanningPeriodId'>
export type PlannerRevision = OpaqueId<'PlannerRevision'>

export type PlannedCourse = Readonly<{
  type: 'course'
  courseId: CourseId
}>

export type PlannedItem = PlannedCourse

export type PlanningPeriod = Readonly<{
  id: PlanningPeriodId
  items: ReadonlyArray<PlannedItem>
}>

export type CurriculumPlan = Readonly<{
  currentPeriodId?: PlanningPeriodId
  planningStart?: Readonly<{
    year: number
    semester: 1 | 2
    semesterNumber?: number
  }>
  unallocatedCourseIds?: ReadonlyArray<CourseId>
  periods: ReadonlyArray<PlanningPeriod>
}>

export type CompletedCourse = Readonly<{
  courseId: CourseId
}>

export type AcademicRecord = Readonly<{
  completedCourses: ReadonlyArray<CompletedCourse>
}>

export type CourseSituation =
  | 'completed'
  | 'inProgress'
  | 'planned'
  | 'notPlanned'

export type EvaluatedCourse = Readonly<{
  courseId: CourseId
  situation: CourseSituation
  periodId?: PlanningPeriodId
  contributesTo: ReadonlyArray<CurriculumRequirement>
}>

export type RequirementProgressStatus =
  | 'notStarted'
  | 'partiallySatisfied'
  | 'satisfied'

export type RequirementProgress = Readonly<{
  requirement: CurriculumRequirement
  status: RequirementProgressStatus
  completedCredits: number
  inProgressCredits: number
  plannedCredits: number
  contributingCourseIds: ReadonlyArray<CourseId>
}>

export type CurriculumCreditTotals = Readonly<{
  completed: number
  inProgress: number
  planned: number
}>

export type PlannerFindingCode =
  | 'incompleteSelection'
  | 'missingRequirement'
  | 'insufficientCredits'
  | 'courseDoesNotContribute'
  | 'completedCoursePlannedAgain'

export type PlannerFindingSeverity = 'info' | 'warning' | 'error'

export type PlannerFindingReference =
  | Readonly<{ type: 'selection' }>
  | Readonly<{ type: 'course'; courseId: CourseId }>
  | Readonly<{ type: 'requirement'; requirement: CurriculumRequirement }>
  | Readonly<{ type: 'period'; periodId: PlanningPeriodId }>

export type PlannerFinding = Readonly<{
  code: PlannerFindingCode
  severity: PlannerFindingSeverity
  references: ReadonlyArray<PlannerFindingReference>
}>

export type CurriculumEvaluation = Readonly<{
  credits: CurriculumCreditTotals
  courses: ReadonlyArray<EvaluatedCourse>
  requirements: ReadonlyArray<RequirementProgress>
  findings: ReadonlyArray<PlannerFinding>
}>

export type CurriculumPlannerStaticData = Readonly<{
  catalogPrograms: ReadonlyArray<CatalogProgramOption>
  courses: ReadonlyArray<Course>
}>

export type CurriculumPlannerSnapshot = Readonly<{
  revision: PlannerRevision
  selection: CurriculumSelection
  plan: CurriculumPlan
  academicRecord: AcademicRecord
  curriculum?: CurriculumDefinition
  evaluation?: CurriculumEvaluation
}>

export type PlannerEntityType =
  | 'catalogProgram'
  | 'catalogProgramVariant'
  | 'language'
  | 'course'
  | 'planningPeriod'

export type PlannerSelectionField =
  | 'catalogProgramId'
  | 'catalogProgramVariantId'
  | 'languageId'

export type PlannerError =
  | Readonly<{
      code: 'duplicateCourse'
      retryable: false
      details: Readonly<{ courseId: CourseId }>
    }>
  | Readonly<{
      code: 'invalidInput'
      retryable: false
      details: Readonly<{
        field: string
        reason: 'required' | 'outOfRange' | 'incompatible'
      }>
    }>
  | Readonly<{
      code: 'invalidSelection'
      retryable: false
      details: Readonly<{
        field: PlannerSelectionField
        id: string
      }>
    }>
  | Readonly<{
      code: 'notFound'
      retryable: false
      details: Readonly<{
        entity: PlannerEntityType
        id: string
      }>
    }>
  | Readonly<{
      code: 'conflict'
      retryable: true
      details: Readonly<{
        expectedRevision: PlannerRevision
        currentRevision?: PlannerRevision
      }>
    }>
  | Readonly<{
      code: 'unavailable'
      retryable: true
    }>
  | Readonly<{
      code: 'unexpected'
      retryable: false
    }>

export type PlannerResult<T = void> =
  | Readonly<{
      ok: true
      value: T
    }>
  | Readonly<{
      ok: false
      error: PlannerError
    }>

export type PlannerCommandContext = Readonly<{
  expectedRevision: PlannerRevision
}>

export type PlanningPeriodPosition =
  | Readonly<{ type: 'start' }>
  | Readonly<{ type: 'end' }>
  | Readonly<{
      type: 'after'
      periodId: PlanningPeriodId
    }>

export type CurriculumPlannerImport = Readonly<{
  selection: CurriculumSelection
  planningStart?: CurriculumPlan['planningStart']
  currentPeriodPosition?: number
  periods: ReadonlyArray<
    Readonly<{
      courses: ReadonlyArray<CourseId>
    }>
  >
  unallocatedCourses?: ReadonlyArray<CourseId>
}>

export type CurriculumPlannerHistoryCourse = Readonly<{
  courseId: CourseId
  status: 'completed' | 'inProgress'
  period?: Readonly<{
    year: number
    semester: 1 | 2
  }>
}>

export type CurriculumPlannerCommand =
  | Readonly<{
      type: 'clearPlanning'
    }>
  | Readonly<{
      type: 'selectCatalogProgram'
      catalogProgramId: CatalogProgramId | null
    }>
  | Readonly<{
      type: 'selectCatalogProgramVariant'
      catalogProgramVariantId: CatalogProgramVariantId | null
    }>
  | Readonly<{
      type: 'selectLanguage'
      languageId: LanguageId | null
    }>
  | Readonly<{
      type: 'addPlanningPeriod'
      position: PlanningPeriodPosition
    }>
  | Readonly<{
      type: 'movePlanningPeriod'
      periodId: PlanningPeriodId
      position: PlanningPeriodPosition
    }>
  | Readonly<{
      type: 'removePlanningPeriod'
      periodId: PlanningPeriodId
    }>
  | Readonly<{
      type: 'setCurrentPlanningPeriod'
      periodId: PlanningPeriodId | null
    }>
  | Readonly<{
      type: 'setPlanningStart'
      year: number
      semester: 1 | 2
      semesterNumber: number
    }>
  | Readonly<{
      type: 'addCourseToPeriod'
      courseId: CourseId
      periodId: PlanningPeriodId
    }>
  | Readonly<{
      type: 'moveCourseToPeriod'
      courseId: CourseId
      periodId: PlanningPeriodId
    }>
  | Readonly<{
      type: 'placeCoursesInPeriod'
      courseIds: ReadonlyArray<CourseId>
      periodId: PlanningPeriodId
    }>
  | Readonly<{
      type: 'placeCoursesInUnallocated'
      courseIds: ReadonlyArray<CourseId>
    }>
  | Readonly<{
      type: 'removeCourseFromPlan'
      courseId: CourseId
    }>
  | Readonly<{
      type: 'removeCoursesFromPlan'
      courseIds: ReadonlyArray<CourseId>
    }>
  | Readonly<{
      type: 'moveCourseToUnallocated'
      courseId: CourseId
    }>
  | Readonly<{
      type: 'addCourseToUnallocated'
      courseId: CourseId
    }>
  | Readonly<{
      type: 'markCourseCompleted'
      courseId: CourseId
      studyPeriodId: number
      grade?: number | null
    }>
  | Readonly<{
      type: 'unmarkCourseCompleted'
      courseId: CourseId
    }>
  | Readonly<{
      type: 'importPlanning'
      data: CurriculumPlannerImport
    }>
  | Readonly<{
      type: 'importStudentHistory'
      courses: ReadonlyArray<CurriculumPlannerHistoryCourse>
    }>

export type CurriculumPlannerState = Readonly<{
  revision: PlannerRevision
  selection: CurriculumSelection
  plan: CurriculumPlan
  academicRecord: AcademicRecord
}>
