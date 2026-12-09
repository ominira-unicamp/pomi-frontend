import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadSearchCategory } from './data'
import { searchDocuments } from './model'

const api = vi.hoisted(() => ({
  curricula: vi.fn(),
  plans: vi.fn(),
  courses: vi.fn(),
}))
vi.mock('@/api/client', () => ({
  appApiUrl: 'app',
  dataApiUrl: 'data',
  pomiSdk: {
    app: {
      curriculums: { listAll: api.curricula },
      periodPlans: { listAll: api.plans },
    },
  },
}))
vi.mock('@/catalog/data/publicCatalogResources', () => ({
  loadPublicCourses: api.courses,
}))
vi.mock('@/lib/publicResourceCache', () => ({
  publicDataLifetime: { stable: 1000 },
  publicResources: { load: vi.fn() },
}))
beforeEach(() => vi.clearAllMocks())
describe('planning search sources', () => {
  it.each(['curricula', 'plans'] as const)(
    'searches %s only by its name using the existing listing',
    async (category) => {
      api.curricula.mockResolvedValue([
        {
          id: 1,
          name: 'Minha graduação',
          courses: [{ code: 'MC102', name: 'Algoritmos' }],
        },
      ])
      api.plans.mockResolvedValue([
        {
          id: 2,
          name: 'Meu semestre',
          studyPeriodYear: 2026,
          studyPeriodYearPeriod: 'SECOND_SEMESTER',
          classes: [{ courseCode: 'MC102', courseId: 3 }],
        },
      ])
      const getAccessToken = () => Promise.resolve('token')
      const signal = new AbortController().signal
      const documents = await loadSearchCategory(category, {
        userId: 7,
        getAccessToken,
        signal,
      })
      expect(
        searchDocuments(
          documents,
          category === 'curricula' ? 'graduacao' : 'semestre',
        ),
      ).toHaveLength(1)
      expect(searchDocuments(documents, 'MC102')).toEqual([])
      expect(searchDocuments(documents, 'Algoritmos')).toEqual([])
      expect(api.courses).not.toHaveBeenCalled()
      expect(
        category === 'curricula' ? api.curricula : api.plans,
      ).toHaveBeenCalledWith(7, {}, { signal, getAccessToken })
    },
  )
})
