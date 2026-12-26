import {
  feedbackAcademicResourceTypeValues,
  feedbackFeatureKeyValues,
  feedbackKindValues,
  feedbackStatusValues,
} from '@ominira/pomi-sdk/generated/app'
import type {
  FeedbackReport,
  FeedbackReportAccepted,
  createFeedbackReportInput,
  updateFeedbackReportInput,
} from '@ominira/pomi-sdk/generated/app'
import { pomiSdk } from '@/api/client'

export type { FeedbackReport }
export type FeedbackReportInput = Readonly<createFeedbackReportInput['body']>
export type FeedbackKind = FeedbackReportInput['kind']
export type FeedbackTarget = FeedbackReportInput['target']
export type FeedbackReceipt = FeedbackReportAccepted
export type FeedbackFeatureKey = (typeof feedbackFeatureKeyValues)[number]
export type FeedbackAcademicResourceType =
  (typeof feedbackAcademicResourceTypeValues)[number]
export type FeedbackReportStatus = (typeof feedbackStatusValues)[number]
export const feedbackKinds = feedbackKindValues
export const feedbackFeatureKeys = feedbackFeatureKeyValues
export const feedbackAcademicResourceTypes = feedbackAcademicResourceTypeValues
export const feedbackReportStatuses = feedbackStatusValues

type GetAccessToken = () => Promise<string>

export function submitAnonymousFeedbackReport(input: FeedbackReportInput) {
  return pomiSdk.app.feedbackReports.create(input)
}

export function submitUserFeedbackReport(
  userId: number,
  input: FeedbackReportInput,
  getAccessToken: GetAccessToken,
) {
  return pomiSdk.app.feedbackReports.createForUser(userId, input, {
    getAccessToken,
  })
}

export function listUserFeedbackReports(
  userId: number,
  getAccessToken: GetAccessToken,
  includeConversation = false,
) {
  return pomiSdk.app.feedbackReports.listForUserAll(
    userId,
    includeConversation ? { includeConversation: 'true' } : {},
    {
      getAccessToken,
    },
  )
}

export type FeedbackReportPatch = updateFeedbackReportInput['body']

export function listAdminFeedbackReports(
  getAccessToken: GetAccessToken,
  includeConversation = false,
) {
  return pomiSdk.app.feedbackReports.listAll(
    includeConversation ? { includeConversation: 'true' } : {},
    { getAccessToken },
  )
}

export function updateAdminFeedbackReport(
  id: number,
  body: FeedbackReportPatch,
  getAccessToken: GetAccessToken,
) {
  return pomiSdk.app.feedbackReports.update(id, body, { getAccessToken })
}

export type {
  FeedbackMessage,
  FeedbackReportDetail,
} from '@ominira/pomi-sdk/generated/app'

export async function getFeedbackConversation(
  id: number,
  getAccessToken: GetAccessToken,
  userId?: number,
) {
  const context = { getAccessToken }
  const [report, messages] = await Promise.all([
    userId === undefined
      ? pomiSdk.app.feedbackReports.get(id, context)
      : pomiSdk.app.feedbackReports.getForUser(userId, id, context),
    userId === undefined
      ? pomiSdk.app.feedbackMessages.listAll(id, {}, context)
      : pomiSdk.app.feedbackMessages.listForUserAll(userId, id, {}, context),
  ])
  return { report, messages }
}

export function sendFeedbackMessage(
  id: number,
  body: { content: string; submissionId: string; observedThrough: number },
  getAccessToken: GetAccessToken,
  userId?: number,
  requestedAction: 'REPLY' | 'CONFIRM' = 'REPLY',
) {
  return userId === undefined
    ? pomiSdk.app.feedbackMessages.create(
        id,
        { ...body, requestedAction },
        { getAccessToken },
      )
    : pomiSdk.app.feedbackMessages.createForUser(userId, id, body, {
        getAccessToken,
      })
}

export function confirmFeedbackMessage(
  userId: number,
  id: number,
  messageId: number,
  getAccessToken: GetAccessToken,
) {
  return pomiSdk.app.feedbackMessages.confirmForUser(userId, id, messageId, {
    getAccessToken,
  })
}

export function markFeedbackRead(
  id: number,
  throughSequence: number,
  getAccessToken: GetAccessToken,
  userId?: number,
) {
  return userId === undefined
    ? pomiSdk.app.feedbackReports.markRead(
        id,
        { throughSequence },
        { getAccessToken },
      )
    : pomiSdk.app.feedbackReports.markReadForUser(
        userId,
        id,
        { throughSequence },
        { getAccessToken },
      )
}
