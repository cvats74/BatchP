import QRCode from 'qrcode'
import { roundMoney } from './money'

export type UpiPlatform = 'android' | 'ios' | 'desktop'

export interface UpiPayParams {
  upiId: string
  upiName?: string
  amount: number
  note?: string
  includeAmount?: boolean
}

export interface IosUpiAppOption {
  id: 'gpay' | 'phonepe' | 'paytm' | 'bhim'
  label: string
  url: string
}

export interface PendingUpiIntent {
  chargeId: string | null
  title: string
  amount: number
  timestamp: number
}

const UPI_ID_REGEX = /^[\w.-]{2,}@[a-zA-Z]{2,}$/
const PENDING_UPI_STORAGE_KEY = 'bachparty.pendingUpiIntent.v1'
const PENDING_UPI_TTL_MS = 30 * 60 * 1000

export function isValidUpiId(upiId: string | null | undefined): boolean {
  if (!upiId) return false
  return UPI_ID_REGEX.test(upiId.trim())
}

export function detectUpiPlatform(): UpiPlatform {
  if (typeof navigator === 'undefined') return 'desktop'
  const ua = navigator.userAgent || ''
  if (/android/i.test(ua)) return 'android'
  if (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  ) {
    return 'ios'
  }
  return 'desktop'
}

export function buildUpiQueryString({
  upiId,
  upiName,
  amount,
  note,
  includeAmount = true,
}: UpiPayParams): string {
  const pa = upiId.trim()
  const pn = (upiName || 'Trip Organiser').trim().slice(0, 50)
  const rawNote = (note || 'Monty trip payment').trim().replace(/\s+/g, ' ')
  const tn = rawNote.slice(0, 40)

  const pairs: Array<[string, string]> = [
    ['pa', pa],
    ['pn', pn],
  ]

  if (includeAmount && Number.isFinite(amount) && roundMoney(amount) > 0) {
    const safeAmount = Math.max(0.01, roundMoney(amount))
    pairs.push(['am', safeAmount.toFixed(2)])
  }

  pairs.push(['cu', 'INR'], ['tn', tn])

  return pairs
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&')
}

export function buildUpiLink(params: UpiPayParams): string {
  return `upi://pay?${buildUpiQueryString(params)}`
}

export function buildIosUpiAppLinks(params: UpiPayParams): IosUpiAppOption[] {
  const query = buildUpiQueryString(params)
  return [
    { id: 'gpay', label: 'Google Pay', url: `gpay://upi/pay?${query}` },
    { id: 'phonepe', label: 'PhonePe', url: `phonepe://pay?${query}` },
    { id: 'paytm', label: 'Paytm', url: `paytmmp://pay?${query}` },
    { id: 'bhim', label: 'BHIM', url: `bhim://upi/pay?${query}` },
  ]
}

export async function generateUpiQrDataUrl(upiUri: string): Promise<string> {
  return QRCode.toDataURL(upiUri, {
    width: 220,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0B1026',
      light: '#F4F1EA',
    },
  })
}

export function savePendingUpiIntent(intent: Omit<PendingUpiIntent, 'timestamp'>): void {
  try {
    const payload: PendingUpiIntent = {
      ...intent,
      amount: roundMoney(intent.amount),
      timestamp: Date.now(),
    }
    window.localStorage.setItem(PENDING_UPI_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage access errors
  }
}

export function loadPendingUpiIntent(): PendingUpiIntent | null {
  try {
    const raw = window.localStorage.getItem(PENDING_UPI_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PendingUpiIntent>
    if (
      typeof parsed.amount !== 'number' ||
      typeof parsed.timestamp !== 'number' ||
      typeof parsed.title !== 'string'
    ) {
      window.localStorage.removeItem(PENDING_UPI_STORAGE_KEY)
      return null
    }
    if (Date.now() - parsed.timestamp > PENDING_UPI_TTL_MS) {
      window.localStorage.removeItem(PENDING_UPI_STORAGE_KEY)
      return null
    }
    return {
      chargeId: typeof parsed.chargeId === 'string' ? parsed.chargeId : null,
      title: parsed.title,
      amount: roundMoney(parsed.amount),
      timestamp: parsed.timestamp,
    }
  } catch {
    return null
  }
}

export function clearPendingUpiIntent(): void {
  try {
    window.localStorage.removeItem(PENDING_UPI_STORAGE_KEY)
  } catch {
    // Ignore storage access errors
  }
}
