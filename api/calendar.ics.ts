import type { IncomingMessage, ServerResponse } from 'node:http'

interface ScheduleRow {
  id: string
  day: number
  title: string
  subtitle: string
  start_at: string
  end_at: string | null
  location: string
  dress_code: string | null
  sort_order: number
}

interface TripSettingRow {
  value?: {
    title?: string
    villa_name?: string
    place?: string
    meeting_point?: string
    depart_at?: string
    home_at?: string
  }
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

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

/**
 * Folds an iCalendar content line to <= 75 UTF-8 octets per RFC 5545 §3.1
 * without splitting multi-byte UTF-8 characters.
 */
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
    const limit = chunks.length === 0 ? 75 : 74 // subsequent lines start with 1 space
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

function formatUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
}

function formatIstLocalStamp(iso: string): string {
  const ms = new Date(iso).getTime()
  const ist = new Date((Number.isNaN(ms) ? Date.now() : ms) + IST_OFFSET_MS)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${ist.getUTCFullYear()}${pad(ist.getUTCMonth() + 1)}${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}${pad(ist.getUTCMinutes())}${pad(ist.getUTCSeconds())}`
}

async function fetchSupabaseJson<T>(
  baseUrl: string,
  anonKey: string,
  path: string,
): Promise<T> {
  const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      Accept: 'application/json',
    },
  })
  if (!res.ok) {
    throw new Error(`Supabase REST error ${res.status}`)
  }
  return (await res.json()) as T
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const rawUrl = process.env.VITE_SUPABASE_URL?.trim()
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim()

  if (!rawUrl || !anonKey) {
    res.statusCode = 500
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('Calendar service is missing Supabase configuration.')
    return
  }

  const supabaseUrl = rawUrl.replace(/\/+$/, '')
  const reqUrl = new URL(req.url || '/', 'https://localhost')
  const itemId = reqUrl.searchParams.get('id')?.trim() || ''

  try {
    const scheduleQuery = itemId
      ? `schedule_items?id=eq.${encodeURIComponent(itemId)}&select=id,day,title,subtitle,start_at,end_at,location,dress_code,sort_order&limit=1`
      : 'schedule_items?select=id,day,title,subtitle,start_at,end_at,location,dress_code,sort_order&order=day.asc,sort_order.asc,start_at.asc'

    const [settingsRows, scheduleRows] = await Promise.all([
      fetchSupabaseJson<TripSettingRow[]>(
        supabaseUrl,
        anonKey,
        'site_settings?key=eq.trip&select=value&limit=1',
      ),
      fetchSupabaseJson<ScheduleRow[]>(supabaseUrl, anonKey, scheduleQuery),
    ])

    const trip = settingsRows[0]?.value ?? {}
    const calTitle = trip.title?.trim() || "Monty's Bachelor Weekend"
    const defaultPlace = [trip.villa_name?.trim(), trip.place?.trim()]
      .filter(Boolean)
      .join(', ')
    const dtStamp = formatUtcStamp(new Date())

    const lines: string[] = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//BachParty//MidnightMountainNeon//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:${escapeIcsText(calTitle)}`,
      'X-WR-TIMEZONE:Asia/Kolkata',
      ...ASIA_KOLKATA_VTIMEZONE,
    ]

    if (scheduleRows.length > 0) {
      for (const item of scheduleRows) {
        const startMs = new Date(item.start_at).getTime()
        const endIso =
          item.end_at ||
          new Date(
            (Number.isNaN(startMs) ? Date.now() : startMs) + 90 * 60000,
          ).toISOString()

        const descParts = [item.subtitle?.trim()]
        if (item.dress_code?.trim()) {
          descParts.push(`Dress code: ${item.dress_code.trim()}`)
        }
        const description = descParts.filter(Boolean).join('\n')
        const location = item.location?.trim() || defaultPlace

        lines.push('BEGIN:VEVENT')
        lines.push(`UID:schedule-${item.id}@monty-bach-weekend`)
        lines.push(`DTSTAMP:${dtStamp}`)
        lines.push(
          `DTSTART;TZID=Asia/Kolkata:${formatIstLocalStamp(item.start_at)}`,
        )
        lines.push(`DTEND;TZID=Asia/Kolkata:${formatIstLocalStamp(endIso)}`)
        lines.push(`SUMMARY:${escapeIcsText(item.title)}`)
        if (location) {
          lines.push(`LOCATION:${escapeIcsText(location)}`)
        }
        if (description) {
          lines.push(`DESCRIPTION:${escapeIcsText(description)}`)
        }
        lines.push('END:VEVENT')
      }
    } else if (!itemId) {
      const departAt = trip.depart_at || '2026-12-11T10:00:00+05:30'
      const homeAt = trip.home_at || '2026-12-13T18:00:00+05:30'
      const meeting = trip.meeting_point?.trim() || "Monty's den"

      lines.push('BEGIN:VEVENT')
      lines.push('UID:trip-whole-weekend@monty-bach-weekend')
      lines.push(`DTSTAMP:${dtStamp}`)
      lines.push(`DTSTART;TZID=Asia/Kolkata:${formatIstLocalStamp(departAt)}`)
      lines.push(`DTEND;TZID=Asia/Kolkata:${formatIstLocalStamp(homeAt)}`)
      lines.push(`SUMMARY:${escapeIcsText(calTitle)}`)
      if (defaultPlace) {
        lines.push(`LOCATION:${escapeIcsText(defaultPlace)}`)
      }
      lines.push(
        `DESCRIPTION:${escapeIcsText(`Gather at ${meeting}. Full weekend itinerary.`)}`,
      )
      lines.push('END:VEVENT')
    } else {
      res.statusCode = 404
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.end('Schedule item not found.')
      return
    }

    lines.push('END:VCALENDAR')

    const body = lines.map(foldIcsLine).join('\r\n') + '\r\n'
    const filename = itemId ? 'monty-weekend-event.ics' : 'monty-weekend.ics'

    res.statusCode = 200
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`)
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60')
    res.end(body)
  } catch {
    res.statusCode = 502
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('Unable to generate calendar feed.')
  }
}
