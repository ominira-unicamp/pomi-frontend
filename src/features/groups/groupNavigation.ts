import type { OwnGroupMembership } from '@ominira/pomi-sdk/generated/app'

type Permission = OwnGroupMembership['permissions'][number]

export function canOrganizeEvents(permissions: ReadonlyArray<Permission>) {
  return permissions.some((permission) =>
    ['EVENT_CREATE', 'EVENT_EDIT', 'EVENT_PUBLISH'].includes(permission),
  )
}

export function groupWorkspaceDestination(
  _permissions: ReadonlyArray<Permission>,
) {
  return '/grupos/$groupId/gerenciar' as const
}

export function eventManagementReturnTo(
  destination: string | undefined,
  pathname: string,
  origin: string,
) {
  return destination === '/grupos/$groupId/gerenciar/eventos' &&
    origin.split('?')[0] === pathname.split('/eventos')[0] + '/eventos'
    ? origin
    : undefined
}

export function readGroupEntryOutcome(
  value: unknown,
): 'joined' | 'already_member' | 'already_redeemed' | undefined {
  return value === 'joined' ||
    value === 'already_member' ||
    value === 'already_redeemed'
    ? value
    : undefined
}
