import { mapRpcError, RepoError } from '../lib/errors'
import { processCoverFile, processPosterFile } from '../lib/image'
import { computeChargeBalance, formatMoney, roundMoney } from '../lib/money'
import {
  DEFAULT_SITE_CONFIG,
  normalizeAppearance,
  normalizeLayout,
  normalizeTexts,
} from '../lib/siteConfig'
import { requireSupabase } from '../lib/supabase'
import {
  INVITE_CODE_ALPHABET,
  SCHEDULE_ITEMS,
  TRIP_DATA,
  isPlaceholder,
} from './trip'
import type {
  AccentToken,
  AppearanceSettings,
  ChargeBalance,
  ChargeStatus,
  GuestRole,
  LayoutSettings,
  Payment,
  PaymentMethod,
  PaymentStatus,
  RsvpStatus,
  ScheduleIcon,
  SiteConfig,
  TextOverrides,
} from './types'

export interface AdminGuest {
  id: string
  name: string
  nickname: string
  tagline: string
  initials: string
  role: GuestRole
  accent: AccentToken
  rsvp: RsvpStatus
  inviteCode: string
  photoPath: string | null
  createdAt: string
}

export interface AdminCharge {
  id: string
  guestId: string
  guestName: string
  title: string
  amount: number
  currency: string
  dueDate: string | null
  status: ChargeStatus
  adminNote: string
  createdAt: string
}

export interface AdminChargeBalance extends ChargeBalance {
  guestName: string
  createdAt: string
}

export interface AdminPayment extends Payment {
  guestName: string
  chargeTitle: string | null
}

export interface AdminCashPaymentInput {
  guestId: string
  chargeId: string | null
  amount: number
  method?: PaymentMethod
  reference?: string
  note?: string
  paidOn: string
}

export interface GuestWriteInput {
  name: string
  nickname: string
  tagline: string
  initials: string
  role: GuestRole
  accent: AccentToken
  rsvp?: RsvpStatus
}

export interface CreateChargeInput {
  guestId: string
  title: string
  amount: number
  currency?: string
  dueDate?: string | null
  adminNote?: string
}

export interface UpdateChargeInput {
  title?: string
  amount?: number
  dueDate?: string | null
  adminNote?: string
}

export interface AdminPollOption {
  id: string
  pollId: string
  label: string
  sortOrder: number
  votes: number
}

export interface AdminPoll {
  id: string
  question: string
  closesAtIso: string | null
  isOpen: boolean
  createdAt: string
  options: AdminPollOption[]
  totalVotes: number
}

export interface PollWriteInput {
  question: string
  options: string[]
  closesAtIso: string | null
}

export interface AdminTripPublicDetails {
  title: string
  groom: string
  villa_name: string
  place: string
  meeting_point: string
  depart_at: string
  arrive_at: string
  leave_at: string
  home_at: string
  rsvp_deadline: string
}

export interface AdminTripPrivateDetails {
  address: string
  maps_url: string
  listing_url: string
  host_phone: string
  organiser_phone: string
  upi_id: string
  upi_name: string
}

export interface AdminTripDetailsPayload {
  publicDetails: AdminTripPublicDetails
  privateDetails: AdminTripPrivateDetails
  extraPublicFields: Record<string, unknown>
}

export interface AdminScheduleItem {
  id: string
  day: 1 | 2 | 3
  title: string
  subtitle: string
  startIso: string
  endIso: string | null
  location: string
  dressCode: string
  accent: AccentToken
  highlight: boolean
  icon: ScheduleIcon | ''
  sortOrder: number
}

export interface ScheduleWriteInput {
  day: 1 | 2 | 3
  title: string
  subtitle: string
  startIso: string
  endIso: string | null
  location: string
  dressCode: string
  accent: AccentToken
  highlight: boolean
  icon: ScheduleIcon | ''
  sortOrder: number
}

export interface UploadedCoverResult {
  path: string
  publicUrl: string
  luminance: number
  suggestedOverlay: number
  summaryLabel: string
}

export interface AdminPhoto {
  id: string
  guestId: string
  uploaderName: string
  path: string
  thumbPath: string
  url: string
  thumbUrl: string
  width: number
  height: number
  caption: string
  createdAt: string
}

interface GuestTableRow {
  id: string
  name: string
  nickname: string
  tagline: string
  initials: string
  role: GuestRole
  accent: AccentToken
  rsvp_status: RsvpStatus
  invite_code: string
  photo_path?: string | null
  created_at: string
}

interface ChargeTableRow {
  id: string
  guest_id: string
  title: string
  amount: number | string
  currency: string
  due_date: string | null
  status: ChargeStatus
  admin_note: string
  created_at: string
  guests?: { name: string } | { name: string }[] | null
}

interface ChargeBalanceViewRow {
  id: string
  guest_id: string
  title: string
  amount: number | string
  currency: string
  due_date: string | null
  status: ChargeStatus
  admin_note: string | null
  created_at: string
  confirmed_amount: number | string | null
  pending_amount: number | string | null
}

interface PaymentTableRow {
  id: string
  guest_id: string
  charge_id: string | null
  amount: number | string
  method: PaymentMethod
  reference: string | null
  note: string | null
  paid_on: string
  status: PaymentStatus
  admin_note: string | null
  created_at: string
  updated_at: string
  confirmed_at: string | null
  guests?: { name: string } | { name: string }[] | null
  charges?: { title: string } | { title: string }[] | null
}

interface PollTableRow {
  id: string
  question: string
  closes_at: string | null
  is_open: boolean
  created_at: string
}

interface PollOptionTableRow {
  id: string
  poll_id: string
  label: string
  sort_order: number
}

interface PollResultRow {
  poll_id: string
  option_id: string
  votes: number
}

interface ScheduleTableRow {
  id: string
  day: number
  title: string
  subtitle: string
  start_at: string
  end_at: string | null
  location: string
  dress_code: string | null
  accent: AccentToken
  highlight: boolean
  icon: string | null
  sort_order: number
}

interface PhotoTableRow {
  id: string
  guest_id: string
  path: string
  thumb_path: string
  width: number
  height: number
  caption: string
  created_at: string
  crew_public?: { name: string } | { name: string }[] | null
}

const ROLE_ORDER: Record<AdminGuest['role'], number> = {
  groom: 0,
  organiser: 1,
  crew: 2,
  guest: 3,
}

function mapGuestRow(row: GuestTableRow): AdminGuest {
  return {
    id: row.id,
    name: row.name,
    nickname: row.nickname ?? '',
    tagline: row.tagline ?? '',
    initials: row.initials ?? '',
    role: row.role,
    accent: row.accent,
    rsvp: row.rsvp_status,
    inviteCode: row.invite_code,
    photoPath: row.photo_path ?? null,
    createdAt: row.created_at,
  }
}

function extractGuestName(guests: ChargeTableRow['guests']): string {
  if (!guests) return 'Crew'
  if (Array.isArray(guests)) return guests[0]?.name ?? 'Crew'
  return guests.name ?? 'Crew'
}

function mapChargeRow(row: ChargeTableRow): AdminCharge {
  return {
    id: row.id,
    guestId: row.guest_id,
    guestName: extractGuestName(row.guests),
    title: row.title,
    amount: roundMoney(Number(row.amount ?? 0)),
    currency: row.currency || 'INR',
    dueDate: row.due_date ?? null,
    status: row.status,
    adminNote: row.admin_note ?? '',
    createdAt: row.created_at,
  }
}

function mapPaymentAdminRow(row: PaymentTableRow): AdminPayment {
  const guestName = Array.isArray(row.guests)
    ? row.guests[0]?.name
    : row.guests?.name
  const chargeTitle = Array.isArray(row.charges)
    ? row.charges[0]?.title
    : row.charges?.title

  return {
    id: row.id,
    guestId: row.guest_id,
    guestName: guestName || 'Guest',
    chargeId: row.charge_id ?? null,
    chargeTitle: chargeTitle ?? null,
    amount: roundMoney(Number(row.amount ?? 0)),
    method: row.method,
    reference: row.reference ?? '',
    note: row.note ?? '',
    paidOn: row.paid_on,
    status: row.status,
    adminNote: row.admin_note ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    confirmedAt: row.confirmed_at ?? null,
  }
}

function mapScheduleRow(row: ScheduleTableRow): AdminScheduleItem {
  return {
    id: row.id,
    day: (row.day === 2 ? 2 : row.day === 3 ? 3 : 1) as 1 | 2 | 3,
    title: row.title,
    subtitle: row.subtitle ?? '',
    startIso: row.start_at,
    endIso: row.end_at ?? null,
    location: row.location ?? '',
    dressCode: row.dress_code ?? '',
    accent: row.accent ?? 'cyan',
    highlight: Boolean(row.highlight),
    icon: (row.icon as ScheduleIcon | null) ?? '',
    sortOrder: Number(row.sort_order ?? 0),
  }
}

function mapPhotoRow(row: PhotoTableRow): AdminPhoto {
  const client = requireSupabase()
  const { data: fullData } = client.storage
    .from('moments')
    .getPublicUrl(row.path)
  const { data: thumbData } = client.storage
    .from('moments')
    .getPublicUrl(row.thumb_path)

  const uploaderName = Array.isArray(row.crew_public)
    ? row.crew_public[0]?.name
    : row.crew_public?.name

  return {
    id: row.id,
    guestId: row.guest_id,
    uploaderName: uploaderName || 'Crew',
    path: row.path,
    thumbPath: row.thumb_path,
    url: fullData.publicUrl,
    thumbUrl: thumbData.publicUrl,
    width: row.width,
    height: row.height,
    caption: row.caption ?? '',
    createdAt: row.created_at,
  }
}

function pickString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback
}

function cleanPlaceholder(value: string): string {
  return isPlaceholder(value) ? '' : value
}

function sortAdminGuests(list: AdminGuest[]): AdminGuest[] {
  return [...list].sort((a, b) => {
    const roleDiff = ROLE_ORDER[a.role] - ROLE_ORDER[b.role]
    if (roleDiff !== 0) return roleDiff
    return a.name.localeCompare(b.name)
  })
}

/**
 * Generates an 8-character invite code from INVITE_CODE_ALPHABET
 * using rejection sampling over crypto.getRandomValues().
 */
export function generateInviteCode(length = 8): string {
  const alphabet = INVITE_CODE_ALPHABET
  const limit = 256 - (256 % alphabet.length)
  const chars: string[] = []
  const buf = new Uint8Array(length * 2)

  while (chars.length < length) {
    crypto.getRandomValues(buf)
    for (let i = 0; i < buf.length && chars.length < length; i++) {
      const byte = buf[i]
      if (byte < limit) {
        chars.push(alphabet[byte % alphabet.length])
      }
    }
  }
  return chars.join('')
}

function isUniqueViolation(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false
  const code = 'code' in err ? String((err as { code: unknown }).code) : ''
  const msg =
    'message' in err ? String((err as { message: unknown }).message) : ''
  return code === '23505' || msg.toLowerCase().includes('duplicate key')
}

export const adminRepo = {
  async checkSession(): Promise<{ email: string | null; isAdmin: boolean }> {
    const client = requireSupabase()
    const { data: sessionData, error: sessionErr } =
      await client.auth.getSession()
    if (sessionErr || !sessionData.session) {
      return { email: null, isAdmin: false }
    }
    const { data: isAdmin, error: adminErr } = await client.rpc('is_admin')
    if (adminErr || isAdmin !== true) {
      return {
        email: sessionData.session.user.email ?? null,
        isAdmin: false,
      }
    }
    return {
      email: sessionData.session.user.email ?? null,
      isAdmin: true,
    }
  },

  async signIn(
    email: string,
    password: string,
  ): Promise<{ email: string | null }> {
    const client = requireSupabase()
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (error || !data.session) {
      throw new RepoError('unknown', error?.message || 'Invalid credentials.')
    }

    const { data: isAdmin, error: adminErr } = await client.rpc('is_admin')
    if (adminErr || isAdmin !== true) {
      await client.auth.signOut({ scope: 'local' })
      throw new RepoError('unknown', 'Not authorized')
    }

    return { email: data.user?.email ?? email.trim() }
  },

  async signOut(): Promise<void> {
    const client = requireSupabase()
    const { error } = await client.auth.signOut()
    if (error) {
      await client.auth.signOut({ scope: 'local' })
    }
  },

  async listGuestsAdmin(): Promise<AdminGuest[]> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('guests')
      .select('*')
      .order('created_at', { ascending: true })

    if (error) {
      throw mapRpcError(error, 'Unable to load guests.')
    }
    return sortAdminGuests(((data ?? []) as GuestTableRow[]).map(mapGuestRow))
  },

  async addGuest(input: GuestWriteInput): Promise<AdminGuest> {
    const client = requireSupabase()
    const name = input.name.trim()
    if (!name) {
      throw new RepoError('unknown', 'Guest name is required.')
    }

    const derivedInitials =
      input.initials.trim().toUpperCase() ||
      name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('')

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateInviteCode(8)
      const { data, error } = await client
        .from('guests')
        .insert({
          name,
          nickname: input.nickname.trim(),
          tagline: input.tagline.trim(),
          initials: derivedInitials,
          role: input.role,
          accent: input.accent,
          rsvp_status: input.rsvp ?? 'pending',
          invite_code: code,
        })
        .select('*')
        .single()

      if (!error && data) {
        return mapGuestRow(data as GuestTableRow)
      }
      if (isUniqueViolation(error) && attempt < 4) {
        continue
      }
      throw mapRpcError(error, 'Unable to add guest.')
    }
    throw new RepoError('unknown', 'Unable to generate a unique invite code.')
  },

  async updateGuest(
    id: string,
    input: Partial<GuestWriteInput>,
  ): Promise<AdminGuest> {
    const client = requireSupabase()
    const payload: Record<string, unknown> = {}
    if (input.name !== undefined) payload.name = input.name.trim()
    if (input.nickname !== undefined) payload.nickname = input.nickname.trim()
    if (input.tagline !== undefined) payload.tagline = input.tagline.trim()
    if (input.initials !== undefined) {
      payload.initials = input.initials.trim().toUpperCase()
    }
    if (input.role !== undefined) payload.role = input.role
    if (input.accent !== undefined) payload.accent = input.accent
    if (input.rsvp !== undefined) payload.rsvp_status = input.rsvp

    const { data, error } = await client
      .from('guests')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single()

    if (error || !data) {
      throw mapRpcError(error, 'Unable to update guest.')
    }
    return mapGuestRow(data as GuestTableRow)
  },

  async deleteGuest(id: string): Promise<void> {
    const client = requireSupabase()
    const { error } = await client.from('guests').delete().eq('id', id)
    if (error) {
      throw mapRpcError(error, 'Unable to delete guest.')
    }
  },

  async regenerateCode(guestId: string): Promise<AdminGuest> {
    const client = requireSupabase()
    for (let attempt = 0; attempt < 5; attempt++) {
      const nextCode = generateInviteCode(8)
      const { data, error } = await client
        .from('guests')
        .update({ invite_code: nextCode })
        .eq('id', guestId)
        .select('*')
        .single()

      if (!error && data) {
        return mapGuestRow(data as GuestTableRow)
      }
      if (isUniqueViolation(error) && attempt < 4) {
        continue
      }
      throw mapRpcError(error, 'Unable to regenerate invite code.')
    }
    throw new RepoError('unknown', 'Could not generate a unique invite code.')
  },

  async setRsvp(guestId: string, rsvp: RsvpStatus): Promise<AdminGuest> {
    return this.updateGuest(guestId, { rsvp })
  },

  async uploadGuestPhotoAdmin(
    guestId: string,
    file: File,
    previousPath?: string | null,
  ): Promise<AdminGuest> {
    const client = requireSupabase()
    const processed = await processCoverFile(file, {
      maxEdge: 512,
      square: true,
    })
    const ext = processed.mimeType === 'image/webp' ? 'webp' : 'jpg'
    const unique =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const path = `crew/${guestId}-${unique}.${ext}`

    const { error: uploadErr } = await client.storage
      .from('covers')
      .upload(path, processed.blob, {
        contentType: processed.mimeType,
        cacheControl: '31536000',
        upsert: false,
      })

    if (uploadErr) {
      throw mapRpcError(uploadErr, 'Unable to upload guest photo.')
    }

    const { data, error: dbErr } = await client
      .from('guests')
      .update({ photo_path: path })
      .eq('id', guestId)
      .select('*')
      .single()

    if (dbErr || !data) {
      await client.storage.from('covers').remove([path])
      throw mapRpcError(dbErr, 'Unable to save guest photo.')
    }

    const prev = previousPath?.trim()
    if (prev && prev !== path && prev.startsWith('crew/')) {
      try {
        await client.storage.from('covers').remove([prev])
      } catch {
        // Ignore cleanup failure for missing previous asset
      }
    }

    return mapGuestRow(data as GuestTableRow)
  },

  async removeGuestPhotoAdmin(
    guestId: string,
    previousPath?: string | null,
  ): Promise<AdminGuest> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('guests')
      .update({ photo_path: null })
      .eq('id', guestId)
      .select('*')
      .single()

    if (error || !data) {
      throw mapRpcError(error, 'Unable to remove guest photo.')
    }

    const prev = previousPath?.trim()
    if (prev && prev.startsWith('crew/')) {
      try {
        await client.storage.from('covers').remove([prev])
      } catch {
        // Ignore cleanup failure
      }
    }

    return mapGuestRow(data as GuestTableRow)
  },

  async listChargesAdmin(): Promise<AdminCharge[]> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('charges')
      .select(
        'id, guest_id, title, amount, currency, due_date, status, admin_note, created_at, guests(name)',
      )
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true })

    if (error) {
      throw mapRpcError(error, 'Unable to load charges.')
    }
    return ((data ?? []) as ChargeTableRow[]).map(mapChargeRow)
  },

  async listChargeBalancesAdmin(
    guestNamesById?: Map<string, string>,
  ): Promise<AdminChargeBalance[]> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('charge_balances')
      .select(
        'id, guest_id, title, amount, currency, due_date, status, admin_note, created_at, confirmed_amount, pending_amount',
      )
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true })

    if (error) {
      throw mapRpcError(error, 'Unable to load charge balances.')
    }

    return ((data ?? []) as ChargeBalanceViewRow[]).map((row) => {
      const base = computeChargeBalance(
        {
          id: row.id,
          guestId: row.guest_id,
          title: row.title,
          amount: Number(row.amount ?? 0),
          currency: row.currency || 'INR',
          dueDate: row.due_date ?? null,
          status: row.status,
          adminNote: row.admin_note || undefined,
        },
        Number(row.confirmed_amount ?? 0),
        Number(row.pending_amount ?? 0),
      )
      return {
        ...base,
        adminNote: row.admin_note ?? '',
        guestName: guestNamesById?.get(row.guest_id) || 'Guest',
        createdAt: row.created_at,
      }
    })
  },

  async listPaymentsAdmin(): Promise<AdminPayment[]> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('payments')
      .select(
        'id, guest_id, charge_id, amount, method, reference, note, paid_on, status, admin_note, created_at, updated_at, confirmed_at, guests(name), charges(title)',
      )
      .order('created_at', { ascending: false })

    if (error) {
      throw mapRpcError(error, 'Unable to load payments.')
    }
    return ((data ?? []) as PaymentTableRow[]).map(mapPaymentAdminRow)
  },

  async confirmPaymentAdmin(paymentId: string): Promise<AdminPayment> {
    const client = requireSupabase()
    const now = new Date().toISOString()
    const { data, error } = await client
      .from('payments')
      .update({
        status: 'confirmed',
        confirmed_at: now,
      })
      .eq('id', paymentId)
      .select(
        'id, guest_id, charge_id, amount, method, reference, note, paid_on, status, admin_note, created_at, updated_at, confirmed_at, guests(name), charges(title)',
      )
      .single()

    if (error || !data) {
      throw mapRpcError(error, 'Unable to confirm payment.')
    }
    return mapPaymentAdminRow(data as PaymentTableRow)
  },

  async confirmPaymentsBulkAdmin(paymentIds: string[]): Promise<void> {
    const client = requireSupabase()
    if (paymentIds.length === 0) return
    const now = new Date().toISOString()
    const { error } = await client
      .from('payments')
      .update({
        status: 'confirmed',
        confirmed_at: now,
      })
      .in('id', paymentIds)

    if (error) {
      throw mapRpcError(error, 'Unable to bulk confirm payments.')
    }
  },

  async adjustAndConfirmPaymentAdmin(
    paymentId: string,
    newAmount: number,
    originalAmount: number,
    existingAdminNote = '',
  ): Promise<AdminPayment> {
    const client = requireSupabase()
    const cleanNew = roundMoney(newAmount)
    if (!Number.isFinite(cleanNew) || cleanNew <= 0 || cleanNew > 1000000) {
      throw new RepoError(
        'bad_amount',
        'Adjusted amount must be between Rs 0.01 and Rs 10,00,000.',
      )
    }
    const auditLine = `Adjusted from ${formatMoney(originalAmount)} to ${formatMoney(cleanNew)}`
    const combinedNote = existingAdminNote.trim()
      ? `${existingAdminNote.trim()} · ${auditLine}`
      : auditLine

    const { data, error } = await client
      .from('payments')
      .update({
        amount: cleanNew,
        status: 'confirmed',
        admin_note: combinedNote,
        confirmed_at: new Date().toISOString(),
      })
      .eq('id', paymentId)
      .select(
        'id, guest_id, charge_id, amount, method, reference, note, paid_on, status, admin_note, created_at, updated_at, confirmed_at, guests(name), charges(title)',
      )
      .single()

    if (error || !data) {
      throw mapRpcError(error, 'Unable to adjust and confirm payment.')
    }
    return mapPaymentAdminRow(data as PaymentTableRow)
  },

  async rejectPaymentAdmin(
    paymentId: string,
    reason: string,
  ): Promise<AdminPayment> {
    const client = requireSupabase()
    const cleanReason = reason.trim()
    if (!cleanReason) {
      throw new RepoError('unknown', 'Please provide a rejection reason.')
    }
    const { data, error } = await client
      .from('payments')
      .update({
        status: 'rejected',
        admin_note: cleanReason,
      })
      .eq('id', paymentId)
      .select(
        'id, guest_id, charge_id, amount, method, reference, note, paid_on, status, admin_note, created_at, updated_at, confirmed_at, guests(name), charges(title)',
      )
      .single()

    if (error || !data) {
      throw mapRpcError(error, 'Unable to reject payment.')
    }
    return mapPaymentAdminRow(data as PaymentTableRow)
  },

  async addCashPaymentAdmin(
    input: AdminCashPaymentInput,
  ): Promise<AdminPayment> {
    const client = requireSupabase()
    const cleanAmount = roundMoney(input.amount)
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0 || cleanAmount > 1000000) {
      throw new RepoError(
        'bad_amount',
        'Enter an amount between Rs 0.01 and Rs 10,00,000.',
      )
    }
    const now = new Date().toISOString()
    const { data, error } = await client
      .from('payments')
      .insert({
        guest_id: input.guestId,
        charge_id: input.chargeId,
        amount: cleanAmount,
        method: input.method ?? 'cash',
        reference: (input.reference ?? '').trim().slice(0, 40),
        note: (input.note ?? '').trim(),
        paid_on: input.paidOn,
        status: 'confirmed',
        confirmed_at: now,
      })
      .select(
        'id, guest_id, charge_id, amount, method, reference, note, paid_on, status, admin_note, created_at, updated_at, confirmed_at, guests(name), charges(title)',
      )
      .single()

    if (error || !data) {
      throw mapRpcError(error, 'Unable to record payment.')
    }
    return mapPaymentAdminRow(data as PaymentTableRow)
  },

  async allocatePaymentToChargeAdmin(
    paymentId: string,
    chargeId: string | null,
  ): Promise<AdminPayment> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('payments')
      .update({ charge_id: chargeId })
      .eq('id', paymentId)
      .select(
        'id, guest_id, charge_id, amount, method, reference, note, paid_on, status, admin_note, created_at, updated_at, confirmed_at, guests(name), charges(title)',
      )
      .single()

    if (error || !data) {
      throw mapRpcError(error, 'Unable to allocate payment.')
    }
    return mapPaymentAdminRow(data as PaymentTableRow)
  },

  async addCharges(inputs: CreateChargeInput[]): Promise<AdminCharge[]> {
    const client = requireSupabase()
    if (inputs.length === 0) return []

    const rows = inputs.map((item) => ({
      guest_id: item.guestId,
      title: item.title.trim(),
      amount: Math.max(0, roundMoney(Number(item.amount) || 0)),
      currency: item.currency ?? 'INR',
      due_date: item.dueDate && item.dueDate.trim() ? item.dueDate.trim() : null,
      admin_note: (item.adminNote ?? '').trim(),
    }))

    const { data, error } = await client
      .from('charges')
      .insert(rows)
      .select(
        'id, guest_id, title, amount, currency, due_date, status, admin_note, created_at, guests(name)',
      )

    if (error) {
      throw mapRpcError(error, 'Unable to create charges.')
    }
    return ((data ?? []) as ChargeTableRow[]).map(mapChargeRow)
  },

  async updateCharge(
    id: string,
    patch: UpdateChargeInput,
  ): Promise<AdminCharge> {
    const client = requireSupabase()
    const payload: Record<string, unknown> = {}
    if (patch.title !== undefined) payload.title = patch.title.trim()
    if (patch.amount !== undefined) {
      payload.amount = Math.max(0, roundMoney(Number(patch.amount) || 0))
    }
    if (patch.dueDate !== undefined) {
      payload.due_date =
        patch.dueDate && patch.dueDate.trim() ? patch.dueDate.trim() : null
    }
    if (patch.adminNote !== undefined) {
      payload.admin_note = patch.adminNote.trim()
    }

    const { data, error } = await client
      .from('charges')
      .update(payload)
      .eq('id', id)
      .select(
        'id, guest_id, title, amount, currency, due_date, status, admin_note, created_at, guests(name)',
      )
      .single()

    if (error || !data) {
      throw mapRpcError(error, 'Unable to update charge.')
    }
    return mapChargeRow(data as ChargeTableRow)
  },

  async deleteCharge(id: string): Promise<void> {
    const client = requireSupabase()
    const { error } = await client.from('charges').delete().eq('id', id)
    if (error) {
      throw mapRpcError(error, 'Unable to delete charge.')
    }
  },

  async deleteChargesByTitle(title: string): Promise<void> {
    const client = requireSupabase()
    const { error } = await client
      .from('charges')
      .delete()
      .eq('title', title)
    if (error) {
      throw mapRpcError(error, 'Unable to delete charges.')
    }
  },

  async listPollsAdmin(): Promise<AdminPoll[]> {
    const client = requireSupabase()
    const [pollsRes, optionsRes, resultsRes] = await Promise.all([
      client
        .from('polls')
        .select('id, question, closes_at, is_open, created_at')
        .order('created_at', { ascending: false }),
      client
        .from('poll_options')
        .select('id, poll_id, label, sort_order')
        .order('sort_order', { ascending: true }),
      client.from('poll_results').select('poll_id, option_id, votes'),
    ])

    if (pollsRes.error) {
      throw mapRpcError(pollsRes.error, 'Unable to load polls.')
    }
    if (optionsRes.error) {
      throw mapRpcError(optionsRes.error, 'Unable to load poll options.')
    }
    if (resultsRes.error) {
      throw mapRpcError(resultsRes.error, 'Unable to load poll results.')
    }

    const voteCounts = new Map<string, number>()
    for (const r of (resultsRes.data ?? []) as PollResultRow[]) {
      voteCounts.set(r.option_id, Number(r.votes ?? 0))
    }

    const optionsByPoll = new Map<string, AdminPollOption[]>()
    for (const o of (optionsRes.data ?? []) as PollOptionTableRow[]) {
      const mapped: AdminPollOption = {
        id: o.id,
        pollId: o.poll_id,
        label: o.label,
        sortOrder: o.sort_order,
        votes: voteCounts.get(o.id) ?? 0,
      }
      const list = optionsByPoll.get(o.poll_id)
      if (list) list.push(mapped)
      else optionsByPoll.set(o.poll_id, [mapped])
    }

    return ((pollsRes.data ?? []) as PollTableRow[]).map((p) => {
      const options = optionsByPoll.get(p.id) ?? []
      const totalVotes = options.reduce((acc, opt) => acc + opt.votes, 0)
      return {
        id: p.id,
        question: p.question,
        closesAtIso: p.closes_at,
        isOpen: Boolean(p.is_open),
        createdAt: p.created_at,
        options,
        totalVotes,
      }
    })
  },

  async createPoll(input: PollWriteInput): Promise<AdminPoll> {
    const client = requireSupabase()
    const question = input.question.trim()
    const cleanOptions = input.options.map((o) => o.trim()).filter(Boolean)
    if (!question) {
      throw new RepoError('unknown', 'Poll question is required.')
    }
    if (cleanOptions.length < 2 || cleanOptions.length > 6) {
      throw new RepoError('unknown', 'Provide between 2 and 6 options.')
    }

    const { data: pollRow, error: pollErr } = await client
      .from('polls')
      .insert({
        question,
        closes_at: input.closesAtIso,
        is_open: true,
      })
      .select('id, question, closes_at, is_open, created_at')
      .single()

    if (pollErr || !pollRow) {
      throw mapRpcError(pollErr, 'Unable to create poll.')
    }

    const optionRows = cleanOptions.map((label, idx) => ({
      poll_id: pollRow.id,
      label,
      sort_order: idx + 1,
    }))

    const { data: insertedOpts, error: optErr } = await client
      .from('poll_options')
      .insert(optionRows)
      .select('id, poll_id, label, sort_order')
      .order('sort_order', { ascending: true })

    if (optErr || !insertedOpts) {
      await client.from('polls').delete().eq('id', pollRow.id)
      throw mapRpcError(optErr, 'Unable to save poll options.')
    }

    return {
      id: pollRow.id,
      question: pollRow.question,
      closesAtIso: pollRow.closes_at,
      isOpen: Boolean(pollRow.is_open),
      createdAt: pollRow.created_at,
      totalVotes: 0,
      options: (insertedOpts as PollOptionTableRow[]).map((o) => ({
        id: o.id,
        pollId: o.poll_id,
        label: o.label,
        sortOrder: o.sort_order,
        votes: 0,
      })),
    }
  },

  async setPollOpen(pollId: string, isOpen: boolean): Promise<void> {
    const client = requireSupabase()
    const { error } = await client
      .from('polls')
      .update({ is_open: isOpen })
      .eq('id', pollId)

    if (error) {
      throw mapRpcError(error, 'Unable to update poll status.')
    }
  },

  async updatePoll(pollId: string, input: PollWriteInput): Promise<AdminPoll> {
    const client = requireSupabase()
    const question = input.question.trim()
    const cleanOptions = input.options.map((o) => o.trim()).filter(Boolean)
    if (!question) {
      throw new RepoError('unknown', 'Poll question is required.')
    }
    if (cleanOptions.length < 2 || cleanOptions.length > 6) {
      throw new RepoError('unknown', 'Provide between 2 and 6 options.')
    }

    // Ensure no votes exist before editing question/options
    const { data: resultsData, error: resErr } = await client
      .from('poll_results')
      .select('votes')
      .eq('poll_id', pollId)

    if (resErr) {
      throw mapRpcError(resErr, 'Unable to verify poll votes.')
    }
    const existingVotes = ((resultsData ?? []) as Array<{ votes: number }>).reduce(
      (sum, r) => sum + Number(r.votes ?? 0),
      0,
    )
    if (existingVotes > 0) {
      throw new RepoError(
        'unknown',
        'Cannot edit question or options once votes have been cast.',
      )
    }

    const { data: pollRow, error: pollErr } = await client
      .from('polls')
      .update({
        question,
        closes_at: input.closesAtIso,
      })
      .eq('id', pollId)
      .select('id, question, closes_at, is_open, created_at')
      .single()

    if (pollErr || !pollRow) {
      throw mapRpcError(pollErr, 'Unable to update poll.')
    }

    const { error: delOptsErr } = await client
      .from('poll_options')
      .delete()
      .eq('poll_id', pollId)
    if (delOptsErr) {
      throw mapRpcError(delOptsErr, 'Unable to update poll options.')
    }

    const { data: insertedOpts, error: insOptsErr } = await client
      .from('poll_options')
      .insert(
        cleanOptions.map((label, idx) => ({
          poll_id: pollId,
          label,
          sort_order: idx + 1,
        })),
      )
      .select('id, poll_id, label, sort_order')
      .order('sort_order', { ascending: true })

    if (insOptsErr || !insertedOpts) {
      throw mapRpcError(insOptsErr, 'Unable to save poll options.')
    }

    return {
      id: pollRow.id,
      question: pollRow.question,
      closesAtIso: pollRow.closes_at,
      isOpen: Boolean(pollRow.is_open),
      createdAt: pollRow.created_at,
      totalVotes: 0,
      options: (insertedOpts as PollOptionTableRow[]).map((o) => ({
        id: o.id,
        pollId: o.poll_id,
        label: o.label,
        sortOrder: o.sort_order,
        votes: 0,
      })),
    }
  },

  async deletePoll(pollId: string): Promise<void> {
    const client = requireSupabase()
    const { error } = await client.from('polls').delete().eq('id', pollId)
    if (error) {
      throw mapRpcError(error, 'Unable to delete poll.')
    }
  },

  async getTripDetailsAdmin(): Promise<AdminTripDetailsPayload> {
    const client = requireSupabase()
    const [siteRes, memberRes] = await Promise.all([
      client
        .from('site_settings')
        .select('value')
        .eq('key', 'trip')
        .maybeSingle(),
      client
        .from('member_settings')
        .select('value')
        .eq('key', 'trip_private')
        .maybeSingle(),
    ])

    if (siteRes.error) {
      throw mapRpcError(siteRes.error, 'Unable to load public trip details.')
    }
    if (memberRes.error) {
      throw mapRpcError(
        memberRes.error,
        'Unable to load private trip details.',
      )
    }

    const siteVal =
      siteRes.data?.value && typeof siteRes.data.value === 'object'
        ? (siteRes.data.value as Record<string, unknown>)
        : {}
    const privVal =
      memberRes.data?.value && typeof memberRes.data.value === 'object'
        ? (memberRes.data.value as Record<string, unknown>)
        : {}

    const publicDetails: AdminTripPublicDetails = {
      title: pickString(siteVal.title, TRIP_DATA.title),
      groom: pickString(siteVal.groom, TRIP_DATA.groom),
      villa_name: pickString(siteVal.villa_name, TRIP_DATA.villaName),
      place: pickString(siteVal.place, TRIP_DATA.place),
      meeting_point: pickString(siteVal.meeting_point, TRIP_DATA.meetingPoint),
      depart_at: pickString(siteVal.depart_at, TRIP_DATA.departIso),
      arrive_at: pickString(siteVal.arrive_at, TRIP_DATA.arriveIso),
      leave_at: pickString(siteVal.leave_at, TRIP_DATA.leaveIso),
      home_at: pickString(siteVal.home_at, TRIP_DATA.homeIso),
      rsvp_deadline: pickString(
        siteVal.rsvp_deadline,
        TRIP_DATA.rsvpDeadlineIso,
      ),
    }

    const knownKeys = new Set(Object.keys(publicDetails))
    const extraPublicFields: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(siteVal)) {
      if (!knownKeys.has(k)) {
        extraPublicFields[k] = v
      }
    }

    const privateDetails: AdminTripPrivateDetails = {
      address: pickString(
        privVal.address,
        cleanPlaceholder(TRIP_DATA.address),
      ),
      maps_url: pickString(
        privVal.maps_url,
        cleanPlaceholder(TRIP_DATA.mapsUrl),
      ),
      listing_url: pickString(
        privVal.listing_url,
        cleanPlaceholder(TRIP_DATA.listingUrl),
      ),
      host_phone: pickString(
        privVal.host_phone,
        cleanPlaceholder(TRIP_DATA.hostPhone),
      ),
      organiser_phone: pickString(
        privVal.organiser_phone,
        cleanPlaceholder(TRIP_DATA.organiserPhone),
      ),
      upi_id: pickString(privVal.upi_id, cleanPlaceholder(TRIP_DATA.upiId)),
      upi_name: pickString(privVal.upi_name, cleanPlaceholder(TRIP_DATA.upiName)),
    }

    return { publicDetails, privateDetails, extraPublicFields }
  },

  async saveTripPublicDetails(
    details: AdminTripPublicDetails,
    extraPublicFields: Record<string, unknown> = {},
  ): Promise<void> {
    const client = requireSupabase()
    const { error } = await client.from('site_settings').upsert(
      {
        key: 'trip',
        value: {
          ...extraPublicFields,
          ...details,
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    )

    if (error) {
      throw mapRpcError(error, 'Unable to save public trip details.')
    }
  },

  async saveTripPrivateDetails(
    details: AdminTripPrivateDetails,
  ): Promise<void> {
    const client = requireSupabase()
    const { error } = await client.from('member_settings').upsert(
      {
        key: 'trip_private',
        value: details,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    )

    if (error) {
      throw mapRpcError(error, 'Unable to save private trip details.')
    }
  },

  async listScheduleAdmin(): Promise<AdminScheduleItem[]> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('schedule_items')
      .select(
        'id, day, title, subtitle, start_at, end_at, location, dress_code, accent, highlight, icon, sort_order',
      )
      .order('day', { ascending: true })
      .order('sort_order', { ascending: true })
      .order('start_at', { ascending: true })

    if (error) {
      throw mapRpcError(error, 'Unable to load schedule items.')
    }
    return ((data ?? []) as ScheduleTableRow[]).map(mapScheduleRow)
  },

  async addScheduleItem(
    input: ScheduleWriteInput,
  ): Promise<AdminScheduleItem> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('schedule_items')
      .insert({
        day: input.day,
        title: input.title.trim(),
        subtitle: input.subtitle.trim(),
        start_at: input.startIso,
        end_at: input.endIso,
        location: input.location.trim(),
        dress_code: input.dressCode.trim() || null,
        accent: input.accent,
        highlight: input.highlight,
        icon: input.icon || null,
        sort_order: input.sortOrder,
      })
      .select(
        'id, day, title, subtitle, start_at, end_at, location, dress_code, accent, highlight, icon, sort_order',
      )
      .single()

    if (error || !data) {
      throw mapRpcError(error, 'Unable to add schedule item.')
    }
    return mapScheduleRow(data as ScheduleTableRow)
  },

  async updateScheduleItem(
    id: string,
    input: Partial<ScheduleWriteInput>,
  ): Promise<AdminScheduleItem> {
    const client = requireSupabase()
    const payload: Record<string, unknown> = {}
    if (input.day !== undefined) payload.day = input.day
    if (input.title !== undefined) payload.title = input.title.trim()
    if (input.subtitle !== undefined) payload.subtitle = input.subtitle.trim()
    if (input.startIso !== undefined) payload.start_at = input.startIso
    if (input.endIso !== undefined) payload.end_at = input.endIso
    if (input.location !== undefined) payload.location = input.location.trim()
    if (input.dressCode !== undefined) {
      payload.dress_code = input.dressCode.trim() || null
    }
    if (input.accent !== undefined) payload.accent = input.accent
    if (input.highlight !== undefined) payload.highlight = input.highlight
    if (input.icon !== undefined) payload.icon = input.icon || null
    if (input.sortOrder !== undefined) payload.sort_order = input.sortOrder

    const { data, error } = await client
      .from('schedule_items')
      .update(payload)
      .eq('id', id)
      .select(
        'id, day, title, subtitle, start_at, end_at, location, dress_code, accent, highlight, icon, sort_order',
      )
      .single()

    if (error || !data) {
      throw mapRpcError(error, 'Unable to update schedule item.')
    }
    return mapScheduleRow(data as ScheduleTableRow)
  },

  async deleteScheduleItem(id: string): Promise<void> {
    const client = requireSupabase()
    const { error } = await client.from('schedule_items').delete().eq('id', id)
    if (error) {
      throw mapRpcError(error, 'Unable to delete schedule item.')
    }
  },

  async reorderScheduleDay(orderedIds: string[]): Promise<void> {
    const client = requireSupabase()
    const updates = orderedIds.map((id, idx) =>
      client
        .from('schedule_items')
        .update({ sort_order: idx + 1 })
        .eq('id', id),
    )
    const results = await Promise.all(updates)
    const failed = results.find((r) => r.error)
    if (failed?.error) {
      throw mapRpcError(failed.error, 'Unable to reorder schedule items.')
    }
  },

  async loadDefaultSchedule(): Promise<AdminScheduleItem[]> {
    const client = requireSupabase()
    const { data: existing, error: checkErr } = await client
      .from('schedule_items')
      .select('id')
      .limit(1)

    if (checkErr) {
      throw mapRpcError(checkErr, 'Unable to check existing schedule.')
    }
    if (existing && existing.length > 0) {
      throw new RepoError(
        'unknown',
        'Schedule already has items. Clear them first to load defaults.',
      )
    }

    const rows = SCHEDULE_ITEMS.map((item, idx) => ({
      day: item.day,
      title: item.title,
      subtitle: item.subtitle,
      start_at: item.startIso,
      end_at: item.endIso ?? null,
      location: item.location,
      dress_code: item.dressCode ?? null,
      accent: item.accent,
      highlight: Boolean(item.highlight),
      icon: item.icon ?? null,
      sort_order: idx + 1,
    }))

    const { data, error } = await client
      .from('schedule_items')
      .insert(rows)
      .select(
        'id, day, title, subtitle, start_at, end_at, location, dress_code, accent, highlight, icon, sort_order',
      )
      .order('day', { ascending: true })
      .order('sort_order', { ascending: true })

    if (error) {
      throw mapRpcError(error, 'Unable to insert default schedule items.')
    }
    return ((data ?? []) as ScheduleTableRow[]).map(mapScheduleRow)
  },

  async listPhotosAdmin(): Promise<AdminPhoto[]> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('photos')
      .select(
        'id, guest_id, path, thumb_path, width, height, caption, created_at, crew_public(name)',
      )
      .order('created_at', { ascending: false })

    if (error) {
      throw mapRpcError(error, 'Unable to load photos.')
    }
    return ((data ?? []) as PhotoTableRow[]).map(mapPhotoRow)
  },

  async deletePhotoAdmin(
    photo: Pick<AdminPhoto, 'id' | 'path' | 'thumbPath'>,
  ): Promise<void> {
    const client = requireSupabase()
    const { error: delErr } = await client
      .from('photos')
      .delete()
      .eq('id', photo.id)

    if (delErr) {
      throw mapRpcError(delErr, 'Unable to delete photo.')
    }

    const paths = [photo.path, photo.thumbPath].filter(Boolean)
    if (paths.length > 0) {
      await client.storage.from('moments').remove(paths)
    }
  },

  async getSiteConfigAdmin(): Promise<SiteConfig> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('site_settings')
      .select('key, value')
      .in('key', ['appearance', 'texts', 'layout'])

    if (error) {
      throw mapRpcError(error, 'Unable to load site configuration.')
    }

    const byKey = new Map<string, unknown>()
    for (const row of (data ?? []) as Array<{ key: string; value: unknown }>) {
      byKey.set(row.key, row.value)
    }

    return {
      appearance: byKey.has('appearance')
        ? normalizeAppearance(byKey.get('appearance'))
        : DEFAULT_SITE_CONFIG.appearance,
      texts: byKey.has('texts')
        ? normalizeTexts(byKey.get('texts'))
        : DEFAULT_SITE_CONFIG.texts,
      layout: byKey.has('layout')
        ? normalizeLayout(byKey.get('layout'))
        : DEFAULT_SITE_CONFIG.layout,
    }
  },

  async saveAppearanceSettings(
    appearance: AppearanceSettings,
  ): Promise<void> {
    const client = requireSupabase()
    const { error } = await client.from('site_settings').upsert(
      {
        key: 'appearance',
        value: appearance,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    )
    if (error) {
      throw mapRpcError(error, 'Unable to save appearance settings.')
    }
  },

  async saveTextOverrides(texts: TextOverrides): Promise<void> {
    const client = requireSupabase()
    const cleaned = normalizeTexts(texts)
    const { error } = await client.from('site_settings').upsert(
      {
        key: 'texts',
        value: cleaned,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    )
    if (error) {
      throw mapRpcError(error, 'Unable to save text overrides.')
    }
  },

  async saveLayoutSettings(layout: LayoutSettings): Promise<void> {
    const client = requireSupabase()
    const { error } = await client.from('site_settings').upsert(
      {
        key: 'layout',
        value: layout,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    )
    if (error) {
      throw mapRpcError(error, 'Unable to save layout settings.')
    }
  },

  async uploadCoverAsset(
    slot: string,
    file: File,
    kind: 'poster' | 'cover',
  ): Promise<UploadedCoverResult> {
    const client = requireSupabase()
    const processed =
      kind === 'poster'
        ? await processPosterFile(file)
        : await processCoverFile(file)
    const ext = processed.mimeType === 'image/webp' ? 'webp' : 'jpg'
    const unique =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const path = `site/${slot}/${unique}.${ext}`

    const { error } = await client.storage
      .from('covers')
      .upload(path, processed.blob, {
        contentType: processed.mimeType,
        cacheControl: '31536000',
        upsert: false,
      })

    if (error) {
      throw mapRpcError(error, 'Unable to upload cover image.')
    }

    const { data: pubData } = client.storage.from('covers').getPublicUrl(path)
    return {
      path,
      publicUrl: pubData.publicUrl,
      luminance: processed.luminance,
      suggestedOverlay: processed.suggestedOverlay,
      summaryLabel: processed.summaryLabel,
    }
  },

  async deleteCoverAssets(paths: string[]): Promise<void> {
    const clean = paths.map((p) => p.trim()).filter((p) => p.startsWith('site/'))
    if (clean.length === 0) return
    const client = requireSupabase()
    const { error } = await client.storage.from('covers').remove(clean)
    if (error) {
      throw mapRpcError(error, 'Unable to remove old cover file.')
    }
  },
}
