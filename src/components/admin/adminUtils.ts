import type { AccentToken, ChargeStatus, RsvpStatus } from '../../data/types'

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`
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

export const ACCENT_DOT_CLASS: Record<AccentToken, string> = {
  magenta: 'bg-magenta',
  cyan: 'bg-cyan',
  teal: 'bg-teal',
  coral: 'bg-coral',
  gold: 'bg-gold',
}

export const ROLE_OPTIONS = ['crew', 'organiser', 'groom'] as const
export const ACCENT_OPTIONS: AccentToken[] = [
  'cyan',
  'teal',
  'magenta',
  'coral',
  'gold',
]
export const RSVP_OPTIONS: RsvpStatus[] = ['pending', 'in', 'out']
