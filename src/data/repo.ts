import type { ProcessedImage } from '../lib/image'
import type {
  Charge,
  ChargeBalance,
  Guest,
  OfficialImage,
  Payment,
  PaymentMethod,
  Photo,
  Poll,
  RsvpStatus,
  ScheduleItem,
  SiteConfig,
  TripStaticData,
} from './types'

export interface SubmitPaymentInput {
  chargeId: string | null
  amount: number
  method: PaymentMethod
  reference?: string
  note?: string
  paidOn: string
}

export interface UpdatePaymentInput {
  paymentId: string
  amount: number
  method: PaymentMethod
  reference?: string
  note?: string
  paidOn: string
}

export interface SubmitPaymentAutoInput {
  amount: number
  method: PaymentMethod
  reference?: string
  note?: string
  paidOn: string
  chargeId?: string | null
}

export interface UpdatePaymentBatchInput {
  batchId: string
  amount: number
  method: PaymentMethod
  reference?: string
  note?: string
  paidOn: string
  chargeId?: string | null
}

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
  getChargeBalances(guestId: string): Promise<ChargeBalance[]>
  listPayments(guestId: string): Promise<Payment[]>
  submitPayment(input: SubmitPaymentInput): Promise<Payment>
  updateMyPayment(input: UpdatePaymentInput): Promise<Payment>
  deleteMyPayment(paymentId: string): Promise<void>
  submitPaymentAuto(input: SubmitPaymentAutoInput): Promise<Payment[]>
  updateMyPaymentBatch(input: UpdatePaymentBatchInput): Promise<Payment[]>
  deleteMyPaymentBatch(batchId: string): Promise<void>
  markChargePaid(chargeId: string): Promise<Charge[]>
  getPolls(): Promise<Poll[]>
  castVote(pollId: string, optionId: string, guestId: string): Promise<Poll[]>
  listPhotos(): Promise<Photo[]>
  uploadPhoto(input: UploadPhotoInput): Promise<Photo>
  deletePhoto(photoId: string, guestId: string): Promise<void>
  setMyPhoto(
    guestId: string,
    file: File,
    previousPath?: string | null,
  ): Promise<string>
}
