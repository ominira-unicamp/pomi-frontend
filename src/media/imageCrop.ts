export function cropRegion(
  width: number,
  height: number,
  zoom: number,
  x: number,
  y: number,
) {
  const size = Math.min(width, height) / zoom
  return {
    size,
    left: ((width - size) * (x + 100)) / 200,
    top: ((height - size) * (y + 100)) / 200,
  }
}

export async function renderCrop(
  image: HTMLImageElement,
  zoom: number,
  x: number,
  y: number,
) {
  const { size, left, top } = cropRegion(
    image.naturalWidth,
    image.naturalHeight,
    zoom,
    x,
    y,
  )
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.max(1, Math.min(512, Math.floor(size)))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas indisponível')
  context.drawImage(
    image,
    left,
    top,
    size,
    size,
    0,
    0,
    canvas.width,
    canvas.height,
  )
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (value) =>
        value ? resolve(value) : reject(new Error('Falha ao gerar imagem')),
      'image/png',
    ),
  )
  if (blob.size > 5 * 1024 * 1024) throw new Error('Imagem muito grande')
  return new File([blob], 'avatar.png', { type: 'image/png' })
}
