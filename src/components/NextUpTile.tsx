import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from 'framer-motion'
import { ChevronLeft, ChevronRight, Clock3, MapPin } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { HomeTileHeight, HomeTileWidth, ScheduleItem } from '../data'
import { useText } from '../lib/texts'

interface NextUpTileProps {
  items: ScheduleItem[]
  w?: HomeTileWidth
  h?: HomeTileHeight
}

function formatRelativeChip(startIso: string, endIso: string | undefined, nowMs: number): string {
  const startMs = new Date(startIso).getTime()
  const endMs = endIso ? new Date(endIso).getTime() : startMs + 90 * 60000

  if (nowMs >= startMs && nowMs <= endMs) {
    return 'live now'
  }

  const diffMin = Math.max(1, Math.round((startMs - nowMs) / 60000))
  if (diffMin < 60) {
    return `in ${diffMin}m`
  }

  const totalHours = Math.floor(diffMin / 60)
  const remMin = diffMin % 60
  if (totalHours < 24) {
    return remMin > 0 ? `in ${totalHours}h ${remMin}m` : `in ${totalHours}h`
  }

  const days = Math.floor(totalHours / 24)
  const remHours = totalHours % 24
  return remHours > 0 ? `in ${days}d ${remHours}h` : `in ${days}d`
}

function formatEventTime(startIso: string): string {
  const d = new Date(startIso)
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function NextUpTile({ items, w = 2, h = 'm' }: NextUpTileProps) {
  const prefersReducedMotion = useReducedMotion()
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [index, setIndex] = useState(0)
  const eyebrow = useText('home.nextUp.eyebrow')
  const swipeHint = useText('home.nextUp.swipeHint')

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now())
    }, 30000)
    return () => window.clearInterval(id)
  }, [])

  const upcomingThree = useMemo(() => {
    const futureOrCurrent = items.filter((item) => {
      const endMs = item.endIso
        ? new Date(item.endIso).getTime()
        : new Date(item.startIso).getTime() + 90 * 60000
      return endMs >= nowMs
    })
    const pool = futureOrCurrent.length > 0 ? futureOrCurrent : items
    return pool.slice(0, 3)
  }, [items, nowMs])

  const safeIndex = Math.min(index, Math.max(0, upcomingThree.length - 1))
  const currentItem = upcomingThree[safeIndex]

  if (!currentItem) {
    return null
  }

  const handleDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (info.offset.x < -40 && safeIndex < upcomingThree.length - 1) {
      setIndex(safeIndex + 1)
    } else if (info.offset.x > 40 && safeIndex > 0) {
      setIndex(safeIndex - 1)
    }
  }

  const chipLabel = formatRelativeChip(
    currentItem.startIso,
    currentItem.endIso,
    nowMs,
  )

  const minHeightClass =
    h === 's' ? 'min-h-[144px]' : h === 'l' ? 'min-h-[224px]' : 'min-h-[172px]'
  const padClass = w === 1 || h === 's' ? 'p-4' : 'p-5'

  if (w === 1) {
    const firstItem = upcomingThree[0]
    if (!firstItem) return null
    const firstChip = formatRelativeChip(
      firstItem.startIso,
      firstItem.endIso,
      nowMs,
    )
    return (
      <div
        className={`glass-card flex h-full flex-col justify-between overflow-hidden ${padClass} ${minHeightClass}`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="caps-label text-gold/90">{eyebrow}</span>
          <span className="tabular-lining inline-flex shrink-0 items-center gap-1 rounded-full border border-cyan/40 bg-cyan/12 px-2 py-0.5 text-[10px] font-medium text-cyan">
            <Clock3 size={10} />
            {firstChip}
          </span>
        </div>

        <div className="mt-3">
          <h3 className="font-display text-lg leading-tight font-semibold text-ivory">
            {firstItem.title}
          </h3>
          <p className="tabular-lining mt-1 text-xs font-medium text-gold">
            Day {firstItem.day} · {formatEventTime(firstItem.startIso)}
          </p>
        </div>

        <p className="mt-2.5 inline-flex items-center gap-1 truncate text-[11px] text-muted">
          <MapPin size={11} className="shrink-0 text-magenta" />
          <span className="truncate">{firstItem.location}</span>
        </p>
      </div>
    )
  }

  return (
    <div
      className={`glass-card flex h-full flex-col justify-between overflow-hidden ${padClass} ${minHeightClass}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="caps-label text-gold/90">{eyebrow}</span>
          <span className="tabular-lining inline-flex items-center gap-1 rounded-full border border-cyan/40 bg-cyan/12 px-2.5 py-0.5 text-[11px] font-medium text-cyan">
            <Clock3 size={11} />
            {chipLabel}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous upcoming event"
            disabled={safeIndex === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:text-ivory disabled:opacity-30"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            aria-label="Next upcoming event"
            disabled={safeIndex >= upcomingThree.length - 1}
            onClick={() =>
              setIndex((i) => Math.min(upcomingThree.length - 1, i + 1))
            }
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:text-ivory disabled:opacity-30"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={currentItem.id}
          drag={prefersReducedMotion ? false : 'x'}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.22}
          onDragEnd={handleDragEnd}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -18 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className="cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-xl font-semibold text-ivory">
              {currentItem.title}
            </h3>
            <span className="tabular-lining shrink-0 text-xs font-medium text-gold">
              Day {currentItem.day} · {formatEventTime(currentItem.startIso)}
            </span>
          </div>

          <p className="mt-1 text-xs text-muted">{currentItem.subtitle}</p>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-ivory/80">
            <span className="inline-flex items-center gap-1">
              <MapPin size={12} className="text-magenta" />
              {currentItem.location}
            </span>
            {currentItem.dressCode && (
              <span className="rounded-full border border-magenta/35 bg-magenta/10 px-2.5 py-0.5 text-[10.5px] text-ivory">
                {currentItem.dressCode}
              </span>
            )}
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Swipe indicator dots */}
      <div className="mt-3.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {upcomingThree.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Show ${item.title}`}
              onClick={() => setIndex(idx)}
              className="flex h-6 items-center px-0.5"
            >
              <span
                className={`block h-1.5 rounded-full transition-all ${
                  idx === safeIndex
                    ? 'w-5 bg-cyan shadow-[0_0_8px_rgba(34,211,238,0.6)]'
                    : 'w-1.5 bg-white/25'
                }`}
              />
            </button>
          ))}
        </div>
        <span className="text-[10.5px] text-muted">
          {swipeHint} {Math.max(0, upcomingThree.length - 1)}
        </span>
      </div>
    </div>
  )
}
