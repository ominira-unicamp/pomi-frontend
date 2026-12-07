import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  currentScheduleDay,
  dateFromAcademicDateKey,
  formatAcademicDate,
  shiftAcademicDate,
} from './todayClasses'
import type { StudentClassSchedule } from '@/academic-record/data/studentApi'
import { Button } from '@/components/ui/button'
import { DatePickerButton } from '@/components/DatePickerButton'

export function HomeDateNavigation({
  selectedDate,
  today,
  onDateChange,
  scheduledDays = [],
}: {
  selectedDate: string
  today: string
  onDateChange: (date: string) => void
  scheduledDays?: ReadonlyArray<StudentClassSchedule['dayOfWeek']>
}) {
  const selectedDateValue = dateFromAcademicDateKey(selectedDate)
  const startKey = shiftAcademicDate(
    selectedDate,
    -((selectedDateValue.getUTCDay() + 6) % 7),
  )
  const endKey = shiftAcademicDate(startKey, 6)
  const start = dateFromAcademicDateKey(startKey)
  const end = dateFromAcademicDateKey(endKey)
  const monthLabel = (date: Date) =>
    date.toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' })
  const monthContext = (date: Date) =>
    date.toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    })
  const sameMonth = startKey.slice(0, 7) === endKey.slice(0, 7)
  const contextLabel = sameMonth
    ? monthContext(start)
    : start.getUTCFullYear() === end.getUTCFullYear()
      ? `${start.toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' })} – ${monthContext(end)}`
      : `${monthLabel(start)} ${start.getUTCFullYear()} – ${monthLabel(end)} ${end.getUTCFullYear()}`
  const weekLabel = sameMonth
    ? `${start.getUTCDate()} – ${end.getUTCDate()} ${monthLabel(end)}`
    : `${start.getUTCDate()} ${monthLabel(start)} – ${end.getUTCDate()} ${monthLabel(end)}`
  return (
    <section
      aria-label="Data da agenda e do cardápio"
      className="@container border-b border-border/35 pb-4"
    >
      <div className="grid gap-3 @min-[680px]:grid-cols-[15rem_minmax(0,1fr)] @min-[680px]:items-center">
        <div>
          <div className="flex items-center justify-between gap-1">
            <Button
              size="icon"
              variant="ghost"
              aria-label="Semana anterior"
              onClick={() => onDateChange(shiftAcademicDate(selectedDate, -7))}
            >
              <ChevronLeft />
            </Button>
            <DatePickerButton
              label="Escolher data"
              value={selectedDate}
              onChange={onDateChange}
            >
              {weekLabel}
            </DatePickerButton>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Próxima semana"
              onClick={() => onDateChange(shiftAcademicDate(selectedDate, 7))}
            >
              <ChevronRight />
            </Button>
          </div>
          <div className="mt-1 flex min-h-8 items-center justify-center gap-2 text-center text-xs text-muted-foreground">
            <span>{contextLabel}</span>
            {selectedDate !== today && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onDateChange(today)}
              >
                Hoje
              </Button>
            )}
          </div>
        </div>
        <div
          className="grid grid-cols-7 gap-1"
          role="group"
          aria-label="Dias da semana"
        >
          {Array.from({ length: 7 }, (_, index) =>
            shiftAcademicDate(
              selectedDate,
              index - ((selectedDateValue.getUTCDay() + 6) % 7),
            ),
          ).map((date) => (
            <Button
              key={date}
              variant={date === selectedDate ? 'default' : 'ghost'}
              className="h-auto min-h-11 min-w-0 flex-col gap-0 px-0 py-2"
              aria-label={formatAcademicDate(dateFromAcademicDateKey(date))}
              aria-pressed={date === selectedDate}
              onClick={() => onDateChange(date)}
            >
              <span className="text-xs">
                {new Intl.DateTimeFormat('pt-BR', {
                  weekday: 'short',
                  timeZone: 'America/Sao_Paulo',
                })
                  .format(dateFromAcademicDateKey(date))
                  .replace('.', '')}
              </span>
              <span className="text-sm tabular-nums">{date.slice(-2)}</span>
              <span
                aria-hidden="true"
                className={`mt-1 size-1 rounded-full ${scheduledDays.includes(currentScheduleDay(dateFromAcademicDateKey(date))) ? (date === selectedDate ? 'bg-primary-foreground' : 'bg-foreground/50') : 'bg-transparent'}`}
              />
            </Button>
          ))}
        </div>
      </div>
    </section>
  )
}
