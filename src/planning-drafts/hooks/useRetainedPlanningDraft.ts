import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { QueryKey } from '@tanstack/react-query'

export function useRetainedPlanningDraft<T>(
  queryKey: QueryKey,
  draft: T | undefined,
) {
  const queryClient = useQueryClient()
  useQuery<T>({
    queryKey,
    queryFn: skipToken,
    gcTime: Infinity,
  })
  useEffect(() => {
    if (draft !== undefined) queryClient.setQueryData(queryKey, draft)
  }, [draft, queryClient, queryKey])
}
