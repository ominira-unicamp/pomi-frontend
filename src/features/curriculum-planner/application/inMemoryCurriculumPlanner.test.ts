import { describe, expect, it, vi } from 'vitest'

import { freezeCurriculumStaticData } from '@pomi/planner-domain/curriculum'
import { createInMemoryCurriculumPlanner } from './inMemoryCurriculumPlanner'
import type { CatalogProgramId, CourseId, CurriculumPlannerState, CurriculumPlannerStaticData, PlannerRevision } from '@pomi/planner-domain/curriculum'
import type { CurriculumPlannerStateStore } from '@/integrations/planning/contracts'

const catalogProgramId = 'catalog-program-1' as CatalogProgramId
const courseId = 'course-1' as CourseId
const secondCourseId = 'course-2' as CourseId
const initialRevision = 'revision-1' as PlannerRevision

const staticData: CurriculumPlannerStaticData = {
  catalogPrograms: [
    {
      id: catalogProgramId,
      title: 'Programa',
      catalog: { id: 'catalog-1' as never, year: 2026 },
      program: { id: 'program-1' as never, code: '1', name: 'Programa' },
      baseBlocks: {
        mandatory: [
          {
            type: 'course',
            source: { type: 'base' },
            selector: { type: 'specificCourse', courseId },
          },
        ],
        electives: [],
      },
      variants: [],
      languages: [],
    },
  ],
  courses: [
    {
      id: courseId,
      code: 'AB100',
      name: 'Algoritmos',
      credits: 4,
      prefix: 'AB',
    },
    {
      id: secondCourseId,
      code: 'AB200',
      name: 'Estruturas de dados',
      credits: 4,
      prefix: 'AB',
    },
  ],
}

const initialState: CurriculumPlannerState = {
  revision: initialRevision,
  selection: {},
  plan: { periods: [] },
  academicRecord: { completedCourses: [] },
}

function createTestStore(): CurriculumPlannerStateStore {
  let state: unknown | null = null
  return {
    read: () => Promise.resolve(state),
    write: (next) => {
      state = structuredClone(next)
      return Promise.resolve()
    },
    clear: () => {
      state = null
      return Promise.resolve()
    },
  }
}

describe('createInMemoryCurriculumPlanner', () => {
  it('derives curriculum and persists mutations', async () => {
    const source = {
      load: vi.fn().mockResolvedValue({ ok: true, value: staticData }),
    }
    const store = createTestStore()
    const ids = ['revision-2', 'period-1', 'revision-3']
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: source,
      initialState,
      store,
      generateId: () => ids.shift()!,
    })

    await planner.dispatch(
      { type: 'selectCatalogProgram', catalogProgramId },
      { expectedRevision: initialRevision },
    )
    let snapshot = await planner.getSnapshot()
    expect(snapshot.ok && snapshot.value.curriculum?.requirements).toHaveLength(
      1,
    )
    const revisionAfterSelection = snapshot.ok
      ? snapshot.value.revision
      : initialRevision

    await planner.dispatch(
      { type: 'addPlanningPeriod', position: { type: 'end' } },
      { expectedRevision: revisionAfterSelection },
    )
    snapshot = await planner.getSnapshot()
    expect(source.load).toHaveBeenCalledOnce()

    const restored = createInMemoryCurriculumPlanner({
      staticDataSource: source,
      initialState,
      store,
    })
    const restoredSnapshot = await restored.getSnapshot()
    expect(
      restoredSnapshot.ok && restoredSnapshot.value.plan.periods,
    ).toHaveLength(1)
  })

  it('does not persist invalid commands or revision no-ops', async () => {
    const write = vi.fn()
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState,
      store: {
        read: () => Promise.resolve(null),
        write,
        clear: () => Promise.resolve(),
      },
    })

    const result = await planner.dispatch(
      { type: 'unmarkCourseCompleted', courseId },
      { expectedRevision: initialRevision },
    )
    expect(result).toEqual({ ok: true, value: undefined })
    expect(write).not.toHaveBeenCalled()

    const conflict = await planner.dispatch(
      { type: 'setCurrentPlanningPeriod', periodId: null },
      { expectedRevision: 'stale' as PlannerRevision },
    )
    expect(conflict.ok).toBe(false)
    expect(write).not.toHaveBeenCalled()
  })

  it('persists a valid semester and year as the planning start', async () => {
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState,
    })

    await expect(
      planner.dispatch(
        {
          type: 'setPlanningStart',
          year: 2027,
          semester: 2,
          semesterNumber: 5,
        },
        { expectedRevision: initialRevision },
      ),
    ).resolves.toEqual({ ok: true, value: undefined })
    const snapshot = await planner.getSnapshot()
    expect(snapshot.ok && snapshot.value.plan.planningStart).toEqual({
      year: 2027,
      semester: 2,
      semesterNumber: 5,
    })
  })

  it('clears planning while preserving the curriculum selection', async () => {
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState: {
        ...initialState,
        selection: { catalogProgramId },
        plan: {
          planningStart: { year: 2027, semester: 1, semesterNumber: 3 },
          periods: [{ id: 'period-1' as never, items: [] }],
        },
        academicRecord: { completedCourses: [{ courseId }] },
      },
    })
    const result = await planner.dispatch(
      { type: 'clearPlanning' },
      { expectedRevision: initialRevision },
    )
    expect(result).toEqual({ ok: true, value: undefined })
    const snapshot = await planner.getSnapshot()
    expect(snapshot.ok && snapshot.value.selection).toEqual({
      catalogProgramId,
    })
    expect(snapshot.ok && snapshot.value.plan).toEqual({ periods: [] })
    expect(snapshot.ok && snapshot.value.academicRecord).toEqual({
      completedCourses: [{ courseId }],
    })
  })

  it('clears dependent selections when the program is cleared', async () => {
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState: {
        ...initialState,
        selection: {
          catalogProgramId,
          catalogProgramVariantId: 'specialization-1' as never,
          languageId: 'language-1' as never,
        },
      },
    })

    await expect(
      planner.dispatch(
        { type: 'selectCatalogProgram', catalogProgramId: null },
        { expectedRevision: initialRevision },
      ),
    ).resolves.toEqual({ ok: true, value: undefined })

    const snapshot = await planner.getSnapshot()
    expect(snapshot.ok && snapshot.value.selection).toEqual({})
  })

  it('keeps dependent selections when selecting the same program again', async () => {
    const selection = {
      catalogProgramId,
      catalogProgramVariantId: 'specialization-1' as never,
      languageId: 'language-1' as never,
    }
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState: { ...initialState, selection },
    })

    await expect(
      planner.dispatch(
        { type: 'selectCatalogProgram', catalogProgramId },
        { expectedRevision: initialRevision },
      ),
    ).resolves.toEqual({ ok: true, value: undefined })

    const snapshot = await planner.getSnapshot()
    expect(snapshot.ok && snapshot.value.selection).toEqual(selection)
  })

  it('imports a portable planning document with fresh period ids', async () => {
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState,
      generateId: () => 'period-imported',
    })

    await expect(
      planner.dispatch(
        {
          type: 'importPlanning',
          data: {
            selection: { catalogProgramId },
            planningStart: { year: 2027, semester: 1, semesterNumber: 3 },
            periods: [{ courses: [courseId] }],
          },
        },
        { expectedRevision: initialRevision },
      ),
    ).resolves.toEqual({ ok: true, value: undefined })

    const snapshot = await planner.getSnapshot()
    expect(snapshot.ok && snapshot.value.plan).toMatchObject({
      planningStart: { year: 2027, semester: 1, semesterNumber: 3 },
      periods: [
        {
          id: 'period-imported',
          items: [{ type: 'course', courseId }],
        },
      ],
    })
  })

  it('preserves completed courses when importing a planning document', async () => {
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState: {
        ...initialState,
        academicRecord: { completedCourses: [{ courseId }] },
      },
      generateId: () => 'period-imported',
    })

    await expect(
      planner.dispatch(
        {
          type: 'importPlanning',
          data: {
            selection: { catalogProgramId },
            periods: [{ courses: [courseId] }],
          },
        },
        { expectedRevision: initialRevision },
      ),
    ).resolves.toEqual({ ok: true, value: undefined })

    const snapshot = await planner.getSnapshot()
    expect(
      snapshot.ok && snapshot.value.academicRecord.completedCourses,
    ).toEqual([{ courseId }])
    expect(snapshot.ok && snapshot.value.plan.periods[0]?.items).toEqual([
      { type: 'course', courseId },
    ])
  })

  it('keeps a completed course planned in one period when loading state', async () => {
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState: {
        ...initialState,
        plan: {
          periods: [
            { id: 'period-1' as never, items: [{ type: 'course', courseId }] },
            { id: 'period-2' as never, items: [{ type: 'course', courseId }] },
          ],
        },
        academicRecord: { completedCourses: [{ courseId }] },
      },
    })

    const snapshot = await planner.getSnapshot()
    expect(
      snapshot.ok && snapshot.value.academicRecord.completedCourses,
    ).toEqual([{ courseId }])
    expect(
      snapshot.ok &&
        snapshot.value.plan.periods.flatMap((period) => period.items),
    ).toEqual([{ type: 'course', courseId }])
  })

  it('removes a course from the plan instead of leaving it unallocated', async () => {
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState: {
        ...initialState,
        plan: {
          periods: [
            { id: 'period-1' as never, items: [{ type: 'course', courseId }] },
          ],
          unallocatedCourseIds: [],
        },
      },
    })

    await expect(
      planner.dispatch(
        { type: 'removeCourseFromPlan', courseId },
        { expectedRevision: initialRevision },
      ),
    ).resolves.toEqual({ ok: true, value: undefined })

    const snapshot = await planner.getSnapshot()
    expect(snapshot.ok && snapshot.value.plan.periods[0]?.items).toEqual([])
    expect(snapshot.ok && snapshot.value.plan.unallocatedCourseIds).toEqual([])
  })

  it('removes multiple courses from the plan atomically', async () => {
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState: {
        ...initialState,
        plan: {
          periods: [
            {
              id: 'period-1' as never,
              items: [{ type: 'course', courseId }],
            },
            {
              id: 'period-2' as never,
              items: [{ type: 'course', courseId: secondCourseId }],
            },
          ],
          unallocatedCourseIds: [courseId],
        },
      },
    })

    await expect(
      planner.dispatch(
        {
          type: 'removeCoursesFromPlan',
          courseIds: [courseId, secondCourseId],
        },
        { expectedRevision: initialRevision },
      ),
    ).resolves.toEqual({ ok: true, value: undefined })

    const snapshot = await planner.getSnapshot()
    expect(
      snapshot.ok &&
        snapshot.value.plan.periods.flatMap((period) => period.items),
    ).toEqual([])
    expect(snapshot.ok && snapshot.value.plan.unallocatedCourseIds).toEqual([])
  })

  it('places multiple courses into a period atomically', async () => {
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState: {
        ...initialState,
        plan: {
          periods: [
            {
              id: 'period-1' as never,
              items: [{ type: 'course', courseId }],
            },
            { id: 'period-2' as never, items: [] },
          ],
          unallocatedCourseIds: [secondCourseId],
        },
      },
    })

    await expect(
      planner.dispatch(
        {
          type: 'placeCoursesInPeriod',
          courseIds: [courseId, secondCourseId],
          periodId: 'period-2' as never,
        },
        { expectedRevision: initialRevision },
      ),
    ).resolves.toEqual({ ok: true, value: undefined })

    const snapshot = await planner.getSnapshot()
    expect(snapshot.ok && snapshot.value.plan.periods[0]?.items).toEqual([])
    expect(snapshot.ok && snapshot.value.plan.periods[1]?.items).toEqual([
      { type: 'course', courseId },
      { type: 'course', courseId: secondCourseId },
    ])
    expect(snapshot.ok && snapshot.value.plan.unallocatedCourseIds).toEqual([])
  })

  it('places multiple courses into unallocated atomically', async () => {
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState: {
        ...initialState,
        plan: {
          periods: [
            {
              id: 'period-1' as never,
              items: [{ type: 'course', courseId }],
            },
            {
              id: 'period-2' as never,
              items: [{ type: 'course', courseId: secondCourseId }],
            },
          ],
          unallocatedCourseIds: [],
        },
      },
    })

    await expect(
      planner.dispatch(
        {
          type: 'placeCoursesInUnallocated',
          courseIds: [courseId, secondCourseId],
        },
        { expectedRevision: initialRevision },
      ),
    ).resolves.toEqual({ ok: true, value: undefined })

    const snapshot = await planner.getSnapshot()
    expect(snapshot.ok && snapshot.value.plan.periods[0]?.items).toEqual([])
    expect(snapshot.ok && snapshot.value.plan.periods[1]?.items).toEqual([])
    expect(snapshot.ok && snapshot.value.plan.unallocatedCourseIds).toEqual([
      courseId,
      secondCourseId,
    ])
  })

  it('imports history across periods before and after the current plan', async () => {
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState: {
        ...initialState,
        plan: {
          planningStart: {
            year: 2026,
            semester: 1,
            semesterNumber: 3,
          },
          periods: [
            { id: 'period-1' as never, items: [] },
            { id: 'period-2' as never, items: [] },
          ],
        },
      },
    })

    await expect(
      planner.dispatch(
        {
          type: 'importStudentHistory',
          courses: [
            {
              courseId,
              status: 'completed',
              period: { year: 2025, semester: 2 },
            },
            {
              courseId: secondCourseId,
              status: 'inProgress',
              period: { year: 2027, semester: 1 },
            },
          ],
        },
        { expectedRevision: initialRevision },
      ),
    ).resolves.toEqual({ ok: true, value: undefined })

    const snapshot = await planner.getSnapshot()
    expect(snapshot.ok && snapshot.value.plan.planningStart).toEqual({
      year: 2025,
      semester: 2,
      semesterNumber: 2,
    })
    expect(snapshot.ok && snapshot.value.plan.periods).toHaveLength(4)
    expect(snapshot.ok && snapshot.value.plan.periods[0]?.items).toEqual([
      { type: 'course', courseId },
    ])
    expect(snapshot.ok && snapshot.value.plan.periods[3]?.items).toEqual([
      { type: 'course', courseId: secondCourseId },
    ])
    expect(
      snapshot.ok && snapshot.value.academicRecord.completedCourses,
    ).toEqual([{ courseId }])
  })

  it('preserves corrupt stored data and reports unexpected', async () => {
    const planner = createInMemoryCurriculumPlanner({
      staticDataSource: {
        load: () => Promise.resolve({ ok: true as const, value: staticData }),
      },
      initialState,
      store: {
        read: () => Promise.resolve({ version: 2 }),
        write: () => Promise.resolve(),
        clear: () => Promise.resolve(),
      },
    })

    await expect(planner.getSnapshot()).resolves.toEqual({
      ok: false,
      error: { code: 'unexpected', retryable: false },
    })
  })
})

it('refreshes academic data without replacing the editable curriculum state', async () => {
  const refreshed = {
    ...staticData,
    courses: staticData.courses.map((course) => ({
      ...course,
      name: `${course.name} atualizado`,
    })),
  }
  const load = vi
    .fn()
    .mockResolvedValueOnce({ ok: true, value: staticData })
    .mockResolvedValueOnce({ ok: true, value: refreshed })
  const planner = createInMemoryCurriculumPlanner({
    staticDataSource: { load },
    initialState,
  })
  const before = await planner.getSnapshot()
  const result = await planner.getStaticData({ refresh: true })
  expect(result).toEqual({ ok: true, value: refreshed })
  const after = await planner.getSnapshot()
  expect(before.ok && after.ok && after.value.plan).toEqual(
    before.ok && before.value.plan,
  )
  expect(load).toHaveBeenCalledTimes(2)
})

it('offers stable immutable reads while retaining detached default reads and source isolation', async () => {
  const original = structuredClone(staticData)
  const planner = createInMemoryCurriculumPlanner({
    initialState,
    staticDataSource: {
      load: () => Promise.resolve({ ok: true, value: original }),
    },
  })
  const first = await planner.getStaticData({ immutable: true })
  const second = await planner.getStaticData({ immutable: true })
  const detached = await planner.getStaticData()
  expect(first.ok && second.ok && first.value === second.value).toBe(true)
  if (!first.ok || !detached.ok) return
  expect(Object.isFrozen(first.value.courses[0])).toBe(true)
  expect(Reflect.set(first.value.courses[0], 'name', 'Forbidden')).toBe(false)
  expect(Reflect.set(detached.value.courses[0], 'name', 'Detached')).toBe(true)
  expect(Reflect.set(original.courses[0], 'name', 'Source changed')).toBe(true)
  expect(first.value.courses[0].name).toBe(staticData.courses[0].name)
  if (second.ok) Reflect.set(second, 'value', structuredClone(staticData))
  const third = await planner.getStaticData({ immutable: true })
  expect(third.ok && third.value).toBe(first.value)
  const refreshed = await planner.getStaticData({
    refresh: true,
    immutable: true,
  })
  expect(refreshed.ok && refreshed.value.courses[0].name).toBe('Source changed')
})

it('shares certified static data across planners without sharing editable state or cloning the catalog', async () => {
  const value = freezeCurriculumStaticData(structuredClone(staticData))
  const source = { load: () => Promise.resolve({ ok: true as const, value }) }
  const a = createInMemoryCurriculumPlanner({
    initialState,
    staticDataSource: source,
  })
  const b = createInMemoryCurriculumPlanner({
    initialState,
    staticDataSource: source,
  })
  const clone = vi.spyOn(globalThis, 'structuredClone')
  try {
    const first = await a.getStaticData({ immutable: true })
    const second = await b.getStaticData({ immutable: true, refresh: true })
    expect(first.ok && first.value).toBe(value)
    expect(second.ok && second.value).toBe(value)
    expect(clone).not.toHaveBeenCalled()
    const before = await b.getSnapshot()
    const current = await a.getSnapshot()
    if (!current.ok) throw new Error('Missing snapshot')
    await a.dispatch(
      { type: 'markCourseCompleted', courseId, studyPeriodId: 20 },
      { expectedRevision: current.value.revision },
    )
    expect(await b.getSnapshot()).toEqual(before)
  } finally {
    clone.mockRestore()
  }
})
