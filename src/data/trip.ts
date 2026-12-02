import type {
  Charge,
  Guest,
  OfficialImage,
  Poll,
  ScheduleItem,
  TripStaticData,
} from './types'

/**
 * Static trip configuration for Monty's Bachelor Weekend.
 * Bracketed fields remain intentional placeholders until filled in.
 */
export const TRIP_DATA: TripStaticData = {
  groom: 'Monty',
  title: "Monty's Bachelor Weekend",
  villaName: 'The Lake Hideout',
  place: 'Bhimtal, Uttarakhand',
  meetingPoint: "Monty's den",
  departIso: '2026-12-11T10:00:00+05:30',
  arriveIso: '2026-12-11T18:00:00+05:30', // ESTIMATE
  leaveIso: '2026-12-13T09:30:00+05:30', // ESTIMATE
  homeIso: '2026-12-13T18:00:00+05:30', // ESTIMATE
  rsvpDeadlineIso: '2026-12-06T23:59:00+05:30',
  mapsUrl:
    'https://www.google.com/maps/search/?api=1&query=The+Lake+Hideout+Bhimtal+Uttarakhand',
  listingUrl: '[LISTING URL]',
  address: '[ADDRESS]',
  hostPhone: '[PHONE]',
  organiserPhone: '[PHONE]',
  upiId: '[UPI ID]',
  crewPlaceholder: '[NAME / NICKNAME x N]',
  crewCount: 9,
}

/** Allowed invite code alphabet (excludes I, L, O, 0, 1 for readability) */
export const INVITE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function isPlaceholder(value: string): boolean {
  const trimmed = value.trim()
  return (
    trimmed.length === 0 || (trimmed.startsWith('[') && trimmed.endsWith(']'))
  )
}

const MONTHS_SHORT = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const

export function formatPosterDates(
  startIso = TRIP_DATA.departIso,
  endIso = TRIP_DATA.homeIso,
): string {
  const start = new Date(startIso)
  const end = new Date(endIso)
  const startDay = start.getDate()
  const endDay = end.getDate()
  const startMonth = MONTHS_SHORT[start.getMonth()]
  const endMonth = MONTHS_SHORT[end.getMonth()]

  if (startMonth === endMonth) {
    return `${startDay} - ${endDay} ${startMonth}`
  }
  return `${startDay} ${startMonth} - ${endDay} ${endMonth}`
}

export function formatStayDates(
  startIso = TRIP_DATA.departIso,
  endIso = TRIP_DATA.homeIso,
): string {
  const start = new Date(startIso)
  const end = new Date(endIso)
  const sDay = start.getDate()
  const eDay = end.getDate()
  const month = start.toLocaleString('en-US', { month: 'short' })
  return `${sDay}–${eDay} ${month}`
}

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
  })
}

export const HOW_TO_REACH_STEPS = [
  {
    step: '01',
    title: "Gather at Monty's den (10:00)",
    detail:
      "Meet at Monty's den by 10:00 AM with bags loaded. Fuel up, pair up cars, and roll out together in convoy at 10:30 sharp.",
  },
  {
    step: '02',
    title: 'Highway lunch & Haldwani supplies',
    detail:
      'Stop mid-drive for lunch, then make a quick supplies & ice run on the Haldwani / Kathgodam side before the mountain climb.',
  },
  {
    step: '03',
    title: 'Climb to Bhimtal & download offline maps',
    detail:
      'Download Bhimtal offline maps before Kathgodam in case cell signal drops on the bends. Pull into The Lake Hideout around 18:00 (est.).',
  },
] as const

export const INITIAL_CREW: Guest[] = [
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
    role: 'crew',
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
    role: 'crew',
    rsvp: 'pending',
    accent: 'teal',
  },
]

export const SCHEDULE_ITEMS: ScheduleItem[] = [
  // Day 1 — Fri 11 Dec
  {
    id: 'sch-101',
    day: 1,
    title: "Gather at Monty's den",
    subtitle: 'Bags in the boot, chai, and convoy car shuffle',
    startIso: '2026-12-11T10:00:00+05:30',
    endIso: '2026-12-11T10:30:00+05:30',
    location: "Monty's den",
    accent: 'cyan',
    icon: 'compass',
  },
  {
    id: 'sch-102',
    day: 1,
    title: 'Convoy rolls out',
    subtitle: 'Windows down, playlist queued, heading for Uttarakhand',
    startIso: '2026-12-11T10:30:00+05:30',
    endIso: '2026-12-11T13:30:00+05:30',
    location: 'NH-9 Highway',
    accent: 'cyan',
    icon: 'car',
  },
  {
    id: 'sch-103',
    day: 1,
    title: 'Highway lunch stop',
    subtitle: 'Parathas, chai & leg stretch mid-drive',
    startIso: '2026-12-11T13:30:00+05:30',
    endIso: '2026-12-11T14:30:00+05:30',
    location: 'En route dhaba',
    accent: 'cyan',
    icon: 'utensils',
  },
  {
    id: 'sch-104',
    day: 1,
    title: 'Supplies & ice run',
    subtitle: 'Final stock-up on the Haldwani / Kathgodam side before climbing',
    startIso: '2026-12-11T16:15:00+05:30',
    endIso: '2026-12-11T17:00:00+05:30',
    location: 'Haldwani / Kathgodam',
    accent: 'cyan',
    icon: 'shopping',
  },
  {
    id: 'sch-105',
    day: 1,
    title: 'Arrive at The Lake Hideout',
    subtitle: 'Estimated check-in, room draw & mountain air',
    startIso: '2026-12-11T18:00:00+05:30', // ESTIMATE
    endIso: '2026-12-11T19:30:00+05:30',
    location: 'The Lake Hideout, Bhimtal',
    accent: 'cyan',
    icon: 'mountain',
  },
  {
    id: 'sch-106',
    day: 1,
    title: 'Welcome toast & dinner',
    subtitle: 'First pour for Monty and slow fireside feast',
    startIso: '2026-12-11T20:00:00+05:30',
    endIso: '2026-12-11T22:00:00+05:30',
    location: 'Villa Courtyard',
    accent: 'cyan',
    icon: 'flame',
  },
  {
    id: 'sch-107',
    day: 1,
    title: 'First-night chill',
    subtitle: 'Acoustic stories on the deck under Bhimtal stars',
    startIso: '2026-12-11T22:00:00+05:30',
    endIso: '2026-12-11T23:59:00+05:30',
    location: 'Lake Deck',
    accent: 'cyan',
    icon: 'wine',
  },

  // Day 2 — Sat 12 Dec
  {
    id: 'sch-201',
    day: 2,
    title: 'Mountain breakfast',
    subtitle: 'Hot coffee, eggs & misty valley views',
    startIso: '2026-12-12T09:00:00+05:30',
    endIso: '2026-12-12T10:30:00+05:30',
    location: 'Villa Dining Deck',
    accent: 'cyan',
    icon: 'coffee',
  },
  {
    id: 'sch-202',
    day: 2,
    title: 'Bhimtal lake walk',
    subtitle: 'Easy lakeside loop & pine ridge photo stops',
    startIso: '2026-12-12T11:00:00+05:30',
    endIso: '2026-12-12T13:00:00+05:30',
    location: 'Bhimtal Lakefront',
    accent: 'cyan',
    icon: 'footprints',
  },
  {
    id: 'sch-203',
    day: 2,
    title: 'Lakeside lunch',
    subtitle: 'Local Kumaoni plates & chilled beers by the water',
    startIso: '2026-12-12T13:30:00+05:30',
    endIso: '2026-12-12T15:00:00+05:30',
    location: 'Bhimtal Café',
    accent: 'cyan',
    icon: 'utensils',
  },
  {
    id: 'sch-204',
    day: 2,
    title: 'Villa games',
    subtitle: 'Crew bragging rights: cards, darts & forfeits',
    startIso: '2026-12-12T16:00:00+05:30',
    endIso: '2026-12-12T17:30:00+05:30',
    location: 'The Lake Hideout Lounge',
    accent: 'cyan',
    icon: 'dice',
  },
  {
    id: 'sch-205',
    day: 2,
    title: 'Sunset toast',
    subtitle: 'Golden hour cocktails as the hills turn indigo',
    startIso: '2026-12-12T17:45:00+05:30',
    endIso: '2026-12-12T19:15:00+05:30',
    location: 'Upper Terrace',
    accent: 'cyan',
    icon: 'sunset',
  },
  {
    id: 'sch-206',
    day: 2,
    title: 'NEON NIGHT',
    subtitle: 'Lights down, loud synth & midnight roast for Monty',
    startIso: '2026-12-12T21:30:00+05:30',
    endIso: '2026-12-13T01:30:00+05:30',
    location: 'The Lake Hideout Main Hall',
    dressCode: 'Midnight black + a flash of neon',
    accent: 'magenta',
    highlight: true,
    icon: 'sparkles',
  },

  // Day 3 — Sun 13 Dec
  {
    id: 'sch-301',
    day: 3,
    title: 'Final breakfast',
    subtitle: 'Strong espresso, toast & last-morning debrief',
    startIso: '2026-12-13T08:00:00+05:30',
    endIso: '2026-12-13T08:50:00+05:30',
    location: 'Villa Dining Deck',
    accent: 'cyan',
    icon: 'coffee',
  },
  {
    id: 'sch-302',
    day: 3,
    title: 'Pack & checkout',
    subtitle: 'Room sweep, group photo & keys back to the host',
    startIso: '2026-12-13T08:50:00+05:30',
    endIso: '2026-12-13T09:30:00+05:30',
    location: 'The Lake Hideout Gate',
    accent: 'cyan',
    icon: 'compass',
  },
  {
    id: 'sch-303',
    day: 3,
    title: 'Convoy departs Bhimtal',
    subtitle: 'Estimated mountain descent via Kathgodam',
    startIso: '2026-12-13T09:30:00+05:30', // ESTIMATE
    endIso: '2026-12-13T17:30:00+05:30',
    location: 'Bhimtal → Highway',
    accent: 'cyan',
    icon: 'car',
  },
  {
    id: 'sch-304',
    day: 3,
    title: 'Home by evening',
    subtitle: 'Estimated arrival back in town',
    startIso: '2026-12-13T18:00:00+05:30', // ESTIMATE
    endIso: '2026-12-13T19:00:00+05:30',
    location: "Monty's den",
    accent: 'cyan',
    icon: 'sunset',
  },
]

export const OFFICIAL_IMAGES: OfficialImage[] = [
  {
    id: 'mom-1',
    title: 'Bhimtal Midnight',
    caption: 'First lights reflecting off the lake',
    dayLabel: 'PREVIEW · 01',
    takenBy: TRIP_DATA.groom,
    aspectRatio: 'tall',
    gradient:
      'linear-gradient(145deg, #0B1026 0%, #1E1B4B 48%, rgba(255,46,147,0.52) 100%)',
  },
  {
    id: 'mom-2',
    title: 'Neon Night',
    caption: 'Saturday 21:30 — black & electric',
    dayLabel: 'PREVIEW · 02',
    takenBy: '[NAME 2]',
    aspectRatio: 'square',
    gradient:
      'linear-gradient(145deg, #121A3D 0%, #0F2942 46%, rgba(34,211,238,0.48) 100%)',
  },
  {
    id: 'mom-3',
    title: 'Lake Hideout Dusk',
    caption: 'Gold hour toast before the hills go dark',
    dayLabel: 'PREVIEW · 03',
    takenBy: '[NAME 3]',
    aspectRatio: 'portrait',
    gradient:
      'linear-gradient(145deg, #171530 0%, #2D1E2F 55%, rgba(212,175,55,0.55) 100%)',
  },
  {
    id: 'mom-4',
    title: 'Kathgodam Climb',
    caption: 'Convoy winding up into the pines',
    dayLabel: 'PREVIEW · 04',
    takenBy: '[NAME 4]',
    aspectRatio: 'landscape',
    gradient:
      'linear-gradient(145deg, #0B1026 0%, #0E2A38 52%, rgba(20,184,166,0.48) 100%)',
  },
  {
    id: 'mom-5',
    title: 'Courtyard Firepit',
    caption: 'Day 1 smoke, embers, and loud laughs',
    dayLabel: 'PREVIEW · 05',
    takenBy: '[NAME 5]',
    aspectRatio: 'portrait',
    gradient:
      'linear-gradient(145deg, #14122B 0%, #331B24 55%, rgba(255,122,89,0.5) 100%)',
  },
  {
    id: 'mom-6',
    title: 'Sunday Espresso',
    caption: '08:00 mist over The Lake Hideout',
    dayLabel: 'PREVIEW · 06',
    takenBy: '[NAME 6]',
    aspectRatio: 'square',
    gradient:
      'linear-gradient(145deg, #0B1026 0%, #19244A 50%, rgba(212,175,55,0.44) 100%)',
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

export const INITIAL_POLLS: Poll[] = [
  {
    id: 'poll-1',
    question: 'Day 1 dinner at The Lake Hideout?',
    closesAtIso: '2026-12-08T21:00:00+05:30',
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

function toIcsTimestamp(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
}

export function buildTripIcsContent(): string {
  const nowStamp = toIcsTimestamp(new Date().toISOString())
  const location = `${TRIP_DATA.villaName}, ${TRIP_DATA.place}`
  const description = `Gather at ${TRIP_DATA.meetingPoint} at 10:00, convoy departs 10:30. Maps: ${TRIP_DATA.mapsUrl}`

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BachParty//MidnightMountainNeon//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:monty-bach-weekend-2026@bachparty.local`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${toIcsTimestamp(TRIP_DATA.departIso)}`,
    `DTEND:${toIcsTimestamp(TRIP_DATA.homeIso)}`,
    `SUMMARY:${TRIP_DATA.title}`,
    `LOCATION:${location}`,
    `DESCRIPTION:${description}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
}
