import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useId, useState } from 'react'
import { ResponsiveDialog } from './patterns/ResponsiveDialog'
import { Button } from './ui/button'
import type { ReactNode } from 'react'

const keyFor = (date: Date) => date.toISOString().slice(0, 10)
const dateFor = (value: string) => new Date(`${value}T12:00:00Z`)
const fullLabel = (date: Date) =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    dateStyle: 'full',
  }).format(date)

export function DatePickerButton({
  value,
  onChange,
  label,
  children,
}: {
  value: string
  onChange: (value: string) => void
  label: string
  children?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(() => value.slice(0, 7))
  const [focusedDate, setFocusedDate] = useState(value)
  const [yearText, setYearText] = useState(value.slice(0, 4))
  const id = useId()
  const monthDate = dateFor(`${month}-01`)
  const shiftMonth = (offset: number) => {
    const next = new Date(monthDate)
    next.setUTCMonth(next.getUTCMonth() + offset)
    if (next.getUTCFullYear() < 1900 || next.getUTCFullYear() > 9999) return
    setMonth(keyFor(next).slice(0, 7))
    setYearText(String(next.getUTCFullYear()))
  }
  const start = new Date(monthDate)
  start.setUTCDate(1 - ((start.getUTCDay() + 6) % 7))
  const dates = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start)
    date.setUTCDate(date.getUTCDate() + index)
    return date
  })
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="min-h-11"
        aria-label={label}
        onClick={() => {
          setMonth(value.slice(0, 7))
          setFocusedDate(value)
          setYearText(value.slice(0, 4))
          setOpen(true)
        }}
      >
        <CalendarDays />
        {children ??
          dateFor(value).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={label}
        description="Escolha uma data. Use as setas para navegar pelos dias."
      >
        <div className="mx-auto max-w-sm space-y-3">
          <div className="flex items-center gap-2">
            <Button
              size="icon"
              variant="ghost"
              aria-label="Mês anterior"
              onClick={() => shiftMonth(-1)}
            >
              <ChevronLeft />
            </Button>
            <label className="min-w-0 flex-1 text-xs text-muted-foreground">
              Mês
              <select
                aria-label="Mês"
                className="pomi-focus block h-10 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
                value={monthDate.getUTCMonth()}
                onChange={(event) => {
                  const next = new Date(monthDate)
                  next.setUTCMonth(Number(event.target.value))
                  setMonth(keyFor(next).slice(0, 7))
                }}
              >
                {Array.from({ length: 12 }, (_, index) => (
                  <option key={index} value={index}>
                    {new Intl.DateTimeFormat('pt-BR', {
                      month: 'long',
                      timeZone: 'UTC',
                    }).format(new Date(Date.UTC(2026, index, 1)))}
                  </option>
                ))}
              </select>
            </label>
            <label className="w-20 text-xs text-muted-foreground">
              Ano
              <input
                aria-label="Ano"
                type="number"
                min="1900"
                max="9999"
                value={yearText}
                className="pomi-focus block h-10 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
                onChange={(event) => setYearText(event.target.value)}
                onBlur={() => {
                  const year = Number(yearText)
                  if (Number.isInteger(year) && year >= 1900 && year <= 9999) {
                    const next = new Date(monthDate)
                    next.setUTCFullYear(year)
                    setMonth(keyFor(next).slice(0, 7))
                  } else setYearText(String(monthDate.getUTCFullYear()))
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    event.currentTarget.blur()
                  }
                }}
              />
            </label>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Próximo mês"
              onClick={() => shiftMonth(1)}
            >
              <ChevronRight />
            </Button>
          </div>
          <div
            role="group"
            aria-label="Dias do mês"
            className="grid grid-cols-7 gap-1"
          >
            {['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((day) => (
              <span
                key={day}
                className="py-1 text-center text-xs text-muted-foreground"
              >
                {day}
              </span>
            ))}
            {dates.map((date) => {
              const key = keyFor(date)
              return (
                <Button
                  key={key}
                  id={`${id}-${key}`}
                  size="icon"
                  variant={key === value ? 'default' : 'ghost'}
                  className={`min-h-11 w-full ${date.getUTCMonth() !== monthDate.getUTCMonth() ? 'text-muted-foreground' : ''}`}
                  aria-label={fullLabel(date)}
                  aria-pressed={key === value}
                  tabIndex={
                    key === focusedDate ||
                    (!focusedDate.startsWith(month) &&
                      date.getUTCDate() === 1 &&
                      date.getUTCMonth() === monthDate.getUTCMonth())
                      ? 0
                      : -1
                  }
                  onKeyDown={(event) => {
                    const offsets: Record<string, number> = {
                      ArrowLeft: -1,
                      ArrowRight: 1,
                      ArrowUp: -7,
                      ArrowDown: 7,
                      Home: -((date.getUTCDay() + 6) % 7),
                      End: 6 - ((date.getUTCDay() + 6) % 7),
                    }
                    if (event.key in offsets) {
                      event.preventDefault()
                      const next = new Date(date)
                      next.setUTCDate(next.getUTCDate() + offsets[event.key])
                      setFocusedDate(keyFor(next))
                      setYearText(String(next.getUTCFullYear()))
                      setMonth(keyFor(next).slice(0, 7))
                      window.requestAnimationFrame(() =>
                        document
                          .getElementById(`${id}-${keyFor(next)}`)
                          ?.focus(),
                      )
                    }
                  }}
                  onClick={() => {
                    onChange(key)
                    setOpen(false)
                  }}
                >
                  {date.getUTCDate()}
                </Button>
              )
            })}
          </div>
        </div>
      </ResponsiveDialog>
    </>
  )
}
