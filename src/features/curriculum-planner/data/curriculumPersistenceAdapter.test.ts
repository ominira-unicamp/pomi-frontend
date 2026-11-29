import { describe, expect, it, vi } from 'vitest'
import { persistCurriculumState } from '@/features/curriculum-planner/data/curriculumPersistenceAdapter'

const { createCurriculum, patchCurriculum, patchBodyFromState } = vi.hoisted(
  () => ({
    createCurriculum: vi.fn(),
    patchCurriculum: vi.fn(),
    patchBodyFromState: vi.fn(() => ({ periods: { upsert: [] } })),
  }),
)

vi.mock('@/features/curriculum-planner/data/curriculumPersistenceApi', () => ({
  createCurriculum,
  patchCurriculum,
  documentFromState: (
    state: {
      selection: {
        catalogProgramId?: string
        catalogProgramVariantId?: string
        languageId?: string
      }
      plan: {
        periods: ReadonlyArray<{
          id: string
          items: ReadonlyArray<{ courseId: string }>
        }>
        unallocatedCourseIds?: ReadonlyArray<string>
        planningStart?: {
          year: number
          semester: 1 | 2
          semesterNumber?: number
        }
        currentPeriodId?: string
      }
    },
    name = 'Meu planejamento',
  ) => ({
    name,
    selection: {
      catalogProgramId: state.selection.catalogProgramId ?? null,
      catalogProgramVariantId: state.selection.catalogProgramVariantId ?? null,
      languageId: state.selection.languageId ?? null,
    },
    planningStart: state.plan.planningStart ?? null,
    currentPeriodId: state.plan.currentPeriodId ?? null,
    periods: state.plan.periods.map((period, index) => ({
      id: period.id,
      position: index + 1,
    })),
    courses: [
      ...state.plan.periods.flatMap((period) =>
        period.items.map((item) => ({
          courseId: item.courseId,
          periodId: period.id,
        })),
      ),
      ...(state.plan.unallocatedCourseIds ?? []).map((courseId) => ({
        courseId,
        periodId: null,
      })),
    ],
  }),
  patchBodyFromState,
}))

describe('persistCurriculumState', () => {
  it('creates the document before linking courses to persisted periods', async () => {
    createCurriculum.mockResolvedValue({
      id: 10,
      name: 'Meu planejamento',
      isFavorite: false,
      selection: {
        catalogProgramId: null,
        catalogProgramVariantId: null,
        languageId: null,
      },
      planningStart: null,
      currentPeriodId: null,
      periods: [
        { id: '50', position: 1 },
        { id: '51', position: 2 },
      ],
      courses: [],
    })
    patchCurriculum.mockResolvedValue({ id: 10, name: 'Meu planejamento' })

    await persistCurriculumState({
      userId: 1,
      state: {
        revision: 0,
        selection: {},
        plan: {
          periods: [
            { id: 'first', items: [{ courseId: '101' }] },
            { id: 'second', items: [{ courseId: '102' }] },
          ],
          unallocatedCourseIds: ['103'],
        },
        academicRecord: { completedCourseIds: [] },
      } as never,
      getAccessToken: () => Promise.resolve('token'),
    })

    expect(createCurriculum).toHaveBeenCalledTimes(1)
    expect(patchCurriculum).toHaveBeenCalledWith(
      1,
      10,
      {
        courses: {
          upsert: [
            { courseId: 101, periodId: 50 },
            { courseId: 102, periodId: 51 },
            { courseId: 103, periodId: null },
          ],
        },
      },
      expect.any(Function),
    )
  })

  it('keeps local periods linked to their persisted IDs on later saves', async () => {
    const current = {
      id: 10,
      name: 'Meu planejamento',
      isFavorite: false,
      selection: {
        catalogProgramId: null,
        catalogProgramVariantId: null,
        languageId: null,
      },
      planningStart: null,
      currentPeriodId: null,
      periods: [{ id: '50', position: 1 }],
      courses: [{ courseId: '101', periodId: '50' }],
    }
    patchCurriculum.mockResolvedValue(current)

    await persistCurriculumState({
      userId: 1,
      current,
      state: {
        revision: 0,
        selection: {},
        plan: {
          periods: [
            {
              id: 'local-period',
              items: [{ courseId: '101' }, { courseId: '102' }],
            },
          ],
        },
        academicRecord: { completedCourseIds: [] },
      } as never,
      periodIds: new Map([['local-period', 50]]),
      getAccessToken: () => Promise.resolve('token'),
    })

    expect(patchBodyFromState).toHaveBeenCalledWith(
      current,
      expect.objectContaining({
        plan: expect.objectContaining({
          periods: [expect.objectContaining({ id: '50' })],
        }),
      }),
    )
    expect(patchCurriculum).toHaveBeenLastCalledWith(
      1,
      10,
      {
        courses: {
          upsert: [
            { courseId: 101, periodId: 50 },
            { courseId: 102, periodId: 50 },
          ],
        },
      },
      expect.any(Function),
    )
  })
})

it('records a confirmed creation before a course-link failure so retry can update the same resource', async () => {
  createCurriculum.mockClear()
  const created = {
    id: 90,
    name: 'Parcial',
    isFavorite: false,
    selection: {
      catalogProgramId: null,
      catalogProgramVariantId: null,
      languageId: null,
    },
    planningStart: null,
    currentPeriodId: null,
    periods: [{ id: '501', position: 1 }],
    courses: [],
  }
  createCurriculum.mockResolvedValue(created)
  patchCurriculum
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(created)
  const checkpoint = vi.fn()
  const state = {
    revision: 0,
    selection: {},
    plan: { periods: [{ id: 'local', items: [{ courseId: '101' }] }] },
    academicRecord: { completedCourseIds: [] },
  } as never
  await expect(
    persistCurriculumState({
      userId: 1,
      state,
      getAccessToken: () => Promise.resolve('token'),
      onStructurePersisted: checkpoint,
    }),
  ).rejects.toThrow('offline')
  expect(checkpoint).toHaveBeenCalledWith(created)
  await persistCurriculumState({
    userId: 1,
    current: created,
    state,
    periodIds: new Map([['local', 501]]),
    getAccessToken: () => Promise.resolve('token'),
  })
  expect(createCurriculum).toHaveBeenCalledOnce()
  expect(patchCurriculum).toHaveBeenLastCalledWith(
    1,
    90,
    { courses: { upsert: [{ courseId: 101, periodId: 501 }] } },
    expect.any(Function),
  )
})

it('does not write course links twice when the structure response confirms the desired links', async () => {
  const current = {
    id: 10,
    name: 'Plano',
    isFavorite: false,
    selection: {
      catalogProgramId: null,
      catalogProgramVariantId: null,
      languageId: null,
    },
    planningStart: null,
    currentPeriodId: null,
    periods: [{ id: '50', position: 1 }],
    courses: [{ courseId: '101', periodId: '50' }],
  }
  patchCurriculum.mockReset().mockResolvedValue(current)
  await persistCurriculumState({
    userId: 1,
    current,
    state: {
      revision: 0,
      selection: {},
      plan: { periods: [{ id: '50', items: [{ courseId: '101' }] }] },
      academicRecord: { completedCourseIds: [] },
    } as never,
    getAccessToken: () => Promise.resolve('token'),
  })
  expect(patchCurriculum).toHaveBeenCalledOnce()
})
