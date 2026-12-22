import { usePrivateIdentity } from '@pomi/data-client/react'
import { useQuery } from '@tanstack/react-query'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { useUserContext } from '@/features/identity/index'
import { getStudentAcademicProfile } from '@/academic-record/data/studentApi'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'

export function useStudentAcademicProfile() {
  const auth = useOptionalAuth()
  const identity = usePrivateIdentity(auth.sessionSubject)
  const { userId, userQuery } = useUserContext()
  const studentId = userQuery.data?.studentId
  const profileQuery = useQuery({
    queryKey: [
      ...privateQueryKeys.studentAcademicProfile(
        auth.sessionSubject ?? 'unknown-session',
        userId,
      ),
      studentId ?? 'none',
    ],
    queryFn: () =>
      identity.withToken(auth.getAccessToken, (token) =>
        getStudentAcademicProfile(userId!, token),
      ),
    enabled:
      Boolean(auth.sessionSubject) &&
      typeof userId === 'number' &&
      typeof studentId === 'number',
    staleTime: 5 * 60_000,
    retry: false,
  })
  return { userId, studentId, userQuery, profileQuery }
}
