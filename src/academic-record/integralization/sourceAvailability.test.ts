import { describe, expect, it } from 'vitest'
import { projectIntegralization } from '@pomi/planner-domain/integralization'
import { withIntegralizationAvailability } from './sourceAvailability'
import type { IntegralizationInput } from '@pomi/academic-domain/integralization'

const input: IntegralizationInput = {
  courses: [],
  blocks: { mandatory: [], electives: [] },
  totalCredits: 8,
  extensionHoursRequired: 60,
  extensionApplicable: true,
  completeSelection: true,
  occurrences: [],
  courseDetails: [],
}

describe('integralization source availability', () => {
  it('keeps missing history distinct from a supplied empty history', () => {
    const projection = projectIntegralization(input, [])
    expect(projection.current.cp.value).toBe(0)
    const missing = withIntegralizationAvailability(projection, {
      historyAvailable: false,
      coverageAvailable: true,
      extensionApplicable: true,
    })
    expect(missing.current.cp.value).toBeNull()
    expect(missing.current.cr.value).toBeNull()
    expect(missing.current.cpex.value).toBeNull()
    expect(missing.enrollment.cp.status).toBe('unavailable')
    expect(missing.current.complete).toBe(false)
    expect(projection.current.cp.value).toBe(0)
  })

  it('retains the computed reference when both sources are available', () => {
    const projection = projectIntegralization(input, [])
    expect(
      withIntegralizationAvailability(projection, {
        historyAvailable: true,
        coverageAvailable: true,
        extensionApplicable: true,
      }),
    ).toBe(projection)
  })

  it('preserves arithmetic but qualifies an incomplete coverage source', () => {
    const projection = projectIntegralization(input, [])
    const qualified = withIntegralizationAvailability(projection, {
      historyAvailable: true,
      coverageAvailable: false,
      extensionApplicable: true,
    })
    expect(qualified.current.cp.value).toBe(projection.current.cp.value)
    expect(qualified.current.cp.status).toBe('incomplete')
    expect(qualified.current.cr).toBe(projection.current.cr)
    expect(qualified.current.complete).toBe(false)
  })
})
