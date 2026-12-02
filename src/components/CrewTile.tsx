import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useState } from 'react'
import type { AccentToken, Guest } from '../data/types'

interface CrewTileProps {
  guests: Guest[]
}

const ACCENT_RING: Record<AccentToken, string> = {
  magenta: 'border-magenta/65 text-ivory',
  cyan: 'border-cyan/65 text-ivory',
  teal: 'border-teal/65 text-ivory',
  coral: 'border-coral/65 text-ivory',
  gold: 'border-gold/75 text-ivory',
}

export function CrewTile({ guests }: CrewTileProps) {
  const prefersReducedMotion = useReducedMotion()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selectedGuest = guests.find((g) => g.id === selectedId) ?? null

  return (
    <div className="glass-card relative col-span-2 p-5">
      <div className="mb-3 flex items-center justify-between">
        <span className="caps-label text-gold/90">The Crew</span>
        <span className="text-[11px] text-muted">Tap a bubble</span>
      </div>

      <div className="flex flex-wrap gap-2.5">
        {guests.map((guest) => {
          const isSelected = guest.id === selectedId
          return (
            <button
              key={guest.id}
              type="button"
              onClick={() =>
                setSelectedId((prev) => (prev === guest.id ? null : guest.id))
              }
              aria-pressed={isSelected}
              aria-label={`${guest.name}, nickname ${guest.nickname}`}
              className={`flex h-11 w-11 items-center justify-center rounded-full border text-xs font-semibold tracking-wider transition-transform active:scale-95 ${
                ACCENT_RING[guest.accent]
              } ${
                isSelected
                  ? 'scale-105 bg-white/15 shadow-[0_0_16px_rgba(34,211,238,0.35)]'
                  : 'bg-bg2/85 hover:bg-white/10'
              }`}
            >
              {guest.initials}
            </button>
          )
        })}
      </div>

      <AnimatePresence>
        {selectedGuest && (
          <motion.div
            key={selectedGuest.id}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
            transition={{ duration: 0.2 }}
            className="mt-3.5 flex items-center justify-between rounded-2xl border border-gold/35 bg-bg/85 px-3.5 py-2.5"
          >
            <div>
              <p className="font-display text-base italic text-ivory">
                “{selectedGuest.nickname}”
              </p>
              <p className="text-[11px] text-muted">
                {selectedGuest.name} · {selectedGuest.role}
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium uppercase tracking-wider ${
                selectedGuest.rsvp === 'in'
                  ? 'border border-teal/40 bg-teal/15 text-teal'
                  : selectedGuest.rsvp === 'out'
                    ? 'border border-coral/40 bg-coral/15 text-coral'
                    : 'border border-gold/35 bg-gold/10 text-gold'
              }`}
            >
              {selectedGuest.rsvp}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
