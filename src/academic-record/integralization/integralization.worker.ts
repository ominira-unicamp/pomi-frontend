import { projectIntegralization } from '@pomi/planner-domain/integralization'
import type { SimulationPeriod } from '@pomi/planner-domain/integralization'
import type { IntegralizationInput } from '@/academic-record/integralization/model'

self.onmessage = (
  event: MessageEvent<{
    input: IntegralizationInput
    periods: ReadonlyArray<SimulationPeriod>
    replaceEnrollmentPeriod?: SimulationPeriod['period']
  }>,
) => {
  try {
    self.postMessage({
      result: projectIntegralization(
        event.data.input,
        event.data.periods,
        event.data.replaceEnrollmentPeriod,
      ),
    })
  } catch {
    self.postMessage({
      error: 'Não foi possível avaliar este cenário de integralização.',
    })
  }
}
