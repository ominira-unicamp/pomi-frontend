import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  CourseAttemptDialog,
  type CourseAttemptFormState,
} from './CourseAttemptDialog'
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
  it('marks an attempt as belonging to another admission and labels period as required', () => {
    const onFormChange = vi.fn()
    render(
      <CourseAttemptDialog
        open
        form={form}
        periods={[] as Array<StudyPeriod>}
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
      screen.getByRole('button', { name: 'Salvar' }).hasAttribute('disabled'),
    ).toBe(true)
  })
})
