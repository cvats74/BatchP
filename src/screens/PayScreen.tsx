import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
  Check,
  ChevronDown,
  Clock3,
  Edit3,
  Lock,
  Plus,
  Share2,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  formatShortDate,
  isPlaceholder,
  tripRepo,
  useSession,
  useToast,
  useTripSettings,
  type ChargeBalance,
  type ChargeBalanceState,
  type Payment,
  type PaymentMethod,
  type PaymentStatus,
} from '../data'
import { PaymentSheet, type PaymentSheetTarget } from '../components/PaymentSheet'
import { ProfileButton } from '../components/ProfileMenu'
import { UpiPayControls } from '../components/UpiPayControls'
import { notifyRepoError } from '../lib/errors'
import {
  formatMoney,
  isChargeOverdue,
  roundMoney,
  sumMoney,
} from '../lib/money'
import { useText } from '../lib/texts'
import {
  clearPendingUpiIntent,
  isValidUpiId,
  loadPendingUpiIntent,
  type PendingUpiIntent,
} from '../lib/upi'
import { usePollingRefresh } from '../lib/usePollingRefresh'

const BALANCE_BADGE: Record<
  ChargeBalanceState,
  { label: string; className: string }
> = {
  unpaid: {
    label: 'Unpaid',
    className: 'border-coral/50 bg-coral/15 text-coral',
  },
  partial: {
    label: 'Partial',
    className: 'border-gold/55 bg-gold/15 text-gold',
  },
  awaiting: {
    label: 'Awaiting confirmation',
    className: 'border-cyan/50 bg-cyan/15 text-cyan',
  },
  paid: {
    label: 'Paid',
    className: 'border-teal/50 bg-teal/15 text-teal',
  },
  overpaid: {
    label: 'Overpaid',
    className: 'border-magenta/50 bg-magenta/15 text-magenta',
  },
  nothing_due: {
    label: 'Nothing due',
    className: 'border-white/20 bg-white/10 text-muted',
  },
}

const PAYMENT_STATUS_BADGE: Record<
  PaymentStatus,
  { label: string; className: string }
> = {
  submitted: {
    label: 'Awaiting confirmation',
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

const METHOD_LABEL: Record<PaymentMethod, string> = {
  upi: 'UPI',
  cash: 'Cash',
  bank: 'Bank',
  other: 'Other',
}

const LOCKED_PREVIEW_BALANCES: ChargeBalance[] = [
  {
    id: 'preview-1',
    guestId: 'preview',
    title: 'The Lake Hideout — 2 Nights',
    amount: 9500,
    currency: 'INR',
    dueDate: '2026-12-05',
    status: 'confirmed',
    confirmedAmount: 9500,
    pendingAmount: 0,
    remaining: 0,
    balanceState: 'paid',
  },
  {
    id: 'preview-2',
    guestId: 'preview',
    title: 'Haldwani Supplies & Bar Kitty',
    amount: 4200,
    currency: 'INR',
    dueDate: '2026-12-08',
    status: 'marked_paid',
    confirmedAmount: 0,
    pendingAmount: 2100,
    remaining: 2100,
    balanceState: 'partial',
  },
  {
    id: 'preview-3',
    guestId: 'preview',
    title: 'Convoy Fuel & Neon Night',
    amount: 2500,
    currency: 'INR',
    dueDate: '2026-12-10',
    status: 'unpaid',
    confirmedAmount: 0,
    pendingAmount: 0,
    remaining: 2500,
    balanceState: 'unpaid',
  },
]

async function copyStatementText(text: string): Promise<void> {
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

export function PayScreen() {
  const prefersReducedMotion = useReducedMotion()
  const { isLoggedIn, activeGuestId, currentGuest, openLoginSheet } =
    useSession()
  const { showToast } = useToast()
  const settings = useTripSettings()

  const [balances, setBalances] = useState<ChargeBalance[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [expandedChargeId, setExpandedChargeId] = useState<string | null>(null)
  const [sheetTarget, setSheetTarget] = useState<PaymentSheetTarget | null>(null)
  const [pendingIntent, setPendingIntent] = useState<PendingUpiIntent | null>(
    () => (typeof window !== 'undefined' ? loadPendingUpiIntent() : null),
  )
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [copiedStatement, setCopiedStatement] = useState(false)

  const payTitle = useText('pay.title')
  const paySubtitle = useText('pay.subtitle')
  const payTotalDue = useText('pay.totalDue')
  const payDisclaimer = useText('pay.disclaimer')
  const payEmptyCharges = useText('pay.emptyCharges')
  const payLockedTitle = useText('pay.lockedTitle')
  const payLockedSub = useText('pay.lockedSub')

  const refreshPayData = useCallback(async () => {
    if (!isLoggedIn || !activeGuestId) return
    try {
      const [balanceRows, paymentRows] = await Promise.all([
        tripRepo.getChargeBalances(activeGuestId),
        tripRepo.listPayments(activeGuestId),
      ])
      setBalances(balanceRows)
      setPayments(paymentRows)
    } catch (err) {
      notifyRepoError(err, { showToast, openLoginSheet })
    }
  }, [activeGuestId, isLoggedIn, openLoginSheet, showToast])

  useEffect(() => {
    if (!isLoggedIn || !activeGuestId) {
      return
    }
    let active = true
    void Promise.all([
      tripRepo.getChargeBalances(activeGuestId),
      tripRepo.listPayments(activeGuestId),
    ])
      .then(([balanceRows, paymentRows]) => {
        if (!active) return
        setBalances(balanceRows)
        setPayments(paymentRows)
      })
      .catch((err) => {
        if (!active) return
        notifyRepoError(err, { showToast, openLoginSheet })
      })
    return () => {
      active = false
    }
  }, [activeGuestId, isLoggedIn, openLoginSheet, showToast])

  usePollingRefresh(refreshPayData, 20000)

  // Check for pending UPI intent when guest returns to the app
  useEffect(() => {
    if (!isLoggedIn) return
    const checkPending = () => {
      if (document.visibilityState === 'visible') {
        setPendingIntent(loadPendingUpiIntent())
      }
    }
    checkPending()
    window.addEventListener('focus', checkPending)
    document.addEventListener('visibilitychange', checkPending)
    return () => {
      window.removeEventListener('focus', checkPending)
      document.removeEventListener('visibilitychange', checkPending)
    }
  }, [isLoggedIn])

  const displayedBalances = isLoggedIn ? balances : LOCKED_PREVIEW_BALANCES
  const displayedPayments = useMemo(
    () => (isLoggedIn ? payments : []),
    [isLoggedIn, payments],
  )

  const paymentsByCharge = useMemo(() => {
    const map = new Map<string, Payment[]>()
    for (const p of displayedPayments) {
      if (!p.chargeId) continue
      const existing = map.get(p.chargeId)
      if (existing) {
        existing.push(p)
      } else {
        map.set(p.chargeId, [p])
      }
    }
    return map
  }, [displayedPayments])

  const onAccountPayments = useMemo(
    () => displayedPayments.filter((p) => p.chargeId === null),
    [displayedPayments],
  )

  const summary = useMemo(() => {
    const totalAssigned = sumMoney(displayedBalances.map((c) => c.amount))

    if (!isLoggedIn) {
      const confirmedTotal = sumMoney(
        displayedBalances.map((c) => c.confirmedAmount),
      )
      const awaitingTotal = sumMoney(
        displayedBalances.map((c) => c.pendingAmount),
      )
      const remaining = Math.max(
        0,
        roundMoney(totalAssigned - confirmedTotal - awaitingTotal),
      )
      return {
        totalAssigned,
        confirmedTotal,
        awaitingTotal,
        remaining,
        overpaidCredit: 0,
        onAccountTotal: 0,
      }
    }

    const confirmedTotal = sumMoney(
      displayedPayments
        .filter((p) => p.status === 'confirmed')
        .map((p) => p.amount),
    )
    const awaitingTotal = sumMoney(
      displayedPayments
        .filter((p) => p.status === 'submitted')
        .map((p) => p.amount),
    )
    const onAccountTotal = sumMoney(
      displayedPayments
        .filter((p) => p.chargeId === null && p.status !== 'rejected')
        .map((p) => p.amount),
    )
    const combinedPaid = roundMoney(confirmedTotal + awaitingTotal)
    const remaining = Math.max(0, roundMoney(totalAssigned - combinedPaid))
    const overpaidCredit = Math.max(0, roundMoney(combinedPaid - totalAssigned))

    return {
      totalAssigned,
      confirmedTotal,
      awaitingTotal,
      remaining,
      overpaidCredit,
      onAccountTotal,
    }
  }, [displayedBalances, displayedPayments, isLoggedIn])

  const progress = useMemo(() => {
    if (summary.totalAssigned <= 0) {
      const paid = summary.confirmedTotal + summary.awaitingTotal
      return {
        confirmedPct: summary.confirmedTotal > 0 ? 100 : 0,
        awaitingPct: summary.confirmedTotal === 0 && paid > 0 ? 100 : 0,
      }
    }
    const confirmedPct = Math.min(
      100,
      (summary.confirmedTotal / summary.totalAssigned) * 100,
    )
    const awaitingPct = Math.min(
      Math.max(0, 100 - confirmedPct),
      (summary.awaitingTotal / summary.totalAssigned) * 100,
    )
    return { confirmedPct, awaitingPct }
  }, [summary])

  const firstRemainingCharge = useMemo(
    () => displayedBalances.find((c) => c.remaining > 0) ?? null,
    [displayedBalances],
  )

  const openRecordSheet = (opts: PaymentSheetTarget) => {
    if (!isLoggedIn) {
      openLoginSheet()
      return
    }
    setSheetTarget(opts)
  }

  const handlePendingYes = (focusField: 'reference' | 'amount') => {
    if (!pendingIntent) return
    const matchedCharge = pendingIntent.chargeId
      ? balances.find((c) => c.id === pendingIntent.chargeId) ?? null
      : null
    const amt = pendingIntent.amount
    clearPendingUpiIntent()
    setPendingIntent(null)
    openRecordSheet({
      mode: 'create',
      charge: matchedCharge,
      initialAmount: amt,
      initialMethod: 'upi',
      focusField,
    })
  }

  const handlePendingDismiss = () => {
    clearPendingUpiIntent()
    setPendingIntent(null)
  }

  const handleDeletePayment = async (paymentId: string) => {
    if (!isLoggedIn || deletingId) return
    setDeletingId(paymentId)
    try {
      await tripRepo.deleteMyPayment(paymentId)
      setConfirmDeleteId(null)
      showToast('Pending payment removed.', 'info')
      await refreshPayData()
    } catch (err) {
      notifyRepoError(err, { showToast, openLoginSheet })
    } finally {
      setDeletingId(null)
    }
  }

  const handleShareStatement = async () => {
    if (!isLoggedIn || !currentGuest) {
      openLoginSheet()
      return
    }
    const lines: string[] = [
      `${settings.title} — Payment Statement`,
      `Guest: ${currentGuest.name}`,
      '',
    ]

    if (balances.length === 0) {
      lines.push('No charges assigned yet.')
    } else {
      for (const c of balances) {
        const badge = BALANCE_BADGE[c.balanceState].label
        const paidSoFar = roundMoney(c.confirmedAmount + c.pendingAmount)
        lines.push(
          `• ${c.title}: ${formatMoney(c.amount)} | Paid/pending: ${formatMoney(paidSoFar)} | Remaining: ${formatMoney(c.remaining)} (${badge})`,
        )
      }
    }

    if (summary.onAccountTotal > 0) {
      lines.push(`• On account payments: ${formatMoney(summary.onAccountTotal)}`)
    }

    lines.push('')
    lines.push(`Total assigned: ${formatMoney(summary.totalAssigned)}`)
    lines.push(`Confirmed paid: ${formatMoney(summary.confirmedTotal)}`)
    if (summary.awaitingTotal > 0) {
      lines.push(`Awaiting confirmation: ${formatMoney(summary.awaitingTotal)}`)
    }
    lines.push(`Remaining: ${formatMoney(summary.remaining)}`)
    if (summary.overpaidCredit > 0) {
      lines.push(`Overpaid / credit: ${formatMoney(summary.overpaidCredit)}`)
    }

    try {
      await copyStatementText(lines.join('\n'))
      setCopiedStatement(true)
      showToast('Statement copied for WhatsApp.', 'success')
      window.setTimeout(() => setCopiedStatement(false), 2000)
    } catch {
      showToast('Unable to copy statement.', 'error')
    }
  }

  const hasValidUpi =
    !isPlaceholder(settings.upiId) && isValidUpiId(settings.upiId)

  const walletContent = (
    <>
      {pendingIntent && isLoggedIn && (
        <section
          aria-live="polite"
          className="glass-card mb-4 border-cyan/50 bg-[#121A3D] p-4"
        >
          <p className="caps-label text-[10px] text-cyan">UPI Return Check</p>
          <p className="mt-1 font-display text-lg font-semibold text-ivory">
            Did the {formatMoney(pendingIntent.amount)} payment go through?
          </p>
          <p className="mt-0.5 text-xs text-muted">
            For: {pendingIntent.title}. Recording creates an entry for organiser
            confirmation — never auto-confirmed.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handlePendingYes('reference')}
              className="min-h-[44px] flex-1 rounded-xl border border-teal/55 bg-teal/20 px-3 text-xs font-semibold text-ivory hover:bg-teal/28"
            >
              Yes, record it
            </button>
            <button
              type="button"
              onClick={() => handlePendingYes('amount')}
              className="min-h-[44px] rounded-xl border border-gold/40 bg-bg/75 px-3 text-xs font-medium text-ivory hover:bg-white/10"
            >
              Change amount
            </button>
            <button
              type="button"
              onClick={handlePendingDismiss}
              className="min-h-[44px] rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-medium text-muted hover:text-ivory"
            >
              No
            </button>
          </div>
        </section>
      )}

      {/* Summary card */}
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
              {formatMoney(summary.remaining)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleShareStatement()}
            className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-gold/35 bg-bg/70 px-3 text-xs font-medium text-ivory transition-colors hover:bg-white/10"
          >
            {copiedStatement ? (
              <>
                <Check size={14} className="text-teal" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Share2 size={14} className="text-gold" />
                <span>Share my statement</span>
              </>
            )}
          </button>
        </div>

        {/* Two-segment progress bar (confirmed / awaiting) */}
        <div className="mt-4">
          <div
            role="progressbar"
            aria-label="Payment progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress.confirmedPct + progress.awaitingPct)}
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10"
          >
            <motion.div
              className="h-full bg-teal"
              initial={false}
              animate={{ width: `${progress.confirmedPct}%` }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.45, ease: 'easeOut' }
              }
            />
            <motion.div
              className="h-full bg-cyan"
              initial={false}
              animate={{ width: `${progress.awaitingPct}%` }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.45, ease: 'easeOut' }
              }
            />
          </div>
          <div className="mt-1.5 flex items-center gap-4 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-teal" />
              Confirmed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-cyan" />
              Awaiting confirmation
            </span>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-gold/20 pt-3.5 text-xs">
          <div className="rounded-xl border border-white/10 bg-bg/45 px-3 py-2">
            <p className="text-[11px] text-muted">Total assigned</p>
            <p className="tabular-lining mt-0.5 text-sm font-semibold text-ivory">
              {formatMoney(summary.totalAssigned)}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-bg/45 px-3 py-2">
            <p className="text-[11px] text-muted">Confirmed paid</p>
            <p className="tabular-lining mt-0.5 text-sm font-semibold text-teal">
              {formatMoney(summary.confirmedTotal)}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-bg/45 px-3 py-2">
            <p className="text-[11px] text-muted">Awaiting confirmation</p>
            <p className="tabular-lining mt-0.5 text-sm font-semibold text-cyan">
              {formatMoney(summary.awaitingTotal)}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-bg/45 px-3 py-2">
            <p className="text-[11px] text-muted">Remaining</p>
            <p className="tabular-lining mt-0.5 text-sm font-semibold text-ivory">
              {formatMoney(summary.remaining)}
            </p>
          </div>
        </div>

        {(summary.overpaidCredit > 0 || summary.onAccountTotal > 0) && (
          <div className="mt-3 space-y-1.5 rounded-xl border border-gold/30 bg-bg/55 px-3 py-2.5 text-xs">
            {summary.overpaidCredit > 0 && (
              <div className="flex items-center justify-between text-magenta">
                <span>Overpaid / credit</span>
                <span className="tabular-lining font-semibold">
                  {formatMoney(summary.overpaidCredit)}
                </span>
              </div>
            )}
            {summary.onAccountTotal > 0 && (
              <div className="flex items-center justify-between text-ivory">
                <span className="text-muted">On account</span>
                <span className="tabular-lining font-semibold text-ivory">
                  {formatMoney(summary.onAccountTotal)}
                </span>
              </div>
            )}
          </div>
        )}

        <p className="mt-3 text-xs leading-relaxed text-ivory/80">
          {payDisclaimer} Organiser confirms all entries against bank
          statements.
        </p>

        {/* UPI ID & Quick Pay */}
        <div className="mt-3.5 space-y-3 rounded-2xl border border-gold/30 bg-bg/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="caps-label text-[9.5px] text-muted">
                UPI ID{settings.upiName ? ` · ${settings.upiName}` : ''}
              </p>
              <p className="truncate text-sm font-medium text-ivory">
                {isLoggedIn
                  ? isPlaceholder(settings.upiId)
                    ? 'Not added yet'
                    : settings.upiId
                  : '••••••••'}
              </p>
            </div>
          </div>

          {isLoggedIn && !isPlaceholder(settings.upiId) ? (
            <>
              <UpiPayControls
                upiId={settings.upiId}
                upiName={settings.upiName}
                amount={summary.remaining}
                chargeId={firstRemainingCharge?.id ?? null}
                chargeTitle={
                  firstRemainingCharge?.title ?? settings.villaName ?? 'Trip'
                }
                groomName={settings.groom}
              />
              {hasValidUpi && summary.remaining > 0 && (
                <p className="text-[11px] leading-relaxed text-muted">
                  Note: Some UPI apps limit prefilled amounts on personal UPI
                  IDs. If your app blocks it, tap Copy UPI ID and enter the
                  amount manually.
                </p>
              )}
            </>
          ) : (
            <p className="text-xs text-muted">
              Organiser has not added a valid UPI ID yet.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            openRecordSheet({
              mode: 'create',
              charge: firstRemainingCharge,
              initialAmount: firstRemainingCharge?.remaining ?? 0,
            })
          }
          className="mt-3.5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-teal/55 bg-teal/18 px-4 text-sm font-semibold text-ivory shadow-[0_0_18px_rgba(20,184,166,0.16)] transition-colors hover:bg-teal/26"
        >
          <Plus size={16} className="text-teal" />
          <span>Record a payment</span>
        </button>
      </section>

      {/* Charge cards */}
      <section aria-label="Your charges" className="mt-4 space-y-3">
        {displayedBalances.length === 0 && (
          <div className="glass-card p-5 text-center text-xs text-muted">
            {payEmptyCharges}
          </div>
        )}

        {displayedBalances.map((charge) => {
          const badge = BALANCE_BADGE[charge.balanceState]
          const paidSoFar = roundMoney(
            charge.confirmedAmount + charge.pendingAmount,
          )
          const overdue = isChargeOverdue(charge.dueDate, charge.remaining)
          const isExpanded = expandedChargeId === charge.id
          const chargePayments = paymentsByCharge.get(charge.id) ?? []

          return (
            <article key={charge.id} className="glass-card overflow-hidden">
              <div className="p-4">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() =>
                    setExpandedChargeId((prev) =>
                      prev === charge.id ? null : charge.id,
                    )
                  }
                  className="flex min-h-[44px] w-full items-start justify-between gap-3 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="font-display text-lg font-semibold text-ivory">
                        {charge.title}
                      </h2>
                      {overdue && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-coral/60 bg-coral/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-coral">
                          <AlertCircle size={10} />
                          Overdue
                        </span>
                      )}
                    </div>

                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted">
                      <Clock3 size={11} className="text-gold" />
                      <span>
                        {charge.dueDate
                          ? `Due ${formatShortDate(charge.dueDate)}`
                          : 'No due date'}
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-start gap-2 text-right">
                    <div>
                      <p className="tabular-lining font-display text-xl font-semibold text-ivory">
                        {formatMoney(charge.amount)}
                      </p>
                      <span
                        className={`mt-1 inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <ChevronDown
                      size={18}
                      className={`mt-1.5 text-muted transition-transform ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-xs">
                  <span className="tabular-lining text-muted">
                    Paid / pending:{' '}
                    <span className="font-medium text-ivory">
                      {formatMoney(paidSoFar)}
                    </span>
                  </span>
                  <span className="tabular-lining text-muted">
                    Remaining:{' '}
                    <span
                      className={`font-semibold ${
                        charge.remaining > 0 ? 'text-ivory' : 'text-teal'
                      }`}
                    >
                      {formatMoney(charge.remaining)}
                    </span>
                  </span>
                </div>

                {charge.remaining > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      openRecordSheet({
                        mode: 'create',
                        charge,
                        initialAmount: charge.remaining,
                      })
                    }
                    className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-teal/50 bg-teal/15 px-4 text-xs font-semibold text-ivory transition-colors hover:bg-teal/25"
                  >
                    <Plus size={14} className="text-teal" />
                    <span>
                      Record a payment ({formatMoney(charge.remaining)})
                    </span>
                  </button>
                )}
              </div>

              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.div
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { height: 0, opacity: 0 }
                    }
                    animate={
                      prefersReducedMotion
                        ? { opacity: 1 }
                        : { height: 'auto', opacity: 1 }
                    }
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { height: 0, opacity: 0 }
                    }
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 0.25 }
                    }
                    className="overflow-hidden border-t border-gold/20 bg-bg/55 px-4 pb-4 pt-3"
                  >
                    <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                      <div className="rounded-xl border border-white/10 bg-white/5 px-2 py-1.5">
                        <p className="text-muted">Confirmed</p>
                        <p className="tabular-lining font-semibold text-teal">
                          {formatMoney(charge.confirmedAmount)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/5 px-2 py-1.5">
                        <p className="text-muted">Awaiting</p>
                        <p className="tabular-lining font-semibold text-cyan">
                          {formatMoney(charge.pendingAmount)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/5 px-2 py-1.5">
                        <p className="text-muted">Remaining</p>
                        <p className="tabular-lining font-semibold text-ivory">
                          {formatMoney(charge.remaining)}
                        </p>
                      </div>
                    </div>

                    {charge.adminNote && (
                      <p className="mt-2.5 rounded-xl border border-gold/25 bg-gold/10 px-3 py-2 text-xs text-ivory/90">
                        Organiser note: {charge.adminNote}
                      </p>
                    )}

                    {charge.remaining > 0 && hasValidUpi && (
                      <div className="mt-3 rounded-2xl border border-cyan/25 bg-bg2/65 p-3">
                        <p className="caps-label mb-2 text-[9.5px] text-cyan">
                          Quick UPI for {charge.title}
                        </p>
                        <UpiPayControls
                          upiId={settings.upiId}
                          upiName={settings.upiName}
                          amount={charge.remaining}
                          chargeId={charge.id}
                          chargeTitle={charge.title}
                          groomName={settings.groom}
                          compact
                        />
                      </div>
                    )}

                    <div className="mt-3.5">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="caps-label text-[10px] text-muted">
                          Payment history
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            openRecordSheet({
                              mode: 'create',
                              charge,
                              initialAmount:
                                charge.remaining > 0 ? charge.remaining : 0,
                            })
                          }
                          className="min-h-[44px] px-2 text-xs font-medium text-cyan hover:underline"
                        >
                          + Add payment
                        </button>
                      </div>

                      {chargePayments.length === 0 ? (
                        <p className="text-xs text-muted">
                          No payments recorded for this charge yet.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {chargePayments.map((p) => {
                            const pBadge = PAYMENT_STATUS_BADGE[p.status]
                            const isConfirmingDel = confirmDeleteId === p.id
                            return (
                              <li
                                key={p.id}
                                className="rounded-xl border border-white/10 bg-[#121A3D]/80 p-3 text-xs"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <p className="tabular-lining text-sm font-semibold text-ivory">
                                      {formatMoney(p.amount)}{' '}
                                      <span className="text-[11px] font-normal text-muted">
                                        · {METHOD_LABEL[p.method]} ·{' '}
                                        {formatShortDate(p.paidOn)}
                                      </span>
                                    </p>
                                    {p.reference && (
                                      <p className="mt-0.5 text-[11px] text-muted">
                                        Ref: {p.reference}
                                      </p>
                                    )}
                                    {p.note && (
                                      <p className="mt-0.5 text-[11px] text-ivory/80">
                                        {p.note}
                                      </p>
                                    )}
                                  </div>

                                  <span
                                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${pBadge.className}`}
                                  >
                                    {pBadge.label}
                                  </span>
                                </div>

                                {p.adminNote && (
                                  <p className="mt-2 rounded-lg border border-white/10 bg-bg/60 px-2.5 py-1.5 text-[11px] text-ivory/90">
                                    Organiser: {p.adminNote}
                                  </p>
                                )}

                                {p.status === 'submitted' && (
                                  <div className="mt-2.5 flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openRecordSheet({
                                          mode: 'edit',
                                          charge,
                                          payment: p,
                                        })
                                      }
                                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-medium text-ivory hover:bg-white/10"
                                    >
                                      <Edit3 size={13} className="text-cyan" />
                                      <span>Edit</span>
                                    </button>

                                    {isConfirmingDel ? (
                                      <>
                                        <button
                                          type="button"
                                          disabled={deletingId === p.id}
                                          onClick={() =>
                                            void handleDeletePayment(p.id)
                                          }
                                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-coral/60 bg-coral/20 px-3 text-xs font-semibold text-coral hover:bg-coral/30 disabled:opacity-50"
                                        >
                                          <Trash2 size={13} />
                                          <span>
                                            {deletingId === p.id
                                              ? 'Deleting...'
                                              : 'Confirm delete'}
                                          </span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setConfirmDeleteId(null)
                                          }
                                          className="min-h-[44px] rounded-xl border border-white/15 px-3 text-xs text-muted hover:text-ivory"
                                        >
                                          Cancel
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(p.id)}
                                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-coral/35 bg-coral/10 px-3 text-xs font-medium text-coral hover:bg-coral/20"
                                      >
                                        <Trash2 size={13} />
                                        <span>Delete</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </article>
          )
        })}
      </section>

      {/* On-account payments section */}
      <section aria-label="On account payments" className="mt-4">
        <div className="glass-card p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="caps-label text-[10px] text-gold/90">On account</p>
              <p className="mt-0.5 text-xs text-muted">
                General payments not tied to a single charge
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                openRecordSheet({
                  mode: 'create',
                  charge: null,
                  initialAmount: summary.remaining,
                })
              }
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-cyan/45 bg-cyan/15 px-3 text-xs font-medium text-ivory hover:bg-cyan/24"
            >
              <Plus size={14} className="text-cyan" />
              <span>Record on account</span>
            </button>
          </div>

          {onAccountPayments.length > 0 && (
            <ul className="mt-3 space-y-2 border-t border-white/10 pt-3">
              {onAccountPayments.map((p) => {
                const pBadge = PAYMENT_STATUS_BADGE[p.status]
                const isConfirmingDel = confirmDeleteId === p.id
                return (
                  <li
                    key={p.id}
                    className="rounded-xl border border-white/10 bg-[#0B1026]/80 p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="tabular-lining text-sm font-semibold text-ivory">
                          {formatMoney(p.amount)}{' '}
                          <span className="text-[11px] font-normal text-muted">
                            · {METHOD_LABEL[p.method]} ·{' '}
                            {formatShortDate(p.paidOn)}
                          </span>
                        </p>
                        {p.reference && (
                          <p className="mt-0.5 text-[11px] text-muted">
                            Ref: {p.reference}
                          </p>
                        )}
                        {p.note && (
                          <p className="mt-0.5 text-[11px] text-ivory/80">
                            {p.note}
                          </p>
                        )}
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${pBadge.className}`}
                      >
                        {pBadge.label}
                      </span>
                    </div>

                    {p.adminNote && (
                      <p className="mt-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-ivory/90">
                        Organiser: {p.adminNote}
                      </p>
                    )}

                    {p.status === 'submitted' && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            openRecordSheet({
                              mode: 'edit',
                              charge: null,
                              payment: p,
                            })
                          }
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-medium text-ivory hover:bg-white/10"
                        >
                          <Edit3 size={13} className="text-cyan" />
                          <span>Edit</span>
                        </button>

                        {isConfirmingDel ? (
                          <>
                            <button
                              type="button"
                              disabled={deletingId === p.id}
                              onClick={() => void handleDeletePayment(p.id)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-coral/60 bg-coral/20 px-3 text-xs font-semibold text-coral hover:bg-coral/30 disabled:opacity-50"
                            >
                              <Trash2 size={13} />
                              <span>
                                {deletingId === p.id
                                  ? 'Deleting...'
                                  : 'Confirm delete'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[44px] rounded-xl border border-white/15 px-3 text-xs text-muted hover:text-ivory"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(p.id)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-coral/35 bg-coral/10 px-3 text-xs font-medium text-coral hover:bg-coral/20"
                          >
                            <Trash2 size={13} />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {summary.awaitingTotal > 0 && (
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-cyan">
              <ShieldCheck size={13} />
              <span>
                You have {formatMoney(summary.awaitingTotal)} awaiting organiser
                confirmation.
              </span>
            </p>
          )}
        </div>
      </section>

      <PaymentSheet
        target={sheetTarget}
        upiId={settings.upiId}
        upiName={settings.upiName}
        groomName={settings.groom}
        onClose={() => setSheetTarget(null)}
        onSaved={refreshPayData}
        onAuthRequired={openLoginSheet}
      />
    </>
  )

  return (
    <div className="mx-auto w-full max-w-[390px] px-4 pt-[max(16px,env(safe-area-inset-top))] pb-32">
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="caps-label text-gold/90">{settings.title}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ivory">
            {payTitle}
          </h1>
          <p className="mt-1 text-xs text-muted">{paySubtitle}</p>
        </div>

        <ProfileButton className="mt-0.5" />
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
