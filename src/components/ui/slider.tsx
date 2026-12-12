import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Slider({
  min = 0,
  max = 100,
  value,
  className,
  disabled,
  ...props
}: Omit<ComponentProps<'input'>, 'type' | 'value' | 'min' | 'max'> & {
  value: number
  min?: number
  max?: number
}) {
  const progress =
    max > min
      ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100))
      : 0
  return (
    <span
      className={cn(
        'pomi-slider relative flex h-11 min-w-0 items-center',
        disabled && 'opacity-50',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-2 h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <span
          className="block h-full bg-primary"
          style={{ width: `${progress}%` }}
        />
      </span>
      <input
        {...props}
        type="range"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        className="pomi-focus relative h-11 w-full cursor-pointer appearance-none rounded-md bg-transparent disabled:cursor-not-allowed"
      />
    </span>
  )
}
