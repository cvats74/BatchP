import QRCode from 'qrcode'
import { formatMoney, roundMoney } from './money'

export interface BuildQrImageInput {
  upiLink: string
  payeeName: string
  upiId: string
  amount: number
  includeAmount: boolean
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export function buildSafeQrFilename(
  amount: number,
  includeAmount: boolean,
): string {
  const cleanAmount = includeAmount && amount > 0 ? Math.round(amount) : null
  const suffix = cleanAmount ? `-${cleanAmount}` : ''
  return `monty-trip-upi-qr${suffix}.png`
    .toLowerCase()
    .replace(/[^a-z0-9-.]/g, '-')
}

export async function buildQrImageBlob({
  upiLink,
  payeeName,
  upiId,
  amount,
  includeAmount,
}: BuildQrImageInput): Promise<Blob> {
  const width = 1080
  const height = 1350
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.')
  }

  // Navy backdrop with subtle radial glow
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height)
  bgGrad.addColorStop(0, '#0B1026')
  bgGrad.addColorStop(0.55, '#121A3D')
  bgGrad.addColorStop(1, '#080C1E')
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, width, height)

  const glow = ctx.createRadialGradient(540, 480, 60, 540, 480, 540)
  glow.addColorStop(0, 'rgba(34, 211, 238, 0.14)')
  glow.addColorStop(0.6, 'rgba(212, 175, 55, 0.08)')
  glow.addColorStop(1, 'rgba(11, 16, 38, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)

  // Hairline gold frame
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.42)'
  ctx.lineWidth = 3
  drawRoundedRect(ctx, 44, 44, width - 88, height - 88, 36)
  ctx.stroke()

  // Header: Pay {payeeName}
  ctx.textAlign = 'center'
  ctx.fillStyle = '#D4AF37'
  ctx.font = '600 28px Inter, -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText('UPI PAYMENT', width / 2, 128)

  ctx.fillStyle = '#F4F1EA'
  ctx.font = '600 50px "Playfair Display", Georgia, serif'
  ctx.fillText(`Pay ${payeeName || 'Organiser'}`, width / 2, 198, width - 160)

  // Rounded light card holding the QR
  const cardSize = 780
  const cardX = (width - cardSize) / 2
  const cardY = 250
  ctx.fillStyle = '#F4F1EA'
  drawRoundedRect(ctx, cardX, cardY, cardSize, cardSize, 40)
  ctx.fill()

  const qrCanvas = document.createElement('canvas')
  await QRCode.toCanvas(qrCanvas, upiLink, {
    width: 720,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0B1026',
      light: '#F4F1EA',
    },
  })
  ctx.drawImage(qrCanvas, cardX + 30, cardY + 30, 720, 720)

  let nextY = cardY + cardSize + 84

  if (includeAmount && roundMoney(amount) > 0) {
    ctx.fillStyle = '#F4F1EA'
    ctx.font = '700 68px Inter, -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillText(formatMoney(amount), width / 2, nextY)
    nextY += 60
  }

  ctx.fillStyle = '#22D3EE'
  ctx.font = '500 34px Inter, -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText(upiId, width / 2, nextY, width - 140)

  ctx.fillStyle = '#B8C0D8'
  ctx.font = '400 28px Inter, -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText(
    "Monty's Bachelor Weekend - scan with any UPI app",
    width / 2,
    height - 96,
  )

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Could not encode QR image.'))
      },
      'image/png',
      0.95,
    )
  })
}

export async function saveQrImageBlob(
  blob: Blob,
  filename: string,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const safeName = filename.toLowerCase().replace(/[^a-z0-9-.]/g, '-')

  if (typeof navigator !== 'undefined' && typeof File !== 'undefined') {
    const file = new File([blob], safeName, { type: 'image/png' })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: 'UPI QR Code',
        })
        return 'shared'
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return 'cancelled'
        }
        // Fall back to anchor download if share fails
      }
    }
  }

  const url = URL.createObjectURL(blob)
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = safeName
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1500)
  }
  return 'downloaded'
}
