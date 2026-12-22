import { createPublicDataClient } from '@pomi/data-client'
import { appApiUrl, dataApiUrl, pomiSdk } from '@/api/client'
import { publicResources } from '@/lib/publicResourceCache'
import { readPublicDataRevision } from '@/lib/publicDataRevisions'

let data: ReturnType<typeof createPublicDataClient> | undefined
export function getPublicData() {
  return (data ??= createPublicDataClient({
    sdk: pomiSdk,
    dataApiUrl,
    appApiUrl,
    resources: publicResources,
    readPublicDataRevision,
  }))
}
export const loadPublicCourses: ReturnType<
  typeof createPublicDataClient
>['loadPublicCourses'] = (...args) => getPublicData().loadPublicCourses(...args)
export const loadPublicStudyPeriods: ReturnType<
  typeof createPublicDataClient
>['loadPublicStudyPeriods'] = (...args) =>
  getPublicData().loadPublicStudyPeriods(...args)
export const loadPublicCatalogs: ReturnType<
  typeof createPublicDataClient
>['loadPublicCatalogs'] = (...args) =>
  getPublicData().loadPublicCatalogs(...args)
export const loadPublicUnits: ReturnType<
  typeof createPublicDataClient
>['loadPublicUnits'] = (...args) => getPublicData().loadPublicUnits(...args)
export const loadPublicPrograms: ReturnType<
  typeof createPublicDataClient
>['loadPublicPrograms'] = (...args) =>
  getPublicData().loadPublicPrograms(...args)
export const loadPublicClasses: ReturnType<
  typeof createPublicDataClient
>['loadPublicClasses'] = (...args) => getPublicData().loadPublicClasses(...args)
export const loadPublicMeetings: ReturnType<
  typeof createPublicDataClient
>['loadPublicMeetings'] = (...args) =>
  getPublicData().loadPublicMeetings(...args)
export const loadPublicProfessorSummaries: ReturnType<
  typeof createPublicDataClient
>['loadPublicProfessorSummaries'] = (...args) =>
  getPublicData().loadPublicProfessorSummaries(...args)
export const loadPublicCatalogCourses: ReturnType<
  typeof createPublicDataClient
>['loadPublicCatalogCourses'] = (...args) =>
  getPublicData().loadPublicCatalogCourses(...args)
export const loadPublicSuggestions: ReturnType<
  typeof createPublicDataClient
>['loadPublicSuggestions'] = (...args) =>
  getPublicData().loadPublicSuggestions(...args)
export const loadPublicProgram: ReturnType<
  typeof createPublicDataClient
>['loadPublicProgram'] = (...args) => getPublicData().loadPublicProgram(...args)
export function readPersistedPublicResource<T>(
  name: string,
  parameters: unknown = {},
) {
  return getPublicData().readPersistedPublicResource<T>(name, parameters)
}
