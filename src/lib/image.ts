const MAX_INPUT_BYTES = 25 * 1024 * 1024
const DISPLAY_MAX_EDGE = 1600
const THUMB_MAX_EDGE = 480
const DISPLAY_QUALITY = 0.78
const THUMB_QUALITY = 0.7
const DOWNLOAD_JPEG_QUALITY = 0.92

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

async function decodeBitmap(source: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(source, { imageOrientation: 'from-image' })
  } catch {
    return await createImageBitmap(source)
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

async function convertBlobToJpeg(source: Blob): Promise<Blob> {
  const bitmap = await decodeBitmap(source)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable')
    }
    ctx.drawImage(bitmap, 0, 0)
    const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', DOWNLOAD_JPEG_QUALITY)
    if (!jpegBlob) {
      throw new Error('Could not encode JPEG image')
    }
    return jpegBlob
  } finally {
    bitmap.close()
  }
}

export async function downloadImageAsJpeg(
  url: string,
  filename: string,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const response = await fetch(
    url,
    url.startsWith('blob:') ? undefined : { mode: 'cors' },
  )
  if (!response.ok) {
    throw new Error(`Image fetch failed (${response.status})`)
  }
  const srcBlob = await response.blob()
  const jpegBlob = await convertBlobToJpeg(srcBlob)
  const file = new File([jpegBlob], filename, { type: 'image/jpeg' })

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled'
      }
      throw err
    }
  }

  const objectUrl = URL.createObjectURL(jpegBlob)
  try {
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename
    link.rel = 'noopener'
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
  }
  return 'downloaded'
}
