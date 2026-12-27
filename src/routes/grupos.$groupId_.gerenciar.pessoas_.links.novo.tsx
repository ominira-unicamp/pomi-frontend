import { createFileRoute } from '@tanstack/react-router'
import { CreateGroupInvitationLinkPage } from '@/features/groups'

export const Route = createFileRoute(
  '/grupos/$groupId_/gerenciar/pessoas_/links/novo',
)({ component: CreateGroupInvitationLinkPage })
