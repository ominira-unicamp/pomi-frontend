import type { Query } from '@tanstack/react-query'

export function shouldSerializePublicQuery(query: Query) {
  return (
    query.state.status === 'success' &&
    query.queryKey[0] === 'public' &&
    query.queryKey[1] !== 'resource-v2'
  )
}
