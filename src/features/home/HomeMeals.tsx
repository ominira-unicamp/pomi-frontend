import { Utensils } from 'lucide-react'
import { DailyMealsPanel } from './AgendaPanel'
import { dateFromAcademicDateKey } from './todayClasses'
import { DatePickerButton } from '@/components/DatePickerButton'
import { SectionHeader, SectionTitle } from '@/components/patterns/Section'

export function HomeMeals({
  date,
  onDateChange,
}: {
  date: string
  onDateChange?: (date: string) => void
}) {
  const label = dateFromAcademicDateKey(date).toLocaleDateString('pt-BR', {
    timeZone: 'UTC',
  })
  return (
    <section
      aria-labelledby="daily-menu-title"
      className="@container min-w-0 space-y-3"
    >
      <SectionHeader className="mb-0 flex-row flex-wrap items-center gap-2">
        <SectionTitle id="daily-menu-title" className="flex items-center gap-2">
          <Utensils className="size-5 text-primary" aria-hidden="true" />
          Cardápio
        </SectionTitle>
        {onDateChange ? (
          <DatePickerButton
            value={date}
            onChange={onDateChange}
            label="Selecionar data do cardápio"
          >
            {label}
          </DatePickerButton>
        ) : (
          <span className="text-xs text-muted-foreground">{label}</span>
        )}
      </SectionHeader>
      <DailyMealsPanel key={date} date={date} />
    </section>
  )
}
