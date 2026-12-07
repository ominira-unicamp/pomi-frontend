import { QueryClient } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { openExchangeNoticesQueryOptions } from './openExchangeNotices'

afterEach(() => vi.unstubAllGlobals())
it('requests only a bounded page of open registrations ordered by deadline without authentication', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(
      Response.json({ data: [], total: 0, quantity: 0, links: { next: null } }),
    )
  vi.stubGlobal('fetch', fetchMock)
  const client = new QueryClient()
  await client.fetchQuery(openExchangeNoticesQueryOptions('2026-12-07'))
  const url = new URL(fetchMock.mock.calls[0][0])
  expect(url.searchParams.get('pageSize')).toBe('2')
  expect(url.searchParams.get('filter[registrationStart][lte]')).toBe(
    '2026-12-07',
  )
  expect(url.searchParams.get('filter[registrationEnd][gte]')).toBe(
    '2026-12-07',
  )
  expect(url.searchParams.get('sort')).toBe('registrationEnd:asc')
  expect(
    new Headers(fetchMock.mock.calls[0][1]?.headers).has('Authorization'),
  ).toBe(false)
  await client.fetchQuery(openExchangeNoticesQueryOptions('2026-12-07'))
  expect(fetchMock).toHaveBeenCalledOnce()
  client.clear()
})
