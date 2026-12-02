import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from 'framer-motion'
import { CalendarPlus, ExternalLink, MapPin, Phone, X } from 'lucide-react'
import { useState } from 'react'
import {
  HOW_TO_REACH_STEPS,
  TRIP_DATA,
  buildTripIcsContent,
  isPlaceholder,
} from '../data/trip'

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
  const [notice, setNotice] = useState<string | null>(null)

  const handleDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (info.offset.y > 85 || info.velocity.y > 320) {
      onClose()
    }
  }

  const handleMapsClick = () => {
    if (isPlaceholder(TRIP_DATA.mapsUrl)) {
      setNotice('Maps URL is still a placeholder in src/data/trip.ts.')
      return
    }
    window.open(TRIP_DATA.mapsUrl, '_blank', 'noopener,noreferrer')
  }

  const handleCallHost = () => {
    if (isPlaceholder(TRIP_DATA.hostPhone)) {
      setNotice('Host phone is still a placeholder in src/data/trip.ts.')
      return
    }
    window.location.href = `tel:${TRIP_DATA.hostPhone.replace(/\s+/g, '')}`
  }

  const handleDownloadIcs = () => {
    const content = buildTripIcsContent()
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'bachelor-weekend.ics'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    setNotice('Calendar invite (.ics) downloaded.')
  }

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
                <p className="caps-label text-gold/90">The Stay</p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-ivory">
                  {TRIP_DATA.villaName}
                </h2>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                  <MapPin size={13} className="shrink-0 text-cyan" />
                  <span>
                    {TRIP_DATA.place} · {TRIP_DATA.address}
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

            {/* Action buttons */}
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
                onClick={handleDownloadIcs}
                className="col-span-2 flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-magenta/40 bg-magenta/12 px-4 text-xs font-medium text-ivory transition-colors hover:bg-magenta/20"
              >
                <CalendarPlus size={14} className="text-magenta" />
                <span>Add to Calendar (.ics)</span>
              </button>
            </div>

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
              <p className="caps-label mb-3 text-muted">How to reach</p>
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
    </AnimatePresence>
  )
}
