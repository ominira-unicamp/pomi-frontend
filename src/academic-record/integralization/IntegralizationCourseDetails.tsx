import { createContext, useContext, useState } from 'react'
import type { ReactNode } from 'react'
import type { IntegralizationInput } from '@/academic-record/integralization/model'
import { CatalogProgramCourseDialog } from '@/catalog/components/CatalogProgramCourseDialog'

type IntegralizationCourse = IntegralizationInput['courses'][number]

const OpenIntegralizationCourse = createContext<
  (course: IntegralizationCourse) => void
>(() => {})

export function useOpenIntegralizationCourse() {
  return useContext(OpenIntegralizationCourse)
}

export function IntegralizationCourseDetailsProvider({
  catalogYear,
  children,
}: {
  catalogYear?: number
  children: ReactNode
}) {
  const [course, setCourse] = useState<IntegralizationCourse>()

  return (
    <OpenIntegralizationCourse.Provider value={setCourse}>
      {children}
      {course && catalogYear !== undefined && (
        <CatalogProgramCourseDialog
          course={course}
          catalogYear={catalogYear}
          onOpenChange={(open) => {
            if (!open) setCourse(undefined)
          }}
        />
      )}
    </OpenIntegralizationCourse.Provider>
  )
}
