import { createFileRoute } from '@tanstack/react-router'
import { MyGroupMembershipPage, readGroupEntryOutcome } from '@/features/groups'

export const Route = createFileRoute('/meus-grupos/$groupId')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { entry?: ReturnType<typeof readGroupEntryOutcome> } => ({
    entry: readGroupEntryOutcome(search.entry),
  }),
  component: () => {
    const { groupId } = Route.useParams()
    const { entry } = Route.useSearch()
    return <MyGroupMembershipPage groupId={Number(groupId)} entry={entry} />
  },
})
