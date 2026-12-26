const approvedStatuses = new Set([
  'APPROVED',
  'APPROVED_BY_ATTENDANCE',
  'APPROVED_BY_PROFICIENCY',
  'SUFFICIENT',
])

export type AcademicOccurrenceStatus =
  | 'ENROLLED'
  | 'DROPPED'
  | 'APPROVED'
  | 'APPROVED_BY_ATTENDANCE'
  | 'APPROVED_BY_PROFICIENCY'
  | 'SUFFICIENT'
  | 'INSUFFICIENT'
  | 'FAILED_BY_GRADE'
  | 'FAILED_BY_ATTENDANCE'

export function isApprovedOccurrence(status: string) {
  return approvedStatuses.has(status)
}
