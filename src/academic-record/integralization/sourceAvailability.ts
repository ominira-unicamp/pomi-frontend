import type { IntegralizationResult } from '@pomi/academic-domain/integralization'
import type { IntegralizationProjection } from '@pomi/planner-domain/integralization'

export function withIntegralizationAvailability(
  projection: IntegralizationProjection,
  sources: {
    historyAvailable: boolean
    coverageAvailable: boolean
    extensionApplicable: boolean
  },
): IntegralizationProjection {
  if (sources.historyAvailable && sources.coverageAvailable) return projection
  const unavailableHistory = 'Histórico indisponível.'
  const incompleteCoverage =
    'Continências indisponíveis; somente aprovações diretas foram avaliadas.'
  function qualify(result: IntegralizationResult): IntegralizationResult {
    const reasons = [
      ...(!sources.historyAvailable ? [unavailableHistory] : []),
      ...(!sources.coverageAvailable ? [incompleteCoverage] : []),
    ]
    const cp = { ...result.cp, reasons: [...result.cp.reasons, ...reasons] }
    return {
      ...result,
      cp: !sources.historyAvailable
        ? { ...cp, value: null, status: 'unavailable' }
        : {
            ...cp,
            status: cp.status === 'calculated' ? 'incomplete' : cp.status,
          },
      cr: sources.historyAvailable
        ? result.cr
        : {
            ...result.cr,
            value: null,
            status: 'unavailable',
            reasons: [...result.cr.reasons, unavailableHistory],
          },
      cpex:
        sources.historyAvailable || !sources.extensionApplicable
          ? result.cpex
          : {
              ...result.cpex,
              value: null,
              status: 'unavailable',
              reasons: [...result.cpex.reasons, unavailableHistory],
            },
      issues: [...result.issues, ...reasons],
      complete: false,
    }
  }
  return {
    current: qualify(projection.current),
    enrollment: qualify(projection.enrollment),
    periods: projection.periods.map((period) => ({
      ...period,
      before: qualify(period.before),
      after: qualify(period.after),
    })),
  }
}
