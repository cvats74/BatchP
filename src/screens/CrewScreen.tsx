import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from 'framer-motion'
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  RotateCw,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { tripRepo } from '../data/mockRepo'
import { TRIP_DATA } from '../data/trip'
import type { AccentToken, Guest, Photo, RsvpStatus } from '../data/types'

type CrewTab = 'people' | 'photos'

const SPRING_MOTION = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

const RING_GRADIENT: Record<AccentToken, string> = {
  magenta: 'linear-gradient(135deg, #FF2E93 0%, #D4AF37 100%)',
  cyan: 'linear-gradient(135deg, #22D3EE 0%, #14B8A6 100%)',
  teal: 'linear-gradient(135deg, #14B8A6 0%, #22D3EE 100%)',
  coral: 'linear-gradient(135deg, #FF7A59 0%, #FF2E93 100%)',
  gold: 'linear-gradient(135deg, #FFF0C2 0%, #D4AF37 100%)',
}

const RSVP_CHIP_CLASS: Record<RsvpStatus, string> = {
  in: 'border-teal/50 bg-teal/15 text-teal',
  out: 'border-coral/50 bg-coral/15 text-coral',
  pending: 'border-gold/45 bg-gold/12 text-gold',
}

const ASPECT_CLASS: Record<Photo['aspectRatio'], string> = {
  tall: 'aspect-[3/4]',
  portrait: 'aspect-[4/5]',
  square: 'aspect-square',
  landscape: 'aspect-[4/3]',
}

function PersonFlipCard({ guest }: { guest: Guest }) {
  const prefersReducedMotion = useReducedMotion()
  const [flipped, setFlipped] = useState(false)

  return (
    <div style={{ perspective: '900px' }} className="h-[196px]">
      <motion.button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-pressed={flipped}
        aria-label={`${guest.name}, ${guest.nickname}. ${flipped ? guest.tagline : 'Tap to flip for tagline'}`}
        animate={
          prefersReducedMotion
            ? { opacity: 1 }
            : { rotateY: flipped ? 180 : 0 }
        }
        transition={SPRING_MOTION}
        style={{ transformStyle: 'preserve-3d' }}
        className="relative h-full w-full text-left"
      >
        {/* Front Face */}
        <div
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
          className={`glass-card absolute inset-0 flex flex-col justify-between p-4 ${
            prefersReducedMotion && flipped ? 'pointer-events-none opacity-0' : ''
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            {/* Gradient-ring monogram */}
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full p-[2px]"
              style={{ background: RING_GRADIENT[guest.accent] }}
            >
              <div className="flex h-full w-full items-center justify-center rounded-full bg-bg text-xs font-semibold tracking-wider text-ivory">
                {guest.initials}
              </div>
            </div>

            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${
                RSVP_CHIP_CLASS[guest.rsvp]
              }`}
            >
              {guest.rsvp}
            </span>
          </div>

          <div>
            <h2 className="truncate font-display text-base font-semibold text-ivory">
              {guest.name}
            </h2>
            <p className="truncate text-xs text-muted">“{guest.nickname}”</p>
          </div>

          <p className="inline-flex items-center gap-1 text-[10.5px] text-gold/85">
            <RotateCw size={10} />
            <span>Tap for tagline</span>
          </p>
        </div>

        {/* Back Face */}
        <div
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: prefersReducedMotion ? undefined : 'rotateY(180deg)',
          }}
          className={`glass-card absolute inset-0 flex flex-col justify-between border-cyan/45 p-4 ${
            prefersReducedMotion && !flipped ? 'pointer-events-none opacity-0' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="caps-label text-[10px] text-cyan">
              {guest.role}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${
                RSVP_CHIP_CLASS[guest.rsvp]
              }`}
            >
              {guest.rsvp}
            </span>
          </div>

          <p className="font-display text-sm leading-snug italic text-ivory">
            “{guest.tagline}”
          </p>

          <p className="truncate text-[11px] text-muted">
            {guest.name} · Tap to flip
          </p>
        </div>
      </motion.button>
    </div>
  )
}

function PhotoFullscreenViewer({
  photos,
  activeIndex,
  onChangeIndex,
  onClose,
}: {
  photos: Photo[]
  activeIndex: number | null
  onChangeIndex: (index: number) => void
  onClose: () => void
}) {
  const prefersReducedMotion = useReducedMotion()
  const [zoomedIndex, setZoomedIndex] = useState<number | null>(null)

  const current = activeIndex !== null ? photos[activeIndex] : null
  const zoomed = activeIndex !== null && zoomedIndex === activeIndex

  const toggleZoom = () => {
    if (activeIndex === null) return
    setZoomedIndex((prev) => (prev === activeIndex ? null : activeIndex))
  }

  const handleDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (zoomed || activeIndex === null) return

    if (info.offset.y > 85 || info.velocity.y > 300) {
      onClose()
      return
    }
    if (info.offset.x < -55 && activeIndex < photos.length - 1) {
      onChangeIndex(activeIndex + 1)
    } else if (info.offset.x > 55 && activeIndex > 0) {
      onChangeIndex(activeIndex - 1)
    }
  }

  return (
    <AnimatePresence>
      {current && activeIndex !== null && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={current.title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 flex flex-col justify-between bg-bg/95 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]"
        >
          {/* Top controls */}
          <div className="relative z-20 flex items-center justify-between">
            <div>
              <p className="caps-label text-gold/90">{current.dayLabel}</p>
              <p className="text-xs text-muted">
                {activeIndex + 1} of {photos.length} · {current.takenBy}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleZoom}
                aria-label={zoomed ? 'Reset zoom' : 'Zoom photo'}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-gold/35 bg-white/8 text-ivory"
              >
                {zoomed ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close photo viewer"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-gold/35 bg-white/8 text-ivory"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Swipe / Drag-down / Pinch-free spring zoom stage */}
          <div className="relative my-auto flex items-center justify-center overflow-hidden py-4">
            <motion.div
              key={current.id}
              drag={prefersReducedMotion ? false : zoomed ? true : true}
              dragConstraints={
                zoomed
                  ? { top: -110, bottom: 110, left: -110, right: 110 }
                  : { top: 0, bottom: 220, left: -140, right: 140 }
              }
              dragElastic={0.28}
              onDragEnd={handleDragEnd}
              onDoubleClick={toggleZoom}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: zoomed ? 1.65 : 1 }}
              exit={{ opacity: 0 }}
              transition={SPRING_MOTION}
              style={{ background: current.gradient }}
              className="relative flex aspect-[3/4] w-full max-w-[340px] cursor-grab flex-col justify-between overflow-hidden rounded-[24px] border border-gold/40 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)] active:cursor-grabbing"
            >
              <div className="flex items-center justify-between">
                <span className="caps-label rounded-full border border-white/25 bg-black/30 px-2.5 py-1 text-[10px] text-ivory">
                  {current.dayLabel}
                </span>
                <span className="text-xs text-ivory/80">{current.takenBy}</span>
              </div>

              <div>
                <h2 className="font-display text-2xl font-semibold text-ivory">
                  {current.title}
                </h2>
                <p className="mt-1 text-sm text-ivory/85">{current.caption}</p>
              </div>
            </motion.div>
          </div>

          {/* Bottom swipe/prev/next controls */}
          <div className="relative z-20 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={activeIndex <= 0}
              onClick={() => onChangeIndex(activeIndex - 1)}
              aria-label="Previous photo"
              className="flex min-h-[44px] items-center gap-1 rounded-full border border-gold/30 bg-white/6 px-4 text-xs text-ivory disabled:opacity-35"
            >
              <ChevronLeft size={16} />
              <span>Prev</span>
            </button>

            <p className="text-center text-[11px] text-muted">
              {zoomed ? 'Drag to pan · tap zoom to reset' : 'Swipe · double-tap zoom · drag down'}
            </p>

            <button
              type="button"
              disabled={activeIndex >= photos.length - 1}
              onClick={() => onChangeIndex(activeIndex + 1)}
              aria-label="Next photo"
              className="flex min-h-[44px] items-center gap-1 rounded-full border border-gold/30 bg-white/6 px-4 text-xs text-ivory disabled:opacity-35"
            >
              <span>Next</span>
              <ChevronRight size={16} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function CrewScreen() {
  const prefersReducedMotion = useReducedMotion()
  const [tab, setTab] = useState<CrewTab>('people')
  const [guests, setGuests] = useState<Guest[]>([])
  const [photos, setPhotos] = useState<Photo[]>([])
  const [viewerIndex, setViewerIndex] = useState<number | null>(null)

  useEffect(() => {
    let active = true
    void Promise.all([tripRepo.getGuests(), tripRepo.getMoments()]).then(
      ([g, m]) => {
        if (!active) return
        setGuests(g)
        setPhotos(m)
      },
    )
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="mx-auto w-full max-w-[390px] px-4 pt-4 pb-32">
      <header className="mb-4">
        <p className="caps-label text-gold/90">Invite Only</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ivory">
          The Crew
        </h1>
        <p className="mt-1 text-xs text-muted">
          {TRIP_DATA.crewCount} legends for {TRIP_DATA.groom} · flip cards or
          browse moments.
        </p>
      </header>

      {/* Segmented Control: People | Photos */}
      <div
        role="tablist"
        aria-label="Crew sections"
        className="mb-5 grid grid-cols-2 gap-1 rounded-full border border-gold/30 bg-bg2/80 p-1"
      >
        {(
          [
            { id: 'people', label: 'People' },
            { id: 'photos', label: 'Photos' },
          ] as const
        ).map(({ id, label }) => {
          const active = tab === id
          return (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setTab(id)}
              className="relative flex min-h-[44px] items-center justify-center rounded-full text-xs font-medium tracking-wide transition-colors"
              style={{
                color: active ? 'var(--color-ivory)' : 'var(--color-muted)',
              }}
            >
              {active && (
                <motion.span
                  layoutId="crew-segment-pill"
                  transition={SPRING_MOTION}
                  className="absolute inset-0 rounded-full"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(20, 184, 166, 0.24) 0%, rgba(212, 175, 55, 0.22) 100%)',
                    border: '1px solid rgba(212, 175, 55, 0.5)',
                    boxShadow: '0 0 16px rgba(20, 184, 166, 0.18)',
                  }}
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          )
        })}
      </div>

      {tab === 'people' ? (
        <section
          aria-label="Crew members"
          className="grid grid-cols-2 gap-3"
        >
          {guests.map((guest) => (
            <PersonFlipCard key={guest.id} guest={guest} />
          ))}
        </section>
      ) : (
        <section aria-label="Crew photos" className="columns-2 gap-3">
          {photos.map((photo, idx) => (
            <motion.button
              key={photo.id}
              type="button"
              onClick={() => setViewerIndex(idx)}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{ duration: 0.35 }}
              style={{ background: photo.gradient }}
              className={`relative mb-3 flex w-full break-inside-avoid flex-col justify-between overflow-hidden rounded-[22px] border border-gold/35 p-3.5 text-left transition-transform active:scale-[0.98] ${
                ASPECT_CLASS[photo.aspectRatio]
              }`}
            >
              <span className="caps-label self-start rounded-full border border-white/20 bg-black/25 px-2 py-0.5 text-[9px] text-ivory/90">
                {photo.dayLabel}
              </span>

              <div>
                <h2 className="font-display text-base font-semibold text-ivory">
                  {photo.title}
                </h2>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-ivory/80">
                  {photo.caption}
                </p>
              </div>
            </motion.button>
          ))}
        </section>
      )}

      <PhotoFullscreenViewer
        photos={photos}
        activeIndex={viewerIndex}
        onChangeIndex={setViewerIndex}
        onClose={() => setViewerIndex(null)}
      />
    </div>
  )
}
