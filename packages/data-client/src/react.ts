import { useRef } from 'react'
import { queryOptions, useQueryClient } from '@tanstack/react-query'
import { privateIdentity, retirePrivateIdentity } from './private'
import type { createPublicDataClient } from './publicData'
import type { CoursesView } from './courses'
import type { PublicLoadOptions } from './resources'

export { queryOptions, useQuery } from '@tanstack/react-query'

export function createCourseQueries(
  data: Pick<
    ReturnType<typeof createPublicDataClient>,
    'getCourseByCode' | 'loadPublicCourses'
  > &
    Partial<
      Pick<
        ReturnType<typeof createPublicDataClient>,
        'coursesView' | 'adoptCourses'
      >
    >,
) {
  return {
    byCode: (code: string, options?: PublicLoadOptions) =>
      queryOptions({
        queryKey: [
          'public',
          'course-catalog',
          'course-code',
          code.trim().toUpperCase(),
        ],
        queryFn: async ({ signal, client }) => {
          const transported = client.getQueryData<CoursesView>([
            'public',
            'course-catalog',
            'all-courses',
          ])
          if (transported?.source && !options?.force)
            await data.adoptCourses?.(transported, {
              ...options,
              signal: options?.signal ?? signal,
            })
          return data.getCourseByCode(code, {
            ...options,
            signal: options?.signal ?? signal,
          })
        },
        meta: { publicResources: ['courses'] },
        staleTime: 60_000,
      }),
    all: (options?: PublicLoadOptions) =>
      queryOptions({
        queryKey: ['public', 'course-catalog', 'all-courses'],
        queryFn: async ({ signal, client }): Promise<CoursesView> => {
          const transported = client.getQueryData<CoursesView>([
            'public',
            'course-catalog',
            'all-courses',
          ])
          if (transported?.source && !options?.force)
            await data.adoptCourses?.(transported, {
              ...options,
              signal: options?.signal ?? signal,
            })
          const loadOptions = { ...options, signal: options?.signal ?? signal }
          const value = await data.loadPublicCourses(loadOptions)
          const snapshot = data.coursesView?.(options)
          return snapshot?.value === value ? snapshot : { value }
        },
        select: (snapshot: CoursesView) => snapshot.value,
        meta: { publicResources: ['courses'] },
        staleTime: 30 * 60_000,
        refetchOnMount: 'always',
      }),
  }
}

export function usePrivateIdentity(subject: string | undefined) {
  const client = useQueryClient()
  const previous = useRef<string | undefined>(subject)
  if (previous.current !== subject) {
    retirePrivateIdentity(client, previous.current)
    previous.current = subject
  }
  return privateIdentity(client, subject)
}
