import type { Charge, ChargeBalance, ChargeBalanceState } from '../data/types'

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0
  const rounded = Math.round(value * 100) / 100
  return Object.is(rounded, -0) ? 0 : rounded
}

export function sumMoney(values: ReadonlyArray<number>): number {
  let totalPaise = 0
  for (const val of values) {
    if (Number.isFinite(val)) {
      totalPaise += Math.round(val * 100)
    }
  }
  return roundMoney(totalPaise / 100)
}

export function formatMoney(amount: number): string {
  const rounded = roundMoney(amount)
  const isWhole = Math.round(rounded * 100) % 100 === 0
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rounded)
  return `Rs ${formatted}`
}

export function getTodayIstIsoDate(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date())
    const year = parts.find((p) => p.type === 'year')?.value ?? '2026'
    const month = parts.find((p) => p.type === 'month')?.value ?? '01'
    const day = parts.find((p) => p.type === 'day')?.value ?? '01'
    return `${year}-${month}-${day}`
  } catch {
    const istMs = Date.now() + 5.5 * 60 * 60 * 1000
    return new Date(istMs).toISOString().slice(0, 10)
  }
}

export function isChargeOverdue(
  dueDate: string | null | undefined,
  remaining: number,
): boolean {
  if (!dueDate || roundMoney(remaining) <= 0) return false
  return dueDate < getTodayIstIsoDate()
}

export function computeChargeBalanceState(
  amount: number,
  confirmedAmount: number,
  pendingAmount: number,
): ChargeBalanceState {
  const amt = roundMoney(amount)
  const confirmed = roundMoney(confirmedAmount)
  const pending = roundMoney(pendingAmount)
  const settledOrPending = roundMoney(confirmed + pending)

  if (amt <= 0) {
    return settledOrPending > 0 ? 'overpaid' : 'nothing_due'
  }
  if (settledOrPending > amt) {
    return 'overpaid'
  }
  if (confirmed >= amt) {
    return 'paid'
  }
  if (settledOrPending >= amt && pending > 0) {
    return 'awaiting'
  }
  if (settledOrPending > 0) {
    return 'partial'
  }
  return 'unpaid'
}

export function computeChargeBalance(
  charge: Charge,
  confirmedAmount: number,
  pendingAmount: number,
): ChargeBalance {
  const amount = roundMoney(charge.amount)
  const confirmed = roundMoney(confirmedAmount)
  const pending = roundMoney(pendingAmount)
  const remaining = Math.max(0, roundMoney(amount - confirmed - pending))

  return {
    ...charge,
    amount,
    confirmedAmount: confirmed,
    pendingAmount: pending,
    remaining,
    balanceState: computeChargeBalanceState(amount, confirmed, pending),
  }
}
