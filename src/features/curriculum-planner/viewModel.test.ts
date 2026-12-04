import { describe, expect, it } from 'vitest'
import type {
  CourseId,
  CurriculumPlannerSnapshot,
  CurriculumPlannerStaticData,
  PlannerRevision,
  PlanningPeriodId,
} from '@pomi/planner-domain/curriculum'
import { buildPlannerViewModel } from '@/features/curriculum-planner/viewModel'

const staticData = {
  courses: [
    {
      id: 'planned' as CourseId,
      code: 'MC102',
      name: 'Algoritmos',
      credits: 6,
    },
    { id: 'completed' as CourseId, code: 'MA111', name: 'Cálculo', credits: 6 },
  ],
  catalogPrograms: [],
} satisfies CurriculumPlannerStaticData

const snapshot = {
  revision: 'revision' as PlannerRevision,
  selection: {},
  plan: {
    currentPeriodId: 'period' as PlanningPeriodId,
    periods: [
      {
        id: 'period' as PlanningPeriodId,
        items: [{ type: 'course', courseId: 'planned' as CourseId }],
      },
    ],
  },
  academicRecord: {
    completedCourses: [
      { courseId: 'planned' as CourseId },
      { courseId: 'completed' as CourseId },
    ],
  },
} satisfies CurriculumPlannerSnapshot

describe('buildPlannerViewModel', () => {
  it('indexes courses once and keeps completed courses out of unallocated courses', () => {
    const view = buildPlannerViewModel(staticData, snapshot)
    expect(view.semesters[0]).toMatchObject({ credits: 6, current: true })
    expect(view.semesters[0]?.courses[0]).toMatchObject({ completed: true })
    expect(view.unallocatedCourses).toEqual([])
    expect(view.unallocatedCredits).toBe(0)
  })

  it('does not treat completed courses as unallocated after state normalization', () => {
    const view = buildPlannerViewModel(staticData, {
      ...snapshot,
      plan: { ...snapshot.plan, unallocatedCourseIds: [] },
    })

    expect(view.unallocatedCourses).toEqual([])
    expect(view.unallocatedCredits).toBe(0)
  })
})
