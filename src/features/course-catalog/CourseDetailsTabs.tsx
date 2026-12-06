import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type DetailsTab = 'information' | 'offerings'

export function CourseDetailsTabs({
  tab,
  onTabChange,
  information,
  offerings,
}: {
  tab: DetailsTab
  onTabChange: (tab: DetailsTab) => void
  information: ReactNode
  offerings: ReactNode
}) {
  const [offeringsVisited, setOfferingsVisited] = useState(tab === 'offerings')
  useEffect(() => {
    if (tab === 'offerings') setOfferingsVisited(true)
  }, [tab])
  return (
    <Tabs
      value={tab}
      onValueChange={(value) =>
        onTabChange(value === 'offerings' ? 'offerings' : 'information')
      }
    >
      <TabsList className="grid-cols-2">
        <TabsTrigger value="information">Informações</TabsTrigger>
        <TabsTrigger value="offerings">Oferecimentos</TabsTrigger>
      </TabsList>
      <TabsContent
        value="offerings"
        forceMount
        hidden={tab !== 'offerings'}
        className="px-4 sm:px-6"
      >
        {(offeringsVisited || tab === 'offerings') && offerings}
      </TabsContent>
      <TabsContent
        value="information"
        forceMount
        hidden={tab !== 'information'}
      >
        {information}
      </TabsContent>
    </Tabs>
  )
}
