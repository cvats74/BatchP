import type { ProcessedImage } from '../lib/image'
import type {
  Charge,
  Guest,
  OfficialImage,
  Photo,
  Poll,
  RsvpStatus,
  ScheduleItem,
} from './types'

export interface UploadPhotoInput {
  guestId: string
  file: File
  caption?: string
  processed?: ProcessedImage
}

export interface TripRepo {
  getGuests(): Promise<Guest[]>
  loginWithCode(code: string): Promise<Guest | null>
  updateGuestRsvp(guestId: string, rsvp: RsvpStatus): Promise<Guest[]>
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
