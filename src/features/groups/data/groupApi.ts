import type {
  acceptGroupInvitationLinkInput,
  createGroupEventInput,
  createGroupInput,
  createGroupInvitationLinkInput,
  createGroupPositionDefinitionInput,
  createGroupRoleInput,
  listUserEventInterestsInput,
  updateGroupEventInput,
  updateGroupInput,
  updateGroupPositionDefinitionInput,
  updateGroupRoleInput,
  updateManagedGroupMembershipInput,
  updateUserGroupPositionsInput,
} from '@ominira/pomi-sdk/generated/app'
import { pomiSdk } from '@/api/client'

type Token = () => Promise<string>
const context = (getAccessToken: Token) => ({ getAccessToken })
const filter = (groupId: number) => ({ filter: { groupId } })

export const groupApi = {
  followerCounts: (ids: Array<number>, signal?: AbortSignal) =>
    pomiSdk.app.groupCommunity.getPublicGroupFollowerCounts(
      { filter: { groupId: { in: ids } } },
      { signal },
    ),
  interestCounts: (ids: Array<number>, signal?: AbortSignal) =>
    pomiSdk.app.groupCommunity.getPublicGroupEventInterestCounts(
      { filter: { eventId: { in: ids } } },
      { signal },
    ),
  followStates: (
    userId: number,
    ids: Array<number>,
    token: Token,
    signal?: AbortSignal,
  ) =>
    pomiSdk.app.groupCommunity.getUserGroupFollowStates(
      userId,
      { filter: { groupId: { in: ids } } },
      { ...context(token), signal },
    ),
  interestStates: (
    userId: number,
    ids: Array<number>,
    token: Token,
    signal?: AbortSignal,
  ) =>
    pomiSdk.app.groupCommunity.getUserEventInterestStates(
      userId,
      { filter: { eventId: { in: ids } } },
      { ...context(token), signal },
    ),
  follow: (userId: number, groupId: number, token: Token) =>
    pomiSdk.app.groupCommunity.followGroup(userId, groupId, context(token)),
  unfollow: (userId: number, groupId: number, token: Token) =>
    pomiSdk.app.groupCommunity.unfollowGroup(userId, groupId, context(token)),
  markInterest: (userId: number, eventId: number, token: Token) =>
    pomiSdk.app.groupCommunity.markEventInterest(
      userId,
      eventId,
      context(token),
    ),
  removeInterest: (userId: number, eventId: number, token: Token) =>
    pomiSdk.app.groupCommunity.removeEventInterest(
      userId,
      eventId,
      context(token),
    ),
  followedGroups: (userId: number, page: number, token: Token) =>
    pomiSdk.app.groupCommunity.listUserGroupFollows(
      userId,
      { page, pageSize: 20 },
      context(token),
    ),
  interestedEvents: (
    userId: number,
    input: Omit<listUserEventInterestsInput, 'userId'>,
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.listUserEventInterests(
      userId,
      input,
      context(token),
    ),
  invitationLinks: (
    userId: number,
    groupId: number,
    page: number,
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.listGroupInvitationLinks(
      userId,
      groupId,
      { page, pageSize: 20 },
      context(token),
    ),
  createInvitationLink: (
    userId: number,
    groupId: number,
    body: createGroupInvitationLinkInput['body'],
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.createGroupInvitationLink(
      userId,
      groupId,
      body,
      context(token),
    ),
  revokeInvitationLink: (
    userId: number,
    groupId: number,
    linkId: number,
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.revokeGroupInvitationLink(
      userId,
      groupId,
      linkId,
      context(token),
    ),
  publicInvitationLinkPreview: (secret: string, signal?: AbortSignal) =>
    pomiSdk.app.groupCommunity.previewPublicGroupInvitationLink(
      { token: secret },
      { signal },
    ),
  invitationLinkPreview: (
    userId: number,
    secret: string,
    page: number,
    token: Token,
    signal?: AbortSignal,
  ) =>
    pomiSdk.app.groupCommunity.previewGroupInvitationLink(
      userId,
      { body: { token: secret }, page, pageSize: 20 },
      { ...context(token), signal },
    ),
  acceptInvitationLink: (
    userId: number,
    body: acceptGroupInvitationLinkInput['body'],
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.acceptGroupInvitationLink(
      userId,
      body,
      context(token),
    ),
  positionDefinitions: (
    userId: number,
    groupId: number,
    active: boolean,
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.listGroupPositionDefinitionsAll(
      userId,
      groupId,
      { filter: { isActive: active ? 'true' : 'false' } },
      context(token),
    ),
  positionOptions: (userId: number, groupId: number, token: Token) =>
    pomiSdk.app.groupCommunity.listGroupPositionOptionsAll(
      userId,
      groupId,
      {},
      context(token),
    ),
  ownPositions: (userId: number, membershipId: number, token: Token) =>
    pomiSdk.app.groupCommunity.listUserGroupPositionsAll(
      userId,
      membershipId,
      {},
      context(token),
    ),
  managedPositions: (
    userId: number,
    groupId: number,
    membershipId: number,
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.listManagedGroupPositionsAll(
      userId,
      groupId,
      membershipId,
      {},
      context(token),
    ),
  createPositionDefinition: (
    userId: number,
    groupId: number,
    body: createGroupPositionDefinitionInput['body'],
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.createGroupPositionDefinition(
      userId,
      groupId,
      body,
      context(token),
    ),
  updatePositionDefinition: (
    userId: number,
    groupId: number,
    definitionId: number,
    body: updateGroupPositionDefinitionInput['body'],
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.updateGroupPositionDefinition(
      userId,
      groupId,
      definitionId,
      body,
      context(token),
    ),
  updateOwnPositions: (
    userId: number,
    membershipId: number,
    body: updateUserGroupPositionsInput['body'],
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.updateUserGroupPositions(
      userId,
      membershipId,
      body,
      context(token),
    ),
  updateManagedPositions: (
    userId: number,
    groupId: number,
    membershipId: number,
    body: updateUserGroupPositionsInput['body'],
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.updateManagedGroupPositions(
      userId,
      groupId,
      membershipId,
      body,
      context(token),
    ),
  list: () => pomiSdk.app.groups.listAll({}),
  get: (groupId: number) => pomiSdk.app.groups.get(groupId),
  members: (groupId: number) =>
    pomiSdk.app.groupCommunity.listPublicGroupMembershipsAll(filter(groupId)),
  membersForPublicProfile: (publicId: string) =>
    pomiSdk.app.groupCommunity.listPublicGroupMembershipsAll({
      filter: { publicId },
    }),
  events: (groupId: number) =>
    pomiSdk.app.groupCommunity.listGroupEventsAll(filter(groupId)),
  listEvents: () => pomiSdk.app.groupCommunity.listGroupEventsAll({}),
  getEvent: (eventId: number) =>
    pomiSdk.app.groupCommunity.getGroupEvent(eventId),
  ownMemberships: (userId: number, token: Token) =>
    pomiSdk.app.groupCommunity.listUserGroupMembershipsAll(
      userId,
      {},
      context(token),
    ),
  managedMembers: (userId: number, groupId: number, token: Token) =>
    pomiSdk.app.groupCommunity.listManagedGroupMembershipsAll(
      userId,
      groupId,
      {},
      context(token),
    ),
  managedEvents: (userId: number, groupId: number, token: Token) =>
    pomiSdk.app.groupCommunity.listManagedGroupEventsAll(
      userId,
      groupId,
      {},
      context(token),
    ),
  roles: (userId: number, groupId: number, token: Token) =>
    pomiSdk.app.groupCommunity.listGroupRolesAll(
      userId,
      groupId,
      {},
      context(token),
    ),
  invitations: (userId: number, token: Token) =>
    pomiSdk.app.groupCommunity.listGroupInvitationsAll(
      userId,
      {},
      context(token),
    ),
  managedInvitations: (userId: number, groupId: number, token: Token) =>
    pomiSdk.app.groupCommunity.listManagedGroupInvitationsAll(
      userId,
      groupId,
      {},
      context(token),
    ),
  create: (userId: number, body: createGroupInput['body'], token: Token) =>
    pomiSdk.app.groups.create(userId, body, context(token)),
  update: (
    userId: number,
    groupId: number,
    body: updateGroupInput['body'],
    token: Token,
  ) => pomiSdk.app.groups.update(groupId, userId, body, context(token)),
  archive: (userId: number, groupId: number, token: Token) =>
    pomiSdk.app.groups.archive(groupId, userId, context(token)),
  invite: (
    userId: number,
    groupId: number,
    recipientPublicId: string,
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.createGroupInvitation(
      userId,
      groupId,
      { recipientPublicId },
      context(token),
    ),
  accept: (userId: number, invitationId: number, token: Token) =>
    pomiSdk.app.groupCommunity.acceptGroupInvitation(
      userId,
      invitationId,
      context(token),
    ),
  decline: (userId: number, invitationId: number, token: Token) =>
    pomiSdk.app.groupCommunity.declineGroupInvitation(
      userId,
      invitationId,
      context(token),
    ),
  visibility: (
    userId: number,
    membershipId: number,
    isPublic: boolean,
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.updateUserGroupMembership(
      userId,
      membershipId,
      { isPublic },
      context(token),
    ),
  updateMember: (
    userId: number,
    groupId: number,
    membershipId: number,
    body: updateManagedGroupMembershipInput['body'],
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.updateManagedGroupMembership(
      userId,
      groupId,
      membershipId,
      body,
      context(token),
    ),
  createRole: (
    userId: number,
    groupId: number,
    body: createGroupRoleInput['body'],
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.createGroupRole(
      userId,
      groupId,
      body,
      context(token),
    ),
  updateRole: (
    userId: number,
    groupId: number,
    roleId: number,
    body: updateGroupRoleInput['body'],
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.updateGroupRole(
      userId,
      groupId,
      roleId,
      body,
      context(token),
    ),
  deleteRole: (userId: number, groupId: number, roleId: number, token: Token) =>
    pomiSdk.app.groupCommunity.deleteGroupRole(
      userId,
      groupId,
      roleId,
      context(token),
    ),
  createEvent: (
    userId: number,
    groupId: number,
    body: createGroupEventInput['body'],
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.createGroupEvent(
      userId,
      groupId,
      body,
      context(token),
    ),
  updateEvent: (
    userId: number,
    groupId: number,
    eventId: number,
    body: updateGroupEventInput['body'],
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.updateGroupEvent(
      userId,
      groupId,
      eventId,
      body,
      context(token),
    ),
  publishEvent: (
    userId: number,
    groupId: number,
    eventId: number,
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.publishGroupEvent(
      userId,
      groupId,
      eventId,
      context(token),
    ),
  cancelEvent: (
    userId: number,
    groupId: number,
    eventId: number,
    token: Token,
  ) =>
    pomiSdk.app.groupCommunity.cancelGroupEvent(
      userId,
      groupId,
      eventId,
      context(token),
    ),
}
