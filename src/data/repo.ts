import type { Charge, Guest, Photo, Poll, RsvpStatus, ScheduleItem } from './types'

export interface TripRepo {
  getGuests(): Promise<Guest[]>
  getGuestByCode(code: string): Promise<Guest | null>
  updateGuestRsvp(guestId: string, rsvp: RsvpStatus): Promise<Guest[]>
  getSchedule(): Promise<ScheduleItem[]>
  getMoments(): Promise<Photo[]>
  getCharges(guestId?: string): Promise<Charge[]>
  markChargePaid(chargeId: string): Promise<Charge[]>
  getPolls(): Promise<Poll[]>
  castVote(pollId: string, optionId: string, guestId: string): Promise<Poll[]>
}
