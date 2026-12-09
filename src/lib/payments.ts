import type {
  Charge,
  Payment,
  PaymentAdjustKind,
  PaymentMethod,
  PaymentStatus,
} from '../data/types'
import { formatMoney, isChargeOverdue, roundMoney, sumMoney } from './money'

export interface PaymentSummary {
  total: number
  confirmed: number
  pending: number
  stillToPay: number
  extra: number
}

export interface SplitAllocationItem {
  chargeId: string | null
  title: string
  amount: number
}

export type BatchPlainStatus = 'confirmed' | 'rejected' | 'waiting'

export interface PaymentBatch {
  batchId: string
  guestId: string
  amount: number
  status: BatchPlainStatus
  rawStatus: PaymentStatus
  method: PaymentMethod
  reference: string
  note: string
  adminNote: string
  claimedAmount: number | null
  adjustKind: PaymentAdjustKind | null
  paidOn: string
  createdAt: string
  firstChargeId: string | null
  appliedTo: SplitAllocationItem[]
  rows: Payment[]
}

export interface ChargeOweItem {
  id: string
  title: string
  dueDate: string | null
  asked: number
  paid: number
  confirmed: number
  pending: number
  left: number
  isPaid: boolean
  isOverdue: boolean
  progressPct: number
}

export function summarize(
  charges: ReadonlyArray<Pick<Charge, 'amount'>>,
  payments: ReadonlyArray<Pick<Payment, 'amount' | 'status'>>,
): PaymentSummary {
  const total = sumMoney(charges.map((c) => roundMoney(c.amount)))
  const confirmed = sumMoney(
    payments.filter((p) => p.status === 'confirmed').map((p) => p.amount),
  )
  const pending = sumMoney(
    payments.filter((p) => p.status === 'submitted').map((p) => p.amount),
  )
  const paidOrPending = roundMoney(confirmed + pending)
  const stillToPay = Math.max(0, roundMoney(total - paidOrPending))
  const extra = Math.max(0, roundMoney(paidOrPending - total))

  return { total, confirmed, pending, stillToPay, extra }
}

export interface GuestsTotalsSummary {
  expected: number
  confirmed: number
  awaiting: number
  outstanding: number
  overpaidCredit: number
  byGuest: Map<string, PaymentSummary>
}

export function summarizeByGuests(
  guestIds: ReadonlyArray<string>,
  charges: ReadonlyArray<Pick<Charge, 'guestId' | 'amount'>>,
  payments: ReadonlyArray<Pick<Payment, 'guestId' | 'amount' | 'status'>>,
): GuestsTotalsSummary {
  const allGuestIds = new Set(guestIds)
  const chargesByGuest = new Map<
    string,
    Array<Pick<Charge, 'guestId' | 'amount'>>
  >()
  for (const c of charges) {
    allGuestIds.add(c.guestId)
    const list = chargesByGuest.get(c.guestId)
    if (list) list.push(c)
    else chargesByGuest.set(c.guestId, [c])
  }

  const paymentsByGuest = new Map<
    string,
    Array<Pick<Payment, 'guestId' | 'amount' | 'status'>>
  >()
  for (const p of payments) {
    allGuestIds.add(p.guestId)
    const list = paymentsByGuest.get(p.guestId)
    if (list) list.push(p)
    else paymentsByGuest.set(p.guestId, [p])
  }

  const byGuest = new Map<string, PaymentSummary>()
  for (const guestId of allGuestIds) {
    byGuest.set(
      guestId,
      summarize(
        chargesByGuest.get(guestId) ?? [],
        paymentsByGuest.get(guestId) ?? [],
      ),
    )
  }

  const expected = sumMoney(charges.map((c) => roundMoney(c.amount)))
  const confirmed = sumMoney(
    payments.filter((p) => p.status === 'confirmed').map((p) => p.amount),
  )
  const awaiting = sumMoney(
    payments.filter((p) => p.status === 'submitted').map((p) => p.amount),
  )
  const outstanding = sumMoney(
    Array.from(byGuest.values()).map((s) => s.stillToPay),
  )
  const overpaidCredit = sumMoney(
    Array.from(byGuest.values()).map((s) => s.extra),
  )

  return {
    expected,
    confirmed,
    awaiting,
    outstanding,
    overpaidCredit,
    byGuest,
  }
}

export function computeChargeBreakdown(
  charges: ReadonlyArray<Charge>,
  payments: ReadonlyArray<Payment>,
): ChargeOweItem[] {
  return charges.map((c) => {
    let confirmed = 0
    let pending = 0
    for (const p of payments) {
      if (p.chargeId !== c.id) continue
      if (p.status === 'confirmed') confirmed = roundMoney(confirmed + p.amount)
      else if (p.status === 'submitted') pending = roundMoney(pending + p.amount)
    }
    const asked = roundMoney(c.amount)
    const paid = roundMoney(confirmed + pending)
    const left = Math.max(0, roundMoney(asked - paid))
    const progressPct =
      asked <= 0 ? 100 : Math.min(100, Math.round((paid / asked) * 100))

    return {
      id: c.id,
      title: c.title,
      dueDate: c.dueDate,
      asked,
      paid,
      confirmed,
      pending,
      left,
      isPaid: asked <= 0 || left <= 0,
      isOverdue: isChargeOverdue(c.dueDate, left),
      progressPct,
    }
  })
}

export function previewSplit(
  charges: ReadonlyArray<Charge>,
  payments: ReadonlyArray<Payment>,
  amount: number,
  firstChargeId?: string | null,
): SplitAllocationItem[] {
  const cleanAmount = roundMoney(amount)
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) return []

  const openCharges = computeChargeBreakdown(charges, payments)
    .filter((item) => item.left > 0)
    .sort((a, b) => {
      if (firstChargeId) {
        if (a.id === firstChargeId && b.id !== firstChargeId) return -1
        if (b.id === firstChargeId && a.id !== firstChargeId) return 1
      }
      const dueA = a.dueDate ?? '9999-12-31'
      const dueB = b.dueDate ?? '9999-12-31'
      const dueDiff = dueA.localeCompare(dueB)
      if (dueDiff !== 0) return dueDiff
      return a.id.localeCompare(b.id)
    })

  const out: SplitAllocationItem[] = []
  let remaining = cleanAmount

  for (const ch of openCharges) {
    if (remaining <= 0) break
    const take = roundMoney(Math.min(remaining, ch.left))
    if (take > 0) {
      out.push({
        chargeId: ch.id,
        title: ch.title,
        amount: take,
      })
      remaining = roundMoney(remaining - take)
    }
  }

  if (remaining > 0) {
    out.push({
      chargeId: null,
      title: 'Extra credit',
      amount: remaining,
    })
  }

  return out
}

export function groupBatches(
  payments: ReadonlyArray<Payment>,
  chargesById?: ReadonlyMap<string, string>,
): PaymentBatch[] {
  const grouped = new Map<string, Payment[]>()
  for (const p of payments) {
    const key = p.batchId || p.id
    const list = grouped.get(key)
    if (list) list.push(p)
    else grouped.set(key, [p])
  }

  const batches: PaymentBatch[] = []
  for (const [batchId, rows] of grouped.entries()) {
    const first = rows[0]
    const total = sumMoney(rows.map((r) => r.amount))

    let rawStatus: PaymentStatus = 'confirmed'
    let plainStatus: BatchPlainStatus = 'confirmed'
    if (rows.some((r) => r.status === 'submitted')) {
      rawStatus = 'submitted'
      plainStatus = 'waiting'
    } else if (rows.some((r) => r.status === 'rejected')) {
      rawStatus = 'rejected'
      plainStatus = 'rejected'
    }

    const appliedMap = new Map<string, SplitAllocationItem>()
    for (const r of rows) {
      const key = r.chargeId ?? '__extra__'
      const title = r.chargeId
        ? chargesById?.get(r.chargeId) ?? 'Expense'
        : 'Extra'
      const existing = appliedMap.get(key)
      if (existing) {
        existing.amount = roundMoney(existing.amount + r.amount)
      } else {
        appliedMap.set(key, {
          chargeId: r.chargeId,
          title,
          amount: roundMoney(r.amount),
        })
      }
    }

    const claimedRow = rows.find(
      (r) => r.claimedAmount !== null && r.claimedAmount !== undefined,
    )
    const adjustRow = rows.find(
      (r) => r.adjustKind !== null && r.adjustKind !== undefined,
    )

    batches.push({
      batchId,
      guestId: first.guestId,
      amount: total,
      status: plainStatus,
      rawStatus,
      method: first.method,
      reference: rows.find((r) => r.reference)?.reference ?? '',
      note: rows.find((r) => r.note)?.note ?? '',
      adminNote: rows.find((r) => r.adminNote)?.adminNote ?? '',
      claimedAmount: claimedRow
        ? roundMoney(claimedRow.claimedAmount as number)
        : null,
      adjustKind: adjustRow?.adjustKind ?? null,
      paidOn: first.paidOn,
      createdAt: first.createdAt,
      firstChargeId: rows.find((r) => r.chargeId !== null)?.chargeId ?? null,
      appliedTo: Array.from(appliedMap.values()),
      rows,
    })
  }

  return batches.sort((a, b) => {
    const d = b.paidOn.localeCompare(a.paidOn)
    return d !== 0 ? d : b.createdAt.localeCompare(a.createdAt)
  })
}

export function formatSplitText(
  items: ReadonlyArray<Pick<SplitAllocationItem, 'title' | 'amount'>>,
  separator = ' + ',
): string {
  return items
    .map((item) => `${item.title} ${formatMoney(item.amount)}`)
    .join(separator)
}
