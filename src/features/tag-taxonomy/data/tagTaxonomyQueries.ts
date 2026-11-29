import type { QueryClient } from '@tanstack/react-query'
import { invalidatePublicResources } from '@/lib/publicResourceCache'

export const taxonomyKeys = {
  categories: ['public', 'tag-taxonomy', 'categories'] as const,
  tags: ['public', 'tag-taxonomy', 'tags'] as const,
}

export async function invalidateTagConsumers(client: QueryClient) {
  await invalidatePublicResources(['tag-related-courses'], {
    discardPersisted: true,
  })
  return Promise.all([
    client.invalidateQueries({ queryKey: ['public', 'tag-taxonomy'] }),
    client.invalidateQueries({ queryKey: ['public', 'course-catalog'] }),
    client.invalidateQueries({ queryKey: ['public', 'group-tags'] }),
    client.invalidateQueries({ queryKey: ['public', 'groups'] }),
    client.invalidateQueries({ queryKey: ['public', 'group-events'] }),
    client.invalidateQueries({ queryKey: ['private'] }),
  ])
}
