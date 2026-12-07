import { queryOptions } from '@tanstack/react-query'
import type { ExchangeNoticeQuery } from './exchangeApi'
import { pomiSdk } from '@/api/client'
import { publicQueryKeys } from '@/integrations/tanstack-query/queryKeys'

export function openExchangeNoticesQueryOptions(date: string) {
  const query: ExchangeNoticeQuery = {
    page: 1,
    pageSize: 2,
    filter: {
      registrationStart: { lte: date },
      registrationEnd: { gte: date },
    },
    sort: [{ field: 'registrationEnd', direction: 'asc' }],
  }
  return queryOptions({
    queryKey: publicQueryKeys.exchangeNotices(query),
    queryFn: async () => (await pomiSdk.data.exchangeNotices.list(query)).data,
    staleTime: 5 * 60_000,
    retry: false,
  })
}
