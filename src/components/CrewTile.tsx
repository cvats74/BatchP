import { ChevronRight } from 'lucide-react'
import type { Guest, HomeTileHeight, HomeTileWidth } from '../data'
import { resolveCoverUrl } from '../lib/siteConfig'
import { useText } from '../lib/texts'

interface CrewTileProps {
  guests: Guest[]
  onOpenCrewSheet: () => void
  w?: HomeTileWidth
  h?: HomeTileHeight
}

export function CrewTile({
  guests,
  onOpenCrewSheet,
  w = 2,
  h = 'm',
}: CrewTileProps) {
  const eyebrow = useText('home.crew.eyebrow')

  const totalCount = guests.length
  const inCount = guests.filter((g) => g.rsvp === 'in').length

  const groom = guests.find((g) => g.role === 'groom')
  const organisers = guests.filter((g) => g.role === 'organiser')

  const featured: Guest[] = []
  const seen = new Set<string>()
  for (const g of [groom, ...organisers]) {
    if (g && !seen.has(g.id)) {
      seen.add(g.id)
      featured.push(g)
    }
  }

  const primaryList =
    featured.length > 0 ? featured : guests.slice(0, Math.min(2, guests.length))
  const remaining = Math.max(0, totalCount - primaryList.length)
  const namesText = primaryList.map((g) => g.name).join(' · ')
  const wideNamesText = guests
    .slice(0, h === 'l' ? 8 : 5)
    .map((g) => g.name)
    .join(', ')
  const wideRemaining = Math.max(0, totalCount - (h === 'l' ? 8 : 5))

  const avatarStack: Guest[] = [...featured]
  for (const g of guests) {
    if (avatarStack.length >= 3) break
    if (!seen.has(g.id)) {
      seen.add(g.id)
      avatarStack.push(g)
    }
  }

  const minHeightClass =
    h === 's' ? 'min-h-[104px]' : h === 'l' ? 'min-h-[176px]' : 'min-h-[126px]'

  if (w === 1) {
    return (
      <button
        type="button"
        onClick={onOpenCrewSheet}
        className={`glass-card flex h-full w-full flex-col justify-between gap-2 p-4 text-left transition-transform active:scale-[0.99] ${minHeightClass}`}
      >
        <div className="flex w-full items-center justify-between">
          <span className="caps-label text-gold/90">{eyebrow}</span>
          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-gold/25 bg-white/5 text-muted">
            <ChevronRight size={14} />
          </span>
        </div>

        <div>
          <p className="tabular-lining font-display text-lg font-semibold text-ivory">
            {inCount} of {totalCount} in
          </p>
          {totalCount > 0 && (
            <p className="mt-1 line-clamp-2 text-xs text-muted">
              {namesText}
              {remaining > 0 ? ` · +${remaining} more` : ''}
            </p>
          )}
        </div>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={onOpenCrewSheet}
      className={`glass-card flex h-full w-full items-center justify-between gap-3 p-4.5 text-left transition-transform active:scale-[0.99] ${minHeightClass}`}
    >
      <div className="min-w-0 flex-1">
        <span className="caps-label text-gold/90">{eyebrow}</span>
        <p className="tabular-lining mt-1 font-display text-xl font-semibold text-ivory">
          {inCount} of {totalCount} in
        </p>
        {totalCount > 0 && (
          <p
            className={`mt-1 text-xs text-muted ${
              h === 'l' ? 'line-clamp-3 leading-relaxed' : 'truncate'
            }`}
          >
            {wideNamesText}
            {wideRemaining > 0 ? `, +${wideRemaining} more` : ''}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        {avatarStack.length > 0 && (
          <div className="flex items-center -space-x-2">
            {avatarStack.slice(0, 3).map((guest) => {
              const photoUrl = resolveCoverUrl(guest.photoPath)
              return (
                <span
                  key={guest.id}
                  className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border-2 border-bg bg-bg2 text-[10px] font-semibold tracking-wider text-ivory ring-1 ring-gold/35"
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
            })}
          </div>
        )}

        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-gold/25 bg-white/5 text-muted">
          <ChevronRight size={16} />
        </span>
      </div>
    </button>
  )
}
