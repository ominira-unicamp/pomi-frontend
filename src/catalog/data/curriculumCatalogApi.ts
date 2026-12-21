import type { listCatalogProgramsInput } from '@ominira/pomi-sdk/generated/data'
import type { PublicLoadOptions } from '@/lib/publicResourceCache'
import type { CurriculumPlannerStaticDataSource } from '@/integrations/planning/contracts'
import {
  createApiCurriculumPlannerStaticDataSource as createSource,
  loadStaticData,
} from '@/catalog/data/curriculumPlannerApi'

const source: CurriculumPlannerStaticDataSource = createSource()

export function createCurriculumCatalogDataSource(): CurriculumPlannerStaticDataSource {
  return source
}

export function loadCurriculumCatalog(
  options?: PublicLoadOptions,
  filter?: listCatalogProgramsInput['filter'],
  includeCourses = true,
) {
  return loadStaticData(options, filter, includeCourses)
}

export function loadProgramOptions(
  filter?: listCatalogProgramsInput['filter'],
  options?: PublicLoadOptions,
  programId?: number,
) {
  return loadStaticData(options, filter, false, programId)
}
