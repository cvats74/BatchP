import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { useTripSettings, type Guest, type RsvpStatus } from '../data'
import { resolveCoverUrl } from '../lib/siteConfig'
import { useText } from '../lib/texts'

interface CrewSheetProps {
  open: boolean
  guests: Guest[]
  onClose: () => void
}

const SPRING_MOTION = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

const RSVP_DOT: Record<RsvpStatus, { label: string; dotClass: string }> = {
  in: { label: 'In', dotClass: 'bg-teal shadow-[0_0_8px_rgba(20,184,166,0.6)]' },
  out: { label: 'Out', dotClass: 'bg-coral' },
  pending: { label: 'Pending', dotClass: 'bg-gold/80' },
}

function CrewAvatar({
  guest,
  size = 'md',
}: {
  guest: Guest
  size?: 'sm' | 'md' | 'lg'
}) {
  const photoUrl = resolveCoverUrl(guest.photoPath)
  const sizeClass =
    size === 'lg'
      ? 'h-12 w-12 text-sm'
      : size === 'sm'
        ? 'h-6 w-6 text-[9px]'
        : 'h-10 w-10 text-xs'

  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-gold/40 bg-bg2 font-semibold tracking-wider text-ivory ${sizeClass}`}
    >
      {photoUrl ? (
        <img
          src={photoUrl}
          alt={guest.name}
          className="h-full w-full object-cover"
        />
      ) : (
        guest.initials || '?'
      )}
    </span>
  )
}

function RsvpDot({ status, guestName }: { status: RsvpStatus; guestName: string }) {
  const meta = RSVP_DOT[status]
  return (
    <span
      role="img"
      aria-label={`${guestName} RSVP: ${meta.label}`}
      title={meta.label}
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`}
    />
  )
}

function CrewRow({ guest }: { guest: Guest }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
      <div className="flex min-w-0 items-center gap-3">
        <CrewAvatar guest={guest} size="md" />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ivory">
            {guest.name}
          </p>
          <p className="truncate text-xs text-muted">
            {guest.nickname || 'Crew'}
          </p>
        </div>
      </div>

      <RsvpDot status={guest.rsvp} guestName={guest.name} />
    </div>
  )
}

export function CrewSheet({ open, guests, onClose }: CrewSheetProps) {
  const prefersReducedMotion = useReducedMotion()
  const settings = useTripSettings()
  const eyebrow = useText('crew.eyebrow')
  const title = useText('crew.title')

  const grooms = guests.filter((g) => g.role === 'groom')
  const organisers = guests.filter((g) => g.role === 'organiser')
  const crew = guests.filter((g) => g.role === 'crew')
  const extraGuests = guests.filter((g) => g.role === 'guest')

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Meet the crew"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
          transition={SPRING_MOTION}
          className="fixed inset-0 z-50 flex h-[100dvh] flex-col overflow-y-auto bg-bg/98"
        >
          <div className="mx-auto w-full max-w-[390px] px-4 pt-[max(18px,env(safe-area-inset-top))] pb-[max(32px,env(safe-area-inset-bottom))]">
            <header className="mb-5 flex items-start justify-between gap-3">
              <div>
                <p className="caps-label text-gold/90">{eyebrow}</p>
                <h2 className="mt-1 font-display text-3xl font-semibold text-ivory">
                  {title}
                </h2>
                <p className="mt-1 text-xs text-muted">
                  {guests.length || settings.crewCount} attending the weekend
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close crew sheet"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-gold/30 bg-white/6 text-ivory"
              >
                <X size={18} />
              </button>
            </header>

            <div className="space-y-5">
              {grooms.length > 0 && (
                <section aria-label="Groom" className="space-y-2">
                  {grooms.map((groom) => (
                    <div
                      key={groom.id}
                      className="glass-card flex items-center justify-between gap-3 p-4"
                      style={{
                        background:
                          'linear-gradient(145deg, rgba(212,175,55,0.12) 0%, rgba(18,26,61,0.85) 100%)',
                      }}
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <CrewAvatar guest={groom} size="lg" />
                        <div className="min-w-0">
                          <p className="caps-label text-[10px] text-gold/90">
                            Groom
                          </p>
                          <h3 className="truncate font-display text-xl font-semibold text-ivory">
                            {groom.name}
                          </h3>
                          {groom.nickname && (
                            <p className="truncate text-xs text-muted">
                              {groom.nickname}
                            </p>
                          )}
                        </div>
                      </div>
                      <RsvpDot status={groom.rsvp} guestName={groom.name} />
                    </div>
                  ))}
                </section>
              )}

              {organisers.length > 0 && (
                <section aria-label="Organisers" className="space-y-2">
                  <h3 className="caps-label text-gold/85">Organisers</h3>
                  <div className="space-y-2">
                    {organisers.map((person) => (
                      <CrewRow key={person.id} guest={person} />
                    ))}
                  </div>
                </section>
              )}

              {crew.length > 0 && (
                <section aria-label="Crew" className="space-y-2">
                  <h3 className="caps-label text-gold/85">Crew</h3>
                  <div className="space-y-2">
                    {crew.map((person) => (
                      <CrewRow key={person.id} guest={person} />
                    ))}
                  </div>
                </section>
              )}

              {extraGuests.length > 0 && (
                <section aria-label="Guests" className="space-y-2">
                  <h3 className="caps-label text-gold/85">Guests</h3>
                  <div className="flex flex-wrap gap-2">
                    {extraGuests.map((person) => (
                      <span
                        key={person.id}
                        className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] py-1.5 pr-3 pl-1.5 text-xs font-medium text-ivory"
                      >
                        <CrewAvatar guest={person} size="sm" />
                        <span>{person.name}</span>
                        <RsvpDot status={person.rsvp} guestName={person.name} />
                      </span>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
