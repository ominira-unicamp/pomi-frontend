import { expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { curriculumCatalogQuery } from './publicPageQueries'

const load = vi.hoisted(() => vi.fn())
vi.mock('@/catalog/data/curriculumCatalogApi', () => ({
  loadCurriculumCatalog: load,
}))

it('keeps the original acquisition cause in the public query error', async () => {
  const cause = new Error('Revision conflict')
  load.mockResolvedValueOnce({
    ok: false,
    error: { code: 'unavailable', retryable: true, cause },
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  await expect(
    client.fetchQuery(curriculumCatalogQuery()),
  ).rejects.toMatchObject({ message: 'unavailable', cause })
  client.clear()
})
