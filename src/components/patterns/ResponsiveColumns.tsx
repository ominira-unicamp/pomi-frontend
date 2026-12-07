import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'

type ColumnItem = {
  id: string
  column: 'main' | 'secondary'
  desktopOrder?: number
  content: ReactNode
}

export function ResponsiveColumns({
  items,
}: {
  items: ReadonlyArray<ColumnItem>
}) {
  const root = useRef<HTMLDivElement>(null)
  const main = useRef<HTMLDivElement>(null)
  const secondary = useRef<HTMLDivElement>(null)
  const containers = useRef(new Map<string, HTMLDivElement>())
  const [wide, setWide] = useState(false)
  for (const item of items) {
    if (!containers.current.has(item.id)) {
      const container = document.createElement('div')
      container.className = 'min-w-0 empty:hidden'
      containers.current.set(item.id, container)
    }
  }
  useLayoutEffect(() => {
    if (!root.current) return
    const measure = () =>
      setWide(root.current!.getBoundingClientRect().width >= 960)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    const focused = document.activeElement
    for (const column of ['main', 'secondary'] as const) {
      const target = column === 'main' ? main.current : secondary.current
      if (!target) continue
      const visible = items.filter((item) =>
        wide ? item.column === column : column === 'main',
      )
      if (wide)
        visible.sort(
          (left, right) =>
            (left.desktopOrder ?? items.indexOf(left)) -
            (right.desktopOrder ?? items.indexOf(right)),
        )
      visible.forEach((item, index) => {
        const container = containers.current.get(item.id)!
        if (target.children[index] !== container)
          target.insertBefore(container, target.children[index] ?? null)
      })
    }
    if (
      focused instanceof HTMLElement &&
      focused !== document.body &&
      focused.isConnected &&
      document.activeElement !== focused
    )
      focused.focus({ preventScroll: true })
  })
  return (
    <div ref={root}>
      <div
        className={
          wide
            ? 'grid grid-cols-[minmax(0,7fr)_minmax(0,3fr)] items-start gap-7'
            : 'block'
        }
      >
        <div ref={main} className="flex min-w-0 flex-col gap-6" />
        <div
          ref={secondary}
          className={wide ? 'flex min-w-0 flex-col gap-6' : 'hidden'}
        />
      </div>
      {items.map((item) =>
        createPortal(item.content, containers.current.get(item.id)!, item.id),
      )}
    </div>
  )
}
