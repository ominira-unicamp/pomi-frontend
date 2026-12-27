import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { EventsPage } from '@/features/groups'

type Period = 'upcoming' | 'past' | 'undated' | 'unavailable'

export const Route = createFileRoute('/eventos/')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { period?: Period; interest?: 'mine' } => ({
    interest:
      search.interest === 'mine' ||
      search.interest === true ||
      search.interest === 'true'
        ? 'mine'
        : undefined,
    period:
      search.period === 'past' ||
      (search.period === 'undated' &&
        search.interest !== 'mine' &&
        search.interest !== true &&
        search.interest !== 'true') ||
      ((search.interest === 'mine' ||
        search.interest === true ||
        search.interest === 'true') &&
        search.period === 'unavailable')
        ? search.period
        : undefined,
  }),
  component: EventsIndexRoute,
})

function EventsIndexRoute() {
  const navigate = useNavigate()
  const { period, interest } = Route.useSearch()
  return (
    <EventsPage
      interest={interest === 'mine'}
      onInterestChange={(value) =>
        void navigate({
          to: '/eventos',
          search: {
            interest: value ? 'mine' : undefined,
            period:
              period === 'unavailable' || period === 'undated'
                ? undefined
                : period,
          },
        })
      }
      period={period ?? 'upcoming'}
      onPeriodChange={(value) =>
        void navigate({
          to: '/eventos',
          search: {
            interest,
            period: value === 'upcoming' ? undefined : value,
          },
        })
      }
    />
  )
}
