import type { PomiSdkClient } from '@ominira/pomi-sdk'

type TokenGetter = () => Promise<string>

export function createStudentTransport(
  sdk: PomiSdkClient,
  getAccessToken: TokenGetter,
) {
  return {
    createProfile: (
      userId: number,
      body: Parameters<PomiSdkClient['app']['students']['create']>[1],
    ) => sdk.app.students.create(userId, body, { getAccessToken }),
    profile: (userId: number) =>
      sdk.app.students.get(userId, { getAccessToken }),
    patchProfile: (
      userId: number,
      body: Parameters<PomiSdkClient['app']['students']['update']>[1],
    ) => sdk.app.students.update(userId, body, { getAccessToken }),
    attempts: (userId: number, signal?: AbortSignal) =>
      sdk.app.courseAttempts.listAll(userId, {}, { getAccessToken, signal }),
    createAttempt: (
      userId: number,
      body: Parameters<PomiSdkClient['app']['courseAttempts']['create']>[1],
    ) => sdk.app.courseAttempts.create(userId, body, { getAccessToken }),
    patchAttempt: (
      userId: number,
      attemptId: number,
      body: Parameters<PomiSdkClient['app']['courseAttempts']['update']>[2],
    ) =>
      sdk.app.courseAttempts.update(userId, attemptId, body, {
        getAccessToken,
      }),
    deleteAttempt: (userId: number, attemptId: number) =>
      sdk.app.courseAttempts.delete(userId, attemptId, { getAccessToken }),
    importHistory: (
      userId: number,
      body: Parameters<PomiSdkClient['app']['studentHistory']['create']>[1],
    ) => sdk.app.studentHistory.create(userId, body, { getAccessToken }),
  }
}
