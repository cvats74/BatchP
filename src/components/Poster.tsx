import {
  motion,
  useScroll,
  useTransform,
  type PanInfo,
} from 'framer-motion'
import { ChevronUp } from 'lucide-react'
import { useMemo, useRef, type CSSProperties } from 'react'
import {
  useAppearance,
  useTripSettings,
  type HomeTileHeight,
  type PosterAlign,
  type PosterCopyKey,
  type PosterMode,
  type PosterTemplateId,
  type PosterTextSize,
  type PosterZone,
  type PosterAppearance,
} from '../data'
import { usePerfBudget } from '../lib/perf'
import {
  POSTER_ACCENT_PALETTES,
  POSTER_LINE_ORDER,
  POSTER_SIZE_SCALE,
  resolvePosterCopyValues,
  type ResolvedPosterLine,
} from '../lib/posterCopy'
import { POSTER_ZONES, resolveCoverUrl } from '../lib/siteConfig'
import { useText } from '../lib/texts'
import {
  MidnightMountainBackdrop,
  NeonSignBackdrop,
  RoyalGoldBackdrop,
  SunsetDriveBackdrop,
} from './PosterArtwork'

interface PosterProps {
  variant: 'intro' | 'hero'
  height?: HomeTileHeight
  preview?: boolean
  onEnter?: () => void
  overridePoster?: PosterAppearance
}

const SPRING_TRANSITION = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

const HERO_HEIGHT_CLASS: Record<HomeTileHeight, string> = {
  s: 'h-[272px]',
  m: 'h-[340px]',
  l: 'h-[410px]',
}

const ZONE_CONTAINER_STYLE: Record<PosterZone, CSSProperties> = {
  top: { top: 0, left: 0, right: 0 },
  upper: { top: '27%', left: 0, right: 0, transform: 'translateY(-50%)' },
  middle: { top: '48%', left: 0, right: 0, transform: 'translateY(-50%)' },
  lower: { top: '69%', left: 0, right: 0, transform: 'translateY(-50%)' },
  bottom: { bottom: 0, left: 0, right: 0 },
}

const ALIGN_CLASS: Record<PosterAlign, string> = {
  left: 'self-start text-left',
  center: 'self-center text-center',
  right: 'self-end text-right',
}

function getLineFontSizeRem(
  key: PosterCopyKey,
  size: PosterTextSize,
  textLen: number,
  template: PosterTemplateId,
  isIntro: boolean,
  heroHeight: HomeTileHeight,
): string {
  const baseMap: Record<PosterCopyKey, number> = {
    kicker: 0.66,
    location: 0.66,
    name: template === 'neon-sign' ? 2.85 : 2.65,
    title: 0.78,
    tagline: 0.74,
    date: 1.85,
    footer: 0.64,
    cta: 0.7,
  }

  const sizeScale = POSTER_SIZE_SCALE[size]
  const contextMul = isIntro
    ? 1
    : heroHeight === 's'
      ? 0.64
      : heroHeight === 'l'
        ? 0.8
        : 0.72

  let lengthShrink = 1
  if (key === 'name' || key === 'date') {
    if (textLen > 22) lengthShrink = 0.68
    else if (textLen > 14) lengthShrink = 0.8
  } else if (textLen > 38) {
    lengthShrink = 0.86
  }

  const rem = baseMap[key] * sizeScale * contextMul * lengthShrink
  return `${Math.max(0.54, Number(rem.toFixed(3)))}rem`
}

export function Poster({
  variant,
  height = 'm',
  preview = false,
  onEnter,
  overridePoster,
}: PosterProps) {
  const { isConstrained } = usePerfBudget()
  const settings = useTripSettings()
  const appearance = useAppearance()
  const containerRef = useRef<HTMLDivElement>(null)

  const homeTagline = useText('home.tagline')
  const posterSubtitle = useText('poster.subtitle')
  const inviteLabel = useText('poster.inviteLabel')
  const swipePrompt = useText('poster.swipePrompt')

  const activePoster = overridePoster ?? appearance.poster
  const template = activePoster.template
  const accent = POSTER_ACCENT_PALETTES[activePoster.accent]
  const posterImageUrl = resolveCoverUrl(activePoster.path)
  const effectiveMode: PosterMode = posterImageUrl
    ? activePoster.mode
    : 'generated'

  const resolvedCopy = useMemo(
    () =>
      resolvePosterCopyValues(activePoster.copy, settings, {
        homeTagline,
        posterSubtitle,
        inviteLabel,
        swipePrompt,
      }),
    [
      activePoster.copy,
      homeTagline,
      inviteLabel,
      posterSubtitle,
      settings,
      swipePrompt,
    ],
  )

  const linesByZone = useMemo(() => {
    const map: Record<PosterZone, ResolvedPosterLine[]> = {
      top: [],
      upper: [],
      middle: [],
      lower: [],
      bottom: [],
    }
    const isIntro = variant === 'intro'
    for (const key of POSTER_LINE_ORDER) {
      if (key === 'cta' && !isIntro) continue
      const line = resolvedCopy[key]
      if (!line.visible) continue
      map[line.zone].push(line)
    }
    return map
  }, [resolvedCopy, variant])

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end start'],
  })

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

  const isIntro = variant === 'intro'
  const isFullscreenIntro = isIntro && !preview

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (!onEnter) return
    if (info.offset.y < -55 || info.velocity.y < -280) {
      onEnter()
    }
  }

  const isNeonSign = template === 'neon-sign'
  const isRoyalGold = template === 'royal-gold'
  const isSunsetDrive = template === 'sunset-drive'

  const effectiveScrim = Math.max(activePoster.overlay, 0.36)

  const renderLine = (line: ResolvedPosterLine) => {
    const fontSize = getLineFontSizeRem(
      line.key,
      line.size,
      line.text.length,
      template,
      isIntro,
      height,
    )
    const alignCls = ALIGN_CLASS[line.align]

    switch (line.key) {
      case 'kicker': {
        const chars = line.text.split('')
        return (
          <p
            key="kicker"
            data-poster-line="kicker"
            aria-label={line.text}
            className={`caps-label max-w-full break-words leading-snug tracking-[0.2em] text-ivory/90 ${alignCls}`}
            style={{ fontSize }}
          >
            {chars.map((ch, idx) => (
              <motion.span
                key={`${ch}-${idx}`}
                initial={
                  isFullscreenIntro && !isConstrained
                    ? { opacity: 0, y: 4 }
                    : false
                }
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.35,
                  delay:
                    isFullscreenIntro && !isConstrained
                      ? 0.04 + idx * 0.012
                      : 0,
                }}
                className="inline-block"
              >
                {ch === ' ' ? '\u00A0' : ch}
              </motion.span>
            ))}
          </p>
        )
      }

      case 'location':
        return (
          <p
            key="location"
            data-poster-line="location"
            className={`caps-label max-w-full break-words leading-snug tracking-[0.2em] text-gold/85 ${alignCls}`}
            style={{ fontSize }}
          >
            {line.text}
          </p>
        )

      case 'name': {
        const nameStyle: CSSProperties = isNeonSign
          ? {
              fontSize,
              color: accent.tint,
              textShadow: `0 0 8px ${accent.glowStrong}, 0 0 22px ${accent.glowSoft}, 0 0 42px ${accent.glowSoft}`,
            }
          : isSunsetDrive
            ? {
                fontSize,
                color: '#F4F1EA',
                textShadow: '0 4px 18px rgba(8, 4, 16, 0.72)',
              }
            : {
                fontSize,
                background:
                  'linear-gradient(180deg, #FFF5DB 0%, #E7C873 55%, #BC8E2C 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                filter: 'drop-shadow(0 6px 20px rgba(0, 0, 0, 0.45))',
              }

        return (
          <div
            key="name"
            data-poster-line="name"
            className={`relative max-w-full overflow-hidden px-1.5 ${alignCls}`}
          >
            <motion.h1
              initial={
                isFullscreenIntro && !isConstrained
                  ? { opacity: 0, y: 12 }
                  : false
              }
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.5,
                delay: isFullscreenIntro && !isConstrained ? 0.16 : 0,
              }}
              className={`font-display max-w-full break-words font-semibold italic leading-[1.06] tracking-tight ${
                isNeonSign
                  ? isIntro && !isConstrained
                    ? 'neon-sign'
                    : 'neon-sign-static'
                  : ''
              }`}
              style={nameStyle}
            >
              {line.text}
            </motion.h1>

            {(template === 'midnight-mountain' || isRoyalGold) &&
              !isConstrained && (
                <span
                  aria-hidden="true"
                  className="gold-shimmer-bar pointer-events-none absolute inset-y-0 left-0 w-10"
                  style={{
                    background:
                      'linear-gradient(90deg, transparent 0%, rgba(255,248,225,0.42) 50%, transparent 100%)',
                  }}
                />
              )}

            {isRoyalGold && (
              <div
                aria-hidden="true"
                className={`mt-1.5 flex items-center gap-2 ${
                  line.align === 'left'
                    ? 'justify-start'
                    : line.align === 'right'
                      ? 'justify-end'
                      : 'justify-center'
                }`}
              >
                <span className="h-px w-8 bg-gold/60" />
                <span
                  className="h-1.5 w-1.5 rotate-45"
                  style={{ backgroundColor: accent.hex }}
                />
                <span className="h-px w-8 bg-gold/60" />
              </div>
            )}
          </div>
        )
      }

      case 'title': {
        const titleNeonStyle: CSSProperties = isSunsetDrive
          ? {
              fontSize,
              color: accent.tint,
              textShadow: `0 0 8px ${accent.glowStrong}, 0 0 20px ${accent.glowSoft}`,
            }
          : isRoyalGold
            ? {
                fontSize,
                color: '#F4F1EA',
                letterSpacing: '0.26em',
              }
            : isNeonSign
              ? {
                  fontSize,
                  color: '#E2FAFF',
                  textShadow: '0 0 10px rgba(34,211,238,0.45)',
                }
              : { fontSize }

        return (
          <div
            key="title"
            data-poster-line="title"
            className={`relative max-w-full overflow-hidden px-1.5 ${alignCls}`}
          >
            <motion.p
              initial={
                isFullscreenIntro && !isConstrained ? { opacity: 0 } : false
              }
              animate={{ opacity: 1 }}
              transition={{
                duration: 0.45,
                delay: isFullscreenIntro && !isConstrained ? 0.28 : 0,
              }}
              className={`${
                template === 'midnight-mountain'
                  ? isIntro
                    ? 'neon-sign'
                    : 'neon-sign-static'
                  : ''
              } max-w-full break-words font-sans font-medium tracking-[0.24em] uppercase`}
              style={titleNeonStyle}
            >
              {line.text}
            </motion.p>

            {template === 'midnight-mountain' && !isConstrained && (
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
        )
      }

      case 'tagline':
        return (
          <p
            key="tagline"
            data-poster-line="tagline"
            className={`max-w-[290px] break-words leading-snug text-ivory/82 ${alignCls}`}
            style={{ fontSize }}
          >
            {line.text}
          </p>
        )

      case 'date':
        return (
          <motion.p
            key="date"
            data-poster-line="date"
            initial={
              isFullscreenIntro && !isConstrained
                ? { opacity: 0, y: 10 }
                : false
            }
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.45,
              delay: isFullscreenIntro && !isConstrained ? 0.38 : 0,
            }}
            className={`tabular-lining font-display max-w-full break-words font-medium leading-tight tracking-[0.06em] text-ivory ${alignCls}`}
            style={{ fontSize }}
          >
            {line.text}
          </motion.p>
        )

      case 'footer':
        return (
          <p
            key="footer"
            data-poster-line="footer"
            className={`caps-label max-w-full break-words leading-snug tracking-[0.18em] text-gold/95 ${alignCls}`}
            style={{ fontSize }}
          >
            {line.text}
          </p>
        )

      case 'cta':
        return (
          <motion.button
            key="cta"
            data-poster-line="cta"
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onEnter?.()
            }}
            animate={isConstrained || preview ? undefined : { y: [0, -4, 0] }}
            transition={
              isConstrained || preview
                ? undefined
                : { duration: 2.1, repeat: Infinity, ease: 'easeInOut' }
            }
            className={`inline-flex min-h-[40px] max-w-full items-center gap-1.5 rounded-full px-3 py-1 font-medium tracking-[0.2em] text-ivory/85 uppercase transition-colors hover:text-ivory ${alignCls}`}
            style={{ fontSize }}
          >
            <ChevronUp size={14} style={{ color: accent.hex }} />
            <span className="break-words">{line.text}</span>
          </motion.button>
        )
    }
  }

  return (
    <motion.section
      ref={containerRef}
      aria-label="Weekend Invitation Poster"
      drag={isFullscreenIntro && !isConstrained ? 'y' : false}
      dragConstraints={{ top: -240, bottom: 0 }}
      dragElastic={{ top: 0.25, bottom: 0.04 }}
      onDragEnd={isFullscreenIntro ? handleDragEnd : undefined}
      onClick={isFullscreenIntro ? onEnter : undefined}
      initial={isFullscreenIntro ? { opacity: 1, y: 0 } : false}
      animate={{ opacity: 1, y: 0 }}
      exit={
        isFullscreenIntro
          ? {
              y: '-100%',
              opacity: 0.92,
              transition: SPRING_TRANSITION,
            }
          : undefined
      }
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className={
        isFullscreenIntro
          ? 'fixed inset-0 z-50 h-[100dvh] w-full cursor-pointer touch-pan-x overflow-hidden select-none'
          : preview && isIntro
            ? 'relative h-[500px] w-full overflow-hidden rounded-[24px] shadow-[0_22px_50px_rgba(4,7,20,0.6)] select-none'
            : `relative ${HERO_HEIGHT_CLASS[height]} w-full overflow-hidden rounded-[24px] shadow-[0_22px_50px_rgba(4,7,20,0.6)] select-none`
      }
      style={{
        background: isNeonSign
          ? '#07070D'
          : isRoyalGold
            ? '#08090F'
            : isSunsetDrive
              ? '#160828'
              : 'linear-gradient(180deg, #0B1026 0%, #121A3D 52%, #191B47 100%)',
        border: !isFullscreenIntro
          ? `1px solid ${
              isNeonSign ? accent.border : 'rgba(212, 175, 55, 0.35)'
            }`
          : undefined,
      }}
    >
      {/* Background artwork or uploaded poster image */}
      {effectiveMode === 'generated' ? (
        <>
          {template === 'midnight-mountain' && (
            <MidnightMountainBackdrop
              isIntro={isIntro}
              isConstrained={isConstrained}
              ridge1Y={ridge1Y}
              ridge2Y={ridge2Y}
              ridge3Y={ridge3Y}
              ridge4Y={ridge4Y}
            />
          )}
          {template === 'neon-sign' && (
            <NeonSignBackdrop accent={accent} isConstrained={isConstrained} />
          )}
          {template === 'royal-gold' && <RoyalGoldBackdrop accent={accent} />}
          {template === 'sunset-drive' && (
            <SunsetDriveBackdrop accent={accent} isIntro={isIntro} />
          )}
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
                background: `linear-gradient(180deg, rgba(8,10,22,${Math.min(0.95, effectiveScrim * 0.92)}) 0%, rgba(10,12,26,${effectiveScrim * 0.62}) 46%, rgba(5,7,18,${Math.min(0.96, effectiveScrim * 1.08)}) 100%)`,
              }}
            />
          )}
        </>
      )}

      {effectiveMode !== 'full' && (
        <>
          {/* Template decorative frame */}
          {isNeonSign ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-4 rounded-xl border"
              style={{
                borderColor: accent.border,
                boxShadow: `inset 0 0 18px ${accent.glowSoft}, 0 0 16px ${accent.glowSoft}`,
              }}
            />
          ) : isRoyalGold ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-3.5 border border-gold/45"
            >
              <div className="absolute inset-1.5 border border-gold/25" />
              <span className="absolute -top-1 -left-1 h-2.5 w-2.5 rotate-45 border border-gold bg-[#08090F]" />
              <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rotate-45 border border-gold bg-[#08090F]" />
              <span className="absolute -bottom-1 -left-1 h-2.5 w-2.5 rotate-45 border border-gold bg-[#08090F]" />
              <span className="absolute -right-1 -bottom-1 h-2.5 w-2.5 rotate-45 border border-gold bg-[#08090F]" />
            </div>
          ) : (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-4 border border-gold/35"
            >
              <span className="absolute -top-px -left-px h-3 w-3 border-t border-l border-gold/80" />
              <span className="absolute -top-px -right-px h-3 w-3 border-t border-r border-gold/80" />
              <span className="absolute -bottom-px -left-px h-3 w-3 border-b border-l border-gold/80" />
              <span className="absolute -right-px -bottom-px h-3 w-3 border-r border-b border-gold/80" />
            </div>
          )}

          {/* Fixed-zone overlay inside safe area */}
          <div
            className={
              isFullscreenIntro
                ? 'pointer-events-none absolute inset-0 z-10 mx-auto h-full w-full max-w-[390px] px-7 pt-[max(44px,env(safe-area-inset-top))] pb-[max(32px,env(safe-area-inset-bottom))]'
                : 'pointer-events-none absolute inset-0 z-10 h-full w-full px-6 py-6'
            }
          >
            <div className="relative h-full w-full">
              {POSTER_ZONES.map((zone) => {
                const zoneLines = linesByZone[zone]
                if (zoneLines.length === 0) return null
                return (
                  <div
                    key={zone}
                    data-poster-zone={zone}
                    style={ZONE_CONTAINER_STYLE[zone]}
                    className={`pointer-events-auto absolute flex flex-col ${
                      isIntro ? 'gap-1.5' : 'gap-1'
                    }`}
                  >
                    {zoneLines.map(renderLine)}
                  </div>
                )
              })}
            </div>
          </div>
        </>
      )}

      {effectiveMode === 'full' && isIntro && (
        <div
          className={`relative z-10 flex h-full w-full items-end justify-center ${
            isFullscreenIntro
              ? 'pb-[max(24px,env(safe-area-inset-bottom))]'
              : 'pb-5'
          }`}
        >
          <button
            type="button"
            aria-label={resolvedCopy.cta.text || 'Enter'}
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
