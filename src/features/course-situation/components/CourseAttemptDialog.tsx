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
  courses,
  classes,
  classesLoading,
  evaluationModeLoading,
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
  courses: ReadonlyArray<Course>
  classes: ReadonlyArray<StudentCourseAttemptClass>
  classesLoading: boolean
  evaluationModeLoading: boolean
  gradeError?: string
  operationError?: string
  saving: boolean
  onOpenChange: (open: boolean) => void
  onFormChange: (form: CourseAttemptFormState) => void
  onSave: () => void
}) {
  const acceptsGrade = form.evaluationMode === 'GRADE_AND_ATTENDANCE'
  const statuses = form.evaluationMode
    ? statusesByEvaluationMode[form.evaluationMode]
    : []
  const update = (value: Partial<CourseAttemptFormState>) =>
    onFormChange({ ...form, ...value })

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        form.editingAttemptId ? 'Editar tentativa' : 'Adicionar disciplina'
      }
      onOpenAutoFocus={(event) => event.preventDefault()}
    >
      <div className="space-y-4">
        <Field>
          <FieldLabel>Origem do registro</FieldLabel>
          <AutocompleteSelect
            ariaLabel="Origem do registro"
            value={
              form.origin ?? (form.editingAttemptId ? 'UNKNOWN' : 'REGULAR')
            }
            options={[
              { value: 'UNKNOWN', label: 'Não informada' },
              { value: 'REGULAR', label: 'Disciplina cursada' },
              { value: 'PROFICIENCY', label: 'Proficiência' },
              { value: 'CREDIT_TRANSFER', label: 'Aproveitamento de estudos' },
            ]}
            onValueChange={(value) =>
              update({ origin: value as CourseAttemptFormState['origin'] })
            }
          />
        </Field>
        <Field>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <Checkbox
              checked={form.isFromOtherAdmission}
              onCheckedChange={(checked) =>
                update({ isFromOtherAdmission: checked === true })
              }
            />
            Disciplina de outro ingresso
          </label>
        </Field>
        <Field>
          <FieldLabel>Período letivo (obrigatório)</FieldLabel>
          <AutocompleteSelect
            ariaLabel="Período letivo"
            value={form.studyPeriodId}
            options={mostRecentStudyPeriodsFirst(periods).map((period) => ({
              value: String(period.id),
              label: studyPeriodLabel(period),
            }))}
            placeholder="Escolha o período"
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
        {!form.editingAttemptId && (
          <Field>
            <FieldLabel>Disciplina</FieldLabel>
            <AutocompleteSelect
              ariaLabel="Disciplina"
              value={form.courseId}
              options={courses.map((course) => ({
                value: String(course.id),
                label: `${course.code} — ${course.name}`,
              }))}
              placeholder="Escolha a disciplina"
              onValueChange={(courseId) =>
                update({
                  courseId,
                  classId: '',
                  ...(form.studyPeriodId
                    ? { evaluationMode: '', status: '', grade: '' }
                    : {}),
                })
              }
            />
          </Field>
        )}
        <Field>
          <FieldLabel>Turma</FieldLabel>
          <AutocompleteSelect
            ariaLabel="Turma (opcional)"
            value={form.classId}
            options={classes.map((classData) => ({
              value: String(classData.id),
              label: `Turma ${classData.code}${classData.professors.length ? ` — ${classData.professors.map((professor) => professor.name).join(', ')}` : ''}`,
            }))}
            emptyLabel="Sem turma"
            placeholder={
              form.courseId && form.studyPeriodId
                ? 'Escolha a turma (opcional)'
                : 'Escolha disciplina e período primeiro'
            }
            disabled={!form.courseId || !form.studyPeriodId || classesLoading}
            onValueChange={(classId) => update({ classId })}
          />
        </Field>
        <Field>
          <FieldLabel>Modalidade de avaliação</FieldLabel>
          <p className="min-h-10 rounded-md border border-input bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            {evaluationModeLoading
              ? 'Carregando modalidade do catálogo'
              : (evaluationModes.find(
                  ([value]) => value === form.evaluationMode,
                )?.[1] ??
                (form.studyPeriodId
                  ? 'Modalidade não encontrada no catálogo'
                  : 'Definida pelo período letivo'))}
          </p>
          {form.studyPeriodId &&
            !evaluationModeLoading &&
            !form.evaluationMode && (
              <InlineMessage>
                Não há modalidade de avaliação cadastrada para esta disciplina
                no catálogo do período escolhido.
              </InlineMessage>
            )}
        </Field>
        <Field>
          <FieldLabel>Resultado da tentativa</FieldLabel>
          <AutocompleteSelect
            ariaLabel="Resultado da tentativa"
            value={form.status}
            options={statuses.map(([value, label]) => ({ value, label }))}
            placeholder={
              form.evaluationMode
                ? 'Escolha o resultado'
                : 'Aguarde a modalidade de avaliação'
            }
            disabled={!form.evaluationMode}
            onValueChange={(value) =>
              update({
                status: value as StudentCourseAttemptStatus,
                ...(!acceptsGrade ? { grade: '' } : {}),
              })
            }
          />
        </Field>
        {acceptsGrade && (
          <Field>
            <FieldLabel htmlFor="course-attempt-grade">
              Nota final (opcional)
            </FieldLabel>
            <Input
              id="course-attempt-grade"
              value={form.grade}
              onChange={(event) => update({ grade: event.target.value })}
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
        {operationError && (
          <InlineMessage variant="error">{operationError}</InlineMessage>
        )}
        <Button
          className="w-full"
          disabled={
            !form.studyPeriodId ||
            !form.status ||
            !form.evaluationMode ||
            Boolean(gradeError) ||
            saving ||
            (!form.editingAttemptId && !form.courseId)
          }
          onClick={onSave}
        >
          {saving ? 'Salvando…' : 'Salvar'}
        </Button>
      </div>
    </ResponsiveDialog>
  )
}
