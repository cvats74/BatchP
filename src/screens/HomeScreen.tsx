import { motion } from 'framer-motion'
import { ArrowUpRight, Check, MapPin, X } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { CountdownTile } from '../components/CountdownTile'
import { CrewSheet } from '../components/CrewSheet'
import { CrewTile } from '../components/CrewTile'
import { EmptyMomentsCard } from '../components/EmptyMomentsCard'
import { NextUpTile } from '../components/NextUpTile'
import { Poster } from '../components/Poster'
import { ProfileButton } from '../components/ProfileMenu'
import { StaySheet } from '../components/StaySheet'
import { UploadSheet } from '../components/UploadSheet'
import {
  formatShortDate,
  formatStayDates,
  tripRepo,
  useAppearance,
  useLayout,
  useSession,
  useToast,
  useTripSettings,
  type Guest,
  type HomeTileConfig,
  type Photo,
  type RsvpStatus,
  type ScheduleItem,
} from '../data'
import { notifyRepoError } from '../lib/errors'
import { usePerfBudget } from '../lib/perf'
import { resolveCoverUrl } from '../lib/siteConfig'
import { useText } from '../lib/texts'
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
  const { activeGuestId, isLoggedIn, crewVersion, openLoginSheet } =
    useSession()
  const { showToast } = useToast()
  const settings = useTripSettings()
  const appearance = useAppearance()
  const layout = useLayout()
  const { isConstrained } = usePerfBudget()

  const homeTagline = useText('home.tagline')
  const stayEyebrow = useText('home.stay.eyebrow')
  const stayCta = useText('home.stay.cta')
  const rsvpEyebrow = useText('home.rsvp.eyebrow')
  const rsvpAcceptLabel = useText('home.rsvp.accept')
  const rsvpDeclineLabel = useText('home.rsvp.decline')
  const momentsEyebrow = useText('home.moments.eyebrow')

  const [guests, setGuests] = useState<Guest[]>([])
  const [schedule, setSchedule] = useState<ScheduleItem[]>([])
  const [latestUploads, setLatestUploads] = useState<Photo[]>([])
  const [totalMoments, setTotalMoments] = useState<number>(0)
  const [stayOpen, setStayOpen] = useState(false)
  const [crewOpen, setCrewOpen] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [rsvpBurstKey, setRsvpBurstKey] = useState(0)

  const loadHomeData = useCallback(async () => {
    const [g, s, uploads] = await Promise.all([
      tripRepo.getGuests(),
      tripRepo.getSchedule(),
      tripRepo.listPhotos(),
    ])
    return { g, s, uploads }
  }, [])

  useEffect(() => {
    let active = true
    void loadHomeData()
      .then(({ g, s, uploads }) => {
        if (!active) return
        setGuests(g)
        setSchedule(s)
        setTotalMoments(uploads.length)
        setLatestUploads(uploads.slice(0, 4))
      })
      .catch((err) => {
        if (!active) return
        notifyRepoError(err, { showToast })
      })
    return () => {
      active = false
    }
  }, [loadHomeData, showToast, crewVersion])

  usePollingRefresh(async () => {
    try {
      const [g, s, uploads] = await Promise.all([
        tripRepo.getGuests(),
        tripRepo.getSchedule(),
        tripRepo.listPhotos(),
      ])
      setGuests(g)
      setSchedule(s)
      setTotalMoments(uploads.length)
      setLatestUploads(uploads.slice(0, 4))
    } catch {
      // Silent on background refresh
    }
  }, 20000)

  const handleOpenUpload = () => {
    if (!isLoggedIn || !activeGuestId) {
      openLoginSheet(() => {
        setUploadOpen(true)
      })
      return
    }
    setUploadOpen(true)
  }

  const handleUploaded = (added: Photo[]) => {
    setLatestUploads((prev) => {
      const ids = new Set(added.map((p) => p.id))
      return [...added, ...prev.filter((p) => !ids.has(p.id))].slice(0, 4)
    })
    setTotalMoments((count) => count + added.length)
  }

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

  const stayCover = appearance.covers.stay[0]
  const stayCoverUrl = stayCover ? resolveCoverUrl(stayCover.path) : null
  const showHeroLocation = appearance.poster.copy.location.visible

  const cardMinHeight = (h: HomeTileConfig['h']) =>
    h === 's' ? 'min-h-[144px]' : h === 'l' ? 'min-h-[224px]' : 'min-h-[180px]'

  const renderTile = (tile: HomeTileConfig, orderIdx: number) => {
    const delay = Math.min(orderIdx, 6) * 0.03
    const spanClass = tile.w === 2 ? 'col-span-2' : 'col-span-1'

    switch (tile.id) {
      case 'hero':
        return (
          <div key="hero" className="col-span-2">
            <Poster variant="hero" height={tile.h} />
            <p className="caps-label mt-3 text-center text-[10px] tracking-[0.26em] text-gold/85">
              {showHeroLocation
                ? `${homeTagline} · ${settings.place}`
                : homeTagline}
            </p>
          </div>
        )

      case 'countdown':
        return (
          <RevealTile key="countdown" className={spanClass} delay={delay}>
            <CountdownTile w={tile.w} h={tile.h} />
          </RevealTile>
        )

      case 'stay':
        return (
          <RevealTile key="stay" className={spanClass} delay={delay}>
            <motion.button
              type="button"
              onClick={() => setStayOpen(true)}
              whileTap={isConstrained ? undefined : { scale: 0.98 }}
              className={`glass-card relative flex h-full w-full flex-col justify-between overflow-hidden p-4 text-left ${cardMinHeight(tile.h)}`}
            >
              {tile.w === 2 && stayCoverUrl && stayCover && (
                <>
                  <img
                    src={stayCoverUrl}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                    style={{
                      objectPosition: `${stayCover.focalX}% ${stayCover.focalY}%`,
                    }}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: `linear-gradient(180deg, rgba(11,16,38,${Math.min(0.92, stayCover.overlay * 0.95)}) 0%, rgba(11,16,38,${Math.min(0.95, stayCover.overlay + 0.25)}) 100%)`,
                    }}
                  />
                </>
              )}

              <div className="relative z-10 flex w-full items-center justify-between">
                <span className="caps-label text-gold/90">{stayEyebrow}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full border border-gold/30 bg-white/5 text-cyan">
                  <ArrowUpRight size={14} />
                </span>
              </div>

              <div className="relative z-10 mt-3">
                <h2 className="font-display text-lg leading-tight font-semibold text-ivory">
                  {settings.villaName}
                </h2>
                <p className="mt-1.5 flex items-center gap-1 text-xs text-muted">
                  <MapPin size={12} className="shrink-0 text-magenta" />
                  <span className="truncate">{settings.place}</span>
                </p>
                {tile.w === 2 && (
                  <p className="tabular-lining mt-1 text-xs font-medium text-ivory/85">
                    {stayDates}
                  </p>
                )}
              </div>

              {tile.w === 2 && (
                <div className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-cyan">
                    {stayCta}
                  </span>
                  <span className="rounded-full border border-gold/30 bg-bg/70 px-2.5 py-1 text-[11px] font-medium text-ivory">
                    Map & host info
                  </span>
                </div>
              )}
            </motion.button>
          </RevealTile>
        )

      case 'rsvp':
        return (
          <RevealTile key="rsvp" className={spanClass} delay={delay}>
            <div
              className={`glass-card relative flex h-full flex-col justify-between overflow-hidden p-4 ${cardMinHeight(tile.h)}`}
            >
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
                  <span className="caps-label text-gold/90">
                    {rsvpEyebrow}
                  </span>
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
                  <span>{rsvpAcceptLabel}</span>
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
                  <span>{rsvpDeclineLabel}</span>
                </motion.button>
              </div>
            </div>
          </RevealTile>
        )

      case 'nextUp':
        return (
          <RevealTile key="nextUp" className={spanClass} delay={delay}>
            <NextUpTile items={schedule} w={tile.w} h={tile.h} />
          </RevealTile>
        )

      case 'moments':
        return (
          <RevealTile key="moments" className={spanClass} delay={delay}>
            {latestUploads.length === 0 ? (
              <div
                className={`glass-card flex h-full flex-col justify-between p-4 ${cardMinHeight(tile.h)}`}
              >
                <span className="caps-label mb-3 block text-gold/90">
                  {momentsEyebrow}
                </span>
                <EmptyMomentsCard onAddMoment={handleOpenUpload} />
              </div>
            ) : (
              <div
                className={`glass-card flex h-full flex-col justify-between p-4 ${cardMinHeight(tile.h)}`}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="tabular-lining text-sm font-medium text-ivory">
                    {totalMoments}{' '}
                    {totalMoments === 1 ? 'moment' : 'moments'}
                  </span>
                  <Link
                    to="/moments"
                    className="text-[11px] font-medium text-cyan hover:underline"
                  >
                    View all
                  </Link>
                </div>

                <div
                  className={
                    tile.w === 1
                      ? 'grid grid-cols-2 gap-1.5'
                      : 'grid grid-cols-4 gap-2'
                  }
                >
                  {latestUploads.slice(0, 4).map((photo) => {
                    const uploader =
                      photo.uploaderName ??
                      guests.find((g) => g.id === photo.guestId)?.name ??
                      'Crew'
                    return (
                      <Link
                        key={photo.id}
                        to="/moments"
                        className="aspect-square overflow-hidden rounded-xl border border-gold/25 bg-bg2"
                      >
                        <img
                          src={photo.thumbUrl}
                          alt={photo.caption || `Moment by ${uploader}`}
                          width={photo.width}
                          height={photo.height}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      </Link>
                    )
                  })}
                </div>
              </div>
            )}
          </RevealTile>
        )

      case 'crew':
        return (
          <RevealTile key="crew" className={spanClass} delay={delay}>
            <CrewTile
              guests={guests}
              onOpenCrewSheet={() => setCrewOpen(true)}
              w={tile.w}
              h={tile.h}
            />
          </RevealTile>
        )
    }
  }

  const visibleTiles = layout.homeTiles.filter((tile) => tile.visible)
  const heroFirst = visibleTiles[0]?.id === 'hero'

  return (
    <div className="relative mx-auto w-full max-w-[390px] px-4 pt-[max(16px,env(safe-area-inset-top))] pb-32">
      {heroFirst ? (
        <ProfileButton className="absolute top-[max(26px,calc(env(safe-area-inset-top)+10px))] right-7 z-20" />
      ) : (
        <div className="mb-3 flex justify-end">
          <ProfileButton />
        </div>
      )}

      {/* 2-Column Bento Grid driven by layout.homeTiles */}
      <div className="grid grid-cols-2 gap-4">
        {visibleTiles.map((tile, idx) => renderTile(tile, idx))}
      </div>

      <StaySheet open={stayOpen} onClose={() => setStayOpen(false)} />
      <CrewSheet
        open={crewOpen}
        guests={guests}
        onClose={() => setCrewOpen(false)}
      />
      <UploadSheet
        open={uploadOpen}
        isFirstUploadForGuest={false}
        onClose={() => setUploadOpen(false)}
        onUploaded={handleUploaded}
      />
    </div>
  )
}
