import type { TripRepo } from './repo'
import {
  INITIAL_CREW,
  INITIAL_MOMENTS,
  buildInitialCharges,
  buildInitialPolls,
  buildSchedule,
} from './trip'
import type {
  Charge,
  ChargeStatus,
  Guest,
  Photo,
  Poll,
  RsvpStatus,
  ScheduleItem,
  Vote,
} from './types'

const STORAGE_RSVP_KEY = 'bachparty.mock.rsvps.v1'
const STORAGE_CHARGES_KEY = 'bachparty.mock.charges.v1'
const STORAGE_VOTES_KEY = 'bachparty.mock.votes.v1'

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

class MockTripRepo implements TripRepo {
  private guests: Guest[]
  private schedule: ScheduleItem[]
  private moments: Photo[]
  private charges: Charge[]
  private polls: Poll[]

  constructor() {
    const savedRsvps = loadJsonMap<RsvpStatus>(STORAGE_RSVP_KEY)
    this.guests = INITIAL_CREW.map((g) => ({
      ...g,
      rsvp: savedRsvps[g.id] ?? g.rsvp,
    }))

    this.schedule = buildSchedule()
    this.moments = [...INITIAL_MOMENTS]

    const savedCharges = loadJsonMap<ChargeStatus>(STORAGE_CHARGES_KEY)
    this.charges = buildInitialCharges().map((c) => ({
      ...c,
      status: savedCharges[c.id] ?? c.status,
    }))

    const savedVotes = loadJsonMap<Vote[]>(STORAGE_VOTES_KEY)
    this.polls = buildInitialPolls().map((p) => ({
      ...p,
      votes: savedVotes[p.id] ?? p.votes,
    }))
  }

  async getGuests(): Promise<Guest[]> {
    return this.guests.map((g) => ({ ...g }))
  }

  async getGuestByCode(code: string): Promise<Guest | null> {
    const normalized = code.trim().toUpperCase()
    if (!normalized) return null
    const found = this.guests.find((g) => g.code.toUpperCase() === normalized)
    return found ? { ...found } : null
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

  async getSchedule(): Promise<ScheduleItem[]> {
    return this.schedule.map((item) => ({ ...item }))
  }

  async getMoments(): Promise<Photo[]> {
    return this.moments.map((m) => ({ ...m }))
  }

  async getCharges(guestId?: string): Promise<Charge[]> {
    const list = guestId
      ? this.charges.filter((c) => c.guestId === guestId)
      : this.charges
    return list.map((c) => ({ ...c }))
  }

  async markChargePaid(chargeId: string): Promise<Charge[]> {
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
    return this.getCharges()
  }

  async getPolls(): Promise<Poll[]> {
    return this.polls.map((p) => ({
      ...p,
      options: [...p.options],
      votes: [...p.votes],
    }))
  }

  async castVote(
    pollId: string,
    optionId: string,
    guestId: string,
  ): Promise<Poll[]> {
    this.polls = this.polls.map((p) => {
      if (p.id !== pollId) return p
      if (Date.now() >= new Date(p.closesAtIso).getTime()) return p
      const filtered = p.votes.filter((v) => v.guestId !== guestId)
      return {
        ...p,
        votes: [...filtered, { pollId, optionId, guestId }],
      }
    })
    const map: Record<string, Vote[]> = {}
    for (const p of this.polls) {
      map[p.id] = p.votes
    }
    saveJsonMap(STORAGE_VOTES_KEY, map)
    return this.getPolls()
  }
}

export const tripRepo: TripRepo = new MockTripRepo()
