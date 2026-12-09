import { useEffect, useRef, useState } from 'react'
import { evaluationModes, statusesByEvaluationMode } from '../model/model'
import type {
  StudentCourseAttemptClass,
  StudentCourseAttemptStatus,
  StudentCourseEvaluationMode,
  StudyPeriod,
} from '@/academic-record/data/studentApi'
import type { Course } from '@pomi/planner-domain/curriculum'
import { AutocompleteSelect } from '@/components/AutocompleteSelect'
import { Field, FieldError, FieldLabel } from '@/components/patterns/Field'
import { InlineMessage } from '@/components/patterns/InlineMessage'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { ContextualSelect } from '@/components/patterns/ContextualSelect'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { mostRecentStudyPeriodsFirst } from '@/catalog/model/studyPeriodOrdering'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'

export type CourseAttemptFormState = Readonly<{
  editingAttemptId?: number
  courseId: string
  studyPeriodId: string
  classId: string
  evaluationMode: StudentCourseEvaluationMode | ''
  status: StudentCourseAttemptStatus | ''
  grade: string
  origin?: 'UNKNOWN' | 'REGULAR' | 'PROFICIENCY' | 'CREDIT_TRANSFER'
  isFromOtherAdmission: boolean
}>

export function CourseAttemptDialog({
  open,
  form,
  periods,
  periodsLoading,
  periodsError,
  courses,
  classes,
  classesLoading,
  evaluationModeLoading,
  classesError = false,
  evaluationModeError = false,
  coursesError = false,
  coursesLoading = false,
  onRetry,
  gradeError,
  operationError,
  saving,
  onOpenChange,
  onFormChange,
  onSave,
}: {
  open: boolean
  form: CourseAttemptFormState
  periods: ReadonlyArray<StudyPeriod>
  periodsLoading: boolean
  periodsError: boolean
  courses: ReadonlyArray<Course>
  classes: ReadonlyArray<StudentCourseAttemptClass>
  classesLoading: boolean
  evaluationModeLoading: boolean
  classesError?: boolean
  evaluationModeError?: boolean
  coursesError?: boolean
  coursesLoading?: boolean
  onRetry?: () => void
  gradeError?: string
  operationError?: string
  saving: boolean
  onOpenChange: (open: boolean) => void
  onFormChange: (form: CourseAttemptFormState) => void
  onSave: () => void
}) {
  const acceptsGrade =
    (form.evaluationMode === 'GRADE_AND_ATTENDANCE' || !form.evaluationMode) &&
    ![
      'SUFFICIENT',
      'INSUFFICIENT',
      'ENROLLED',
      'DROPPED',
      'APPROVED_BY_PROFICIENCY',
    ].includes(form.status)
  const enteringEnrolledCourse =
    !form.editingAttemptId && form.status === 'ENROLLED'
  const statuses = form.evaluationMode
    ? statusesByEvaluationMode[form.evaluationMode]
    : Array.from(
        new Map(
          Object.values(statusesByEvaluationMode)
            .flat()
            .map(([value, label]) => [value, label]),
        ),
      )
  const update = (value: Partial<CourseAttemptFormState>) =>
    onFormChange({ ...form, ...value })

  const [changingCourse, setChangingCourse] = useState(false)
  const courseSearchRef = useRef<HTMLDivElement>(null)
  const changeCourseButtonRef = useRef<HTMLButtonElement>(null)
  const courseSelectionPending = useRef(false)
  const selectedCourse = courses.find(
    (course) => String(course.id) === form.courseId,
  )
  const dependenciesReady = Boolean(form.courseId && form.studyPeriodId)
  const selectedPeriod = periods.find(
    (period) => String(period.id) === form.studyPeriodId,
  )
  const canSave = Boolean(
    form.studyPeriodId &&
    form.status &&
    !gradeError &&
    !saving &&
    (enteringEnrolledCourse || !evaluationModeLoading) &&
    (form.editingAttemptId || form.courseId),
  )
  const actionLabel = form.editingAttemptId
    ? 'Salvar alterações'
    : 'Adicionar disciplina'

  useEffect(() => {
    if (!open) setChangingCourse(false)
  }, [open])

  useEffect(() => {
    if (changingCourse) courseSearchRef.current?.querySelector('input')?.focus()
  }, [changingCourse])

  useEffect(() => {
    if (form.courseId && !changingCourse && courseSelectionPending.current) {
      courseSelectionPending.current = false
      changeCourseButtonRef.current?.focus()
    }
  }, [form.courseId, changingCourse])

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        form.editingAttemptId ? 'Editar tentativa' : 'Adicionar disciplina'
      }
      description={
        enteringEnrolledCourse
          ? 'Registre uma disciplina que você está cursando no período atual.'
          : 'Registre uma disciplina no histórico acadêmico.'
      }
      dialogContentClassName="flex max-w-xl flex-col overflow-hidden"
      bodyClassName="min-h-0 overflow-y-auto pb-4"
      onOpenAutoFocus={(event) => event.preventDefault()}
      footer={
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button disabled={!canSave} onClick={onSave}>
            {saving ? 'Salvando…' : actionLabel}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {!enteringEnrolledCourse && (
          <div className="space-y-3">
            <Field>
              <FieldLabel htmlFor="course-attempt-origin">
                Tipo de registro
              </FieldLabel>
              <ContextualSelect
                id="course-attempt-origin"
                label="Tipo de registro"
                value={
                  form.origin ?? (form.editingAttemptId ? 'UNKNOWN' : 'REGULAR')
                }
                options={[
                  { value: 'UNKNOWN', label: 'Não informada' },
                  { value: 'REGULAR', label: 'Disciplina cursada' },
                  { value: 'PROFICIENCY', label: 'Proficiência' },
                  {
                    value: 'CREDIT_TRANSFER',
                    label: 'Aproveitamento de estudos',
                  },
                ]}
                onChange={(value) =>
                  update({ origin: value as CourseAttemptFormState['origin'] })
                }
              />
            </Field>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <Checkbox
                  checked={form.isFromOtherAdmission}
                  aria-describedby="course-attempt-admission-help"
                  onCheckedChange={(checked) =>
                    update({ isFromOtherAdmission: checked === true })
                  }
                />
                Disciplina cursada em outro ingresso
              </label>
              <details className="text-xs text-muted-foreground">
                <summary className="pomi-focus w-fit cursor-pointer rounded-sm py-1">
                  Sobre outro ingresso
                </summary>
                <p id="course-attempt-admission-help" className="pt-1">
                  Marque caso tenha cursado esta disciplina em um vínculo
                  acadêmico anterior na Unicamp.
                </p>
              </details>
            </div>
          </div>
        )}
        {selectedCourse && !changingCourse && (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-bold">
                {selectedCourse.code}
                {Number.isFinite(selectedCourse.credits) &&
                  ` · ${selectedCourse.credits} créditos`}
              </p>
              <p className="text-sm">{selectedCourse.name}</p>
            </div>
            {!form.editingAttemptId && (
              <Button
                variant="ghost"
                size="sm"
                ref={changeCourseButtonRef}
                onClick={() => setChangingCourse(true)}
              >
                Alterar
              </Button>
            )}
          </div>
        )}
        {enteringEnrolledCourse && !form.studyPeriodId && (
          <InlineMessage variant={periodsError ? 'warning' : 'info'}>
            {periodsLoading
              ? 'Identificando o período letivo atual…'
              : 'O período letivo atual não está disponível para cadastro.'}
          </InlineMessage>
        )}
        {enteringEnrolledCourse && selectedPeriod && (
          <p className="text-sm text-muted-foreground">
            Período letivo: {studyPeriodLabel(selectedPeriod)}
          </p>
        )}
        {(!enteringEnrolledCourse || dependenciesReady) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {!enteringEnrolledCourse && (
              <Field
                className={!dependenciesReady ? 'sm:col-span-2' : undefined}
              >
                <FieldLabel>Período letivo (obrigatório)</FieldLabel>
                <AutocompleteSelect
                  ariaLabel="Período letivo"
                  ariaRequired
                  value={form.studyPeriodId}
                  options={mostRecentStudyPeriodsFirst(periods).map(
                    (period) => ({
                      value: String(period.id),
                      label: studyPeriodLabel(period),
                    }),
                  )}
                  placeholder={
                    periodsLoading
                      ? 'Carregando períodos…'
                      : 'Selecione o período'
                  }
                  onValueChange={(studyPeriodId) =>
                    update({
                      studyPeriodId,
                      classId: '',
                      evaluationMode: '',
                      status: '',
                      grade: '',
                    })
                  }
                />
              </Field>
            )}
            {dependenciesReady && (
              <Field
                className={enteringEnrolledCourse ? 'sm:col-span-2' : undefined}
              >
                <FieldLabel>Turma (opcional)</FieldLabel>
                {classesLoading ? (
                  <p
                    role="status"
                    className="py-2 text-sm text-muted-foreground"
                  >
                    Carregando turmas…
                  </p>
                ) : classesError ? (
                  <InlineMessage variant="error">
                    Não foi possível carregar as turmas.
                  </InlineMessage>
                ) : classes.length ? (
                  <AutocompleteSelect
                    ariaLabel="Turma (opcional)"
                    value={form.classId}
                    options={classes.map((classData) => ({
                      value: String(classData.id),
                      label: `Turma ${classData.code}${classData.professors.length ? ` — ${classData.professors.map((professor) => professor.name).join(', ')}` : ''}`,
                    }))}
                    emptyLabel="Sem turma"
                    placeholder="Selecione a turma"
                    onValueChange={(classId) => update({ classId })}
                  />
                ) : (
                  <p className="py-2 text-sm text-muted-foreground">
                    Nenhuma turma disponível. O registro pode ser adicionado sem
                    turma.
                  </p>
                )}
              </Field>
            )}
          </div>
        )}
        {!form.editingAttemptId && (!selectedCourse || changingCourse) && (
          <Field>
            <FieldLabel>Disciplina (obrigatória)</FieldLabel>
            <div ref={courseSearchRef}>
              <AutocompleteSelect
                ariaLabel="Disciplina"
                ariaRequired
                value={form.courseId}
                options={courses.map((course) => ({
                  value: String(course.id),
                  label: `${course.code} — ${course.name}${Number.isFinite(course.credits) ? ` · ${course.credits} créditos` : ''}`,
                }))}
                placeholder={
                  coursesLoading
                    ? 'Carregando disciplinas…'
                    : 'Buscar por código ou nome'
                }
                onValueChange={(courseId) => {
                  if (courseId) courseSelectionPending.current = true
                  update({
                    courseId,
                    classId: '',
                    ...(form.studyPeriodId
                      ? {
                          evaluationMode: '',
                          status: enteringEnrolledCourse ? 'ENROLLED' : '',
                          grade: '',
                        }
                      : {}),
                  })
                  if (courseId) setChangingCourse(false)
                }}
              />
            </div>
          </Field>
        )}
        {!enteringEnrolledCourse && dependenciesReady && (
          <section
            aria-labelledby="course-attempt-result"
            className="space-y-3 border-t border-border pt-3"
          >
            <div>
              <h3 id="course-attempt-result" className="text-sm font-bold">
                Resultado acadêmico
              </h3>
              <p
                className="text-sm text-muted-foreground"
                role={evaluationModeLoading ? 'status' : undefined}
              >
                {evaluationModeLoading
                  ? 'Carregando modalidade do catálogo…'
                  : evaluationModeError
                    ? 'Não foi possível consultar o catálogo. Informe o resultado da tentativa para continuar.'
                    : (evaluationModes.find(
                        ([value]) => value === form.evaluationMode,
                      )?.[1] ??
                      'Modalidade não informada no catálogo deste período. Informe o resultado da tentativa para continuar.')}
              </p>
            </div>
            {!evaluationModeLoading && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  className={
                    !acceptsGrade || !form.status ? 'sm:col-span-2' : undefined
                  }
                >
                  <FieldLabel>Resultado da tentativa (obrigatório)</FieldLabel>
                  <AutocompleteSelect
                    ariaLabel="Resultado da tentativa"
                    ariaRequired
                    value={form.status}
                    options={statuses.map(([value, label]) => ({
                      value,
                      label,
                    }))}
                    placeholder="Escolha o resultado"
                    onValueChange={(value) =>
                      update({
                        status: value as StudentCourseAttemptStatus,
                        ...((form.evaluationMode && !acceptsGrade) ||
                        [
                          'SUFFICIENT',
                          'INSUFFICIENT',
                          'ENROLLED',
                          'DROPPED',
                          'APPROVED_BY_PROFICIENCY',
                        ].includes(value)
                          ? { grade: '' }
                          : {}),
                      })
                    }
                  />
                </Field>
                {acceptsGrade && form.status && (
                  <Field>
                    <FieldLabel htmlFor="course-attempt-grade">
                      Nota final (opcional)
                    </FieldLabel>
                    <Input
                      id="course-attempt-grade"
                      value={form.grade}
                      onChange={(event) =>
                        update({ grade: event.target.value })
                      }
                      inputMode="decimal"
                      aria-invalid={Boolean(gradeError)}
                      aria-describedby={
                        gradeError ? 'course-attempt-grade-error' : undefined
                      }
                    />
                    <FieldError id="course-attempt-grade-error">
                      {gradeError}
                    </FieldError>
                  </Field>
                )}
              </div>
            )}
          </section>
        )}
        {(periodsError ||
          classesError ||
          (evaluationModeError && !enteringEnrolledCourse) ||
          coursesError) && (
          <InlineMessage variant="error">
            Não foi possível carregar todas as informações do formulário.
            {onRetry && (
              <Button variant="ghost" size="sm" onClick={onRetry}>
                Tentar novamente
              </Button>
            )}
          </InlineMessage>
        )}
        {operationError && (
          <InlineMessage variant="error">{operationError}</InlineMessage>
        )}
      </div>
    </ResponsiveDialog>
  )
}
