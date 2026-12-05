import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from 'framer-motion'
import {
  CalendarPlus,
  Car,
  Check,
  Clock3,
  Coffee,
  Compass,
  Dices,
  Flame,
  Footprints,
  MapPin,
  Mountain,
  ShoppingBag,
  Sparkles,
  Sunset,
  Utensils,
  Wine,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarSheet,
  type CalendarSheetTarget,
} from '../components/CalendarSheet'
import {
  formatShortDate,
  tripRepo,
  useAppearance,
  useNeonNight,
  useSession,
  useToast,
  useTripSettings,
  type Poll,
  type ScheduleIcon,
  type ScheduleItem,
} from '../data'
import { notifyRepoError } from '../lib/errors'
import { resolveCoverUrl } from '../lib/siteConfig'
import { useText } from '../lib/texts'
import { usePollingRefresh } from '../lib/usePollingRefresh'

type PlanTab = 'schedule' | 'polls'
type TripDay = 1 | 2 | 3

const SPRING_TAB = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

const ICON_MAP: Record<ScheduleIcon, typeof Compass> = {
  wine: Wine,
  flame: Flame,
  mountain: Mountain,
  sparkles: Sparkles,
  coffee: Coffee,
  car: Car,
  compass: Compass,
  utensils: Utensils,
  footprints: Footprints,
  dice: Dices,
  sunset: Sunset,
  shopping: ShoppingBag,
}

const DAY_DATES: Array<{ day: TripDay; iso: string }> = [
  { day: 1, iso: '2026-12-11T10:00:00+05:30' },
  { day: 2, iso: '2026-12-12T09:00:00+05:30' },
  { day: 3, iso: '2026-12-13T08:00:00+05:30' },
]

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function formatClosesIn(
  closesAtIso: string | null,
  isOpen: boolean,
  nowMs: number,
): {
  label: string
  closed: boolean
} {
  if (!isOpen) {
    return { label: 'Closed', closed: true }
  }
  if (!closesAtIso) {
    return { label: 'Open', closed: false }
  }
  const targetMs = new Date(closesAtIso).getTime()
  const diffMs = targetMs - nowMs
  if (diffMs <= 0) {
    return { label: 'Closed', closed: true }
  }
  const totalMin = Math.max(1, Math.floor(diffMs / 60000))
  if (totalMin < 60) {
    return { label: `Closes in ${totalMin}m`, closed: false }
  }
  const totalHours = Math.floor(totalMin / 60)
  const remMin = totalMin % 60
  if (totalHours < 24) {
    return {
      label:
        remMin > 0
          ? `Closes in ${totalHours}h ${remMin}m`
          : `Closes in ${totalHours}h`,
      closed: false,
    }
  }
  const days = Math.floor(totalHours / 24)
  const remHours = totalHours % 24
  return {
    label: remHours > 0 ? `Closes in ${days}d ${remHours}h` : `Closes in ${days}d`,
    closed: false,
  }
}

function isDay2Night(item: ScheduleItem): boolean {
  if (item.day !== 2) return false
  if (item.highlight) return true
  return new Date(item.startIso).getHours() >= 20
}

export function PlanScreen() {
  const prefersReducedMotion = useReducedMotion()
  const { isLoggedIn, activeGuestId, openLoginSheet } = useSession()
  const { showToast } = useToast()
  const settings = useTripSettings()
  const appearance = useAppearance()
  const { isNeonNight, toggleNeonNight } = useNeonNight()

  const planEyebrow = useText('plan.eyebrow')
  const planTitle = useText('plan.title')
  const planSubtitle = useText('plan.subtitle')
  const neonToggleLabel = useText('plan.neonToggle')
  const pollsEyebrow = useText('plan.polls.eyebrow')
  const pollsClosedLabel = useText('plan.polls.closed')
  const pollsOpenLoggedInLabel = useText('plan.polls.openLoggedIn')
  const pollsOpenLoggedOutLabel = useText('plan.polls.openLoggedOut')

  const [tab, setTab] = useState<PlanTab>('schedule')
  const [selectedDay, setSelectedDay] = useState<TripDay>(1)
  const [dayDirection, setDayDirection] = useState<1 | -1>(1)
  const [schedule, setSchedule] = useState<ScheduleItem[]>([])
  const [polls, setPolls] = useState<Poll[]>([])
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [calendarTarget, setCalendarTarget] =
    useState<CalendarSheetTarget | null>(null)

  const refreshPlan = useCallback(async () => {
    const [s, p] = await Promise.all([
      tripRepo.getSchedule(),
      tripRepo.getPolls(),
    ])
    setSchedule(s)
    setPolls(p)
  }, [])

  useEffect(() => {
    let active = true
    void Promise.all([tripRepo.getSchedule(), tripRepo.getPolls()])
      .then(([s, p]) => {
        if (!active) return
        setSchedule(s)
        setPolls(p)
      })
      .catch((err) => {
        if (!active) return
        notifyRepoError(err, { showToast })
      })
    return () => {
      active = false
    }
  }, [isLoggedIn, activeGuestId, showToast])

  usePollingRefresh(async () => {
    try {
      await refreshPlan()
    } catch {
      // Silent on background refresh
    }
  }, 20000)

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000)
    return () => window.clearInterval(id)
  }, [])

  const isInsideTrip =
    nowMs >= new Date(settings.departIso).getTime() &&
    nowMs <= new Date(settings.homeIso).getTime()

  const dayChips = useMemo(() => {
    const baseMs = new Date(settings.departIso).getTime()
    return DAY_DATES.map(({ day, iso }) => {
      const targetIso = Number.isNaN(baseMs)
        ? iso
        : new Date(baseMs + (day - 1) * 86400000).toISOString()
      return {
        day,
        dateLabel: formatShortDate(targetIso),
      }
    })
  }, [settings.departIso])

  const dayItems = useMemo(
    () => schedule.filter((item) => item.day === selectedDay),
    [schedule, selectedDay],
  )

  const dayCover =
    selectedDay === 1
      ? appearance.covers.planDay1[0]
      : selectedDay === 2
        ? appearance.covers.planDay2[0]
        : appearance.covers.planDay3[0]
  const dayCoverUrl = dayCover ? resolveCoverUrl(dayCover.path) : null
  const activeDayChip = dayChips.find((d) => d.day === selectedDay)

  const selectDay = (nextDay: TripDay) => {
    if (nextDay === selectedDay) return
    setDayDirection(nextDay > selectedDay ? 1 : -1)
    setSelectedDay(nextDay)
  }

  const handleScheduleSwipe = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (info.offset.x < -50 && selectedDay < 3) {
      selectDay((selectedDay + 1) as TripDay)
    } else if (info.offset.x > 50 && selectedDay > 1) {
      selectDay((selectedDay - 1) as TripDay)
    }
  }

  const handleVote = (poll: Poll, optionId: string) => {
    const closed =
      !poll.isOpen ||
      (poll.closesAtIso !== null &&
        nowMs >= new Date(poll.closesAtIso).getTime())
    if (closed) {
      showToast('This poll is already closed.', 'info')
      return
    }

    if (!isLoggedIn || !activeGuestId) {
      openLoginSheet((guest) => {
        void tripRepo
          .castVote(poll.id, optionId, guest.id)
          .then((updated) => {
            setPolls(updated)
          })
          .catch((err) => {
            notifyRepoError(err, { showToast, openLoginSheet })
          })
      })
      return
    }

    void tripRepo
      .castVote(poll.id, optionId, activeGuestId)
      .then((updated) => {
        setPolls(updated)
      })
      .catch((err) => {
        notifyRepoError(err, { showToast, openLoginSheet })
      })
  }

  return (
    <div className="mx-auto w-full max-w-[390px] px-4 pt-4 pb-32">
      <header className="mb-4 flex items-start justify-between gap-2">
        <div>
          <p className="caps-label text-gold/90">{planEyebrow}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ivory">
            {planTitle}
          </h1>
          <p className="mt-1 text-xs text-muted">{planSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={toggleNeonNight}
          aria-pressed={isNeonNight}
          className={`mt-1 flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors ${
            isNeonNight
              ? 'border-magenta/70 bg-magenta/20 text-ivory shadow-[0_0_16px_rgba(255,46,147,0.35)]'
              : 'border-gold/30 bg-white/5 text-muted hover:text-ivory'
          }`}
        >
          <Sparkles
            size={12}
            className={isNeonNight ? 'text-magenta' : 'text-cyan'}
          />
          <span>{neonToggleLabel}</span>
        </button>
      </header>

      {/* Segmented Control: Schedule | Polls */}
      <div
        role="tablist"
        aria-label="Plan sections"
        className="mb-5 grid grid-cols-2 gap-1 rounded-full border border-gold/30 bg-bg2/80 p-1"
      >
        {(
          [
            { id: 'schedule', label: 'Schedule' },
            { id: 'polls', label: 'Polls' },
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
                  layoutId="plan-segment-pill"
                  transition={SPRING_TAB}
                  className="absolute inset-0 rounded-full"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(34, 211, 238, 0.22) 0%, rgba(255, 46, 147, 0.22) 100%)',
                    border: '1px solid rgba(212, 175, 55, 0.5)',
                    boxShadow: '0 0 16px rgba(34, 211, 238, 0.18)',
                  }}
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          )
        })}
      </div>

      {tab === 'schedule' ? (
        <section aria-label="Trip schedule">
          {/* Day 1 / 2 / 3 Chips */}
          <div className="mb-5 grid grid-cols-3 gap-2">
            {dayChips.map(({ day, dateLabel }) => {
              const active = selectedDay === day
              const isDay2 = day === 2
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => selectDay(day)}
                  aria-pressed={active}
                  className={`flex min-h-[46px] flex-col items-center justify-center rounded-2xl border px-2 py-1.5 text-center transition-colors ${
                    active
                      ? isDay2
                        ? 'border-magenta/65 bg-magenta/16 text-ivory shadow-[0_0_18px_rgba(255,46,147,0.22)]'
                        : 'border-cyan/65 bg-cyan/16 text-ivory shadow-[0_0_18px_rgba(34,211,238,0.18)]'
                      : 'border-gold/25 bg-white/4 text-muted hover:text-ivory'
                  }`}
                >
                  <span className="caps-label text-[10px]">Day {day}</span>
                  <span className="tabular-lining mt-0.5 text-xs font-medium">
                    {dateLabel}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Day cover banner if configured */}
          {dayCoverUrl && dayCover && (
            <div className="relative mb-5 h-32 w-full overflow-hidden rounded-[22px] border border-gold/35 bg-bg2">
              <img
                src={dayCoverUrl}
                alt={`Day ${selectedDay} cover`}
                className="h-full w-full object-cover"
                style={{
                  objectPosition: `${dayCover.focalX}% ${dayCover.focalY}%`,
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `linear-gradient(180deg, rgba(11,16,38,${dayCover.overlay * 0.4}) 0%, rgba(11,16,38,${Math.min(0.92, dayCover.overlay + 0.18)}) 100%)`,
                }}
              />
              <div className="absolute inset-x-0 bottom-0 p-3.5">
                <p className="caps-label text-[10px] text-gold/95">
                  Day {selectedDay} · {activeDayChip?.dateLabel}
                </p>
              </div>
            </div>
          )}

          {/* Horizontal swipe container for timeline */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={selectedDay}
              drag={prefersReducedMotion ? false : 'x'}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.22}
              onDragEnd={handleScheduleSwipe}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: dayDirection * 24 }
              }
              animate={{ opacity: 1, x: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: dayDirection * -24 }
              }
              transition={{ duration: 0.28, ease: 'easeOut' }}
              className="relative pl-6"
            >
              {/* Vertical timeline line */}
              <div
                aria-hidden="true"
                className={`absolute top-3 bottom-3 left-[11px] w-px ${
                  selectedDay === 2
                    ? 'bg-gradient-to-b from-cyan/45 via-magenta/55 to-magenta/20'
                    : 'bg-gradient-to-b from-cyan/50 via-cyan/25 to-gold/20'
                }`}
              />

              <div className="space-y-4">
                {dayItems.map((item, idx) => {
                  const Icon = item.icon ? ICON_MAP[item.icon] : Compass
                  const isMagentaNight = isDay2Night(item)
                  const startMs = new Date(item.startIso).getTime()
                  const endMs = item.endIso
                    ? new Date(item.endIso).getTime()
                    : startMs + 90 * 60000
                  const isCurrentNow =
                    isInsideTrip && nowMs >= startMs && nowMs <= endMs

                  return (
                    <motion.article
                      key={item.id}
                      initial={
                        prefersReducedMotion
                          ? false
                          : { opacity: 0, y: 12 }
                      }
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.15 }}
                      transition={{
                        duration: 0.38,
                        delay: prefersReducedMotion ? 0 : idx * 0.04,
                        ease: 'easeOut',
                      }}
                      className="relative"
                    >
                      {/* Glowing timeline node */}
                      <span
                        aria-hidden="true"
                        className={`absolute top-5 -left-6 flex h-6 w-6 items-center justify-center rounded-full border ${
                          isMagentaNight
                            ? 'border-magenta bg-bg text-magenta shadow-[0_0_16px_rgba(255,46,147,0.7)]'
                            : 'border-cyan bg-bg text-cyan shadow-[0_0_14px_rgba(34,211,238,0.55)]'
                        }`}
                      >
                        <Icon size={12} />
                      </span>

                      <div
                        className={`glass-card p-4 ${
                          isMagentaNight
                            ? '!border-magenta/55 shadow-[0_14px_34px_rgba(255,46,147,0.16)]'
                            : ''
                        }`}
                        style={
                          isMagentaNight
                            ? {
                                background:
                                  'linear-gradient(155deg, rgba(255,46,147,0.14) 0%, rgba(18,26,61,0.82) 100%)',
                              }
                            : undefined
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`tabular-lining text-xs font-medium ${
                              isMagentaNight ? 'text-magenta' : 'text-cyan'
                            }`}
                          >
                            {formatTime(item.startIso)}
                            {item.endIso ? ` – ${formatTime(item.endIso)}` : ''}
                          </span>

                          {isCurrentNow ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-teal/60 bg-teal/20 px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-teal">
                              <span className="h-1.5 w-1.5 rounded-full bg-teal shadow-[0_0_6px_#14B8A6]" />
                              now
                            </span>
                          ) : isMagentaNight ? (
                            <span className="caps-label rounded-full border border-magenta/50 bg-magenta/15 px-2 py-0.5 text-[9.5px] text-ivory">
                              Neon Night
                            </span>
                          ) : null}
                        </div>

                        <h2
                          className={`mt-1.5 font-display text-xl font-semibold ${
                            isMagentaNight ? 'neon-sign-static' : 'text-ivory'
                          }`}
                        >
                          {item.title}
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-muted">
                          {item.subtitle}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ivory/85">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1">
                              <MapPin
                                size={12}
                                className={
                                  isMagentaNight ? 'text-magenta' : 'text-cyan'
                                }
                              />
                              {item.location}
                            </span>
                            {item.dressCode && (
                              <span className="rounded-full border border-magenta/45 bg-magenta/12 px-2.5 py-0.5 text-[10.5px] text-ivory">
                                {item.dressCode}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setCalendarTarget({ kind: 'item', item })
                            }
                            aria-label={`Add ${item.title} to calendar`}
                            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full border border-gold/30 bg-white/5 px-3 text-[11px] font-medium text-cyan transition-colors hover:bg-white/12"
                          >
                            <CalendarPlus size={12} />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>
                    </motion.article>
                  )
                })}
              </div>
            </motion.div>
          </AnimatePresence>
        </section>
      ) : (
        <section aria-label="Crew polls" className="space-y-4">
          {polls.map((poll, idx) => {
            const totalVotes = poll.options.reduce(
              (sum, opt) => sum + opt.votes,
              0,
            )
            const { label: timerLabel, closed } = formatClosesIn(
              poll.closesAtIso,
              poll.isOpen,
              nowMs,
            )

            return (
              <motion.article
                key={poll.id}
                initial={
                  prefersReducedMotion ? false : { opacity: 0, y: 12 }
                }
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{
                  duration: 0.38,
                  delay: prefersReducedMotion ? 0 : idx * 0.05,
                }}
                className="glass-card p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="caps-label text-gold/90">{pollsEyebrow}</span>
                  <span className="tabular-lining inline-flex items-center gap-1 text-[11px] text-muted">
                    <Clock3 size={12} className="text-cyan" />
                    {timerLabel}
                  </span>
                </div>

                <h2 className="mt-2 font-display text-xl font-semibold text-ivory">
                  {poll.question}
                </h2>

                <div className="mt-4 space-y-2.5">
                  {poll.options.map((opt) => {
                    const count = opt.votes
                    const pct =
                      totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0
                    const isMine = isLoggedIn && poll.myOptionId === opt.id

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={closed}
                        onClick={() => handleVote(poll, opt.id)}
                        aria-pressed={isMine}
                        className={`relative flex min-h-[46px] w-full items-center justify-between overflow-hidden rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                          isMine
                            ? 'border-cyan/65 bg-bg2/90'
                            : 'border-gold/25 bg-bg2/55 hover:border-gold/45'
                        } disabled:cursor-default`}
                      >
                        <motion.span
                          aria-hidden="true"
                          initial={
                            prefersReducedMotion
                              ? { scaleX: pct / 100 }
                              : { scaleX: 0 }
                          }
                          animate={{ scaleX: pct / 100 }}
                          transition={{
                            duration: prefersReducedMotion ? 0 : 0.45,
                            ease: 'easeOut',
                          }}
                          style={{
                            transformOrigin: 'left center',
                            background: isMine
                              ? 'linear-gradient(90deg, rgba(34,211,238,0.26) 0%, rgba(255,46,147,0.18) 100%)'
                              : 'rgba(255, 255, 255, 0.08)',
                          }}
                          className="pointer-events-none absolute inset-0"
                        />

                        <span className="relative z-10 pr-3 text-xs font-medium text-ivory">
                          {opt.label}
                          {isMine && (
                            <span className="mt-0.5 inline-flex items-center gap-1 pl-2 text-[10.5px] text-cyan">
                              <Check size={11} />
                              you voted
                            </span>
                          )}
                        </span>

                        <span className="tabular-lining relative z-10 shrink-0 text-right">
                          <span className="block text-xs font-semibold text-ivory">
                            {pct}%
                          </span>
                          <span className="block text-[10px] text-muted">
                            {count} {count === 1 ? 'vote' : 'votes'}
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>

                <p className="tabular-lining mt-3 text-[11px] text-muted">
                  {totalVotes} total {totalVotes === 1 ? 'vote' : 'votes'} ·{' '}
                  {closed
                    ? pollsClosedLabel
                    : isLoggedIn
                      ? pollsOpenLoggedInLabel
                      : pollsOpenLoggedOutLabel}
                </p>
              </motion.article>
            )
          })}
        </section>
      )}

      <CalendarSheet
        target={calendarTarget}
        onClose={() => setCalendarTarget(null)}
      />
    </div>
  )
}
