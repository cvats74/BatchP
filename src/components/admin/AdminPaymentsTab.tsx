import {
  CheckCircle2,
  Copy,
  Download,
  IndianRupee,
  Info,
  Link2,
  MessageCircle,
  Plus,
  Search,
  SlidersHorizontal,
  Split,
  Trash2,
  XCircle,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { formatShortDate, useToast } from '../../data'
import {
  adminRepo,
  type AdminCharge,
  type AdminChargeBalance,
  type AdminGuest,
  type AdminPayment,
  type CreateChargeInput,
  type UpdateChargeInput,
} from '../../data/adminRepo'
import type {
  Charge,
  PaymentAdjustKind,
  PaymentMethod,
} from '../../data/types'
import { mapRpcError } from '../../lib/errors'
import {
  getTodayIstIsoDate,
  roundMoney,
  sumMoney,
} from '../../lib/money'
import {
  computeChargeBreakdown,
  formatSplitText,
  groupBatches,
  previewSplit,
  summarize,
  summarizeByGuests,
  type PaymentBatch,
} from '../../lib/payments'
import {
  ADMIN_CARD_CLASS,
  ADMIN_DANGER_BTN_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
  ADMIN_SELECT_CLASS,
  AdminAccordionRow,
  AdminBottomSheet,
  AdminFloatingAddButton,
} from './AdminPrimitives'
import {
  CHARGE_BALANCE_STYLE,
  PAYMENT_STATUS_STYLE,
  buildAppPayLink,
  copyTextToClipboard,
  formatInr,
  openWhatsAppWithText,
} from './adminUtils'

interface AdminPaymentsTabProps {
  guests: AdminGuest[]
  charges: AdminCharge[]
  chargeBalances: AdminChargeBalance[]
  payments: AdminPayment[]
  onRefreshPayments: () => Promise<void>
  onRequestDeleteCharge: (charge: AdminCharge) => void
  onRequestDeleteTitle: (title: string, count: number) => void
}

type SplitAudience = 'non_groom' | 'rsvp_in' | 'everyone' | 'custom'
type SplitMode = 'equal' | 'custom_amounts'
type SplitStep = 1 | 2 | 3

const METHOD_LABELS: Record<PaymentMethod, string> = {
  upi: 'UPI',
  cash: 'Cash',
  bank: 'Bank',
  other: 'Other',
}

function computeSplitShares(total: number, count: number): number[] {
  if (count <= 0 || total <= 0 || Number.isNaN(total)) {
    return new Array<number>(Math.max(0, count)).fill(0)
  }
  if (Number.isInteger(total)) {
    const base = Math.floor(total / count)
    const rem = total % count
    return Array.from({ length: count }, (_, idx) =>
      idx < rem ? base + 1 : base,
    )
  }
  const totalPaise = Math.round(total * 100)
  const base = Math.floor(totalPaise / count)
  const rem = totalPaise % count
  return Array.from(
    { length: count },
    (_, idx) => (idx < rem ? base + 1 : base) / 100,
  )
}

function csvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value)
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

interface ChargeRowEditorProps {
  charge: AdminCharge
  balance?: AdminChargeBalance
  busy: boolean
  showTitle?: boolean
  onUpdate: (chargeId: string, patch: UpdateChargeInput) => Promise<void>
  onDelete: (charge: AdminCharge) => void
}

function ChargeRowEditor({
  charge,
  balance,
  busy,
  showTitle = false,
  onUpdate,
  onDelete,
}: ChargeRowEditorProps) {
  const [amountDraft, setAmountDraft] = useState(String(charge.amount))
  const [dueDraft, setDueDraft] = useState(charge.dueDate ?? '')
  const [noteDraft, setNoteDraft] = useState(charge.adminNote)
  const [error, setError] = useState<string | null>(null)

  const parsedAmount = Number(amountDraft)
  const isDirty =
    parsedAmount !== charge.amount ||
    (dueDraft || null) !== (charge.dueDate ?? null) ||
    noteDraft.trim() !== charge.adminNote.trim()

  const badgeStyle = balance
    ? CHARGE_BALANCE_STYLE[balance.balanceState]
    : null

  const handleSave = () => {
    if (Number.isNaN(parsedAmount) || parsedAmount < 0) {
      setError('Enter a valid amount >= 0.')
      return
    }
    setError(null)
    void onUpdate(charge.id, {
      amount: roundMoney(parsedAmount),
      dueDate: dueDraft || null,
      adminNote: noteDraft.trim(),
    })
  }

  return (
    <div className="space-y-3 rounded-xl border border-white/10 bg-[#0B1026] p-3">
      {(showTitle || badgeStyle) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {showTitle ? (
            <p className="truncate text-sm font-semibold text-ivory">
              {charge.title}
            </p>
          ) : (
            <span className="tabular-lining text-xs text-muted">
              {balance
                ? `Paid ${formatInr(balance.confirmedAmount)} · Rem ${formatInr(balance.remaining)}`
                : ''}
            </span>
          )}
          {badgeStyle && (
            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeStyle.className}`}
            >
              {badgeStyle.label}
            </span>
          )}
        </div>
      )}

      {showTitle && balance && (
        <div className="flex flex-wrap gap-3 text-xs text-muted">
          <span className="tabular-lining">
            Confirmed:{' '}
            <strong className="text-teal">
              {formatInr(balance.confirmedAmount)}
            </strong>
          </span>
          <span className="tabular-lining">
            Awaiting:{' '}
            <strong className="text-cyan">
              {formatInr(balance.pendingAmount)}
            </strong>
          </span>
          <span className="tabular-lining">
            Remaining:{' '}
            <strong className="text-ivory">
              {formatInr(balance.remaining)}
            </strong>
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted">Amount (Rs)</span>
          <input
            type="number"
            min="0"
            step="any"
            disabled={busy}
            value={amountDraft}
            onChange={(e) => {
              setAmountDraft(e.target.value)
              if (error) setError(null)
            }}
            className={`${ADMIN_INPUT_CLASS} tabular-lining`}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted">Due date</span>
          <input
            type="date"
            disabled={busy}
            value={dueDraft}
            onChange={(e) => setDueDraft(e.target.value)}
            className={ADMIN_INPUT_CLASS}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted">Note</span>
          <input
            type="text"
            disabled={busy}
            value={noteDraft}
            placeholder="Optional note..."
            onChange={(e) => setNoteDraft(e.target.value)}
            className={ADMIN_INPUT_CLASS}
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="text-xs text-coral">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={() => onDelete(charge)}
          aria-label={`Delete ${charge.title} for ${charge.guestName}`}
          className={ADMIN_DANGER_BTN_CLASS}
        >
          <Trash2 size={14} />
          <span>Delete</span>
        </button>

        <button
          type="button"
          disabled={busy || !isDirty}
          onClick={handleSave}
          className={ADMIN_PRIMARY_BTN_CLASS}
        >
          {busy ? 'Saving...' : 'Save'}
        </button>
      </div>
    </div>
  )
}

export function AdminPaymentsTab({
  guests,
  charges,
  chargeBalances,
  payments,
  onRefreshPayments,
  onRequestDeleteCharge,
  onRequestDeleteTitle,
}: AdminPaymentsTabProps) {
  const { showToast } = useToast()

  const [expandedGuestId, setExpandedGuestId] = useState<string | null>(null)
  const [desktopView, setDesktopView] = useState<'ledger' | 'matrix'>('ledger')
  const [busyChargeId, setBusyChargeId] = useState<string | null>(null)
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)

  // Queue multi-select + adjust/reject inline state (keyed by batchId)
  const [selectedQueueIds, setSelectedQueueIds] = useState<string[]>([])
  const [calcInfoOpen, setCalcInfoOpen] = useState(false)
  const [adjustingBatchId, setAdjustingBatchId] = useState<string | null>(
    null,
  )
  const [adjustReceivedInput, setAdjustReceivedInput] = useState('')
  const [adjustKind, setAdjustKind] = useState<PaymentAdjustKind>('corrected')
  const [adjustNoteInput, setAdjustNoteInput] = useState('')
  const [rejectingBatchId, setRejectingBatchId] = useState<string | null>(
    null,
  )
  const [rejectReasonInput, setRejectReasonInput] = useState('')

  // Bottom sheets
  const [splitOpen, setSplitOpen] = useState(false)
  const [splitStep, setSplitStep] = useState<SplitStep>(1)
  const [splitStepError, setSplitStepError] = useState<string | null>(null)
  const [singleOpen, setSingleOpen] = useState(false)
  const [singleError, setSingleError] = useState<string | null>(null)
  const [cashOpen, setCashOpen] = useState(false)
  const [cashError, setCashError] = useState<string | null>(null)

  // Split stepper state
  const [splitTitle, setSplitTitle] = useState('')
  const [splitTotal, setSplitTotal] = useState('')
  const [splitDueDate, setSplitDueDate] = useState('')
  const [splitAudience, setSplitAudience] =
    useState<SplitAudience>('non_groom')
  const [splitMode, setSplitMode] = useState<SplitMode>('equal')
  const [groomPaysZero, setGroomPaysZero] = useState(true)
  const [customSelectedIds, setCustomSelectedIds] = useState<string[]>([])
  const [customInitDone, setCustomInitDone] = useState(false)
  const [guestSearch, setGuestSearch] = useState('')
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({})
  const [creatingSplit, setCreatingSplit] = useState(false)

  // Single charge state
  const [singleGuestId, setSingleGuestId] = useState('')
  const [singleTitle, setSingleTitle] = useState('')
  const [singleAmount, setSingleAmount] = useState('')
  const [singleDueDate, setSingleDueDate] = useState('')
  const [singleNote, setSingleNote] = useState('')
  const [creatingSingle, setCreatingSingle] = useState(false)

  // Cash / offline confirmed payment state
  const [cashGuestId, setCashGuestId] = useState('')
  const [cashChargeId, setCashChargeId] = useState('')
  const [cashAmount, setCashAmount] = useState('')
  const [cashMethod, setCashMethod] = useState<PaymentMethod>('cash')
  const [cashNote, setCashNote] = useState('')
  const [cashPaidOn, setCashPaidOn] = useState(getTodayIstIsoDate)
  const [creatingCash, setCreatingCash] = useState(false)

  // Allocation draft map (paymentId -> chargeId)
  const [allocateTargetByPayment, setAllocateTargetByPayment] = useState<
    Record<string, string>
  >({})

  const guestsById = useMemo(
    () => new Map(guests.map((g) => [g.id, g.name])),
    [guests],
  )

  const chargeTitlesById = useMemo(
    () => new Map(charges.map((c) => [c.id, c.title])),
    [charges],
  )

  const balanceByChargeId = useMemo(() => {
    const map = new Map<string, AdminChargeBalance>()
    for (const b of chargeBalances) {
      map.set(b.id, b)
    }
    return map
  }, [chargeBalances])

  const awaitingBatches = useMemo(() => {
    const submittedRows = payments.filter((p) => p.status === 'submitted')
    return groupBatches(submittedRows, chargeTitlesById).map((batch) => ({
      ...batch,
      guestName: guestsById.get(batch.guestId) ?? 'Guest',
    }))
  }, [chargeTitlesById, guestsById, payments])

  const selectedQueueSet = useMemo(() => {
    const valid = new Set(awaitingBatches.map((b) => b.batchId))
    return new Set(selectedQueueIds.filter((id) => valid.has(id)))
  }, [awaitingBatches, selectedQueueIds])

  const guestLedgerStats = useMemo(() => {
    const map = new Map<
      string,
      {
        byTitle: Map<string, AdminCharge[]>
        allCharges: AdminCharge[]
        guestPayments: AdminPayment[]
        onAccountPayments: AdminPayment[]
        assigned: number
        confirmed: number
        awaiting: number
        remaining: number
        credit: number
        nearestDue: string | null
      }
    >()

    const chargesByGuest = new Map<string, AdminCharge[]>()
    for (const c of charges) {
      const list = chargesByGuest.get(c.guestId)
      if (list) list.push(c)
      else chargesByGuest.set(c.guestId, [c])
    }

    const paymentsByGuest = new Map<string, AdminPayment[]>()
    for (const p of payments) {
      const list = paymentsByGuest.get(p.guestId)
      if (list) list.push(p)
      else paymentsByGuest.set(p.guestId, [p])
    }

    for (const g of guests) {
      const guestCharges = chargesByGuest.get(g.id) ?? []
      const guestPayments = paymentsByGuest.get(g.id) ?? []
      const byTitle = new Map<string, AdminCharge[]>()
      for (const c of guestCharges) {
        const list = byTitle.get(c.title)
        if (list) list.push(c)
        else byTitle.set(c.title, [c])
      }

      const guestSummary = summarize(guestCharges, guestPayments)
      const breakdown = computeChargeBreakdown(guestCharges, guestPayments)
      let nearestDue: string | null = null
      for (const item of breakdown) {
        if (
          item.left > 0 &&
          item.dueDate &&
          (!nearestDue || item.dueDate < nearestDue)
        ) {
          nearestDue = item.dueDate
        }
      }

      map.set(g.id, {
        byTitle,
        allCharges: guestCharges,
        guestPayments,
        onAccountPayments: guestPayments.filter(
          (p) => p.chargeId === null && p.status !== 'rejected',
        ),
        assigned: guestSummary.total,
        confirmed: guestSummary.confirmed,
        awaiting: guestSummary.pending,
        remaining: guestSummary.stillToPay,
        credit: guestSummary.extra,
        nearestDue,
      })
    }

    return map
  }, [guests, charges, payments])

  const summary = useMemo(() => {
    const totals = summarizeByGuests(
      guests.map((g) => g.id),
      charges,
      payments,
    )
    return {
      expected: totals.expected,
      confirmed: totals.confirmed,
      awaiting: totals.awaiting,
      outstanding: totals.outstanding,
      overpaidCredit: totals.overpaidCredit,
    }
  }, [guests, charges, payments])

  const chargeColumns = useMemo(() => {
    const map = new Map<
      string,
      { title: string; total: number; count: number }
    >()
    for (const c of charges) {
      const existing = map.get(c.title)
      if (existing) {
        existing.total = roundMoney(existing.total + c.amount)
        existing.count += 1
      } else {
        map.set(c.title, { title: c.title, total: c.amount, count: 1 })
      }
    }
    return Array.from(map.values())
  }, [charges])

  const customSelectedSet = useMemo(
    () => new Set(customSelectedIds),
    [customSelectedIds],
  )

  const filteredCustomGuests = useMemo(() => {
    const q = guestSearch.trim().toLowerCase()
    if (!q) return guests
    return guests.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.nickname.toLowerCase().includes(q),
    )
  }, [guests, guestSearch])

  const splitPreview = useMemo(() => {
    const totalNum = Number(splitTotal)
    const validTotal = !Number.isNaN(totalNum) && totalNum > 0
    const totalPaise = validTotal ? Math.round(totalNum * 100) : 0

    const eligible = guests.filter((g) => {
      if (splitAudience === 'non_groom') return g.role !== 'groom'
      if (splitAudience === 'rsvp_in') return g.rsvp === 'in'
      if (splitAudience === 'custom') return customSelectedSet.has(g.id)
      return true
    })

    const payingGuests = groomPaysZero
      ? eligible.filter((g) => g.role !== 'groom')
      : eligible
    const excludedGroom =
      groomPaysZero && eligible.some((g) => g.role === 'groom')

    if (splitMode === 'custom_amounts') {
      let allocatedPaise = 0
      let hasInvalidAmount = false

      const rows = payingGuests.map((guest) => {
        const raw = (customAmounts[guest.id] ?? '').trim()
        if (!raw) {
          return { guest, amount: 0 }
        }
        const parsed = Number(raw)
        if (Number.isNaN(parsed) || parsed < 0) {
          hasInvalidAmount = true
          return { guest, amount: 0 }
        }
        const paise = Math.round(parsed * 100)
        allocatedPaise += paise
        return { guest, amount: paise / 100 }
      })

      const remainingPaise = totalPaise - allocatedPaise
      const sum = allocatedPaise / 100

      return {
        eligibleCount: eligible.length,
        rows,
        excludedGroom,
        validTotal,
        sum,
        remainingRupees: remainingPaise / 100,
        remainingPaise,
        hasInvalidAmount,
        canCreate:
          Boolean(splitTitle.trim()) &&
          validTotal &&
          payingGuests.length > 0 &&
          !hasInvalidAmount &&
          remainingPaise === 0,
      }
    }

    const shares = computeSplitShares(totalNum, payingGuests.length)
    const rows = payingGuests.map((guest, idx) => ({
      guest,
      amount: shares[idx] ?? 0,
    }))
    const sum = roundMoney(rows.reduce((acc, item) => acc + item.amount, 0))

    return {
      eligibleCount: eligible.length,
      rows,
      excludedGroom,
      validTotal,
      sum,
      remainingRupees: 0,
      remainingPaise: 0,
      hasInvalidAmount: false,
      canCreate:
        Boolean(splitTitle.trim()) && validTotal && payingGuests.length > 0,
    }
  }, [
    guests,
    splitTitle,
    splitTotal,
    splitAudience,
    splitMode,
    groomPaysZero,
    customSelectedSet,
    customAmounts,
  ])

  const handleConfirmBatch = async (b: PaymentBatch & { guestName: string }) => {
    if (busyPaymentId) return
    setBusyPaymentId(b.batchId)
    try {
      await adminRepo.confirmPaymentBatchAdmin(b.batchId)
      await onRefreshPayments()
      setSelectedQueueIds((prev) => prev.filter((id) => id !== b.batchId))
      showToast(
        `Confirmed ${formatInr(b.amount)} from ${b.guestName}.`,
        'success',
      )
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to confirm payment.').message, 'error')
    } finally {
      setBusyPaymentId(null)
    }
  }

  const handleBulkConfirm = async () => {
    const ids = Array.from(selectedQueueSet)
    if (ids.length === 0 || bulkBusy) return
    setBulkBusy(true)
    try {
      await adminRepo.confirmPaymentBatchesBulkAdmin(ids)
      await onRefreshPayments()
      setSelectedQueueIds([])
      showToast(
        `Confirmed ${ids.length} ${ids.length === 1 ? 'payment' : 'payments'}.`,
        'success',
      )
    } catch (err) {
      showToast(mapRpcError(err, 'Bulk confirm failed.').message, 'error')
    } finally {
      setBulkBusy(false)
    }
  }

  const handleAdjustBatchConfirm = async (
    b: PaymentBatch & { guestName: string },
  ) => {
    if (busyPaymentId) return
    const entered = roundMoney(b.amount)
    const received = roundMoney(Number(adjustReceivedInput))
    if (!Number.isFinite(received) || received <= 0 || received > 1000000) {
      showToast(
        'Enter an amount between Rs 0.01 and Rs 10,00,000.',
        'error',
      )
      return
    }
    const kind: PaymentAdjustKind =
      received > entered ? 'corrected' : adjustKind

    setBusyPaymentId(b.batchId)
    try {
      await adminRepo.adjustBatch(b.batchId, received, kind, adjustNoteInput)
      await onRefreshPayments()
      setAdjustingBatchId(null)
      setAdjustReceivedInput('')
      setAdjustKind('corrected')
      setAdjustNoteInput('')
      showToast(
        `Confirmed ${formatInr(received)} for ${b.guestName}.`,
        'success',
      )
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to adjust batch.').message, 'error')
    } finally {
      setBusyPaymentId(null)
    }
  }

  const handleRejectBatch = async (
    b: PaymentBatch & { guestName: string },
  ) => {
    if (busyPaymentId) return
    if (!rejectReasonInput.trim()) {
      showToast('Enter a rejection reason for the guest.', 'error')
      return
    }
    setBusyPaymentId(b.batchId)
    try {
      await adminRepo.rejectPaymentBatchAdmin(b.batchId, rejectReasonInput)
      await onRefreshPayments()
      setRejectingBatchId(null)
      setRejectReasonInput('')
      showToast(`Rejected payment from ${b.guestName}.`, 'info')
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to reject payment.').message, 'error')
    } finally {
      setBusyPaymentId(null)
    }
  }

  const handleAllocatePayment = async (payment: AdminPayment) => {
    const targetChargeId = allocateTargetByPayment[payment.id]
    if (!targetChargeId || busyPaymentId) return
    setBusyPaymentId(payment.id)
    try {
      await adminRepo.allocatePaymentToChargeAdmin(payment.id, targetChargeId)
      await onRefreshPayments()
      showToast('Allocated payment to charge.', 'success')
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to allocate payment.').message, 'error')
    } finally {
      setBusyPaymentId(null)
    }
  }

  const handleUpdateCharge = async (
    chargeId: string,
    patch: UpdateChargeInput,
  ) => {
    setBusyChargeId(chargeId)
    try {
      const updated = await adminRepo.updateCharge(chargeId, patch)
      await onRefreshPayments()
      showToast(
        `Updated ${updated.title} for ${updated.guestName}.`,
        'success',
      )
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to update charge.').message, 'error')
    } finally {
      setBusyChargeId(null)
    }
  }

  const handleOpenSplit = () => {
    setSplitStep(1)
    setSplitStepError(null)
    setSplitOpen(true)
  }

  const handleOpenSingle = () => {
    setSingleGuestId(guests[0]?.id ?? '')
    setSingleTitle('')
    setSingleAmount('')
    setSingleDueDate('')
    setSingleNote('')
    setSingleError(null)
    setSingleOpen(true)
  }

  const handleOpenCashSheet = (guestId?: string) => {
    const targetGuest = guestId || guests[0]?.id || ''
    const stats = guestLedgerStats.get(targetGuest)
    setCashGuestId(targetGuest)
    setCashChargeId('')
    const suggested =
      stats && stats.remaining > 0 ? String(stats.remaining) : ''
    setCashAmount(suggested)
    setCashMethod('cash')
    setCashNote('')
    setCashPaidOn(getTodayIstIsoDate())
    setCashError(null)
    setCashOpen(true)
  }

  const handleAudienceChange = (next: SplitAudience) => {
    setSplitAudience(next)
    setSplitStepError(null)
    if (next === 'custom' && !customInitDone) {
      setCustomSelectedIds(guests.map((g) => g.id))
      setCustomInitDone(true)
    }
  }

  const toggleCustomGuest = (guestId: string) => {
    setCustomSelectedIds((prev) =>
      prev.includes(guestId)
        ? prev.filter((id) => id !== guestId)
        : [...prev, guestId],
    )
  }

  const handleSelectAllCustom = () => {
    const visibleIds = filteredCustomGuests.map((g) => g.id)
    setCustomSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])))
  }

  const handleSelectNoneCustom = () => {
    if (!guestSearch.trim()) {
      setCustomSelectedIds([])
      return
    }
    const visibleSet = new Set(filteredCustomGuests.map((g) => g.id))
    setCustomSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)))
  }

  const handlePrefillEqualAmounts = () => {
    const totalNum = Number(splitTotal)
    if (
      Number.isNaN(totalNum) ||
      totalNum <= 0 ||
      splitPreview.rows.length === 0
    ) {
      return
    }
    const shares = computeSplitShares(totalNum, splitPreview.rows.length)
    const nextMap: Record<string, string> = { ...customAmounts }
    splitPreview.rows.forEach(({ guest }, idx) => {
      nextMap[guest.id] = String(shares[idx] ?? 0)
    })
    setCustomAmounts(nextMap)
  }

  const handleSplitNext = () => {
    if (splitStep === 1) {
      if (!splitTitle.trim()) {
        setSplitStepError('Expense title is required.')
        return
      }
      if (!splitPreview.validTotal) {
        setSplitStepError('Enter a total amount greater than Rs 0.')
        return
      }
      setSplitStepError(null)
      setSplitStep(2)
      return
    }

    if (splitStep === 2) {
      if (splitPreview.rows.length === 0) {
        setSplitStepError('Select at least one paying guest.')
        return
      }
      if (splitMode === 'custom_amounts') {
        if (splitPreview.hasInvalidAmount) {
          setSplitStepError('Custom amounts must be Rs 0 or more.')
          return
        }
        if (splitPreview.remainingPaise !== 0) {
          setSplitStepError(
            'Allocated amounts must add up to the exact total.',
          )
          return
        }
      }
      setSplitStepError(null)
      setSplitStep(3)
    }
  }

  const handleCreateSplit = async () => {
    if (creatingSplit || !splitPreview.canCreate) return
    setCreatingSplit(true)
    try {
      const inputs: CreateChargeInput[] = splitPreview.rows.map(
        ({ guest, amount }) => ({
          guestId: guest.id,
          title: splitTitle.trim(),
          amount,
          dueDate: splitDueDate || null,
        }),
      )
      const created = await adminRepo.addCharges(inputs)
      await onRefreshPayments()
      showToast(
        `Created ${created.length} "${splitTitle.trim()}" charges (${formatInr(splitPreview.sum)}).`,
        'success',
      )
      setSplitTitle('')
      setSplitTotal('')
      setSplitDueDate('')
      setCustomAmounts({})
      setGuestSearch('')
      setSplitStep(1)
      setSplitOpen(false)
    } catch (err) {
      showToast(
        mapRpcError(err, 'Unable to create split charges.').message,
        'error',
      )
    } finally {
      setCreatingSplit(false)
    }
  }

  const handleCreateSingle = async (e: FormEvent) => {
    e.preventDefault()
    if (creatingSingle) return
    const targetGuestId = singleGuestId || guests[0]?.id
    const amountNum = Number(singleAmount)
    if (!targetGuestId) {
      setSingleError('Select a guest.')
      return
    }
    if (!singleTitle.trim()) {
      setSingleError('Charge title is required.')
      return
    }
    if (Number.isNaN(amountNum) || amountNum < 0) {
      setSingleError('Enter an amount >= 0.')
      return
    }
    setSingleError(null)
    setCreatingSingle(true)
    try {
      await adminRepo.addCharges([
        {
          guestId: targetGuestId,
          title: singleTitle.trim(),
          amount: roundMoney(amountNum),
          dueDate: singleDueDate || null,
          adminNote: singleNote.trim(),
        },
      ])
      await onRefreshPayments()
      setSingleOpen(false)
      showToast(`Added "${singleTitle.trim()}".`, 'success')
    } catch (err) {
      const msg = mapRpcError(err, 'Unable to create charge.').message
      setSingleError(msg)
      showToast(msg, 'error')
    } finally {
      setCreatingSingle(false)
    }
  }

  const handleCreateCashPayment = async (e: FormEvent) => {
    e.preventDefault()
    if (creatingCash) return
    const targetGuestId = cashGuestId || guests[0]?.id
    const amountNum = roundMoney(Number(cashAmount))
    if (!targetGuestId) {
      setCashError('Select a guest.')
      return
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > 1000000) {
      setCashError('Enter an amount between Rs 0.01 and Rs 10,00,000.')
      return
    }
    if (!cashPaidOn) {
      setCashError('Select payment date.')
      return
    }
    setCashError(null)
    setCreatingCash(true)
    try {
      await adminRepo.addAdminPayment({
        guestId: targetGuestId,
        chargeId: cashChargeId || null,
        amount: amountNum,
        method: cashMethod,
        note: cashNote.trim(),
        paidOn: cashPaidOn,
      })
      await onRefreshPayments()
      setCashOpen(false)
      showToast(`Recorded confirmed ${formatInr(amountNum)} payment.`, 'success')
    } catch (err) {
      const msg = mapRpcError(err, 'Unable to save payment.').message
      setCashError(msg)
      showToast(msg, 'error')
    } finally {
      setCreatingCash(false)
    }
  }

  const handleRemind = (
    guest: AdminGuest,
    remaining: number,
    nearestDue: string | null,
  ) => {
    const duePart = nearestDue
      ? ` (nearest due ${formatShortDate(nearestDue)})`
      : ''
    const msg = `Hey ${guest.name}! Quick reminder for Monty's Bachelor Weekend — your remaining share is ${formatInr(remaining)}${duePart}. Pay via UPI & record it here: ${buildAppPayLink()}`
    openWhatsAppWithText(msg)
  }

  const handleExportCsv = () => {
    const headers = [
      'id',
      'guest_name',
      'charge_title',
      'amount',
      'method',
      'reference',
      'note',
      'paid_on',
      'status',
      'admin_note',
      'created_at',
      'confirmed_at',
    ]
    const rows = payments.map((p) =>
      [
        p.id,
        p.guestName,
        p.chargeTitle ?? 'On account',
        p.amount,
        p.method,
        p.reference,
        p.note,
        p.paidOn,
        p.status,
        p.adminNote,
        p.createdAt,
        p.confirmedAt ?? '',
      ]
        .map(csvCell)
        .join(','),
    )
    const csv = [headers.join(','), ...rows].join('\r\n')
    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `monty-payments-${getTodayIstIsoDate()}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    showToast(`Exported ${payments.length} payment records.`, 'success')
  }

  const handleCopyWhatsAppSummary = async () => {
    const lines: string[] = [
      "Monty's Bachelor Weekend — Payment Summary",
      `Expected: ${formatInr(summary.expected)} | Confirmed: ${formatInr(summary.confirmed)} | Awaiting: ${formatInr(summary.awaiting)} | Outstanding: ${formatInr(summary.outstanding)}`,
      '',
    ]
    for (const guest of guests) {
      const stats = guestLedgerStats.get(guest.id)
      const assigned = stats?.assigned ?? 0
      const confirmed = stats?.confirmed ?? 0
      const awaiting = stats?.awaiting ?? 0
      const remaining = stats?.remaining ?? 0
      const credit = stats?.credit ?? 0
      if (assigned === 0 && confirmed === 0 && awaiting === 0) continue

      let stateText = 'Settled'
      if (remaining > 0) {
        stateText = `${formatInr(remaining)} due`
      } else if (credit > 0) {
        stateText = `${formatInr(credit)} credit`
      } else if (awaiting > 0) {
        stateText = `${formatInr(awaiting)} awaiting`
      }
      lines.push(
        `• ${guest.name}: ${stateText} (paid ${formatInr(confirmed)} / ${formatInr(assigned)})`,
      )
    }
    try {
      await copyTextToClipboard(lines.join('\n'))
      showToast('WhatsApp summary copied.', 'success')
    } catch {
      showToast('Unable to copy summary.', 'error')
    }
  }

  const renderGuestLedgerCards = () => (
    <div className="space-y-2.5">
      {guests.map((guest) => {
        const stats = guestLedgerStats.get(guest.id)
        const guestCharges = stats?.allCharges ?? []
        const guestPayments = stats?.guestPayments ?? []
        const onAccountPayments = stats?.onAccountPayments ?? []
        const assigned = stats?.assigned ?? 0
        const confirmed = stats?.confirmed ?? 0
        const awaiting = stats?.awaiting ?? 0
        const remaining = stats?.remaining ?? 0
        const credit = stats?.credit ?? 0
        const nearestDue = stats?.nearestDue ?? null
        const expanded = expandedGuestId === guest.id

        return (
          <AdminAccordionRow
            key={guest.id}
            expanded={expanded}
            onToggle={() =>
              setExpandedGuestId((prev) =>
                prev === guest.id ? null : guest.id,
              )
            }
            title={guest.name}
            subtitle={`Assigned ${formatInr(assigned)} · Confirmed ${formatInr(confirmed)}${awaiting > 0 ? ` · Awaiting ${formatInr(awaiting)}` : ''}`}
            rightMeta={
              <span
                className={`tabular-lining rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  remaining > 0
                    ? 'border-coral/40 bg-coral/12 text-coral'
                    : credit > 0
                      ? 'border-magenta/40 bg-magenta/12 text-magenta'
                      : awaiting > 0
                        ? 'border-cyan/40 bg-cyan/12 text-cyan'
                        : 'border-teal/40 bg-teal/12 text-teal'
                }`}
              >
                {remaining > 0
                  ? `${formatInr(remaining)} left`
                  : credit > 0
                    ? `${formatInr(credit)} credit`
                    : awaiting > 0
                      ? 'Awaiting'
                      : 'Settled'}
              </span>
            }
          >
            {/* 4-5 mini metrics inside expanded guest */}
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
              <div className="rounded-xl border border-white/10 bg-[#0B1026] px-2.5 py-2">
                <p className="text-muted">Assigned</p>
                <p className="tabular-lining font-semibold text-ivory">
                  {formatInr(assigned)}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0B1026] px-2.5 py-2">
                <p className="text-muted">Confirmed</p>
                <p className="tabular-lining font-semibold text-teal">
                  {formatInr(confirmed)}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0B1026] px-2.5 py-2">
                <p className="text-muted">Awaiting</p>
                <p className="tabular-lining font-semibold text-cyan">
                  {formatInr(awaiting)}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0B1026] px-2.5 py-2">
                <p className="text-muted">Remaining</p>
                <p className="tabular-lining font-semibold text-ivory">
                  {formatInr(remaining)}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0B1026] px-2.5 py-2">
                <p className="text-muted">Credit</p>
                <p className="tabular-lining font-semibold text-magenta">
                  {formatInr(credit)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleOpenCashSheet(guest.id)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                <IndianRupee size={14} className="text-teal" />
                <span>Add cash payment</span>
              </button>

              <button
                type="button"
                disabled={remaining <= 0}
                onClick={() => handleRemind(guest, remaining, nearestDue)}
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                <MessageCircle size={15} className="text-teal" />
                <span>Remind ({formatInr(remaining)})</span>
              </button>
            </div>

            {/* Allocate on-account payment */}
            {onAccountPayments.length > 0 && guestCharges.length > 0 && (
              <div className="space-y-2 rounded-xl border border-cyan/30 bg-[#0B1026] p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-cyan">
                  Allocate on-account payment to a charge
                </p>
                {onAccountPayments.map((p) => {
                  const selectedTarget =
                    allocateTargetByPayment[p.id] ?? guestCharges[0]?.id ?? ''
                  return (
                    <div
                      key={p.id}
                      className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#11162B] p-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="text-xs">
                        <p className="tabular-lining font-semibold text-ivory">
                          {formatInr(p.amount)} · {METHOD_LABELS[p.method]} ·{' '}
                          {formatShortDate(p.paidOn)}
                        </p>
                        {p.reference && (
                          <p className="text-muted">Ref: {p.reference}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={selectedTarget}
                          onChange={(e) =>
                            setAllocateTargetByPayment((prev) => ({
                              ...prev,
                              [p.id]: e.target.value,
                            }))
                          }
                          className="min-h-[44px] rounded-xl border border-white/15 bg-[#0B1026] px-2.5 text-sm text-ivory focus:border-cyan focus:outline-none"
                        >
                          {guestCharges.map((gc) => (
                            <option key={gc.id} value={gc.id}>
                              {gc.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!selectedTarget || busyPaymentId === p.id}
                          onClick={() => void handleAllocatePayment(p)}
                          className={ADMIN_PRIMARY_BTN_CLASS}
                        >
                          <Link2 size={14} />
                          <span>Allocate</span>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* Charges */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Assigned charges
              </p>
              {guestCharges.length === 0 ? (
                <p className="text-sm text-muted">No charges assigned.</p>
              ) : (
                guestCharges.map((charge) => (
                  <ChargeRowEditor
                    key={`${charge.id}-${charge.amount}-${charge.dueDate ?? ''}-${charge.adminNote}`}
                    charge={charge}
                    balance={balanceByChargeId.get(charge.id)}
                    busy={busyChargeId === charge.id}
                    showTitle
                    onUpdate={handleUpdateCharge}
                    onDelete={onRequestDeleteCharge}
                  />
                ))
              )}
            </div>

            {/* Guest payment history */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Payment history ({guestPayments.length})
              </p>
              {guestPayments.length === 0 ? (
                <p className="text-sm text-muted">No payments recorded yet.</p>
              ) : (
                <ul className="space-y-2">
                  {guestPayments.map((p) => {
                    const pStyle = PAYMENT_STATUS_STYLE[p.status]
                    return (
                      <li
                        key={p.id}
                        className="rounded-xl border border-white/10 bg-[#0B1026] p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="tabular-lining text-sm font-semibold text-ivory">
                              {formatInr(p.amount)}{' '}
                              <span className="font-normal text-muted">
                                · {METHOD_LABELS[p.method]} ·{' '}
                                {formatShortDate(p.paidOn)}
                              </span>
                            </p>
                            <p className="mt-0.5 text-muted">
                              {p.chargeTitle ? p.chargeTitle : 'On account'}
                              {p.reference ? ` · Ref: ${p.reference}` : ''}
                            </p>
                            {p.note && (
                              <p className="mt-0.5 text-ivory/80">{p.note}</p>
                            )}
                          </div>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs font-medium ${pStyle.className}`}
                          >
                            {pStyle.label}
                          </span>
                        </div>
                        {p.adminNote && (
                          <p className="mt-2 rounded-lg border border-white/10 bg-[#11162B] px-2.5 py-1.5 text-ivory/85">
                            Admin note: {p.adminNote}
                          </p>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </AdminAccordionRow>
        )
      })}
    </div>
  )

  return (
    <div className="space-y-4 pb-20 md:pb-4">
      {/* Desktop header */}
      <div className="hidden flex-wrap items-center justify-between gap-3 md:flex">
        <div>
          <h2 className="text-xl font-semibold text-ivory">Payments</h2>
          <p className="text-sm text-muted">
            Verify guest transfers, record cash payments, and split expenses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={guests.length === 0}
            onClick={() => handleOpenCashSheet()}
            className={ADMIN_SECONDARY_BTN_CLASS}
          >
            <IndianRupee size={15} className="text-teal" />
            <span>Add cash</span>
          </button>

          <button
            type="button"
            disabled={guests.length === 0}
            onClick={handleOpenSingle}
            className={ADMIN_SECONDARY_BTN_CLASS}
          >
            <Plus size={15} className="text-cyan" />
            <span>Single charge</span>
          </button>

          <button
            type="button"
            disabled={guests.length === 0}
            onClick={handleOpenSplit}
            className={ADMIN_PRIMARY_BTN_CLASS}
          >
            <Split size={16} />
            <span>Split expense</span>
          </button>
        </div>
      </div>

      {/* Summary totals (5 cards) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <div className={`${ADMIN_CARD_CLASS} p-3.5`}>
          <p className="text-xs font-medium text-muted">Expected</p>
          <p className="tabular-lining mt-1 text-xl font-semibold text-ivory">
            {formatInr(summary.expected)}
          </p>
        </div>
        <div className={`${ADMIN_CARD_CLASS} p-3.5`}>
          <p className="text-xs font-medium text-teal">Confirmed</p>
          <p className="tabular-lining mt-1 text-xl font-semibold text-ivory">
            {formatInr(summary.confirmed)}
          </p>
        </div>
        <div className={`${ADMIN_CARD_CLASS} p-3.5`}>
          <p className="text-xs font-medium text-cyan">Awaiting</p>
          <p className="tabular-lining mt-1 text-xl font-semibold text-ivory">
            {formatInr(summary.awaiting)}
          </p>
        </div>
        <div className={`${ADMIN_CARD_CLASS} p-3.5`}>
          <p className="text-xs font-medium text-coral">Outstanding</p>
          <p className="tabular-lining mt-1 text-xl font-semibold text-ivory">
            {formatInr(summary.outstanding)}
          </p>
        </div>
        <div className={`${ADMIN_CARD_CLASS} col-span-2 p-3.5 sm:col-span-1`}>
          <p className="text-xs font-medium text-magenta">Overpaid / credit</p>
          <p className="tabular-lining mt-1 text-xl font-semibold text-ivory">
            {formatInr(summary.overpaidCredit)}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => setCalcInfoOpen(true)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-muted transition-colors hover:text-cyan"
        >
          <Info size={14} className="text-cyan" />
          <span>How this is calculated</span>
        </button>
      </div>

      {/* Export / WhatsApp summary utilities */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleExportCsv}
          className={ADMIN_SECONDARY_BTN_CLASS}
        >
          <Download size={15} className="text-cyan" />
          <span>Export CSV</span>
        </button>

        <button
          type="button"
          onClick={() => void handleCopyWhatsAppSummary()}
          className={ADMIN_SECONDARY_BTN_CLASS}
        >
          <Copy size={15} className="text-gold" />
          <span>Copy summary for WhatsApp</span>
        </button>

        <button
          type="button"
          disabled={guests.length === 0}
          onClick={() => handleOpenCashSheet()}
          className={`${ADMIN_SECONDARY_BTN_CLASS} md:hidden`}
        >
          <IndianRupee size={15} className="text-teal" />
          <span>Cash</span>
        </button>

        <button
          type="button"
          disabled={guests.length === 0}
          onClick={handleOpenSingle}
          className={`${ADMIN_SECONDARY_BTN_CLASS} md:hidden`}
        >
          <Plus size={14} className="text-cyan" />
          <span>Single</span>
        </button>
      </div>

      {/* Awaiting confirmation queue (grouped by batch_id) */}
      {awaitingBatches.length > 0 && (
        <section className={`${ADMIN_CARD_CLASS} space-y-3 border-cyan/35 p-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold tracking-wider uppercase text-cyan">
                Awaiting confirmation ({awaitingBatches.length})
              </p>
              <p className="text-xs text-muted">
                Verify bank / UPI credit before confirming.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedQueueIds(
                    selectedQueueSet.size === awaitingBatches.length
                      ? []
                      : awaitingBatches.map((b) => b.batchId),
                  )
                }
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                <span>
                  {selectedQueueSet.size === awaitingBatches.length
                    ? 'Clear selection'
                    : 'Select all'}
                </span>
              </button>

              {selectedQueueSet.size > 0 && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkConfirm()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-teal/55 bg-teal/20 px-3.5 text-sm font-semibold text-teal hover:bg-teal/28 disabled:opacity-45"
                >
                  <CheckCircle2 size={15} />
                  <span>
                    {bulkBusy
                      ? 'Confirming...'
                      : `Confirm selected (${selectedQueueSet.size})`}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            {awaitingBatches.map((b) => {
              const checked = selectedQueueSet.has(b.batchId)
              const busy = busyPaymentId === b.batchId || bulkBusy
              const isAdjusting = adjustingBatchId === b.batchId
              const isRejecting = rejectingBatchId === b.batchId
              const splitSummary = formatSplitText(b.appliedTo, ', ')

              return (
                <div
                  key={b.batchId}
                  className="space-y-2.5 rounded-xl border border-white/10 bg-[#0B1026] p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={busy}
                        onChange={() =>
                          setSelectedQueueIds((prev) =>
                            prev.includes(b.batchId)
                              ? prev.filter((id) => id !== b.batchId)
                              : [...prev, b.batchId],
                          )
                        }
                        className="mt-1 h-4 w-4 shrink-0 accent-[#22D3EE]"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ivory">
                          {b.guestName}
                        </p>
                        <p className="tabular-lining mt-0.5 text-sm font-semibold text-cyan">
                          {formatInr(b.amount)}{' '}
                          <span className="text-xs font-normal text-muted">
                            · {METHOD_LABELS[b.method]} ·{' '}
                            {formatShortDate(b.paidOn)}
                          </span>
                        </p>
                        {splitSummary && (
                          <p className="mt-0.5 text-xs text-ivory/85">
                            Split: {splitSummary}
                          </p>
                        )}
                        {b.reference && (
                          <p className="mt-0.5 text-xs text-muted">
                            Ref / UTR: {b.reference}
                          </p>
                        )}
                        {b.note && (
                          <p className="mt-0.5 text-xs text-ivory/80">
                            Note: {b.note}
                          </p>
                        )}
                      </div>
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleConfirmBatch(b)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-teal/50 bg-teal/18 px-3 text-xs font-semibold text-teal hover:bg-teal/28 disabled:opacity-45"
                      >
                        <CheckCircle2 size={14} />
                        <span>Confirm</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setRejectingBatchId(null)
                          if (isAdjusting) {
                            setAdjustingBatchId(null)
                          } else {
                            setAdjustingBatchId(b.batchId)
                            setAdjustReceivedInput(String(roundMoney(b.amount)))
                            setAdjustKind('corrected')
                            setAdjustNoteInput('')
                          }
                        }}
                        className={ADMIN_SECONDARY_BTN_CLASS}
                      >
                        <SlidersHorizontal size={14} className="text-gold" />
                        <span>Adjust</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setAdjustingBatchId(null)
                          if (isRejecting) {
                            setRejectingBatchId(null)
                          } else {
                            setRejectingBatchId(b.batchId)
                            setRejectReasonInput('')
                          }
                        }}
                        className={ADMIN_DANGER_BTN_CLASS}
                      >
                        <XCircle size={14} />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>

                  {isAdjusting && (() => {
                    const entered = roundMoney(b.amount)
                    const received = roundMoney(Number(adjustReceivedInput))
                    const validReceived =
                      Number.isFinite(received) &&
                      received > 0 &&
                      received <= 1000000
                    const rawDiff = validReceived
                      ? roundMoney(received - entered)
                      : 0
                    const absDiff = Math.abs(rawDiff)
                    const isLess = validReceived && received < entered
                    const isMore = validReceived && received > entered

                    const guestCharges: Charge[] = (
                      guestLedgerStats.get(b.guestId)?.allCharges ?? []
                    ).map((c) => ({
                      id: c.id,
                      guestId: c.guestId,
                      title: c.title,
                      amount: c.amount,
                      currency: c.currency,
                      dueDate: c.dueDate,
                      status: c.status,
                      adminNote: c.adminNote || undefined,
                    }))
                    const otherGuestPayments = (
                      guestLedgerStats.get(b.guestId)?.guestPayments ?? []
                    ).filter((p) => (p.batchId || p.id) !== b.batchId)

                    let effectText = ''
                    if (validReceived) {
                      const splitItems = previewSplit(
                        guestCharges,
                        otherGuestPayments,
                        received,
                        b.firstChargeId,
                      )
                      const simulatedBatch = splitItems.map((item, idx) => ({
                        id: `sim-${idx}`,
                        batchId: b.batchId,
                        guestId: b.guestId,
                        chargeId: item.chargeId,
                        amount: item.amount,
                        method: b.method,
                        reference: b.reference,
                        note: b.note,
                        paidOn: b.paidOn,
                        status: 'confirmed' as const,
                        adminNote: '',
                        claimedAmount: null,
                        adjustKind: null,
                        createdAt: b.createdAt,
                        updatedAt: b.createdAt,
                        confirmedAt: b.createdAt,
                      }))
                      const postBreakdown = computeChargeBreakdown(
                        guestCharges,
                        [...otherGuestPayments, ...simulatedBatch],
                      )
                      const stillOpen = postBreakdown.filter((c) => c.left > 0)
                      const extraCredit =
                        splitItems.find((item) => item.chargeId === null)
                          ?.amount ?? 0

                      if (stillOpen.length === 1) {
                        effectText = `${b.guestName} will still owe ${formatInr(stillOpen[0].left)} for ${stillOpen[0].title}`
                      } else if (stillOpen.length > 1) {
                        const totalStill = sumMoney(
                          stillOpen.map((c) => c.left),
                        )
                        const parts = stillOpen
                          .map((c) => `${formatInr(c.left)} for ${c.title}`)
                          .join(', ')
                        effectText = `${b.guestName} will still owe ${formatInr(totalStill)} (${parts})`
                      } else if (extraCredit > 0) {
                        effectText = `${b.guestName} will be settled with ${formatInr(extraCredit)} extra credit`
                      } else {
                        effectText = `${b.guestName} will be all settled`
                      }
                    }

                    return (
                      <div className="space-y-3 rounded-xl border border-gold/30 bg-[#11162B] p-3.5">
                        <p className="text-xs font-medium text-muted">
                          Guest entered{' '}
                          <strong className="tabular-lining text-ivory">
                            {formatInr(entered)}
                          </strong>
                        </p>

                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-muted">
                            Amount received
                          </span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0.01"
                            max="1000000"
                            step="0.01"
                            value={adjustReceivedInput}
                            onChange={(e) =>
                              setAdjustReceivedInput(e.target.value)
                            }
                            className={`${ADMIN_INPUT_CLASS} tabular-lining`}
                          />
                        </label>

                        <p className="tabular-lining text-xs text-ivory/85">
                          {validReceived
                            ? `Difference ${formatInr(absDiff)}`
                            : 'Enter a valid amount between Rs 0.01 and Rs 10,00,000.'}
                        </p>

                        {isLess && (
                          <div className="space-y-2 rounded-xl border border-white/10 bg-[#0B1026] p-3">
                            <p className="text-xs font-semibold text-gold">
                              What about the {formatInr(absDiff)}?
                            </p>
                            <div className="grid grid-cols-1 gap-2">
                              <button
                                type="button"
                                onClick={() => setAdjustKind('corrected')}
                                className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                                  adjustKind === 'corrected'
                                    ? 'border-cyan/60 bg-cyan/15 text-ivory'
                                    : 'border-white/15 bg-[#11162B] text-muted hover:text-ivory'
                                }`}
                              >
                                Correct the amount (entered wrongly or less
                                arrived)
                              </button>
                              <button
                                type="button"
                                onClick={() => setAdjustKind('returned')}
                                className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                                  adjustKind === 'returned'
                                    ? 'border-cyan/60 bg-cyan/15 text-ivory'
                                    : 'border-white/15 bg-[#11162B] text-muted hover:text-ivory'
                                }`}
                              >
                                I returned {formatInr(absDiff)} to them
                              </button>
                            </div>
                          </div>
                        )}

                        {isMore && (
                          <p className="rounded-xl border border-cyan/30 bg-[#0B1026] px-3 py-2 text-xs text-cyan">
                            Corrected from {formatInr(entered)} to{' '}
                            {formatInr(received)}
                          </p>
                        )}

                        {(isLess || isMore) && (
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-muted">
                              Note (optional)
                            </span>
                            <input
                              type="text"
                              maxLength={100}
                              value={adjustNoteInput}
                              onChange={(e) =>
                                setAdjustNoteInput(e.target.value)
                              }
                              placeholder="Short note for guest..."
                              className={ADMIN_INPUT_CLASS}
                            />
                          </label>
                        )}

                        {effectText && (
                          <p className="rounded-xl border border-white/10 bg-[#0B1026] px-3 py-2 text-xs font-medium text-ivory/90">
                            {effectText}
                          </p>
                        )}

                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setAdjustingBatchId(null)}
                            className={ADMIN_SECONDARY_BTN_CLASS}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busy || !validReceived}
                            onClick={() => void handleAdjustBatchConfirm(b)}
                            className={ADMIN_PRIMARY_BTN_CLASS}
                          >
                            {busy
                              ? 'Confirming...'
                              : `Confirm ${validReceived ? formatInr(received) : ''}`.trim()}
                          </button>
                        </div>
                      </div>
                    )
                  })()}

                  {isRejecting && (
                    <div className="flex flex-col gap-2 rounded-xl border border-coral/35 bg-[#11162B] p-3 sm:flex-row sm:items-end">
                      <label className="block flex-1 space-y-1">
                        <span className="text-xs font-medium text-muted">
                          Rejection reason (shown to guest) *
                        </span>
                        <input
                          type="text"
                          value={rejectReasonInput}
                          onChange={(e) => setRejectReasonInput(e.target.value)}
                          placeholder="e.g. Not received in bank statement"
                          className={ADMIN_INPUT_CLASS}
                        />
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setRejectingBatchId(null)}
                          className={ADMIN_SECONDARY_BTN_CLASS}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRejectBatch(b)}
                          className={ADMIN_DANGER_BTN_CLASS}
                        >
                          Reject batch
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {guests.length === 0 ? (
        <div className={`${ADMIN_CARD_CLASS} p-6 text-center text-sm text-muted`}>
          Add guests first to manage payments.
        </div>
      ) : (
        <>
          {/* Mobile per-guest ledger accordion (< 768px) */}
          <div className="space-y-3 md:hidden">
            {renderGuestLedgerCards()}

            {chargeColumns.length > 0 && (
              <div className={`${ADMIN_CARD_CLASS} space-y-2.5 p-4`}>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Expense Groups (Bulk Delete)
                </p>
                <div className="space-y-2">
                  {chargeColumns.map((col) => (
                    <div
                      key={col.title}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B1026] px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ivory">
                          {col.title}
                        </p>
                        <p className="tabular-lining text-xs text-muted">
                          {col.count} {col.count === 1 ? 'entry' : 'entries'} ·{' '}
                          {formatInr(col.total)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onRequestDeleteTitle(col.title, col.count)
                        }
                        className={ADMIN_DANGER_BTN_CLASS}
                      >
                        <Trash2 size={14} />
                        <span>Delete all</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Desktop view switcher (>= 768px): Guest Ledgers or Charge Matrix */}
          <div className="hidden space-y-3 md:block">
            <div className="flex items-center justify-between">
              <div className="inline-flex rounded-xl border border-white/10 bg-[#0B1026] p-1">
                <button
                  type="button"
                  onClick={() => setDesktopView('ledger')}
                  className={`min-h-[40px] rounded-lg px-3.5 text-xs font-medium transition-colors ${
                    desktopView === 'ledger'
                      ? 'bg-cyan text-[#0B1026]'
                      : 'text-muted hover:text-ivory'
                  }`}
                >
                  Guest ledgers & payments
                </button>
                <button
                  type="button"
                  onClick={() => setDesktopView('matrix')}
                  className={`min-h-[40px] rounded-lg px-3.5 text-xs font-medium transition-colors ${
                    desktopView === 'matrix'
                      ? 'bg-cyan text-[#0B1026]'
                      : 'text-muted hover:text-ivory'
                  }`}
                >
                  Charge matrix
                </button>
              </div>
            </div>

            {desktopView === 'ledger' ? (
              renderGuestLedgerCards()
            ) : charges.length === 0 ? (
              <div
                className={`${ADMIN_CARD_CLASS} p-6 text-center text-sm text-muted`}
              >
                No charges yet. Click Split expense to assign charges.
              </div>
            ) : (
              <div className={`${ADMIN_CARD_CLASS} overflow-x-auto`}>
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 align-top">
                      <th className="sticky left-0 z-10 min-w-[160px] bg-[#11162B] px-4 py-3 text-xs font-medium tracking-wider uppercase text-muted">
                        Guest
                      </th>
                      {chargeColumns.map((col) => (
                        <th key={col.title} className="min-w-[260px] px-3 py-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-ivory">
                                {col.title}
                              </p>
                              <p className="tabular-lining text-xs font-normal text-cyan">
                                Col total: {formatInr(col.total)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onRequestDeleteTitle(col.title, col.count)
                              }
                              title={`Delete all "${col.title}" charges`}
                              aria-label={`Delete all ${col.title} charges`}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-coral/35 bg-coral/12 text-coral hover:bg-coral/22"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </th>
                      ))}
                      <th className="min-w-[180px] px-4 py-3 text-right text-xs font-medium tracking-wider uppercase text-muted">
                        Balance / Remind
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-white/8">
                    {guests.map((guest) => {
                      const stats = guestLedgerStats.get(guest.id)
                      const assigned = stats?.assigned ?? 0
                      const remaining = stats?.remaining ?? 0
                      const credit = stats?.credit ?? 0
                      const nearestDue = stats?.nearestDue ?? null

                      return (
                        <tr key={guest.id} className="align-top">
                          <td className="sticky left-0 z-10 bg-[#11162B] px-4 py-3">
                            <p className="font-medium text-ivory">
                              {guest.name}
                            </p>
                            <p className="text-xs text-muted">{guest.role}</p>
                          </td>

                          {chargeColumns.map((col) => {
                            const cellCharges =
                              stats?.byTitle.get(col.title) ?? []
                            return (
                              <td key={col.title} className="px-3 py-3">
                                {cellCharges.length === 0 ? (
                                  <span className="text-sm text-muted/45">
                                    —
                                  </span>
                                ) : (
                                  <div className="space-y-2">
                                    {cellCharges.map((charge) => (
                                      <ChargeRowEditor
                                        key={`${charge.id}-${charge.amount}-${charge.dueDate ?? ''}-${charge.adminNote}`}
                                        charge={charge}
                                        balance={balanceByChargeId.get(
                                          charge.id,
                                        )}
                                        busy={busyChargeId === charge.id}
                                        onUpdate={handleUpdateCharge}
                                        onDelete={onRequestDeleteCharge}
                                      />
                                    ))}
                                  </div>
                                )}
                              </td>
                            )
                          })}

                          <td className="px-4 py-3 text-right">
                            <p className="tabular-lining font-semibold text-ivory">
                              {formatInr(assigned)}
                            </p>
                            <p
                              className={`tabular-lining mt-0.5 text-xs ${
                                remaining > 0
                                  ? 'text-coral'
                                  : credit > 0
                                    ? 'text-magenta'
                                    : 'text-teal'
                              }`}
                            >
                              {remaining > 0
                                ? `${formatInr(remaining)} left`
                                : credit > 0
                                  ? `${formatInr(credit)} credit`
                                  : 'Settled'}
                            </p>
                            <div className="mt-2 flex flex-col items-end gap-1.5">
                              <button
                                type="button"
                                disabled={remaining <= 0}
                                onClick={() =>
                                  handleRemind(guest, remaining, nearestDue)
                                }
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-3 text-xs font-medium text-teal hover:bg-white/[0.08] disabled:opacity-35"
                              >
                                <MessageCircle size={13} />
                                <span>Remind</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenCashSheet(guest.id)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 text-xs text-ivory hover:bg-white/[0.08]"
                              >
                                <IndianRupee size={12} />
                                <span>Add cash</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <AdminFloatingAddButton label="Split expense" onClick={handleOpenSplit} />

      {/* 3-step Split Helper Stepper Sheet */}
      <AdminBottomSheet
        open={splitOpen}
        title="Split an expense"
        subtitle={`Step ${splitStep} of 3`}
        busy={creatingSplit}
        onClose={() => {
          if (!creatingSplit) setSplitOpen(false)
        }}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-[#0B1026] p-1">
            {(
              [
                { step: 1 as const, label: '1. Amount' },
                { step: 2 as const, label: '2. Who' },
                { step: 3 as const, label: '3. Review' },
              ] as const
            ).map(({ step, label }) => {
              const active = splitStep === step
              const completed = splitStep > step
              return (
                <button
                  key={step}
                  type="button"
                  disabled={step > splitStep}
                  onClick={() => {
                    if (step < splitStep) {
                      setSplitStepError(null)
                      setSplitStep(step)
                    }
                  }}
                  className={`min-h-[40px] rounded-lg px-2 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-cyan text-[#0B1026]'
                      : completed
                        ? 'text-cyan hover:bg-white/[0.05]'
                        : 'text-muted opacity-60'
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>

          {splitStep === 1 && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">
                  Expense title *
                </span>
                <input
                  type="text"
                  autoFocus
                  value={splitTitle}
                  onChange={(e) => {
                    setSplitTitle(e.target.value)
                    if (splitStepError) setSplitStepError(null)
                  }}
                  placeholder="e.g. Villa Booking"
                  className={ADMIN_INPUT_CLASS}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">
                  Total amount (Rs) *
                </span>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={splitTotal}
                  onChange={(e) => {
                    setSplitTotal(e.target.value)
                    if (splitStepError) setSplitStepError(null)
                  }}
                  placeholder="e.g. 50000"
                  className={`${ADMIN_INPUT_CLASS} tabular-lining`}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">
                  Due date (optional)
                </span>
                <input
                  type="date"
                  value={splitDueDate}
                  onChange={(e) => setSplitDueDate(e.target.value)}
                  className={ADMIN_INPUT_CLASS}
                />
              </label>
            </div>
          )}

          {splitStep === 2 && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">Audience</span>
                <select
                  value={splitAudience}
                  onChange={(e) =>
                    handleAudienceChange(e.target.value as SplitAudience)
                  }
                  className={ADMIN_SELECT_CLASS}
                >
                  <option value="non_groom">All except groom</option>
                  <option value="rsvp_in">Only RSVP In</option>
                  <option value="everyone">Everyone</option>
                  <option value="custom">Custom selection</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-[#0B1026] p-1">
                {(
                  [
                    { id: 'equal' as const, label: 'Equal split' },
                    { id: 'custom_amounts' as const, label: 'Custom amounts' },
                  ] as const
                ).map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setSplitMode(id)
                      setSplitStepError(null)
                    }}
                    className={`min-h-[40px] rounded-lg px-2 text-xs font-medium transition-colors ${
                      splitMode === id
                        ? 'bg-cyan/20 text-cyan'
                        : 'text-muted hover:text-ivory'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-ivory">
                <input
                  type="checkbox"
                  checked={groomPaysZero}
                  onChange={(e) => setGroomPaysZero(e.target.checked)}
                  className="h-4 w-4 accent-[#22D3EE]"
                />
                <span>Groom pays Rs 0</span>
              </label>

              {splitAudience === 'custom' && (
                <div className="space-y-2 rounded-xl border border-white/10 bg-[#0B1026] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted">
                      {customSelectedSet.size} of {guests.length} selected
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={handleSelectAllCustom}
                        className="min-h-[34px] rounded-lg border border-white/15 px-2.5 text-xs text-ivory"
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={handleSelectNoneCustom}
                        className="min-h-[34px] rounded-lg border border-white/15 px-2.5 text-xs text-muted"
                      >
                        None
                      </button>
                    </div>
                  </div>

                  <label className="relative block">
                    <Search
                      size={15}
                      className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
                    />
                    <input
                      type="text"
                      value={guestSearch}
                      onChange={(e) => setGuestSearch(e.target.value)}
                      placeholder="Filter guests..."
                      className={`${ADMIN_INPUT_CLASS} pl-9`}
                    />
                  </label>

                  <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                    {filteredCustomGuests.map((guest) => {
                      const checked = customSelectedSet.has(guest.id)
                      const isGroomZero =
                        groomPaysZero && guest.role === 'groom'
                      return (
                        <label
                          key={guest.id}
                          className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 text-sm ${
                            checked
                              ? 'border-cyan/45 bg-cyan/10 text-ivory'
                              : 'border-white/10 bg-[#11162B] text-muted'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCustomGuest(guest.id)}
                              className="h-4 w-4 shrink-0 accent-[#22D3EE]"
                            />
                            <span className="truncate font-medium">
                              {guest.name}
                            </span>
                          </span>
                          <span className="shrink-0 text-xs text-muted">
                            {isGroomZero ? 'Rs 0 groom' : guest.rsvp}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}

              {splitMode === 'custom_amounts' && (
                <div className="space-y-2 rounded-xl border border-white/10 bg-[#0B1026] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handlePrefillEqualAmounts}
                      className="min-h-[36px] rounded-lg border border-white/15 px-3 text-xs font-medium text-cyan"
                    >
                      Fill equal
                    </button>
                    <span
                      className={`tabular-lining rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        splitPreview.remainingPaise === 0
                          ? 'border-teal/45 bg-teal/12 text-teal'
                          : 'border-coral/45 bg-coral/12 text-coral'
                      }`}
                    >
                      {splitPreview.remainingPaise === 0
                        ? 'Remaining: Rs 0'
                        : splitPreview.remainingPaise > 0
                          ? `Remaining: ${formatInr(splitPreview.remainingRupees)}`
                          : `Over by ${formatInr(Math.abs(splitPreview.remainingRupees))}`}
                    </span>
                  </div>

                  <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                    {splitPreview.rows.map(({ guest }) => (
                      <label
                        key={guest.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#11162B] px-3 py-1.5"
                      >
                        <span className="truncate text-sm font-medium text-ivory">
                          {guest.name}
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={customAmounts[guest.id] ?? ''}
                          onChange={(e) =>
                            setCustomAmounts((prev) => ({
                              ...prev,
                              [guest.id]: e.target.value,
                            }))
                          }
                          placeholder="0"
                          className="tabular-lining min-h-[40px] w-28 rounded-lg border border-white/15 bg-[#0B1026] px-2.5 text-right text-base text-ivory focus:border-cyan focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {splitStep === 3 && (
            <div className="space-y-3">
              <div className="rounded-xl border border-white/10 bg-[#0B1026] p-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-base font-semibold text-ivory">
                    {splitTitle.trim()}
                  </p>
                  <p className="tabular-lining text-base font-semibold text-cyan">
                    {formatInr(splitPreview.sum)}
                  </p>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {splitPreview.rows.length} paying{' '}
                  {splitPreview.rows.length === 1 ? 'guest' : 'guests'}
                  {splitDueDate ? ` · Due ${formatShortDate(splitDueDate)}` : ''}
                  {splitPreview.excludedGroom ? ' · Groom excluded' : ''}
                </p>
              </div>

              <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                {splitPreview.rows.map(({ guest, amount }) => (
                  <div
                    key={guest.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1026] px-3.5 py-2.5 text-sm"
                  >
                    <span className="font-medium text-ivory">{guest.name}</span>
                    <span className="tabular-lining font-semibold text-cyan">
                      {formatInr(amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {splitStepError && (
            <p role="alert" className="text-sm text-coral">
              {splitStepError}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              disabled={creatingSplit}
              onClick={() => {
                if (splitStep === 1) {
                  setSplitOpen(false)
                } else {
                  setSplitStepError(null)
                  setSplitStep((s) => (s === 3 ? 2 : 1))
                }
              }}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              {splitStep === 1 ? 'Cancel' : 'Back'}
            </button>

            {splitStep < 3 ? (
              <button
                type="button"
                onClick={handleSplitNext}
                className={ADMIN_PRIMARY_BTN_CLASS}
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                disabled={creatingSplit || !splitPreview.canCreate}
                onClick={() => void handleCreateSplit()}
                className={ADMIN_PRIMARY_BTN_CLASS}
              >
                {creatingSplit
                  ? 'Creating...'
                  : `Create ${splitPreview.rows.length} charges`}
              </button>
            )}
          </div>
        </div>
      </AdminBottomSheet>

      {/* Single charge bottom sheet */}
      <AdminBottomSheet
        open={singleOpen}
        title="Add single charge"
        subtitle="Individual Expense"
        busy={creatingSingle}
        onClose={() => {
          if (!creatingSingle) setSingleOpen(false)
        }}
      >
        <form
          noValidate
          onSubmit={(e) => void handleCreateSingle(e)}
          className="space-y-3"
        >
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted">Guest *</span>
            <select
              value={singleGuestId || guests[0]?.id || ''}
              onChange={(e) => setSingleGuestId(e.target.value)}
              className={ADMIN_SELECT_CLASS}
            >
              {guests.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted">Title *</span>
            <input
              type="text"
              value={singleTitle}
              onChange={(e) => {
                setSingleTitle(e.target.value)
                if (singleError) setSingleError(null)
              }}
              placeholder="e.g. Extra Room"
              className={ADMIN_INPUT_CLASS}
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">
                Amount (Rs) *
              </span>
              <input
                type="number"
                min="0"
                step="any"
                value={singleAmount}
                onChange={(e) => {
                  setSingleAmount(e.target.value)
                  if (singleError) setSingleError(null)
                }}
                placeholder="1500"
                className={`${ADMIN_INPUT_CLASS} tabular-lining`}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Due date</span>
              <input
                type="date"
                value={singleDueDate}
                onChange={(e) => setSingleDueDate(e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted">Admin note</span>
            <input
              type="text"
              value={singleNote}
              onChange={(e) => setSingleNote(e.target.value)}
              placeholder="Optional note"
              className={ADMIN_INPUT_CLASS}
            />
          </label>

          {singleError && (
            <p role="alert" className="text-sm text-coral">
              {singleError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={creatingSingle}
              onClick={() => setSingleOpen(false)}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingSingle}
              className={ADMIN_PRIMARY_BTN_CLASS}
            >
              {creatingSingle ? 'Adding...' : 'Add charge'}
            </button>
          </div>
        </form>
      </AdminBottomSheet>

      {/* Add cash / direct confirmed payment sheet */}
      <AdminBottomSheet
        open={cashOpen}
        title="Add cash payment"
        subtitle="Directly recorded as confirmed"
        busy={creatingCash}
        onClose={() => {
          if (!creatingCash) setCashOpen(false)
        }}
      >
        <form
          noValidate
          onSubmit={(e) => void handleCreateCashPayment(e)}
          className="space-y-3"
        >
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted">Guest *</span>
            <select
              value={cashGuestId || guests[0]?.id || ''}
              onChange={(e) => {
                const gid = e.target.value
                setCashGuestId(gid)
                setCashChargeId('')
              }}
              className={ADMIN_SELECT_CLASS}
            >
              {guests.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted">
              Apply to expense first (optional)
            </span>
            <select
              value={cashChargeId}
              onChange={(e) => setCashChargeId(e.target.value)}
              className={ADMIN_SELECT_CLASS}
            >
              <option value="">Automatic (earliest due date)</option>
              {(guestLedgerStats.get(cashGuestId)?.allCharges ?? []).map(
                (gc) => {
                  const bal = balanceByChargeId.get(gc.id)
                  const rem = bal ? bal.remaining : gc.amount
                  return (
                    <option key={gc.id} value={gc.id}>
                      {gc.title} (Left: {formatInr(rem)})
                    </option>
                  )
                },
              )}
            </select>
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">
                Amount (Rs) *
              </span>
              <input
                type="number"
                min="0.01"
                max="1000000"
                step="any"
                value={cashAmount}
                onChange={(e) => {
                  setCashAmount(e.target.value)
                  if (cashError) setCashError(null)
                }}
                placeholder="2500"
                className={`${ADMIN_INPUT_CLASS} tabular-lining`}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Method</span>
              <select
                value={cashMethod}
                onChange={(e) => setCashMethod(e.target.value as PaymentMethod)}
                className={ADMIN_SELECT_CLASS}
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank</option>
                <option value="other">Other</option>
              </select>
            </label>
          </div>

          {Number(cashAmount) > 0 && (
            <div className="rounded-xl border border-cyan/25 bg-[#0B1026] px-3 py-2 text-xs text-ivory/90">
              Split preview:{' '}
              <span className="font-medium text-cyan">
                {formatSplitText(
                  previewSplit(
                    (guestLedgerStats.get(cashGuestId)?.allCharges ?? []).map(
                      (c) => ({
                        id: c.id,
                        guestId: c.guestId,
                        title: c.title,
                        amount: c.amount,
                        currency: c.currency,
                        dueDate: c.dueDate,
                        status: c.status,
                      }),
                    ),
                    guestLedgerStats.get(cashGuestId)?.guestPayments ?? [],
                    Number(cashAmount),
                    cashChargeId || null,
                  ),
                )}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Paid on</span>
              <input
                type="date"
                value={cashPaidOn}
                onChange={(e) => setCashPaidOn(e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Note</span>
              <input
                type="text"
                maxLength={140}
                value={cashNote}
                onChange={(e) => setCashNote(e.target.value)}
                placeholder="Collected in person"
                className={ADMIN_INPUT_CLASS}
              />
            </label>
          </div>

          {cashError && (
            <p role="alert" className="text-sm text-coral">
              {cashError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={creatingCash}
              onClick={() => setCashOpen(false)}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingCash}
              className={ADMIN_PRIMARY_BTN_CLASS}
            >
              {creatingCash ? 'Saving...' : 'Save confirmed payment'}
            </button>
          </div>
        </form>
      </AdminBottomSheet>

      {/* How totals are calculated sheet */}
      <AdminBottomSheet
        open={calcInfoOpen}
        title="How this is calculated"
        subtitle="Payment Totals"
        onClose={() => setCalcInfoOpen(false)}
      >
        <div className="space-y-3 text-sm text-ivory/90">
          <ul className="space-y-2 text-xs leading-relaxed">
            <li>
              <strong className="text-ivory">Expected:</strong> Total asked
              across all guest expenses.
            </li>
            <li>
              <strong className="text-teal">Confirmed:</strong> Total payments
              you have verified and confirmed.
            </li>
            <li>
              <strong className="text-cyan">Awaiting:</strong> Payments
              submitted by guests and waiting to be checked.
            </li>
            <li>
              <strong className="text-coral">Outstanding:</strong> Sum over
              guests of each guest&apos;s own remaining balance (one
              guest&apos;s extra credit never hides another guest&apos;s debt).
            </li>
            <li>
              <strong className="text-magenta">Credit:</strong> Sum over guests
              of extra amounts paid above their assigned expenses.
            </li>
          </ul>

          <p className="rounded-xl border border-white/10 bg-[#0B1026] px-3 py-2 text-xs text-muted">
            Rejected payments are not counted anywhere.
          </p>

          <div className="rounded-xl border border-cyan/30 bg-[#0B1026] p-3 text-xs">
            <p className="font-semibold text-cyan">
              Expected - Confirmed - Awaiting = Outstanding - Credit
            </p>
            <p className="tabular-lining mt-1 text-ivory">
              {formatInr(summary.expected)} - {formatInr(summary.confirmed)} -{' '}
              {formatInr(summary.awaiting)} = {formatInr(summary.outstanding)} -{' '}
              {formatInr(summary.overpaidCredit)}
            </p>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => setCalcInfoOpen(false)}
              className={ADMIN_PRIMARY_BTN_CLASS}
            >
              Got it
            </button>
          </div>
        </div>
      </AdminBottomSheet>
    </div>
  )
}
