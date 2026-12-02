import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { memo, useEffect, useState } from 'react'
import { getResolvedTripWindow } from '../data/trip'

interface CountdownSnapshot {
  phase: 'before' | 'during' | 'after'
  days: number
  hours: number
  minutes: number
  seconds: number
  currentDay: number
}

function computeSnapshot(nowMs: number, startMs: number, endMs: number): CountdownSnapshot {
  if (nowMs < startMs) {
    const diffSec = Math.max(0, Math.floor((startMs - nowMs) / 1000))
    const days = Math.floor(diffSec / 86400)
    const hours = Math.floor((diffSec % 86400) / 3600)
    const minutes = Math.floor((diffSec % 3600) / 60)
    const seconds = diffSec % 60
    return { phase: 'before', days, hours, minutes, seconds, currentDay: 1 }
  }

  if (nowMs <= endMs) {
    const elapsedDays = Math.floor((nowMs - startMs) / 86400000) + 1
    const currentDay = Math.min(3, Math.max(1, elapsedDays))
    return { phase: 'during', days: 0, hours: 0, minutes: 0, seconds: 0, currentDay }
  }

  return { phase: 'after', days: 0, hours: 0, minutes: 0, seconds: 0, currentDay: 3 }
}

const FlipDigit = memo(function FlipDigit({
  value,
  label,
}: {
  value: number
  label: string
}) {
  const prefersReducedMotion = useReducedMotion()
  const formatted = String(value).padStart(2, '0')

  return (
    <div className="flex flex-1 flex-col items-center">
      <div
        className="relative flex h-14 w-full items-center justify-center overflow-hidden rounded-2xl border border-gold/30 bg-bg/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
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
            className="tabular-lining font-display text-[26px] font-semibold tracking-tight text-ivory"
          >
            {formatted}
          </motion.span>
        </AnimatePresence>
      </div>
      <span className="caps-label mt-1.5 text-[10px] text-muted">{label}</span>
    </div>
  )
})

export function CountdownTile() {
  const { startDate, endDate } = getResolvedTripWindow()
  const startMs = startDate.getTime()
  const endMs = endDate.getTime()

  const [snap, setSnap] = useState<CountdownSnapshot>(() =>
    computeSnapshot(Date.now(), startMs, endMs),
  )

  useEffect(() => {
    const id = window.setInterval(() => {
      setSnap(computeSnapshot(Date.now(), startMs, endMs))
    }, 1000)
    return () => window.clearInterval(id)
  }, [startMs, endMs])

  return (
    <div className="glass-card col-span-2 p-5">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="caps-label text-gold/90">
          {snap.phase === 'before' && 'Wheels up in'}
          {snap.phase === 'during' && 'Live weekend'}
          {snap.phase === 'after' && 'Archive'}
        </span>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              snap.phase === 'during'
                ? 'bg-magenta shadow-[0_0_8px_#FF2E93]'
                : snap.phase === 'before'
                  ? 'bg-cyan shadow-[0_0_8px_#22D3EE]'
                  : 'bg-gold'
            }`}
          />
          {snap.phase === 'before' && 'Mountain time'}
          {snap.phase === 'during' && 'In session'}
          {snap.phase === 'after' && 'Complete'}
        </span>
      </div>

      {snap.phase === 'before' && (
        <div className="flex gap-2.5">
          <FlipDigit value={snap.days} label="Days" />
          <FlipDigit value={snap.hours} label="Hours" />
          <FlipDigit value={snap.minutes} label="Min" />
          <FlipDigit value={snap.seconds} label="Sec" />
        </div>
      )}

      {snap.phase === 'during' && (
        <div className="rounded-2xl border border-magenta/35 bg-magenta/10 px-4 py-4 text-center">
          <p className="font-display text-2xl font-semibold text-ivory">
            Day {snap.currentDay} of 3 - happening now
          </p>
          <p className="mt-1 text-xs text-muted">
            Stay sharp, hydrate between pours, and check Next Up below.
          </p>
        </div>
      )}

      {snap.phase === 'after' && (
        <div className="rounded-2xl border border-gold/35 bg-gold/10 px-4 py-4 text-center">
          <p className="font-display text-2xl font-semibold italic text-ivory">
            Memories
          </p>
          <p className="mt-1 text-xs text-muted">
            Three nights in the hills — forever in the vault.
          </p>
        </div>
      )}
    </div>
  )
}
