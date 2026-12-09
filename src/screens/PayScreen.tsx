import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
  Check,
  ChevronDown,
  Clock3,
  Edit3,
  HelpCircle,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  formatShortDate,
  tripRepo,
  useSession,
  useToast,
  useTripSettings,
  type Charge,
  type Payment,
  type PaymentMethod,
} from '../data'
import { PaymentSheet, type PaySheetRequest } from '../components/PaymentSheet'
import { ProfileButton } from '../components/ProfileMenu'
import { notifyRepoError } from '../lib/errors'
import { formatMoney, getTodayIstIsoDate, roundMoney, sumMoney } from '../lib/money'
import {
  computeChargeBreakdown,
  formatSplitText,
  groupBatches,
  summarize,
  type BatchPlainStatus,
  type PaymentBatch,
} from '../lib/payments'
import { useText } from '../lib/texts'
import {
  clearPendingUpiIntent,
  loadPendingUpiIntent,
  type PendingUpiIntent,
} from '../lib/upi'
import { usePollingRefresh } from '../lib/usePollingRefresh'

const METHOD_LABEL: Record<PaymentMethod, string> = {
  upi: 'UPI',
  cash: 'Cash',
  bank: 'Bank',
  other: 'Other',
}

const BATCH_STATUS_BADGE: Record<
  BatchPlainStatus,
  { label: string; className: string }
> = {
  waiting: {
    label: 'Waiting for organiser',
    className: 'border-cyan/45 bg-cyan/12 text-cyan',
  },
  confirmed: {
    label: 'Confirmed',
    className: 'border-teal/45 bg-teal/12 text-teal',
  },
  rejected: {
    label: 'Not accepted',
    className: 'border-coral/45 bg-coral/12 text-coral',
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
    status: 'marked_paid',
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

const LOCKED_PREVIEW_PAYMENTS: Payment[] = [
  {
    id: 'preview-pay-1',
    batchId: 'preview-batch-1',
    guestId: 'preview',
    chargeId: 'preview-1',
    amount: 9500,
    method: 'upi',
    reference: '',
    note: '',
    paidOn: '2026-12-04',
    status: 'confirmed',
    adminNote: '',
    claimedAmount: null,
    adjustKind: null,
    createdAt: '2026-12-04T12:00:00+05:30',
    updatedAt: '2026-12-04T12:00:00+05:30',
    confirmedAt: '2026-12-04T12:00:00+05:30',
  },
  {
    id: 'preview-pay-2',
    batchId: 'preview-batch-2',
    guestId: 'preview',
    chargeId: 'preview-2',
    amount: 2100,
    method: 'upi',
    reference: '',
    note: '',
    paidOn: '2026-12-06',
    status: 'submitted',
    adminNote: '',
    claimedAmount: null,
    adjustKind: null,
    createdAt: '2026-12-06T12:00:00+05:30',
    updatedAt: '2026-12-06T12:00:00+05:30',
    confirmedAt: null,
  },
]

export function PayScreen() {
  const prefersReducedMotion = useReducedMotion()
  const { isLoggedIn, activeGuestId, currentGuest, openLoginSheet } =
    useSession()
  const { showToast } = useToast()
  const settings = useTripSettings()

  const [charges, setCharges] = useState<Charge[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [loading, setLoading] = useState(false)
  const [expandedChargeId, setExpandedChargeId] = useState<string | null>(null)
  const [sheetRequest, setSheetRequest] = useState<PaySheetRequest | null>(null)
  const [pendingIntent, setPendingIntent] = useState<PendingUpiIntent | null>(
    () => (typeof window !== 'undefined' ? loadPendingUpiIntent() : null),
  )
  const [confirmingIntent, setConfirmingIntent] = useState(false)
  const [confirmDeleteBatchId, setConfirmDeleteBatchId] = useState<string | null>(
    null,
  )
  const [deletingBatchId, setDeletingBatchId] = useState<string | null>(null)
  const [howItWorksOpen, setHowItWorksOpen] = useState(false)
  const intentLockRef = useRef(false)

  const payTitle = useText('pay.title')
  const paySubtitle = useText('pay.subtitle')
  const payEmptyCharges = useText('pay.emptyCharges')
  const payLockedTitle = useText('pay.lockedTitle')
  const payLockedSub = useText('pay.lockedSub')

  const refreshPayData = useCallback(async () => {
    if (!isLoggedIn || !activeGuestId) return
    try {
      const [chargeRows, paymentRows] = await Promise.all([
        tripRepo.getCharges(activeGuestId),
        tripRepo.listPayments(activeGuestId),
      ])
      setCharges(chargeRows)
      setPayments(paymentRows)
    } catch (err) {
      notifyRepoError(err, { showToast, openLoginSheet })
    }
  }, [activeGuestId, isLoggedIn, openLoginSheet, showToast])

  useEffect(() => {
    if (!isLoggedIn || !activeGuestId) return
    let active = true
    void (async () => {
      setLoading(true)
      try {
        const [chargeRows, paymentRows] = await Promise.all([
          tripRepo.getCharges(activeGuestId),
          tripRepo.listPayments(activeGuestId),
        ])
        if (!active) return
        setCharges(chargeRows)
        setPayments(paymentRows)
      } catch (err) {
        if (!active) return
        notifyRepoError(err, { showToast, openLoginSheet })
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [activeGuestId, isLoggedIn, openLoginSheet, showToast])

  usePollingRefresh(refreshPayData, 20000)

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

  const displayedCharges = useMemo(
    () => (isLoggedIn ? charges : LOCKED_PREVIEW_CHARGES),
    [charges, isLoggedIn],
  )
  const displayedPayments = useMemo(
    () => (isLoggedIn ? payments : LOCKED_PREVIEW_PAYMENTS),
    [isLoggedIn, payments],
  )

  const summary = useMemo(
    () => summarize(displayedCharges, displayedPayments),
    [displayedCharges, displayedPayments],
  )

  const chargeItems = useMemo(
    () => computeChargeBreakdown(displayedCharges, displayedPayments),
    [displayedCharges, displayedPayments],
  )

  const chargesById = useMemo(
    () => new Map(displayedCharges.map((c) => [c.id, c.title])),
    [displayedCharges],
  )

  const batches = useMemo(
    () => groupBatches(displayedPayments, chargesById),
    [chargesById, displayedPayments],
  )

  useEffect(() => {
    if (!import.meta.env.DEV || !isLoggedIn || loading) return
    const hasCreditRow = displayedPayments.some(
      (p) =>
        p.chargeId === null &&
        (p.status === 'confirmed' || p.status === 'submitted'),
    )
    if (hasCreditRow) return
    const sumLeft = sumMoney(chargeItems.map((c) => c.left))
    console.assert(
      sumLeft === summary.stillToPay,
      '[PayScreen] Sum of per-charge left differs from stillToPay with no credit rows remaining',
      {
        sumLeft,
        stillToPay: summary.stillToPay,
        chargeItems,
        displayedPayments,
      },
    )
  }, [chargeItems, displayedPayments, isLoggedIn, loading, summary.stillToPay])

  useEffect(() => {
    if (!howItWorksOpen) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHowItWorksOpen(false)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [howItWorksOpen])

  const progress = useMemo(() => {
    if (summary.total <= 0) {
      const hasPaid = summary.confirmed + summary.pending > 0
      return {
        confirmedPct: summary.confirmed > 0 ? 100 : 0,
        waitingPct: summary.confirmed === 0 && hasPaid ? 100 : 0,
      }
    }
    const confirmedPct = Math.min(100, (summary.confirmed / summary.total) * 100)
    const waitingPct = Math.min(
      Math.max(0, 100 - confirmedPct),
      (summary.pending / summary.total) * 100,
    )
    return { confirmedPct, waitingPct }
  }, [summary])

  const openPaySheet = (req: PaySheetRequest) => {
    if (!isLoggedIn) {
      openLoginSheet()
      return
    }
    setSheetRequest(req)
  }

  const handleIntentYesPaid = async () => {
    if (!pendingIntent || confirmingIntent || intentLockRef.current) return
    intentLockRef.current = true
    setConfirmingIntent(true)
    const intent = pendingIntent
    try {
      const created = await tripRepo.submitPaymentAuto({
        amount: intent.amount,
        method: 'upi',
        paidOn: getTodayIstIsoDate(),
        chargeId: intent.chargeId,
      })
      clearPendingUpiIntent()
      setPendingIntent(null)
      setPayments((prev) => [...created, ...prev])
      showToast('Recorded! Organiser will confirm it.', 'success')
      await refreshPayData()
    } catch (err) {
      notifyRepoError(err, { showToast, openLoginSheet })
    } finally {
      intentLockRef.current = false
      setConfirmingIntent(false)
    }
  }

  const handleIntentNotYet = () => {
    clearPendingUpiIntent()
    setPendingIntent(null)
  }

  const handleDeleteBatch = async (batchId: string) => {
    if (!isLoggedIn || deletingBatchId) return
    setDeletingBatchId(batchId)
    const snapshot = payments
    setPayments((prev) => prev.filter((p) => (p.batchId || p.id) !== batchId))
    try {
      await tripRepo.deleteMyPaymentBatch(batchId)
      setConfirmDeleteBatchId(null)
      showToast('Payment deleted.', 'info')
      await refreshPayData()
    } catch (err) {
      setPayments(snapshot)
      notifyRepoError(err, { showToast, openLoginSheet })
    } finally {
      setDeletingBatchId(null)
    }
  }

  const handleSheetSaved = async (
    rows: Payment[],
    meta?: { editBatchId?: string },
  ) => {
    setPayments((prev) => {
      const filtered = meta?.editBatchId
        ? prev.filter((p) => (p.batchId || p.id) !== meta.editBatchId)
        : prev
      return [...rows, ...filtered]
    })
    clearPendingUpiIntent()
    setPendingIntent(null)
    await refreshPayData()
  }

  const walletContent = (
    <>
      {/* Return from UPI compact banner */}
      {pendingIntent && isLoggedIn && (
        <section
          aria-live="polite"
          className="glass-card mb-4 border-cyan/50 bg-[#121A3D] p-4"
        >
          <p className="text-sm font-semibold text-ivory">
            Did you pay {formatMoney(pendingIntent.amount)}?
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            Organiser confirms all entries against bank statement.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={confirmingIntent}
              onClick={() => void handleIntentYesPaid()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-teal/55 bg-teal/20 px-3 text-xs font-semibold text-ivory hover:bg-teal/28 disabled:opacity-50"
            >
              <Check size={14} className="text-teal" />
              <span>{confirmingIntent ? 'Saving...' : 'Yes, I paid'}</span>
            </button>
            <button
              type="button"
              disabled={confirmingIntent}
              onClick={handleIntentNotYet}
              className="min-h-[44px] rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-medium text-muted hover:text-ivory"
            >
              Not yet
            </button>
          </div>
        </section>
      )}

      {/* Balance Card */}
      <section
        className="glass-card relative overflow-hidden p-5"
        style={{
          background:
            'linear-gradient(150deg, rgba(212,175,55,0.12) 0%, rgba(18,26,61,0.88) 55%, rgba(20,184,166,0.12) 100%)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="caps-label text-gold/90">
            {currentGuest ? `${currentGuest.name}'s Split` : 'Your Split'}
          </p>
          <button
            type="button"
            onClick={() => isLoggedIn && setHowItWorksOpen(true)}
            className="-my-2 inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-xs font-medium text-cyan/90 transition-colors hover:text-cyan"
          >
            <HelpCircle size={13} />
            <span>How this works</span>
          </button>
        </div>

        {summary.extra > 0 ? (
          <p className="tabular-lining mt-1.5 font-display text-3xl font-semibold tracking-tight text-teal">
            You&apos;re {formatMoney(summary.extra)} ahead
          </p>
        ) : summary.stillToPay === 0 ? (
          <p className="mt-1.5 font-display text-4xl font-semibold tracking-tight text-teal">
            All paid
          </p>
        ) : (
          <p className="tabular-lining mt-1.5 font-display text-4xl font-semibold tracking-tight text-ivory">
            Still to pay {formatMoney(summary.stillToPay)}
          </p>
        )}

        {/* Two-colour bar (confirmed / waiting) */}
        <div
          role="progressbar"
          aria-label="Payment progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress.confirmedPct + progress.waitingPct)}
          className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-white/10"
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
            animate={{ width: `${progress.waitingPct}%` }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.45, ease: 'easeOut' }
            }
          />
        </div>

        {/* Three plain lines */}
        <div className="mt-4 space-y-1.5 border-t border-gold/20 pt-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted">Organiser asked for</span>
            <span className="tabular-lining font-semibold text-ivory">
              {formatMoney(summary.total)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="h-2 w-2 rounded-full bg-teal" />
              You&apos;ve paid (confirmed)
            </span>
            <span className="tabular-lining font-semibold text-teal">
              {formatMoney(summary.confirmed)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="h-2 w-2 rounded-full bg-cyan" />
              Waiting for organiser to confirm
            </span>
            <span className="tabular-lining font-semibold text-cyan">
              {formatMoney(summary.pending)}
            </span>
          </div>
        </div>
      </section>

      {/* Primary / Secondary actions */}
      <div className="mt-3 flex gap-2.5">
        {summary.stillToPay > 0 && (
          <button
            type="button"
            onClick={() =>
              openPaySheet({
                mode: 'pay_now',
                initialAmount: summary.stillToPay,
              })
            }
            className="flex min-h-[48px] flex-1 items-center justify-center rounded-2xl border border-teal/60 bg-teal/22 px-4 text-sm font-semibold text-ivory shadow-[0_0_18px_rgba(20,184,166,0.2)] transition-colors hover:bg-teal/30"
          >
            Pay {formatMoney(summary.stillToPay)}
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            openPaySheet({
              mode: 'already_paid',
              initialAmount: summary.stillToPay > 0 ? summary.stillToPay : 0,
            })
          }
          className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-gold/35 bg-bg2/80 px-4 text-sm font-medium text-ivory transition-colors hover:bg-white/10 ${
            summary.stillToPay > 0 ? 'shrink-0' : 'w-full'
          }`}
        >
          <Plus size={15} className="text-gold" />
          <span>I already paid</span>
        </button>
      </div>

      {/* Loading skeleton */}
      {isLoggedIn && loading && charges.length === 0 && payments.length === 0 ? (
        <div className="mt-5 space-y-3" aria-label="Loading payments">
          <div className="shimmer-skeleton h-20 rounded-2xl border border-white/10" />
          <div className="shimmer-skeleton h-20 rounded-2xl border border-white/10" />
        </div>
      ) : (
        <>
          {/* What you owe */}
          <section aria-label="What you owe" className="mt-6 space-y-2.5">
            <h2 className="caps-label px-1 text-[10.5px] text-gold/90">
              What you owe
            </h2>

            {chargeItems.length === 0 ? (
              <div className="glass-card p-5 text-center text-xs text-muted">
                {payEmptyCharges}
              </div>
            ) : (
              <div className="space-y-2.5">
                {chargeItems.map((item) => {
                  const isExpanded = expandedChargeId === item.id
                  return (
                    <article
                      key={item.id}
                      className="glass-card overflow-hidden"
                    >
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedChargeId((prev) =>
                            prev === item.id ? null : item.id,
                          )
                        }
                        className="w-full p-4 text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="font-display text-base font-semibold text-ivory">
                                {item.title}
                              </h3>
                              {item.isOverdue && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-coral/60 bg-coral/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-coral">
                                  <AlertCircle size={10} />
                                  Overdue
                                </span>
                              )}
                            </div>

                            <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted">
                              <Clock3 size={11} className="text-gold" />
                              <span>
                                {item.dueDate
                                  ? `Due ${formatShortDate(item.dueDate)}`
                                  : 'No due date'}
                              </span>
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 text-right">
                            <span
                              className={`tabular-lining text-xs font-semibold ${
                                item.isPaid ? 'text-teal' : 'text-ivory'
                              }`}
                            >
                              {item.isPaid
                                ? 'Paid'
                                : `${formatMoney(item.left)} left of ${formatMoney(item.asked)}`}
                            </span>
                            <ChevronDown
                              size={16}
                              className={`text-muted transition-transform ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </div>
                        </div>

                        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full rounded-full ${
                              item.isPaid ? 'bg-teal' : 'bg-cyan'
                            }`}
                            style={{ width: `${item.progressPct}%` }}
                          />
                        </div>
                      </button>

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
                                : { duration: 0.22 }
                            }
                            className="overflow-hidden border-t border-white/10 bg-[#0B1026]/55 px-4 py-3 text-xs"
                          >
                            <div className="space-y-1">
                              <div className="flex justify-between">
                                <span className="text-muted">Asked</span>
                                <span className="tabular-lining font-medium text-ivory">
                                  {formatMoney(item.asked)}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-muted">Paid</span>
                                <span className="tabular-lining font-medium text-teal">
                                  {formatMoney(item.paid)}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-muted">Left</span>
                                <span className="tabular-lining font-semibold text-ivory">
                                  {formatMoney(item.left)}
                                </span>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          {/* Your payments */}
          <section aria-label="Your payments" className="mt-6 space-y-2.5">
            <h2 className="caps-label px-1 text-[10.5px] text-gold/90">
              Your payments
            </h2>

            {batches.length === 0 ? (
              <div className="glass-card p-5 text-center text-xs text-muted">
                No payments recorded yet. Tap Pay or I already paid above.
              </div>
            ) : (
              <div className="space-y-2.5">
                {batches.map((batch: PaymentBatch) => {
                  const statusMeta = BATCH_STATUS_BADGE[batch.status]
                  const isConfirmingDel = confirmDeleteBatchId === batch.batchId
                  const appliedLine = formatSplitText(batch.appliedTo)
                  const hasAmountChange =
                    batch.status === 'confirmed' &&
                    batch.claimedAmount !== null &&
                    roundMoney(batch.claimedAmount) !== roundMoney(batch.amount)

                  let stillOweText = ''
                  if (hasAmountChange && summary.stillToPay > 0) {
                    const batchChargeIds = new Set(
                      batch.rows
                        .map((r) => r.chargeId)
                        .filter((id): id is string => Boolean(id)),
                    )
                    const batchOpen = chargeItems.filter(
                      (c) => c.left > 0 && batchChargeIds.has(c.id),
                    )
                    const openTargets =
                      batchOpen.length > 0
                        ? batchOpen
                        : chargeItems.filter((c) => c.left > 0)
                    if (openTargets.length === 1) {
                      stillOweText = `You still owe ${formatMoney(openTargets[0].left)} for ${openTargets[0].title}`
                    } else if (openTargets.length > 1) {
                      stillOweText = `You still owe ${openTargets.map((c) => `${formatMoney(c.left)} for ${c.title}`).join(', ')}`
                    } else {
                      stillOweText = `You still owe ${formatMoney(summary.stillToPay)}`
                    }
                  }

                  return (
                    <article
                      key={batch.batchId}
                      className="glass-card space-y-2.5 p-4 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="tabular-lining font-display text-lg font-semibold text-ivory">
                              {formatMoney(batch.amount)}
                            </span>
                            <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-muted">
                              {METHOD_LABEL[batch.method]}
                            </span>
                          </div>
                          <p className="mt-0.5 text-muted">
                            {formatShortDate(batch.paidOn)}
                            {batch.reference ? ` · Ref: ${batch.reference}` : ''}
                          </p>
                        </div>

                        <span
                          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      {appliedLine && (
                        <p className="text-[11px] text-ivory/80">
                          Applied to: {appliedLine}
                        </p>
                      )}

                      {batch.note && (
                        <p className="text-[11px] text-muted">{batch.note}</p>
                      )}

                      {hasAmountChange ? (
                        <div className="space-y-1 rounded-xl border border-gold/25 bg-[#0B1026]/70 px-3 py-2.5 text-[11px]">
                          <p className="font-medium text-ivory">
                            You entered {formatMoney(batch.claimedAmount!)} /
                            Organiser confirmed {formatMoney(batch.amount)}
                          </p>
                          {batch.adminNote && (
                            <p className="text-muted">{batch.adminNote}</p>
                          )}
                          {stillOweText && (
                            <p className="font-medium text-gold">
                              {stillOweText}
                            </p>
                          )}
                        </div>
                      ) : (
                        batch.adminNote && (
                          <p className="rounded-xl border border-white/10 bg-[#0B1026]/70 px-3 py-2 text-[11px] text-ivory/90">
                            Organiser: {batch.adminNote}
                          </p>
                        )
                      )}

                      {batch.status === 'waiting' && (
                        <div className="flex flex-wrap gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              openPaySheet({
                                mode: batch.method === 'upi' ? 'pay_now' : 'already_paid',
                                editBatch: batch,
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
                                disabled={deletingBatchId === batch.batchId}
                                onClick={() =>
                                  void handleDeleteBatch(batch.batchId)
                                }
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-coral/60 bg-coral/20 px-3 text-xs font-semibold text-coral hover:bg-coral/30 disabled:opacity-50"
                              >
                                <Trash2 size={13} />
                                <span>
                                  {deletingBatchId === batch.batchId
                                    ? 'Deleting...'
                                    : 'Confirm delete'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBatchId(null)}
                                className="min-h-[44px] rounded-xl border border-white/15 px-3 text-xs text-muted hover:text-ivory"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteBatchId(batch.batchId)
                              }
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-coral/35 bg-coral/10 px-3 text-xs font-medium text-coral hover:bg-coral/20"
                            >
                              <Trash2 size={13} />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      )}

                      {batch.status === 'rejected' && (
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              openPaySheet({
                                mode: 'already_paid',
                                initialAmount: batch.amount,
                                initialMethod: batch.method,
                                initialNote: batch.note,
                              })
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan/45 bg-cyan/14 px-3.5 text-xs font-semibold text-ivory hover:bg-cyan/22"
                          >
                            <RotateCcw size={13} className="text-cyan" />
                            <span>Add again</span>
                          </button>
                        </div>
                      )}
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </>
      )}

      <PaymentSheet
        request={sheetRequest}
        charges={charges}
        payments={payments}
        upiId={settings.upiId}
        upiName={settings.upiName}
        groomName={settings.groom}
        onClose={() => setSheetRequest(null)}
        onSaved={handleSheetSaved}
        onAuthRequired={openLoginSheet}
      />

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {howItWorksOpen && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="how-it-works-title"
                className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
              >
                <motion.button
                  type="button"
                  aria-label="Close how this works"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
                  onClick={() => setHowItWorksOpen(false)}
                  className="fixed inset-0 bg-[#060916]/80"
                />
                <motion.div
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { y: 36, opacity: 0 }
                  }
                  animate={
                    prefersReducedMotion ? { opacity: 1 } : { y: 0, opacity: 1 }
                  }
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { y: 36, opacity: 0 }
                  }
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.1 }
                      : { type: 'spring', stiffness: 260, damping: 28 }
                  }
                  className="relative z-10 max-h-[92dvh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl border border-gold/35 bg-[#121A3D] p-5 pb-[max(24px,env(safe-area-inset-bottom))] text-ivory shadow-[0_-12px_40px_rgba(0,0,0,0.55)] sm:rounded-3xl"
                >
                  <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="caps-label text-gold/90">Payments</p>
                      <h2
                        id="how-it-works-title"
                        className="mt-0.5 font-display text-xl font-semibold text-ivory"
                      >
                        How this works
                      </h2>
                    </div>
                    <button
                      type="button"
                      aria-label="Close"
                      onClick={() => setHowItWorksOpen(false)}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-muted hover:text-ivory"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-ivory/90">
                    <li className="rounded-xl border border-white/10 bg-[#0B1026]/70 px-3.5 py-2.5">
                      Your balance = what the organiser asked minus what
                      you&apos;ve paid.
                    </li>
                    <li className="rounded-xl border border-white/10 bg-[#0B1026]/70 px-3.5 py-2.5">
                      &quot;Waiting&quot; means the organiser hasn&apos;t
                      checked it yet.
                    </li>
                    <li className="rounded-xl border border-white/10 bg-[#0B1026]/70 px-3.5 py-2.5">
                      Payments are split across your expenses automatically
                      (oldest due date first).
                    </li>
                    <li className="rounded-xl border border-white/10 bg-[#0B1026]/70 px-3.5 py-2.5">
                      Extra money is kept as credit and used for your next
                      expense.
                    </li>
                    <li className="rounded-xl border border-white/10 bg-[#0B1026]/70 px-3.5 py-2.5">
                      The organiser may correct an amount if it differs from
                      what arrived.
                    </li>
                  </ul>

                  <button
                    type="button"
                    onClick={() => setHowItWorksOpen(false)}
                    className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-2xl border border-teal/55 bg-teal/22 text-sm font-semibold text-ivory hover:bg-teal/30"
                  >
                    Got it
                  </button>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}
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
