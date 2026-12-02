import { processImageFile } from '../lib/image'
import {
  getAllStoredPhotos,
  getStoredPhotoById,
  putStoredPhoto,
  removeStoredPhoto,
  type StoredPhotoRecord,
} from './photoStore'
import type { TripRepo, UploadPhotoInput } from './repo'
import {
  INITIAL_CREW,
  INITIAL_POLLS,
  OFFICIAL_IMAGES,
  SCHEDULE_ITEMS,
  buildInitialCharges,
} from './trip'
import type {
  Charge,
  ChargeStatus,
  Guest,
  OfficialImage,
  Photo,
  Poll,
  RsvpStatus,
  ScheduleItem,
  Vote,
} from './types'

const STORAGE_RSVP_KEY = 'bachparty.mock.rsvps.v2'
const STORAGE_CHARGES_KEY = 'bachparty.mock.charges.v2'
const STORAGE_VOTES_KEY = 'bachparty.mock.votes.v2'
const MAX_PHOTOS_PER_GUEST = 30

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
  private officialImages: OfficialImage[]
  private charges: Charge[]
  private polls: Poll[]
  private urlCache = new Map<string, { url: string; thumbUrl: string }>()

  constructor() {
    const savedRsvps = loadJsonMap<RsvpStatus>(STORAGE_RSVP_KEY)
    this.guests = INITIAL_CREW.map((g) => ({
      ...g,
      rsvp: savedRsvps[g.id] ?? g.rsvp,
    }))

    this.schedule = [...SCHEDULE_ITEMS]
    this.officialImages = [...OFFICIAL_IMAGES]

    const savedCharges = loadJsonMap<ChargeStatus>(STORAGE_CHARGES_KEY)
    this.charges = buildInitialCharges().map((c) => ({
      ...c,
      status: savedCharges[c.id] ?? c.status,
    }))

    const savedVotes = loadJsonMap<Vote[]>(STORAGE_VOTES_KEY)
    this.polls = INITIAL_POLLS.map((p) => ({
      ...p,
      votes: savedVotes[p.id] ?? p.votes,
    }))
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

    return {
      id: record.id,
      guestId: record.guestId,
      url: urls.url,
      thumbUrl: urls.thumbUrl,
      width: record.width,
      height: record.height,
      caption: record.caption,
      createdAt: record.createdAt,
    }
  }

  async getGuests(): Promise<Guest[]> {
    return this.guests.map((g) => ({ ...g }))
  }

  async loginWithCode(code: string): Promise<Guest | null> {
    const normalized = code.trim().toUpperCase()
    if (!normalized) return null
    const found = this.guests.find(
      (g) => g.inviteCode.toUpperCase() === normalized,
    )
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

  async getOfficialImages(): Promise<OfficialImage[]> {
    return this.officialImages.map((img) => ({ ...img }))
  }

  async getCharges(guestId: string): Promise<Charge[]> {
    return this.charges
      .filter((c) => c.guestId === guestId)
      .map((c) => ({ ...c }))
  }

  async markChargePaid(chargeId: string): Promise<Charge[]> {
    const target = this.charges.find((c) => c.id === chargeId)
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
    return target ? this.getCharges(target.guestId) : []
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
    const validGuest = this.guests.some((g) => g.id === guestId)
    if (!validGuest) {
      return this.getPolls()
    }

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
      throw new Error(
        `Photo limit reached (${MAX_PHOTOS_PER_GUEST} per guest).`,
      )
    }

    const processed = input.processed ?? (await processImageFile(input.file))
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
    return this.toPhotoDto(record)
  }

  async deletePhoto(photoId: string, guestId: string): Promise<void> {
    const existing = await getStoredPhotoById(photoId)
    if (!existing) return
    if (existing.guestId !== guestId) {
      throw new Error('You can only delete your own photos.')
    }

    await removeStoredPhoto(photoId)
    const cached = this.urlCache.get(photoId)
    if (cached) {
      URL.revokeObjectURL(cached.url)
      URL.revokeObjectURL(cached.thumbUrl)
      this.urlCache.delete(photoId)
    }
  }
}

export const tripRepo: TripRepo = new MockTripRepo()
