import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  exportPreferencesKey,
  readExportPreferences,
  resolveExportOptions,
} from './semesterExportPreferences'

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})
describe('PNG preferences', () => {
  it('starts with schedule, high quality, no personal name or extended legend', () => {
    const options = resolveExportOptions(readExportPreferences())
    expect(options.model).toBe('schedule')
    expect(options.quality).toBe(2)
    expect(options.legend).toBe(false)
    expect(options.includeName).toBe(false)
    expect(options.compact).toBe(false)
  })
  it('uses model defaults while preserving explicit overrides across models', () => {
    const complete = resolveExportOptions({ model: 'complete', overrides: {} })
    expect(
      complete.legend && complete.professors && complete.conflictDetails,
    ).toBe(true)
    const custom = resolveExportOptions({
      model: 'complete',
      overrides: { legend: false, rooms: false },
    })
    expect(custom.legend).toBe(false)
    expect(custom.rooms).toBe(false)
    const agenda = resolveExportOptions({
      model: 'agenda',
      overrides: { rooms: false },
    })
    expect(agenda.legend).toBe(false)
    expect(agenda.rooms).toBe(false)
  })
  it('rejects corrupt or unknown values and ignores academic data in storage', () => {
    localStorage.setItem(exportPreferencesKey, '{bad')
    expect(readExportPreferences()).toEqual({
      model: 'schedule',
      overrides: {},
    })
    localStorage.setItem(
      exportPreferencesKey,
      JSON.stringify({
        model: 'complete',
        theme: 'purple',
        overrides: {
          quality: 99,
          rooms: 'yes',
          includeName: true,
          model: 'agenda',
          aspect: 'broken',
          classes: [1],
        },
      }),
    )
    expect(readExportPreferences()).toEqual({
      model: 'complete',
      overrides: { includeName: true },
      theme: undefined,
    })
  })
  it('continues when browser storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(readExportPreferences().model).toBe('schedule')
  })
})
