import { cn } from '@/lib/utils'

export function CompactVisual({
  code,
  credits,
  planned,
  className,
}: {
  code: string
  credits?: number
  planned?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-grid h-8 w-[5.75rem] shrink-0 grid-cols-[5ch_1fr] items-center gap-2 rounded-sm border-2 border-strong-border bg-background px-2 font-mono text-xs font-black text-foreground shadow-[2px_2px_0_var(--strong-border)] transition-colors',
        planned && 'border-primary bg-primary/12',
        className,
      )}
    >
      <span
        className={
          credits === undefined ? 'col-span-2 text-center' : 'text-center'
        }
      >
        {code}
      </span>
      {credits !== undefined && (
        <span className="text-right">({String(credits).padStart(2, '0')})</span>
      )}
    </span>
  )
}
