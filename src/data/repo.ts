import type { ProcessedImage } from '../lib/image'
import type {
  Charge,
  Guest,
  OfficialImage,
  Photo,
  Poll,
  RsvpStatus,
  ScheduleItem,
  SiteConfig,
  TripStaticData,
} from './types'

export interface UploadPhotoInput {
  guestId: string
  file: File
  caption?: string
  processed?: ProcessedImage
  onProgress?: (percent: number) => void
}

export interface TripRepo {
  restoreSession(): Promise<Guest | null>
  logout(): Promise<void>
  getGuests(): Promise<Guest[]>
  loginWithCode(code: string): Promise<Guest | null>
  updateGuestRsvp(guestId: string, rsvp: RsvpStatus): Promise<Guest[]>
  getTripSettings(isLoggedIn?: boolean): Promise<TripStaticData>
  getSiteConfig(): Promise<SiteConfig>
  getSchedule(): Promise<ScheduleItem[]>
  getOfficialImages(): Promise<OfficialImage[]>
  getCharges(guestId: string): Promise<Charge[]>
  markChargePaid(chargeId: string): Promise<Charge[]>
  getPolls(): Promise<Poll[]>
  castVote(pollId: string, optionId: string, guestId: string): Promise<Poll[]>
  listPhotos(): Promise<Photo[]>
  uploadPhoto(input: UploadPhotoInput): Promise<Photo>
  deletePhoto(photoId: string, guestId: string): Promise<void>
}
