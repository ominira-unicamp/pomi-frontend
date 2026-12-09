import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { CourseAttemptDialog } from './CourseAttemptDialog'
import type { CourseAttemptFormState } from './CourseAttemptDialog'
import type { Course } from '@pomi/planner-domain/curriculum'
import type { StudyPeriod } from '@/academic-record/data/studentApi'

const form: CourseAttemptFormState = {
  courseId: '1',
  studyPeriodId: '',
  classId: '',
  evaluationMode: '',
  status: '',
  grade: '',
  isFromOtherAdmission: false,
}

describe('CourseAttemptDialog', () => {
  it('keeps enrolled entry fields hidden after selecting a course', () => {
    function Form() {
      const [value, setValue] = useState<CourseAttemptFormState>({
        ...form,
        courseId: '',
        studyPeriodId: '1',
        status: 'ENROLLED',
      })
      return (
        <CourseAttemptDialog
          open
          form={value}
          periods={[]}
          periodsLoading={false}
          periodsError={false}
          courses={[{ id: '2', code: 'MC102', name: 'Algoritmos' } as Course]}
          classes={[]}
          classesLoading={false}
          evaluationModeLoading={false}
          saving={false}
          onOpenChange={vi.fn()}
          onFormChange={setValue}
          onSave={vi.fn()}
        />
      )
    }
    render(<Form />)
    fireEvent.focus(screen.getByRole('combobox', { name: 'Disciplina' }))
    fireEvent.click(screen.getByText('MC102 — Algoritmos'))
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Alterar' }),
    )
    expect(screen.queryByText('Tipo de registro')).toBeNull()
    expect(
      screen.queryByText('Disciplina cursada em outro ingresso'),
    ).toBeNull()
    expect(screen.queryByText('Período letivo (obrigatório)')).toBeNull()
    expect(screen.queryByText('Modalidade de avaliação')).toBeNull()
    expect(screen.queryByText('Resultado da tentativa')).toBeNull()
    expect(screen.queryByText('Nota final (opcional)')).toBeNull()
  })

  it('marks an attempt as belonging to another admission and labels period as required', () => {
    const onFormChange = vi.fn()
    render(
      <CourseAttemptDialog
        open
        form={form}
        periods={[] as Array<StudyPeriod>}
        periodsLoading={false}
        periodsError={false}
        courses={[]}
        classes={[]}
        classesLoading={false}
        evaluationModeLoading={false}
        saving={false}
        onOpenChange={vi.fn()}
        onFormChange={onFormChange}
        onSave={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole('checkbox'))

    expect(onFormChange).toHaveBeenCalledWith(
      expect.objectContaining({ isFromOtherAdmission: true }),
    )
    expect(screen.getByText('Período letivo (obrigatório)')).toBeTruthy()
    expect(
      screen
        .getByRole('button', { name: 'Adicionar disciplina' })
        .hasAttribute('disabled'),
    ).toBe(true)
  })
})

const renderDialog = (
  value: CourseAttemptFormState = form,
  overrides: Partial<Parameters<typeof CourseAttemptDialog>[0]> = {},
) =>
  render(
    <CourseAttemptDialog
      open
      form={value}
      periods={[]}
      periodsLoading={false}
      periodsError={false}
      courses={[
        {
          id: '1',
          code: 'MC202',
          name: 'Estruturas de Dados',
          credits: 6,
        } as Course,
      ]}
      classes={[]}
      classesLoading={false}
      evaluationModeLoading={false}
      saving={false}
      onOpenChange={vi.fn()}
      onFormChange={vi.fn()}
      onSave={vi.fn()}
      {...overrides}
    />,
  )

describe('contextual academic entry', () => {
  it.each([{ evaluationModeLoading: true }, { evaluationModeError: true }, {}])(
    'adds an enrolled course without waiting for catalog assessment: %j',
    (state) => {
      const onSave = vi.fn()
      renderDialog(
        { ...form, studyPeriodId: '1', status: 'ENROLLED' },
        { ...state, onSave },
      )
      const save = screen.getByRole<HTMLButtonElement>('button', {
        name: 'Adicionar disciplina',
      })
      expect(save.disabled).toBe(false)
      fireEvent.click(save)
      expect(onSave).toHaveBeenCalledOnce()
      expect(
        screen.queryByText(/Não é possível adicionar esta disciplina/),
      ).toBeNull()
    },
  )

  it.each(['APPROVED', 'SUFFICIENT'] as const)(
    'accepts manual %s without catalog assessment',
    (status) => {
      const onSave = vi.fn()
      renderDialog(
        {
          ...form,
          studyPeriodId: '1',
          status,
          grade: status === 'APPROVED' ? '8' : '',
        },
        { onSave },
      )
      expect(Boolean(screen.queryByLabelText('Nota final (opcional)'))).toBe(
        status === 'APPROVED',
      )
      const save = screen.getByRole<HTMLButtonElement>('button', {
        name: 'Adicionar disciplina',
      })
      expect(save.disabled).toBe(false)
      fireEvent.click(save)
      expect(onSave).toHaveBeenCalledOnce()
    },
  )

  it('offers manual outcomes when the catalog lookup fails', () => {
    const onFormChange = vi.fn()
    renderDialog(
      { ...form, studyPeriodId: '1', status: '', grade: '8' },
      { evaluationModeError: true, onFormChange },
    )
    fireEvent.focus(
      screen.getByRole('combobox', { name: 'Resultado da tentativa' }),
    )
    fireEvent.click(screen.getByRole('option', { name: 'Suficiente' }))
    expect(onFormChange).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'SUFFICIENT', grade: '' }),
    )
  })

  it('allows an enrolled course without a class when evaluation is available', () => {
    const onSave = vi.fn()
    renderDialog(
      {
        ...form,
        studyPeriodId: '1',
        status: 'ENROLLED',
        evaluationMode: 'GRADE_AND_ATTENDANCE',
      },
      { onSave },
    )
    const save = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Adicionar disciplina',
    })
    expect(save.disabled).toBe(false)
    fireEvent.click(save)
    expect(onSave).toHaveBeenCalledOnce()
  })

  it('keeps dependent controls absent until course and period are provided', () => {
    renderDialog({ ...form, courseId: '' })
    expect(
      screen.queryByRole('combobox', { name: 'Turma (opcional)' }),
    ).toBeNull()
    expect(screen.queryByText('Resultado acadêmico')).toBeNull()
    expect(screen.queryByLabelText('Nota final (opcional)')).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Adicionar disciplina' }),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
  })

  it('allows replacing a selected course by searching its name', () => {
    renderDialog()
    expect(screen.getByText('MC202 · 6 créditos')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Alterar' }))
    const search = screen.getByRole('combobox', { name: 'Disciplina' })
    expect(document.activeElement).toBe(search)
    fireEvent.change(search, { target: { value: 'Estruturas' } })
    expect(
      screen.getByRole('option', { name: /MC202 — Estruturas de Dados/ }),
    ).toBeTruthy()
  })

  it.each(['ATTENDANCE', 'CONCEPT'] as const)(
    'does not offer numeric grades for %s',
    (evaluationMode) => {
      renderDialog({
        ...form,
        studyPeriodId: '1',
        evaluationMode,
        status:
          evaluationMode === 'CONCEPT'
            ? 'SUFFICIENT'
            : 'APPROVED_BY_ATTENDANCE',
      })
      expect(screen.getByText('Resultado acadêmico')).toBeTruthy()
      expect(screen.queryByLabelText('Nota final (opcional)')).toBeNull()
      expect(screen.getByText(/Nenhuma turma disponível/)).toBeTruthy()
      expect(
        screen.getByRole<HTMLButtonElement>('button', {
          name: 'Adicionar disciplina',
        }).disabled,
      ).toBe(false)
    },
  )

  it('reveals the optional numeric grade after a result is chosen', () => {
    const { rerender } = renderDialog({
      ...form,
      studyPeriodId: '1',
      evaluationMode: 'GRADE_AND_ATTENDANCE',
    })
    expect(screen.queryByLabelText('Nota final (opcional)')).toBeNull()
    rerender(
      <CourseAttemptDialog
        open
        form={{
          ...form,
          studyPeriodId: '1',
          evaluationMode: 'GRADE_AND_ATTENDANCE',
          status: 'APPROVED',
          grade: '11',
        }}
        periods={[]}
        periodsLoading={false}
        periodsError={false}
        courses={[]}
        classes={[]}
        classesLoading={false}
        evaluationModeLoading={false}
        saving={false}
        gradeError="Informe uma nota entre 0 e 10."
        onOpenChange={vi.fn()}
        onFormChange={vi.fn()}
        onSave={vi.fn()}
      />,
    )
    expect(
      screen
        .getByLabelText('Nota final (opcional)')
        .getAttribute('aria-describedby'),
    ).toBe('course-attempt-grade-error')
    expect(screen.getByRole('alert').textContent).toContain('Informe uma nota')
    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Adicionar disciplina',
      }).disabled,
    ).toBe(true)
  })

  it('retries failed lookups and keeps the selected course', () => {
    const onRetry = vi.fn()
    renderDialog(
      { ...form, studyPeriodId: '1' },
      { evaluationModeError: true, onRetry },
    )
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(onRetry).toHaveBeenCalledOnce()
    expect(screen.getByText('MC202 · 6 créditos')).toBeTruthy()
  })

  it('prevents duplicate submissions while saving and keeps persistence errors visible', () => {
    renderDialog(
      {
        ...form,
        studyPeriodId: '1',
        evaluationMode: 'GRADE_AND_ATTENDANCE',
        status: 'APPROVED',
        grade: '9',
      },
      {
        saving: true,
        operationError: 'Não foi possível adicionar a disciplina.',
      },
    )
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Salvando…' })
        .disabled,
    ).toBe(true)
    expect(
      screen.getByLabelText<HTMLInputElement>('Nota final (opcional)').value,
    ).toBe('9')
    expect(
      screen.getByText('Não foi possível adicionar a disciplina.'),
    ).toBeTruthy()
  })
})
