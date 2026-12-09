import { useState } from 'react'
import { useClassesGuideFilters } from './useClassesGuideFilters'

export function useSemesterPlannerPreferences() {
  const filters = useClassesGuideFilters()
  const [mobileView, setMobileView] = useState<
    'builder' | 'schedule' | 'selection'
  >('builder')
  const [guideTab, setGuideTab] = useState<'disciplines' | 'classes'>(
    'disciplines',
  )
  const [disciplineView, setDisciplineView] = useState<'cards' | 'table'>(
    'cards',
  )
  return {
    ...filters,
    mobileView,
    setMobileView,
    guideTab,
    setGuideTab,
    disciplineView,
    setDisciplineView,
  }
}
