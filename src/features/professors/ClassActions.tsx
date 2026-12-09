import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { Class } from '@ominira/pomi-sdk/generated/data'
import { Button, buttonVariants } from '@/components/ui/button'

type Props = {
  items: ReadonlyArray<Class>
  context: string
  onOpenClass: (id: number) => void
}

export function ClassActions({ items, context, onOpenClass }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const measurement = useRef<HTMLDivElement>(null)
  const [compact, setCompact] = useState(items.length > 1)
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  useEffect(() => {
    const element = host.current!
    const row = measurement.current!
    const measure = () => {
      if (element.clientWidth > 0)
        setCompact(row.scrollWidth > element.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    observer.observe(row)
    if ('fonts' in document) void document.fonts.ready.then(measure)
    return () => observer.disconnect()
  }, [items])
  const actions = items.map((item) => (
    <Button
      key={item.id}
      id={`class-trigger-${id}-${item.id}`}
      size="sm"
      variant="outline"
      className="h-auto min-h-8 max-w-full whitespace-normal break-all py-1"
      aria-label={`Consultar turma ${item.code} de ${item.courseCode}`}
      onClick={(event) => {
        document
          .querySelectorAll('[data-class-focus]')
          .forEach((element) => element.removeAttribute('data-class-focus'))
        event.currentTarget.dataset.classFocus = String(item.id)
        onOpenClass(item.id)
      }}
    >
      {item.code}
    </Button>
  ))
  return (
    <div ref={host} className="relative min-w-0 max-w-full overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none invisible absolute top-0 left-0 h-0 max-w-full overflow-hidden"
      >
        <div ref={measurement} className="flex w-max items-center gap-1">
          <span className="mr-1 text-xs">Turmas</span>
          {items.map((item) => (
            <span
              key={item.id}
              className={buttonVariants({ size: 'sm', variant: 'outline' })}
            >
              {item.code}
            </span>
          ))}
        </div>
      </div>
      {compact ? (
        <>
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={id}
            aria-label={`${items.length} ${items.length === 1 ? 'turma' : 'turmas'} de ${context}`}
            className="pomi-focus inline-flex min-h-8 max-w-full items-center gap-1 rounded-sm text-left text-xs font-bold"
            onClick={() => setExpanded(!expanded)}
          >
            {items.length} {items.length === 1 ? 'turma' : 'turmas'}
            <ChevronDown
              aria-hidden="true"
              className={`size-4 shrink-0 ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
          <div id={id} hidden={!expanded} className="mt-1 flex flex-wrap gap-1">
            {actions}
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-xs text-muted-foreground">Turmas</span>
          {actions}
        </div>
      )}
    </div>
  )
}
