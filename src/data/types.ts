export type RsvpStatus = 'in' | 'out' | 'pending'

export type AccentToken = 'magenta' | 'cyan' | 'teal' | 'coral' | 'gold'

export type ChargeStatus = 'unpaid' | 'marked_paid' | 'confirmed'

export type ScheduleIcon =
  | 'wine'
  | 'flame'
  | 'mountain'
  | 'sparkles'
  | 'coffee'
  | 'car'
  | 'compass'

export interface Guest {
  id: string
  name: string
  nickname: string
  tagline: string
  code: string
  initials: string
  role: 'groom' | 'organiser' | 'crew'
  rsvp: RsvpStatus
  accent: AccentToken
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
  title: string
  caption: string
  dayLabel: string
  takenBy: string
  gradient: string
  aspectRatio: 'portrait' | 'square' | 'landscape' | 'tall'
  mediaUrl?: string
}

export interface Charge {
  id: string
  guestId: string
  title: string
  amount: number
  currency: string
  dueDateLabel: string
  status: ChargeStatus
}

export interface PollOption {
  id: string
  label: string
}

export interface Vote {
  pollId: string
  optionId: string
  guestId: string
}

export interface Poll {
  id: string
  question: string
  closesAtIso: string
  options: PollOption[]
  votes: Vote[]
}

export interface TripStaticData {
  groom: string
  startIso: string
  endIso: string
  rsvpDeadlineLabel: string
  villaName: string
  place: string
  address: string
  mapsUrl: string
  hostPhone: string
  organiserPhone: string
  upiId: string
  crewPlaceholder: string
  crewCount: number
}
