const MAX_INPUT_BYTES = 25 * 1024 * 1024
const DISPLAY_MAX_EDGE = 1600
const THUMB_MAX_EDGE = 480
const DISPLAY_QUALITY = 0.78
const THUMB_QUALITY = 0.7
const COVER_MAX_EDGE = 1600
const COVER_QUALITY = 0.85
const POSTER_MAX_EDGE = 2400
const POSTER_QUALITY = 0.9
const POSTER_MAX_BYTES = 3 * 1024 * 1024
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

export interface ProcessedAsset {
  blob: Blob
  width: number
  height: number
  originalBytes: number
  bytes: number
  mimeType: 'image/webp' | 'image/jpeg'
  luminance: number
  suggestedOverlay: number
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
  crop?: { sx: number; sy: number; sW: number; sH: number },
): Promise<{ blob: Blob; mimeType: 'image/webp' | 'image/jpeg' }> {
  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable')
  }

  // Drawing pixel data onto a fresh canvas strips all EXIF/GPS metadata
  if (crop) {
    ctx.drawImage(
      bitmap,
      crop.sx,
      crop.sy,
      crop.sW,
      crop.sH,
      0,
      0,
      targetW,
      targetH,
    )
  } else {
    ctx.drawImage(bitmap, 0, 0, targetW, targetH)
  }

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

function validateImageInput(file: File): void {
  if (!file.type.startsWith('image/')) {
    throw new Error(`"${file.name}" is not a supported image file.`)
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error(
      `"${file.name}" is ${formatBytes(file.size)} (max 25 MB).`,
    )
  }
}

/**
 * Measures mean perceived luminance (0..1) of an image Blob using Rec. 709 weights.
 */
export async function measureLuminance(blob: Blob): Promise<number> {
  const bitmap = await decodeBitmap(blob)
  try {
    const sampleSize = 64
    const dims = fitDimensions(bitmap.width, bitmap.height, sampleSize)
    const canvas = document.createElement('canvas')
    canvas.width = dims.width
    canvas.height = dims.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return 0.35

    ctx.drawImage(bitmap, 0, 0, dims.width, dims.height)
    const { data } = ctx.getImageData(0, 0, dims.width, dims.height)
    let sum = 0
    const pixels = data.length / 4
    if (pixels === 0) return 0.35

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] / 255
      const g = data[i + 1] / 255
      const b = data[i + 2] / 255
      sum += 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    return Math.min(1, Math.max(0, sum / pixels))
  } finally {
    bitmap.close()
  }
}

export function suggestOverlayFromLuminance(luminance: number): number {
  // Brighter images need a stronger dark scrim so ivory/gold text stays legible
  const raw = 0.28 + luminance * 0.55
  return Math.round(Math.min(0.85, Math.max(0.25, raw)) * 20) / 20
}

export interface ProcessCoverOptions {
  maxEdge?: number
  square?: boolean
}

export async function processCoverFile(
  file: File,
  options?: ProcessCoverOptions,
): Promise<ProcessedAsset> {
  validateImageInput(file)
  const bitmap = await decodeBitmap(file)
  try {
    const maxEdge = options?.maxEdge ?? COVER_MAX_EDGE
    let dims: { width: number; height: number }
    let crop: { sx: number; sy: number; sW: number; sH: number } | undefined

    if (options?.square) {
      const side = Math.min(bitmap.width, bitmap.height)
      const target = Math.max(1, Math.min(side, maxEdge))
      dims = { width: target, height: target }
      crop = {
        sx: Math.floor((bitmap.width - side) / 2),
        sy: Math.floor((bitmap.height - side) / 2),
        sW: side,
        sH: side,
      }
    } else {
      dims = fitDimensions(bitmap.width, bitmap.height, maxEdge)
    }

    const encoded = await encodeCanvas(
      bitmap,
      dims.width,
      dims.height,
      COVER_QUALITY,
      crop,
    )
    const luminance = await measureLuminance(encoded.blob)
    return {
      blob: encoded.blob,
      width: dims.width,
      height: dims.height,
      originalBytes: file.size,
      bytes: encoded.blob.size,
      mimeType: encoded.mimeType,
      luminance,
      suggestedOverlay: suggestOverlayFromLuminance(luminance),
      summaryLabel: `${formatBytes(file.size)} -> ${formatBytes(encoded.blob.size)}`,
    }
  } finally {
    bitmap.close()
  }
}

export async function processPosterFile(file: File): Promise<ProcessedAsset> {
  validateImageInput(file)
  const bitmap = await decodeBitmap(file)
  try {
    const edgeSteps = [POSTER_MAX_EDGE, 2048, 1792, 1536, 1280]
    let chosen: {
      blob: Blob
      mimeType: 'image/webp' | 'image/jpeg'
      width: number
      height: number
    } | null = null

    for (const edge of edgeSteps) {
      const dims = fitDimensions(bitmap.width, bitmap.height, edge)
      // Never recompress below POSTER_QUALITY (0.9); only reduce dimensions if >= 3 MB
      const encoded = await encodeCanvas(
        bitmap,
        dims.width,
        dims.height,
        POSTER_QUALITY,
      )
      chosen = { ...encoded, width: dims.width, height: dims.height }
      if (encoded.blob.size < POSTER_MAX_BYTES) {
        break
      }
      if (dims.width === bitmap.width && dims.height === bitmap.height) {
        // Image is already smaller than this edge step
        continue
      }
    }

    if (!chosen || chosen.blob.size >= POSTER_MAX_BYTES) {
      throw new Error(
        'Poster image exceeds 3 MB at quality 0.9. Try a slightly simpler image.',
      )
    }

    const luminance = await measureLuminance(chosen.blob)
    return {
      blob: chosen.blob,
      width: chosen.width,
      height: chosen.height,
      originalBytes: file.size,
      bytes: chosen.blob.size,
      mimeType: chosen.mimeType,
      luminance,
      suggestedOverlay: suggestOverlayFromLuminance(luminance),
      summaryLabel: `${formatBytes(file.size)} -> ${formatBytes(chosen.blob.size)}`,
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
