import { useId } from 'react'

import { cn } from '@/lib/utils'

export function InlineSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: ReadonlyArray<
    Readonly<{ value: string; label: string; disabled?: boolean }>
  >
  onChange: (value: string) => void
}) {
  const groupName = useId()
  return (
    <div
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
            name={groupName}
            value={option.value}
            checked={value === option.value}
            disabled={option.disabled}
            onChange={() => onChange(option.value)}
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
  )
}
