import { Minus, Move, Plus, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { cropRegion, renderCrop } from './imageCrop'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'

export function ImageCropPicker({
  onChange,
  onEditingChange,
  disabled = false,
  resetKey,
  compact = false,
}: {
  onChange: (file: File) => void
  onEditingChange?: (editing: boolean) => void
  disabled?: boolean
  resetKey?: string
  compact?: boolean
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const confirmed = useRef<{
    source: File
    zoom: number
    x: number
    y: number
  } | null>(null)
  const generation = useRef(0)
  const processing = useRef(false)
  const [source, setSource] = useState<File>()
  const [url, setUrl] = useState('')
  const [open, setOpen] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [x, setX] = useState(0)
  const [y, setY] = useState(0)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dimensions, setDimensions] = useState({ width: 1, height: 1 })
  const cropFrame = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)
  const image = useRef<HTMLImageElement>(null)
  const drag = useRef<{
    x: number
    y: number
    startX: number
    startY: number
  } | null>(null)
  useEffect(() => {
    if (!source) {
      setUrl('')
      return
    }
    const value = URL.createObjectURL(source)
    setUrl(value)
    return () => URL.revokeObjectURL(value)
  }, [source])
  useEffect(() => {
    generation.current += 1
    confirmed.current = null
    setSource(undefined)
    setOpen(false)
    setError('')
  }, [resetKey])
  useEffect(() => {
    onEditingChange?.(open)
    return () => onEditingChange?.(false)
  }, [open, onEditingChange])
  useEffect(
    () => () => {
      generation.current += 1
    },
    [],
  )
  const selectionRef = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element) return
      const handleWheel = (event: WheelEvent) => {
        if (busy || !ready || event.deltaY === 0) return
        event.preventDefault()
        const unit =
          event.deltaMode === 1
            ? 16
            : event.deltaMode === 2
              ? element.clientHeight
              : 1
        const delta = Math.max(-100, Math.min(100, event.deltaY * unit))
        setZoom((value) => Math.max(1, Math.min(3, value - delta / 1000)))
      }
      element.addEventListener('wheel', handleWheel, { passive: false })
      return () => element.removeEventListener('wheel', handleWheel)
    },
    [busy, ready],
  )
  const cancel = () => {
    if (processing.current) return
    const saved = confirmed.current
    setSource(saved?.source)
    setZoom(saved?.zoom ?? 1)
    setX(saved?.x ?? 0)
    setY(saved?.y ?? 0)
    setError('')
    setOpen(false)
  }
  const region = cropRegion(dimensions.width, dimensions.height, zoom, x, y)
  const clamp = (value: number) => Math.max(-100, Math.min(100, value))
  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className={compact ? 'sr-only' : 'block text-sm font-bold'}
      >
        Escolher imagem
      </label>
      <input
        ref={input}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled || busy}
        className={compact ? 'sr-only' : 'block w-full max-w-72 text-sm'}
        tabIndex={compact ? -1 : undefined}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            setError('Escolha uma imagem JPEG, PNG ou WebP.')
            return
          }
          if (file.size > 5 * 1024 * 1024) {
            setError('A imagem deve ter no máximo 5 MiB.')
            return
          }
          setError('')
          setReady(false)
          setSource(file)
          setZoom(1)
          setX(0)
          setY(0)
          setOpen(true)
        }}
      />
      {compact && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || busy}
          onClick={() => input.current?.click()}
        >
          Alterar foto
        </Button>
      )}
      {source && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || busy}
          onClick={() => {
            setReady(false)
            setOpen(true)
          }}
        >
          Ajustar novamente
        </Button>
      )}
      <ResponsiveDialog
        open={open}
        dialogContentClassName="flex max-h-[90dvh] flex-col overflow-hidden"
        bodyClassName="min-h-0 overflow-y-auto"
        onOpenChange={(value) => {
          if (!value) cancel()
        }}
        title="Ajustar imagem"
        description="Arraste a imagem para ajustar o enquadramento."
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={cancel}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={!ready || busy}
              onClick={async () => {
                if (!image.current || processing.current) return
                const version = generation.current
                processing.current = true
                setBusy(true)
                setError('')
                try {
                  const file = await renderCrop(image.current, zoom, x, y)
                  if (version !== generation.current) return
                  confirmed.current = source ? { source, zoom, x, y } : null
                  onChange(file)
                  setOpen(false)
                } catch {
                  setError(
                    'Não foi possível preparar a imagem. Tente novamente.',
                  )
                } finally {
                  processing.current = false
                  setBusy(false)
                }
              }}
            >
              {busy ? 'Preparando…' : 'Usar imagem'}
            </Button>
          </div>
        }
      >
        <div className="space-y-3 pb-3">
          <div
            ref={selectionRef}
            role="group"
            tabIndex={0}
            aria-label="Enquadramento da imagem. Use as setas para posicionar."
            aria-busy={busy}
            className={`pomi-focus relative grid h-[clamp(10rem,36dvh,17rem)] w-full touch-none select-none place-items-center overflow-hidden rounded-md border border-border bg-muted ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
            onKeyDown={(event) => {
              if (busy) return
              if (
                ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(
                  event.key,
                )
              )
                event.preventDefault()
              if (event.key === 'ArrowLeft') setX((value) => clamp(value - 5))
              if (event.key === 'ArrowRight') setX((value) => clamp(value + 5))
              if (event.key === 'ArrowUp') setY((value) => clamp(value - 5))
              if (event.key === 'ArrowDown') setY((value) => clamp(value + 5))
            }}
            onPointerDown={(event) => {
              if (busy || !ready) return
              event.preventDefault()
              event.currentTarget.focus({ preventScroll: true })
              event.currentTarget.setPointerCapture(event.pointerId)
              pointers.current.set(event.pointerId, {
                x: event.clientX,
                y: event.clientY,
              })
              setDragging(true)
              if (pointers.current.size === 2) {
                const [first, second] = [...pointers.current.values()]
                pinch.current = {
                  distance: Math.hypot(first.x - second.x, first.y - second.y),
                  zoom,
                }
                drag.current = null
              } else if (pointers.current.size === 1) {
                drag.current = {
                  x: event.clientX,
                  y: event.clientY,
                  startX: x,
                  startY: y,
                }
              }
            }}
            onPointerUp={(event) => {
              pointers.current.delete(event.pointerId)
              pinch.current = null
              const remaining = [...pointers.current.values()].at(0)
              drag.current = remaining
                ? { x: remaining.x, y: remaining.y, startX: x, startY: y }
                : null
              setDragging(pointers.current.size > 0)
            }}
            onPointerCancel={() => {
              pointers.current.clear()
              pinch.current = null
              drag.current = null
              setDragging(false)
            }}
            onLostPointerCapture={(event) => {
              pointers.current.delete(event.pointerId)
              if (!pointers.current.size) {
                drag.current = null
                pinch.current = null
                setDragging(false)
              }
            }}
            onPointerMove={(event) => {
              if (busy || !pointers.current.has(event.pointerId)) return
              pointers.current.set(event.pointerId, {
                x: event.clientX,
                y: event.clientY,
              })
              if (pointers.current.size === 2 && pinch.current) {
                const [first, second] = [...pointers.current.values()]
                if (pinch.current.distance > 0)
                  setZoom(
                    Math.max(
                      1,
                      Math.min(
                        3,
                        (pinch.current.zoom *
                          Math.hypot(first.x - second.x, first.y - second.y)) /
                          pinch.current.distance,
                      ),
                    ),
                  )
                return
              }
              const start = drag.current
              if (!start || !cropFrame.current) return
              const scale = cropFrame.current.clientWidth / region.size
              if (dimensions.width > region.size)
                setX(
                  clamp(
                    start.startX -
                      ((event.clientX - start.x) * 200) /
                        ((dimensions.width - region.size) * scale),
                  ),
                )
              if (dimensions.height > region.size)
                setY(
                  clamp(
                    start.startY -
                      ((event.clientY - start.y) * 200) /
                        ((dimensions.height - region.size) * scale),
                  ),
                )
            }}
          >
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full text-muted-foreground/20"
            >
              <defs>
                <pattern
                  id={`${id}-transparency`}
                  width="16"
                  height="16"
                  patternUnits="userSpaceOnUse"
                >
                  <path d="M0 0h8v8H0zM8 8h8v8H8z" fill="currentColor" />
                </pattern>
              </defs>
              <rect
                width="100%"
                height="100%"
                fill={`url(#${id}-transparency)`}
              />
            </svg>
            <div
              ref={cropFrame}
              className="pointer-events-none relative aspect-square w-[min(76%,29dvh,13.5rem)]"
            >
              {url && (
                <img
                  ref={image}
                  src={url}
                  alt="Prévia do enquadramento"
                  draggable={false}
                  className="pointer-events-none absolute max-w-none"
                  style={{
                    width: `${(dimensions.width / region.size) * 100}%`,
                    height: `${(dimensions.height / region.size) * 100}%`,
                    left: `${(-region.left / region.size) * 100}%`,
                    top: `${(-region.top / region.size) * 100}%`,
                  }}
                  onLoad={(event) => {
                    setDimensions({
                      width: event.currentTarget.naturalWidth,
                      height: event.currentTarget.naturalHeight,
                    })
                    setReady(true)
                  }}
                  onError={() => {
                    setReady(false)
                    setError('Não foi possível abrir esta imagem.')
                  }}
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full border-2 border-white outline outline-1 outline-black/80 shadow-[0_0_0_999px_rgb(0_0_0_/0.55)]"
              />
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-2 bottom-2 rounded-md bg-card p-1.5 text-card-foreground"
            >
              <Move className="size-4" />
            </span>
          </div>
          <div>
            <div className="flex items-center justify-between text-sm font-bold">
              <label htmlFor={`${id}-zoom`}>Zoom</label>
              <output
                htmlFor={`${id}-zoom`}
                className="tabular-nums text-muted-foreground"
              >
                {Math.round(zoom * 100)}%
              </output>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Diminuir zoom"
                disabled={busy || zoom <= 1}
                onClick={() => setZoom((value) => Math.max(1, value - 0.1))}
              >
                <Minus />
              </Button>
              <Slider
                id={`${id}-zoom`}
                aria-label="Zoom"
                aria-valuetext={`${Math.round(zoom * 100)}% do enquadramento inicial`}
                className="flex-1"
                min={1}
                max={3}
                step={0.01}
                value={zoom}
                disabled={busy}
                onChange={(event) => setZoom(Number(event.target.value))}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Aumentar zoom"
                disabled={busy || zoom >= 3}
                onClick={() => setZoom((value) => Math.min(3, value + 0.1))}
              >
                <Plus />
              </Button>
            </div>
          </div>
          <div className="relative">
            <details className="min-w-0">
              <summary className="pomi-focus min-h-11 cursor-pointer rounded-md py-3 pr-28 text-sm font-bold">
                Ajustes de posição
              </summary>
              <p
                id={`${id}-keyboard`}
                className="text-xs text-muted-foreground"
              >
                Use as setas sobre a imagem ou os controles abaixo.
              </p>
              {(
                [
                  ['Horizontal', 'Posição horizontal', x, setX],
                  ['Vertical', 'Posição vertical', y, setY],
                ] as const
              ).map(([label, accessibleLabel, value, setter]) => (
                <label key={label} className="block text-xs font-bold">
                  {label}
                  <Slider
                    aria-label={accessibleLabel}
                    min={-100}
                    max={100}
                    step={1}
                    value={value}
                    disabled={busy}
                    onChange={(event) => setter(Number(event.target.value))}
                  />
                </label>
              ))}
            </details>
            <Button
              type="button"
              variant="ghost"
              aria-label="Restaurar enquadramento"
              className="absolute top-0 right-0 min-h-11 px-2 text-xs"
              disabled={busy}
              onClick={() => {
                setZoom(1)
                setX(0)
                setY(0)
              }}
            >
              <RotateCcw />
              Restaurar
            </Button>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
      </ResponsiveDialog>
      {!open && error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
