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
  type PosterAppearance,
  type PosterMode,
} from '../data'
import { usePerfBudget } from '../lib/perf'
import {
  POSTER_ACCENT_PALETTES,
  resolvePosterCopyValues,
} from '../lib/posterCopy'
import { resolveCoverUrl } from '../lib/siteConfig'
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
  onEnter?: () => void
  overridePoster?: PosterAppearance
}

const SPRING_TRANSITION = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

const HERO_HEIGHT_CLASS: Record<HomeTileHeight, string> = {
  s: 'min-h-[272px]',
  m: 'min-h-[340px]',
  l: 'min-h-[410px]',
}

function getDisplayNameFontSize(
  text: string,
  isIntro: boolean,
  isNeonSign: boolean,
): string {
  const len = text.trim().length
  if (isIntro) {
    if (isNeonSign) {
      return len > 14
        ? 'clamp(2rem, 8.5vw, 2.75rem)'
        : 'clamp(2.9rem, 13vw, 3.85rem)'
    }
    return len > 14
      ? 'clamp(1.95rem, 8vw, 2.65rem)'
      : 'clamp(2.55rem, 11vw, 3.35rem)'
  }
  if (isNeonSign) {
    return len > 14 ? '1.75rem' : '2.45rem'
  }
  return len > 14 ? '1.65rem' : '2.1rem'
}

export function Poster({
  variant,
  height = 'm',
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

  const topLine =
    template === 'midnight-mountain' && resolvedCopy.location.visible
      ? resolvedCopy.location
      : resolvedCopy.kicker
  const secondaryTopLine =
    template === 'midnight-mountain' &&
    resolvedCopy.location.visible &&
    resolvedCopy.kicker.visible
      ? resolvedCopy.kicker
      : null
  const bottomLocationLine =
    template !== 'midnight-mountain' && resolvedCopy.location.visible
      ? resolvedCopy.location
      : null

  const topChars = useMemo(
    () => (topLine.visible ? topLine.text.split('') : []),
    [topLine],
  )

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

  const nameStyle: CSSProperties = isNeonSign
    ? {
        fontSize: getDisplayNameFontSize(resolvedCopy.name.text, isIntro, true),
        color: accent.tint,
        textShadow: `0 0 8px ${accent.glowStrong}, 0 0 22px ${accent.glowSoft}, 0 0 42px ${accent.glowSoft}`,
      }
    : isSunsetDrive
      ? {
          fontSize: getDisplayNameFontSize(
            resolvedCopy.name.text,
            isIntro,
            false,
          ),
          color: '#F4F1EA',
          textShadow: '0 4px 18px rgba(8, 4, 16, 0.72)',
        }
      : {
          fontSize: getDisplayNameFontSize(
            resolvedCopy.name.text,
            isIntro,
            false,
          ),
          background:
            'linear-gradient(180deg, #FFF5DB 0%, #E7C873 55%, #BC8E2C 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          filter: 'drop-shadow(0 6px 20px rgba(0, 0, 0, 0.45))',
        }

  const titleNeonStyle: CSSProperties | undefined = isSunsetDrive
    ? {
        color: accent.tint,
        textShadow: `0 0 8px ${accent.glowStrong}, 0 0 20px ${accent.glowSoft}`,
      }
    : isRoyalGold
      ? {
          color: '#F4F1EA',
          letterSpacing: '0.28em',
        }
      : isNeonSign
        ? {
            color: '#E2FAFF',
            textShadow: '0 0 10px rgba(34,211,238,0.45)',
          }
        : undefined

  // Guarantee minimum readable scrim in photo mode even if overlay slider is low
  const effectiveScrim = Math.max(activePoster.overlay, 0.36)

  return (
    <motion.section
      ref={containerRef}
      aria-label="Weekend Invitation Poster"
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
          : `relative flex ${HERO_HEIGHT_CLASS[height]} w-full flex-col justify-between overflow-hidden rounded-[24px] shadow-[0_22px_50px_rgba(4,7,20,0.6)] select-none`
      }
      style={{
        background: isNeonSign
          ? '#07070D'
          : isRoyalGold
            ? '#08090F'
            : isSunsetDrive
              ? '#160828'
              : 'linear-gradient(180deg, #0B1026 0%, #121A3D 52%, #191B47 100%)',
        border: !isIntro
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

          {/* Poster Content */}
          <div
            className={
              isIntro
                ? 'relative z-10 mx-auto flex h-full w-full max-w-[390px] flex-col items-center justify-between gap-2 px-7 pt-[max(42px,env(safe-area-inset-top))] pb-[max(34px,env(safe-area-inset-bottom))] text-center'
                : 'relative z-10 flex h-full w-full flex-col items-center justify-between gap-2 px-6 py-6 text-center'
            }
          >
            {/* Top Kicker / Location slot */}
            <div className="flex max-w-full flex-col items-center gap-0.5 pt-1">
              {topLine.visible && (
                <p
                  aria-label={topLine.text}
                  className="caps-label max-w-full break-words text-[10px] tracking-[0.2em] text-ivory/90"
                >
                  {topChars.map((ch, idx) => (
                    <motion.span
                      key={`${ch}-${idx}`}
                      initial={
                        isIntro && !isConstrained ? { opacity: 0, y: 4 } : false
                      }
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.35,
                        delay:
                          isIntro && !isConstrained ? 0.04 + idx * 0.012 : 0,
                      }}
                      className="inline-block"
                    >
                      {ch === ' ' ? '\u00A0' : ch}
                    </motion.span>
                  ))}
                </p>
              )}

              {secondaryTopLine && (
                <p className="caps-label max-w-full break-words text-[9.5px] tracking-[0.22em] text-gold/80">
                  {secondaryTopLine.text}
                </p>
              )}
            </div>

            {/* Centerpiece Typography */}
            <div className="my-auto flex max-w-full flex-col items-center">
              {resolvedCopy.name.visible && (
                <div className="relative max-w-full overflow-hidden px-2">
                  <motion.h1
                    initial={
                      isIntro && !isConstrained ? { opacity: 0, y: 12 } : false
                    }
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.5,
                      delay: isIntro && !isConstrained ? 0.16 : 0,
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
                    {resolvedCopy.name.text}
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
                </div>
              )}

              {isRoyalGold && (
                <div className="my-2 flex items-center gap-2">
                  <span className="h-px w-8 bg-gold/60" />
                  <span
                    className="h-1.5 w-1.5 rotate-45"
                    style={{ backgroundColor: accent.hex }}
                  />
                  <span className="h-px w-8 bg-gold/60" />
                </div>
              )}

              {resolvedCopy.title.visible && (
                <div className="relative max-w-full overflow-hidden px-2">
                  <motion.p
                    initial={
                      isIntro && !isConstrained ? { opacity: 0 } : false
                    }
                    animate={{ opacity: 1 }}
                    transition={{
                      duration: 0.45,
                      delay: isIntro && !isConstrained ? 0.28 : 0,
                    }}
                    className={`${
                      template === 'midnight-mountain'
                        ? isIntro
                          ? 'neon-sign mt-3 text-xs'
                          : 'neon-sign-static mt-2 text-[10.5px]'
                        : isIntro
                          ? 'mt-2.5 text-xs'
                          : 'mt-1.5 text-[10.5px]'
                    } max-w-full break-words font-sans font-medium tracking-[0.26em] uppercase`}
                    style={titleNeonStyle}
                  >
                    {resolvedCopy.title.text}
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
              )}

              {resolvedCopy.tagline.visible && (
                <p className="mt-1.5 max-w-[280px] break-words text-[11px] leading-snug text-ivory/80">
                  {resolvedCopy.tagline.text}
                </p>
              )}

              {resolvedCopy.date.visible && (
                <motion.p
                  initial={
                    isIntro && !isConstrained ? { opacity: 0, y: 10 } : false
                  }
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.45,
                    delay: isIntro && !isConstrained ? 0.38 : 0,
                  }}
                  className={`tabular-lining font-display max-w-full break-words font-medium tracking-[0.06em] text-ivory ${
                    isIntro ? 'mt-5 text-3xl' : 'mt-3 text-xl'
                  }`}
                >
                  {resolvedCopy.date.text}
                </motion.p>
              )}

              {bottomLocationLine && (
                <p className="caps-label mt-1.5 max-w-full break-words text-[9.5px] tracking-[0.18em] text-muted">
                  {bottomLocationLine.text}
                </p>
              )}
            </div>

            {/* Footer */}
            <div className="flex max-w-full flex-col items-center gap-2 pb-1">
              {resolvedCopy.footer.visible && (
                <p className="caps-label max-w-full break-words text-[9.5px] tracking-[0.18em] text-gold/95">
                  {resolvedCopy.footer.text}
                </p>
              )}

              {isIntro && resolvedCopy.cta.visible && (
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
                  <ChevronUp
                    size={14}
                    style={{ color: accent.hex }}
                  />
                  <span>{resolvedCopy.cta.text}</span>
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
