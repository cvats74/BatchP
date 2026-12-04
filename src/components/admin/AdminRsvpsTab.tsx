import { CalendarClock } from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatShortDate, useToast } from '../../data'
import { adminRepo, type AdminGuest } from '../../data/adminRepo'
import type { RsvpStatus } from '../../data/types'
import { mapRpcError } from '../../lib/errors'
import { RSVP_OPTIONS, RSVP_STYLE } from './adminUtils'

interface AdminRsvpsTabProps {
  guests: AdminGuest[]
  rsvpDeadlineIso: string
  onGuestsChange: (next: AdminGuest[]) => void
}

function formatDeadline(iso: string): string {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return formatShortDate(iso)
  return dt.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function AdminRsvpsTab({
  guests,
  rsvpDeadlineIso,
  onGuestsChange,
}: AdminRsvpsTabProps) {
  const { showToast } = useToast()
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  const counts = useMemo(() => {
    let inCount = 0
    let outCount = 0
    let pendingCount = 0
    for (const g of guests) {
      if (g.rsvp === 'in') inCount += 1
      else if (g.rsvp === 'out') outCount += 1
      else pendingCount += 1
    }
    return { inCount, outCount, pendingCount }
  }, [guests])

  const deadlineLabel = formatDeadline(rsvpDeadlineIso)

  const handleSetRsvp = async (guest: AdminGuest, status: RsvpStatus) => {
    if (guest.rsvp === status || updatingId) return
    setUpdatingId(guest.id)
    try {
      const updated = await adminRepo.setRsvp(guest.id, status)
      onGuestsChange(guests.map((g) => (g.id === updated.id ? updated : g)))
      showToast(
        `${updated.name} marked ${RSVP_STYLE[status].label}.`,
        'success',
      )
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to update RSVP.').message, 'error')
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="glass-card p-3.5">
          <p className="caps-label text-teal">In</p>
          <p className="tabular-lining mt-1 font-display text-2xl font-semibold text-ivory">
            {counts.inCount}
          </p>
        </div>
        <div className="glass-card p-3.5">
          <p className="caps-label text-coral">Out</p>
          <p className="tabular-lining mt-1 font-display text-2xl font-semibold text-ivory">
            {counts.outCount}
          </p>
        </div>
        <div className="glass-card p-3.5">
          <p className="caps-label text-gold">Pending</p>
          <p className="tabular-lining mt-1 font-display text-2xl font-semibold text-ivory">
            {counts.pendingCount}
          </p>
        </div>
        <div className="glass-card p-3.5">
          <p className="caps-label flex items-center gap-1 text-muted">
            <CalendarClock size={12} className="text-cyan" />
            <span>Deadline</span>
          </p>
          <p className="tabular-lining mt-1.5 text-sm font-medium text-ivory">
            {deadlineLabel}
          </p>
        </div>
      </div>

      {guests.length === 0 ? (
        <div className="glass-card p-6 text-center text-sm text-muted">
          No guests to track yet.
        </div>
      ) : (
        <div className="glass-card divide-y divide-white/8">
          {guests.map((guest) => {
            const busy = updatingId === guest.id
            return (
              <div
                key={guest.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gold/35 bg-bg2 text-xs font-semibold text-ivory">
                    {guest.initials || '?'}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ivory">
                      {guest.name}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {guest.role}
                      {guest.nickname && guest.nickname !== guest.name
                        ? ` · ${guest.nickname}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div
                  role="group"
                  aria-label={`RSVP status for ${guest.name}`}
                  className="grid grid-cols-3 gap-1.5 sm:w-auto"
                >
                  {RSVP_OPTIONS.map((status) => {
                    const active = guest.rsvp === status
                    return (
                      <button
                        key={status}
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSetRsvp(guest, status)}
                        aria-pressed={active}
                        className={`min-h-[44px] rounded-xl border px-3 text-xs font-medium transition-colors disabled:opacity-50 ${
                          active
                            ? RSVP_STYLE[status].className
                            : 'border-white/15 bg-white/5 text-muted hover:text-ivory'
                        }`}
                      >
                        {RSVP_STYLE[status].label}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
