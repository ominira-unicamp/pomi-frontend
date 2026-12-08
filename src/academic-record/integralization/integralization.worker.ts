import { projectIntegralization } from '@pomi/planner-domain/integralization'
import type {
  IntegralizationInput,
  SimulationPeriod,
} from '@pomi/planner-domain/integralization'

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
