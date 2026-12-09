import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  loadProfessorClassSchedules,
  loadProfessorClasses,
  loadProfessorCourses,
  loadProfessorIdentity,
  loadProfessorProfile,
  professorKeys,
} from './data'
import type * as PublicCache from '@/lib/publicResourceCache'
import type { Class } from '@ominira/pomi-sdk/generated/data'

const api = vi.hoisted(() => ({
  professors: { get: vi.fn() },
  professorDataPortalProfiles: { listAll: vi.fn(), get: vi.fn() },
  classes: { listAll: vi.fn() },
  courses: { listAll: vi.fn(), get: vi.fn() },
  classSchedules: { listAll: vi.fn() },
}))
vi.mock('@/api/client', () => ({
  dataApiUrl: 'https://data.example.invalid',
  pomiSdk: { data: api },
}))
vi.mock('@/catalog/data/publicCatalogResources', () => ({
  loadPublicStudyPeriods: vi.fn().mockResolvedValue([{ id: 1 }, { id: 2 }]),
  readPersistedPublicResource: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('@/lib/publicResourceCache', async (importOriginal) => ({
  ...(await importOriginal<typeof PublicCache>()),
  publicResources: {
    load: vi.fn(
      (resource: { load: (signal: AbortSignal) => Promise<unknown> }) =>
        resource.load(new AbortController().signal),
    ),
  },
}))
const item: Class = {
  isActive: true,
  id: 9,
  courseId: 3,
  courseCode: 'XX003',
  studyPeriodId: 1,
  studyPeriodYear: 2025,
  studyPeriodYearPeriod: 'FIRST_SEMESTER',
  code: 'A',
  professors: [],
  professorIds: [7],
  reservationPrograms: [],
  unitId: null,
  unitCode: null,
}
const resourceKey = (name: string, parameters: unknown) => [
  'public',
  'resource-v2',
  'https://data.example.invalid',
  name,
  parameters,
]
beforeEach(() => vi.clearAllMocks())
describe('aquisição seletiva de dados docentes', () => {
  it('reaproveita a identidade da busca e a ausência confirmada de perfil', async () => {
    const client = new QueryClient()
    client.setQueryData(professorKeys.all, [
      { id: 7, name: 'Docente Fictício Alfa' },
    ])
    client.setQueryData(professorKeys.profiles, [])
    expect(await loadProfessorIdentity(7, client)).toEqual({
      id: 7,
      name: 'Docente Fictício Alfa',
    })
    expect(await loadProfessorProfile(7, client)).toBeNull()
    expect(api.professors.get).not.toHaveBeenCalled()
    expect(api.professorDataPortalProfiles.listAll).not.toHaveBeenCalled()
  })
  it('usa o resumo já carregado e busca somente o detalhe ausente', async () => {
    const client = new QueryClient()
    client.setQueryData(professorKeys.profiles, [{ professorId: 7, id: 12 }])
    api.professorDataPortalProfiles.get.mockResolvedValue({ id: 12 })
    await loadProfessorProfile(7, client)
    expect(api.professorDataPortalProfiles.listAll).not.toHaveBeenCalled()
    expect(api.professorDataPortalProfiles.get).toHaveBeenCalledWith(12, {
      signal: undefined,
    })
  })
  it('não escolhe arbitrariamente entre perfis duplicados', async () => {
    const client = new QueryClient()
    client.setQueryData(professorKeys.profiles, [
      { professorId: 7, id: 12 },
      { professorId: 7, id: 13 },
    ])
    await expect(loadProfessorProfile(7, client)).rejects.toThrow(
      'Mais de um perfil',
    )
    expect(api.professorDataPortalProfiles.get).not.toHaveBeenCalled()
  })
  it('combina períodos completos locais e consulta apenas o período ausente', async () => {
    const client = new QueryClient()
    client.setQueryData(resourceKey('classes', { studyPeriodId: 1 }), [item])
    api.classes.listAll.mockResolvedValue([])
    expect(await loadProfessorClasses(7, client)).toEqual([item])
    expect(api.classes.listAll).toHaveBeenCalledWith(
      expect.objectContaining({
        filter: { professorId: 7, studyPeriodId: { in: [2] } },
      }),
      expect.anything(),
    )
    client.setQueryData(resourceKey('classes', { studyPeriodId: 2 }), [])
    api.classes.listAll.mockClear()
    expect(await loadProfessorClasses(7, client)).toEqual([item])
    expect(api.classes.listAll).not.toHaveBeenCalled()
  })
  it('não baixa disciplinas nem horários já disponíveis, inclusive coleção vazia', async () => {
    const client = new QueryClient()
    client.setQueryData(professorKeys.course(3), {
      id: 3,
      name: 'Disciplina fictícia',
      code: 'XX003',
    })
    client.setQueryData(
      resourceKey('class-schedules', { studyPeriodId: 1 }),
      [],
    )
    expect((await loadProfessorCourses([item], client)).get(3)?.name).toBe(
      'Disciplina fictícia',
    )
    expect(await loadProfessorClassSchedules(item, client)).toEqual([])
    expect(api.courses.get).not.toHaveBeenCalled()
    expect(api.courses.listAll).not.toHaveBeenCalled()
    expect(api.classSchedules.listAll).not.toHaveBeenCalled()
  })
  it('busca em lote somente códigos de disciplinas ausentes', async () => {
    const client = new QueryClient()
    client.setQueryData(professorKeys.course(3), {
      id: 3,
      name: 'Disciplina fictícia',
    })
    api.courses.listAll.mockResolvedValue([
      { id: 4, name: 'Outra disciplina fictícia', code: 'XX004' },
    ])
    const result = await loadProfessorCourses(
      [item, { ...item, id: 10, courseId: 4, courseCode: 'XX004' }],
      client,
    )
    expect(api.courses.listAll).toHaveBeenCalledWith(
      expect.objectContaining({ filter: { code: { in: ['XX004'] } } }),
      expect.anything(),
    )
    expect(result.size).toBe(2)
    expect(api.courses.get).not.toHaveBeenCalled()
  })
  it('respeita invalidação em vez de usar um cache local inválido', async () => {
    const client = new QueryClient()
    client.setQueryData(
      resourceKey('class-schedules', { studyPeriodId: 1 }),
      [],
    )
    await client.invalidateQueries({
      queryKey: resourceKey('class-schedules', { studyPeriodId: 1 }),
    })
    api.classSchedules.listAll.mockResolvedValue([])
    await loadProfessorClassSchedules(item, client)
    expect(api.classSchedules.listAll).toHaveBeenCalledTimes(1)
  })
})
