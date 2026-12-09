import { mapRpcError, RepoError } from '../lib/errors'
import { processCoverFile, processImageFile } from '../lib/image'
import { computeChargeBalance, roundMoney } from '../lib/money'
import {
  DEFAULT_SITE_CONFIG,
  normalizeAppearance,
  normalizeLayout,
  normalizeTexts,
} from '../lib/siteConfig'
import { requireSupabase } from '../lib/supabase'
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
  AccentToken,
  Charge,
  ChargeBalance,
  ChargeStatus,
  Guest,
  GuestRole,
  OfficialImage,
  Payment,
  PaymentAdjustKind,
  PaymentMethod,
  PaymentStatus,
  Photo,
  Poll,
  RsvpStatus,
  ScheduleIcon,
  ScheduleItem,
  SiteConfig,
  TripStaticData,
} from './types'

interface CrewPublicRow {
  id: string
  name: string
  nickname: string
  tagline: string
  initials: string
  role: GuestRole
  accent: AccentToken
  rsvp_status: RsvpStatus
  photo_path?: string | null
}

interface ScheduleItemRow {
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

interface ChargeRow {
  id: string
  guest_id: string
  title: string
  amount: number | string
  currency: string
  due_date: string | null
  status: ChargeStatus
  admin_note: string
}

interface ChargeBalanceRow extends ChargeRow {
  confirmed_amount: number | string | null
  pending_amount: number | string | null
}

interface PaymentRow {
  id: string
  batch_id: string | null
  guest_id: string
  charge_id: string | null
  amount: number | string
  method: PaymentMethod
  reference: string | null
  note: string | null
  paid_on: string
  status: PaymentStatus
  admin_note: string | null
  claimed_amount?: number | string | null
  adjust_kind?: PaymentAdjustKind | null
  created_at: string
  updated_at: string
  confirmed_at: string | null
}

interface PollRow {
  id: string
  question: string
  closes_at: string | null
  is_open: boolean
  created_at: string
}

interface PollOptionRow {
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

interface PollVoteRow {
  poll_id: string
  option_id: string
}

interface PhotoRow {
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

const ROLE_ORDER: Record<Guest['role'], number> = {
  groom: 0,
  organiser: 1,
  crew: 2,
  guest: 3,
}

function mapGuestRow(row: CrewPublicRow): Guest {
  return {
    id: row.id,
    name: row.name,
    nickname: row.nickname ?? '',
    tagline: row.tagline ?? '',
    initials: row.initials ?? '',
    role: row.role,
    rsvp: row.rsvp_status,
    accent: row.accent,
    photoPath: row.photo_path ?? null,
  }
}

function mapScheduleRow(row: ScheduleItemRow): ScheduleItem {
  return {
    id: row.id,
    day: (row.day === 2 ? 2 : row.day === 3 ? 3 : 1) as 1 | 2 | 3,
    title: row.title,
    subtitle: row.subtitle ?? '',
    startIso: row.start_at,
    endIso: row.end_at ?? undefined,
    location: row.location ?? '',
    dressCode: row.dress_code ?? undefined,
    accent: row.accent ?? 'cyan',
    highlight: Boolean(row.highlight),
    icon: (row.icon as ScheduleIcon | null) ?? undefined,
  }
}

function mapChargeRow(row: ChargeRow): Charge {
  return {
    id: row.id,
    guestId: row.guest_id,
    title: row.title,
    amount: roundMoney(Number(row.amount ?? 0)),
    currency: row.currency || 'INR',
    dueDate: row.due_date ?? null,
    status: row.status,
    adminNote: row.admin_note || undefined,
  }
}

function mapChargeBalanceRow(row: ChargeBalanceRow): ChargeBalance {
  return computeChargeBalance(
    mapChargeRow(row),
    Number(row.confirmed_amount ?? 0),
    Number(row.pending_amount ?? 0),
  )
}

function mapPaymentRow(row: PaymentRow): Payment {
  return {
    id: row.id,
    batchId: row.batch_id || row.id,
    guestId: row.guest_id,
    chargeId: row.charge_id ?? null,
    amount: roundMoney(Number(row.amount ?? 0)),
    method: row.method,
    reference: row.reference ?? '',
    note: row.note ?? '',
    paidOn: row.paid_on,
    status: row.status,
    adminNote: row.admin_note ?? '',
    claimedAmount:
      row.claimed_amount !== null && row.claimed_amount !== undefined
        ? roundMoney(Number(row.claimed_amount))
        : null,
    adjustKind:
      row.adjust_kind === 'corrected' || row.adjust_kind === 'returned'
        ? row.adjust_kind
        : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    confirmedAt: row.confirmed_at ?? null,
  }
}

function extractUploaderName(
  crewPublic: PhotoRow['crew_public'],
): string | undefined {
  if (!crewPublic) return undefined
  if (Array.isArray(crewPublic)) {
    return crewPublic[0]?.name || undefined
  }
  return crewPublic.name || undefined
}

function mapPhotoRow(row: PhotoRow): Photo {
  const client = requireSupabase()
  const { data: fullData } = client.storage
    .from('moments')
    .getPublicUrl(row.path)
  const { data: thumbData } = client.storage
    .from('moments')
    .getPublicUrl(row.thumb_path)

  return {
    id: row.id,
    guestId: row.guest_id,
    uploaderName: extractUploaderName(row.crew_public),
    url: fullData.publicUrl,
    thumbUrl: thumbData.publicUrl,
    width: row.width,
    height: row.height,
    caption: row.caption ?? '',
    createdAt: row.created_at,
  }
}

function pickNonEmpty(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim()
  }
  return fallback
}

function pickPrivateValue(value: unknown): string {
  if (typeof value === 'string') {
    return value.trim()
  }
  return ''
}

async function ensureSession() {
  const client = requireSupabase()
  const { data, error } = await client.auth.getSession()
  if (error) {
    throw mapRpcError(error, 'Unable to verify session.')
  }
  if (data.session) {
    return data.session
  }
  const { data: anonData, error: anonError } =
    await client.auth.signInAnonymously()
  if (anonError || !anonData.session) {
    throw mapRpcError(
      anonError,
      'Could not start session. Please try again.',
    )
  }
  return anonData.session
}

class SupabaseTripRepo implements TripRepo {
  async restoreSession(): Promise<Guest | null> {
    const client = requireSupabase()
    const { data: sessionData, error: sessionErr } =
      await client.auth.getSession()
    if (sessionErr || !sessionData.session) {
      return null
    }
    const { data, error } = await client.rpc('get_me')
    if (error || !data) {
      return null
    }
    return mapGuestRow(data as CrewPublicRow)
  }

  async logout(): Promise<void> {
    const client = requireSupabase()
    const { error } = await client.auth.signOut()
    if (error) {
      throw mapRpcError(error, 'Could not sign out.')
    }
  }

  async getGuests(): Promise<Guest[]> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('crew_public')
      .select(
        'id, name, nickname, tagline, initials, role, accent, rsvp_status, photo_path',
      )
      .order('name', { ascending: true })

    if (error) {
      throw mapRpcError(error, 'Unable to load the crew list.')
    }

    const mapped = ((data ?? []) as CrewPublicRow[]).map(mapGuestRow)
    return mapped.sort((a, b) => {
      const roleDiff = ROLE_ORDER[a.role] - ROLE_ORDER[b.role]
      if (roleDiff !== 0) return roleDiff
      return a.name.localeCompare(b.name)
    })
  }

  async loginWithCode(code: string): Promise<Guest | null> {
    const client = requireSupabase()
    await ensureSession()
    const { data, error } = await client.rpc('claim_guest', {
      p_code: code,
    })
    if (error) {
      throw mapRpcError(error, 'Unable to verify invite code.')
    }
    if (!data) {
      return null
    }
    return mapGuestRow(data as CrewPublicRow)
  }

  async updateGuestRsvp(_guestId: string, rsvp: RsvpStatus): Promise<Guest[]> {
    if (rsvp !== 'in' && rsvp !== 'out') {
      throw new RepoError('unknown', 'Invalid RSVP status.')
    }
    const client = requireSupabase()
    const { error } = await client.rpc('set_rsvp', { p_status: rsvp })
    if (error) {
      throw mapRpcError(error, 'Unable to update your RSVP.')
    }
    return this.getGuests()
  }

  async getTripSettings(isLoggedIn = false): Promise<TripStaticData> {
    const client = requireSupabase()
    const base: TripStaticData = isLoggedIn
      ? { ...TRIP_DATA }
      : stripPrivateTripFields(TRIP_DATA)

    const { data: siteRow, error: siteError } = await client
      .from('site_settings')
      .select('value')
      .eq('key', 'trip')
      .maybeSingle()

    if (siteError) {
      throw mapRpcError(siteError, 'Unable to load trip settings.')
    }

    const tripVal =
      siteRow?.value && typeof siteRow.value === 'object'
        ? (siteRow.value as Record<string, unknown>)
        : null

    if (tripVal) {
      base.title = pickNonEmpty(tripVal.title, base.title)
      base.groom = pickNonEmpty(tripVal.groom, base.groom)
      base.villaName = pickNonEmpty(tripVal.villa_name, base.villaName)
      base.place = pickNonEmpty(tripVal.place, base.place)
      base.meetingPoint = pickNonEmpty(tripVal.meeting_point, base.meetingPoint)
      base.departIso = pickNonEmpty(tripVal.depart_at, base.departIso)
      base.arriveIso = pickNonEmpty(tripVal.arrive_at, base.arriveIso)
      base.leaveIso = pickNonEmpty(tripVal.leave_at, base.leaveIso)
      base.homeIso = pickNonEmpty(tripVal.home_at, base.homeIso)
      base.rsvpDeadlineIso = pickNonEmpty(
        tripVal.rsvp_deadline,
        base.rsvpDeadlineIso,
      )
      if (typeof tripVal.crew_count === 'number' && tripVal.crew_count > 0) {
        base.crewCount = tripVal.crew_count
      }
    }

    if (isLoggedIn) {
      const { data: memberRow, error: memberError } = await client
        .from('member_settings')
        .select('value')
        .eq('key', 'trip_private')
        .maybeSingle()

      if (memberError) {
        throw mapRpcError(memberError, 'Unable to load private stay details.')
      }

      const privVal =
        memberRow?.value && typeof memberRow.value === 'object'
          ? (memberRow.value as Record<string, unknown>)
          : null

      if (privVal) {
        base.address = pickPrivateValue(privVal.address)
        base.mapsUrl = pickPrivateValue(privVal.maps_url)
        base.listingUrl = pickPrivateValue(privVal.listing_url)
        base.hostPhone = pickPrivateValue(privVal.host_phone)
        base.organiserPhone = pickPrivateValue(privVal.organiser_phone)
        base.upiId = pickPrivateValue(privVal.upi_id)
        base.upiName = pickPrivateValue(privVal.upi_name)
      }
    }

    return base
  }

  async getSiteConfig(): Promise<SiteConfig> {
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
  }

  async getSchedule(): Promise<ScheduleItem[]> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('schedule_items')
      .select(
        'id, day, title, subtitle, start_at, end_at, location, dress_code, accent, highlight, icon, sort_order',
      )
      .order('start_at', { ascending: true })
      .order('sort_order', { ascending: true })

    if (error) {
      throw mapRpcError(error, 'Unable to load the schedule.')
    }

    const rows = (data ?? []) as ScheduleItemRow[]
    if (rows.length === 0) {
      return SCHEDULE_ITEMS.map((item) => ({ ...item }))
    }
    return rows.map(mapScheduleRow)
  }

  async getOfficialImages(): Promise<OfficialImage[]> {
    return OFFICIAL_IMAGES.map((img) => ({ ...img }))
  }

  async getCharges(guestId: string): Promise<Charge[]> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('charges')
      .select('id, guest_id, title, amount, currency, due_date, status, admin_note')
      .eq('guest_id', guestId)
      .order('due_date', { ascending: true })

    if (error) {
      throw mapRpcError(error, 'Unable to load your charges.')
    }

    return ((data ?? []) as ChargeRow[]).map(mapChargeRow)
  }

  async getChargeBalances(guestId: string): Promise<ChargeBalance[]> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('charge_balances')
      .select(
        'id, guest_id, title, amount, currency, due_date, status, admin_note, confirmed_amount, pending_amount',
      )
      .eq('guest_id', guestId)
      .order('due_date', { ascending: true })

    if (error) {
      throw mapRpcError(error, 'Unable to load your charges.')
    }

    return ((data ?? []) as ChargeBalanceRow[]).map(mapChargeBalanceRow)
  }

  async listPayments(guestId: string): Promise<Payment[]> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('payments')
      .select(
        'id, batch_id, guest_id, charge_id, amount, method, reference, note, paid_on, status, admin_note, claimed_amount, adjust_kind, created_at, updated_at, confirmed_at',
      )
      .eq('guest_id', guestId)
      .order('paid_on', { ascending: false })
      .order('created_at', { ascending: false })

    if (error) {
      throw mapRpcError(error, 'Unable to load payment history.')
    }

    return ((data ?? []) as PaymentRow[]).map(mapPaymentRow)
  }

  async submitPaymentAuto(
    input: SubmitPaymentAutoInput,
  ): Promise<Payment[]> {
    const client = requireSupabase()
    const { data, error } = await client.rpc('submit_payment_auto', {
      p_amount: roundMoney(input.amount),
      p_method: input.method,
      p_reference: (input.reference ?? '').trim().slice(0, 40),
      p_note: (input.note ?? '').trim().slice(0, 140),
      p_paid_on: input.paidOn,
      p_charge_id: input.chargeId ?? null,
    })

    if (error) {
      throw mapRpcError(error, 'Unable to record payment.')
    }

    if (Array.isArray(data)) {
      return (data as PaymentRow[]).map(mapPaymentRow)
    }
    if (data && typeof data === 'object' && 'id' in data) {
      return [mapPaymentRow(data as PaymentRow)]
    }
    return []
  }

  async updateMyPaymentBatch(
    input: UpdatePaymentBatchInput,
  ): Promise<Payment[]> {
    const client = requireSupabase()
    const { data, error } = await client.rpc('update_my_payment_batch', {
      p_batch_id: input.batchId,
      p_amount: roundMoney(input.amount),
      p_method: input.method,
      p_reference: (input.reference ?? '').trim().slice(0, 40),
      p_note: (input.note ?? '').trim().slice(0, 140),
      p_paid_on: input.paidOn,
      p_charge_id: input.chargeId ?? null,
    })

    if (error) {
      throw mapRpcError(error, 'Unable to update payment.')
    }

    if (Array.isArray(data)) {
      return (data as PaymentRow[]).map(mapPaymentRow)
    }
    if (data && typeof data === 'object' && 'id' in data) {
      return [mapPaymentRow(data as PaymentRow)]
    }
    return []
  }

  async deleteMyPaymentBatch(batchId: string): Promise<void> {
    const client = requireSupabase()
    const { error } = await client.rpc('delete_my_payment_batch', {
      p_batch_id: batchId,
    })
    if (error) {
      throw mapRpcError(error, 'Unable to delete payment.')
    }
  }

  async submitPayment(input: SubmitPaymentInput): Promise<Payment> {
    const client = requireSupabase()
    const { data, error } = await client.rpc('submit_payment', {
      p_charge_id: input.chargeId,
      p_amount: roundMoney(input.amount),
      p_method: input.method,
      p_reference: (input.reference ?? '').trim().slice(0, 40),
      p_note: (input.note ?? '').trim(),
      p_paid_on: input.paidOn,
    })

    if (error) {
      throw mapRpcError(error, 'Unable to record payment.')
    }

    if (data && typeof data === 'object' && 'id' in data) {
      return mapPaymentRow(data as PaymentRow)
    }

    if (typeof data === 'string') {
      const { data: row, error: fetchErr } = await client
        .from('payments')
        .select(
          'id, batch_id, guest_id, charge_id, amount, method, reference, note, paid_on, status, admin_note, claimed_amount, adjust_kind, created_at, updated_at, confirmed_at',
        )
        .eq('id', data)
        .single()
      if (!fetchErr && row) {
        return mapPaymentRow(row as PaymentRow)
      }
    }

    const { data: latest, error: latestErr } = await client
      .from('payments')
      .select(
        'id, batch_id, guest_id, charge_id, amount, method, reference, note, paid_on, status, admin_note, claimed_amount, adjust_kind, created_at, updated_at, confirmed_at',
      )
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    if (latestErr || !latest) {
      throw mapRpcError(latestErr, 'Payment recorded but unable to reload it.')
    }
    return mapPaymentRow(latest as PaymentRow)
  }

  async updateMyPayment(input: UpdatePaymentInput): Promise<Payment> {
    const client = requireSupabase()
    const { data, error } = await client.rpc('update_my_payment', {
      p_payment_id: input.paymentId,
      p_amount: roundMoney(input.amount),
      p_method: input.method,
      p_reference: (input.reference ?? '').trim().slice(0, 40),
      p_note: (input.note ?? '').trim(),
      p_paid_on: input.paidOn,
    })

    if (error) {
      throw mapRpcError(error, 'Unable to update payment.')
    }

    if (data && typeof data === 'object' && 'id' in data) {
      return mapPaymentRow(data as PaymentRow)
    }

    const { data: row, error: fetchErr } = await client
      .from('payments')
      .select(
        'id, batch_id, guest_id, charge_id, amount, method, reference, note, paid_on, status, admin_note, claimed_amount, adjust_kind, created_at, updated_at, confirmed_at',
      )
      .eq('id', input.paymentId)
      .single()

    if (fetchErr || !row) {
      throw mapRpcError(fetchErr, 'Unable to reload updated payment.')
    }
    return mapPaymentRow(row as PaymentRow)
  }

  async deleteMyPayment(paymentId: string): Promise<void> {
    const client = requireSupabase()
    const { error } = await client.rpc('delete_my_payment', {
      p_payment_id: paymentId,
    })
    if (error) {
      throw mapRpcError(error, 'Unable to delete payment.')
    }
  }

  async markChargePaid(chargeId: string): Promise<Charge[]> {
    const client = requireSupabase()
    const { error } = await client.rpc('mark_charge_paid', {
      p_charge_id: chargeId,
    })
    if (error) {
      throw mapRpcError(error, 'Unable to mark charge as paid.')
    }

    const { data, error: fetchError } = await client
      .from('charges')
      .select('id, guest_id, title, amount, currency, due_date, status, admin_note')
      .order('due_date', { ascending: true })

    if (fetchError) {
      throw mapRpcError(fetchError, 'Unable to refresh your charges.')
    }
    return ((data ?? []) as ChargeRow[]).map(mapChargeRow)
  }

  async getPolls(): Promise<Poll[]> {
    const client = requireSupabase()
    const { data: sessionData } = await client.auth.getSession()
    const hasSession = Boolean(sessionData.session)

    const [pollsRes, optionsRes, resultsRes, votesRes] = await Promise.all([
      client
        .from('polls')
        .select('id, question, closes_at, is_open, created_at')
        .order('created_at', { ascending: true }),
      client
        .from('poll_options')
        .select('id, poll_id, label, sort_order')
        .order('sort_order', { ascending: true }),
      client.from('poll_results').select('poll_id, option_id, votes'),
      hasSession
        ? client.from('poll_votes').select('poll_id, option_id')
        : Promise.resolve({ data: [] as PollVoteRow[], error: null }),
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

    const polls = (pollsRes.data ?? []) as PollRow[]
    const options = (optionsRes.data ?? []) as PollOptionRow[]
    const results = (resultsRes.data ?? []) as PollResultRow[]
    const myVotes = ((votesRes.error ? [] : votesRes.data) ?? []) as PollVoteRow[]

    const voteCounts = new Map<string, number>()
    for (const r of results) {
      voteCounts.set(r.option_id, Number(r.votes ?? 0))
    }

    const myVoteByPoll = new Map<string, string>()
    for (const v of myVotes) {
      myVoteByPoll.set(v.poll_id, v.option_id)
    }

    return polls.map((p) => ({
      id: p.id,
      question: p.question,
      closesAtIso: p.closes_at,
      isOpen: Boolean(p.is_open),
      options: options
        .filter((o) => o.poll_id === p.id)
        .map((o) => ({
          id: o.id,
          label: o.label,
          votes: voteCounts.get(o.id) ?? 0,
        })),
      myOptionId: myVoteByPoll.get(p.id) ?? null,
    }))
  }

  async castVote(pollId: string, optionId: string): Promise<Poll[]> {
    const client = requireSupabase()
    const { error } = await client.rpc('cast_vote', {
      p_poll_id: pollId,
      p_option_id: optionId,
    })
    if (error) {
      throw mapRpcError(error, 'Unable to submit your vote.')
    }
    return this.getPolls()
  }

  async listPhotos(): Promise<Photo[]> {
    const client = requireSupabase()
    const { data, error } = await client
      .from('photos')
      .select(
        'id, guest_id, path, thumb_path, width, height, caption, created_at, crew_public(name)',
      )
      .order('created_at', { ascending: false })

    if (error) {
      throw mapRpcError(error, 'Unable to load moments.')
    }
    return ((data ?? []) as PhotoRow[]).map(mapPhotoRow)
  }

  async uploadPhoto(input: UploadPhotoInput): Promise<Photo> {
    const client = requireSupabase()
    const processed = input.processed ?? (await processImageFile(input.file))
    const displayContentType = processed.displayBlob.type || processed.mimeType
    const thumbContentType = processed.thumbBlob.type || processed.mimeType
    const displayExt = displayContentType === 'image/webp' ? 'webp' : 'jpg'
    const thumbExt = thumbContentType === 'image/webp' ? 'webp' : 'jpg'
    const unique =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

    const path = `${input.guestId}/${unique}.${displayExt}`
    const thumbPath = `${input.guestId}/${unique}_t.${thumbExt}`

    input.onProgress?.(10)

    const { error: displayErr } = await client.storage
      .from('moments')
      .upload(path, processed.displayBlob, {
        contentType: displayContentType,
        cacheControl: '31536000',
        upsert: false,
      })

    if (displayErr) {
      throw mapRpcError(displayErr, 'Unable to upload photo.')
    }

    input.onProgress?.(55)

    const { error: thumbErr } = await client.storage
      .from('moments')
      .upload(thumbPath, processed.thumbBlob, {
        contentType: thumbContentType,
        cacheControl: '31536000',
        upsert: false,
      })

    if (thumbErr) {
      await client.storage.from('moments').remove([path])
      throw mapRpcError(thumbErr, 'Unable to upload photo thumbnail.')
    }

    input.onProgress?.(85)

    const { data, error: rpcErr } = await client.rpc('add_photo', {
      p_path: path,
      p_thumb_path: thumbPath,
      p_width: processed.width,
      p_height: processed.height,
      p_caption: (input.caption ?? '').trim(),
    })

    if (rpcErr || !data) {
      await client.storage.from('moments').remove([path, thumbPath])
      throw mapRpcError(rpcErr, 'Unable to save photo.')
    }

    input.onProgress?.(100)
    return mapPhotoRow(data as PhotoRow)
  }

  async deletePhoto(photoId: string, guestId: string): Promise<void> {
    const client = requireSupabase()
    const { data: deletedRow, error: delErr } = await client
      .from('photos')
      .delete()
      .eq('id', photoId)
      .eq('guest_id', guestId)
      .select('path, thumb_path')
      .maybeSingle()

    if (delErr) {
      throw mapRpcError(delErr, 'Unable to delete photo.')
    }

    if (!deletedRow) {
      throw new RepoError('unknown', 'You can only delete your own photos.')
    }

    const paths = [deletedRow.path, deletedRow.thumb_path].filter(
      (p): p is string => typeof p === 'string' && p.length > 0,
    )
    if (paths.length > 0) {
      await client.storage.from('moments').remove(paths)
    }
  }

  async setMyPhoto(
    guestId: string,
    file: File,
    previousPath?: string | null,
  ): Promise<string> {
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
      throw mapRpcError(uploadErr, 'Unable to upload profile photo.')
    }

    const { error: rpcErr } = await client.rpc('set_my_photo', {
      p_path: path,
    })

    if (rpcErr) {
      await client.storage.from('covers').remove([path])
      throw mapRpcError(rpcErr, 'Unable to save profile photo.')
    }

    const prev = previousPath?.trim()
    if (prev && prev !== path && prev.startsWith('crew/')) {
      try {
        await client.storage.from('covers').remove([prev])
      } catch {
        // Non-fatal if old file was already missing
      }
    }

    return path
  }
}

export const supabaseTripRepo: TripRepo = new SupabaseTripRepo()
