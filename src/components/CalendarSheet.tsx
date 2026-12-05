import { CalendarPlus, ExternalLink, Smartphone, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  tripRepo,
  useSession,
  useToast,
  useTripSettings,
  type ScheduleItem,
} from '../data'
import {
  buildGoogleCalendarUrl,
  buildIcsCalendar,
  buildWholeTripCalendarEvent,
  downloadIcsFile,
  scheduleItemToCalendarEvent,
} from '../lib/calendar'

export type CalendarSheetTarget =
  | { kind: 'trip' }
  | { kind: 'item'; item: ScheduleItem }

interface CalendarSheetProps {
  target: CalendarSheetTarget | null
  onClose: () => void
}

function formatSubtitle(target: CalendarSheetTarget, fallbackTitle: string): string {
  if (target.kind === 'trip') {
    return `${fallbackTitle} · whole weekend`
  }
  const timeStr = new Date(target.item.startIso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
  return `${target.item.title} · ${timeStr}`
}

export function CalendarSheet({ target, onClose }: CalendarSheetProps) {
  const { isLoggedIn } = useSession()
  const { showToast } = useToast()
  const settings = useTripSettings()
  const [busyIcs, setBusyIcs] = useState(false)

  useEffect(() => {
    if (!target) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [target, onClose])

  if (!target || typeof document === 'undefined') return null

  const handleGoogleCalendar = () => {
    if (target.kind === 'trip') {
      const tripEvent = buildWholeTripCalendarEvent(settings, isLoggedIn)
      const url = buildGoogleCalendarUrl({
        title: tripEvent.title,
        startIso: tripEvent.startIso,
        endIso: tripEvent.endIso,
        location: tripEvent.location,
        details: tripEvent.description,
      })
      window.open(url, '_blank', 'noopener,noreferrer')
    } else {
      const itemEvent = scheduleItemToCalendarEvent(target.item)
      const url = buildGoogleCalendarUrl({
        title: itemEvent.title,
        startIso: itemEvent.startIso,
        endIso: itemEvent.endIso,
        location: itemEvent.location,
        details: itemEvent.description,
      })
      window.open(url, '_blank', 'noopener,noreferrer')
    }
    onClose()
  }

  const handleAppleOutlook = async () => {
    if (busyIcs) return

    if (!import.meta.env.DEV) {
      const path =
        target.kind === 'trip'
          ? '/api/calendar.ics'
          : `/api/calendar.ics?id=${encodeURIComponent(target.item.id)}`
      const fullUrl = `${window.location.origin}${path}`
      window.location.assign(fullUrl)
      onClose()
      return
    }

    // DEV fallback: /api serverless route is not served by Vite dev server
    setBusyIcs(true)
    try {
      if (target.kind === 'trip') {
        const schedule = await tripRepo.getSchedule()
        const events =
          schedule.length > 0
            ? schedule.map(scheduleItemToCalendarEvent)
            : [buildWholeTripCalendarEvent(settings, isLoggedIn)]
        const ics = buildIcsCalendar(events, settings.title)
        downloadIcsFile(ics, 'monty-weekend.ics')
        showToast('Downloaded all events (.ics) in dev mode.', 'success')
      } else {
        const ics = buildIcsCalendar(
          [scheduleItemToCalendarEvent(target.item)],
          settings.title,
        )
        downloadIcsFile(ics, 'monty-weekend-event.ics')
        showToast('Downloaded event (.ics) in dev mode.', 'success')
      }
      onClose()
    } catch {
      showToast('Could not generate calendar file.', 'error')
    } finally {
      setBusyIcs(false)
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add to calendar"
      className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4"
    >
      <button
        type="button"
        aria-label="Close calendar options"
        onClick={onClose}
        className="fixed inset-0 bg-black/72 backdrop-blur-xs"
      />

      <div className="glass-pill relative z-10 w-full max-w-[390px] rounded-t-[28px] border-b-0 !bg-[#0B1026]/96 px-5 pt-3 pb-[max(26px,env(safe-area-inset-bottom))] sm:rounded-[28px] sm:border-b sm:pb-6">
        <div className="mb-3 flex justify-center sm:hidden">
          <span className="h-1 w-10 rounded-full bg-ivory/25" />
        </div>

        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="caps-label flex items-center gap-1.5 text-gold/90">
              <CalendarPlus size={12} className="text-magenta" />
              <span>Add to calendar</span>
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-ivory">
              Save the dates
            </h2>
            <p className="mt-1 text-xs text-muted">
              {formatSubtitle(target, settings.title)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-gold/25 bg-white/5 text-muted hover:text-ivory"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={handleGoogleCalendar}
            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border border-cyan/45 bg-cyan/12 px-4 text-left text-xs font-medium text-ivory transition-colors hover:bg-cyan/20"
          >
            <span className="flex items-center gap-2.5">
              <ExternalLink size={15} className="shrink-0 text-cyan" />
              <span>
                <span className="block text-sm font-semibold text-ivory">
                  Google Calendar
                </span>
                <span className="block text-[11px] text-muted">
                  {target.kind === 'trip'
                    ? 'Whole weekend as one event'
                    : 'Opens prefilled event'}
                </span>
              </span>
            </span>
          </button>

          <button
            type="button"
            disabled={busyIcs}
            onClick={() => void handleAppleOutlook()}
            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border border-magenta/45 bg-magenta/12 px-4 text-left text-xs font-medium text-ivory transition-colors hover:bg-magenta/20 disabled:opacity-50"
          >
            <span className="flex items-center gap-2.5">
              <Smartphone size={15} className="shrink-0 text-magenta" />
              <span>
                <span className="block text-sm font-semibold text-ivory">
                  {target.kind === 'trip'
                    ? 'Apple / Outlook (all events)'
                    : 'Apple / Outlook'}
                </span>
                <span className="block text-[11px] text-muted">
                  {busyIcs
                    ? 'Generating .ics...'
                    : target.kind === 'trip'
                      ? 'Imports full live schedule (.ics)'
                      : 'Imports this event (.ics)'}
                </span>
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
