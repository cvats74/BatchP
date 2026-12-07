import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from 'framer-motion'
import { Check, KeyRound, Sparkles, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react'
import { useSession, type Guest } from '../data'
import { mapRpcError } from '../lib/errors'
import { useText } from '../lib/texts'

const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

const CONFETTI_PIECES = [
  { id: 0, x: -115, y: -95, rot: -48, color: '#FF2E93', delay: 0 },
  { id: 1, x: -78, y: -125, rot: 35, color: '#22D3EE', delay: 0.04 },
  { id: 2, x: -34, y: -138, rot: -22, color: '#D4AF37', delay: 0.02 },
  { id: 3, x: 18, y: -135, rot: 54, color: '#14B8A6', delay: 0.05 },
  { id: 4, x: 72, y: -120, rot: -40, color: '#FF7A59', delay: 0.01 },
  { id: 5, x: 112, y: -92, rot: 68, color: '#FF2E93', delay: 0.06 },
  { id: 6, x: -96, y: -42, rot: 25, color: '#D4AF37', delay: 0.03 },
  { id: 7, x: 96, y: -48, rot: -55, color: '#22D3EE', delay: 0.04 },
  { id: 8, x: -52, y: -82, rot: 75, color: '#14B8A6', delay: 0.07 },
  { id: 9, x: 52, y: -86, rot: -65, color: '#FF2E93', delay: 0.02 },
  { id: 10, x: -15, y: -96, rot: 15, color: '#FF7A59', delay: 0.05 },
  { id: 11, x: 35, y: -62, rot: -30, color: '#D4AF37', delay: 0.03 },
] as const

function codeToCells(code: string): string[] {
  const cleaned = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
  return Array.from({ length: 8 }, (_, i) => cleaned[i] ?? '')
}

function LoginSheetPanel() {
  const prefersReducedMotion = useReducedMotion()
  const {
    prefillCode,
    hasUrlCode,
    rememberedCode,
    rememberedName,
    loginStartWithCodeEntry,
    loginWithCode,
    closeLoginSheet,
    consumePendingLoginCallback,
  } = useSession()

  const canOfferOneTap =
    !loginStartWithCodeEntry &&
    !hasUrlCode &&
    rememberedCode.length === 8 &&
    rememberedName.length > 0

  const [showCodeEntry, setShowCodeEntry] = useState<boolean>(
    () => !canOfferOneTap,
  )
  const [cells, setCells] = useState<string[]>(() =>
    loginStartWithCodeEntry ? codeToCells('') : codeToCells(prefillCode),
  )
  const [error, setError] = useState<string | null>(null)
  const [isChecking, setIsChecking] = useState(false)
  const [matchedGuest, setMatchedGuest] = useState<Guest | null>(null)
  const inputRefs = useRef<Array<HTMLInputElement | null>>([])
  const timerRef = useRef<number | null>(null)
  const loginTitle = useText('login.title')
  const loginSubtitle = useText('login.subtitle')
  const loginCta = useText('login.cta')

  const finishAndClose = useCallback(
    (guest: Guest) => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      consumePendingLoginCallback(guest)
      closeLoginSheet()
    },
    [closeLoginSheet, consumePendingLoginCallback],
  )

  useEffect(() => {
    if (!showCodeEntry) {
      return () => {
        if (timerRef.current) {
          window.clearTimeout(timerRef.current)
          timerRef.current = null
        }
      }
    }
    const focusTimer = window.setTimeout(() => {
      const initialLen = loginStartWithCodeEntry ? 0 : prefillCode.length
      const firstEmpty = Math.min(7, initialLen)
      inputRefs.current[firstEmpty]?.focus()
    }, 180)
    return () => {
      window.clearTimeout(focusTimer)
      if (timerRef.current) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [showCodeEntry, loginStartWithCodeEntry, prefillCode.length])

  const submitCode = useCallback(
    async (fullCode: string) => {
      const normalized = fullCode.toUpperCase().replace(/[^A-Z0-9]/g, '')
      if (normalized.length < 8) {
        setError('Enter all 8 characters of your invite code.')
        return
      }
      setIsChecking(true)
      setError(null)
      let guest: Guest | null = null
      try {
        guest = await loginWithCode(normalized)
      } catch (err) {
        setIsChecking(false)
        setError(mapRpcError(err).message)
        return
      }
      setIsChecking(false)

      if (!guest) {
        setError('Code not recognized. Check your invite or ask the organiser.')
        return
      }

      setMatchedGuest(guest)
      timerRef.current = window.setTimeout(() => {
        finishAndClose(guest)
      }, 1500)
    },
    [finishAndClose, loginWithCode],
  )

  const handleCellChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.toUpperCase().replace(/[^A-Z0-9]/g, '')
    setError(null)

    if (cleaned.length > 1) {
      const next = [...cells]
      for (let i = 0; i < cleaned.length && index + i < 8; i++) {
        next[index + i] = cleaned[i]
      }
      setCells(next)
      const nextFocus = Math.min(7, index + cleaned.length)
      inputRefs.current[nextFocus]?.focus()
      const joined = next.join('')
      if (joined.length === 8) {
        void submitCode(joined)
      }
      return
    }

    const next = [...cells]
    next[index] = cleaned
    setCells(next)

    if (cleaned && index < 7) {
      inputRefs.current[index + 1]?.focus()
    }

    const joined = next.join('')
    if (cleaned && joined.length === 8) {
      void submitCode(joined)
    }
  }

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (cells[index]) {
        const next = [...cells]
        next[index] = ''
        setCells(next)
        setError(null)
      } else if (index > 0) {
        const next = [...cells]
        next[index - 1] = ''
        setCells(next)
        inputRefs.current[index - 1]?.focus()
      }
      e.preventDefault()
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus()
      e.preventDefault()
    } else if (e.key === 'ArrowRight' && index < 7) {
      inputRefs.current[index + 1]?.focus()
      e.preventDefault()
    } else if (e.key === 'Enter') {
      void submitCode(cells.join(''))
    }
  }

  const handlePaste = (index: number, e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData
      .getData('text')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
    if (!pasted) return
    e.preventDefault()
    setError(null)

    const startAt = pasted.length >= 8 ? 0 : index
    const next = [...cells]
    for (let i = 0; i < pasted.length && startAt + i < 8; i++) {
      next[startAt + i] = pasted[i]
    }
    setCells(next)
    const targetIdx = Math.min(7, startAt + pasted.length - 1)
    inputRefs.current[targetIdx]?.focus()

    const joined = next.join('')
    if (joined.length === 8) {
      void submitCode(joined)
    }
  }

  const handleDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (info.offset.y > 85 || info.velocity.y > 320) {
      if (matchedGuest) {
        finishAndClose(matchedGuest)
      } else {
        closeLoginSheet()
      }
    }
  }

  const joinedCode = cells.join('')

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Enter invite code"
    >
      {/* Scrim */}
      <motion.button
        type="button"
        aria-label="Close invite code sheet"
        onClick={() =>
          matchedGuest ? finishAndClose(matchedGuest) : closeLoginSheet()
        }
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
        className="fixed inset-0 bg-black/70"
      />

      {/* Bottom sheet */}
      <motion.div
        drag={prefersReducedMotion ? false : 'y'}
        dragConstraints={{ top: 0, bottom: 280 }}
        dragElastic={{ top: 0.04, bottom: 0.35 }}
        onDragEnd={handleDragEnd}
        initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
        animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
        exit={
          prefersReducedMotion
            ? { opacity: 0 }
            : { y: '100%', transition: { duration: 0.25 } }
        }
        transition={SPRING_SHEET}
        className="glass-pill relative z-10 w-full max-w-[390px] overflow-hidden rounded-t-[28px] border-b-0 !bg-[#0B1026]/95 px-5 pt-3 pb-[max(26px,env(safe-area-inset-bottom))]"
      >
        {/* Drag handle */}
        <div className="mb-3 flex justify-center">
          <span className="h-1 w-10 rounded-full bg-ivory/25" />
        </div>

        {!matchedGuest ? (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="caps-label flex items-center gap-1.5 text-gold/90">
                  <KeyRound size={12} className="text-cyan" />
                  <span>Private Access</span>
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-ivory">
                  {loginTitle}
                </h2>
                <p className="mt-1 text-xs text-muted">{loginSubtitle}</p>
              </div>

              <button
                type="button"
                onClick={closeLoginSheet}
                aria-label="Close"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-gold/25 bg-white/5 text-muted hover:text-ivory"
              >
                <X size={18} />
              </button>
            </div>

            {!showCodeEntry && canOfferOneTap ? (
              <div className="mt-5 space-y-3">
                <button
                  type="button"
                  disabled={isChecking}
                  onClick={() => void submitCode(rememberedCode)}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-magenta/55 bg-magenta/20 px-4 text-sm font-medium text-ivory shadow-[0_0_22px_rgba(255,46,147,0.22)] transition-opacity hover:bg-magenta/28 disabled:opacity-45"
                >
                  <Sparkles size={15} className="text-magenta" />
                  <span>
                    {isChecking
                      ? 'Signing in...'
                      : `Continue as ${rememberedName}`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isChecking}
                  onClick={() => {
                    setError(null)
                    setCells(codeToCells(rememberedCode))
                    setShowCodeEntry(true)
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-gold/25 bg-white/5 px-4 text-xs font-medium text-muted transition-colors hover:text-ivory"
                >
                  Use a different code
                </button>

                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-coral/40 bg-coral/10 px-3 py-2 text-xs text-coral"
                  >
                    {error}
                  </p>
                )}
              </div>
            ) : (
              <>
                {/* 8-box code input */}
                <motion.div
                  animate={
                    error && !prefersReducedMotion
                      ? { x: [0, -6, 6, -4, 4, 0] }
                      : { x: 0 }
                  }
                  transition={{ duration: 0.32 }}
                  className="mt-5 grid grid-cols-8 gap-1.5"
                >
                  {cells.map((char, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        inputRefs.current[idx] = el
                      }}
                      type="text"
                      inputMode="text"
                      autoCapitalize="characters"
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      maxLength={8}
                      value={char}
                      aria-label={`Code character ${idx + 1} of 8`}
                      onChange={(e) => handleCellChange(idx, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(idx, e)}
                      onPaste={(e) => handlePaste(idx, e)}
                      onFocus={(e) => e.currentTarget.select()}
                      className={`tabular-lining h-12 w-full rounded-xl border text-center font-sans text-[16px] font-semibold uppercase tracking-wider text-ivory outline-none transition-colors ${
                        char
                          ? 'border-cyan/65 bg-cyan/10 shadow-[0_0_12px_rgba(34,211,238,0.18)]'
                          : 'border-gold/35 bg-bg2/80 focus:border-magenta/70 focus:bg-white/8'
                      }`}
                    />
                  ))}
                </motion.div>

                {error && (
                  <p
                    role="alert"
                    className="mt-3 rounded-xl border border-coral/40 bg-coral/10 px-3 py-2 text-xs text-coral"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  disabled={isChecking || joinedCode.length < 8}
                  onClick={() => void submitCode(joinedCode)}
                  className="mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-magenta/55 bg-magenta/20 px-4 text-sm font-medium text-ivory shadow-[0_0_22px_rgba(255,46,147,0.22)] transition-opacity hover:bg-magenta/28 disabled:opacity-45"
                >
                  <Sparkles size={15} className="text-magenta" />
                  <span>{isChecking ? 'Checking code...' : loginCta}</span>
                </button>
              </>
            )}

            {import.meta.env.DEV && (
              <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
                <span>Dev: {window.location.origin}/?code=CREW24K9</span>
                <button
                  type="button"
                  onClick={() => {
                    const demo = codeToCells('CREW24K9')
                    setCells(demo)
                    void submitCode('CREW24K9')
                  }}
                  className="min-h-[32px] font-medium text-cyan hover:underline"
                >
                  Fill CREW24K9
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="relative flex flex-col items-center py-6 text-center">
            {/* Confetti burst */}
            {!prefersReducedMotion && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-1/2"
              >
                {CONFETTI_PIECES.map((piece) => (
                  <motion.span
                    key={piece.id}
                    initial={{ x: 0, y: 0, opacity: 1, scale: 0.6, rotate: 0 }}
                    animate={{
                      x: piece.x,
                      y: piece.y,
                      opacity: [1, 1, 0],
                      scale: [0.8, 1.1, 0.9],
                      rotate: piece.rot,
                    }}
                    transition={{
                      duration: 0.95,
                      delay: piece.delay,
                      ease: 'easeOut',
                    }}
                    className="absolute block h-2.5 w-1.5 rounded-xs"
                    style={{ backgroundColor: piece.color }}
                  />
                ))}
              </div>
            )}

            <motion.div
              initial={prefersReducedMotion ? false : { scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={SPRING_SHEET}
              className="flex h-14 w-14 items-center justify-center rounded-full border border-teal/55 bg-teal/20 text-teal shadow-[0_0_26px_rgba(20,184,166,0.35)]"
            >
              <Check size={26} />
            </motion.div>

            <p className="caps-label mt-4 text-gold/90">Pass Verified</p>
            <h2 className="mt-1.5 font-display text-3xl font-semibold italic text-ivory">
              Welcome, {matchedGuest.name}
            </h2>
            <p className="mt-1.5 text-xs text-muted">
              Signed in as “{matchedGuest.nickname}”
            </p>

            <button
              type="button"
              onClick={() => finishAndClose(matchedGuest)}
              className="mt-5 flex min-h-[44px] items-center justify-center rounded-full border border-gold/40 bg-white/8 px-6 text-xs font-medium text-ivory hover:bg-white/14"
            >
              Continue
            </button>
          </div>
        )}
      </motion.div>
    </div>
  )
}

export function LoginSheet() {
  const { isLoginSheetOpen } = useSession()

  return (
    <AnimatePresence>
      {isLoginSheetOpen && <LoginSheetPanel />}
    </AnimatePresence>
  )
}
