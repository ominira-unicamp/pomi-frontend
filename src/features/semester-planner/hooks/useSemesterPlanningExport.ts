import { useEffect, useRef, useState } from 'react'
import type { ResolvedTheme } from '@/components/ThemeProvider'

export const exportMaxPixels = 24_000_000
export const exportMaxDimension = 8192

export function useSemesterPlanningExport(
  initialTheme: ResolvedTheme,
  compositionKey = '',
  pixelRatio = 2,
) {
  const [{ theme, attempt }, setRequest] = useState({
    theme: initialTheme,
    attempt: 0,
  })
  const captureRef = useRef<HTMLDivElement>(null)
  const [result, setResult] = useState<{
    url?: string
    error?: string
    key: string
    width?: number
    height?: number
  }>()
  const key = `${theme}:${attempt}:${compositionKey}:${pixelRatio}`
  useEffect(() => {
    const controller = new AbortController()
    const isCancelled = () => controller.signal.aborted
    let objectUrl: string | undefined
    let snapshotStage: HTMLDivElement | undefined
    async function generate() {
      try {
        const { toBlob } = await import('html-to-image')
        await document.fonts.ready
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve()),
        )
        const node = captureRef.current
        if (isCancelled() || !node) return
        await Promise.all(
          Array.from(node.querySelectorAll('img')).map(async (img) => {
            if (typeof img.decode === 'function') await img.decode()
          }),
        )
        if (isCancelled()) return
        const width = Math.ceil(
          node.getBoundingClientRect().width ||
            parseFloat(node.style.width) ||
            1200,
        )
        const height = Math.ceil(node.scrollHeight)
        if (
          Array.from(
            node.querySelectorAll<HTMLElement>('.semester-export-block'),
          ).some(
            (block) =>
              block.scrollWidth > block.clientWidth + 1 ||
              block.scrollHeight > block.clientHeight + 1,
          )
        ) {
          setResult({
            key,
            error:
              'Alguns encontros não cabem na grade com texto legível. Use o modelo Agenda por dia para preservar todos os detalhes.',
          })
          return
        }
        const targetHeight = Number(node.dataset.targetHeight)
        if (targetHeight && height > targetHeight + 1) {
          setResult({
            key,
            error:
              'O conteúdo não cabe nesta proporção sem reduzir a legibilidade. Use proporção automática, outra proporção ou outro modelo.',
          })
          return
        }
        const outputWidth = width * pixelRatio
        const outputHeight = height * pixelRatio
        if (
          outputWidth > exportMaxDimension ||
          outputHeight > exportMaxDimension ||
          outputWidth * outputHeight > exportMaxPixels
        ) {
          setResult({
            key,
            error:
              'A imagem ultrapassa o limite de 8192px por lado ou 24 milhões de pixels. Escolha qualidade menor, compactação ou outro modelo.',
          })
          return
        }
        snapshotStage = document.createElement('div')
        snapshotStage.className = 'semester-export-stage'
        snapshotStage.setAttribute('aria-hidden', 'true')
        const snapshot = node.cloneNode(true) as HTMLDivElement
        snapshotStage.appendChild(snapshot)
        document.body.appendChild(snapshotStage)
        const blob = await toBlob(snapshot, {
          pixelRatio,
          width,
          height,
          skipAutoScale: true,
        })
        if (isCancelled()) return
        if (!blob) throw new Error('Empty image')
        objectUrl = URL.createObjectURL(blob)
        setResult({
          url: objectUrl,
          key,
          width: outputWidth,
          height: outputHeight,
        })
      } catch {
        if (!isCancelled())
          setResult({
            error:
              'Não foi possível gerar o PNG. Tente novamente ou escolha qualidade menor.',
            key,
          })
      } finally {
        snapshotStage?.remove()
      }
    }
    void generate()
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [key, pixelRatio, theme])
  const current = result?.key === key ? result : undefined
  return {
    captureRef,
    url: current?.url,
    error: current?.error,
    width: current?.width,
    height: current?.height,
    isGenerating: !current,
    theme,
    setTheme: (nextTheme: ResolvedTheme) =>
      setRequest((value) => ({ theme: nextTheme, attempt: value.attempt + 1 })),
    retry: () =>
      setRequest((value) => ({ ...value, attempt: value.attempt + 1 })),
  }
}
