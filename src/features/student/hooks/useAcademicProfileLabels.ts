import { useQuery } from '@tanstack/react-query'
import type { StudentProfile } from '@/academic-record/data/studentApi'
import { pomiSdk } from '@/api/client'

export function useAcademicProfileLabels(profile?: StudentProfile) {
  const program = useQuery({
    queryKey: ['public', 'academic-context', 'program', profile?.programId],
    queryFn: () => pomiSdk.data.programs.get(profile!.programId!),
    enabled: Boolean(profile?.programId),
    staleTime: 15 * 60_000,
    retry: false,
  })
  const catalog = useQuery({
    queryKey: ['public', 'academic-context', 'catalog', profile?.catalogId],
    queryFn: () => pomiSdk.data.catalogs.get(profile!.catalogId!),
    enabled: Boolean(profile?.catalogId),
    staleTime: 15 * 60_000,
    retry: false,
  })
  const specialization = useQuery({
    queryKey: [
      'public',
      'academic-context',
      'specialization',
      profile?.specializationId,
    ],
    queryFn: () => pomiSdk.data.specializations.get(profile!.specializationId!),
    enabled: Boolean(profile?.specializationId),
    staleTime: 15 * 60_000,
    retry: false,
  })
  return { program, catalog, specialization }
}
