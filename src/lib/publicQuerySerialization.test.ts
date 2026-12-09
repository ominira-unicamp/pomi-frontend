import { QueryClient, dehydrate } from '@tanstack/react-query'
import { expect, it } from 'vitest'
import { shouldSerializePublicQuery } from './publicQuerySerialization'

it('serializes rendered public data without private queries or resource collections', () => {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity } },
  })
  client.setQueryData(['public', 'course-catalog', 'course-code', 'MA141'], {
    code: 'MA141',
  })
  client.setQueryData(['private', 'session', 'profile'], {
    name: 'Dados pessoais',
    accessToken: 'token-privado',
  })
  client.setQueryData(
    ['public', 'resource-v2', 'origin', 'courses'],
    [{ code: 'AUXILIAR' }],
  )
  const state = dehydrate(client, {
    shouldDehydrateQuery: shouldSerializePublicQuery,
  })
  expect(state.queries).toHaveLength(1)
  expect(JSON.stringify(state)).toContain('MA141')
  expect(JSON.stringify(state)).not.toContain('Dados pessoais')
  expect(JSON.stringify(state)).not.toContain('token-privado')
  expect(JSON.stringify(state)).not.toContain('AUXILIAR')
  client.clear()
})
