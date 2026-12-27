import { describe, expect, it } from 'vitest'
import {
  canOrganizeEvents,
  groupWorkspaceDestination,
} from '@/features/groups/groupNavigation'

describe('group workspace destinations', () => {
  it.each(['EVENT_CREATE', 'EVENT_EDIT', 'EVENT_PUBLISH'] as const)(
    'opens the overview for %s and recognizes event access',
    (permission) => {
      expect(canOrganizeEvents([permission])).toBe(true)
      expect(groupWorkspaceDestination([permission])).toBe(
        '/grupos/$groupId/gerenciar',
      )
    },
  )

  it('opens the overview for other managers', () => {
    expect(groupWorkspaceDestination(['MEMBER_MANAGE'])).toBe(
      '/grupos/$groupId/gerenciar',
    )
    expect(groupWorkspaceDestination(['ROLE_MANAGE'])).toBe(
      '/grupos/$groupId/gerenciar',
    )
    expect(groupWorkspaceDestination(['GROUP_EDIT'])).toBe(
      '/grupos/$groupId/gerenciar',
    )
    expect(groupWorkspaceDestination(['GROUP_TAG_MANAGE'])).toBe(
      '/grupos/$groupId/gerenciar',
    )
    expect(canOrganizeEvents(['MEMBER_MANAGE'])).toBe(false)
  })
})
