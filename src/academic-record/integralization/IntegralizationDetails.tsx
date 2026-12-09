import { useState } from 'react'
import type { ReactNode, Ref } from 'react'

export function IntegralizationDetails({
  summary,
  ref,
  children,
  className,
  initiallyOpen = false,
}: {
  ref?: Ref<HTMLDetailsElement>
  summary: ReactNode
  children: () => ReactNode
  className?: string
  initiallyOpen?: boolean
}) {
  const [open, setOpen] = useState(initiallyOpen)
  return (
    <details
      ref={ref}
      className={className}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      {summary}
      {open && children()}
    </details>
  )
}
