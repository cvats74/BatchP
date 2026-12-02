import type { Charge, Guest, Photo, Poll, ScheduleItem, TripStaticData } from './types'

/**
 * Static trip configuration.
 * Values still in square brackets are intentional placeholders — replace them
 * directly before shipping or wire them from environment/config in later phases.
 */
export const TRIP_DATA: TripStaticData = {
  groom: '[GROOM]',
  startIso: '[START ISO]',
  endIso: '[END ISO]',
  rsvpDeadlineLabel: 'RSVP by 5 Dec',
  villaName: '[VILLA NAME]',
  place: '[LOCATION]',
  address: '[ADDRESS]',
  mapsUrl: '[MAPS URL]',
  hostPhone: '[PHONE]',
  organiserPhone: '[PHONE]',
  upiId: 'crew.bachweekend@upi',
  crewPlaceholder: '[NAME / NICKNAME x N]',
  crewCount: 9,
}

/**
 * Fallback preview window used when startIso/endIso are still bracketed
 * placeholders so the countdown, date typography, and 3-day schedule render cleanly.
 */
const FALLBACK_START_ISO = '2026-12-12T15:00:00+05:30'
const FALLBACK_END_ISO = '2026-12-14T12:00:00+05:30'

export function isPlaceholder(value: string): boolean {
  const trimmed = value.trim()
  return trimmed.length === 0 || (trimmed.startsWith('[') && trimmed.endsWith(']'))
}

export function getResolvedTripWindow(): {
  startDate: Date
  endDate: Date
  isPlaceholderDates: boolean
} {
  const startRaw = isPlaceholder(TRIP_DATA.startIso)
    ? FALLBACK_START_ISO
    : TRIP_DATA.startIso
  const endRaw = isPlaceholder(TRIP_DATA.endIso)
    ? FALLBACK_END_ISO
    : TRIP_DATA.endIso

  const parsedStart = new Date(startRaw)
  const parsedEnd = new Date(endRaw)

  const validStart = Number.isNaN(parsedStart.getTime())
    ? new Date(FALLBACK_START_ISO)
    : parsedStart
  const validEnd = Number.isNaN(parsedEnd.getTime())
    ? new Date(FALLBACK_END_ISO)
    : parsedEnd

  return {
    startDate: validStart,
    endDate: validEnd,
    isPlaceholderDates:
      isPlaceholder(TRIP_DATA.startIso) || isPlaceholder(TRIP_DATA.endIso),
  }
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

export function formatPosterDates(start: Date, end: Date): string {
  const startDay = start.getDate()
  const endDay = end.getDate()
  const startMonth = MONTHS_SHORT[start.getMonth()]
  const endMonth = MONTHS_SHORT[end.getMonth()]

  if (startMonth === endMonth) {
    return `${startDay} - ${endDay} ${startMonth}`
  }
  return `${startDay} ${startMonth} - ${endDay} ${endMonth}`
}

export function formatStayDates(start: Date, end: Date): string {
  const sDay = start.getDate()
  const eDay = end.getDate()
  const month = start.toLocaleString('en-US', { month: 'short' })
  return `${sDay}–${eDay} ${month}`
}

export const HOW_TO_REACH_STEPS = [
  {
    step: '01',
    title: 'Arrive & link up',
    detail: `Reach ${TRIP_DATA.place} by early afternoon. Coordinate pickups with the organiser so the squad rides up together.`,
  },
  {
    step: '02',
    title: 'Final mountain climb',
    detail: `Follow ${TRIP_DATA.address} up the ridge road. Signal dips briefly near the pine bend—download offline maps beforehand.`,
  },
  {
    step: '03',
    title: 'Check in at the villa',
    detail: `Pull into ${TRIP_DATA.villaName}. Call the villa host at the gate, drop your bags, and meet on the sunset deck.`,
  },
] as const

export const INITIAL_CREW: Guest[] = [
  {
    id: 'guest-1',
    name: TRIP_DATA.groom,
    nickname: 'The Groom',
    tagline: 'One last ridge run before the vows.',
    code: 'GROOM001',
    initials: 'GR',
    role: 'groom',
    rsvp: 'in',
    accent: 'gold',
  },
  {
    id: 'guest-2',
    name: '[NAME 2]',
    nickname: '[NICKNAME 2]',
    tagline: 'Spreadsheet captain & midnight DJ.',
    code: 'LEGEND02',
    initials: 'L2',
    role: 'organiser',
    rsvp: 'in',
    accent: 'magenta',
  },
  {
    id: 'guest-3',
    name: '[NAME 3]',
    nickname: '[NICKNAME 3]',
    tagline: 'Never misses sunset hour on the deck.',
    code: 'LEGEND03',
    initials: 'L3',
    role: 'crew',
    rsvp: 'in',
    accent: 'cyan',
  },
  {
    id: 'guest-4',
    name: '[NAME 4]',
    nickname: '[NICKNAME 4]',
    tagline: 'Cold plunge first, espresso second.',
    code: 'LEGEND04',
    initials: 'L4',
    role: 'crew',
    rsvp: 'in',
    accent: 'teal',
  },
  {
    id: 'guest-5',
    name: '[NAME 5]',
    nickname: '[NICKNAME 5]',
    tagline: 'Brings the smoky single malt & vinyl.',
    code: 'LEGEND05',
    initials: 'L5',
    role: 'crew',
    rsvp: 'in',
    accent: 'coral',
  },
  {
    id: 'guest-6',
    name: '[NAME 6]',
    nickname: '[NICKNAME 6]',
    tagline: 'First up the trail, last off the floor.',
    code: 'LEGEND06',
    initials: 'L6',
    role: 'crew',
    rsvp: 'in',
    accent: 'cyan',
  },
  {
    id: 'guest-7',
    name: '[NAME 7]',
    nickname: '[NICKNAME 7]',
    tagline: 'Keeper of questionable polaroids.',
    code: 'LEGEND07',
    initials: 'L7',
    role: 'crew',
    rsvp: 'in',
    accent: 'gold',
  },
  {
    id: 'guest-8',
    name: '[NAME 8]',
    nickname: '[NICKNAME 8]',
    tagline: 'Negotiating Friday flight times right now.',
    code: 'LEGEND08',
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
    code: 'LEGEND09',
    initials: 'L9',
    role: 'crew',
    rsvp: 'pending',
    accent: 'teal',
  },
]

function addDaysAndSetTime(
  baseStart: Date,
  dayOffset: number,
  hours: number,
  minutes: number,
): string {
  const d = new Date(baseStart.getTime())
  d.setDate(d.getDate() + dayOffset)
  d.setHours(hours, minutes, 0, 0)
  return d.toISOString()
}

export function buildSchedule(): ScheduleItem[] {
  const { startDate } = getResolvedTripWindow()
  return [
    {
      id: 'sch-1',
      day: 1,
      title: 'Villa Check-in & Sunset Pour',
      subtitle: 'Room draw, welcome drinks & ridge views',
      startIso: addDaysAndSetTime(startDate, 0, 15, 30),
      endIso: addDaysAndSetTime(startDate, 0, 18, 30),
      location: `${TRIP_DATA.villaName} Deck`,
      accent: 'cyan',
      icon: 'wine',
    },
    {
      id: 'sch-2',
      day: 1,
      title: 'Fireside Grill & Toast',
      subtitle: 'Slow-cooked dinner, vinyl & first night stories',
      startIso: addDaysAndSetTime(startDate, 0, 20, 0),
      endIso: addDaysAndSetTime(startDate, 0, 23, 30),
      location: 'Courtyard Firepit',
      accent: 'coral',
      icon: 'flame',
    },
    {
      id: 'sch-3',
      day: 2,
      title: 'Pine Ridge Hike & Cold Plunge',
      subtitle: 'Clear heads, mountain air & espresso tonic',
      startIso: addDaysAndSetTime(startDate, 1, 10, 30),
      endIso: addDaysAndSetTime(startDate, 1, 13, 30),
      location: 'North Ridge Trail',
      accent: 'teal',
      icon: 'mountain',
    },
    {
      id: 'sch-4',
      day: 2,
      title: 'Golden Hour Cocktails',
      subtitle: 'Pre-game tasting on the upper terrace',
      startIso: addDaysAndSetTime(startDate, 1, 17, 30),
      endIso: addDaysAndSetTime(startDate, 1, 19, 30),
      location: 'Sky Terrace',
      accent: 'cyan',
      icon: 'wine',
    },
    {
      id: 'sch-5',
      day: 2,
      title: 'Neon Night',
      subtitle: 'Late-night set, glow accents & midnight toast',
      startIso: addDaysAndSetTime(startDate, 1, 21, 30),
      endIso: addDaysAndSetTime(startDate, 2, 2, 0),
      location: `${TRIP_DATA.villaName} Main Hall`,
      dressCode: 'Midnight black + a flash of neon',
      accent: 'magenta',
      highlight: true,
      icon: 'sparkles',
    },
    {
      id: 'sch-6',
      day: 3,
      title: 'Recovery Brunch & Polaroids',
      subtitle: 'Eggs, strong coffee & group sign-off',
      startIso: addDaysAndSetTime(startDate, 2, 10, 0),
      endIso: addDaysAndSetTime(startDate, 2, 11, 30),
      location: 'Sunroom',
      accent: 'gold',
      icon: 'coffee',
    },
    {
      id: 'sch-7',
      day: 3,
      title: 'Checkout & Descent',
      subtitle: 'Pack up, settle tabs & convoy back',
      startIso: addDaysAndSetTime(startDate, 2, 12, 0),
      endIso: addDaysAndSetTime(startDate, 2, 13, 0),
      location: 'Villa Gate',
      accent: 'cyan',
      icon: 'car',
    },
  ]
}

export const INITIAL_MOMENTS: Photo[] = [
  {
    id: 'mom-1',
    title: 'Midnight Ridge',
    caption: 'First lights up on the valley rim',
    dayLabel: 'PREVIEW · 01',
    takenBy: TRIP_DATA.groom,
    aspectRatio: 'tall',
    gradient:
      'linear-gradient(145deg, #0B1026 0%, #1E1B4B 48%, rgba(255,46,147,0.52) 100%)',
  },
  {
    id: 'mom-2',
    title: 'Neon Night',
    caption: 'Saturday after dark — black & electric',
    dayLabel: 'PREVIEW · 02',
    takenBy: '[NAME 2]',
    aspectRatio: 'square',
    gradient:
      'linear-gradient(145deg, #121A3D 0%, #0F2942 46%, rgba(34,211,238,0.48) 100%)',
  },
  {
    id: 'mom-3',
    title: 'Gold Hour Deck',
    caption: 'Warm amber & cold glasses before dusk',
    dayLabel: 'PREVIEW · 03',
    takenBy: '[NAME 3]',
    aspectRatio: 'portrait',
    gradient:
      'linear-gradient(145deg, #171530 0%, #2D1E2F 55%, rgba(212,175,55,0.55) 100%)',
  },
  {
    id: 'mom-4',
    title: 'Pine Mist Morning',
    caption: 'Day 2 trail climb above the clouds',
    dayLabel: 'PREVIEW · 04',
    takenBy: '[NAME 4]',
    aspectRatio: 'landscape',
    gradient:
      'linear-gradient(145deg, #0B1026 0%, #0E2A38 52%, rgba(20,184,166,0.48) 100%)',
  },
  {
    id: 'mom-5',
    title: 'Vinyl & Firepit',
    caption: 'Day 1 smoke, embers, and loud laughs',
    dayLabel: 'PREVIEW · 05',
    takenBy: '[NAME 5]',
    aspectRatio: 'portrait',
    gradient:
      'linear-gradient(145deg, #14122B 0%, #331B24 55%, rgba(255,122,89,0.5) 100%)',
  },
  {
    id: 'mom-6',
    title: 'Last Espresso',
    caption: 'Sunday morning sun across the ridge',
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

    charges.push(
      {
        id: `chg-${guest.id}-villa`,
        guestId: guest.id,
        title: 'Villa 2-Night Share',
        amount: isGroom ? 0 : 9500,
        currency: 'INR',
        dueDateLabel: 'Due 5 Dec',
        status: isGroom || isOrganiser ? 'confirmed' : 'confirmed',
      },
      {
        id: `chg-${guest.id}-bar`,
        guestId: guest.id,
        title: 'Bar & Mixology Kitty',
        amount: 4200,
        currency: 'INR',
        dueDateLabel: 'Due 8 Dec',
        status: isOrganiser
          ? 'confirmed'
          : guest.id === 'guest-3' || guest.id === 'guest-4'
            ? 'marked_paid'
            : 'unpaid',
      },
      {
        id: `chg-${guest.id}-neon`,
        guestId: guest.id,
        title: 'Neon Night & Mountain Transfer',
        amount: 2800,
        currency: 'INR',
        dueDateLabel: 'Due 10 Dec',
        status: isGroom ? 'confirmed' : 'unpaid',
      },
    )
  }
  return charges
}

export function buildInitialPolls(): Poll[] {
  const { startDate } = getResolvedTripWindow()
  const closeSoon = new Date(startDate.getTime() - 4 * 86400000).toISOString()
  const closeMid = new Date(startDate.getTime() - 2 * 86400000).toISOString()
  const closeNight = new Date(startDate.getTime() - 1 * 86400000).toISOString()

  return [
    {
      id: 'poll-1',
      question: 'Day 1 fireside dinner style?',
      closesAtIso: closeSoon,
      options: [
        { id: 'p1-a', label: 'Smoked tandoor & wood-fired flatbreads' },
        { id: 'p1-b', label: 'Smash burgers & loaded fries bar' },
        { id: 'p1-c', label: 'Mountain trout & garlic herb grill' },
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
      question: 'Neon Night sound after midnight?',
      closesAtIso: closeMid,
      options: [
        { id: 'p2-a', label: 'Melodic techno & synthwave' },
        { id: 'p2-b', label: '2000s hip-hop & throwback anthems' },
        { id: 'p2-c', label: 'Back-to-back crew roulette' },
      ],
      votes: [
        { pollId: 'poll-2', optionId: 'p2-b', guestId: 'guest-1' },
        { pollId: 'poll-2', optionId: 'p2-a', guestId: 'guest-2' },
        { pollId: 'poll-2', optionId: 'p2-c', guestId: 'guest-7' },
        { pollId: 'poll-2', optionId: 'p2-a', guestId: 'guest-8' },
        { pollId: 'poll-2', optionId: 'p2-b', guestId: 'guest-9' },
      ],
    },
    {
      id: 'poll-3',
      question: 'Day 2 morning pace before cocktails?',
      closesAtIso: closeNight,
      options: [
        { id: 'p3-a', label: 'Full ridge hike + cold plunge' },
        { id: 'p3-b', label: 'Slow terrace brunch & board games' },
      ],
      votes: [
        { pollId: 'poll-3', optionId: 'p3-a', guestId: 'guest-3' },
        { pollId: 'poll-3', optionId: 'p3-a', guestId: 'guest-4' },
        { pollId: 'poll-3', optionId: 'p3-b', guestId: 'guest-5' },
        { pollId: 'poll-3', optionId: 'p3-a', guestId: 'guest-6' },
        { pollId: 'poll-3', optionId: 'p3-b', guestId: 'guest-7' },
      ],
    },
  ]
}

function toIcsTimestamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

export function buildTripIcsContent(): string {
  const { startDate, endDate } = getResolvedTripWindow()
  const nowStamp = toIcsTimestamp(new Date())
  const summary = `${TRIP_DATA.groom} Bachelor Weekend`
  const location = `${TRIP_DATA.villaName}, ${TRIP_DATA.place} (${TRIP_DATA.address})`
  const description = `Private bachelor weekend at ${TRIP_DATA.villaName}. Host: ${TRIP_DATA.hostPhone} | Organiser: ${TRIP_DATA.organiserPhone}`

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BachParty//MidnightMountainNeon//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:bach-weekend-${startDate.getTime()}@bachparty.local`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${toIcsTimestamp(startDate)}`,
    `DTEND:${toIcsTimestamp(endDate)}`,
    `SUMMARY:${summary}`,
    `LOCATION:${location}`,
    `DESCRIPTION:${description}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
}
