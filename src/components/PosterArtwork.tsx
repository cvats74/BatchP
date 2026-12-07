import { motion, type MotionValue } from 'framer-motion'
import { useId, useMemo, type CSSProperties } from 'react'
import type { AccentPalette } from '../lib/posterCopy'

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

interface MidnightMountainBackdropProps {
  isIntro: boolean
  isConstrained: boolean
  ridge1Y: MotionValue<number>
  ridge2Y: MotionValue<number>
  ridge3Y: MotionValue<number>
  ridge4Y: MotionValue<number>
}

export function MidnightMountainBackdrop({
  isIntro,
  isConstrained,
  ridge1Y,
  ridge2Y,
  ridge3Y,
  ridge4Y,
}: MidnightMountainBackdropProps) {
  const uid = useId().replace(/:/g, '')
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

  return (
    <>
      <div
        aria-hidden="true"
        className="aurora-layer pointer-events-none absolute -inset-12"
        style={{
          background:
            'radial-gradient(ellipse at 28% 22%, rgba(34,211,238,0.12) 0%, transparent 52%), radial-gradient(ellipse at 74% 34%, rgba(255,46,147,0.11) 0%, transparent 50%)',
        }}
      />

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
                } as CSSProperties
              }
            />
          ))}
        </g>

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

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 38%, rgba(255,46,147,0.06) 0%, rgba(11,16,38,0.12) 48%, rgba(4,7,18,0.72) 100%)',
        }}
      />
    </>
  )
}

export function NeonSignBackdrop({
  accent,
  isConstrained,
}: {
  accent: AccentPalette
  isConstrained: boolean
}) {
  const uid = useId().replace(/:/g, '')

  return (
    <>
      {/* Near-black brick wall pattern */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
      >
        <defs>
          <pattern
            id={`${uid}-bricks`}
            width="52"
            height="26"
            patternUnits="userSpaceOnUse"
          >
            <rect width="52" height="26" fill="#07070D" />
            <path
              d="M0 13 H52 M26 0 V13 M0 13 V26 M52 13 V26"
              stroke="rgba(255,255,255,0.055)"
              strokeWidth="1"
            />
            <rect
              x="2"
              y="2"
              width="22"
              height="9"
              fill="rgba(255,255,255,0.015)"
            />
            <rect
              x="28"
              y="15"
              width="22"
              height="9"
              fill="rgba(255,255,255,0.018)"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${uid}-bricks)`} />
      </svg>

      {/* Dual magenta / cyan wall ambient spill */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 44%, ${accent.glowSoft} 0%, rgba(34,211,238,0.12) 38%, rgba(5,5,9,0.92) 82%)`,
        }}
      />

      {/* Faint smoke veil (transform/opacity only) */}
      <div
        aria-hidden="true"
        className={`${isConstrained ? '' : 'smoke-drift-layer '}pointer-events-none absolute -inset-8`}
        style={{
          background:
            'radial-gradient(ellipse at 32% 65%, rgba(255,255,255,0.06) 0%, transparent 52%), radial-gradient(ellipse at 70% 35%, rgba(255,46,147,0.08) 0%, transparent 48%)',
        }}
      />
    </>
  )
}

export function RoyalGoldBackdrop({ accent }: { accent: AccentPalette }) {
  const uid = useId().replace(/:/g, '')

  const rays = useMemo(() => {
    const out: Array<{ x2: number; y2: number }> = []
    for (let i = 0; i < 24; i++) {
      const angle = (i * Math.PI * 2) / 24
      out.push({
        x2: Number((195 + Math.cos(angle) * 460).toFixed(1)),
        y2: Number((310 + Math.sin(angle) * 460).toFixed(1)),
      })
    }
    return out
  }, [])

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, #171411 0%, #0B0B0F 58%, #050507 100%)',
        }}
      />

      <svg
        viewBox="0 0 390 660"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <radialGradient id={`${uid}-sunburst`} cx="50%" cy="47%" r="52%">
            <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.22" />
            <stop offset="55%" stopColor="#D4AF37" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#050507" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="195" cy="310" r="240" fill={`url(#${uid}-sunburst)`} />

        {/* Art-deco sunburst rays */}
        <g stroke="#D4AF37" strokeOpacity="0.13" strokeWidth="0.9">
          {rays.map((ray, idx) => (
            <line key={idx} x1="195" y1="310" x2={ray.x2} y2={ray.y2} />
          ))}
        </g>

        {/* Concentric filigree rings */}
        <circle
          cx="195"
          cy="310"
          r="118"
          fill="none"
          stroke="#D4AF37"
          strokeOpacity="0.2"
          strokeWidth="0.9"
        />
        <circle
          cx="195"
          cy="310"
          r="134"
          fill="none"
          stroke={accent.hex}
          strokeOpacity="0.18"
          strokeDasharray="3 5"
          strokeWidth="0.9"
        />
      </svg>
    </>
  )
}

export function SunsetDriveBackdrop({
  accent,
  isIntro,
}: {
  accent: AccentPalette
  isIntro: boolean
}) {
  const uid = useId().replace(/:/g, '')

  return (
    <>
      <svg
        viewBox={isIntro ? '0 0 390 844' : '0 85 390 660'}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id={`${uid}-dusk`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#140724" />
            <stop offset="35%" stopColor="#3B1052" />
            <stop offset="56%" stopColor="#8E2062" />
            <stop offset="68%" stopColor="#FF7A59" />
            <stop offset="70%" stopColor="#110820" />
            <stop offset="100%" stopColor="#070512" />
          </linearGradient>

          <linearGradient id={`${uid}-sun`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF0B8" />
            <stop offset="48%" stopColor="#FF9E53" />
            <stop offset="100%" stopColor="#FF2E93" />
          </linearGradient>

          <mask id={`${uid}-sun-stripes`}>
            <rect width="390" height="844" fill="white" />
            <rect x="65" y="424" width="260" height="4" fill="black" />
            <rect x="65" y="438" width="260" height="6" fill="black" />
            <rect x="65" y="454" width="260" height="8" fill="black" />
            <rect x="65" y="472" width="260" height="11" fill="black" />
            <rect x="65" y="492" width="260" height="14" fill="black" />
          </mask>
        </defs>

        <rect width="390" height="844" fill={`url(#${uid}-dusk)`} />

        {/* Striped synthwave sun */}
        <circle
          cx="195"
          cy="432"
          r="98"
          fill={`url(#${uid}-sun)`}
          mask={`url(#${uid}-sun-stripes)`}
          opacity="0.92"
        />

        {/* Perspective grid floor below horizon y=520 */}
        <rect x="0" y="520" width="390" height="324" fill="#090616" fillOpacity="0.88" />
        <g stroke={accent.hex} strokeOpacity="0.42" strokeWidth="1">
          <line x1="0" y1="520" x2="390" y2="520" strokeOpacity="0.8" />
          <line x1="0" y1="538" x2="390" y2="538" />
          <line x1="0" y1="562" x2="390" y2="562" />
          <line x1="0" y1="594" x2="390" y2="594" />
          <line x1="0" y1="638" x2="390" y2="638" />
          <line x1="0" y1="696" x2="390" y2="696" />
          <line x1="0" y1="770" x2="390" y2="770" />

          <line x1="195" y1="520" x2="-95" y2="844" />
          <line x1="195" y1="520" x2="0" y2="844" />
          <line x1="195" y1="520" x2="88" y2="844" />
          <line x1="195" y1="520" x2="152" y2="844" />
          <line x1="195" y1="520" x2="195" y2="844" />
          <line x1="195" y1="520" x2="238" y2="844" />
          <line x1="195" y1="520" x2="302" y2="844" />
          <line x1="195" y1="520" x2="390" y2="844" />
          <line x1="195" y1="520" x2="485" y2="844" />
        </g>

        {/* Palm silhouettes */}
        <g fill="#080612">
          <path d="M-8 548 C 12 480, 26 430, 44 378 L 54 382 C 36 436, 24 486, 6 548 Z" />
          <path d="M48 380 C 18 358, -10 364, -24 384 C 0 378, 22 380, 44 390 Z" />
          <path d="M50 380 C 78 352, 108 356, 124 378 C 98 372, 74 376, 52 390 Z" />
          <path d="M46 376 C 34 342, 14 328, -8 332 C 14 340, 28 356, 40 378 Z" />
          <path d="M50 376 C 66 340, 92 328, 114 336 C 90 344, 70 360, 54 380 Z" />

          <path d="M398 548 C 378 480, 364 430, 346 378 L 336 382 C 354 436, 366 486, 384 548 Z" />
          <path d="M342 380 C 372 358, 400 364, 414 384 C 390 378, 368 380, 346 390 Z" />
          <path d="M340 380 C 312 352, 282 356, 266 378 C 292 372, 316 376, 338 390 Z" />
          <path d="M344 376 C 356 342, 376 328, 398 332 C 376 340, 362 356, 350 378 Z" />
          <path d="M340 376 C 324 340, 298 328, 276 336 C 300 344, 320 360, 336 380 Z" />
        </g>
      </svg>

      {/* Soft dusk scrim to guarantee high text contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(12,6,24,0.48) 0%, rgba(12,6,24,0.22) 45%, rgba(7,5,16,0.72) 100%)',
        }}
      />
    </>
  )
}
