const MAX_INPUT_BYTES = 25 * 1024 * 1024
const DISPLAY_MAX_EDGE = 1600
const THUMB_MAX_EDGE = 480
const DISPLAY_QUALITY = 0.78
const THUMB_QUALITY = 0.7

export interface ProcessedImage {
  displayBlob: Blob
  thumbBlob: Blob
  width: number
  height: number
  originalBytes: number
  displayBytes: number
  thumbBytes: number
  mimeType: 'image/webp' | 'image/jpeg'
  summaryLabel: string
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${Math.round(kb)} KB`
  const mb = kb / 1024
  return `${mb.toFixed(1)} MB`
}

async function decodeBitmap(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return await createImageBitmap(file)
  }
}

function fitDimensions(
  srcW: number,
  srcH: number,
  maxEdge: number,
): { width: number; height: number } {
  const longest = Math.max(srcW, srcH)
  if (longest <= maxEdge) {
    return { width: srcW, height: srcH }
  }
  const scale = maxEdge / longest
  return {
    width: Math.max(1, Math.round(srcW * scale)),
    height: Math.max(1, Math.round(srcH * scale)),
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: 'image/webp' | 'image/jpeg',
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality)
  })
}

async function encodeCanvas(
  bitmap: ImageBitmap,
  targetW: number,
  targetH: number,
  quality: number,
): Promise<{ blob: Blob; mimeType: 'image/webp' | 'image/jpeg' }> {
  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable')
  }

  // Drawing pixel data onto a fresh canvas strips all EXIF/GPS metadata
  ctx.drawImage(bitmap, 0, 0, targetW, targetH)

  const webpBlob = await canvasToBlob(canvas, 'image/webp', quality)
  if (webpBlob && webpBlob.type === 'image/webp') {
    return { blob: webpBlob, mimeType: 'image/webp' }
  }

  const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', quality)
  if (!jpegBlob) {
    throw new Error('Could not encode image')
  }
  return { blob: jpegBlob, mimeType: 'image/jpeg' }
}

export async function processImageFile(file: File): Promise<ProcessedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error(`"${file.name}" is not a supported image file.`)
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error(
      `"${file.name}" is ${formatBytes(file.size)} (max 25 MB).`,
    )
  }

  const bitmap = await decodeBitmap(file)
  try {
    const displayDims = fitDimensions(
      bitmap.width,
      bitmap.height,
      DISPLAY_MAX_EDGE,
    )
    const thumbDims = fitDimensions(
      bitmap.width,
      bitmap.height,
      THUMB_MAX_EDGE,
    )

    const display = await encodeCanvas(
      bitmap,
      displayDims.width,
      displayDims.height,
      DISPLAY_QUALITY,
    )
    const thumb = await encodeCanvas(
      bitmap,
      thumbDims.width,
      thumbDims.height,
      THUMB_QUALITY,
    )

    return {
      displayBlob: display.blob,
      thumbBlob: thumb.blob,
      width: displayDims.width,
      height: displayDims.height,
      originalBytes: file.size,
      displayBytes: display.blob.size,
      thumbBytes: thumb.blob.size,
      mimeType: display.mimeType,
      summaryLabel: `${formatBytes(file.size)} -> ${formatBytes(display.blob.size)}`,
    }
  } finally {
    bitmap.close()
  }
}
