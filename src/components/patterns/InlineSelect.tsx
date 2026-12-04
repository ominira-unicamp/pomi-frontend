import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'

import { cn } from '@/lib/utils'

export function InlineSelect({
  id,
  label,
  value,
  options,
  onChange,
  disabled,
  placeholder = 'Selecione uma opção',
  alwaysOpen = false,
  describedBy,
}: {
  id?: string
  label: string
  value: string
  options: ReadonlyArray<
    Readonly<{ value: string; label: string; disabled?: boolean }>
  >
  onChange: (value: string) => void
  disabled?: boolean
  placeholder?: string
  alwaysOpen?: boolean
  describedBy?: string
}) {
  const generatedId = useId()
  const listId = `${generatedId}-list`
  const [open, setOpen] = useState(false)
  const expanded = alwaysOpen || open
  return (
    <div
      data-inline-select-open={open && !alwaysOpen}
      className="min-w-0"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open && !alwaysOpen) {
          event.preventDefault()
          event.stopPropagation()
          setOpen(false)
          document.getElementById(id ?? generatedId)?.focus()
        }
      }}
    >
      {!alwaysOpen && (
        <button
          id={id ?? generatedId}
          type="button"
          aria-label={label}
          aria-describedby={describedBy}
          aria-expanded={expanded}
          aria-controls={listId}
          disabled={disabled}
          className="pomi-focus flex min-h-10 w-full items-center justify-between gap-2 rounded-md border-2 border-input bg-background px-3 py-2 text-left text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => setOpen(!open)}
        >
          <span>
            {options.find((option) => option.value === value)?.label ??
              placeholder}
          </span>
          <ChevronDown className="size-4 shrink-0" />
        </button>
      )}
      {expanded && !disabled && (
        <div
          id={listId}
          role="radiogroup"
          aria-label={label}
          className="mt-1 max-h-56 overflow-y-auto rounded-md border-2 border-border bg-card p-1"
        >
          {options.map((option) => (
            <label
              key={option.value}
              className={cn(
                'flex min-h-10 cursor-pointer items-center gap-3 rounded-sm px-3 py-2 text-sm font-semibold hover:bg-muted',
                option.disabled && 'cursor-not-allowed opacity-50',
              )}
            >
              <input
                type="radio"
                name={generatedId}
                value={option.value}
                checked={value === option.value}
                disabled={option.disabled}
                onChange={() => {
                  onChange(option.value)
                  if (!alwaysOpen) {
                    setOpen(false)
                    document.getElementById(id ?? generatedId)?.focus()
                  }
                }}
              />
              <span>{option.label}</span>
            </label>
          ))}
          {!options.length && (
            <p className="px-3 py-2 text-sm text-muted-foreground">
              Nenhuma opção disponível.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
