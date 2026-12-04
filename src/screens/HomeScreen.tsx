import { motion } from 'framer-motion'
import { ArrowUpRight, Check, MapPin, X } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { CountdownTile } from '../components/CountdownTile'
import { CrewSheet } from '../components/CrewSheet'
import { CrewTile } from '../components/CrewTile'
import { NextUpTile } from '../components/NextUpTile'
import { Poster } from '../components/Poster'
import { StaySheet } from '../components/StaySheet'
import {
  formatShortDate,
  formatStayDates,
  tripRepo,
  useSession,
  useToast,
  useTripSettings,
  type Guest,
  type OfficialImage,
  type Photo,
  type RsvpStatus,
  type ScheduleItem,
} from '../data'
import { notifyRepoError } from '../lib/errors'
import { usePerfBudget } from '../lib/perf'
import { usePollingRefresh } from '../lib/usePollingRefresh'

const RSVP_CONFETTI = [
  { id: 0, x: -44, y: -38, rot: -32, color: '#14B8A6' },
  { id: 1, x: -16, y: -52, rot: 22, color: '#22D3EE' },
  { id: 2, x: 18, y: -50, rot: -18, color: '#D4AF37' },
  { id: 3, x: 46, y: -36, rot: 40, color: '#FF2E93' },
  { id: 4, x: -30, y: -22, rot: 55, color: '#22D3EE' },
  { id: 5, x: 30, y: -20, rot: -48, color: '#14B8A6' },
] as const

function RevealTile({
  children,
  className = '',
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  const { isConstrained } = usePerfBudget()

  return (
    <motion.div
      initial={isConstrained ? false : { opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: 0.42,
        delay: isConstrained ? 0 : delay,
        ease: 'easeOut',
      }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function HomeScreen() {
  const { activeGuestId, isLoggedIn, openLoginSheet } = useSession()
  const { showToast } = useToast()
  const settings = useTripSettings()
  const { isConstrained } = usePerfBudget()

  const [guests, setGuests] = useState<Guest[]>([])
  const [schedule, setSchedule] = useState<ScheduleItem[]>([])
  const [officialHighlights, setOfficialHighlights] = useState<OfficialImage[]>(
    [],
  )
  const [latestUploads, setLatestUploads] = useState<Photo[]>([])
  const [stayOpen, setStayOpen] = useState(false)
  const [crewOpen, setCrewOpen] = useState(false)
  const [rsvpBurstKey, setRsvpBurstKey] = useState(0)

  const loadHomeData = useCallback(async () => {
    const [g, s, official, uploads] = await Promise.all([
      tripRepo.getGuests(),
      tripRepo.getSchedule(),
      tripRepo.getOfficialImages(),
      tripRepo.listPhotos(),
    ])
    return { g, s, official, uploads }
  }, [])

  useEffect(() => {
    let active = true
    void loadHomeData()
      .then(({ g, s, official, uploads }) => {
        if (!active) return
        setGuests(g)
        setSchedule(s)
        setOfficialHighlights(official)
        setLatestUploads(uploads.slice(0, 6))
      })
      .catch((err) => {
        if (!active) return
        notifyRepoError(err, { showToast })
      })
    return () => {
      active = false
    }
  }, [loadHomeData, showToast])

  usePollingRefresh(async () => {
    try {
      const [g, s] = await Promise.all([
        tripRepo.getGuests(),
        tripRepo.getSchedule(),
      ])
      setGuests(g)
      setSchedule(s)
    } catch {
      // Silent on background refresh
    }
  }, 20000)

  const stayDates = formatStayDates(settings.departIso, settings.homeIso)
  const rsvpDeadlineLabel = `RSVP by ${formatShortDate(settings.rsvpDeadlineIso)}`

  const confirmedGuests = guests.filter((g) => g.rsvp === 'in')
  const myGuest =
    isLoggedIn && activeGuestId
      ? guests.find((g) => g.id === activeGuestId)
      : undefined
  const myRsvp: RsvpStatus = myGuest?.rsvp ?? 'pending'

  const handleRsvp = (status: 'in' | 'out') => {
    if (!isLoggedIn || !activeGuestId) {
      openLoginSheet((guest) => {
        void tripRepo
          .updateGuestRsvp(guest.id, status)
          .then((updated) => {
            setGuests(updated)
            if (status === 'in' && !isConstrained) {
              setRsvpBurstKey((k) => k + 1)
            }
          })
          .catch((err) => {
            notifyRepoError(err, { showToast, openLoginSheet })
          })
      })
      return
    }
    void tripRepo
      .updateGuestRsvp(activeGuestId, status)
      .then((updated) => {
        setGuests(updated)
        if (status === 'in' && !isConstrained) {
          setRsvpBurstKey((k) => k + 1)
        }
      })
      .catch((err) => {
        notifyRepoError(err, { showToast, openLoginSheet })
      })
  }

  return (
    <div className="mx-auto w-full max-w-[390px] px-4 pt-4 pb-32">
      {/* Shorter Hero Poster */}
      <Poster variant="hero" />

      {/* Playful classy tagline */}
      <p className="caps-label mt-3 text-center text-[10px] tracking-[0.26em] text-gold/85">
        The Final Weekend · {settings.place}
      </p>

      {/* 2-Column Bento Grid (consistent 8px spacing: gap-4 = 16px) */}
      <div className="mt-3 grid grid-cols-2 gap-4">
        {/* 1. Countdown (full width) */}
        <RevealTile className="col-span-2">
          <CountdownTile />
        </RevealTile>

        {/* 2. Stay tile (1 col) */}
        <RevealTile className="col-span-1" delay={0.04}>
          <motion.button
            type="button"
            onClick={() => setStayOpen(true)}
            whileTap={isConstrained ? undefined : { scale: 0.98 }}
            className="glass-card flex h-full w-full flex-col justify-between p-4 text-left"
          >
            <div className="flex w-full items-center justify-between">
              <span className="caps-label text-gold/90">Stay</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full border border-gold/30 bg-white/5 text-cyan">
                <ArrowUpRight size={14} />
              </span>
            </div>

            <div className="mt-4">
              <h2 className="font-display text-lg leading-tight font-semibold text-ivory">
                {settings.villaName}
              </h2>
              <p className="mt-1.5 flex items-center gap-1 text-xs text-muted">
                <MapPin size={12} className="shrink-0 text-magenta" />
                <span className="truncate">{settings.place}</span>
              </p>
              <p className="tabular-lining mt-1 text-xs font-medium text-ivory/85">
                {stayDates}
              </p>
            </div>

            <p className="mt-4 text-[11px] font-medium text-cyan">
              Directions & host →
            </p>
          </motion.button>
        </RevealTile>

        {/* 3. RSVP tile (1 col) */}
        <RevealTile className="col-span-1" delay={0.08}>
          <div className="glass-card relative flex h-full flex-col justify-between overflow-hidden p-4">
            {rsvpBurstKey > 0 && !isConstrained && (
              <div
                key={rsvpBurstKey}
                aria-hidden="true"
                className="pointer-events-none absolute bottom-8 left-1/2 z-20"
              >
                {RSVP_CONFETTI.map((p) => (
                  <motion.span
                    key={p.id}
                    initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
                    animate={{
                      x: p.x,
                      y: p.y,
                      opacity: [1, 1, 0],
                      rotate: p.rot,
                    }}
                    transition={{ duration: 0.75, ease: 'easeOut' }}
                    className="absolute block h-2 w-1 rounded-xs"
                    style={{ backgroundColor: p.color }}
                  />
                ))}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-1">
                <span className="caps-label text-gold/90">RSVP</span>
                <span className="tabular-lining text-[11px] font-medium text-teal">
                  {confirmedGuests.length} of{' '}
                  {guests.length || settings.crewCount} in
                </span>
              </div>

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
                {rsvpDeadlineLabel}
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <motion.button
                type="button"
                whileTap={isConstrained ? undefined : { scale: 0.96 }}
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
              </motion.button>

              <motion.button
                type="button"
                whileTap={isConstrained ? undefined : { scale: 0.96 }}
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
              </motion.button>
            </div>
          </div>
        </RevealTile>

        {/* 4. Next up (full width) */}
        <RevealTile className="col-span-2" delay={0.05}>
          <NextUpTile items={schedule} />
        </RevealTile>

        {/* 5. Moments (latest uploads + official highlights) */}
        <RevealTile className="col-span-2" delay={0.06}>
          <div className="glass-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="caps-label text-gold/90">Moments</span>
              <Link
                to="/moments"
                className="text-[11px] font-medium text-cyan hover:underline"
              >
                Open wall →
              </Link>
            </div>

            <div className="no-scrollbar -mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-1">
              {latestUploads.map((photo) => {
                const uploader =
                  photo.uploaderName ??
                  guests.find((g) => g.id === photo.guestId)?.name ??
                  'Crew'
                return (
                  <Link
                    key={photo.id}
                    to="/moments"
                    className="relative flex h-44 w-56 shrink-0 snap-start flex-col justify-end overflow-hidden rounded-2xl border border-gold/35 bg-bg2"
                  >
                    <img
                      src={photo.thumbUrl}
                      alt={photo.caption || `Photo by ${uploader}`}
                      width={photo.width}
                      height={photo.height}
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    <div className="relative z-10 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 pt-8">
                      <p className="truncate text-[10.5px] font-medium text-gold">
                        {uploader}
                      </p>
                      <p className="truncate text-xs text-ivory">
                        {photo.caption || 'Fresh from Bhimtal'}
                      </p>
                    </div>
                  </Link>
                )
              })}

              {officialHighlights.map((photo) => (
                <Link
                  key={photo.id}
                  to="/moments"
                  className="relative flex h-44 w-60 shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl border border-gold/30 p-3.5"
                  style={{ background: photo.gradient }}
                >
                  <div className="flex items-center justify-between">
                    <span className="caps-label rounded-full border border-white/20 bg-black/25 px-2.5 py-0.5 text-[9.5px] text-ivory/90">
                      {photo.dayLabel}
                    </span>
                    <span className="text-[10.5px] text-ivory/80">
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
                </Link>
              ))}
            </div>
          </div>
        </RevealTile>

        {/* 6. Crew (full width — opens full-screen Meet the crew sheet) */}
        <RevealTile className="col-span-2" delay={0.07}>
          <CrewTile
            guests={guests}
            onOpenCrewSheet={() => setCrewOpen(true)}
          />
        </RevealTile>
      </div>

      <StaySheet open={stayOpen} onClose={() => setStayOpen(false)} />
      <CrewSheet
        open={crewOpen}
        guests={guests}
        onClose={() => setCrewOpen(false)}
      />
    </div>
  )
}
