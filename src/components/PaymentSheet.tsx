import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CheckCircle2, ChevronDown, Sparkles, X } from 'lucide-react'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  formatShortDate,
  isPlaceholder,
  tripRepo,
  useToast,
  type Charge,
  type Payment,
  type PaymentMethod,
} from '../data'
import { notifyRepoError } from '../lib/errors'
import { formatMoney, getTodayIstIsoDate, roundMoney } from '../lib/money'
import {
  computeChargeBreakdown,
  formatSplitText,
  previewSplit,
  summarize,
  type PaymentBatch,
} from '../lib/payments'
import { UpiPayControls } from './UpiPayControls'

export interface PaySheetRequest {
  mode: 'pay_now' | 'already_paid'
  editBatch?: PaymentBatch
  initialAmount?: number
  initialMethod?: PaymentMethod
  initialNote?: string
}

interface PaymentSheetProps {
  request: PaySheetRequest | null
  charges: Charge[]
  payments: Payment[]
  upiId: string
  upiName: string
  groomName: string
  onClose: () => void
  onSaved: (createdOrUpdated: Payment[], meta?: { editBatchId?: string }) => void | Promise<void>
  onAuthRequired: () => void
}

const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

const ALREADY_PAID_METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
]

function PaymentSheetPanel({
  request,
  charges,
  payments,
  upiId,
  upiName,
  groomName,
  onClose,
  onSaved,
  onAuthRequired,
}: Omit<PaymentSheetProps, 'request'> & { request: PaySheetRequest }) {
  const prefersReducedMotion = useReducedMotion()
  const { showToast } = useToast()
  const todayIst = getTodayIstIsoDate()

  // Exclude rows from the batch currently being edited so open charges & summary reflect reality
  const basePayments = useMemo(() => {
    if (!request.editBatch) return payments
    const editId = request.editBatch.batchId
    return payments.filter((p) => (p.batchId || p.id) !== editId)
  }, [payments, request.editBatch])

  const baseSummary = useMemo(
    () => summarize(charges, basePayments),
    [charges, basePayments],
  )

  const openCharges = useMemo(
    () => computeChargeBreakdown(charges, basePayments).filter((c) => c.left > 0),
    [charges, basePayments],
  )

  const defaultPrefill = request.editBatch
    ? roundMoney(request.editBatch.amount)
    : request.initialAmount !== undefined
      ? roundMoney(request.initialAmount)
      : roundMoney(baseSummary.stillToPay)

  const [amountInput, setAmountInput] = useState(() =>
    defaultPrefill > 0 ? String(defaultPrefill) : '',
  )
  const [method, setMethod] = useState<PaymentMethod>(() =>
    request.editBatch
      ? request.editBatch.method
      : (request.initialMethod ?? 'upi'),
  )
  const [reference, setReference] = useState(() =>
    request.editBatch ? request.editBatch.reference : '',
  )
  const [note, setNote] = useState(() =>
    request.editBatch ? request.editBatch.note : (request.initialNote ?? ''),
  )
  const [paidOn, setPaidOn] = useState(() =>
    request.editBatch?.paidOn ? request.editBatch.paidOn : todayIst,
  )
  const [firstChargeId, setFirstChargeId] = useState<string>(() => {
    const preferred = request.editBatch?.firstChargeId
    if (preferred && openCharges.some((c) => c.id === preferred)) {
      return preferred
    }
    return ''
  })

  const [showDetails, setShowDetails] = useState(
    () => Boolean(request.editBatch?.reference || request.editBatch?.note),
  )
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [savedResult, setSavedResult] = useState<{
    amount: number
    newStillToPay: number
    newExtra: number
  } | null>(null)

  const submitLockRef = useRef(false)
  const parsedAmount = useMemo(() => {
    const n = Number(amountInput)
    return Number.isFinite(n) ? roundMoney(n) : NaN
  }, [amountInput])

  const validAmount = Number.isFinite(parsedAmount) && parsedAmount > 0

  const liveOutcome = useMemo(() => {
    if (!validAmount) return null
    const diff = roundMoney(baseSummary.stillToPay - parsedAmount)
    if (diff > 0) {
      return { kind: 'owe' as const, value: diff }
    }
    if (diff < 0) {
      return { kind: 'ahead' as const, value: Math.abs(diff) }
    }
    return { kind: 'even' as const, value: 0 }
  }, [baseSummary.stillToPay, parsedAmount, validAmount])

  const liveSplit = useMemo(() => {
    if (!validAmount) return []
    return previewSplit(
      charges,
      basePayments,
      parsedAmount,
      firstChargeId || null,
    )
  }, [basePayments, charges, firstChargeId, parsedAmount, validAmount])

  const firstTargetTitle = useMemo(() => {
    if (liveSplit.length > 0 && liveSplit[0].title !== 'Extra credit') {
      return liveSplit[0].title
    }
    return openCharges[0]?.title ?? 'Trip'
  }, [liveSplit, openCharges])

  const isEdit = Boolean(request.editBatch)
  const isPayNow = request.mode === 'pay_now'
  const cleanUpi = isPlaceholder(upiId) ? '' : upiId

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting || submitLockRef.current) return

    if (!validAmount || parsedAmount > 1000000) {
      setError('Enter an amount between Rs 0.01 and Rs 10,00,000.')
      return
    }
    if (!paidOn) {
      setError('Pick the date you paid.')
      return
    }

    setError(null)
    submitLockRef.current = true
    setSubmitting(true)

    try {
      const effectiveMethod: PaymentMethod = isPayNow ? method : method
      const resultRows = isEdit && request.editBatch
        ? await tripRepo.updateMyPaymentBatch({
            batchId: request.editBatch.batchId,
            amount: parsedAmount,
            method: effectiveMethod,
            reference: reference.trim().slice(0, 40),
            note: note.trim().slice(0, 140),
            paidOn,
            chargeId: firstChargeId || null,
          })
        : await tripRepo.submitPaymentAuto({
            amount: parsedAmount,
            method: effectiveMethod,
            reference: reference.trim().slice(0, 40),
            note: note.trim().slice(0, 140),
            paidOn,
            chargeId: firstChargeId || null,
          })

      const nextSummary = summarize(charges, [...resultRows, ...basePayments])
      await onSaved(resultRows, { editBatchId: request.editBatch?.batchId })
      setSavedResult({
        amount: parsedAmount,
        newStillToPay: nextSummary.stillToPay,
        newExtra: nextSummary.extra,
      })
    } catch (err) {
      notifyRepoError(err, {
        showToast,
        openLoginSheet: onAuthRequired,
      })
    } finally {
      submitLockRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-sheet-title"
    >
      <motion.button
        type="button"
        aria-label="Close payment sheet"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
        onClick={onClose}
        className="fixed inset-0 bg-[#060916]/80"
      />

      <motion.div
        initial={prefersReducedMotion ? { opacity: 0 } : { y: 36, opacity: 0 }}
        animate={prefersReducedMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
        exit={prefersReducedMotion ? { opacity: 0 } : { y: 36, opacity: 0 }}
        transition={prefersReducedMotion ? { duration: 0.1 } : SPRING_SHEET}
        className="relative z-10 max-h-[92dvh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl border border-gold/35 bg-[#121A3D] p-5 pb-[max(24px,env(safe-area-inset-bottom))] text-ivory shadow-[0_-12px_40px_rgba(0,0,0,0.55)] sm:rounded-3xl"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />

        {savedResult ? (
          <div className="space-y-4 py-3 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-teal/55 bg-teal/20 text-teal">
              <CheckCircle2 size={28} />
            </div>

            <div>
              <p className="caps-label text-teal">Sent for confirmation</p>
              <h2
                id="pay-sheet-title"
                className="tabular-lining mt-1 font-display text-3xl font-semibold text-ivory"
              >
                {formatMoney(savedResult.amount)}
              </h2>
              <p className="mt-1.5 text-sm text-ivory/90">
                {savedResult.newExtra > 0
                  ? `You're ${formatMoney(savedResult.newExtra)} ahead`
                  : savedResult.newStillToPay === 0
                    ? 'All paid'
                    : `Still to pay: ${formatMoney(savedResult.newStillToPay)}`}
              </p>
              <p className="mt-1 text-xs text-muted">
                Organiser will confirm once checked against bank statement.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[48px] w-full items-center justify-center rounded-2xl border border-teal/55 bg-teal/22 text-sm font-semibold text-ivory hover:bg-teal/30"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="caps-label text-gold/90">
                  {isEdit
                    ? 'Edit payment'
                    : isPayNow
                      ? 'Pay now'
                      : 'I already paid'}
                </p>
                <h2
                  id="pay-sheet-title"
                  className="mt-0.5 font-display text-xl font-semibold text-ivory"
                >
                  {isEdit
                    ? 'Update pending payment'
                    : isPayNow
                      ? 'Send via UPI & mark paid'
                      : 'Record an earlier payment'}
                </h2>
              </div>

              <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-muted hover:text-ivory"
              >
                <X size={18} />
              </button>
            </div>

            <form
              noValidate
              onSubmit={(e) => void handleSubmit(e)}
              className="mt-4 space-y-4"
            >
              {/* Big Amount Field + Quick Chips */}
              <div className="space-y-2">
                <label className="block space-y-1">
                  <span className="caps-label text-[10px] text-muted">
                    Amount (Rs)
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    max="1000000"
                    step="0.01"
                    value={amountInput}
                    onChange={(e) => {
                      setAmountInput(e.target.value)
                      if (error) setError(null)
                    }}
                    placeholder="0"
                    className="tabular-lining min-h-[56px] w-full rounded-2xl border border-gold/40 bg-[#0B1026] px-4 font-display text-3xl font-semibold text-ivory placeholder:text-muted/40 focus:border-cyan focus:outline-none"
                  />
                </label>

                {baseSummary.stillToPay > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAmountInput(String(roundMoney(baseSummary.stillToPay)))
                        setError(null)
                      }}
                      className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                        parsedAmount === roundMoney(baseSummary.stillToPay)
                          ? 'border-cyan/60 bg-cyan/20 text-ivory'
                          : 'border-white/15 bg-[#0B1026] text-muted hover:text-ivory'
                      }`}
                    >
                      Full {formatMoney(baseSummary.stillToPay)}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAmountInput(
                          String(roundMoney(baseSummary.stillToPay / 2)),
                        )
                        setError(null)
                      }}
                      className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                        parsedAmount === roundMoney(baseSummary.stillToPay / 2)
                          ? 'border-cyan/60 bg-cyan/20 text-ivory'
                          : 'border-white/15 bg-[#0B1026] text-muted hover:text-ivory'
                      }`}
                    >
                      Half ({formatMoney(roundMoney(baseSummary.stillToPay / 2))})
                    </button>
                  </div>
                )}

                {liveOutcome && (
                  <div className="space-y-0.5 text-xs">
                    <p
                      className={
                        liveOutcome.kind === 'ahead'
                          ? 'font-medium text-gold'
                          : liveOutcome.kind === 'even'
                            ? 'font-medium text-teal'
                            : 'text-ivory/85'
                      }
                    >
                      {liveOutcome.kind === 'ahead'
                        ? `You'll be ${formatMoney(liveOutcome.value)} ahead (that's okay)`
                        : liveOutcome.kind === 'even'
                          ? "After this you'll be all paid"
                          : `After this you'll still owe ${formatMoney(liveOutcome.value)}`}
                    </p>
                    {liveSplit.length > 0 && (
                      <p className="text-[11px] text-muted">
                        Applies to: {formatSplitText(liveSplit)}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Optional First-Expense Selector only when > 1 open charge */}
              {openCharges.length > 1 && (
                <label className="block space-y-1">
                  <span className="caps-label text-[10px] text-muted">
                    Choose which expense first
                  </span>
                  <select
                    value={firstChargeId}
                    onChange={(e) => setFirstChargeId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 text-base text-ivory focus:border-cyan focus:outline-none"
                  >
                    <option value="">Automatic (earliest due date)</option>
                    {openCharges.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({formatMoney(c.left)} left)
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {isPayNow ? (
                <>
                  {/* Pay with UPI section */}
                  <div className="space-y-2 rounded-2xl border border-gold/25 bg-[#0B1026]/55 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="caps-label text-[10px] text-gold">
                        Pay with UPI
                      </span>
                      {cleanUpi && (
                        <span className="truncate text-xs text-muted">
                          {cleanUpi}
                        </span>
                      )}
                    </div>

                    <UpiPayControls
                      upiId={cleanUpi}
                      upiName={upiName}
                      amount={validAmount ? parsedAmount : 0}
                      chargeId={firstChargeId || openCharges[0]?.id || null}
                      chargeTitle={firstTargetTitle}
                      groomName={groomName}
                    />
                  </div>

                  {/* Collapsed Add details */}
                  <div className="rounded-2xl border border-white/12 bg-[#0B1026]/55">
                    <button
                      type="button"
                      aria-expanded={showDetails}
                      onClick={() => setShowDetails((prev) => !prev)}
                      className="flex min-h-[44px] w-full items-center justify-between px-3.5 text-xs font-medium text-muted hover:text-ivory"
                    >
                      <span>Add details (UTR, note, date)</span>
                      <ChevronDown
                        size={16}
                        className={`transition-transform ${showDetails ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {showDetails && (
                      <div className="space-y-3 border-t border-white/10 p-3.5">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <label className="block space-y-1">
                            <span className="text-xs text-muted">
                              UTR / Reference (optional)
                            </span>
                            <input
                              type="text"
                              maxLength={40}
                              value={reference}
                              onChange={(e) => setReference(e.target.value)}
                              placeholder="e.g. 432198765432"
                              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 text-base text-ivory placeholder:text-muted/45 focus:border-cyan focus:outline-none"
                            />
                          </label>

                          <label className="block space-y-1">
                            <span className="text-xs text-muted">Date</span>
                            <input
                              type="date"
                              value={paidOn}
                              onChange={(e) => setPaidOn(e.target.value)}
                              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 text-base text-ivory focus:border-cyan focus:outline-none"
                            />
                          </label>
                        </div>

                        <label className="block space-y-1">
                          <span className="text-xs text-muted">
                            Note (optional)
                          </span>
                          <input
                            type="text"
                            maxLength={140}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="Optional note"
                            className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 text-base text-ivory placeholder:text-muted/45 focus:border-cyan focus:outline-none"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                /* Mode "I already paid" */
                <div className="space-y-3.5">
                  <div>
                    <p className="caps-label mb-1.5 text-[10px] text-muted">
                      How did you pay?
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {ALREADY_PAID_METHODS.map((m) => (
                        <button
                          key={m.value}
                          type="button"
                          onClick={() => setMethod(m.value)}
                          className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                            method === m.value
                              ? 'border-teal/65 bg-teal/20 text-ivory'
                              : 'border-white/15 bg-[#0B1026] text-muted hover:text-ivory'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/12 bg-[#0B1026] px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted">
                        Date:{' '}
                        <strong className="font-medium text-ivory">
                          {paidOn === todayIst
                            ? 'Today'
                            : formatShortDate(paidOn)}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowDatePicker((prev) => !prev)}
                        className="min-h-[36px] px-2 font-medium text-cyan hover:underline"
                      >
                        {showDatePicker ? 'Hide' : 'Change'}
                      </button>
                    </div>
                    {showDatePicker && (
                      <input
                        type="date"
                        value={paidOn}
                        onChange={(e) => setPaidOn(e.target.value)}
                        className="mt-2 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#121A3D] px-3 text-base text-ivory focus:border-cyan focus:outline-none"
                      />
                    )}
                  </div>

                  <label className="block space-y-1">
                    <span className="caps-label text-[10px] text-muted">
                      Note (optional)
                    </span>
                    <input
                      type="text"
                      maxLength={140}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Paid via GPay / cash to Monty, etc."
                      className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 text-base text-ivory placeholder:text-muted/45 focus:border-cyan focus:outline-none"
                    />
                  </label>
                </div>
              )}

              {error && (
                <p role="alert" className="text-xs font-medium text-coral">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-teal/65 bg-teal/22 px-4 text-sm font-semibold text-ivory shadow-[0_0_20px_rgba(20,184,166,0.22)] transition-colors hover:bg-teal/30 disabled:opacity-50"
              >
                <Sparkles size={16} className="text-teal" />
                <span>
                  {submitting
                    ? 'Saving...'
                    : isEdit
                      ? 'Save changes'
                      : isPayNow
                        ? `I've paid ${validAmount ? formatMoney(parsedAmount) : ''}`.trim()
                        : 'Add payment'}
                </span>
              </button>
            </form>
          </>
        )}
      </motion.div>
    </div>
  )
}

export function PaymentSheet({
  request,
  ...rest
}: PaymentSheetProps) {
  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {request && (
        <PaymentSheetPanel
          key={`${request.mode}-${request.editBatch?.batchId ?? 'new'}-${request.initialAmount ?? ''}`}
          request={request}
          {...rest}
        />
      )}
    </AnimatePresence>,
    document.body,
  )
}
