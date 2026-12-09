import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { loadPublicCourses } from './publicCatalogResources'
import {
  createPublicResourceCache,
  publicResourceClient,
} from '@/lib/publicResourceCache'
import { createPublicStaticDataCache } from '@/lib/publicStaticDataCache'
import { createPublicDataRevisions } from '@/lib/publicDataRevisions'

const sdk = vi.hoisted(() => ({ courses: vi.fn(), revisions: vi.fn() }))
vi.mock('@/api/client', () => ({
  dataApiUrl: 'https://data.example.test',
  appApiUrl: 'https://app.example.test',
  pomiSdk: {
    data: {
      courses: { listAll: sdk.courses },
      dataRevisions: { get: sdk.revisions },
    },
  },
}))

it('isolates public data and revision validation between server requests', async () => {
  sdk.revisions.mockResolvedValue({
    schemaVersion: 2,
    datasetEpoch: 'epoch',
    resources: [
      {
        resource: 'courses',
        representationVersion: '1',
        scopes: [
          {
            type: 'global',
            exists: true,
            revision: '1',
            contentHash: 'a'.repeat(64),
            hashSchemaVersion: 1,
          },
        ],
      },
    ],
  })
  sdk.courses
    .mockResolvedValueOnce([
      { id: 1, code: 'MA141', name: 'Primeira requisição' },
    ])
    .mockResolvedValueOnce([
      { id: 1, code: 'MA141', name: 'Segunda requisição' },
    ])
  const createContext = () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    })
    return {
      client,
      resources: createPublicResourceCache(
        client,
        createPublicStaticDataCache(),
      ),
      revisions: createPublicDataRevisions(),
    }
  }
  const first = createContext()
  const second = createContext()
  const [a, b] = await Promise.all([
    loadPublicCourses({ context: first }),
    loadPublicCourses({ context: second }),
  ])
  expect(a[0].name).toBe('Primeira requisição')
  expect(b[0].name).toBe('Segunda requisição')
  expect(sdk.courses).toHaveBeenCalledTimes(2)
  const validations = sdk.revisions.mock.calls.length
  await second.revisions.readPublicDataRevision('courses')
  expect(sdk.revisions).toHaveBeenCalledTimes(validations)
  first.revisions.beginPublicDataSession()
  expect(first.revisions.isPublicDataSessionValidated('courses')).toBe(false)
  expect(second.revisions.isPublicDataSessionValidated('courses')).toBe(true)
  expect(publicResourceClient.getQueryCache().getAll()).toHaveLength(0)
  first.client.clear()
  second.client.clear()
})
