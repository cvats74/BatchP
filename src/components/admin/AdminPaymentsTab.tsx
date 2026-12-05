import {
  CheckCircle2,
  MessageCircle,
  Plus,
  Search,
  Split,
  Trash2,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { formatShortDate, useToast } from '../../data'
import {
  adminRepo,
  type AdminCharge,
  type AdminGuest,
  type CreateChargeInput,
  type UpdateChargeInput,
} from '../../data/adminRepo'
import type { ChargeStatus } from '../../data/types'
import { mapRpcError } from '../../lib/errors'
import {
  CHARGE_STATUS_STYLE,
  buildAppPayLink,
  formatInr,
  openWhatsAppWithText,
} from './adminUtils'

interface AdminPaymentsTabProps {
  guests: AdminGuest[]
  charges: AdminCharge[]
  onChargesChange: (next: AdminCharge[]) => void
  onRequestDeleteCharge: (charge: AdminCharge) => void
  onRequestDeleteTitle: (title: string, count: number) => void
}

type SplitAudience = 'non_groom' | 'rsvp_in' | 'everyone' | 'custom'
type SplitMode = 'equal' | 'custom_amounts'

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

interface ChargeCellEditorProps {
  charge: AdminCharge
  busy: boolean
  showTitle?: boolean
  onUpdate: (chargeId: string, patch: UpdateChargeInput) => Promise<void>
  onDelete: (charge: AdminCharge) => void
}

function ChargeCellEditor({
  charge,
  busy,
  showTitle = false,
  onUpdate,
  onDelete,
}: ChargeCellEditorProps) {
  const [amountDraft, setAmountDraft] = useState<string | null>(null)
  const [noteDraft, setNoteDraft] = useState<string | null>(null)

  const displayedAmount = amountDraft ?? String(charge.amount)
  const displayedNote = noteDraft ?? charge.adminNote

  const commitAmount = () => {
    if (amountDraft === null) return
    const parsed = Number(amountDraft)
    setAmountDraft(null)
    if (Number.isNaN(parsed) || parsed < 0) {
      return
    }
    const normalized = Math.round(parsed * 100) / 100
    if (normalized !== charge.amount) {
      void onUpdate(charge.id, { amount: normalized })
    }
  }

  const commitNote = () => {
    if (noteDraft === null) return
    const trimmed = noteDraft.trim()
    setNoteDraft(null)
    if (trimmed !== charge.adminNote.trim()) {
      void onUpdate(charge.id, { adminNote: trimmed })
    }
  }

  const statusStyle = CHARGE_STATUS_STYLE[charge.status]

  return (
    <div className="space-y-2 rounded-xl border border-gold/25 bg-bg/65 p-2.5">
      {showTitle && (
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-xs font-semibold text-ivory">
            {charge.title}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDelete(charge)}
            aria-label={`Delete ${charge.title} for ${charge.guestName}`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-coral/35 bg-coral/12 text-coral hover:bg-coral/22 disabled:opacity-45"
          >
            <Trash2 size={13} />
          </button>
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <label className="relative flex-1">
          <span className="sr-only">Amount in rupees</span>
          <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-muted">
            ₹
          </span>
          <input
            type="number"
            min="0"
            step="1"
            disabled={busy}
            value={displayedAmount}
            onChange={(e) => setAmountDraft(e.target.value)}
            onBlur={commitAmount}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur()
              }
            }}
            className="tabular-lining min-h-[38px] w-full rounded-lg border border-gold/25 bg-bg2/90 py-1 pr-2 pl-6 text-base font-medium text-ivory focus:border-cyan focus:outline-none md:text-xs"
          />
        </label>

        {!showTitle && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onDelete(charge)}
            aria-label={`Delete ${charge.title} for ${charge.guestName}`}
            className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg border border-coral/35 bg-coral/12 text-coral hover:bg-coral/22 disabled:opacity-45"
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <select
          aria-label={`Status for ${charge.title}`}
          disabled={busy}
          value={charge.status}
          onChange={(e) =>
            void onUpdate(charge.id, {
              status: e.target.value as ChargeStatus,
            })
          }
          className={`min-h-[36px] flex-1 rounded-lg border px-2 text-base font-medium focus:outline-none md:text-[11px] ${statusStyle.className}`}
        >
          <option value="unpaid" className="bg-bg2 text-ivory">
            Unpaid
          </option>
          <option value="marked_paid" className="bg-bg2 text-ivory">
            Marked paid
          </option>
          <option value="confirmed" className="bg-bg2 text-ivory">
            Confirmed
          </option>
        </select>

        {charge.status === 'marked_paid' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onUpdate(charge.id, { status: 'confirmed' })}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-teal/55 bg-teal/20 px-2.5 text-[11px] font-semibold text-teal hover:bg-teal/30 disabled:opacity-45"
          >
            <CheckCircle2 size={12} />
            <span>Confirm</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        <input
          type="date"
          aria-label={`Due date for ${charge.title}`}
          disabled={busy}
          value={charge.dueDate ?? ''}
          onChange={(e) =>
            void onUpdate(charge.id, { dueDate: e.target.value || null })
          }
          className="min-h-[34px] w-full rounded-lg border border-white/15 bg-bg2/70 px-2 text-base text-muted focus:border-cyan focus:text-ivory focus:outline-none md:text-[11px]"
        />

        <input
          type="text"
          aria-label={`Admin note for ${charge.title}`}
          disabled={busy}
          value={displayedNote}
          placeholder="Note..."
          onChange={(e) => setNoteDraft(e.target.value)}
          onBlur={commitNote}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur()
            }
          }}
          className="min-h-[34px] w-full rounded-lg border border-white/15 bg-bg2/70 px-2 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none md:text-[11px]"
        />
      </div>
    </div>
  )
}

export function AdminPaymentsTab({
  guests,
  charges,
  onChargesChange,
  onRequestDeleteCharge,
  onRequestDeleteTitle,
}: AdminPaymentsTabProps) {
  const { showToast } = useToast()

  const [busyChargeId, setBusyChargeId] = useState<string | null>(null)
  const [splitOpen, setSplitOpen] = useState(false)
  const [singleOpen, setSingleOpen] = useState(false)

  // Split helper state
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

  const summary = useMemo(() => {
    let expected = 0
    let markedPaid = 0
    let confirmed = 0
    let outstanding = 0

    for (const c of charges) {
      expected += c.amount
      if (c.status === 'marked_paid') markedPaid += c.amount
      else if (c.status === 'confirmed') confirmed += c.amount
      else outstanding += c.amount
    }

    return {
      expected: Math.round(expected * 100) / 100,
      markedPaid: Math.round(markedPaid * 100) / 100,
      confirmed: Math.round(confirmed * 100) / 100,
      outstanding: Math.round(outstanding * 100) / 100,
    }
  }, [charges])

  const markedPaidQueue = useMemo(
    () => charges.filter((c) => c.status === 'marked_paid'),
    [charges],
  )

  const chargeColumns = useMemo(() => {
    const map = new Map<
      string,
      { title: string; total: number; count: number }
    >()
    for (const c of charges) {
      const existing = map.get(c.title)
      if (existing) {
        existing.total += c.amount
        existing.count += 1
      } else {
        map.set(c.title, { title: c.title, total: c.amount, count: 1 })
      }
    }
    return Array.from(map.values())
  }, [charges])

  const guestChargeStats = useMemo(() => {
    const map = new Map<
      string,
      {
        byTitle: Map<string, AdminCharge[]>
        all: AdminCharge[]
        total: number
        outstanding: number
        nearestDue: string | null
      }
    >()

    for (const g of guests) {
      map.set(g.id, {
        byTitle: new Map(),
        all: [],
        total: 0,
        outstanding: 0,
        nearestDue: null,
      })
    }

    for (const c of charges) {
      const entry = map.get(c.guestId)
      if (!entry) continue
      entry.all.push(c)
      entry.total += c.amount
      if (c.status === 'unpaid') {
        entry.outstanding += c.amount
        if (
          c.dueDate &&
          (!entry.nearestDue || c.dueDate < entry.nearestDue)
        ) {
          entry.nearestDue = c.dueDate
        }
      }
      const list = entry.byTitle.get(c.title)
      if (list) list.push(c)
      else entry.byTitle.set(c.title, [c])
    }

    return map
  }, [guests, charges])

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
    const sum =
      Math.round(rows.reduce((acc, item) => acc + item.amount, 0) * 100) / 100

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

  const handleUpdateCharge = async (
    chargeId: string,
    patch: UpdateChargeInput,
  ) => {
    setBusyChargeId(chargeId)
    try {
      const updated = await adminRepo.updateCharge(chargeId, patch)
      onChargesChange(charges.map((c) => (c.id === updated.id ? updated : c)))
      showToast(
        patch.status === 'confirmed'
          ? `Confirmed ${updated.guestName} · ${updated.title}.`
          : `Updated ${updated.title} for ${updated.guestName}.`,
        'success',
      )
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to update charge.').message, 'error')
    } finally {
      setBusyChargeId(null)
    }
  }

  const handleAudienceChange = (next: SplitAudience) => {
    setSplitAudience(next)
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
    if (Number.isNaN(totalNum) || totalNum <= 0 || splitPreview.rows.length === 0) {
      return
    }
    const shares = computeSplitShares(totalNum, splitPreview.rows.length)
    const nextMap: Record<string, string> = { ...customAmounts }
    splitPreview.rows.forEach(({ guest }, idx) => {
      nextMap[guest.id] = String(shares[idx] ?? 0)
    })
    setCustomAmounts(nextMap)
  }

  const handleCreateSplit = async (e: FormEvent) => {
    e.preventDefault()
    if (creatingSplit || !splitPreview.canCreate) {
      return
    }

    setCreatingSplit(true)
    try {
      const inputs: CreateChargeInput[] = splitPreview.rows.map(
        ({ guest, amount }) => ({
          guestId: guest.id,
          title: splitTitle.trim(),
          amount,
          dueDate: splitDueDate || null,
          status: 'unpaid',
        }),
      )
      const created = await adminRepo.addCharges(inputs)
      onChargesChange([...charges, ...created])
      showToast(
        `Created ${created.length} "${splitTitle.trim()}" charges (${formatInr(splitPreview.sum)}).`,
        'success',
      )
      setSplitTitle('')
      setSplitTotal('')
      setSplitDueDate('')
      setCustomAmounts({})
      setGuestSearch('')
      setSplitOpen(false)
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to create split charges.').message, 'error')
    } finally {
      setCreatingSplit(false)
    }
  }

  const handleCreateSingle = async (e: FormEvent) => {
    e.preventDefault()
    const targetGuestId = singleGuestId || guests[0]?.id
    const amountNum = Number(singleAmount)
    if (
      creatingSingle ||
      !targetGuestId ||
      !singleTitle.trim() ||
      Number.isNaN(amountNum) ||
      amountNum < 0
    ) {
      return
    }

    setCreatingSingle(true)
    try {
      const created = await adminRepo.addCharges([
        {
          guestId: targetGuestId,
          title: singleTitle.trim(),
          amount: Math.round(amountNum * 100) / 100,
          dueDate: singleDueDate || null,
          adminNote: singleNote,
          status: 'unpaid',
        },
      ])
      onChargesChange([...charges, ...created])
      showToast(`Added "${singleTitle.trim()}".`, 'success')
      setSingleTitle('')
      setSingleAmount('')
      setSingleDueDate('')
      setSingleNote('')
      setSingleOpen(false)
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to add charge.').message, 'error')
    } finally {
      setCreatingSingle(false)
    }
  }

  const handleRemind = (
    guest: AdminGuest,
    outstanding: number,
    nearestDue: string | null,
  ) => {
    const duePart = nearestDue
      ? ` (nearest due ${formatShortDate(nearestDue)})`
      : ''
    const msg = `Hey ${guest.name}! Quick reminder for Monty's Bachelor Weekend — your outstanding share is ${formatInr(outstanding)}${duePart}. View UPI details & mark paid here: ${buildAppPayLink()}`
    openWhatsAppWithText(msg)
  }

  return (
    <div className="space-y-4">
      {/* Summary totals */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="glass-card p-3.5">
          <p className="caps-label text-gold">Expected</p>
          <p className="tabular-lining mt-1 font-display text-xl font-semibold text-ivory sm:text-2xl">
            {formatInr(summary.expected)}
          </p>
        </div>
        <div className="glass-card p-3.5">
          <p className="caps-label text-cyan">Marked paid</p>
          <p className="tabular-lining mt-1 font-display text-xl font-semibold text-ivory sm:text-2xl">
            {formatInr(summary.markedPaid)}
          </p>
        </div>
        <div className="glass-card p-3.5">
          <p className="caps-label text-teal">Confirmed</p>
          <p className="tabular-lining mt-1 font-display text-xl font-semibold text-ivory sm:text-2xl">
            {formatInr(summary.confirmed)}
          </p>
        </div>
        <div className="glass-card p-3.5">
          <p className="caps-label text-coral">Outstanding</p>
          <p className="tabular-lining mt-1 font-display text-xl font-semibold text-ivory sm:text-2xl">
            {formatInr(summary.outstanding)}
          </p>
        </div>
      </div>

      {/* One-tap confirm banner for marked_paid rows */}
      {markedPaidQueue.length > 0 && (
        <section className="glass-card space-y-2.5 border-cyan/40 p-4">
          <div className="flex items-center justify-between">
            <p className="caps-label text-cyan">
              Marked paid · awaiting confirm ({markedPaidQueue.length})
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {markedPaidQueue.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-cyan/30 bg-bg/65 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-ivory">
                    {c.guestName} · {c.title}
                  </p>
                  <p className="tabular-lining text-xs text-cyan">
                    {formatInr(c.amount)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyChargeId === c.id}
                  onClick={() =>
                    void handleUpdateCharge(c.id, { status: 'confirmed' })
                  }
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg border border-teal/55 bg-teal/20 px-3 text-xs font-semibold text-teal hover:bg-teal/30 disabled:opacity-45"
                >
                  <CheckCircle2 size={13} />
                  <span>Confirm</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Action buttons for Split Helper & Single Charge */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="font-display text-xl font-semibold text-ivory">
            Payments Matrix
          </h2>
          <p className="text-xs text-muted">
            Edit amounts, status, due dates, and notes inline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSplitOpen((v) => !v)
              setSingleOpen(false)
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan/50 bg-cyan/15 px-3.5 text-xs font-semibold text-ivory hover:bg-cyan/22"
          >
            <Split size={14} className="text-cyan" />
            <span>{splitOpen ? 'Hide split helper' : 'Split helper'}</span>
          </button>

          <button
            type="button"
            disabled={guests.length === 0}
            onClick={() => {
              setSingleOpen((v) => !v)
              setSplitOpen(false)
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-gold/35 bg-white/5 px-3.5 text-xs font-medium text-ivory hover:bg-white/10 disabled:opacity-45"
          >
            <Plus size={14} className="text-gold" />
            <span>Single charge</span>
          </button>
        </div>
      </div>

      {/* Split helper form */}
      {splitOpen && (
        <form
          onSubmit={(e) => void handleCreateSplit(e)}
          className="glass-card space-y-4 p-4 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="caps-label text-cyan">Split Helper</p>
              <h3 className="mt-0.5 font-display text-lg font-semibold text-ivory">
                Split an expense across the crew
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1">
              <span className="caps-label text-muted">Title *</span>
              <input
                type="text"
                required
                value={splitTitle}
                onChange={(e) => setSplitTitle(e.target.value)}
                placeholder="e.g. Villa Booking"
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Total (₹) *</span>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={splitTotal}
                onChange={(e) => setSplitTotal(e.target.value)}
                placeholder="e.g. 50000"
                className="tabular-lining min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Due date</span>
              <input
                type="date"
                value={splitDueDate}
                onChange={(e) => setSplitDueDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Audience</span>
              <select
                value={splitAudience}
                onChange={(e) =>
                  handleAudienceChange(e.target.value as SplitAudience)
                }
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg2 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
              >
                <option value="non_groom">All except groom</option>
                <option value="rsvp_in">Only RSVP In</option>
                <option value="everyone">Everyone</option>
                <option value="custom">Custom</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-gold/30 bg-bg/70 p-1">
              {(
                [
                  { id: 'equal', label: 'Equal among selected' },
                  { id: 'custom_amounts', label: 'Custom amounts' },
                ] as const
              ).map(({ id, label }) => {
                const active = splitMode === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSplitMode(id)}
                    aria-pressed={active}
                    className={`min-h-[38px] rounded-lg px-3 text-xs font-medium transition-colors ${
                      active
                        ? 'border border-cyan/45 bg-cyan/18 text-ivory'
                        : 'text-muted hover:text-ivory'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>

            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2.5 text-xs text-ivory">
              <input
                type="checkbox"
                checked={groomPaysZero}
                onChange={(e) => setGroomPaysZero(e.target.checked)}
                className="h-4 w-4 accent-[#22D3EE]"
              />
              <span>Groom pays ₹0</span>
            </label>
          </div>

          {/* Custom guest checklist */}
          {splitAudience === 'custom' && (
            <div className="space-y-2.5 rounded-xl border border-gold/25 bg-bg/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="caps-label text-cyan">
                  Select guests ({customSelectedSet.size} of {guests.length}{' '}
                  selected)
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSelectAllCustom}
                    className="min-h-[34px] rounded-lg border border-gold/30 bg-white/5 px-2.5 text-[11px] font-medium text-ivory hover:bg-white/10"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={handleSelectNoneCustom}
                    className="min-h-[34px] rounded-lg border border-gold/30 bg-white/5 px-2.5 text-[11px] font-medium text-muted hover:text-ivory"
                  >
                    None
                  </button>
                </div>
              </div>

              <label className="relative block">
                <span className="sr-only">Filter guests</span>
                <Search
                  size={14}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
                />
                <input
                  type="text"
                  value={guestSearch}
                  onChange={(e) => setGuestSearch(e.target.value)}
                  placeholder="Search crew..."
                  className="min-h-[40px] w-full rounded-xl border border-white/15 bg-bg2/80 py-1 pr-3 pl-9 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none md:text-xs"
                />
              </label>

              {filteredCustomGuests.length === 0 ? (
                <p className="py-2 text-center text-xs text-muted">
                  No guests match &ldquo;{guestSearch}&rdquo;.
                </p>
              ) : (
                <div className="grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredCustomGuests.map((guest) => {
                    const checked = customSelectedSet.has(guest.id)
                    const isGroomZero = groomPaysZero && guest.role === 'groom'
                    return (
                      <label
                        key={guest.id}
                        className={`flex min-h-[42px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs transition-colors ${
                          checked
                            ? 'border-cyan/45 bg-cyan/12 text-ivory'
                            : 'border-white/12 bg-white/[0.03] text-muted hover:text-ivory'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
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
                        <span className="shrink-0 text-[10px] uppercase text-muted">
                          {isGroomZero ? '₹0 groom' : guest.rsvp}
                        </span>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Custom per-guest amounts editor */}
          {splitMode === 'custom_amounts' && (
            <div className="space-y-2.5 rounded-xl border border-gold/25 bg-bg/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="caps-label text-gold">Custom amounts</p>
                <div className="flex flex-wrap items-center gap-2">
                  {splitPreview.validTotal && splitPreview.rows.length > 0 && (
                    <button
                      type="button"
                      onClick={handlePrefillEqualAmounts}
                      className="min-h-[32px] rounded-lg border border-gold/30 bg-white/5 px-2.5 text-[11px] text-cyan hover:bg-white/10"
                    >
                      Fill equal
                    </button>
                  )}
                  <span
                    className={`tabular-lining rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      !splitPreview.validTotal
                        ? 'border-white/20 bg-white/5 text-muted'
                        : splitPreview.remainingPaise === 0
                          ? 'border-teal/55 bg-teal/15 text-teal'
                          : splitPreview.remainingPaise > 0
                            ? 'border-gold/50 bg-gold/12 text-gold'
                            : 'border-coral/55 bg-coral/15 text-coral'
                    }`}
                  >
                    {!splitPreview.validTotal
                      ? 'Enter total to allocate'
                      : splitPreview.remainingPaise === 0
                        ? 'Remaining to allocate: ₹0'
                        : splitPreview.remainingPaise > 0
                          ? `Remaining to allocate: ${formatInr(splitPreview.remainingRupees)}`
                          : `Over-allocated by ${formatInr(Math.abs(splitPreview.remainingRupees))}`}
                  </span>
                </div>
              </div>

              {splitPreview.rows.length === 0 ? (
                <p className="text-xs text-muted">
                  Select at least one paying guest above.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {splitPreview.rows.map(({ guest }) => (
                    <label
                      key={guest.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-bg2/70 px-3 py-1.5"
                    >
                      <span className="truncate text-xs font-medium text-ivory">
                        {guest.name}
                      </span>
                      <div className="relative w-28 shrink-0">
                        <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-muted">
                          ₹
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
                          className="tabular-lining min-h-[38px] w-full rounded-lg border border-gold/25 bg-bg/80 py-1 pr-2 pl-6 text-right text-base font-medium text-ivory focus:border-cyan focus:outline-none md:text-xs"
                        />
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Live preview */}
          <div className="rounded-xl border border-gold/25 bg-bg/65 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="caps-label text-gold">Live split preview</p>
              <p className="tabular-lining text-xs text-muted">
                {splitPreview.rows.length} paying · Sum:{' '}
                <span className="font-semibold text-ivory">
                  {formatInr(splitPreview.sum)}
                </span>
              </p>
            </div>

            {splitPreview.excludedGroom && (
              <p className="mt-1 text-[11px] text-muted">
                Groom excluded (₹0 share).
              </p>
            )}

            {splitPreview.rows.length === 0 ? (
              <p className="mt-2 text-xs text-muted">
                No guests match the selected audience.
              </p>
            ) : (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {splitPreview.rows.map(({ guest, amount }) => (
                  <span
                    key={guest.id}
                    className="tabular-lining inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs text-ivory"
                  >
                    <span>{guest.name}</span>
                    <span className="font-semibold text-cyan">
                      {formatInr(amount)}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSplitOpen(false)}
              className="min-h-[44px] rounded-xl border border-gold/30 bg-white/5 px-4 text-xs font-medium text-muted hover:text-ivory"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingSplit || !splitPreview.canCreate}
              className="min-h-[44px] rounded-xl border border-cyan/55 bg-cyan/20 px-4 text-xs font-semibold text-ivory hover:bg-cyan/28 disabled:opacity-45"
            >
              {creatingSplit
                ? 'Creating...'
                : `Create ${splitPreview.rows.length} charges`}
            </button>
          </div>
        </form>
      )}

      {/* Single charge form */}
      {singleOpen && (
        <form
          onSubmit={(e) => void handleCreateSingle(e)}
          className="glass-card space-y-3 p-4 sm:p-5"
        >
          <p className="caps-label text-gold">Add Single Charge</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="block space-y-1">
              <span className="caps-label text-muted">Guest *</span>
              <select
                value={singleGuestId || guests[0]?.id || ''}
                onChange={(e) => setSingleGuestId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg2 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
              >
                {guests.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Title *</span>
              <input
                type="text"
                required
                value={singleTitle}
                onChange={(e) => setSingleTitle(e.target.value)}
                placeholder="e.g. Extra Room"
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Amount (₹) *</span>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={singleAmount}
                onChange={(e) => setSingleAmount(e.target.value)}
                placeholder="1500"
                className="tabular-lining min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Due date</span>
              <input
                type="date"
                value={singleDueDate}
                onChange={(e) => setSingleDueDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Admin note</span>
              <input
                type="text"
                value={singleNote}
                onChange={(e) => setSingleNote(e.target.value)}
                placeholder="Optional note"
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSingleOpen(false)}
              className="min-h-[44px] rounded-xl border border-gold/30 bg-white/5 px-4 text-xs font-medium text-muted hover:text-ivory"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingSingle || !singleTitle.trim() || !singleAmount}
              className="min-h-[44px] rounded-xl border border-cyan/55 bg-cyan/20 px-4 text-xs font-semibold text-ivory hover:bg-cyan/28 disabled:opacity-45"
            >
              {creatingSingle ? 'Adding...' : 'Add charge'}
            </button>
          </div>
        </form>
      )}

      {/* Column totals & bulk delete bar for mobile */}
      {chargeColumns.length > 0 && (
        <div className="glass-card space-y-2 p-3.5 md:hidden">
          <p className="caps-label text-gold">Charge Columns</p>
          <div className="space-y-2">
            {chargeColumns.map((col) => (
              <div
                key={col.title}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-bg/60 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-ivory">
                    {col.title}
                  </p>
                  <p className="tabular-lining text-[11px] text-muted">
                    {col.count} {col.count === 1 ? 'entry' : 'entries'} · Total{' '}
                    {formatInr(col.total)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRequestDeleteTitle(col.title, col.count)}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg border border-coral/40 bg-coral/12 px-2.5 text-[11px] text-coral"
                >
                  <Trash2 size={12} />
                  <span>Delete all</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {guests.length === 0 ? (
        <div className="glass-card p-6 text-center text-sm text-muted">
          Add guests first to manage payments.
        </div>
      ) : charges.length === 0 ? (
        <div className="glass-card p-6 text-center text-sm text-muted">
          No charges yet. Use &ldquo;Split helper&rdquo; or &ldquo;Single
          charge&rdquo; above to create expenses.
        </div>
      ) : (
        <>
          {/* Mobile guest payment cards (< 768px) */}
          <div className="space-y-3 md:hidden">
            {guests.map((guest) => {
              const stats = guestChargeStats.get(guest.id)
              const guestCharges = stats?.all ?? []
              const total = stats?.total ?? 0
              const outstanding = stats?.outstanding ?? 0
              const nearestDue = stats?.nearestDue ?? null

              return (
                <article key={guest.id} className="glass-card space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-semibold text-ivory">
                        {guest.name}
                      </h3>
                      <p className="tabular-lining text-xs text-muted">
                        Total {formatInr(total)} ·{' '}
                        <span
                          className={
                            outstanding > 0 ? 'text-coral' : 'text-teal'
                          }
                        >
                          {outstanding > 0
                            ? `${formatInr(outstanding)} due`
                            : 'Settled'}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={outstanding <= 0}
                      onClick={() =>
                        handleRemind(guest, outstanding, nearestDue)
                      }
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-teal/45 bg-teal/12 px-3 text-xs font-medium text-teal hover:bg-teal/20 disabled:opacity-35"
                    >
                      <MessageCircle size={13} />
                      <span>Remind</span>
                    </button>
                  </div>

                  {guestCharges.length === 0 ? (
                    <p className="text-xs text-muted">No charges assigned.</p>
                  ) : (
                    <div className="space-y-2">
                      {guestCharges.map((charge) => (
                        <ChargeCellEditor
                          key={charge.id}
                          charge={charge}
                          busy={busyChargeId === charge.id}
                          showTitle
                          onUpdate={handleUpdateCharge}
                          onDelete={onRequestDeleteCharge}
                        />
                      ))}
                    </div>
                  )}
                </article>
              )
            })}
          </div>

          {/* Desktop matrix table (>= 768px) */}
          <div className="glass-card hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-gold/25 align-top">
                  <th className="sticky left-0 z-10 min-w-[160px] bg-bg2/95 px-4 py-3 text-[11px] font-medium tracking-wider uppercase text-muted">
                    Guest
                  </th>
                  {chargeColumns.map((col) => (
                    <th key={col.title} className="min-w-[230px] px-3 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ivory">
                            {col.title}
                          </p>
                          <p className="tabular-lining text-[11px] font-normal text-gold">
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
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-coral/35 bg-coral/12 text-coral hover:bg-coral/22"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </th>
                  ))}
                  <th className="min-w-[170px] px-4 py-3 text-right text-[11px] font-medium tracking-wider uppercase text-muted">
                    Row Total / Remind
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-white/8">
                {guests.map((guest) => {
                  const stats = guestChargeStats.get(guest.id)
                  const total = stats?.total ?? 0
                  const outstanding = stats?.outstanding ?? 0
                  const nearestDue = stats?.nearestDue ?? null

                  return (
                    <tr key={guest.id} className="align-top">
                      <td className="sticky left-0 z-10 bg-bg2/95 px-4 py-3">
                        <p className="font-medium text-ivory">{guest.name}</p>
                        <p className="text-[11px] text-muted">{guest.role}</p>
                      </td>

                      {chargeColumns.map((col) => {
                        const cellCharges =
                          stats?.byTitle.get(col.title) ?? []
                        return (
                          <td key={col.title} className="px-3 py-3">
                            {cellCharges.length === 0 ? (
                              <span className="text-xs text-muted/45">—</span>
                            ) : (
                              <div className="space-y-2">
                                {cellCharges.map((charge) => (
                                  <ChargeCellEditor
                                    key={charge.id}
                                    charge={charge}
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
                          {formatInr(total)}
                        </p>
                        <p
                          className={`tabular-lining mt-0.5 text-[11px] ${
                            outstanding > 0 ? 'text-coral' : 'text-teal'
                          }`}
                        >
                          {outstanding > 0
                            ? `${formatInr(outstanding)} due`
                            : 'Settled'}
                        </p>
                        <button
                          type="button"
                          disabled={outstanding <= 0}
                          onClick={() =>
                            handleRemind(guest, outstanding, nearestDue)
                          }
                          className="mt-2 inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-teal/45 bg-teal/12 px-2.5 text-[11px] font-medium text-teal hover:bg-teal/20 disabled:opacity-35"
                        >
                          <MessageCircle size={12} />
                          <span>Remind</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
