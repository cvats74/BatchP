import { motion, useReducedMotion } from 'framer-motion'
import { Check, CheckCircle2, Clock3, Copy, Lock, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  formatShortDate,
  isPlaceholder,
  tripRepo,
  useSession,
  useToast,
  useTripSettings,
  type Charge,
  type ChargeStatus,
} from '../data'
import { notifyRepoError } from '../lib/errors'
import { useText } from '../lib/texts'

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`
}

const STATUS_BADGE: Record<
  ChargeStatus,
  { label: string; className: string }
> = {
  unpaid: {
    label: 'Unpaid',
    className: 'border-coral/50 bg-coral/15 text-coral',
  },
  marked_paid: {
    label: 'Marked paid',
    className: 'border-cyan/50 bg-cyan/15 text-cyan',
  },
  confirmed: {
    label: 'Confirmed',
    className: 'border-teal/50 bg-teal/15 text-teal',
  },
}

const LOCKED_PREVIEW_CHARGES: Charge[] = [
  {
    id: 'preview-1',
    guestId: 'preview',
    title: 'The Lake Hideout — 2 Nights',
    amount: 9500,
    currency: 'INR',
    dueDate: '2026-12-05',
    status: 'confirmed',
  },
  {
    id: 'preview-2',
    guestId: 'preview',
    title: 'Haldwani Supplies & Bar Kitty',
    amount: 4200,
    currency: 'INR',
    dueDate: '2026-12-08',
    status: 'unpaid',
  },
  {
    id: 'preview-3',
    guestId: 'preview',
    title: 'Convoy Fuel & Neon Night',
    amount: 2500,
    currency: 'INR',
    dueDate: '2026-12-10',
    status: 'unpaid',
  },
]

function ProgressRing({ paid, total }: { paid: number; total: number }) {
  const prefersReducedMotion = useReducedMotion()
  const radius = 28
  const circumference = 2 * Math.PI * radius
  const ratio = total > 0 ? Math.min(1, Math.max(0, paid / total)) : 1
  const dashOffset = circumference * (1 - ratio)
  const pct = Math.round(ratio * 100)

  return (
    <div className="relative flex h-[74px] w-[74px] shrink-0 items-center justify-center">
      <svg
        width="74"
        height="74"
        viewBox="0 0 74 74"
        aria-label={`${pct}% paid`}
        className="-rotate-90"
      >
        <circle
          cx="37"
          cy="37"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="6"
        />
        <motion.circle
          cx="37"
          cy="37"
          r={radius}
          fill="none"
          stroke="#14B8A6"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={
            prefersReducedMotion
              ? { strokeDashoffset: dashOffset }
              : { strokeDashoffset: circumference }
          }
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 0.65, ease: 'easeOut' }}
        />
      </svg>
      <span className="tabular-lining absolute text-xs font-semibold text-ivory">
        {pct}%
      </span>
    </div>
  )
}

export function PayScreen() {
  const { isLoggedIn, activeGuestId, currentGuest, openLoginSheet } =
    useSession()
  const { showToast } = useToast()
  const settings = useTripSettings()
  const [charges, setCharges] = useState<Charge[]>([])
  const [copiedUpi, setCopiedUpi] = useState(false)
  const payTitle = useText('pay.title')
  const paySubtitle = useText('pay.subtitle')
  const payTotalDue = useText('pay.totalDue')
  const payDisclaimer = useText('pay.disclaimer')
  const payEmptyCharges = useText('pay.emptyCharges')
  const payLockedTitle = useText('pay.lockedTitle')
  const payLockedSub = useText('pay.lockedSub')

  useEffect(() => {
    if (!isLoggedIn || !activeGuestId) {
      return
    }
    let active = true
    void tripRepo
      .getCharges(activeGuestId)
      .then((list) => {
        if (!active) return
        setCharges(list)
      })
      .catch((err) => {
        if (!active) return
        notifyRepoError(err, { showToast, openLoginSheet })
      })
    return () => {
      active = false
    }
  }, [isLoggedIn, activeGuestId, openLoginSheet, showToast])

  const displayedCharges = isLoggedIn ? charges : LOCKED_PREVIEW_CHARGES

  const summary = useMemo(() => {
    let total = 0
    let paidOrMarked = 0
    let due = 0

    for (const c of displayedCharges) {
      total += c.amount
      if (c.status === 'unpaid') {
        due += c.amount
      } else {
        paidOrMarked += c.amount
      }
    }
    return { total, paidOrMarked, due }
  }, [displayedCharges])

  const handleCopyUpi = async () => {
    if (!isLoggedIn) {
      openLoginSheet()
      return
    }
    if (isPlaceholder(settings.upiId)) {
      showToast('Organiser has not added a UPI ID yet.', 'info')
      return
    }
    try {
      await navigator.clipboard.writeText(settings.upiId)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = settings.upiId
      ta.setAttribute('readonly', '')
      ta.style.position = 'absolute'
      ta.style.left = '-9999px'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    setCopiedUpi(true)
    window.setTimeout(() => setCopiedUpi(false), 2000)
  }

  const handleMarkPaid = (chargeId: string) => {
    if (!isLoggedIn || !activeGuestId) {
      openLoginSheet()
      return
    }
    void tripRepo
      .markChargePaid(chargeId)
      .then((updated) => {
        setCharges(updated)
        showToast('Marked as paid. Organiser will confirm.', 'success')
      })
      .catch((err) => {
        notifyRepoError(err, { showToast, openLoginSheet })
      })
  }

  const walletContent = (
    <>
      <section
        className="glass-card relative overflow-hidden p-5"
        style={{
          background:
            'linear-gradient(150deg, rgba(212,175,55,0.12) 0%, rgba(18,26,61,0.88) 55%, rgba(20,184,166,0.12) 100%)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="caps-label text-gold/90">
              {currentGuest ? `${currentGuest.name}'s Split` : 'Crew Split'}
            </p>
            <p className="mt-1 text-xs text-muted">{payTotalDue}</p>
            <p className="tabular-lining mt-0.5 font-display text-4xl font-semibold tracking-tight text-ivory">
              {formatInr(summary.due)}
            </p>
          </div>

          <ProgressRing paid={summary.paidOrMarked} total={summary.total} />
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-gold/20 pt-3 text-xs text-muted">
          <span className="tabular-lining">
            Paid / marked: {formatInr(summary.paidOrMarked)} of{' '}
            {formatInr(summary.total)}
          </span>
        </div>

        <p className="mt-3 text-xs text-ivory/80">{payDisclaimer}</p>

        <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-gold/30 bg-bg/70 px-3.5 py-2">
          <div className="min-w-0">
            <p className="caps-label text-[9.5px] text-muted">UPI ID</p>
            <p className="truncate text-xs font-medium text-ivory">
              {isLoggedIn
                ? isPlaceholder(settings.upiId)
                  ? 'Not added yet'
                  : settings.upiId
                : '••••••••'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyUpi()}
            className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-cyan/45 bg-cyan/15 px-3 text-xs font-medium text-ivory transition-colors hover:bg-cyan/24"
          >
            {copiedUpi ? (
              <>
                <Check size={14} className="text-teal" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy size={14} className="text-cyan" />
                <span>Copy UPI ID</span>
              </>
            )}
          </button>
        </div>
      </section>

      <section aria-label="Your charges" className="mt-4 space-y-3">
        {displayedCharges.length === 0 && (
          <div className="glass-card p-5 text-center text-xs text-muted">
            {payEmptyCharges}
          </div>
        )}
        {displayedCharges.map((charge) => {
          const badge = STATUS_BADGE[charge.status]
          return (
            <article key={charge.id} className="glass-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-ivory">
                    {charge.title}
                  </h2>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted">
                    <Clock3 size={11} className="text-gold" />
                    <span>
                      {charge.dueDate
                        ? `Due ${formatShortDate(charge.dueDate)}`
                        : 'No due date'}
                    </span>
                  </p>
                </div>

                <div className="text-right">
                  <p className="tabular-lining font-display text-xl font-semibold text-ivory">
                    {formatInr(charge.amount)}
                  </p>
                  <span
                    className={`mt-1 inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                </div>
              </div>

              {charge.status === 'unpaid' && (
                <button
                  type="button"
                  onClick={() => handleMarkPaid(charge.id)}
                  className="mt-3.5 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-teal/50 bg-teal/15 px-4 text-xs font-medium text-ivory transition-colors hover:bg-teal/25"
                >
                  <CheckCircle2 size={14} className="text-teal" />
                  <span>I&apos;ve paid</span>
                </button>
              )}

              {charge.status === 'marked_paid' && (
                <p className="mt-3 flex items-center gap-1.5 text-[11px] text-cyan">
                  <ShieldCheck size={13} />
                  <span>Marked paid — waiting for organiser confirmation</span>
                </p>
              )}
            </article>
          )
        })}
      </section>
    </>
  )

  return (
    <div className="mx-auto w-full max-w-[390px] px-4 pt-4 pb-32">
      <header className="mb-4">
        <p className="caps-label text-gold/90">{settings.title}</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ivory">
          {payTitle}
        </h1>
        <p className="mt-1 text-xs text-muted">{paySubtitle}</p>
      </header>

      {isLoggedIn ? (
        walletContent
      ) : (
        <div className="relative">
          <div
            aria-hidden="true"
            className="pointer-events-none select-none blur-[8px] opacity-65"
          >
            {walletContent}
          </div>

          <div className="absolute inset-0 z-10 flex items-start justify-center pt-10">
            <div className="glass-card mx-2 flex w-full flex-col items-center p-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-gold/45 bg-bg2 text-gold shadow-[0_0_24px_rgba(212,175,55,0.25)]">
                <Lock size={20} />
              </div>

              <p className="caps-label mt-4 text-gold/90">Your Split</p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-ivory">
                {payLockedTitle}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                {payLockedSub}
              </p>

              <button
                type="button"
                onClick={() => openLoginSheet()}
                className="mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-magenta/55 bg-magenta/20 px-4 text-sm font-medium text-ivory shadow-[0_0_22px_rgba(255,46,147,0.22)] transition-colors hover:bg-magenta/28"
              >
                <Lock size={15} className="text-magenta" />
                <span>Enter your code</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
