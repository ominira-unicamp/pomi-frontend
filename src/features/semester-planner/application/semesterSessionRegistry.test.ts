import { describe, expect, it, vi } from 'vitest'
import { emptyGuide } from '@pomi/planner-domain/semester'
import { createSemesterPlanningSession } from './semesterPlanningSession'
import { createSemesterSessionRegistry } from './semesterSessionRegistry'

const data = { courses: [], studyPeriods: [], classes: [], meetings: [] }
const document = {
  name: 'Original',
  studyPeriodId: 1,
  curriculumId: null,
  classIds: [],
  guide: emptyGuide(),
}

describe('semester session registry', () => {
  it('retains independent pending edits and retries every failed session', async () => {
    const registry = createSemesterSessionRegistry()
    const firstSave = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation((value) => Promise.resolve(value))
    const secondSave = vi
      .fn()
      .mockImplementation((value) => Promise.resolve(value))
    const first = registry.getOrCreate(1, 1, () =>
      createSemesterPlanningSession({ data, document, save: firstSave }),
    )
    const second = registry.getOrCreate(2, 1, () =>
      createSemesterPlanningSession({ data, document, save: secondSave }),
    )
    await first.dispatch({ type: 'rename', name: 'Primeiro' })
    await vi.waitFor(() => expect(first.getState().saveStatus).toBe('error'))
    await second.dispatch({ type: 'rename', name: 'Segundo' })
    expect(registry.hasPending()).toBe(true)
    expect(await registry.flushAll()).toBe(true)
    expect(first.getState().confirmed.name).toBe('Primeiro')
    expect(second.getState().confirmed.name).toBe('Segundo')
    expect(registry.hasPending()).toBe(false)
    expect(
      registry.getOrCreate(1, 1, () => {
        throw new Error('duplicate')
      }),
    ).toBe(first)
  })
  it('does not drop pending commands before they have run', async () => {
    const registry = createSemesterSessionRegistry()
    const session = registry.getOrCreate(1, 1, () =>
      createSemesterPlanningSession({
        data,
        document,
        save: (value) => Promise.resolve(value),
      }),
    )
    const operation = session.dispatch({ type: 'rename', name: 'Pendente' })
    expect(registry.hasPending()).toBe(true)
    await operation
    expect(await registry.flushAll()).toBe(true)
  })
})
