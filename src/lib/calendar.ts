import { isPlaceholder } from '../data/trip'
import type { ScheduleItem, TripStaticData } from '../data/types'

export interface CalendarEventInput {
  uid: string
  title: string
  startIso: string
  endIso?: string | null
  location?: string
  description?: string
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000

const ASIA_KOLKATA_VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  'TZID:Asia/Kolkata',
  'X-LIC-LOCATION:Asia/Kolkata',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0530',
  'TZOFFSETTO:+0530',
  'TZNAME:IST',
  'DTSTART:19700101T000000',
  'END:STANDARD',
  'END:VTIMEZONE',
]

function formatUtcCompact(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
}

function formatIstLocalStamp(iso: string): string {
  const ms = new Date(iso).getTime()
  const ist = new Date((Number.isNaN(ms) ? Date.now() : ms) + IST_OFFSET_MS)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${ist.getUTCFullYear()}${pad(ist.getUTCMonth() + 1)}${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}${pad(ist.getUTCMinutes())}${pad(ist.getUTCSeconds())}`
}

function resolveEndIso(startIso: string, endIso?: string | null): string {
  if (endIso) return endIso
  const startMs = new Date(startIso).getTime()
  return new Date(
    (Number.isNaN(startMs) ? Date.now() : startMs) + 90 * 60000,
  ).toISOString()
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

function foldIcsLine(line: string): string {
  const encoder = new TextEncoder()
  if (encoder.encode(line).length <= 75) {
    return line
  }
  const chunks: string[] = []
  let current = ''
  let currentBytes = 0

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length
    const limit = chunks.length === 0 ? 75 : 74
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current)
      current = ch
      currentBytes = chBytes
    } else {
      current += ch
      currentBytes += chBytes
    }
  }
  if (current.length > 0) {
    chunks.push(current)
  }
  return chunks.join('\r\n ')
}

export function buildGoogleCalendarUrl(event: {
  title: string
  startIso: string
  endIso?: string | null
  location?: string
  details?: string
}): string {
  const endIso = resolveEndIso(event.startIso, event.endIso)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${formatUtcCompact(event.startIso)}/${formatUtcCompact(endIso)}`,
  })
  if (event.location?.trim()) {
    params.set('location', event.location.trim())
  }
  if (event.details?.trim()) {
    params.set('details', event.details.trim())
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

export function buildWholeTripCalendarEvent(
  settings: TripStaticData,
  includeMapsUrl: boolean,
): CalendarEventInput {
  const location = `${settings.villaName}, ${settings.place}`
  const mapsSuffix =
    includeMapsUrl && !isPlaceholder(settings.mapsUrl)
      ? `\nMaps: ${settings.mapsUrl}`
      : ''
  return {
    uid: 'trip-whole-weekend@monty-bach-weekend',
    title: settings.title,
    startIso: settings.departIso,
    endIso: settings.homeIso,
    location,
    description: `Gather at ${settings.meetingPoint}.${mapsSuffix}`,
  }
}

export function scheduleItemToCalendarEvent(
  item: ScheduleItem,
): CalendarEventInput {
  const detailsParts = [item.subtitle?.trim()]
  if (item.dressCode?.trim()) {
    detailsParts.push(`Dress code: ${item.dressCode.trim()}`)
  }
  return {
    uid: `schedule-${item.id}@monty-bach-weekend`,
    title: item.title,
    startIso: item.startIso,
    endIso: resolveEndIso(item.startIso, item.endIso),
    location: item.location,
    description: detailsParts.filter(Boolean).join('\n'),
  }
}

export function buildIcsCalendar(
  events: CalendarEventInput[],
  calendarName: string,
): string {
  const dtStamp = formatUtcCompact(new Date().toISOString())
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BachParty//MidnightMountainNeon//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    'X-WR-TIMEZONE:Asia/Kolkata',
    ...ASIA_KOLKATA_VTIMEZONE,
  ]

  for (const ev of events) {
    const endIso = resolveEndIso(ev.startIso, ev.endIso)
    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${ev.uid}`)
    lines.push(`DTSTAMP:${dtStamp}`)
    lines.push(`DTSTART;TZID=Asia/Kolkata:${formatIstLocalStamp(ev.startIso)}`)
    lines.push(`DTEND;TZID=Asia/Kolkata:${formatIstLocalStamp(endIso)}`)
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`)
    if (ev.location?.trim()) {
      lines.push(`LOCATION:${escapeIcsText(ev.location.trim())}`)
    }
    if (ev.description?.trim()) {
      lines.push(`DESCRIPTION:${escapeIcsText(ev.description.trim())}`)
    }
    lines.push('END:VEVENT')
  }

  lines.push('END:VCALENDAR')
  return lines.map(foldIcsLine).join('\r\n') + '\r\n'
}

export function downloadIcsFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}
