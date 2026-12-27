import { createFileRoute } from '@tanstack/react-router'
import { AcceptGroupInvitationLinkPage } from '@/features/groups'

export const Route = createFileRoute('/convites/grupos')({
  component: AcceptGroupInvitationLinkPage,
})
