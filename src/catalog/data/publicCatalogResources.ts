import type {
  CatalogCourse,
  listCatalogProgramsInput,
} from '@ominira/pomi-sdk/generated/data'
import type { PublicLoadOptions } from '@/lib/publicResourceCache'
import { appApiUrl, dataApiUrl, pomiSdk } from '@/api/client'
import {
  publicDataLifetime,
  publicResourceClient,
  publicResources,
} from '@/lib/publicResourceCache'

const stable = publicDataLifetime.stable
const periods = publicDataLifetime.periods
const offers = publicDataLifetime.offers

export const loadPublicCourses = (options?: PublicLoadOptions) =>
  publicResources.load(
    {
      origin: dataApiUrl,
      name: 'courses',
      lifetime: stable,
      load: (signal) =>
        pomiSdk.data.courses.listAll({ page: 1, pageSize: 1000 }, { signal }),
    },
    options,
  )

export const loadPublicStudyPeriods = (options?: PublicLoadOptions) =>
  publicResources.load(
    {
      origin: dataApiUrl,
      name: 'study-periods',
      lifetime: periods,
      load: (signal) => pomiSdk.data.studyPeriods.listAll({}, { signal }),
    },
    options,
  )

export const loadPublicCatalogs = (options?: PublicLoadOptions) =>
  publicResources.load(
    {
      origin: dataApiUrl,
      name: 'catalogs',
      lifetime: stable,
      load: (signal) => pomiSdk.data.catalogs.listAll({}, { signal }),
    },
    options,
  )

export const loadPublicUnits = (options?: PublicLoadOptions) =>
  publicResources.load(
    {
      origin: dataApiUrl,
      name: 'units',
      lifetime: stable,
      load: (signal) => pomiSdk.data.units.listAll({}, { signal }),
    },
    options,
  )

export const loadPublicPrograms = (
  filter: listCatalogProgramsInput['filter'] = {},
  options?: PublicLoadOptions,
) =>
  publicResources.load(
    {
      origin: dataApiUrl,
      name: 'catalog-programs',
      parameters: filter,
      lifetime: stable,
      load: (signal) =>
        pomiSdk.data.catalogPrograms.listAll(
          { filter, page: 1, pageSize: 100 },
          { signal },
        ),
    },
    options,
  )

export const loadPublicClasses = (
  studyPeriodId: number,
  options?: PublicLoadOptions,
) =>
  publicResources.load(
    {
      origin: dataApiUrl,
      name: 'classes',
      parameters: { studyPeriodId },
      lifetime: offers,
      load: (signal) =>
        pomiSdk.data.classes.listAll(
          { page: 1, pageSize: 1000, filter: { studyPeriodId } },
          { signal },
        ),
    },
    options,
  )

export const loadPublicMeetings = (
  studyPeriodId: number,
  options?: PublicLoadOptions,
) =>
  publicResources.load(
    {
      origin: dataApiUrl,
      name: 'class-schedules',
      parameters: { studyPeriodId },
      lifetime: offers,
      load: (signal) =>
        pomiSdk.data.classSchedules.listAll(
          {
            page: 1,
            pageSize: 1000,
            filter: { studyPeriod: { id: studyPeriodId } },
          },
          { signal },
        ),
    },
    options,
  )

export const loadPublicProfessorSummaries = (options?: PublicLoadOptions) =>
  publicResources.load(
    {
      origin: appApiUrl,
      name: 'professor-summaries',
      lifetime: offers,
      load: (signal) =>
        pomiSdk.app.evaluationSummaries.listByProfessorAll(
          { page: 1, pageSize: 100 },
          { signal },
        ),
    },
    options,
  )

export async function loadPublicCatalogCourses(
  catalogId: number,
  courseIds?: ReadonlyArray<number>,
  options?: PublicLoadOptions,
): Promise<Array<CatalogCourse>> {
  const ids = courseIds && [...new Set(courseIds)].sort((a, b) => a - b)
  if (ids?.length === 0) return []
  if (ids && ids.length > 100) {
    const result: Array<CatalogCourse> = []
    for (let offset = 0; offset < ids.length; offset += 100) {
      result.push(
        ...(await loadPublicCatalogCourses(
          catalogId,
          ids.slice(offset, offset + 100),
          options,
        )),
      )
    }
    return result
  }
  if (ids && !options?.force) {
    await readPersistedPublicResource<Array<CatalogCourse>>('catalog-courses', {
      catalogId,
    })
    const complete = publicResourceClient.getQueryState<Array<CatalogCourse>>([
      'public',
      'resource-v2',
      dataApiUrl,
      'catalog-courses',
      { catalogId },
    ])
    if (complete?.fetchStatus === 'fetching') {
      const all = await loadPublicCatalogCourses(catalogId, undefined, options)
      const included = new Set(ids)
      return all.filter((course) => included.has(course.courseId))
    }
    if (
      complete?.data &&
      !complete.isInvalidated &&
      complete.dataUpdatedAt + stable > Date.now()
    ) {
      const included = new Set(ids)
      return complete.data.filter((course) => included.has(course.courseId))
    }
  }
  return publicResources.load(
    {
      origin: dataApiUrl,
      name: 'catalog-courses',
      parameters: { catalogId, ...(ids ? { courseIds: ids } : {}) },
      lifetime: stable,
      load: (signal) =>
        pomiSdk.data.catalogCourses.listAll(
          {
            page: 1,
            pageSize: 1000,
            filter: { catalogId, ...(ids ? { courseId: { in: ids } } : {}) },
          },
          { signal },
        ),
    },
    options,
  )
}

export const loadPublicSuggestions = (
  catalogProgramId: number,
  options?: PublicLoadOptions,
) =>
  publicResources.load(
    {
      origin: dataApiUrl,
      name: 'suggestions',
      parameters: { catalogProgramId },
      lifetime: stable,
      load: (signal) =>
        pomiSdk.data.curriculumSuggestions.listAll(
          { filter: { catalogProgramId } },
          { signal },
        ),
    },
    options,
  )

export async function readPersistedPublicResource<T>(
  name: string,
  parameters: unknown = {},
) {
  const resource = {
    origin: dataApiUrl,
    name,
    parameters,
    lifetime: stable,
    load: (): Promise<T> => Promise.reject(new Error('Read only')),
  }
  await publicResources.restore(resource)
  const state = publicResourceClient.getQueryState<T>(
    publicResources.key(resource),
  )
  return state?.data === undefined
    ? undefined
    : { value: state.data, updatedAt: state.dataUpdatedAt }
}

export const loadPublicProgram = (id: number, options?: PublicLoadOptions) => {
  if (options?.signal?.aborted)
    return Promise.reject(new DOMException('Aborted', 'AbortError'))
  if (!options?.force) {
    const collections = publicResourceClient.getQueryCache().findAll({
      predicate: (query) =>
        query.queryKey[1] === 'resource-v2' &&
        query.queryKey[2] === dataApiUrl &&
        query.queryKey[3] === 'catalog-programs',
    })
    for (const collection of collections) {
      if (
        collection.state.isInvalidated ||
        collection.state.dataUpdatedAt + stable <= Date.now()
      )
        continue
      const programs = collection.state.data as
        | Awaited<ReturnType<typeof pomiSdk.data.catalogPrograms.listAll>>
        | undefined
      const program = programs?.find((item) => item.id === id)
      if (program) return Promise.resolve(program)
    }
  }
  return publicResources.load(
    {
      origin: dataApiUrl,
      name: 'catalog-program',
      parameters: { id },
      lifetime: stable,
      load: (signal) => pomiSdk.data.catalogPrograms.get(id, { signal }),
    },
    options,
  )
}
