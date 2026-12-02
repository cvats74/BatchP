import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, Check, MapPin, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { CountdownTile } from '../components/CountdownTile'
import { CrewTile } from '../components/CrewTile'
import { NextUpTile } from '../components/NextUpTile'
import { Poster } from '../components/Poster'
import { StaySheet } from '../components/StaySheet'
import { tripRepo } from '../data/mockRepo'
import { useSession } from '../data/sessionContext'
import {
  TRIP_DATA,
  formatStayDates,
  getResolvedTripWindow,
} from '../data/trip'
import type { Guest, Photo, RsvpStatus, ScheduleItem } from '../data/types'

function RevealTile({
  children,
  className = '',
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  const prefersReducedMotion = useReducedMotion()

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.42, delay: prefersReducedMotion ? 0 : delay, ease: 'easeOut' }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function HomeScreen() {
  const { activeGuestId, isLoggedIn, openLoginSheet } = useSession()
  const [guests, setGuests] = useState<Guest[]>([])
  const [schedule, setSchedule] = useState<ScheduleItem[]>([])
  const [moments, setMoments] = useState<Photo[]>([])
  const [stayOpen, setStayOpen] = useState(false)

  useEffect(() => {
    let active = true
    void Promise.all([
      tripRepo.getGuests(),
      tripRepo.getSchedule(),
      tripRepo.getMoments(),
    ]).then(([g, s, m]) => {
      if (!active) return
      setGuests(g)
      setSchedule(s)
      setMoments(m)
    })
    return () => {
      active = false
    }
  }, [])

  const { startDate, endDate } = getResolvedTripWindow()
  const stayDates = formatStayDates(startDate, endDate)

  const confirmedGuests = guests.filter((g) => g.rsvp === 'in')
  const myGuest = isLoggedIn ? guests.find((g) => g.id === activeGuestId) : undefined
  const myRsvp: RsvpStatus = myGuest?.rsvp ?? 'pending'

  const handleRsvp = (status: 'in' | 'out') => {
    if (!isLoggedIn) {
      openLoginSheet((guest) => {
        void tripRepo.updateGuestRsvp(guest.id, status).then((updated) => {
          setGuests(updated)
        })
      })
      return
    }
    void tripRepo.updateGuestRsvp(activeGuestId, status).then((updated) => {
      setGuests(updated)
    })
  }

  return (
    <div className="mx-auto w-full max-w-[390px] px-4 pt-3 pb-32">
      {/* Shorter Hero Poster */}
      <Poster variant="hero" />

      {/* 2-Column Bento Grid */}
      <div className="mt-3.5 grid grid-cols-2 gap-3">
        {/* 1. Countdown (full width) */}
        <RevealTile className="col-span-2">
          <CountdownTile />
        </RevealTile>

        {/* 2. Stay tile (1 col) */}
        <RevealTile className="col-span-1" delay={0.04}>
          <button
            type="button"
            onClick={() => setStayOpen(true)}
            className="glass-card flex h-full w-full flex-col justify-between p-4 text-left transition-transform active:scale-[0.98]"
          >
            <div className="flex w-full items-center justify-between">
              <span className="caps-label text-gold/90">Stay</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full border border-gold/30 bg-white/5 text-cyan">
                <ArrowUpRight size={14} />
              </span>
            </div>

            <div className="mt-4">
              <h2 className="font-display text-lg leading-tight font-semibold text-ivory">
                {TRIP_DATA.villaName}
              </h2>
              <p className="mt-1.5 flex items-center gap-1 text-xs text-muted">
                <MapPin size={12} className="shrink-0 text-magenta" />
                <span className="truncate">{TRIP_DATA.place}</span>
              </p>
              <p className="tabular-lining mt-1 text-xs font-medium text-ivory/85">
                {stayDates}
              </p>
            </div>

            <p className="mt-4 text-[11px] font-medium text-cyan">
              Directions & host →
            </p>
          </button>
        </RevealTile>

        {/* 3. RSVP tile (1 col) */}
        <RevealTile className="col-span-1" delay={0.08}>
          <div className="glass-card flex h-full flex-col justify-between p-4">
            <div>
              <div className="flex items-center justify-between gap-1">
                <span className="caps-label text-gold/90">RSVP</span>
                <span className="tabular-lining text-[11px] font-medium text-teal">
                  {confirmedGuests.length} of {guests.length || TRIP_DATA.crewCount} in
                </span>
              </div>

              {/* Avatar stack */}
              <div className="mt-3 flex items-center -space-x-2">
                {confirmedGuests.slice(0, 4).map((g) => (
                  <span
                    key={g.id}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-gold/45 bg-bg2 text-[10px] font-semibold text-ivory"
                  >
                    {g.initials}
                  </span>
                ))}
                {confirmedGuests.length > 4 && (
                  <span className="tabular-lining flex h-7 w-7 items-center justify-center rounded-full border border-gold/35 bg-bg text-[10px] font-medium text-muted">
                    +{confirmedGuests.length - 4}
                  </span>
                )}
              </div>

              <p className="mt-2.5 text-[11px] text-muted">
                {TRIP_DATA.rsvpDeadlineLabel}
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleRsvp('in')}
                aria-pressed={myRsvp === 'in'}
                className={`flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-1.5 text-[11px] font-medium transition-colors ${
                  myRsvp === 'in'
                    ? 'border-teal/65 bg-teal/20 text-ivory'
                    : 'border-white/15 bg-white/5 text-muted hover:text-ivory'
                }`}
              >
                <Check size={11} className="shrink-0 text-teal" />
                <span>Accept</span>
              </button>

              <button
                type="button"
                onClick={() => handleRsvp('out')}
                aria-pressed={myRsvp === 'out'}
                className={`flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-1.5 text-[11px] font-medium transition-colors ${
                  myRsvp === 'out'
                    ? 'border-coral/65 bg-coral/20 text-ivory'
                    : 'border-white/15 bg-white/5 text-muted hover:text-ivory'
                }`}
              >
                <X size={11} className="shrink-0 text-coral" />
                <span>Decline</span>
              </button>
            </div>
          </div>
        </RevealTile>

        {/* 4. Next up (full width) */}
        <RevealTile className="col-span-2" delay={0.05}>
          <NextUpTile items={schedule} />
        </RevealTile>

        {/* 5. Moments (full width horizontal snap carousel) */}
        <RevealTile className="col-span-2" delay={0.06}>
          <div className="glass-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="caps-label text-gold/90">Moments</span>
              <span className="text-[11px] text-muted">Swipe reel →</span>
            </div>

            <div className="no-scrollbar -mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-1">
              {moments.map((photo) => (
                <article
                  key={photo.id}
                  className="relative flex h-44 w-60 shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl border border-gold/30 p-3.5"
                  style={{ background: photo.gradient }}
                >
                  <div className="flex items-center justify-between">
                    <span className="caps-label rounded-full border border-white/20 bg-black/25 px-2.5 py-0.5 text-[9.5px] text-ivory/90">
                      {photo.dayLabel}
                    </span>
                    <span className="text-[10.5px] text-ivory/75">
                      {photo.takenBy}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-semibold text-ivory">
                      {photo.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-ivory/80">
                      {photo.caption}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </RevealTile>

        {/* 6. Crew (full width) */}
        <RevealTile className="col-span-2" delay={0.07}>
          <CrewTile guests={guests} />
        </RevealTile>
      </div>

      {/* Draggable Stay Bottom Sheet */}
      <StaySheet open={stayOpen} onClose={() => setStayOpen(false)} />
    </div>
  )
}
