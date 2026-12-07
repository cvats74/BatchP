import type {
  AccentToken,
  ChargeBalanceState,
  ChargeStatus,
  GuestRole,
  PaymentStatus,
  RsvpStatus,
  ScheduleIcon,
} from '../../data/types'
import { formatMoney } from '../../lib/money'

export function formatInr(amount: number): string {
  return formatMoney(amount)
}

export function buildInviteLink(code: string): string {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://app.local'
  return `${origin}/?code=${encodeURIComponent(code)}`
}

export function buildAppPayLink(): string {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://app.local'
  return `${origin}/#/pay`
}

export function openWhatsAppWithText(text: string): void {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`
  window.open(url, '_blank', 'noopener,noreferrer')
}

export async function copyTextToClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    return
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'absolute'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    if (!ok) {
      throw new Error('Clipboard copy failed')
    }
  }
}

export const RSVP_STYLE: Record<
  RsvpStatus,
  { label: string; className: string }
> = {
  in: {
    label: 'In',
    className: 'border-teal/50 bg-teal/15 text-teal',
  },
  out: {
    label: 'Out',
    className: 'border-coral/50 bg-coral/15 text-coral',
  },
  pending: {
    label: 'Pending',
    className: 'border-gold/40 bg-gold/10 text-gold',
  },
}

export const CHARGE_STATUS_STYLE: Record<
  ChargeStatus,
  { label: string; className: string }
> = {
  unpaid: {
    label: 'Unpaid',
    className: 'border-coral/45 bg-coral/12 text-coral',
  },
  marked_paid: {
    label: 'Marked paid',
    className: 'border-cyan/45 bg-cyan/12 text-cyan',
  },
  confirmed: {
    label: 'Confirmed',
    className: 'border-teal/45 bg-teal/12 text-teal',
  },
}

export const CHARGE_BALANCE_STYLE: Record<
  ChargeBalanceState,
  { label: string; className: string }
> = {
  unpaid: {
    label: 'Unpaid',
    className: 'border-coral/45 bg-coral/12 text-coral',
  },
  partial: {
    label: 'Partial',
    className: 'border-gold/50 bg-gold/12 text-gold',
  },
  awaiting: {
    label: 'Awaiting',
    className: 'border-cyan/45 bg-cyan/12 text-cyan',
  },
  paid: {
    label: 'Paid',
    className: 'border-teal/45 bg-teal/12 text-teal',
  },
  overpaid: {
    label: 'Overpaid',
    className: 'border-magenta/45 bg-magenta/12 text-magenta',
  },
  nothing_due: {
    label: 'Nothing due',
    className: 'border-white/20 bg-white/10 text-muted',
  },
}

export const PAYMENT_STATUS_STYLE: Record<
  PaymentStatus,
  { label: string; className: string }
> = {
  submitted: {
    label: 'Awaiting',
    className: 'border-cyan/45 bg-cyan/12 text-cyan',
  },
  confirmed: {
    label: 'Confirmed',
    className: 'border-teal/45 bg-teal/12 text-teal',
  },
  rejected: {
    label: 'Rejected',
    className: 'border-coral/45 bg-coral/12 text-coral',
  },
}

export const ACCENT_DOT_CLASS: Record<AccentToken, string> = {
  magenta: 'bg-magenta',
  cyan: 'bg-cyan',
  teal: 'bg-teal',
  coral: 'bg-coral',
  gold: 'bg-gold',
}

export const ROLE_OPTIONS: GuestRole[] = ['groom', 'organiser', 'crew', 'guest']

export const ROLE_LABELS: Record<GuestRole, string> = {
  groom: 'Groom',
  organiser: 'Organiser',
  crew: 'Crew',
  guest: 'Guest',
}
export const ACCENT_OPTIONS: AccentToken[] = [
  'cyan',
  'teal',
  'magenta',
  'coral',
  'gold',
]
export const RSVP_OPTIONS: RsvpStatus[] = ['pending', 'in', 'out']

export const SCHEDULE_ICON_OPTIONS: ScheduleIcon[] = [
  'compass',
  'car',
  'utensils',
  'shopping',
  'mountain',
  'flame',
  'wine',
  'coffee',
  'footprints',
  'dice',
  'sunset',
  'sparkles',
]

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000

/**
 * Converts an ISO timestamp to `YYYY-MM-DDTHH:mm` in IST (+05:30)
 * regardless of the browser's local timezone.
 */
export function isoToIstLocalInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const ms = new Date(iso).getTime()
  if (Number.isNaN(ms)) return ''
  const ist = new Date(ms + IST_OFFSET_MS)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}`
}

/**
 * Interprets a `datetime-local` value (`YYYY-MM-DDTHH:mm`) as IST (+05:30).
 */
export function istLocalInputToIso(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed
  return `${withSeconds}+05:30`
}

export function formatIstDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return '—'
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}
