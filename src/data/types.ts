export type RsvpStatus = 'in' | 'out' | 'pending'

export type AccentToken = 'magenta' | 'cyan' | 'teal' | 'coral' | 'gold'

export type ChargeStatus = 'unpaid' | 'marked_paid' | 'confirmed'

export type PaymentMethod = 'upi' | 'cash' | 'bank' | 'other'

export type PaymentStatus = 'submitted' | 'confirmed' | 'rejected'

export type PaymentAdjustKind = 'corrected' | 'returned'

export type ChargeBalanceState =
  | 'unpaid'
  | 'partial'
  | 'awaiting'
  | 'paid'
  | 'overpaid'
  | 'nothing_due'

export type ScheduleIcon =
  | 'wine'
  | 'flame'
  | 'mountain'
  | 'sparkles'
  | 'coffee'
  | 'car'
  | 'compass'
  | 'utensils'
  | 'footprints'
  | 'dice'
  | 'sunset'
  | 'shopping'

export type GuestRole = 'groom' | 'organiser' | 'crew' | 'guest'

export interface Guest {
  id: string
  name: string
  nickname: string
  tagline: string
  initials: string
  role: GuestRole
  rsvp: RsvpStatus
  accent: AccentToken
  photoPath?: string | null
}

export interface ScheduleItem {
  id: string
  day: 1 | 2 | 3
  title: string
  subtitle: string
  startIso: string
  endIso?: string
  location: string
  dressCode?: string
  accent: AccentToken
  highlight?: boolean
  icon?: ScheduleIcon
}

export interface Photo {
  id: string
  guestId: string
  uploaderName?: string
  url: string
  thumbUrl: string
  width: number
  height: number
  caption: string
  createdAt: string
}

export interface OfficialImage {
  id: string
  title: string
  caption: string
  dayLabel: string
  takenBy: string
  gradient: string
  aspectRatio: 'portrait' | 'square' | 'landscape' | 'tall'
  url?: string
}

export interface Charge {
  id: string
  guestId: string
  title: string
  amount: number
  currency: string
  dueDate: string | null
  status: ChargeStatus
  adminNote?: string
}

export interface ChargeBalance extends Charge {
  confirmedAmount: number
  pendingAmount: number
  remaining: number
  balanceState: ChargeBalanceState
}

export interface Payment {
  id: string
  batchId: string
  guestId: string
  chargeId: string | null
  amount: number
  method: PaymentMethod
  reference: string
  note: string
  paidOn: string
  status: PaymentStatus
  adminNote: string
  claimedAmount: number | null
  adjustKind: PaymentAdjustKind | null
  createdAt: string
  updatedAt: string
  confirmedAt: string | null
}

export interface PollOption {
  id: string
  label: string
  votes: number
}

export interface Poll {
  id: string
  question: string
  closesAtIso: string | null
  isOpen: boolean
  options: PollOption[]
  myOptionId: string | null
}

export interface TripStaticData {
  groom: string
  title: string
  villaName: string
  place: string
  meetingPoint: string
  departIso: string
  arriveIso: string
  leaveIso: string
  homeIso: string
  rsvpDeadlineIso: string
  mapsUrl: string
  listingUrl: string
  address: string
  hostPhone: string
  organiserPhone: string
  upiId: string
  upiName: string
  crewPlaceholder: string
  crewCount: number
}

export type PosterMode = 'generated' | 'full' | 'photo'

export type PosterTemplateId =
  | 'midnight-mountain'
  | 'neon-sign'
  | 'royal-gold'
  | 'sunset-drive'

export type PosterAccent = 'magenta' | 'cyan' | 'gold' | 'coral'

export type PosterCopyKey =
  | 'kicker'
  | 'name'
  | 'title'
  | 'tagline'
  | 'date'
  | 'location'
  | 'footer'
  | 'cta'

export type PosterZone = 'top' | 'upper' | 'middle' | 'lower' | 'bottom'
export type PosterAlign = 'left' | 'center' | 'right'
export type PosterTextSize = 's' | 'm' | 'l'

export interface PosterCopyField {
  mode: 'auto' | 'custom'
  custom: string
  visible: boolean
  zone: PosterZone
  align: PosterAlign
  size: PosterTextSize
}

export type PosterCopySettings = Record<PosterCopyKey, PosterCopyField>

export interface ImagePlacement {
  path: string
  focalX: number
  focalY: number
  overlay: number
}

export interface PosterAppearance extends ImagePlacement {
  mode: PosterMode
  template: PosterTemplateId
  accent: PosterAccent
  copy: PosterCopySettings
}

export type CoverSlotKey =
  | 'stay'
  | 'countdown'
  | 'planDay1'
  | 'planDay2'
  | 'planDay3'

export interface AppearanceSettings {
  poster: PosterAppearance
  covers: Record<CoverSlotKey, ImagePlacement[]>
}

export type TextOverrides = Record<string, string>

export type HomeTileId =
  | 'hero'
  | 'countdown'
  | 'stay'
  | 'rsvp'
  | 'nextUp'
  | 'moments'
  | 'crew'

export type HomeTileWidth = 1 | 2
export type HomeTileHeight = 's' | 'm' | 'l'

export interface HomeTileConfig {
  id: HomeTileId
  visible: boolean
  w: HomeTileWidth
  h: HomeTileHeight
}

export interface LayoutSettings {
  homeTiles: HomeTileConfig[]
}

export interface SiteConfig {
  appearance: AppearanceSettings
  texts: TextOverrides
  layout: LayoutSettings
}
