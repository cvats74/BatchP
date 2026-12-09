import { TRIP_DATA } from './trip'
import type { Charge, Guest, Payment, Poll } from './types'

export interface MockGuest extends Guest {
  inviteCode: string
}

export const INITIAL_CREW: MockGuest[] = [
  {
    id: 'guest-1',
    name: TRIP_DATA.groom,
    nickname: 'The Groom',
    tagline: 'One last ridge run before the vows.',
    inviteCode: 'MNTY26GR',
    initials: 'MO',
    role: 'groom',
    rsvp: 'in',
    accent: 'gold',
  },
  {
    id: 'guest-2',
    name: '[NAME 2]',
    nickname: '[NICKNAME 2]',
    tagline: 'Convoy lead & midnight playlist captain.',
    inviteCode: 'CREW24K9',
    initials: 'L2',
    role: 'organiser',
    rsvp: 'in',
    accent: 'magenta',
  },
  {
    id: 'guest-3',
    name: '[NAME 3]',
    nickname: '[NICKNAME 3]',
    tagline: 'Shotgun navigator with the aux cord.',
    inviteCode: 'CREW37M4',
    initials: 'L3',
    role: 'crew',
    rsvp: 'in',
    accent: 'cyan',
  },
  {
    id: 'guest-4',
    name: '[NAME 4]',
    nickname: '[NICKNAME 4]',
    tagline: 'Always first down to the Bhimtal lakefront.',
    inviteCode: 'CREW48P6',
    initials: 'L4',
    role: 'crew',
    rsvp: 'in',
    accent: 'teal',
  },
  {
    id: 'guest-5',
    name: '[NAME 5]',
    nickname: '[NICKNAME 5]',
    tagline: 'In charge of Haldwani snack & ice logistics.',
    inviteCode: 'CREW52R8',
    initials: 'L5',
    role: 'crew',
    rsvp: 'in',
    accent: 'coral',
  },
  {
    id: 'guest-6',
    name: '[NAME 6]',
    nickname: '[NICKNAME 6]',
    tagline: 'Undefeated at villa poker after midnight.',
    inviteCode: 'CREW69T3',
    initials: 'L6',
    role: 'crew',
    rsvp: 'in',
    accent: 'cyan',
  },
  {
    id: 'guest-7',
    name: '[NAME 7]',
    nickname: '[NICKNAME 7]',
    tagline: 'Keeper of candid road-trip polaroids.',
    inviteCode: 'CREW74V5',
    initials: 'L7',
    role: 'crew',
    rsvp: 'in',
    accent: 'gold',
  },
  {
    id: 'guest-8',
    name: '[NAME 8]',
    nickname: '[NICKNAME 8]',
    tagline: 'Clearing Friday work calls before 10 AM.',
    inviteCode: 'CREW83W7',
    initials: 'L8',
    role: 'guest',
    rsvp: 'pending',
    accent: 'magenta',
  },
  {
    id: 'guest-9',
    name: '[NAME 9]',
    nickname: '[NICKNAME 9]',
    tagline: 'Claims he packs light; brings two speakers.',
    inviteCode: 'CREW95X2',
    initials: 'L9',
    role: 'guest',
    rsvp: 'pending',
    accent: 'teal',
  },
]

export function buildInitialCharges(): Charge[] {
  const charges: Charge[] = []
  for (const guest of INITIAL_CREW) {
    const isGroom = guest.role === 'groom'
    const isOrganiser = guest.role === 'organiser'

    charges.push({
      id: `chg-${guest.id}-villa`,
      guestId: guest.id,
      title: 'The Lake Hideout — 2 Nights',
      amount: isGroom ? 0 : 9500,
      currency: 'INR',
      dueDate: '2026-12-05',
      status: 'confirmed',
    })

    charges.push({
      id: `chg-${guest.id}-supplies`,
      guestId: guest.id,
      title: 'Haldwani Supplies & Bar Kitty',
      amount: 4200,
      currency: 'INR',
      dueDate: '2026-12-08',
      status: isOrganiser
        ? 'confirmed'
        : guest.id === 'guest-3' || guest.id === 'guest-4'
          ? 'marked_paid'
          : 'unpaid',
    })

    if (!isGroom) {
      charges.push({
        id: `chg-${guest.id}-convoy`,
        guestId: guest.id,
        title: 'Convoy Fuel & Neon Night',
        amount: 2500,
        currency: 'INR',
        dueDate: '2026-12-10',
        status: isOrganiser ? 'confirmed' : 'unpaid',
      })
    }
  }
  return charges
}

export function buildInitialPayments(): Payment[] {
  const payments: Payment[] = []
  const now = '2026-12-04T12:00:00+05:30'

  for (const guest of INITIAL_CREW) {
    const isGroom = guest.role === 'groom'
    const isOrganiser = guest.role === 'organiser'

    if (!isGroom) {
      payments.push({
        id: `pay-${guest.id}-villa`,
        batchId: `batch-${guest.id}-villa`,
        guestId: guest.id,
        chargeId: `chg-${guest.id}-villa`,
        amount: 9500,
        method: 'upi',
        reference: `UTR${guest.id.toUpperCase()}01`,
        note: 'Villa advance',
        paidOn: '2026-12-04',
        status: 'confirmed',
        adminNote: '',
        claimedAmount: null,
        adjustKind: null,
        createdAt: now,
        updatedAt: now,
        confirmedAt: now,
      })
    }

    if (isOrganiser) {
      payments.push({
        id: `pay-${guest.id}-supplies`,
        batchId: `batch-${guest.id}-supplies`,
        guestId: guest.id,
        chargeId: `chg-${guest.id}-supplies`,
        amount: 4200,
        method: 'bank',
        reference: 'ORG-SUP-01',
        note: 'Supplies settled',
        paidOn: '2026-12-05',
        status: 'confirmed',
        adminNote: '',
        claimedAmount: null,
        adjustKind: null,
        createdAt: now,
        updatedAt: now,
        confirmedAt: now,
      })
      payments.push({
        id: `pay-${guest.id}-convoy`,
        batchId: `batch-${guest.id}-convoy`,
        guestId: guest.id,
        chargeId: `chg-${guest.id}-convoy`,
        amount: 2500,
        method: 'cash',
        reference: '',
        note: '',
        paidOn: '2026-12-05',
        status: 'confirmed',
        adminNote: '',
        claimedAmount: null,
        adjustKind: null,
        createdAt: now,
        updatedAt: now,
        confirmedAt: now,
      })
    } else if (guest.id === 'guest-3' || guest.id === 'guest-4') {
      payments.push({
        id: `pay-${guest.id}-supplies`,
        batchId: `batch-${guest.id}-supplies`,
        guestId: guest.id,
        chargeId: `chg-${guest.id}-supplies`,
        amount: 2100,
        method: 'upi',
        reference: `UTR${guest.id.toUpperCase()}02`,
        note: 'Half paid via UPI',
        paidOn: '2026-12-06',
        status: 'submitted',
        adminNote: '',
        claimedAmount: null,
        adjustKind: null,
        createdAt: now,
        updatedAt: now,
        confirmedAt: null,
      })
    }
  }

  return payments
}

export interface MockVoteRecord {
  pollId: string
  optionId: string
  guestId: string
}

export interface MockPollSeed {
  id: string
  question: string
  closesAtIso: string
  isOpen: boolean
  options: Array<{ id: string; label: string }>
  votes: MockVoteRecord[]
}

export const INITIAL_POLL_SEEDS: MockPollSeed[] = [
  {
    id: 'poll-1',
    question: 'Day 1 dinner at at property?',
    closesAtIso: '2026-12-08T21:00:00+05:30',
    isOpen: true,
    options: [
      { id: 'p1-a', label: 'Wood-fired tandoor & kebabs' },
      { id: 'p1-b', label: 'Smash burgers & loaded fries' },
      { id: 'p1-c', label: 'Kumaoni thali & trout grill' },
    ],
    votes: [
      { pollId: 'poll-1', optionId: 'p1-a', guestId: 'guest-1' },
      { pollId: 'poll-1', optionId: 'p1-a', guestId: 'guest-2' },
      { pollId: 'poll-1', optionId: 'p1-b', guestId: 'guest-3' },
      { pollId: 'poll-1', optionId: 'p1-a', guestId: 'guest-4' },
      { pollId: 'poll-1', optionId: 'p1-c', guestId: 'guest-5' },
      { pollId: 'poll-1', optionId: 'p1-a', guestId: 'guest-6' },
    ],
  },
  {
    id: 'poll-2',
    question: 'Neon Night soundtrack after midnight?',
    closesAtIso: '2026-12-10T21:00:00+05:30',
    isOpen: true,
    options: [
      { id: 'p2-a', label: 'Melodic techno & synthwave' },
      { id: 'p2-b', label: '2000s hip-hop & Bollywood bangers' },
      { id: 'p2-c', label: 'Crew roulette — 20 min each' },
    ],
    votes: [
      { pollId: 'poll-2', optionId: 'p2-b', guestId: 'guest-1' },
      { pollId: 'poll-2', optionId: 'p2-a', guestId: 'guest-2' },
      { pollId: 'poll-2', optionId: 'p2-c', guestId: 'guest-7' },
      { pollId: 'poll-2', optionId: 'p2-a', guestId: 'guest-8' },
      { pollId: 'poll-2', optionId: 'p2-b', guestId: 'guest-9' },
    ],
  },
]

export function toPollDto(
  seed: MockPollSeed,
  activeGuestId: string | null,
): Poll {
  const counts = new Map<string, number>()
  let myOptionId: string | null = null
  for (const v of seed.votes) {
    counts.set(v.optionId, (counts.get(v.optionId) ?? 0) + 1)
    if (activeGuestId && v.guestId === activeGuestId) {
      myOptionId = v.optionId
    }
  }
  return {
    id: seed.id,
    question: seed.question,
    closesAtIso: seed.closesAtIso,
    isOpen: seed.isOpen,
    options: seed.options.map((opt) => ({
      id: opt.id,
      label: opt.label,
      votes: counts.get(opt.id) ?? 0,
    })),
    myOptionId,
  }
}
