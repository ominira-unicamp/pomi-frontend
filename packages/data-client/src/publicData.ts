import { hashKey } from '@tanstack/query-core'
import { ApiError } from '@ominira/pomi-sdk'
import { isCompatiblePublicStaticData } from './validation'
import { publicDataLifetime } from './resources'
import { courseByCode, courseById } from './courses'
import { schedulesForCourse, selectClasses } from './offerings'
import type { CoursesView } from './courses'
import type { PomiSdkClient } from '@ominira/pomi-sdk'
import type {
  CatalogCourse,
  Class,
  ClassSchedule,
  Course,
  listCatalogProgramsInput,
  listCoursesInput,
} from '@ominira/pomi-sdk/generated/data'
import type {
  PublicLoadOptions,
  Resource,
  createPublicResourceCache,
} from './resources'
import type { createPublicDataRevisions } from './revisions'

export function createPublicDataClient({
  sdk: pomiSdk,
  dataApiUrl,
  appApiUrl,
  resources,
  readPublicDataRevision,
}: {
  sdk: PomiSdkClient
  dataApiUrl: string
  appApiUrl: string
  resources: ReturnType<typeof createPublicResourceCache>
  readPublicDataRevision: ReturnType<
    typeof createPublicDataRevisions
  >['readPublicDataRevision']
}) {
  const reconciledRevisions = new WeakMap<object, string>()
  const cache = (options?: PublicLoadOptions) =>
    options?.context?.resources ?? resources
  function acquire<T>(resource: Resource<T>, options?: PublicLoadOptions) {
    const current = cache(options)
    return current.load(
      {
        ...resource,
        validate: (value) =>
          isCompatiblePublicStaticData(hashKey(current.key(resource)), value),
      },
      options,
    )
  }
  const revisions = (options?: PublicLoadOptions) =>
    options?.context?.revisions.readPublicDataRevision ?? readPublicDataRevision
  const catalogResource = (
    catalogId: number,
  ): Resource<Array<CatalogCourse>> => ({
    origin: dataApiUrl,
    name: 'catalog-courses',
    parameters: { catalogId },
    revision: (force) =>
      readPublicDataRevision('catalog-courses', catalogId, force),
    load: (signal) =>
      pomiSdk.data.catalogCourses.listAll(
        { page: 1, pageSize: 1000, filter: { catalogId } },
        { signal },
      ),
  })
  const stable = publicDataLifetime.stable
  const periods = publicDataLifetime.periods
  const offers = publicDataLifetime.offers

  const loadPublicCourses = (options?: PublicLoadOptions) =>
    acquire(
      {
        origin: dataApiUrl,
        name: 'courses',
        ...{
          revision: (force: boolean) =>
            revisions(options)('courses', undefined, force),
        },
        load: (signal) =>
          pomiSdk.data.courses.listAll({ page: 1, pageSize: 1000 }, { signal }),
      },
      options,
    )

  const loadPublicStudyPeriods = (options?: PublicLoadOptions) =>
    acquire(
      {
        origin: dataApiUrl,
        name: 'study-periods',
        lifetime: periods,
        load: (signal) => pomiSdk.data.studyPeriods.listAll({}, { signal }),
      },
      options,
    )

  const loadPublicCatalogs = (options?: PublicLoadOptions) =>
    acquire(
      {
        origin: dataApiUrl,
        name: 'catalogs',
        lifetime: stable,
        load: (signal) => pomiSdk.data.catalogs.listAll({}, { signal }),
      },
      options,
    )

  const loadPublicUnits = (options?: PublicLoadOptions) =>
    acquire(
      {
        origin: dataApiUrl,
        name: 'units',
        lifetime: stable,
        load: (signal) => pomiSdk.data.units.listAll({}, { signal }),
      },
      options,
    )

  const loadPublicPrograms = (
    filter: listCatalogProgramsInput['filter'] = {},
    options?: PublicLoadOptions,
  ) =>
    acquire(
      {
        origin: dataApiUrl,
        name: 'catalog-programs',
        ...{
          revision: () =>
            revisions(options)(
              'catalog-programs',
              typeof filter.catalogId === 'number'
                ? filter.catalogId
                : undefined,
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

  const acquireClasses = (
    studyPeriodId: number,
    options?: PublicLoadOptions,
    courseId?: number,
    includeInactive = false,
  ) =>
    acquire(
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
            revisions(options)('classes', studyPeriodId, force),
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

  async function loadPublicClasses(
    studyPeriodId: number,
    options?: PublicLoadOptions,
    courseId?: number,
    includeInactive = false,
  ) {
    options?.signal?.throwIfAborted()
    if (!options?.force) {
      for (const allActivities of [true, false]) {
        if (includeInactive && !allActivities) continue
        if (courseId === undefined && allActivities === includeInactive)
          continue
        const descriptor: Resource<Array<Class>> = {
          origin: dataApiUrl,
          name: 'classes',
          parameters: {
            studyPeriodId,
            ...(allActivities ? { includeInactive: true } : {}),
          },
          revision: (force) =>
            revisions(options)('classes', studyPeriodId, force),
          load: () => Promise.reject(new Error('Read only')),
        }
        const complete = cache(options).peek(descriptor)
        if (!complete || complete.invalidated) continue
        const revision = await revisions(options)(
          'classes',
          studyPeriodId,
          false,
        )
        options?.signal?.throwIfAborted()
        if (complete.revision === revision)
          return selectClasses(complete.value, courseId, includeInactive)
      }
    }
    return acquireClasses(studyPeriodId, options, courseId, includeInactive)
  }

  const loadPublicMeetings = (
    studyPeriodId: number,
    options?: PublicLoadOptions,
  ) =>
    acquire(
      {
        origin: dataApiUrl,
        name: 'class-schedules',
        ...{
          revision: (force: boolean) =>
            revisions(options)('class-schedules', studyPeriodId, force),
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

  async function loadCourseSchedules(
    courseId: number,
    studyPeriodId: number,
    options?: PublicLoadOptions,
  ) {
    options?.signal?.throwIfAborted()
    const current = cache(options)
    const full: Resource<Array<ClassSchedule>> = {
      origin: dataApiUrl,
      name: 'class-schedules',
      parameters: { studyPeriodId },
      revision: (force) =>
        revisions(options)('class-schedules', studyPeriodId, force),
      load: () => Promise.reject(new Error('Read only')),
    }
    const complete = current.peek(full)
    if (
      !options?.force &&
      complete &&
      !complete.invalidated &&
      complete.revision ===
        (await revisions(options)('class-schedules', studyPeriodId, false))
    ) {
      options?.signal?.throwIfAborted()
      return schedulesForCourse(complete.value, courseId)
    }
    return acquire(
      {
        ...full,
        parameters: { courseId, studyPeriodId },
        load: (signal) =>
          pomiSdk.data.classSchedules.listAll(
            {
              page: 1,
              pageSize: 100,
              filter: {
                course: { id: courseId },
                studyPeriod: { id: studyPeriodId },
              },
            },
            { signal },
          ),
      },
      options,
    )
  }

  const loadPublicProfessorSummaries = (options?: PublicLoadOptions) =>
    acquire(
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

  async function loadPublicCatalogCourses(
    catalogId: number,
    courseIds?: ReadonlyArray<number>,
    options?: PublicLoadOptions,
  ): Promise<Array<CatalogCourse>> {
    options?.signal?.throwIfAborted()
    const ids = courseIds && [...new Set(courseIds)].sort((a, b) => a - b)
    if (ids?.length === 0) return []
    if (ids && !options?.force) {
      const complete = cache(options).peek(catalogResource(catalogId))
      if (complete && !complete.invalidated) {
        const revision = await revisions(options)(
          'catalog-courses',
          catalogId,
          false,
        )
        options?.signal?.throwIfAborted()
        if (complete.revision === revision) {
          const included = new Set(ids)
          return complete.value.filter((course) =>
            included.has(course.courseId),
          )
        }
      }
    }
    if (ids && ids.length > 100) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const before = await revisions(options)(
          'catalog-courses',
          catalogId,
          false,
        )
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
        const after = await revisions(options)(
          'catalog-courses',
          catalogId,
          true,
        )
        options?.signal?.throwIfAborted()
        if (before === after) return result
      }
      throw new Error(
        'Os dados do catálogo mudaram durante o carregamento. Tente novamente.',
      )
    }
    return acquire(
      {
        origin: dataApiUrl,
        name: 'catalog-courses',
        ...{
          revision: () =>
            revisions(options)('catalog-courses', catalogId, true),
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

  const loadPublicSuggestions = (
    catalogProgramId: number,
    options?: PublicLoadOptions,
  ) =>
    acquire(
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

  async function readPersistedPublicResource<T>(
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
    await resources.restore(resource)
    const snapshot = resources.peek(resource)
    return snapshot && { value: snapshot.value, updatedAt: snapshot.acquiredAt }
  }

  const loadPublicProgram = async (id: number, options?: PublicLoadOptions) => {
    if (options?.signal?.aborted)
      return Promise.reject(new DOMException('Aborted', 'AbortError'))
    return acquire(
      {
        origin: dataApiUrl,
        name: 'catalog-program',
        ...{
          revision: () =>
            revisions(options)('catalog-programs', undefined, true),
        },
        parameters: { id },
        load: (signal) => pomiSdk.data.catalogPrograms.get(id, { signal }),
      },
      options,
    )
  }

  function listCourses(input: listCoursesInput, options?: PublicLoadOptions) {
    return acquire(
      {
        origin: dataApiUrl,
        name: 'course-search',
        parameters: input,
        lifetime: offers,
        load: (signal) => pomiSdk.data.courses.list(input, { signal }),
      },
      options,
    )
  }
  function listCoursesInCatalog(
    catalogYear: number,
    options?: PublicLoadOptions,
  ) {
    return acquire(
      {
        origin: dataApiUrl,
        name: 'courses-in-catalog',
        parameters: { catalogYear },
        revision: (force) =>
          revisions(options)('catalog-courses', undefined, force),
        load: (signal) =>
          pomiSdk.data.courses.listAll(
            { page: 1, pageSize: 1000, filter: { catalogYear } },
            { signal },
          ),
      },
      options,
    )
  }
  function listCourseCatalogs(courseId: number, options?: PublicLoadOptions) {
    return acquire(
      {
        origin: dataApiUrl,
        name: 'catalog-courses',
        parameters: { courseId },
        revision: (force) =>
          revisions(options)('catalog-courses', undefined, force),
        load: (signal) =>
          pomiSdk.data.catalogCourses.listAll(
            { page: 1, pageSize: 100, filter: { courseId } },
            { signal },
          ),
      },
      options,
    )
  }

  function loadCourseOfferings(courseId: number, options?: PublicLoadOptions) {
    return acquire(
      {
        origin: dataApiUrl,
        name: 'classes',
        parameters: { courseId },
        lifetime: offers,
        load: (signal) =>
          pomiSdk.data.classes.listAll(
            { page: 1, pageSize: 1000, filter: { courseId } },
            { signal },
          ),
      },
      options,
    )
  }
  function loadCourseOfferingSchedules(
    courseId: number,
    options?: PublicLoadOptions,
  ) {
    return acquire(
      {
        origin: dataApiUrl,
        name: 'class-schedules',
        parameters: { courseId },
        lifetime: offers,
        load: (signal) =>
          pomiSdk.data.classSchedules.listAll(
            { page: 1, pageSize: 1000, filter: { course: { id: courseId } } },
            { signal },
          ),
      },
      options,
    )
  }

  function getCourseEvaluationForStudyPeriod(
    courseId: number,
    year: number,
    options?: PublicLoadOptions,
  ) {
    return acquire(
      {
        origin: dataApiUrl,
        name: 'catalog-course-evaluation',
        parameters: { courseId, year },
        revision: (force) =>
          revisions(options)('catalog-courses', undefined, force),
        load: async (signal) => {
          const page = await pomiSdk.data.catalogCourses.list(
            { page: 1, pageSize: 1, filter: { courseId, catalogYear: year } },
            { signal },
          )
          const entry = page.data.at(0)
          if (!entry) return null
          const evaluation: unknown = entry.evaluation
          if (typeof evaluation !== 'string')
            throw new Error(
              'Resposta incompatível com a representação solicitada.',
            )
          return entry.evaluation
        },
      },
      options,
    )
  }

  function getOffersAcquiredAt(
    studyPeriodId?: number,
    options?: PublicLoadOptions,
  ) {
    const descriptor = (
      name: string,
      parameters: unknown,
    ): Resource<unknown> => ({
      origin: dataApiUrl,
      name,
      parameters,
      lifetime: offers,
      load: () => Promise.reject(new Error('Read only')),
    })
    const current = cache(options)
    if (studyPeriodId === undefined)
      return current.peek(descriptor('study-periods', {}))?.acquiredAt
    const classes = current.peek(
      descriptor('classes', { studyPeriodId, includeInactive: true }),
    )
    const schedules = current.peek(
      descriptor('class-schedules', { studyPeriodId }),
    )
    return classes && schedules
      ? Math.min(classes.acquiredAt, schedules.acquiredAt)
      : undefined
  }

  const coursesResource = (
    options?: PublicLoadOptions,
  ): Resource<Array<Course>> => ({
    origin: dataApiUrl,
    name: 'courses',
    revision: (force) => revisions(options)('courses', undefined, force),
    load: (signal) =>
      pomiSdk.data.courses.listAll({ page: 1, pageSize: 1000 }, { signal }),
  })
  function coursesView(options?: PublicLoadOptions): CoursesView | undefined {
    const snapshot = cache(options).peek(coursesResource(options))
    if (!snapshot || snapshot.invalidated || snapshot.revision === undefined)
      return undefined
    return {
      value: snapshot.value,
      source: {
        origin: dataApiUrl,
        representationVersion: '1',
        scope: 'all',
        revision: snapshot.revision,
        acquiredAt: snapshot.acquiredAt,
        validatedAt: snapshot.validatedAt,
      },
    }
  }
  async function adoptCourses(view: unknown, options?: PublicLoadOptions) {
    options?.signal?.throwIfAborted()
    if (typeof view !== 'object' || view === null) return
    const source: unknown = Reflect.get(view, 'source')
    const value: unknown = Reflect.get(view, 'value')
    if (typeof source !== 'object' || source === null) return
    const origin: unknown = Reflect.get(source, 'origin')
    const representation: unknown = Reflect.get(source, 'representationVersion')
    const scope: unknown = Reflect.get(source, 'scope')
    const revision: unknown = Reflect.get(source, 'revision')
    const acquiredAt: unknown = Reflect.get(source, 'acquiredAt')
    if (
      origin !== dataApiUrl ||
      representation !== '1' ||
      scope !== 'all' ||
      typeof revision !== 'string' ||
      typeof acquiredAt !== 'number'
    )
      return
    let currentRevision = await revisions(options)('courses', undefined, false)
    if (
      currentRevision !== revision &&
      reconciledRevisions.get(view) !== currentRevision
    ) {
      currentRevision = await revisions(options)('courses', undefined, true)
      reconciledRevisions.set(view, currentRevision)
    }
    options?.signal?.throwIfAborted()
    if (revision !== currentRevision) return
    const current = cache(options)
    const descriptor = coursesResource(options)
    current.adopt(
      {
        ...descriptor,
        validate: (candidate) =>
          isCompatiblePublicStaticData(
            hashKey(current.key(descriptor)),
            candidate,
          ),
      },
      {
        value: value as Array<Course>,
        revision,
        acquiredAt,
        validatedAt: Date.now(),
      },
      { replace: true },
    )
  }
  async function getCourseByCode(code: string, options?: PublicLoadOptions) {
    const normalized = code.trim().toUpperCase()
    return lookupCourse({ code: normalized }, options)
  }
  async function getCourse(id: number, options?: PublicLoadOptions) {
    return lookupCourse({ id }, options)
  }
  async function lookupCourse(
    query: { code: string } | { id: number },
    options?: PublicLoadOptions,
  ): Promise<Course | null> {
    options?.signal?.throwIfAborted()
    const current = cache(options)
    const complete = current.peek(coursesResource(options))
    if (!options?.force && complete && !complete.invalidated) {
      const revision = await revisions(options)('courses', undefined, false)
      options?.signal?.throwIfAborted()
      if (complete.revision === revision)
        return 'code' in query
          ? courseByCode(complete.value, query.code)
          : courseById(complete.value, query.id)
    }
    const found = await acquire(
      {
        origin: dataApiUrl,
        name: 'courses',
        parameters: query,
        revision: (force) => revisions(options)('courses', undefined, force),
        load: async (signal) => {
          if ('code' in query)
            return pomiSdk.data.courses.listAll(
              { page: 1, pageSize: 100, filter: { code: query.code } },
              { signal },
            )
          try {
            return [await pomiSdk.data.courses.get(query.id, { signal })]
          } catch (error) {
            if (error instanceof ApiError && error.status === 404) return []
            throw error
          }
        },
      },
      options,
    )
    return 'code' in query
      ? courseByCode(found, query.code)
      : courseById(found, query.id)
  }

  return {
    loadCourseOfferings,
    loadCourseOfferingSchedules,
    coursesView,
    adoptCourses,
    getCourseEvaluationForStudyPeriod,
    getOffersAcquiredAt,
    loadPublicCourses,
    loadPublicStudyPeriods,
    loadPublicCatalogs,
    loadPublicUnits,
    loadPublicPrograms,
    loadPublicClasses,
    loadPublicMeetings,
    loadPublicProfessorSummaries,
    loadPublicCatalogCourses,
    loadPublicSuggestions,
    loadPublicProgram,
    readPersistedPublicResource,
    getCourseByCode,
    getCourse,
    loadCourseSchedules,
    listCourseCatalogs,
    listCoursesInCatalog,
    listCourses,
  }
}
