import { mapRpcError, RepoError } from '../lib/errors'
import { requireSupabase } from '../lib/supabase'
import { INVITE_CODE_ALPHABET } from './trip'
import type { AccentToken, ChargeStatus, RsvpStatus } from './types'

export interface AdminGuest {
  id: string
  name: string
  nickname: string
  tagline: string
  initials: string
  role: 'groom' | 'organiser' | 'crew'
  accent: AccentToken
  rsvp: RsvpStatus
  inviteCode: string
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

export interface GuestWriteInput {
  name: string
  nickname: string
  tagline: string
  initials: string
  role: 'groom' | 'organiser' | 'crew'
  accent: AccentToken
  rsvp?: RsvpStatus
}

export interface CreateChargeInput {
  guestId: string
  title: string
  amount: number
  currency?: string
  dueDate?: string | null
  status?: ChargeStatus
  adminNote?: string
}

export interface UpdateChargeInput {
  title?: string
  amount?: number
  dueDate?: string | null
  status?: ChargeStatus
  adminNote?: string
}

interface GuestTableRow {
  id: string
  name: string
  nickname: string
  tagline: string
  initials: string
  role: 'groom' | 'organiser' | 'crew'
  accent: AccentToken
  rsvp_status: RsvpStatus
  invite_code: string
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

const ROLE_ORDER: Record<AdminGuest['role'], number> = {
  groom: 0,
  organiser: 1,
  crew: 2,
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
    amount: Number(row.amount ?? 0),
    currency: row.currency || 'INR',
    dueDate: row.due_date ?? null,
    status: row.status,
    adminNote: row.admin_note ?? '',
    createdAt: row.created_at,
  }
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

  async addCharges(inputs: CreateChargeInput[]): Promise<AdminCharge[]> {
    const client = requireSupabase()
    if (inputs.length === 0) return []

    const rows = inputs.map((item) => ({
      guest_id: item.guestId,
      title: item.title.trim(),
      amount: Math.max(0, Number(item.amount) || 0),
      currency: item.currency ?? 'INR',
      due_date: item.dueDate && item.dueDate.trim() ? item.dueDate.trim() : null,
      status: item.status ?? 'unpaid',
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
      payload.amount = Math.max(0, Number(patch.amount) || 0)
    }
    if (patch.dueDate !== undefined) {
      payload.due_date =
        patch.dueDate && patch.dueDate.trim() ? patch.dueDate.trim() : null
    }
    if (patch.status !== undefined) payload.status = patch.status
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
}
