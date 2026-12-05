import { mapRpcError, RepoError } from '../lib/errors'
import { processImageFile } from '../lib/image'
import { DEFAULT_SITE_CONFIG } from '../lib/siteConfig'
import {
  INITIAL_CREW,
  INITIAL_POLL_SEEDS,
  buildInitialCharges,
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
import type { TripRepo, UploadPhotoInput } from './repo'
import {
  OFFICIAL_IMAGES,
  SCHEDULE_ITEMS,
  TRIP_DATA,
  stripPrivateTripFields,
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
  SiteConfig,
  TripStaticData,
} from './types'

const STORAGE_GUEST_ID_KEY = 'bachparty.mock.sessionGuestId.v2'
const STORAGE_RSVP_KEY = 'bachparty.mock.rsvps.v2'
const STORAGE_CHARGES_KEY = 'bachparty.mock.charges.v2'
const STORAGE_VOTES_KEY = 'bachparty.mock.votes.v2'
const MAX_PHOTOS_PER_GUEST = 30

const ROLE_ORDER: Record<Guest['role'], number> = {
  groom: 0,
  organiser: 1,
  crew: 2,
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
  }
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
  private polls: MockPollSeed[]
  private urlCache = new Map<string, { url: string; thumbUrl: string }>()

  constructor() {
    const savedRsvps = loadJsonMap<RsvpStatus>(STORAGE_RSVP_KEY)
    this.guests = INITIAL_CREW.map((g) => ({
      ...g,
      rsvp: savedRsvps[g.id] ?? g.rsvp,
    }))
    this.activeGuestId = loadStoredGuestId()

    this.schedule = [...SCHEDULE_ITEMS]
    this.officialImages = [...OFFICIAL_IMAGES]

    const savedCharges = loadJsonMap<ChargeStatus>(STORAGE_CHARGES_KEY)
    this.charges = buildInitialCharges().map((c) => ({
      ...c,
      status: savedCharges[c.id] ?? c.status,
    }))

    const savedVotes = loadJsonMap<MockPollSeed['votes']>(STORAGE_VOTES_KEY)
    this.polls = INITIAL_POLL_SEEDS.map((p) => ({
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
}

export const mockTripRepo: TripRepo = new MockTripRepo()
