import { mapRpcError, RepoError } from '../lib/errors'
import { processCoverFile, processImageFile } from '../lib/image'
import {
  computeChargeBalance,
  formatMoney,
  roundMoney,
  sumMoney,
} from '../lib/money'
import { computeChargeBreakdown, previewSplit } from '../lib/payments'
import { DEFAULT_SITE_CONFIG } from '../lib/siteConfig'
import {
  INITIAL_CREW,
  INITIAL_POLL_SEEDS,
  buildInitialCharges,
  buildInitialPayments,
  toPollDto,
  type MockGuest,
  type MockPollSeed,
} from './mockData'
import {
  getAllStoredPhotos,
  getStoredPhotoById,
  putStoredPhoto,
  removeStoredPhoto,
  type StoredPhotoRecord,
} from './photoStore'
import type {
  SubmitPaymentAutoInput,
  SubmitPaymentInput,
  TripRepo,
  UpdatePaymentBatchInput,
  UpdatePaymentInput,
  UploadPhotoInput,
} from './repo'
import {
  OFFICIAL_IMAGES,
  SCHEDULE_ITEMS,
  TRIP_DATA,
  stripPrivateTripFields,
} from './trip'
import type {
  Charge,
  ChargeBalance,
  ChargeStatus,
  Guest,
  OfficialImage,
  Payment,
  PaymentAdjustKind,
  Photo,
  Poll,
  RsvpStatus,
  ScheduleItem,
  SiteConfig,
  TripStaticData,
} from './types'

const STORAGE_GUEST_ID_KEY = 'bachparty.mock.sessionGuestId.v2'
const STORAGE_RSVP_KEY = 'bachparty.mock.rsvps.v2'
const STORAGE_CHARGES_KEY = 'bachparty.mock.charges.v2'
const STORAGE_PAYMENTS_KEY = 'bachparty.mock.payments.v1'
const STORAGE_VOTES_KEY = 'bachparty.mock.votes.v2'
const STORAGE_GUEST_PHOTOS_KEY = 'bachparty.mock.guestPhotos.v1'
const MAX_PHOTOS_PER_GUEST = 30

const ROLE_ORDER: Record<Guest['role'], number> = {
  groom: 0,
  organiser: 1,
  crew: 2,
  guest: 3,
}

function toPublicGuest(g: MockGuest): Guest {
  return {
    id: g.id,
    name: g.name,
    nickname: g.nickname,
    tagline: g.tagline,
    initials: g.initials,
    role: g.role,
    rsvp: g.rsvp,
    accent: g.accent,
    photoPath: g.photoPath ?? null,
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Unable to read encoded image.'))
      }
    }
    reader.onerror = () => reject(new Error('Unable to read encoded image.'))
    reader.readAsDataURL(blob)
  })
}

function sortGuests<T extends Guest>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const roleDiff = ROLE_ORDER[a.role] - ROLE_ORDER[b.role]
    if (roleDiff !== 0) return roleDiff
    return a.name.localeCompare(b.name)
  })
}

function loadJsonMap<T>(key: string): Record<string, T> {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, T>
    }
  } catch {
    // Ignore storage access failures in private/restricted browsers
  }
  return {}
}

function saveJsonMap<T>(key: string, data: Record<string, T>): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // Ignore storage access failures
  }
}

function loadJsonArray<T>(key: string): T[] | null {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (Array.isArray(parsed)) {
      return parsed as T[]
    }
  } catch {
    // Ignore storage access failures
  }
  return null
}

function saveJsonArray<T>(key: string, data: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // Ignore storage access failures
  }
}

function loadStoredGuestId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_GUEST_ID_KEY)
  } catch {
    return null
  }
}

function saveStoredGuestId(guestId: string | null): void {
  try {
    if (guestId) {
      window.localStorage.setItem(STORAGE_GUEST_ID_KEY, guestId)
    } else {
      window.localStorage.removeItem(STORAGE_GUEST_ID_KEY)
    }
  } catch {
    // Ignore storage access failures
  }
}

class MockTripRepo implements TripRepo {
  private guests: MockGuest[]
  private activeGuestId: string | null
  private schedule: ScheduleItem[]
  private officialImages: OfficialImage[]
  private charges: Charge[]
  private payments: Payment[]
  private polls: MockPollSeed[]
  private urlCache = new Map<string, { url: string; thumbUrl: string }>()

  constructor() {
    const savedRsvps = loadJsonMap<RsvpStatus>(STORAGE_RSVP_KEY)
    const savedPhotos = loadJsonMap<string>(STORAGE_GUEST_PHOTOS_KEY)
    this.guests = INITIAL_CREW.map((g) => ({
      ...g,
      rsvp: savedRsvps[g.id] ?? g.rsvp,
      photoPath: savedPhotos[g.id] ?? g.photoPath ?? null,
    }))
    this.activeGuestId = loadStoredGuestId()

    this.schedule = [...SCHEDULE_ITEMS]
    this.officialImages = [...OFFICIAL_IMAGES]

    const savedCharges = loadJsonMap<ChargeStatus>(STORAGE_CHARGES_KEY)
    this.charges = buildInitialCharges().map((c) => ({
      ...c,
      status: savedCharges[c.id] ?? c.status,
    }))

    const savedPayments = loadJsonArray<Payment>(STORAGE_PAYMENTS_KEY)
    this.payments = (savedPayments ?? buildInitialPayments()).map((p) => ({
      ...p,
      batchId: p.batchId || p.id,
      claimedAmount:
        p.claimedAmount !== null && p.claimedAmount !== undefined
          ? roundMoney(Number(p.claimedAmount))
          : null,
      adjustKind:
        p.adjustKind === 'corrected' || p.adjustKind === 'returned'
          ? p.adjustKind
          : null,
    }))
    for (const g of this.guests) {
      this.applyCredit(g.id)
    }

    const savedVotes = loadJsonMap<MockPollSeed['votes']>(STORAGE_VOTES_KEY)
    this.polls = INITIAL_POLL_SEEDS.map((p) => ({
      ...p,
      votes: savedVotes[p.id] ?? p.votes,
    }))
  }

  private applyCredit(guestId: string): void {
    const creditRows = this.payments
      .filter(
        (p) =>
          p.guestId === guestId &&
          p.chargeId === null &&
          (p.status === 'confirmed' || p.status === 'submitted'),
      )
      .sort((a, b) => {
        const c = a.createdAt.localeCompare(b.createdAt)
        return c !== 0 ? c : a.id.localeCompare(b.id)
      })

    if (creditRows.length === 0) return

    let changed = false
    for (const cr of creditRows) {
      let left = roundMoney(cr.amount)
      if (left <= 0) continue

      const guestCharges = this.charges.filter((c) => c.guestId === guestId)
      const guestPayments = this.payments.filter((p) => p.guestId === guestId)
      const openCharges = computeChargeBreakdown(guestCharges, guestPayments)
        .filter((c) => c.left > 0)
        .sort((a, b) => {
          const dueA = a.dueDate ?? '9999-12-31'
          const dueB = b.dueDate ?? '9999-12-31'
          const d = dueA.localeCompare(dueB)
          return d !== 0 ? d : a.id.localeCompare(b.id)
        })

      for (const ch of openCharges) {
        if (left <= 0) break
        const take = roundMoney(Math.min(left, ch.left))
        if (take <= 0) continue

        if (take >= left) {
          this.payments = this.payments.map((p) =>
            p.id === cr.id ? { ...p, chargeId: ch.id } : p,
          )
        } else {
          const splitRow: Payment = {
            ...cr,
            id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            chargeId: ch.id,
            amount: take,
          }
          this.payments = [
            splitRow,
            ...this.payments.map((p) =>
              p.id === cr.id ? { ...p, amount: roundMoney(p.amount - take) } : p,
            ),
          ]
        }
        left = roundMoney(left - take)
        changed = true
      }
    }

    if (changed) {
      saveJsonArray(STORAGE_PAYMENTS_KEY, this.payments)
    }
  }

  private toPhotoDto(record: StoredPhotoRecord): Photo {
    let urls = this.urlCache.get(record.id)
    if (!urls) {
      urls = {
        url: URL.createObjectURL(record.displayBlob),
        thumbUrl: URL.createObjectURL(record.thumbBlob),
      }
      this.urlCache.set(record.id, urls)
    }

    const uploaderName = this.guests.find((g) => g.id === record.guestId)?.name

    return {
      id: record.id,
      guestId: record.guestId,
      uploaderName,
      url: urls.url,
      thumbUrl: urls.thumbUrl,
      width: record.width,
      height: record.height,
      caption: record.caption,
      createdAt: record.createdAt,
    }
  }

  async restoreSession(): Promise<Guest | null> {
    const storedId = loadStoredGuestId()
    this.activeGuestId = storedId
    if (!storedId) return null
    const match = this.guests.find((g) => g.id === storedId)
    if (!match) {
      this.activeGuestId = null
      saveStoredGuestId(null)
      return null
    }
    return toPublicGuest(match)
  }

  async logout(): Promise<void> {
    this.activeGuestId = null
    saveStoredGuestId(null)
  }

  async getGuests(): Promise<Guest[]> {
    return sortGuests(this.guests.map(toPublicGuest))
  }

  async loginWithCode(code: string): Promise<Guest | null> {
    const normalized = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (!normalized) return null
    const found = this.guests.find(
      (g) => g.inviteCode.toUpperCase() === normalized,
    )
    if (!found) return null
    this.activeGuestId = found.id
    saveStoredGuestId(found.id)
    return toPublicGuest(found)
  }

  async updateGuestRsvp(guestId: string, rsvp: RsvpStatus): Promise<Guest[]> {
    this.guests = this.guests.map((g) =>
      g.id === guestId ? { ...g, rsvp } : g,
    )
    const map: Record<string, RsvpStatus> = {}
    for (const g of this.guests) {
      map[g.id] = g.rsvp
    }
    saveJsonMap(STORAGE_RSVP_KEY, map)
    return this.getGuests()
  }

  async getTripSettings(isLoggedIn = false): Promise<TripStaticData> {
    return isLoggedIn
      ? { ...TRIP_DATA }
      : stripPrivateTripFields(TRIP_DATA)
  }

  async getSiteConfig(): Promise<SiteConfig> {
    return DEFAULT_SITE_CONFIG
  }

  async getSchedule(): Promise<ScheduleItem[]> {
    return this.schedule.map((item) => ({ ...item }))
  }

  async getOfficialImages(): Promise<OfficialImage[]> {
    return this.officialImages.map((img) => ({ ...img }))
  }

  async getCharges(guestId: string): Promise<Charge[]> {
    return this.charges
      .filter((c) => c.guestId === guestId)
      .map((c) => ({ ...c }))
  }

  async getChargeBalances(guestId: string): Promise<ChargeBalance[]> {
    const guestCharges = this.charges.filter((c) => c.guestId === guestId)
    const guestPayments = this.payments.filter((p) => p.guestId === guestId)

    return guestCharges.map((c) => {
      let confirmed = 0
      let pending = 0
      for (const p of guestPayments) {
        if (p.chargeId !== c.id) continue
        if (p.status === 'confirmed') confirmed = roundMoney(confirmed + p.amount)
        else if (p.status === 'submitted') pending = roundMoney(pending + p.amount)
      }
      return computeChargeBalance(c, confirmed, pending)
    })
  }

  async listPayments(guestId: string): Promise<Payment[]> {
    return this.payments
      .filter((p) => p.guestId === guestId)
      .sort((a, b) => {
        const d = b.paidOn.localeCompare(a.paidOn)
        return d !== 0 ? d : b.createdAt.localeCompare(a.createdAt)
      })
      .map((p) => ({ ...p }))
  }

  async submitPayment(input: SubmitPaymentInput): Promise<Payment> {
    if (!this.activeGuestId) {
      throw new RepoError('not_logged_in', 'Enter your crew code to continue.')
    }
    const amount = roundMoney(input.amount)
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
      throw mapRpcError('bad_amount')
    }
    if (input.chargeId) {
      const ch = this.charges.find(
        (c) => c.id === input.chargeId && c.guestId === this.activeGuestId,
      )
      if (!ch) {
        throw mapRpcError('charge_not_found')
      }
    }
    const pendingCount = this.payments.filter(
      (p) => p.guestId === this.activeGuestId && p.status === 'submitted',
    ).length
    if (pendingCount >= 10) {
      throw mapRpcError('too_many_pending')
    }

    const now = new Date().toISOString()
    const batchId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const created: Payment = {
      id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      batchId,
      guestId: this.activeGuestId,
      chargeId: input.chargeId,
      amount,
      method: input.method,
      reference: (input.reference ?? '').trim().slice(0, 40),
      note: (input.note ?? '').trim(),
      paidOn: input.paidOn,
      status: 'submitted',
      adminNote: '',
      claimedAmount: null,
      adjustKind: null,
      createdAt: now,
      updatedAt: now,
      confirmedAt: null,
    }
    this.payments = [created, ...this.payments]
    this.applyCredit(this.activeGuestId)
    saveJsonArray(STORAGE_PAYMENTS_KEY, this.payments)
    return { ...created }
  }

  async submitPaymentAuto(
    input: SubmitPaymentAutoInput,
  ): Promise<Payment[]> {
    if (!this.activeGuestId) {
      throw new RepoError('not_logged_in', 'Enter your crew code to continue.')
    }
    const amount = roundMoney(input.amount)
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
      throw mapRpcError('bad_amount')
    }
    const firstChargeId = input.chargeId ?? null
    if (firstChargeId) {
      const ch = this.charges.find(
        (c) => c.id === firstChargeId && c.guestId === this.activeGuestId,
      )
      if (!ch) {
        throw mapRpcError('charge_not_found')
      }
    }
    const pendingBatches = new Set(
      this.payments
        .filter(
          (p) => p.guestId === this.activeGuestId && p.status === 'submitted',
        )
        .map((p) => p.batchId || p.id),
    )
    if (pendingBatches.size >= 20) {
      throw mapRpcError('too_many_pending')
    }

    const guestCharges = this.charges.filter(
      (c) => c.guestId === this.activeGuestId,
    )
    const guestPayments = this.payments.filter(
      (p) => p.guestId === this.activeGuestId,
    )
    const items = previewSplit(guestCharges, guestPayments, amount, firstChargeId)
    const now = new Date().toISOString()
    const batchId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const created: Payment[] = items.map((item, idx) => ({
      id: `pay-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      batchId,
      guestId: this.activeGuestId!,
      chargeId: item.chargeId,
      amount: roundMoney(item.amount),
      method: input.method,
      reference: (input.reference ?? '').trim().slice(0, 40),
      note: (input.note ?? '').trim().slice(0, 140),
      paidOn: input.paidOn,
      status: 'submitted',
      adminNote: '',
      claimedAmount: null,
      adjustKind: null,
      createdAt: now,
      updatedAt: now,
      confirmedAt: null,
    }))
    this.payments = [...created, ...this.payments]
    saveJsonArray(STORAGE_PAYMENTS_KEY, this.payments)
    return created.map((p) => ({ ...p }))
  }

  async updateMyPaymentBatch(
    input: UpdatePaymentBatchInput,
  ): Promise<Payment[]> {
    if (!this.activeGuestId) {
      throw new RepoError('not_logged_in', 'Enter your crew code to continue.')
    }
    const amount = roundMoney(input.amount)
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
      throw mapRpcError('bad_amount')
    }
    const existingRows = this.payments.filter(
      (p) =>
        p.guestId === this.activeGuestId &&
        (p.batchId || p.id) === input.batchId,
    )
    if (
      existingRows.length === 0 ||
      existingRows.some((p) => p.status !== 'submitted')
    ) {
      throw mapRpcError('payment_not_editable')
    }
    const firstChargeId = input.chargeId ?? null
    if (firstChargeId) {
      const ch = this.charges.find(
        (c) => c.id === firstChargeId && c.guestId === this.activeGuestId,
      )
      if (!ch) {
        throw mapRpcError('charge_not_found')
      }
    }

    const remainingPayments = this.payments.filter(
      (p) =>
        !(
          p.guestId === this.activeGuestId &&
          (p.batchId || p.id) === input.batchId
        ),
    )
    const guestCharges = this.charges.filter(
      (c) => c.guestId === this.activeGuestId,
    )
    const guestOtherPayments = remainingPayments.filter(
      (p) => p.guestId === this.activeGuestId,
    )
    const items = previewSplit(
      guestCharges,
      guestOtherPayments,
      amount,
      firstChargeId,
    )
    const now = new Date().toISOString()
    const createdAt = existingRows[0].createdAt
    const updatedRows: Payment[] = items.map((item, idx) => ({
      id: `pay-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      batchId: input.batchId,
      guestId: this.activeGuestId!,
      chargeId: item.chargeId,
      amount: roundMoney(item.amount),
      method: input.method,
      reference: (input.reference ?? '').trim().slice(0, 40),
      note: (input.note ?? '').trim().slice(0, 140),
      paidOn: input.paidOn,
      status: 'submitted',
      adminNote: '',
      claimedAmount: null,
      adjustKind: null,
      createdAt,
      updatedAt: now,
      confirmedAt: null,
    }))

    this.payments = [...updatedRows, ...remainingPayments]
    this.applyCredit(this.activeGuestId)
    saveJsonArray(STORAGE_PAYMENTS_KEY, this.payments)
    return this.payments
      .filter((p) => (p.batchId || p.id) === input.batchId)
      .map((p) => ({ ...p }))
  }

  async deleteMyPaymentBatch(batchId: string): Promise<void> {
    if (!this.activeGuestId) {
      throw new RepoError('not_logged_in', 'Enter your crew code to continue.')
    }
    const existingRows = this.payments.filter(
      (p) =>
        p.guestId === this.activeGuestId && (p.batchId || p.id) === batchId,
    )
    if (
      existingRows.length === 0 ||
      existingRows.some((p) => p.status !== 'submitted')
    ) {
      throw mapRpcError('payment_not_editable')
    }
    this.payments = this.payments.filter(
      (p) =>
        !(
          p.guestId === this.activeGuestId && (p.batchId || p.id) === batchId
        ),
    )
    this.applyCredit(this.activeGuestId)
    saveJsonArray(STORAGE_PAYMENTS_KEY, this.payments)
  }

  async adjustBatch(
    batchId: string,
    newTotal: number,
    kind: PaymentAdjustKind,
    note = '',
  ): Promise<Payment[]> {
    const cleanNew = roundMoney(newTotal)
    if (!Number.isFinite(cleanNew) || cleanNew <= 0 || cleanNew > 1000000) {
      throw mapRpcError('bad_amount')
    }
    if (kind !== 'corrected' && kind !== 'returned') {
      throw mapRpcError('bad_kind')
    }
    const waitingRows = this.payments.filter(
      (p) => (p.batchId || p.id) === batchId && p.status === 'submitted',
    )
    if (waitingRows.length === 0) {
      throw mapRpcError('payment_not_editable')
    }

    const first = waitingRows[0]
    const guestId = first.guestId
    const oldTotal = sumMoney(waitingRows.map((r) => r.amount))
    const now = new Date().toISOString()

    if (cleanNew === oldTotal) {
      this.payments = this.payments.map((p) =>
        (p.batchId || p.id) === batchId && p.status === 'submitted'
          ? { ...p, status: 'confirmed', confirmedAt: now, updatedAt: now }
          : p,
      )
      saveJsonArray(STORAGE_PAYMENTS_KEY, this.payments)
      return this.payments
        .filter((p) => (p.batchId || p.id) === batchId)
        .map((p) => ({ ...p }))
    }

    const baseNote =
      kind === 'returned' && cleanNew < oldTotal
        ? `${formatMoney(roundMoney(oldTotal - cleanNew))} of ${formatMoney(oldTotal)} was returned to you`
        : `Corrected from ${formatMoney(oldTotal)} to ${formatMoney(cleanNew)}`
    const trimmedNote = note.trim().slice(0, 100)
    const adminNote = trimmedNote ? `${baseNote} - ${trimmedNote}` : baseNote

    const remainingPayments = this.payments.filter(
      (p) => !((p.batchId || p.id) === batchId && p.status === 'submitted'),
    )
    const guestCharges = this.charges.filter((c) => c.guestId === guestId)
    const guestOtherPayments = remainingPayments.filter(
      (p) => p.guestId === guestId,
    )
    const firstChargeId =
      waitingRows.find((r) => r.chargeId !== null)?.chargeId ?? null
    const items = previewSplit(
      guestCharges,
      guestOtherPayments,
      cleanNew,
      firstChargeId,
    )

    const adjustedRows: Payment[] = items.map((item, idx) => ({
      id: `pay-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      batchId,
      guestId,
      chargeId: item.chargeId,
      amount: roundMoney(item.amount),
      method: first.method,
      reference: first.reference,
      note: first.note,
      paidOn: first.paidOn,
      status: 'confirmed',
      adminNote,
      claimedAmount: oldTotal,
      adjustKind: kind,
      createdAt: first.createdAt,
      updatedAt: now,
      confirmedAt: now,
    }))

    this.payments = [...adjustedRows, ...remainingPayments]
    this.applyCredit(guestId)
    saveJsonArray(STORAGE_PAYMENTS_KEY, this.payments)
    return this.payments
      .filter((p) => (p.batchId || p.id) === batchId)
      .map((p) => ({ ...p }))
  }

  async updateMyPayment(input: UpdatePaymentInput): Promise<Payment> {
    if (!this.activeGuestId) {
      throw new RepoError('not_logged_in', 'Enter your crew code to continue.')
    }
    const amount = roundMoney(input.amount)
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
      throw mapRpcError('bad_amount')
    }
    const idx = this.payments.findIndex(
      (p) => p.id === input.paymentId && p.guestId === this.activeGuestId,
    )
    if (idx === -1 || this.payments[idx].status !== 'submitted') {
      throw mapRpcError('payment_not_editable')
    }
    const updated: Payment = {
      ...this.payments[idx],
      amount,
      method: input.method,
      reference: (input.reference ?? '').trim().slice(0, 40),
      note: (input.note ?? '').trim(),
      paidOn: input.paidOn,
      updatedAt: new Date().toISOString(),
    }
    this.payments = this.payments.map((p, i) => (i === idx ? updated : p))
    this.applyCredit(this.activeGuestId)
    saveJsonArray(STORAGE_PAYMENTS_KEY, this.payments)
    return { ...updated }
  }

  async deleteMyPayment(paymentId: string): Promise<void> {
    if (!this.activeGuestId) {
      throw new RepoError('not_logged_in', 'Enter your crew code to continue.')
    }
    const existing = this.payments.find(
      (p) => p.id === paymentId && p.guestId === this.activeGuestId,
    )
    if (!existing || existing.status !== 'submitted') {
      throw mapRpcError('payment_not_editable')
    }
    this.payments = this.payments.filter((p) => p.id !== paymentId)
    this.applyCredit(this.activeGuestId)
    saveJsonArray(STORAGE_PAYMENTS_KEY, this.payments)
  }

  async markChargePaid(chargeId: string): Promise<Charge[]> {
    const target = this.charges.find((c) => c.id === chargeId)
    if (!target || target.status !== 'unpaid') {
      throw mapRpcError('charge_not_found_or_not_unpaid')
    }
    this.charges = this.charges.map((c) =>
      c.id === chargeId && c.status === 'unpaid'
        ? { ...c, status: 'marked_paid' }
        : c,
    )
    const map: Record<string, ChargeStatus> = {}
    for (const c of this.charges) {
      map[c.id] = c.status
    }
    saveJsonMap(STORAGE_CHARGES_KEY, map)
    return this.getCharges(target.guestId)
  }

  async getPolls(): Promise<Poll[]> {
    return this.polls.map((p) => toPollDto(p, this.activeGuestId))
  }

  async castVote(
    pollId: string,
    optionId: string,
    guestId: string,
  ): Promise<Poll[]> {
    const validGuest = this.guests.some((g) => g.id === guestId)
    if (!validGuest) {
      throw new RepoError(
        'not_logged_in',
        'Enter your 8-character crew code to vote.',
      )
    }

    const targetPoll = this.polls.find((p) => p.id === pollId)
    if (!targetPoll) {
      throw new RepoError('unknown', 'Poll not found.')
    }
    if (
      !targetPoll.isOpen ||
      Date.now() >= new Date(targetPoll.closesAtIso).getTime()
    ) {
      throw new RepoError('poll_closed', 'This poll is already closed.')
    }

    this.polls = this.polls.map((p) => {
      if (p.id !== pollId) return p
      const filtered = p.votes.filter((v) => v.guestId !== guestId)
      return {
        ...p,
        votes: [...filtered, { pollId, optionId, guestId }],
      }
    })
    const map: Record<string, MockPollSeed['votes']> = {}
    for (const p of this.polls) {
      map[p.id] = p.votes
    }
    saveJsonMap(STORAGE_VOTES_KEY, map)
    return this.getPolls()
  }

  async listPhotos(): Promise<Photo[]> {
    const records = await getAllStoredPhotos()
    return records.map((r) => this.toPhotoDto(r))
  }

  async uploadPhoto(input: UploadPhotoInput): Promise<Photo> {
    const existing = await getAllStoredPhotos()
    const guestCount = existing.filter(
      (p) => p.guestId === input.guestId,
    ).length
    if (guestCount >= MAX_PHOTOS_PER_GUEST) {
      throw new RepoError(
        'photo_limit',
        `Photo limit reached (${MAX_PHOTOS_PER_GUEST} per guest).`,
      )
    }

    input.onProgress?.(25)
    const processed = input.processed ?? (await processImageFile(input.file))
    input.onProgress?.(70)
    const id = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const record: StoredPhotoRecord = {
      id,
      guestId: input.guestId,
      caption: (input.caption ?? '').trim(),
      width: processed.width,
      height: processed.height,
      createdAt: new Date().toISOString(),
      displayBlob: processed.displayBlob,
      thumbBlob: processed.thumbBlob,
    }

    await putStoredPhoto(record)
    input.onProgress?.(100)
    return this.toPhotoDto(record)
  }

  async deletePhoto(photoId: string, guestId: string): Promise<void> {
    const existing = await getStoredPhotoById(photoId)
    if (!existing) return
    if (existing.guestId !== guestId) {
      throw new RepoError('unknown', 'You can only delete your own photos.')
    }

    await removeStoredPhoto(photoId)
    const cached = this.urlCache.get(photoId)
    if (cached) {
      URL.revokeObjectURL(cached.url)
      URL.revokeObjectURL(cached.thumbUrl)
      this.urlCache.delete(photoId)
    }
  }

  async setMyPhoto(guestId: string, file: File): Promise<string> {
    const processed = await processCoverFile(file, {
      maxEdge: 512,
      square: true,
    })
    const dataUrl = await blobToDataUrl(processed.blob)
    this.guests = this.guests.map((g) =>
      g.id === guestId ? { ...g, photoPath: dataUrl } : g,
    )
    const saved = loadJsonMap<string>(STORAGE_GUEST_PHOTOS_KEY)
    saved[guestId] = dataUrl
    saveJsonMap(STORAGE_GUEST_PHOTOS_KEY, saved)
    return dataUrl
  }
}

export const mockTripRepo: TripRepo = new MockTripRepo()
