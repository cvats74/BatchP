import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { RotateCw, X } from 'lucide-react'
import { useState } from 'react'
import { useTripSettings, type AccentToken, type Guest, type RsvpStatus } from '../data'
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

function CrewFlipCard({
  guest,
  flipHint,
}: {
  guest: Guest
  flipHint: string
}) {
  const prefersReducedMotion = useReducedMotion()
  const [flipped, setFlipped] = useState(false)

  return (
    <div style={{ perspective: '900px' }} className="h-[192px]">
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
        {/* Front */}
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
            <h3 className="truncate font-display text-base font-semibold text-ivory">
              {guest.name}
            </h3>
            <p className="truncate text-xs text-muted">“{guest.nickname}”</p>
          </div>

          <p className="inline-flex items-center gap-1 text-[10.5px] text-gold/85">
            <RotateCw size={10} />
            <span>{flipHint}</span>
          </p>
        </div>

        {/* Back */}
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

export function CrewSheet({ open, guests, onClose }: CrewSheetProps) {
  const prefersReducedMotion = useReducedMotion()
  const settings = useTripSettings()
  const eyebrow = useText('crew.eyebrow')
  const title = useText('crew.title')
  const flipHint = useText('crew.flipHint')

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
                  {guests.length || settings.crewCount} legends for {settings.groom} · tap any
                  card to flip.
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

            <div className="grid grid-cols-2 gap-3">
              {guests.map((guest) => (
                <CrewFlipCard key={guest.id} guest={guest} flipHint={flipHint} />
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
