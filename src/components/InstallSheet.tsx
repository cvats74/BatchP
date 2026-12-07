import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from 'framer-motion'
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSession, useToast } from '../data'
import {
  clearDeferredInstallPrompt,
  detectInstallPlatform,
  getDeferredInstallPrompt,
  isStandaloneInstalled,
  markInstallPromptDismissed,
  subscribeInstallPrompt,
  syncManifestCode,
  type InstallPlatform,
} from '../lib/pwa'

const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

async function copyShareUrl(): Promise<void> {
  const url = window.location.href
  try {
    await navigator.clipboard.writeText(url)
    return
  } catch {
    const ta = document.createElement('textarea')
    ta.value = url
    ta.setAttribute('readonly', '')
    ta.style.position = 'absolute'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    if (!ok) {
      throw new Error('Copy failed')
    }
  }
}

function InstallSheetPanel() {
  const prefersReducedMotion = useReducedMotion()
  const { rememberedCode, rememberedName, closeInstallSheet } = useSession()
  const { showToast } = useToast()

  const [platform, setPlatform] = useState<InstallPlatform>(() =>
    detectInstallPlatform(),
  )
  const [installing, setInstalling] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)
  const standalone = isStandaloneInstalled()

  useEffect(() => {
    syncManifestCode(rememberedCode)
    const refresh = () => {
      setPlatform(detectInstallPlatform())
    }
    refresh()
    return subscribeInstallPrompt(refresh)
  }, [rememberedCode])

  const dismissWithCooldown = () => {
    markInstallPromptDismissed()
    closeInstallSheet()
  }

  const handleDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (info.offset.y > 85 || info.velocity.y > 320) {
      dismissWithCooldown()
    }
  }

  const handleNativeInstall = async () => {
    const promptEvent = getDeferredInstallPrompt()
    if (!promptEvent || installing) return
    setInstalling(true)
    try {
      syncManifestCode(rememberedCode)
      await promptEvent.prompt()
      const choice = await promptEvent.userChoice
      clearDeferredInstallPrompt()
      if (choice.outcome === 'accepted') {
        showToast("Adding Monty's Trip to your Home Screen.", 'success')
        closeInstallSheet()
      } else {
        markInstallPromptDismissed()
        closeInstallSheet()
      }
    } catch {
      showToast('Could not start install prompt.', 'error')
    } finally {
      setInstalling(false)
    }
  }

  const handleCopyLink = async () => {
    try {
      await copyShareUrl()
      setCopiedLink(true)
      showToast('Link copied — open it in Chrome or Safari.', 'success')
      window.setTimeout(() => setCopiedLink(false), 2000)
    } catch {
      showToast('Copy failed. Use the browser menu to open externally.', 'error')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Add to Home Screen"
    >
      <motion.button
        type="button"
        aria-label="Close install prompt"
        onClick={dismissWithCooldown}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 bg-black/70"
      />

      <motion.div
        drag={prefersReducedMotion ? false : 'y'}
        dragConstraints={{ top: 0, bottom: 260 }}
        dragElastic={{ top: 0.04, bottom: 0.35 }}
        onDragEnd={handleDragEnd}
        initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
        animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
        exit={
          prefersReducedMotion
            ? { opacity: 0 }
            : { y: '100%', transition: { duration: 0.24 } }
        }
        transition={SPRING_SHEET}
        className="glass-pill relative z-10 w-full max-w-[390px] overflow-hidden rounded-t-[28px] border-b-0 !bg-[#0B1026]/95 px-5 pt-3 pb-[max(26px,env(safe-area-inset-bottom))]"
      >
        <div className="mb-3 flex justify-center">
          <span className="h-1 w-10 rounded-full bg-ivory/25" />
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt=""
              width={44}
              height={44}
              className="h-11 w-11 shrink-0 rounded-2xl border border-gold/40"
            />
            <div>
              <p className="caps-label text-gold/90">Offline Weekend App</p>
              <h2 className="mt-0.5 font-display text-2xl font-semibold text-ivory">
                Add to Home Screen
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissWithCooldown}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-gold/25 bg-white/5 text-muted hover:text-ivory"
          >
            <X size={18} />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-muted">
          Keep the schedule, villa address, and saved info handy even with
          spotty Bhimtal hill reception.{' '}
          {rememberedCode ? (
            <span className="text-ivory">
              Your saved entry code (
              {rememberedName ? `${rememberedName} · ` : ''}
              {rememberedCode}) comes along with the install.
            </span>
          ) : (
            <span className="text-ivory">
              If you enter your entry code first, it comes along with the
              install.
            </span>
          )}
        </p>

        {standalone ? (
          <div className="mt-4 rounded-2xl border border-teal/40 bg-teal/12 px-4 py-3 text-xs text-teal">
            Already installed on your Home Screen.
          </div>
        ) : platform === 'in_app' ? (
          <div className="mt-4 space-y-3">
            <div className="flex items-start gap-3 rounded-2xl border border-gold/30 bg-white/[0.04] p-3.5">
              <ExternalLink
                size={18}
                className="mt-0.5 shrink-0 text-cyan"
              />
              <div>
                <p className="text-sm font-medium text-ivory">
                  Open in Chrome or Safari
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  In-app browsers block Home Screen installs. Copy this link and
                  open it in Chrome or Safari.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-cyan/55 bg-cyan/18 px-4 text-sm font-medium text-ivory hover:bg-cyan/25"
            >
              {copiedLink ? (
                <Check size={16} className="text-teal" />
              ) : (
                <Copy size={16} className="text-cyan" />
              )}
              <span>{copiedLink ? 'Link copied' : 'Copy link'}</span>
            </button>
          </div>
        ) : platform === 'ios' ? (
          <ol className="mt-4 space-y-2.5">
            <li className="flex items-center gap-3 rounded-2xl border border-gold/25 bg-white/[0.04] px-3.5 py-2.5 text-xs text-ivory">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-cyan/40 bg-cyan/12 text-cyan">
                <Share size={14} />
              </span>
              <span>
                1. Tap <strong className="font-semibold">Share</strong> in
                Safari&apos;s toolbar
              </span>
            </li>
            <li className="flex items-center gap-3 rounded-2xl border border-gold/25 bg-white/[0.04] px-3.5 py-2.5 text-xs text-ivory">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-cyan/40 bg-cyan/12 text-cyan">
                <PlusSquare size={14} />
              </span>
              <span>
                2. Tap{' '}
                <strong className="font-semibold">Add to Home Screen</strong>
              </span>
            </li>
            <li className="flex items-center gap-3 rounded-2xl border border-gold/25 bg-white/[0.04] px-3.5 py-2.5 text-xs text-ivory">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-teal/40 bg-teal/15 text-teal">
                <Check size={14} />
              </span>
              <span>
                3. Tap <strong className="font-semibold">Add</strong> at top
                right
              </span>
            </li>
          </ol>
        ) : platform === 'native' ? (
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={dismissWithCooldown}
              className="flex min-h-[46px] items-center justify-center rounded-2xl border border-gold/25 bg-white/5 px-4 text-xs font-medium text-muted hover:text-ivory"
            >
              Not now
            </button>
            <button
              type="button"
              disabled={installing}
              onClick={() => void handleNativeInstall()}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-magenta/55 bg-magenta/20 px-4 text-sm font-medium text-ivory shadow-[0_0_22px_rgba(255,46,147,0.22)] hover:bg-magenta/28 disabled:opacity-50"
            >
              <Download size={16} className="text-magenta" />
              <span>{installing ? 'Opening...' : 'Install'}</span>
            </button>
          </div>
        ) : (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-gold/25 bg-white/[0.04] p-3.5 text-xs text-muted">
            <Smartphone size={18} className="mt-0.5 shrink-0 text-cyan" />
            <span>
              Open your browser menu and choose{' '}
              <strong className="font-medium text-ivory">
                Install app
              </strong>{' '}
              or{' '}
              <strong className="font-medium text-ivory">
                Add to Home Screen
              </strong>
              .
            </span>
          </div>
        )}

        {platform !== 'native' && (
          <button
            type="button"
            onClick={dismissWithCooldown}
            className="mt-4 flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-gold/25 bg-white/5 px-4 text-xs font-medium text-muted hover:text-ivory"
          >
            Not now
          </button>
        )}
      </motion.div>
    </div>
  )
}

export function InstallSheet() {
  const { isInstallSheetOpen } = useSession()

  return (
    <AnimatePresence>
      {isInstallSheetOpen && <InstallSheetPanel />}
    </AnimatePresence>
  )
}
