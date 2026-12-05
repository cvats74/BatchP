import { ArrowUpRight } from 'lucide-react'
import type { AccentToken, Guest } from '../data'
import { useText } from '../lib/texts'

interface CrewTileProps {
  guests: Guest[]
  onOpenCrewSheet: () => void
}

const ACCENT_RING: Record<AccentToken, string> = {
  magenta: 'border-magenta/65 text-ivory',
  cyan: 'border-cyan/65 text-ivory',
  teal: 'border-teal/65 text-ivory',
  coral: 'border-coral/65 text-ivory',
  gold: 'border-gold/75 text-ivory',
}

export function CrewTile({ guests, onOpenCrewSheet }: CrewTileProps) {
  const eyebrow = useText('home.crew.eyebrow')
  const cta = useText('home.crew.cta')

  return (
    <button
      type="button"
      onClick={onOpenCrewSheet}
      className="glass-card col-span-2 w-full p-5 text-left transition-transform active:scale-[0.99]"
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="caps-label text-gold/90">{eyebrow}</span>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan">
          <span>{cta}</span>
          <ArrowUpRight size={13} />
        </span>
      </div>

      <div className="flex flex-wrap gap-2.5">
        {guests.map((guest) => (
          <span
            key={guest.id}
            className={`flex h-11 w-11 items-center justify-center rounded-full border bg-bg2/85 text-xs font-semibold tracking-wider ${
              ACCENT_RING[guest.accent]
            }`}
          >
            {guest.initials}
          </span>
        ))}
      </div>
    </button>
  )
}
