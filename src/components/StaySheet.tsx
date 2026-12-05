import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from 'framer-motion'
import {
  CalendarPlus,
  ExternalLink,
  Lock,
  MapPin,
  Phone,
  X,
} from 'lucide-react'
import { useState } from 'react'
import {
  HOW_TO_REACH_STEPS,
  isPlaceholder,
  useAppearance,
  useSession,
  useTripSettings,
} from '../data'
import { resolveCoverUrl } from '../lib/siteConfig'
import { useText } from '../lib/texts'
import { CalendarSheet } from './CalendarSheet'

interface StaySheetProps {
  open: boolean
  onClose: () => void
}

const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

export function StaySheet({ open, onClose }: StaySheetProps) {
  const prefersReducedMotion = useReducedMotion()
  const { isLoggedIn, openLoginSheet } = useSession()
  const settings = useTripSettings()
  const appearance = useAppearance()
  const [notice, setNotice] = useState<string | null>(null)
  const [calendarOpen, setCalendarOpen] = useState(false)

  const stayEyebrow = useText('stay.eyebrow')
  const lockedHint = useText('stay.lockedHint')
  const howToReachLabel = useText('stay.howToReach')

  const stayCovers = appearance.covers.stay
    .map((c) => ({ ...c, url: resolveCoverUrl(c.path) }))
    .filter((c): c is typeof c & { url: string } => Boolean(c.url))

  const handleDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (info.offset.y > 85 || info.velocity.y > 320) {
      onClose()
    }
  }

  const handleMapsClick = () => {
    if (!isLoggedIn) {
      onClose()
      openLoginSheet()
      return
    }
    if (isPlaceholder(settings.mapsUrl)) {
      setNotice('Maps link has not been added yet.')
      return
    }
    window.open(settings.mapsUrl, '_blank', 'noopener,noreferrer')
  }

  const handleCallHost = () => {
    if (!isLoggedIn) {
      onClose()
      openLoginSheet()
      return
    }
    if (isPlaceholder(settings.hostPhone)) {
      setNotice('Host phone has not been added yet.')
      return
    }
    window.location.href = `tel:${settings.hostPhone.replace(/\s+/g, '')}`
  }

  const handleOpenCalendar = () => {
    setCalendarOpen(true)
  }

  const hasAddress = isLoggedIn && !isPlaceholder(settings.address)

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Villa and arrival details"
        >
          {/* Scrim */}
          <motion.button
            type="button"
            aria-label="Close stay details"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 bg-black/65"
          />

          {/* Draggable bottom sheet */}
          <motion.div
            drag={prefersReducedMotion ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 300 }}
            dragElastic={{ top: 0.04, bottom: 0.35 }}
            onDragEnd={handleDragEnd}
            initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
            animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { y: '100%', transition: { duration: 0.28 } }
            }
            transition={SPRING_SHEET}
            className="glass-pill relative z-10 max-h-[86dvh] w-full max-w-[390px] overflow-y-auto rounded-t-[28px] border-b-0 !bg-[#0B1026]/92 px-5 pt-3 pb-[max(24px,env(safe-area-inset-bottom))]"
          >
            {/* Drag handle */}
            <div className="mb-3 flex justify-center">
              <span className="h-1 w-10 rounded-full bg-ivory/25" />
            </div>

            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="caps-label text-gold/90">{stayEyebrow}</p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-ivory">
                  {settings.villaName}
                </h2>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                  <MapPin size={13} className="shrink-0 text-cyan" />
                  <span>
                    {settings.place}
                    {hasAddress ? ` · ${settings.address}` : ''}
                  </span>
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-gold/25 bg-white/5 text-muted hover:text-ivory"
              >
                <X size={18} />
              </button>
            </div>

            {stayCovers.length > 0 && (
              <div className="no-scrollbar -mx-1 mt-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-1">
                {stayCovers.map((cover) => (
                  <div
                    key={cover.path}
                    className={`relative aspect-[16/10] shrink-0 snap-start overflow-hidden rounded-2xl border border-gold/30 bg-bg2 ${
                      stayCovers.length === 1 ? 'w-full' : 'w-[82%]'
                    }`}
                  >
                    <img
                      src={cover.url}
                      alt={settings.villaName}
                      loading="lazy"
                      className="h-full w-full object-cover"
                      style={{
                        objectPosition: `${cover.focalX}% ${cover.focalY}%`,
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Action buttons (private details gated behind crew login) */}
            {isLoggedIn ? (
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleMapsClick}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-cyan/40 bg-cyan/12 px-3.5 text-xs font-medium text-ivory transition-colors hover:bg-cyan/20"
                >
                  <ExternalLink size={14} className="text-cyan" />
                  <span>Open in Maps</span>
                </button>

                <button
                  type="button"
                  onClick={handleCallHost}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-gold/35 bg-white/6 px-3.5 text-xs font-medium text-ivory transition-colors hover:bg-white/10"
                >
                  <Phone size={14} className="text-gold" />
                  <span>Call host</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenCalendar}
                  className="col-span-2 flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-magenta/40 bg-magenta/12 px-4 text-xs font-medium text-ivory transition-colors hover:bg-magenta/20"
                >
                  <CalendarPlus size={14} className="text-magenta" />
                  <span>Add to calendar</span>
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-2.5">
                <div className="rounded-2xl border border-gold/35 bg-white/5 p-4 text-center">
                  <p className="text-xs leading-relaxed text-ivory/90">
                    {lockedHint}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      openLoginSheet()
                    }}
                    className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-magenta/55 bg-magenta/20 px-4 text-xs font-medium text-ivory shadow-[0_0_20px_rgba(255,46,147,0.2)] transition-colors hover:bg-magenta/28"
                  >
                    <Lock size={14} className="text-magenta" />
                    <span>Enter your code</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleOpenCalendar}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-gold/30 bg-white/5 px-4 text-xs font-medium text-ivory transition-colors hover:bg-white/10"
                >
                  <CalendarPlus size={14} className="text-cyan" />
                  <span>Add to calendar</span>
                </button>
              </div>
            )}

            {notice && (
              <p
                role="status"
                className="mt-3 rounded-xl border border-gold/30 bg-gold/10 px-3 py-2 text-xs text-ivory/90"
              >
                {notice}
              </p>
            )}

            {/* 3-step How to reach stepper */}
            <div className="mt-6">
              <p className="caps-label mb-3 text-muted">{howToReachLabel}</p>
              <ol className="space-y-3">
                {HOW_TO_REACH_STEPS.map((item, idx) => (
                  <li key={item.step} className="relative flex gap-3.5">
                    <div className="flex flex-col items-center">
                      <span className="tabular-lining flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-bg2 text-[11px] font-semibold text-gold">
                        {item.step}
                      </span>
                      {idx < HOW_TO_REACH_STEPS.length - 1 && (
                        <span className="mt-1 h-full w-px bg-gold/25" />
                      )}
                    </div>
                    <div className="pb-2">
                      <h3 className="text-sm font-medium text-ivory">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted">
                        {item.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </motion.div>
        </div>
      )}

      <CalendarSheet
        target={calendarOpen ? { kind: 'trip' } : null}
        onClose={() => setCalendarOpen(false)}
      />
    </AnimatePresence>
  )
}
