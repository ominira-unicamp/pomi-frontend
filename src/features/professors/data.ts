import type { QueryClient } from '@tanstack/react-query'
import type {
  Class,
  ClassSchedule,
  Course,
  Professor,
  ProfessorDataPortalProfileSummary,
  StudyPeriod,
} from '@ominira/pomi-sdk/generated/data'
import { dataApiUrl, pomiSdk } from '@/api/client'
import {
  loadPublicStudyPeriods,
  readPersistedPublicResource,
} from '@/catalog/data/publicCatalogResources'
import { publicDataLifetime, publicResources } from '@/lib/publicResourceCache'

export const professorKeys = {
  all: ['public', 'professors'] as const,
  profiles: ['public', 'professor-profiles'] as const,
  identity: (id: number) => ['public', 'professor', id] as const,
  profile: (id: number) => ['public', 'professor-profile', id] as const,
  classes: (id: number) => ['public', 'professor-classes', id] as const,
  course: (id: number) => ['public', 'course-catalog', 'course', id] as const,
}

function cached<T>(
  client: QueryClient,
  key: ReadonlyArray<unknown>,
  lifetime: number,
) {
  const query = client.getQueryCache().find({ queryKey: key, exact: true })
  return query && !query.isStaleByTime(lifetime)
    ? (query.state.data as T | undefined)
    : undefined
}
function resource<T>(
  client: QueryClient,
  name: string,
  parameters: unknown,
  lifetime: number,
) {
  return cached<T>(
    client,
    ['public', 'resource-v2', dataApiUrl, name, parameters],
    lifetime,
  )
}
export const loadProfessors = (signal?: AbortSignal) =>
  publicResources.load(
    {
      origin: dataApiUrl,
      name: 'professors',
      lifetime: publicDataLifetime.stable,
      load: (requestSignal) =>
        pomiSdk.data.professors.listAll(
          { page: 1, pageSize: 100 },
          { signal: requestSignal },
        ),
    },
    { signal },
  )
export const loadProfessorProfiles = (signal?: AbortSignal) =>
  publicResources.load(
    {
      origin: dataApiUrl,
      name: 'professor-data-portal-profiles',
      lifetime: publicDataLifetime.stable,
      load: (requestSignal) =>
        pomiSdk.data.professorDataPortalProfiles.listAll(
          { page: 1, pageSize: 100 },
          { signal: requestSignal },
        ),
    },
    { signal },
  )
export async function loadProfessorIdentity(
  id: number,
  client: QueryClient,
  signal?: AbortSignal,
) {
  await readPersistedPublicResource('professors')
  const professors =
    cached<ReadonlyArray<Professor>>(
      client,
      professorKeys.all,
      publicDataLifetime.stable,
    ) ??
    resource<ReadonlyArray<Professor>>(
      client,
      'professors',
      {},
      publicDataLifetime.stable,
    )
  const found = professors?.find((professor) => professor.id === id)
  if (professors && !found)
    throw new Error('Professor não encontrado na coleção completa')
  return found ?? pomiSdk.data.professors.get(id, { signal })
}
export async function loadProfessorProfile(
  id: number,
  client: QueryClient,
  signal?: AbortSignal,
) {
  await readPersistedPublicResource('professor-data-portal-profiles')
  const all =
    cached<ReadonlyArray<ProfessorDataPortalProfileSummary>>(
      client,
      professorKeys.profiles,
      publicDataLifetime.stable,
    ) ??
    resource<ReadonlyArray<ProfessorDataPortalProfileSummary>>(
      client,
      'professor-data-portal-profiles',
      {},
      publicDataLifetime.stable,
    )
  const profiles = all
    ? all.filter((profile) => profile.professorId === id)
    : await pomiSdk.data.professorDataPortalProfiles.listAll(
        { page: 1, pageSize: 100, filter: { professorId: id } },
        { signal },
      )
  if (profiles.length > 1)
    throw new Error('Mais de um perfil institucional associado ao professor')
  return profiles[0]
    ? pomiSdk.data.professorDataPortalProfiles.get(profiles[0].id, { signal })
    : null
}
export async function loadProfessorClasses(
  id: number,
  client: QueryClient,
  signal?: AbortSignal,
) {
  await readPersistedPublicResource('classes', { professorId: id })
  const existing = resource<ReadonlyArray<Class>>(
    client,
    'classes',
    { professorId: id },
    publicDataLifetime.offers,
  )
  if (existing) return existing
  let periods: ReadonlyArray<StudyPeriod> | undefined
  try {
    periods = await loadPublicStudyPeriods({ signal })
  } catch {
    signal?.throwIfAborted()
  }
  const local: Array<Class> = []
  const missing: Array<number> = []
  for (const period of periods ?? []) {
    await readPersistedPublicResource('classes', { studyPeriodId: period.id })
    const classes = resource<ReadonlyArray<Class>>(
      client,
      'classes',
      { studyPeriodId: period.id },
      publicDataLifetime.offers,
    )
    if (classes)
      local.push(...classes.filter((item) => item.professorIds.includes(id)))
    else missing.push(period.id)
  }
  if (periods?.length && !missing.length) return local
  const acquired = await publicResources.load(
    {
      origin: dataApiUrl,
      name: 'classes',
      parameters: { professorId: id },
      lifetime: publicDataLifetime.offers,
      load: async (requestSignal) => {
        if (!periods?.length || missing.length === periods.length)
          return pomiSdk.data.classes.listAll(
            { page: 1, pageSize: 100, filter: { professorId: id } },
            { signal: requestSignal },
          )
        const items = [...local]
        for (let start = 0; start < missing.length; start += 100)
          items.push(
            ...(await pomiSdk.data.classes.listAll(
              {
                page: 1,
                pageSize: 100,
                filter: {
                  professorId: id,
                  studyPeriodId: { in: missing.slice(start, start + 100) },
                },
              },
              { signal: requestSignal },
            )),
          )
        return items
      },
    },
    { signal },
  )
  return [...new Map(acquired.map((item) => [item.id, item])).values()]
}
export async function loadProfessorCourses(
  items: ReadonlyArray<Class>,
  client: QueryClient,
  signal?: AbortSignal,
) {
  const found = new Map<number, Course>()
  await readPersistedPublicResource<ReadonlyArray<Course>>('courses', {})
  const full = resource<ReadonlyArray<Course>>(
    client,
    'courses',
    {},
    publicDataLifetime.stable,
  )
  for (const course of full ?? []) found.set(course.id, course)
  for (const query of client
    .getQueryCache()
    .findAll({ queryKey: ['public', 'course-catalog', 'search'] })) {
    if (query.isStaleByTime(publicDataLifetime.stable)) continue
    const page = query.state.data as
      | { data?: ReadonlyArray<Course> }
      | undefined
    for (const course of page?.data ?? []) found.set(course.id, course)
  }
  for (const item of items) {
    const course = cached<Course>(
      client,
      professorKeys.course(item.courseId),
      publicDataLifetime.stable,
    )
    if (course) found.set(course.id, course)
  }
  const missing = [
    ...new Map(
      items
        .filter((item) => !found.has(item.courseId))
        .map((item) => [item.courseId, item]),
    ).values(),
  ]
  for (let start = 0; start < missing.length; start += 100) {
    signal?.throwIfAborted()
    const batch = missing.slice(start, start + 100)
    try {
      const courses = await pomiSdk.data.courses.listAll(
        {
          page: 1,
          pageSize: 100,
          filter: {
            code: { in: [...new Set(batch.map((item) => item.courseCode))] },
          },
        },
        { signal },
      )
      for (const course of courses)
        if (batch.some((item) => item.courseId === course.id)) {
          found.set(course.id, course)
          client.setQueryData(professorKeys.course(course.id), course)
        }
    } catch {
      signal?.throwIfAborted()
      const pending = [...batch]
      const worker = async () => {
        while (pending.length) {
          signal?.throwIfAborted()
          const item = pending.shift()!
          try {
            const course = await client.fetchQuery({
              queryKey: professorKeys.course(item.courseId),
              staleTime: publicDataLifetime.stable,
              queryFn: () =>
                pomiSdk.data.courses.get(item.courseId, { signal }),
            })
            found.set(course.id, course)
          } catch {
            signal?.throwIfAborted()
          }
        }
      }
      await Promise.all(
        Array.from({ length: Math.min(4, pending.length) }, worker),
      )
    }
  }
  return found
}
export async function loadProfessorClassSchedules(
  item: Class,
  client: QueryClient,
  signal?: AbortSignal,
) {
  await Promise.all([
    readPersistedPublicResource('class-schedules', {
      studyPeriodId: item.studyPeriodId,
    }),
    readPersistedPublicResource('class-schedules', {
      courseId: item.courseId,
      studyPeriodId: item.studyPeriodId,
    }),
  ])
  const local =
    resource<ReadonlyArray<ClassSchedule>>(
      client,
      'class-schedules',
      { studyPeriodId: item.studyPeriodId },
      publicDataLifetime.offers,
    ) ??
    resource<ReadonlyArray<ClassSchedule>>(
      client,
      'class-schedules',
      { courseId: item.courseId, studyPeriodId: item.studyPeriodId },
      publicDataLifetime.offers,
    ) ??
    cached<ReadonlyArray<ClassSchedule>>(
      client,
      ['public', 'class-schedules', String(item.studyPeriodId)],
      publicDataLifetime.offers,
    )
  if (local)
    return Promise.resolve(
      local.filter((meeting) => meeting.classId === item.id),
    )
  return publicResources.load(
    {
      origin: dataApiUrl,
      name: 'class-schedules',
      parameters: { classId: item.id },
      lifetime: publicDataLifetime.offers,
      load: (requestSignal) =>
        pomiSdk.data.classSchedules.listAll(
          { page: 1, pageSize: 100, filter: { class: { id: item.id } } },
          { signal: requestSignal },
        ),
    },
    { signal },
  )
}
