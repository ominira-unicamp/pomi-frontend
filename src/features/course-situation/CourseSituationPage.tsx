import { usePrivateIdentity } from '@pomi/data-client/react'
import { invalidateStudentAttempts } from '@pomi/data-client/private'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpenCheck, Check, LogIn } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { AcademicProfileSummary } from './components/AcademicProfileSummary'
import type { NavigationOptions, SituationSearch } from '@/lib/navigation'
import type { CourseProfileValues } from '@/features/student/components/CourseProfilePanel'
import type { ProfessorEvaluationTarget } from '@/academic-record/components/ProfessorEvaluationDialog'
import type { CourseAttemptFormState } from '@/features/course-situation/components/CourseAttemptDialog'
import type {
  StudentCourseAttempt,
  StudentCourseAttemptStatus,
} from '@/academic-record/data/studentApi'
import type { StudyPeriodYearPeriod } from '@/catalog/model/studyPeriod'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { useHistoryImport } from '@/academic-record/hooks/useHistoryImport'
import { UserIdentityState } from '@/features/identity/UserIdentityState'
import {
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
} from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { InlineMessage } from '@/components/patterns/InlineMessage'
import {
  currentStudyPeriod,
  studyPeriodLabel,
} from '@/catalog/model/studyPeriod'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  privateQueryKeys,
  publicQueryKeys,
} from '@/integrations/tanstack-query/queryKeys'
import { StudentAbsencePanel } from '@/academic-record/absences/StudentAbsencePanel'
import { useStudentAbsences } from '@/academic-record/absences/useStudentAbsences'
import { CourseProfilePanel } from '@/features/student/components/CourseProfilePanel'
import { ProfessorEvaluationDialog } from '@/academic-record/components/ProfessorEvaluationDialog'
import { CourseAttemptDialog } from '@/features/course-situation/components/CourseAttemptDialog'
import { CourseHistorySection } from '@/features/course-situation/components/CourseHistorySection'
import { EnrolledCoursesSection } from '@/features/course-situation/components/EnrolledCoursesSection'
import { StudentProgramCurriculum } from '@/features/course-situation/components/StudentProgramCurriculum'
import { HistoryImportDialog } from '@/academic-record/components/HistoryImportDialog'
import { LambdaHistoryImportDialog } from '@/academic-record/components/LambdaHistoryImportDialog'
import {
  groupCourseHistory,
  parseGrade,
} from '@/features/course-situation/model/model'
import { useCourseSituationQueries } from '@/features/course-situation/hooks/useCourseSituationQueries'
import {
  createStudentCourseAttempt,
  createStudentProfile,
  deleteStudentCourseAttempt,
  listClassSchedulesByStudyPeriod,
  patchStudentCourseAttempt,
  patchStudentProfile,
} from '@/academic-record/data/studentApi'
import { mostRecentStudyPeriodsFirst } from '@/catalog/model/studyPeriodOrdering'

type SituationTab = 'enrolled' | 'history' | 'curriculum'

function TabCount({ value }: { value: number }) {
  return (
    <span className="inline-flex min-w-5 items-center justify-center rounded-full border border-current/25 bg-background px-1.5 py-0.5 text-xs leading-none tabular-nums">
      {value}
    </span>
  )
}

const emptyAttemptForm: CourseAttemptFormState = {
  courseId: '',
  studyPeriodId: '',
  classId: '',
  evaluationMode: '',
  status: '',
  grade: '',
  isFromOtherAdmission: false,
}

type CourseSituationPageProps = {
  search?: SituationSearch
  onSearchChange?: (
    search: SituationSearch,
    options?: NavigationOptions,
  ) => void
}

export function CourseSituationPage(props: CourseSituationPageProps = {}) {
  const auth = useOptionalAuth()
  usePrivateIdentity(auth.sessionSubject)
  return (
    <CourseSituationSession
      key={auth.sessionSubject ?? 'anonymous'}
      {...props}
    />
  )
}

function CourseSituationSession({
  search,
  onSearchChange,
}: CourseSituationPageProps) {
  const queryClient = useQueryClient()
  const profileTitleRef = useRef<HTMLSpanElement>(null)
  const [profileEditing, setProfileEditing] = useState(
    search?.action === 'profile',
  )
  const [profileSaved, setProfileSaved] = useState(false)
  const [localSearch, setLocalSearch] = useState<SituationSearch>({})
  const currentSearch = search ?? localSearch
  const changeSearch = onSearchChange ?? setLocalSearch
  const activeTab = currentSearch.tab ?? 'enrolled'
  const [curriculumMounted, setCurriculumMounted] = useState(
    activeTab === 'curriculum',
  )
  useEffect(() => {
    if (activeTab === 'curriculum') setCurriculumMounted(true)
  }, [activeTab])
  const setActiveTab = (tab: SituationTab) =>
    changeSearch({
      ...currentSearch,
      tab: tab === 'enrolled' ? undefined : tab,
    })
  const [attemptDialogOpen, setAttemptDialogOpen] = useState(
    search?.action === 'attempt',
  )
  const [attemptForm, setAttemptFormState] = useState<CourseAttemptFormState>(
    search?.action === 'attempt'
      ? { ...emptyAttemptForm, status: 'ENROLLED' }
      : emptyAttemptForm,
  )
  const [attemptFeedback, setAttemptFeedback] = useState<string>()
  const [attemptError, setAttemptError] = useState<string>()
  const [attemptSaving, setAttemptSaving] = useState(false)
  const [removalAttemptId, setRemovalAttemptId] = useState<number>()
  const [removalError, setRemovalError] = useState<string>()
  const [removalInProgress, setRemovalInProgress] = useState(false)
  const [absenceAttemptId, setAbsenceAttemptId] = useState<number>()
  const [evaluationTarget, setEvaluationTarget] =
    useState<ProfessorEvaluationTarget>()
  const historyFileInput = useRef<HTMLInputElement>(null)
  const [lambdaImportOpen, setLambdaImportOpen] = useState(false)
  const [importChoiceOpen, setImportChoiceOpen] = useState(
    search?.action === 'import',
  )

  const {
    auth,
    identity,
    sessionSubject,
    userId,
    profileQuery,
    userQuery,
    studentId,
    attemptsQuery,
    periodsQuery,
    staticQuery,
    classesQuery,
    evaluationModeQuery,
  } = useCourseSituationQueries({
    attemptDialogOpen,
    courseId: attemptForm.courseId,
    studyPeriodId: attemptForm.studyPeriodId,
  })

  const {
    busy: historyImporting,
    error: historyImportError,
    pending: pendingHistoryImport,
    setPending: setPendingHistoryImport,
    summary: historyImportSummary,
    parse: parseHistoryFile,
    confirm: confirmHistoryImport,
  } = useHistoryImport(userId)

  useEffect(() => {
    if (!attemptForm.studyPeriodId || !evaluationModeQuery.isSuccess) return
    setAttemptFormState((current) => {
      const evaluationMode = evaluationModeQuery.data ?? ''
      if (current.evaluationMode === evaluationMode) return current
      return {
        ...current,
        evaluationMode,
        status: current.status === 'ENROLLED' ? 'ENROLLED' : '',
        grade: '',
      }
    })
  }, [
    attemptForm.courseId,
    attemptForm.studyPeriodId,
    evaluationModeQuery.data,
    evaluationModeQuery.isSuccess,
  ])

  useEffect(() => {
    if (
      !attemptDialogOpen ||
      attemptForm.status !== 'ENROLLED' ||
      attemptForm.studyPeriodId ||
      !periodsQuery.isSuccess
    )
      return
    const current = currentStudyPeriod()
    const period = periodsQuery.data.find(
      (item) =>
        item.year === current.year && item.yearPeriod === current.yearPeriod,
    )
    if (period)
      setAttemptFormState((value) =>
        value.status === 'ENROLLED' && !value.studyPeriodId
          ? { ...value, studyPeriodId: String(period.id) }
          : value,
      )
  }, [
    attemptDialogOpen,
    attemptForm.status,
    attemptForm.studyPeriodId,
    periodsQuery.data,
    periodsQuery.isSuccess,
  ])

  const attempts = attemptsQuery.data ?? []
  const enrolledAttempts = attempts.filter(
    (attempt) => attempt.status === 'ENROLLED',
  )
  const historyGroups = useMemo(() => groupCourseHistory(attempts), [attempts])
  const enrolledPeriods = useMemo(() => {
    const availablePeriods = new Map(
      (periodsQuery.data ?? []).map((period) => [period.id, period]),
    )
    const periods = new Map<
      number,
      {
        id: number
        year: number
        yearPeriod: StudyPeriodYearPeriod
        startDate: string
      }
    >()
    for (const attempt of enrolledAttempts) {
      if (!attempt.studyPeriodId) continue
      periods.set(
        attempt.studyPeriodId,
        availablePeriods.get(attempt.studyPeriodId) ?? {
          id: attempt.studyPeriodId,
          year: attemptMetadata(attempt).year,
          yearPeriod: attemptMetadata(attempt).yearPeriod,
          startDate: '',
        },
      )
    }
    return mostRecentStudyPeriodsFirst([...periods.values()])
  }, [enrolledAttempts, periodsQuery.data])

  const explicitPeriodId = currentSearch.studyPeriodId
  const periodsReady = attemptsQuery.isSuccess && periodsQuery.isSuccess
  const selectedSchedulePeriodId = String(
    explicitPeriodId &&
      (!periodsReady ||
        enrolledPeriods.some((period) => period.id === explicitPeriodId))
      ? explicitPeriodId
      : (enrolledPeriods[0]?.id ?? ''),
  )
  const setSelectedSchedulePeriodId = (value: string) =>
    changeSearch({
      ...currentSearch,
      studyPeriodId: Number(value) || undefined,
    })

  const scheduleQuery = useQuery({
    queryKey: publicQueryKeys.classSchedules(selectedSchedulePeriodId),
    queryFn: () =>
      listClassSchedulesByStudyPeriod(Number(selectedSchedulePeriodId)),
    enabled:
      activeTab === 'enrolled' && Boolean(selectedSchedulePeriodId && userId),
    staleTime: Infinity,
  })
  const selectedPeriodAttempts = enrolledAttempts.filter(
    (attempt) => attemptMetadata(attempt).periodId === selectedSchedulePeriodId,
  )
  const selectedClassIds = new Set(
    selectedPeriodAttempts.flatMap((attempt) =>
      attempt.classId ? [attempt.classId] : [],
    ),
  )
  const scheduleMeetings = (scheduleQuery.data ?? []).filter((meeting) =>
    selectedClassIds.has(meeting.classId),
  )
  const classesWithSchedule = new Set(
    scheduleMeetings.map((meeting) => meeting.classId),
  )
  const attemptsOutsideSchedule =
    enrolledAttempts.filter((attempt) => !attempt.studyPeriodId).length +
    selectedPeriodAttempts.filter(
      (attempt) =>
        !attempt.classId ||
        (scheduleQuery.isSuccess && !classesWithSchedule.has(attempt.classId)),
    ).length
  const absenceController = useStudentAbsences(
    userId ?? undefined,
    auth.getAccessToken,
    enrolledAttempts.length > 0,
  )
  const removalAttempt = attempts.find(
    (attempt) => attempt.id === removalAttemptId,
  )
  const absenceAttempt = attempts.find(
    (attempt) => attempt.id === absenceAttemptId,
  )
  const absencePeriodStartDate = periodsQuery.data?.find(
    (period) => period.id === absenceAttempt?.studyPeriodId,
  )?.startDate
  const { numeric: numericGrade, error: gradeError } = parseGrade(
    attemptForm.grade,
  )

  function setAttemptForm(form: CourseAttemptFormState) {
    setAttemptError(undefined)
    setAttemptFormState(form)
  }

  function openNewAttempt(initialStatus?: StudentCourseAttemptStatus) {
    setAttemptFeedback(undefined)
    setAttemptForm({ ...emptyAttemptForm, status: initialStatus ?? '' })
    setAttemptDialogOpen(true)
  }

  function openEdit(attempt: StudentCourseAttempt) {
    setAttemptFeedback(undefined)
    setAttemptForm({
      editingAttemptId: attempt.id,
      courseId: String(attempt.courseId),
      studyPeriodId: attempt.studyPeriodId ? String(attempt.studyPeriodId) : '',
      classId: attempt.classId ? String(attempt.classId) : '',
      evaluationMode: attempt.evaluationMode,
      status: attempt.status,
      grade: attempt.grade === null ? '' : String(attempt.grade),
      origin: attemptMetadata(attempt).origin,
      isFromOtherAdmission: attempt.isFromOtherAdmission,
    })
    setAttemptDialogOpen(true)
  }

  async function saveAttempt() {
    if (attemptSaving || !userId || gradeError) return
    const { editingAttemptId, courseId, studyPeriodId, classId } = attemptForm
    const evaluationMode = attemptForm.evaluationMode
    const status = attemptForm.status
    if (!studyPeriodId || !status) return
    const body = {
      studyPeriodId: studyPeriodId ? Number(studyPeriodId) : null,
      classId: classId ? Number(classId) : null,
      status,
      grade:
        evaluationMode === 'GRADE_AND_ATTENDANCE' || !evaluationMode
          ? numericGrade
          : null,
      origin:
        attemptForm.origin ??
        (status === 'APPROVED_BY_PROFICIENCY'
          ? ('PROFICIENCY' as const)
          : editingAttemptId
            ? ('UNKNOWN' as const)
            : ('REGULAR' as const)),
      isFromOtherAdmission: attemptForm.isFromOtherAdmission,
    }
    setAttemptError(undefined)
    setAttemptSaving(true)
    try {
      await identity.withToken(auth.getAccessToken, async (token) => {
        if (editingAttemptId) {
          await patchStudentCourseAttempt(userId, editingAttemptId, body, token)
        } else if (courseId) {
          await createStudentCourseAttempt(
            userId,
            { ...body, courseId: Number(courseId) },
            token,
          )
        }
        await invalidateStudentAttempts(queryClient, sessionSubject, userId)
      })
      setAttemptFeedback('Tentativa salva.')
      setActiveTab(status === 'ENROLLED' ? 'enrolled' : 'history')
      setAttemptDialogOpen(false)
      setAttemptForm(emptyAttemptForm)
    } catch {
      setAttemptError(
        'Não foi possível salvar a tentativa. Verifique os dados e tente novamente.',
      )
    } finally {
      setAttemptSaving(false)
    }
  }

  async function confirmRemoveAttempt() {
    if (!userId || removalAttemptId === undefined || removalInProgress) return
    setAttemptFeedback(undefined)
    setRemovalError(undefined)
    setRemovalInProgress(true)
    try {
      await identity.withToken(auth.getAccessToken, async (token) => {
        await deleteStudentCourseAttempt(userId, removalAttemptId, token)
        await invalidateStudentAttempts(queryClient, sessionSubject, userId)
      })
      setRemovalAttemptId(undefined)
      setAttemptFeedback('Tentativa removida.')
    } catch {
      setRemovalError('Não foi possível remover a tentativa. Tente novamente.')
    } finally {
      setRemovalInProgress(false)
    }
  }

  async function saveProfile(value: CourseProfileValues) {
    if (!userId) return
    await identity.withToken(auth.getAccessToken, async (token) => {
      if (studentId) await patchStudentProfile(userId, value, token)
      else {
        await createStudentProfile(userId, value, token)
        await queryClient.invalidateQueries({
          queryKey: privateQueryKeys.currentUser(sessionSubject),
        })
      }
      await queryClient.invalidateQueries({
        queryKey: privateQueryKeys.studentAcademicProfile(
          sessionSubject,
          userId,
        ),
      })
    })
    setProfileEditing(false)
    setProfileSaved(true)
  }

  const absenceCount = (attemptId: number) =>
    absenceController.absences.filter(
      (absence) => absence.studentCourseAttemptId === attemptId,
    ).length

  if (!auth.initialized || (auth.isAuthenticated && userQuery.isPending))
    return (
      <PageContainer>
        <LoadingState label="Carregando situação do curso" />
      </PageContainer>
    )

  if (!auth.isAuthenticated)
    return (
      <PageContainer>
        <PageHeader
          eyebrow="Vida acadêmica"
          title="Situação do curso"
          description="Registre seu percurso acadêmico e use essas informações para orientar seus planejamentos."
        />
        <Card className="mx-auto max-w-3xl overflow-hidden">
          <div className="border-b-2 border-strong-border bg-secondary/60 p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
                <BookOpenCheck className="size-5" />
              </span>
              <div>
                <h2 className="text-xl font-extrabold">
                  Guarde sua trajetória em um só lugar
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Entre para manter seus dados vinculados à sua conta e
                  continuar de qualquer dispositivo.
                </p>
              </div>
            </div>
          </div>
          <div className="p-5 sm:p-6">
            <p className="font-bold">Com uma conta, você pode:</p>
            <ul className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                'Informar curso e ano de ingresso',
                'Acompanhar disciplinas cursando',
                'Registrar conclusões e tentativas',
              ].map((item) => (
                <li
                  key={item}
                  className="flex gap-2 text-sm text-muted-foreground"
                >
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  {item}
                </li>
              ))}
            </ul>
            <Button
              className="mt-6 w-full sm:w-auto"
              onClick={() => void auth.login('/situacao-do-curso')}
            >
              <LogIn /> Entrar para acompanhar meu curso
            </Button>
          </div>
        </Card>
      </PageContainer>
    )

  if (!userId)
    return (
      <PageContainer>
        <UserIdentityState query={userQuery} />
      </PageContainer>
    )

  return (
    <PageContainer>
      <PageHeader
        className="mb-0 border-b-0 pb-0"
        eyebrow="Vida acadêmica"
        title="Situação do curso"
        description={
          profileQuery.data
            ? 'Acompanhe suas disciplinas e seu histórico acadêmico.'
            : undefined
        }
        actions={
          <AcademicProfileSummary
            profile={profileQuery.data}
            data={staticQuery.data}
            loading={staticQuery.isPending || profileQuery.isLoading}
            editDisabled={
              staticQuery.isError ||
              (Boolean(studentId) &&
                (!profileQuery.data || profileQuery.isError))
            }
            onEdit={() => {
              setProfileSaved(false)
              setProfileEditing(true)
            }}
          />
        }
      />
      {profileQuery.isError && (
        <InlineMessage variant="error">
          Não foi possível carregar o vínculo acadêmico.{' '}
          <Button variant="outline" onClick={() => void profileQuery.refetch()}>
            Tentar novamente
          </Button>
        </InlineMessage>
      )}
      {staticQuery.isError && (
        <InlineMessage variant="error">
          Não foi possível consultar o catálogo.{' '}
          <Button variant="outline" onClick={() => void staticQuery.refetch()}>
            Tentar novamente
          </Button>
        </InlineMessage>
      )}

      {profileSaved && (
        <InlineMessage className="mb-5" variant="success">
          Informações do curso salvas.
        </InlineMessage>
      )}
      <ResponsiveDialog
        open={profileEditing}
        onOpenChange={setProfileEditing}
        title={
          <span ref={profileTitleRef} tabIndex={-1}>
            Editar vínculo acadêmico
          </span>
        }
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          profileTitleRef.current?.focus()
        }}
        description="Esses dados preenchem novos planejamentos. O histórico e os planejamentos existentes são preservados."
        dialogContentClassName="max-w-2xl"
        bodyClassName="min-w-0"
      >
        <CourseProfilePanel
          profile={profileQuery.data}
          catalogPrograms={staticQuery.data?.catalogPrograms ?? []}
          onSave={saveProfile}
          onCancel={() => setProfileEditing(false)}
        />
      </ResponsiveDialog>
      {attemptFeedback && (
        <InlineMessage className="mb-5" variant="success">
          {attemptFeedback}
        </InlineMessage>
      )}
      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as SituationTab)}
      >
        <TabsList aria-label="Seções da situação do curso">
          <TabsTrigger value="enrolled">
            Cursando <TabCount value={enrolledAttempts.length} />
          </TabsTrigger>
          <TabsTrigger id="course-history-tab" value="history">
            Histórico{' '}
            <TabCount value={attempts.length - enrolledAttempts.length} />
          </TabsTrigger>
          <TabsTrigger value="curriculum">Integralização</TabsTrigger>
        </TabsList>
        <TabsContent value="enrolled">
          {attemptsQuery.isPending ? (
            <LoadingState label="Carregando disciplinas cursando" />
          ) : attemptsQuery.isError ? (
            <ErrorState
              title="Não foi possível carregar as disciplinas"
              description="Tente novamente para consultar suas disciplinas cursando."
              action={{
                label: 'Tentar novamente',
                onClick: () => void attemptsQuery.refetch(),
              }}
            />
          ) : (
            <EnrolledCoursesSection
              attempts={enrolledAttempts}
              periods={enrolledPeriods}
              selectedPeriodId={selectedSchedulePeriodId}
              meetings={scheduleMeetings}
              scheduleLoading={scheduleQuery.isLoading}
              scheduleError={scheduleQuery.isError}
              attemptsOutsideSchedule={attemptsOutsideSchedule}
              absenceCount={absenceCount}
              onPeriodChange={setSelectedSchedulePeriodId}
              onNewAttempt={() => openNewAttempt('ENROLLED')}
              onOpenAbsences={setAbsenceAttemptId}
              onEvaluate={setEvaluationTarget}
              onEdit={openEdit}
              onRemove={(id) => {
                setRemovalError(undefined)
                setRemovalAttemptId(id)
              }}
            />
          )}
        </TabsContent>
        <TabsContent value="history">
          {attemptsQuery.isPending ? (
            <LoadingState label="Carregando histórico" />
          ) : attemptsQuery.isError ? (
            <ErrorState
              title="Não foi possível carregar o histórico"
              description="Tente novamente para consultar suas tentativas anteriores."
              action={{
                label: 'Tentar novamente',
                onClick: () => void attemptsQuery.refetch(),
              }}
            />
          ) : (
            <CourseHistorySection
              groups={historyGroups}
              selectedAttemptId={search?.attemptId}
              fileInputRef={historyFileInput}
              importing={historyImporting}
              importError={historyImportError}
              importSummary={historyImportSummary}
              absenceCount={absenceCount}
              onFileChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void parseHistoryFile(file)
              }}
              onNewAttempt={() => openNewAttempt()}
              onOpenAbsences={setAbsenceAttemptId}
              onEvaluate={setEvaluationTarget}
              onEdit={openEdit}
              onRemove={(id) => {
                setRemovalError(undefined)
                setRemovalAttemptId(id)
              }}
              onLambdaImport={() => setLambdaImportOpen(true)}
            />
          )}
        </TabsContent>
        <TabsContent
          value="curriculum"
          forceMount
          hidden={activeTab !== 'curriculum'}
        >
          {(activeTab === 'curriculum' || curriculumMounted) && (
            <StudentProgramCurriculum
              onChooseCourse={
                studentId && profileQuery.data
                  ? () => {
                      setProfileSaved(false)
                      setProfileEditing(true)
                    }
                  : undefined
              }
              navigationSearch={currentSearch}
              onNavigationSearchChange={changeSearch}
              key={`${profileQuery.data?.catalogId}-${profileQuery.data?.programId}-${profileQuery.data?.specializationId}-${profileQuery.data?.languageId}`}
              profile={profileQuery.data}
              data={staticQuery.data}
              isLoading={staticQuery.isPending}
              isError={staticQuery.isError}
              onRetry={() => void staticQuery.refetch()}
              attempts={attempts}
              attemptsLoading={attemptsQuery.isPending}
              attemptsError={attemptsQuery.isError}
              onRetryAttempts={() => void attemptsQuery.refetch()}
              onOpenHistory={() => {
                setActiveTab('history')
                requestAnimationFrame(() =>
                  document.getElementById('course-history-tab')?.focus(),
                )
              }}
            />
          )}
        </TabsContent>
      </Tabs>
      <ResponsiveDialog
        open={importChoiceOpen}
        onOpenChange={setImportChoiceOpen}
        title="Importar histórico"
        description="Escolha como importar seu histórico."
      >
        <div className="flex flex-col gap-3">
          <Button
            onClick={() => {
              setImportChoiceOpen(false)
              historyFileInput.current?.click()
            }}
          >
            Selecionar PDF da DAC
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setImportChoiceOpen(false)
              setLambdaImportOpen(true)
            }}
          >
            Consultar via DAC (experimental)
          </Button>
        </div>
      </ResponsiveDialog>
      <HistoryImportDialog
        key={
          pendingHistoryImport
            ? JSON.stringify(pendingHistoryImport.value)
            : 'empty'
        }
        attempts={attempts}
        error={historyImportError}
        value={pendingHistoryImport}
        importing={historyImporting}
        onOpenChange={(open) => {
          if (!open && !historyImporting) setPendingHistoryImport(undefined)
        }}
        onConfirm={(value) => void confirmHistoryImport(value)}
      />
      <LambdaHistoryImportDialog
        open={lambdaImportOpen}
        onOpenChange={setLambdaImportOpen}
        onResult={(result) => {
          setPendingHistoryImport(result)
        }}
      />
      <Dialog
        open={removalAttemptId !== undefined}
        onOpenChange={(open) => {
          if (!open && !removalInProgress) setRemovalAttemptId(undefined)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remover disciplina?</DialogTitle>
            <DialogDescription>
              {removalAttemptId === undefined
                ? 'A tentativa selecionada será removida.'
                : `A tentativa de ${removalAttempt?.course.code ?? ''} — ${removalAttempt?.course.name ?? 'disciplina'}, ${removalAttempt?.studyPeriod ? studyPeriodLabel(removalAttempt.studyPeriod) : 'período não informado'}, será removida do seu histórico.`}
            </DialogDescription>
          </DialogHeader>
          {removalError && (
            <InlineMessage variant="error">{removalError}</InlineMessage>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={removalInProgress}>
                Cancelar
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={removalInProgress}
              onClick={() => void confirmRemoveAttempt()}
            >
              {removalInProgress ? 'Removendo…' : 'Remover disciplina'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {absenceAttempt && (
        <StudentAbsencePanel
          open
          onOpenChange={(open) => {
            if (!open) setAbsenceAttemptId(undefined)
          }}
          attempt={absenceAttempt}
          periodStartDate={absencePeriodStartDate}
          controller={absenceController}
        />
      )}
      <CourseAttemptDialog
        open={attemptDialogOpen}
        form={attemptForm}
        periods={periodsQuery.data ?? []}
        periodsLoading={periodsQuery.isLoading}
        periodsError={periodsQuery.isError}
        courses={staticQuery.data?.courses ?? []}
        classes={classesQuery.data ?? []}
        classesLoading={classesQuery.isLoading}
        evaluationModeLoading={evaluationModeQuery.isLoading}
        classesError={classesQuery.isError}
        evaluationModeError={evaluationModeQuery.isError}
        coursesError={staticQuery.isError}
        coursesLoading={staticQuery.isLoading}
        onRetry={() => {
          if (periodsQuery.isError) void periodsQuery.refetch()
          if (staticQuery.isError) void staticQuery.refetch()
          if (classesQuery.isError) void classesQuery.refetch()
          if (evaluationModeQuery.isError) void evaluationModeQuery.refetch()
        }}
        gradeError={gradeError}
        operationError={attemptError}
        saving={attemptSaving}
        onOpenChange={(open) => {
          setAttemptDialogOpen(open)
          if (!open && currentSearch.action === 'attempt')
            changeSearch(
              { ...currentSearch, action: undefined },
              { replace: true },
            )
        }}
        onFormChange={setAttemptForm}
        onSave={() => void saveAttempt()}
      />
      <ProfessorEvaluationDialog
        open={Boolean(evaluationTarget)}
        onOpenChange={(open) => {
          if (!open) setEvaluationTarget(undefined)
        }}
        userId={userId}
        target={evaluationTarget}
      />
    </PageContainer>
  )
}

function attemptMetadata(attempt: Partial<StudentCourseAttempt>) {
  return {
    year: attempt.studyPeriod?.year ?? 0,
    yearPeriod: attempt.studyPeriod?.yearPeriod ?? 'FIRST_SEMESTER',
    periodId: String(attempt.studyPeriodId ?? ''),
    origin: attempt.origin ?? 'UNKNOWN',
  }
}
