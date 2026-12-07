import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { memo, useEffect, useState } from 'react'
import {
  useAppearance,
  useTripSettings,
  type HomeTileHeight,
  type HomeTileWidth,
  type TripStaticData,
} from '../data'
import { resolveCoverUrl } from '../lib/siteConfig'
import { useText } from '../lib/texts'

type CountdownPhase =
  | 'before'
  | 'on_the_road'
  | 'at_the_villa'
  | 'heading_home'
  | 'after'

interface CountdownSnapshot {
  phase: CountdownPhase
  days: number
  hours: number
  minutes: number
  seconds: number
  currentDay: number
}

function computeSnapshot(
  nowMs: number,
  settings: TripStaticData,
): CountdownSnapshot {
  const departMs = new Date(settings.departIso).getTime()
  const arriveMs = new Date(settings.arriveIso).getTime()
  const leaveMs = new Date(settings.leaveIso).getTime()
  const homeMs = new Date(settings.homeIso).getTime()

  if (nowMs < departMs) {
    const diffSec = Math.max(0, Math.floor((departMs - nowMs) / 1000))
    const days = Math.floor(diffSec / 86400)
    const hours = Math.floor((diffSec % 86400) / 3600)
    const minutes = Math.floor((diffSec % 3600) / 60)
    const seconds = diffSec % 60
    return { phase: 'before', days, hours, minutes, seconds, currentDay: 1 }
  }

  if (nowMs < arriveMs) {
    return {
      phase: 'on_the_road',
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      currentDay: 1,
    }
  }

  if (nowMs < leaveMs) {
    const elapsedDays = Math.floor((nowMs - departMs) / 86400000) + 1
    const currentDay = Math.min(3, Math.max(1, elapsedDays))
    return {
      phase: 'at_the_villa',
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      currentDay,
    }
  }

  if (nowMs < homeMs) {
    return {
      phase: 'heading_home',
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      currentDay: 3,
    }
  }

  return {
    phase: 'after',
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    currentDay: 3,
  }
}

const FlipDigit = memo(function FlipDigit({
  value,
  label,
  height = 'm',
}: {
  value: number
  label: string
  height?: HomeTileHeight
}) {
  const prefersReducedMotion = useReducedMotion()
  const formatted = String(value).padStart(2, '0')
  const boxHeight =
    height === 's' ? 'h-12' : height === 'l' ? 'h-16' : 'h-14'

  return (
    <div className="flex flex-1 flex-col items-center">
      <div
        className={`relative flex ${boxHeight} w-full items-center justify-center overflow-hidden rounded-2xl border border-gold/30 bg-bg/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]`}
        style={{ perspective: '420px' }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-gold/15"
        />
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={formatted}
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, y: -8, rotateX: -55 }
            }
            animate={{ opacity: 1, y: 0, rotateX: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 8, rotateX: 55 }
            }
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="countdown-digit-glow tabular-lining font-display text-[26px] font-semibold tracking-tight text-ivory"
          >
            {formatted}
          </motion.span>
        </AnimatePresence>
      </div>
      <span className="caps-label mt-1.5 text-[10px] text-muted">{label}</span>
    </div>
  )
})

const PHASE_HEADER: Record<
  CountdownPhase,
  { eyebrow: string; badge: string; dotClass: string }
> = {
  before: {
    eyebrow: 'until the convoy rolls out',
    badge: '11 Dec · 10:00',
    dotClass: 'bg-cyan shadow-[0_0_8px_#22D3EE]',
  },
  on_the_road: {
    eyebrow: 'On the road',
    badge: 'Convoy live',
    dotClass: 'bg-cyan shadow-[0_0_8px_#22D3EE]',
  },
  at_the_villa: {
    eyebrow: 'At the villa',
    badge: 'In session',
    dotClass: 'bg-magenta shadow-[0_0_8px_#FF2E93]',
  },
  heading_home: {
    eyebrow: 'Heading home',
    badge: 'Return convoy',
    dotClass: 'bg-teal shadow-[0_0_8px_#14B8A6]',
  },
  after: {
    eyebrow: 'Archive',
    badge: 'Complete',
    dotClass: 'bg-gold',
  },
}

export function CountdownTile({
  w = 2,
  h = 'm',
}: {
  w?: HomeTileWidth
  h?: HomeTileHeight
}) {
  const settings = useTripSettings()
  const appearance = useAppearance()
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  const beforeEyebrow = useText('countdown.beforeEyebrow')
  const onRoadTitle = useText('countdown.onRoadTitle')
  const onRoadSub = useText('countdown.onRoadSub')
  const atVillaSub = useText('countdown.atVillaSub')
  const afterTitle = useText('countdown.afterTitle')
  const afterSub = useText('countdown.afterSub')

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  const snap = computeSnapshot(nowMs, settings)

  const meta = PHASE_HEADER[snap.phase]
  const eyebrowText =
    snap.phase === 'before' ? beforeEyebrow : meta.eyebrow

  const cover = appearance.covers.countdown[0]
  const coverUrl = cover ? resolveCoverUrl(cover.path) : null
  const padClass = h === 's' ? 'p-4' : h === 'l' ? 'p-6' : 'p-5'
  const minHeightClass =
    h === 's' ? 'min-h-[128px]' : h === 'l' ? 'min-h-[208px]' : 'min-h-[156px]'

  return (
    <div
      className={`glass-card relative flex h-full flex-col justify-between overflow-hidden ${padClass} ${minHeightClass}`}
    >
      {coverUrl && cover && (
        <>
          <img
            src={coverUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            style={{
              objectPosition: `${cover.focalX}% ${cover.focalY}%`,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `linear-gradient(180deg, rgba(11,16,38,${Math.min(0.92, cover.overlay * 0.95)}) 0%, rgba(11,16,38,${Math.min(0.96, cover.overlay + 0.25)}) 100%)`,
            }}
          />
        </>
      )}

      <div className="relative z-10 mb-3.5 flex items-center justify-between gap-2">
        <span className="caps-label text-gold/90">{eyebrowText}</span>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-muted">
          <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
          {meta.badge}
        </span>
      </div>

      {snap.phase === 'before' &&
        (w === 1 ? (
          <div className="relative z-10 grid grid-cols-2 gap-1.5 text-center">
            {[
              { val: snap.days, lbl: 'Days' },
              { val: snap.hours, lbl: 'Hrs' },
              { val: snap.minutes, lbl: 'Min' },
              { val: snap.seconds, lbl: 'Sec' },
            ].map((item) => (
              <div
                key={item.lbl}
                className="rounded-xl border border-gold/25 bg-bg/80 px-2 py-1.5"
              >
                <p className="countdown-digit-glow tabular-lining font-display text-lg font-semibold text-ivory">
                  {String(item.val).padStart(2, '0')}
                </p>
                <p className="caps-label text-[9px] text-muted">{item.lbl}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="relative z-10 flex gap-2.5">
            <FlipDigit value={snap.days} label="Days" height={h} />
            <FlipDigit value={snap.hours} label="Hours" height={h} />
            <FlipDigit value={snap.minutes} label="Min" height={h} />
            <FlipDigit value={snap.seconds} label="Sec" height={h} />
          </div>
        ))}

      {snap.phase === 'on_the_road' && (
        <div className="relative z-10 rounded-2xl border border-cyan/35 bg-cyan/10 px-4 py-4 text-center">
          <p className="font-display text-2xl font-semibold text-ivory">
            {onRoadTitle}
          </p>
          <p className="mt-1 text-xs text-muted">{onRoadSub}</p>
        </div>
      )}

      {snap.phase === 'at_the_villa' && (
        <div className="relative z-10 rounded-2xl border border-magenta/35 bg-magenta/10 px-4 py-4 text-center">
          <p className="font-display text-2xl font-semibold text-ivory">
            Day {snap.currentDay} of 3 - happening now
          </p>
          <p className="mt-1 text-xs text-muted">
            Live at {settings.villaName}. {atVillaSub}
          </p>
        </div>
      )}

      {snap.phase === 'heading_home' && (
        <div className="relative z-10 rounded-2xl border border-teal/35 bg-teal/10 px-4 py-4 text-center">
          <p className="font-display text-2xl font-semibold text-ivory">
            Heading home
          </p>
          <p className="mt-1 text-xs text-muted">
            Convoy rolling down from Bhimtal — home by evening (~18:00 est.).
          </p>
        </div>
      )}

      {snap.phase === 'after' && (
        <div className="relative z-10 rounded-2xl border border-gold/35 bg-gold/10 px-4 py-4 text-center">
          <p className="font-display text-2xl font-semibold italic text-ivory">
            {afterTitle}
          </p>
          <p className="mt-1 text-xs text-muted">{afterSub}</p>
        </div>
      )}
    </div>
  )
}
