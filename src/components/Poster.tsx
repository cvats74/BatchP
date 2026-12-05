import {
  motion,
  useScroll,
  useTransform,
  type PanInfo,
} from 'framer-motion'
import { ChevronUp } from 'lucide-react'
import { useId, useMemo, useRef } from 'react'
import {
  formatPosterDates,
  useAppearance,
  useTripSettings,
  type PosterAppearance,
  type PosterMode,
} from '../data'
import { usePerfBudget } from '../lib/perf'
import { resolveCoverUrl } from '../lib/siteConfig'
import { useText } from '../lib/texts'

interface PosterProps {
  variant: 'intro' | 'hero'
  onEnter?: () => void
  overridePoster?: PosterAppearance
}

/** Deterministic PRNG (Mulberry32) for seeded star field & mountain ridges */
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Star {
  x: number
  y: number
  r: number
  dur: string
  delay: string
  baseOpacity: number
}

function generateStars(count: number): Star[] {
  const rand = createSeededRng(41092)
  const stars: Star[] = []
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Number((rand() * 390).toFixed(1)),
      y: Number((rand() * 440).toFixed(1)),
      r: Number((0.45 + rand() * 1.15).toFixed(2)),
      dur: `${(3.2 + rand() * 4.4).toFixed(1)}s`,
      delay: `${(rand() * 3.8).toFixed(2)}s`,
      baseOpacity: Number((0.35 + rand() * 0.55).toFixed(2)),
    })
  }
  return stars
}

interface RidgePaths {
  fillPath: string
  rimPath: string
}

function generateMountainRidge(
  seed: number,
  baseY: number,
  amplitude: number,
  height: number,
  width = 430,
  xOffset = -20,
): RidgePaths {
  const rand = createSeededRng(seed)
  const steps = 42
  const phase1 = rand() * Math.PI * 2
  const phase2 = rand() * Math.PI * 2
  const phase3 = rand() * Math.PI * 2
  const centerDip = 0.72 + rand() * 0.35

  const points: Array<[number, number]> = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = xOffset + t * width
    const envelope = Math.sin(t * Math.PI) * 0.45 + 0.55
    const ridgeNoise =
      Math.sin(t * Math.PI * 2.3 + phase1) * 0.48 +
      Math.sin(t * Math.PI * 5.7 + phase2) * 0.27 +
      Math.sin(t * Math.PI * 11.4 + phase3) * 0.14 +
      (rand() - 0.5) * 0.18
    const y = baseY - ridgeNoise * amplitude * envelope * centerDip
    points.push([Number(x.toFixed(1)), Number(y.toFixed(1))])
  }

  const rimPath = points
    .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x} ${y}`)
    .join(' ')
  const fillPath = `${rimPath} L${xOffset + width} ${height + 20} L${xOffset} ${height + 20} Z`

  return { fillPath, rimPath }
}

const SPRING_TRANSITION = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

export function Poster({ variant, onEnter, overridePoster }: PosterProps) {
  const uid = useId().replace(/:/g, '')
  const { isConstrained } = usePerfBudget()
  const settings = useTripSettings()
  const appearance = useAppearance()
  const containerRef = useRef<HTMLDivElement>(null)

  const posterSubtitle = useText('poster.subtitle')
  const inviteLabel = useText('poster.inviteLabel')
  const swipePrompt = useText('poster.swipePrompt')

  const activePoster = overridePoster ?? appearance.poster
  const posterImageUrl = resolveCoverUrl(activePoster.path)
  const effectiveMode: PosterMode = posterImageUrl
    ? activePoster.mode
    : 'generated'

  const dateLabel = formatPosterDates(settings.departIso, settings.homeIso)
  const placeShort = settings.place.split(',')[0].trim()
  const eyebrowText = `${settings.villaName.toUpperCase()} - ${placeShort.toUpperCase()}`
  const footerText = `${inviteLabel.toUpperCase()} · ${settings.crewCount} LEGENDS`

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end start'],
  })

  // Parallax ridge drift (disabled when reduced-motion or hardwareConcurrency <= 4)
  const ridge1Y = useTransform(
    scrollYProgress,
    [0, 1],
    isConstrained ? [0, 0] : [0, 14],
  )
  const ridge2Y = useTransform(
    scrollYProgress,
    [0, 1],
    isConstrained ? [0, 0] : [0, 24],
  )
  const ridge3Y = useTransform(
    scrollYProgress,
    [0, 1],
    isConstrained ? [0, 0] : [0, 34],
  )
  const ridge4Y = useTransform(
    scrollYProgress,
    [0, 1],
    isConstrained ? [0, 0] : [0, 44],
  )

  const stars = useMemo(
    () => generateStars(isConstrained ? 24 : 58),
    [isConstrained],
  )
  const ridges = useMemo(
    () => [
      generateMountainRidge(101, 470, 86, 844),
      generateMountainRidge(202, 535, 76, 844),
      generateMountainRidge(303, 608, 66, 844),
      generateMountainRidge(404, 682, 54, 844),
    ],
    [],
  )

  const isIntro = variant === 'intro'
  const eyebrowChars = useMemo(() => eyebrowText.split(''), [eyebrowText])

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (!onEnter) return
    if (info.offset.y < -55 || info.velocity.y < -280) {
      onEnter()
    }
  }

  return (
    <motion.section
      ref={containerRef}
      aria-label="Bachelor Weekend Poster"
      drag={isIntro && !isConstrained ? 'y' : false}
      dragConstraints={{ top: -240, bottom: 0 }}
      dragElastic={{ top: 0.25, bottom: 0.04 }}
      onDragEnd={isIntro ? handleDragEnd : undefined}
      onClick={isIntro ? onEnter : undefined}
      initial={isIntro ? { opacity: 1, y: 0 } : false}
      animate={{ opacity: 1, y: 0 }}
      exit={
        isIntro
          ? {
              y: '-100%',
              opacity: 0.92,
              transition: SPRING_TRANSITION,
            }
          : undefined
      }
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className={
        isIntro
          ? 'fixed inset-0 z-50 flex h-[100dvh] w-full cursor-pointer touch-pan-x flex-col justify-between overflow-hidden select-none'
          : 'relative flex h-[340px] w-full flex-col justify-between overflow-hidden rounded-[24px] border border-gold/35 shadow-[0_22px_50px_rgba(4,7,20,0.6)] select-none'
      }
      style={{
        background:
          'linear-gradient(180deg, #0B1026 0%, #121A3D 52%, #191B47 100%)',
      }}
    >
      {/* Background artwork or uploaded poster image */}
      {effectiveMode === 'generated' ? (
        <>
          {/* Slow aurora gradient shift (transform + opacity only) */}
          <div
            aria-hidden="true"
            className="aurora-layer pointer-events-none absolute -inset-12"
            style={{
              background:
                'radial-gradient(ellipse at 28% 22%, rgba(34,211,238,0.12) 0%, transparent 52%), radial-gradient(ellipse at 74% 34%, rgba(255,46,147,0.11) 0%, transparent 50%)',
            }}
          />

          {/* Rare shooting star (max one per 14s, transform + opacity only) */}
          {!isConstrained && (
            <div
              aria-hidden="true"
              className="shooting-star-streak pointer-events-none absolute top-[18%] right-[14%] h-[1.5px] w-14 -rotate-[26deg] rounded-full"
              style={{
                background:
                  'linear-gradient(90deg, rgba(244,241,234,0.95) 0%, rgba(34,211,238,0.6) 45%, transparent 100%)',
              }}
            />
          )}

          {/* Pure SVG atmospheric sky, crescent moon, stars & 4 layered mountain ridges */}
          <svg
            viewBox={isIntro ? '0 0 390 844' : '0 85 390 660'}
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
        <defs>
          <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#080C1F" stopOpacity="0.82" />
            <stop offset="48%" stopColor="#121A3D" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#1B1B4B" stopOpacity="0.9" />
          </linearGradient>

          <radialGradient id={`${uid}-moon-glow`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF4D6" stopOpacity="0.32" />
            <stop offset="45%" stopColor="#D4AF37" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#0B1026" stopOpacity="0" />
          </radialGradient>

          <mask id={`${uid}-crescent`}>
            <rect width="390" height="844" fill="black" />
            <circle cx="308" cy="148" r="18" fill="white" />
            <circle cx="316" cy="142" r="15.5" fill="black" />
          </mask>

          <linearGradient id={`${uid}-haze-1`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FF2E93" stopOpacity="0" />
            <stop offset="45%" stopColor="#FF2E93" stopOpacity="0.13" />
            <stop offset="100%" stopColor="#121A3D" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={`${uid}-haze-2`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FF2E93" stopOpacity="0" />
            <stop offset="45%" stopColor="#FF2E93" stopOpacity="0.09" />
            <stop offset="100%" stopColor="#0E1432" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={`${uid}-haze-3`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22D3EE" stopOpacity="0" />
            <stop offset="45%" stopColor="#22D3EE" stopOpacity="0.13" />
            <stop offset="100%" stopColor="#0B1026" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={`${uid}-ridge-1`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#261F52" />
            <stop offset="100%" stopColor="#14183B" />
          </linearGradient>

          <linearGradient id={`${uid}-ridge-2`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1B1D46" />
            <stop offset="100%" stopColor="#0F1432" />
          </linearGradient>

          <linearGradient id={`${uid}-ridge-3`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#111A3A" />
            <stop offset="100%" stopColor="#0A0F24" />
          </linearGradient>

          <linearGradient id={`${uid}-ridge-4`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0B122B" />
            <stop offset="100%" stopColor="#060917" />
          </linearGradient>
        </defs>

        <rect width="390" height="844" fill={`url(#${uid}-sky)`} />

        {/* Seeded twinkling stars */}
        <g>
          {stars.map((s, idx) => (
            <circle
              key={idx}
              cx={s.x}
              cy={s.y}
              r={s.r}
              fill="#F4F1EA"
              opacity={s.baseOpacity}
              className={isConstrained ? undefined : 'star-twinkle'}
              style={
                {
                  '--twinkle-dur': s.dur,
                  '--twinkle-delay': s.delay,
                } as React.CSSProperties
              }
            />
          ))}
        </g>

        {/* Thin crescent moon + soft atmospheric halo */}
        <circle cx="308" cy="148" r="54" fill={`url(#${uid}-moon-glow)`} />
        <rect
          x="286"
          y="126"
          width="44"
          height="44"
          fill="#F9EDD0"
          mask={`url(#${uid}-crescent)`}
          opacity="0.92"
        />

        {/* Layer 1: Far ridge (magenta rim) + haze */}
        <motion.g
          style={{ y: ridge1Y }}
          animate={
            isIntro && !isConstrained ? { x: [0, 5, 0] } : undefined
          }
          transition={
            isIntro && !isConstrained
              ? { duration: 16, repeat: Infinity, ease: 'easeInOut' }
              : undefined
          }
        >
          <path d={ridges[0].fillPath} fill={`url(#${uid}-ridge-1)`} />
          <path
            d={ridges[0].rimPath}
            fill="none"
            stroke="#FF2E93"
            strokeWidth="1.4"
            strokeOpacity="0.62"
          />
          <rect
            x="0"
            y="455"
            width="390"
            height="90"
            fill={`url(#${uid}-haze-1)`}
          />
        </motion.g>

        {/* Layer 2: Mid-far ridge (magenta rim) + haze */}
        <motion.g
          style={{ y: ridge2Y }}
          animate={
            isIntro && !isConstrained ? { x: [0, -7, 0] } : undefined
          }
          transition={
            isIntro && !isConstrained
              ? { duration: 14, repeat: Infinity, ease: 'easeInOut' }
              : undefined
          }
        >
          <path d={ridges[1].fillPath} fill={`url(#${uid}-ridge-2)`} />
          <path
            d={ridges[1].rimPath}
            fill="none"
            stroke="#FF2E93"
            strokeWidth="1.25"
            strokeOpacity="0.48"
          />
          <rect
            x="0"
            y="525"
            width="390"
            height="90"
            fill={`url(#${uid}-haze-2)`}
          />
        </motion.g>

        {/* Layer 3: Mid-near ridge (cyan rim) + haze */}
        <motion.g
          style={{ y: ridge3Y }}
          animate={
            isIntro && !isConstrained ? { x: [0, 9, 0] } : undefined
          }
          transition={
            isIntro && !isConstrained
              ? { duration: 12, repeat: Infinity, ease: 'easeInOut' }
              : undefined
          }
        >
          <path d={ridges[2].fillPath} fill={`url(#${uid}-ridge-3)`} />
          <path
            d={ridges[2].rimPath}
            fill="none"
            stroke="#22D3EE"
            strokeWidth="1.3"
            strokeOpacity="0.58"
          />
          <rect
            x="0"
            y="600"
            width="390"
            height="95"
            fill={`url(#${uid}-haze-3)`}
          />
        </motion.g>

        {/* Layer 4: Foreground ridge (cyan rim) */}
        <motion.g
          style={{ y: ridge4Y }}
          animate={
            isIntro && !isConstrained ? { x: [0, -11, 0] } : undefined
          }
          transition={
            isIntro && !isConstrained
              ? { duration: 10, repeat: Infinity, ease: 'easeInOut' }
              : undefined
          }
        >
          <path d={ridges[3].fillPath} fill={`url(#${uid}-ridge-4)`} />
          <path
            d={ridges[3].rimPath}
            fill="none"
            stroke="#22D3EE"
            strokeWidth="1.5"
            strokeOpacity="0.72"
          />
        </motion.g>
      </svg>

      {/* Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 38%, rgba(255,46,147,0.06) 0%, rgba(11,16,38,0.12) 48%, rgba(4,7,18,0.72) 100%)',
        }}
      />
        </>
      ) : (
        <>
          <img
            src={posterImageUrl!}
            alt={settings.title}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            style={{
              objectPosition: `${activePoster.focalX}% ${activePoster.focalY}%`,
            }}
          />
          {effectiveMode === 'photo' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `linear-gradient(180deg, rgba(8,12,31,${Math.min(0.95, activePoster.overlay * 0.9)}) 0%, rgba(11,16,38,${activePoster.overlay * 0.55}) 46%, rgba(6,9,23,${Math.min(0.96, activePoster.overlay * 1.05)}) 100%)`,
              }}
            />
          )}
        </>
      )}

      {effectiveMode !== 'full' && (
        <>
          {/* 1px gold hairline frame inset 16px with corner ticks */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-4 border border-gold/35"
          >
            <span className="absolute -top-px -left-px h-3 w-3 border-t border-l border-gold/80" />
            <span className="absolute -top-px -right-px h-3 w-3 border-t border-r border-gold/80" />
            <span className="absolute -bottom-px -left-px h-3 w-3 border-b border-l border-gold/80" />
            <span className="absolute -right-px -bottom-px h-3 w-3 border-r border-b border-gold/80" />
          </div>

          {/* Poster Content */}
          <div
            className={
              isIntro
                ? 'relative z-10 mx-auto flex h-full w-full max-w-[390px] flex-col items-center justify-between px-8 pt-[max(44px,env(safe-area-inset-top))] pb-[max(38px,env(safe-area-inset-bottom))] text-center'
                : 'relative z-10 flex h-full w-full flex-col items-center justify-between px-7 py-7 text-center'
            }
          >
            <p
              aria-label={eyebrowText}
              className="caps-label pt-2 text-[10.5px] tracking-[0.22em] text-ivory/90"
            >
              {eyebrowChars.map((ch, idx) => (
                <motion.span
                  key={`${ch}-${idx}`}
                  initial={
                    isIntro && !isConstrained ? { opacity: 0, y: 4 } : false
                  }
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.35,
                    delay: isIntro && !isConstrained ? 0.04 + idx * 0.014 : 0,
                  }}
                  className="inline-block"
                >
                  {ch === ' ' ? '\u00A0' : ch}
                </motion.span>
              ))}
            </p>

            {/* Centerpiece Typography */}
            <div className="my-auto flex flex-col items-center">
              <div className="relative overflow-hidden px-3">
                <motion.h1
                  initial={
                    isIntro && !isConstrained ? { opacity: 0, y: 12 } : false
                  }
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.5,
                    delay: isIntro && !isConstrained ? 0.18 : 0,
                  }}
                  className="font-display font-semibold italic leading-[1.06] tracking-tight"
                  style={{
                    fontSize: isIntro
                      ? 'clamp(2.6rem, 11vw, 3.35rem)'
                      : '2.15rem',
                    background:
                      'linear-gradient(180deg, #FFF5DB 0%, #E7C873 55%, #BC8E2C 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    filter: 'drop-shadow(0 6px 20px rgba(0, 0, 0, 0.45))',
                  }}
                >
                  {settings.groom}
                </motion.h1>

                {/* Gold-foil shimmer every ~8s (transform + opacity only) */}
                {!isConstrained && (
                  <span
                    aria-hidden="true"
                    className="gold-shimmer-bar pointer-events-none absolute inset-y-0 left-0 w-10"
                    style={{
                      background:
                        'linear-gradient(90deg, transparent 0%, rgba(255,248,225,0.42) 50%, transparent 100%)',
                    }}
                  />
                )}
              </div>

              <div className="relative overflow-hidden px-2">
                <motion.p
                  initial={isIntro && !isConstrained ? { opacity: 0 } : false}
                  animate={{ opacity: 1 }}
                  transition={{
                    duration: 0.45,
                    delay: isIntro && !isConstrained ? 0.32 : 0,
                  }}
                  className={`${
                    isIntro
                      ? 'neon-sign mt-4 text-xs'
                      : 'neon-sign-static mt-2.5 text-[10.5px]'
                  } font-sans font-medium tracking-[0.3em] uppercase`}
                >
                  {posterSubtitle}
                </motion.p>

                {/* Slow light sweep across neon sign (transform + opacity only) */}
                {!isConstrained && (
                  <span
                    aria-hidden="true"
                    className="neon-sweep-bar pointer-events-none absolute inset-y-0 left-0 w-12"
                    style={{
                      background:
                        'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.28) 50%, transparent 100%)',
                    }}
                  />
                )}
              </div>

              <motion.p
                initial={
                  isIntro && !isConstrained ? { opacity: 0, y: 10 } : false
                }
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.45,
                  delay: isIntro && !isConstrained ? 0.42 : 0,
                }}
                className={`tabular-lining font-display font-medium tracking-[0.06em] text-ivory ${
                  isIntro ? 'mt-7 text-3xl' : 'mt-4 text-xl'
                }`}
              >
                {dateLabel}
              </motion.p>
            </div>

            {/* Footer */}
            <div className="flex flex-col items-center gap-3 pb-1">
              <p className="caps-label text-[10px] tracking-[0.2em] text-gold/95">
                {footerText}
              </p>

              {isIntro && (
                <motion.button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onEnter?.()
                  }}
                  animate={isConstrained ? undefined : { y: [0, -4, 0] }}
                  transition={
                    isConstrained
                      ? undefined
                      : { duration: 2.1, repeat: Infinity, ease: 'easeInOut' }
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-medium tracking-[0.2em] text-ivory/85 uppercase transition-colors hover:text-ivory"
                >
                  <ChevronUp size={14} className="text-cyan" />
                  <span>{swipePrompt}</span>
                </motion.button>
              )}
            </div>
          </div>
        </>
      )}

      {effectiveMode === 'full' && isIntro && (
        <div className="relative z-10 mt-auto flex justify-center pb-[max(24px,env(safe-area-inset-bottom))]">
          <button
            type="button"
            aria-label="Enter"
            onClick={(e) => {
              e.stopPropagation()
              onEnter?.()
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/45 text-ivory/90"
          >
            <ChevronUp size={18} />
          </button>
        </div>
      )}
    </motion.section>
  )
}
