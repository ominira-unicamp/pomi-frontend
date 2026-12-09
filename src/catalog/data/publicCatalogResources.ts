import type {
  CatalogCourse,
  listCatalogProgramsInput,
} from '@ominira/pomi-sdk/generated/data'
import type { PublicLoadOptions } from '@/lib/publicResourceCache'
import { readPublicDataRevision } from '@/lib/publicDataRevisions'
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
  (options?.context?.resources ?? publicResources).load(
    {
      origin: dataApiUrl,
      name: 'courses',
      ...{
        revision: (force: boolean) =>
          (
            options?.context?.revisions.readPublicDataRevision ??
            readPublicDataRevision
          )('courses', undefined, force),
      },
      load: (signal) =>
        pomiSdk.data.courses.listAll({ page: 1, pageSize: 1000 }, { signal }),
    },
    options,
  )

export const loadPublicStudyPeriods = (options?: PublicLoadOptions) =>
  (options?.context?.resources ?? publicResources).load(
    {
      origin: dataApiUrl,
      name: 'study-periods',
      lifetime: periods,
      load: (signal) => pomiSdk.data.studyPeriods.listAll({}, { signal }),
    },
    options,
  )

export const loadPublicCatalogs = (options?: PublicLoadOptions) =>
  (options?.context?.resources ?? publicResources).load(
    {
      origin: dataApiUrl,
      name: 'catalogs',
      lifetime: stable,
      load: (signal) => pomiSdk.data.catalogs.listAll({}, { signal }),
    },
    options,
  )

export const loadPublicUnits = (options?: PublicLoadOptions) =>
  (options?.context?.resources ?? publicResources).load(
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
  (options?.context?.resources ?? publicResources).load(
    {
      origin: dataApiUrl,
      name: 'catalog-programs',
      ...{
        revision: () =>
          (
            options?.context?.revisions.readPublicDataRevision ??
            readPublicDataRevision
          )(
            'catalog-programs',
            typeof filter.catalogId === 'number' ? filter.catalogId : undefined,
            true,
          ),
      },
      parameters: filter,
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
  courseId?: number,
  includeInactive = false,
) =>
  (options?.context?.resources ?? publicResources).load(
    {
      origin: dataApiUrl,
      name: 'classes',
      parameters: {
        ...(includeInactive ? { includeInactive } : {}),
        studyPeriodId,
        ...(courseId === undefined ? {} : { courseId }),
      },
      ...{
        revision: (force: boolean) =>
          (
            options?.context?.revisions.readPublicDataRevision ??
            readPublicDataRevision
          )('classes', studyPeriodId, force),
      },
      load: (signal) =>
        pomiSdk.data.classes.listAll(
          {
            ...(includeInactive ? { includeInactive } : {}),
            page: 1,
            pageSize: 1000,
            filter: {
              studyPeriodId,
              ...(courseId === undefined ? {} : { courseId }),
            },
          },
          { signal },
        ),
    },
    options,
  )

export const loadPublicMeetings = (
  studyPeriodId: number,
  options?: PublicLoadOptions,
) =>
  (options?.context?.resources ?? publicResources).load(
    {
      origin: dataApiUrl,
      name: 'class-schedules',
      ...{
        revision: (force: boolean) =>
          (
            options?.context?.revisions.readPublicDataRevision ??
            readPublicDataRevision
          )('class-schedules', studyPeriodId, force),
      },
      parameters: { studyPeriodId },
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
  (options?.context?.resources ?? publicResources).load(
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
  if (ids && !options?.force && !options?.context) {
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
    if (complete?.data && !complete.isInvalidated && true) {
      const all = await loadPublicCatalogCourses(catalogId, undefined, options)
      const included = new Set(ids)
      return all.filter((course) => included.has(course.courseId))
    }
  }
  return publicResources.load(
    {
      origin: dataApiUrl,
      name: 'catalog-courses',
      ...{
        revision: () =>
          (
            options?.context?.revisions.readPublicDataRevision ??
            readPublicDataRevision
          )('catalog-courses', catalogId, true),
      },
      parameters: { catalogId, ...(ids ? { courseIds: ids } : {}) },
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
  (options?.context?.resources ?? publicResources).load(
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
  if (state?.data === undefined) return undefined
  return {
    value: state.data,
    updatedAt: publicResources.getAcquiredAt(resource) ?? state.dataUpdatedAt,
  }
}

export const loadPublicProgram = async (
  id: number,
  options?: PublicLoadOptions,
) => {
  if (options?.signal?.aborted)
    return Promise.reject(new DOMException('Aborted', 'AbortError'))
  return publicResources.load(
    {
      origin: dataApiUrl,
      name: 'catalog-program',
      ...{
        revision: () =>
          (
            options?.context?.revisions.readPublicDataRevision ??
            readPublicDataRevision
          )('catalog-programs', undefined, true),
      },
      parameters: { id },
      load: (signal) => pomiSdk.data.catalogPrograms.get(id, { signal }),
    },
    options,
  )
}
