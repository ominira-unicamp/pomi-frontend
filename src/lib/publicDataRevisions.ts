import { createPublicDataRevisions as createRevisions } from '@pomi/data-client/revisions'
import { pomiSdk } from '@/api/client'

export type { RevisionResource } from '@pomi/data-client/revisions'
export const createPublicDataRevisions = (signal?: AbortSignal) =>
  createRevisions(
    (input, currentSignal) =>
      currentSignal
        ? pomiSdk.data.dataRevisions.get(input, { signal: currentSignal })
        : pomiSdk.data.dataRevisions.get(input),
    signal,
  )
export const {
  beginPublicDataSession,
  isPublicDataSessionValidated,
  readPublicDataRevision,
  isPublicOffersSessionValidated,
} = createPublicDataRevisions()
