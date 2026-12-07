import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  isPlaceholder,
  tripRepo,
  useToast,
  type ChargeBalance,
  type Payment,
  type PaymentMethod,
} from '../data'
import { notifyRepoError } from '../lib/errors'
import {
  formatMoney,
  getTodayIstIsoDate,
  roundMoney,
} from '../lib/money'
import { isValidUpiId } from '../lib/upi'
import { UpiPayControls } from './UpiPayControls'

export interface PaymentSheetTarget {
  mode: 'create' | 'edit'
  charge: ChargeBalance | null
  payment?: Payment
  initialAmount?: number
  initialMethod?: PaymentMethod
  focusField?: 'amount' | 'reference'
}

interface PaymentSheetProps {
  target: PaymentSheetTarget | null
  upiId: string
  upiName: string
  groomName: string
  onClose: () => void
  onSaved: () => void | Promise<void>
  onAuthRequired: () => void
}

const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

const METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank' },
  { value: 'other', label: 'Other' },
]

interface PaymentSheetPanelProps extends Omit<PaymentSheetProps, 'target'> {
  target: PaymentSheetTarget
}

function getInitialAmountPrefill(target: PaymentSheetTarget): number {
  if (target.mode === 'edit' && target.payment) {
    return roundMoney(target.payment.amount)
  }
  if (target.initialAmount !== undefined) {
    return roundMoney(target.initialAmount)
  }
  if (target.charge) {
    return roundMoney(target.charge.remaining)
  }
  return 0
}

function PaymentSheetPanel({
  target,
  upiId,
  upiName,
  groomName,
  onClose,
  onSaved,
  onAuthRequired,
}: PaymentSheetPanelProps) {
  const prefersReducedMotion = useReducedMotion()
  const { showToast } = useToast()

  const initialPrefill = getInitialAmountPrefill(target)
  const [amountInput, setAmountInput] = useState(() =>
    initialPrefill > 0 ? String(initialPrefill) : '',
  )
  const [amountPreset, setAmountPreset] = useState<'full' | 'half' | 'custom'>(
    () =>
      target.mode === 'create' && target.charge && initialPrefill > 0
        ? 'full'
        : 'custom',
  )
  const [method, setMethod] = useState<PaymentMethod>(() =>
    target.mode === 'edit' && target.payment
      ? target.payment.method
      : (target.initialMethod ?? 'upi'),
  )
  const [reference, setReference] = useState(() =>
    target.mode === 'edit' && target.payment ? target.payment.reference : '',
  )
  const [note, setNote] = useState(() =>
    target.mode === 'edit' && target.payment ? target.payment.note : '',
  )
  const [paidOn, setPaidOn] = useState(() =>
    target.mode === 'edit' && target.payment && target.payment.paidOn
      ? target.payment.paidOn
      : getTodayIstIsoDate(),
  )
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const amountRef = useRef<HTMLInputElement | null>(null)
  const refInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (target.focusField === 'reference') {
        refInputRef.current?.focus()
      } else if (target.focusField === 'amount') {
        amountRef.current?.focus()
        amountRef.current?.select()
      }
    }, 120)
    return () => window.clearTimeout(timer)
  }, [target.focusField])

  const parsedAmount = useMemo(() => {
    const n = Number(amountInput)
    return Number.isFinite(n) ? roundMoney(n) : NaN
  }, [amountInput])

  const remainingForCharge = useMemo(() => {
    if (!target.charge) return null
    if (target.mode === 'edit' && target.payment) {
      return roundMoney(target.charge.remaining + target.payment.amount)
    }
    return target.charge.remaining
  }, [target])

  const creditExtra = useMemo(() => {
    if (
      remainingForCharge === null ||
      !Number.isFinite(parsedAmount) ||
      parsedAmount <= remainingForCharge
    ) {
      return 0
    }
    return roundMoney(parsedAmount - remainingForCharge)
  }, [parsedAmount, remainingForCharge])

  const canShowUpiLaunch =
    target.mode === 'create' &&
    method === 'upi' &&
    !isPlaceholder(upiId) &&
    isValidUpiId(upiId) &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return

    if (
      Number.isNaN(parsedAmount) ||
      parsedAmount <= 0 ||
      parsedAmount > 1000000
    ) {
      setError('Enter an amount between Rs 0.01 and Rs 10,00,000.')
      return
    }
    if (!paidOn) {
      setError('Select the payment date.')
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      if (target.mode === 'edit' && target.payment) {
        await tripRepo.updateMyPayment({
          paymentId: target.payment.id,
          amount: parsedAmount,
          method,
          reference: reference.trim().slice(0, 40),
          note: note.trim(),
          paidOn,
        })
        showToast('Payment updated.', 'success')
      } else {
        await tripRepo.submitPayment({
          chargeId: target.charge ? target.charge.id : null,
          amount: parsedAmount,
          method,
          reference: reference.trim().slice(0, 40),
          note: note.trim(),
          paidOn,
        })
        showToast(
          'Payment recorded. Organiser will verify against their statement.',
          'success',
        )
      }
      await onSaved()
      onClose()
    } catch (err) {
      notifyRepoError(err, {
        showToast,
        openLoginSheet: onAuthRequired,
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-sheet-title"
    >
      <motion.button
        type="button"
        aria-label="Close payment sheet"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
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

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="caps-label text-gold/90">
                  {target.mode === 'edit'
                    ? 'Edit pending payment'
                    : 'Record a payment'}
                </p>
                <h2
                  id="payment-sheet-title"
                  className="mt-1 truncate font-display text-xl font-semibold text-ivory"
                >
                  {target.charge ? target.charge.title : 'On account (general)'}
                </h2>
                {remainingForCharge !== null && (
                  <p className="tabular-lining mt-0.5 text-xs text-muted">
                    Remaining on this charge:{' '}
                    <span className="font-medium text-ivory">
                      {formatMoney(remainingForCharge)}
                    </span>
                  </p>
                )}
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

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
              {/* Quick chips when charge has remaining > 0 */}
              {target.charge && target.charge.remaining > 0 && target.mode === 'create' && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAmountPreset('full')
                      setAmountInput(String(roundMoney(target.charge!.remaining)))
                      setError(null)
                    }}
                    className={`min-h-[44px] rounded-xl border px-3 text-xs font-medium transition-colors ${
                      amountPreset === 'full'
                        ? 'border-cyan/60 bg-cyan/20 text-ivory'
                        : 'border-white/15 bg-[#0B1026] text-muted hover:text-ivory'
                    }`}
                  >
                    Full remaining ({formatMoney(target.charge.remaining)})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const half = roundMoney(target.charge!.remaining / 2)
                      setAmountPreset('half')
                      setAmountInput(String(half))
                      setError(null)
                    }}
                    className={`min-h-[44px] rounded-xl border px-3 text-xs font-medium transition-colors ${
                      amountPreset === 'half'
                        ? 'border-cyan/60 bg-cyan/20 text-ivory'
                        : 'border-white/15 bg-[#0B1026] text-muted hover:text-ivory'
                    }`}
                  >
                    Half ({formatMoney(roundMoney(target.charge.remaining / 2))})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAmountPreset('custom')
                      amountRef.current?.focus()
                      amountRef.current?.select()
                    }}
                    className={`min-h-[44px] rounded-xl border px-3 text-xs font-medium transition-colors ${
                      amountPreset === 'custom'
                        ? 'border-magenta/60 bg-magenta/18 text-ivory'
                        : 'border-white/15 bg-[#0B1026] text-muted hover:text-ivory'
                    }`}
                  >
                    Custom
                  </button>
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="caps-label text-[10px] text-muted">
                  Amount (Rs)
                </span>
                <input
                  ref={amountRef}
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max="1000000"
                  step="0.01"
                  required
                  value={amountInput}
                  onChange={(e) => {
                    setAmountPreset('custom')
                    setAmountInput(e.target.value)
                    if (error) setError(null)
                  }}
                  placeholder="e.g. 2500"
                  className="tabular-lining min-h-[48px] w-full rounded-xl border border-gold/35 bg-[#0B1026] px-3.5 text-base font-medium text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
                />
              </label>

              {creditExtra > 0 && (
                <div className="flex items-start gap-2 rounded-xl border border-gold/45 bg-gold/12 px-3 py-2.5 text-xs text-ivory">
                  <AlertTriangle
                    size={15}
                    className="mt-0.5 shrink-0 text-gold"
                  />
                  <span>
                    {formatMoney(creditExtra)} extra will show as credit on your
                    account.
                  </span>
                </div>
              )}

              <div>
                <p className="caps-label mb-1.5 text-[10px] text-muted">
                  Payment method
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {METHODS.map((m) => (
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

              {canShowUpiLaunch && (
                <div className="rounded-2xl border border-cyan/30 bg-[#0B1026]/85 p-3">
                  <p className="caps-label mb-2 text-[9.5px] text-cyan">
                    Pay now via UPI ({upiName || groomName})
                  </p>
                  <UpiPayControls
                    upiId={upiId}
                    upiName={upiName}
                    amount={parsedAmount}
                    chargeId={target.charge ? target.charge.id : null}
                    chargeTitle={
                      target.charge ? target.charge.title : 'On account'
                    }
                    groomName={groomName}
                    compact
                  />
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">
                    Some UPI apps limit prefilled amounts on personal UPI IDs.
                    After paying, tap Record below so the organiser can confirm it
                    against their bank statement.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="caps-label text-[10px] text-muted">
                    UTR / Reference (optional)
                  </span>
                  <input
                    ref={refInputRef}
                    type="text"
                    maxLength={40}
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="e.g. 432198765432"
                    className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3.5 text-base text-ivory placeholder:text-muted/45 focus:border-cyan focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="caps-label text-[10px] text-muted">
                    Paid on
                  </span>
                  <input
                    type="date"
                    required
                    value={paidOn}
                    onChange={(e) => setPaidOn(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3.5 text-base text-ivory focus:border-cyan focus:outline-none"
                  />
                </label>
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
                  placeholder="Paid from Priya's GPay, etc."
                  className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3.5 text-base text-ivory placeholder:text-muted/45 focus:border-cyan focus:outline-none"
                />
              </label>

              {error && (
                <p role="alert" className="text-xs font-medium text-coral">
                  {error}
                </p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[48px] flex-1 rounded-2xl border border-white/15 bg-white/5 px-4 text-sm font-medium text-muted hover:text-ivory"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex min-h-[48px] flex-[2] items-center justify-center gap-2 rounded-2xl border border-teal/60 bg-teal/22 px-4 text-sm font-semibold text-ivory shadow-[0_0_20px_rgba(20,184,166,0.22)] transition-colors hover:bg-teal/30 disabled:opacity-50"
                >
                  <CheckCircle2 size={16} className="text-teal" />
                  <span>
                    {submitting
                      ? 'Saving...'
                      : target.mode === 'edit'
                        ? 'Update payment'
                        : 'Record payment'}
                  </span>
                </button>
              </div>
            </form>
      </motion.div>
    </div>
  )
}

export function PaymentSheet({
  target,
  ...rest
}: PaymentSheetProps) {
  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {target && (
        <PaymentSheetPanel
          key={`${target.mode}-${target.charge?.id ?? 'account'}-${target.payment?.id ?? 'new'}-${target.initialAmount ?? ''}`}
          target={target}
          {...rest}
        />
      )}
    </AnimatePresence>,
    document.body,
  )
}
