import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from 'framer-motion'
import {
  Camera,
  KeyRound,
  LogOut,
  PlusSquare,
  RefreshCw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import { useSession, useToast } from '../data'
import { mapRpcError } from '../lib/errors'
import { isStandaloneInstalled } from '../lib/pwa'
import { resolveCoverUrl } from '../lib/siteConfig'

const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

export function ProfileButton({ className = '' }: { className?: string }) {
  const { currentGuest, isLoggedIn, openProfileMenu } = useSession()
  const photoUrl = resolveCoverUrl(currentGuest?.photoPath)

  return (
    <button
      type="button"
      onClick={openProfileMenu}
      aria-label="Open profile menu"
      className={`flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-gold/40 bg-bg2/85 text-xs font-semibold text-ivory shadow-[0_6px_18px_rgba(6,8,20,0.45)] transition-colors hover:border-cyan/60 hover:bg-bg2 ${className}`}
      style={{
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
    >
      {isLoggedIn && currentGuest ? (
        photoUrl ? (
          <img
            src={photoUrl}
            alt={currentGuest.name}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{currentGuest.initials || '?'}</span>
        )
      ) : (
        <User size={17} className="text-ivory/85" />
      )}
    </button>
  )
}

function ProfileMenuPanel() {
  const prefersReducedMotion = useReducedMotion()
  const {
    currentGuest,
    isLoggedIn,
    isAdminSession,
    closeProfileMenu,
    openLoginSheet,
    openInstallSheet,
    logout,
    setMyPhoto,
  } = useSession()
  const { showToast } = useToast()

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  const photoUrl = resolveCoverUrl(currentGuest?.photoPath)

  const handleDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (info.offset.y > 85 || info.velocity.y > 320) {
      closeProfileMenu()
    }
  }

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || uploadingPhoto) return
    setUploadingPhoto(true)
    try {
      await setMyPhoto(file)
      showToast('Profile photo updated.', 'success')
    } catch (err) {
      showToast(
        mapRpcError(err, 'Could not update profile photo.').message,
        'error',
      )
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleLogout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await logout()
      closeProfileMenu()
      showToast('Signed out.', 'info')
    } catch (err) {
      showToast(mapRpcError(err, 'Could not sign out.').message, 'error')
    } finally {
      setLoggingOut(false)
    }
  }

  const handleUseDifferentCode = () => {
    closeProfileMenu()
    openLoginSheet(undefined, { startWithCodeEntry: true })
  }

  const handleEnterCode = () => {
    closeProfileMenu()
    openLoginSheet()
  }

  const handleAddToHomeScreen = () => {
    closeProfileMenu()
    if (isStandaloneInstalled()) {
      showToast('Already installed on your Home Screen.', 'info')
      return
    }
    openInstallSheet()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Profile menu"
    >
      <motion.button
        type="button"
        aria-label="Close profile menu"
        onClick={closeProfileMenu}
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
          {isLoggedIn && currentGuest ? (
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-gold/45 bg-bg2 text-sm font-semibold text-ivory">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={currentGuest.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  currentGuest.initials || '?'
                )}
              </span>
              <div className="min-w-0">
                <h2 className="truncate font-display text-2xl font-semibold text-ivory">
                  {currentGuest.name}
                </h2>
                {currentGuest.nickname && (
                  <p className="truncate text-xs text-muted">
                    {currentGuest.nickname}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-gold/35 bg-white/5 text-muted">
                <User size={20} />
              </span>
              <div>
                <h2 className="font-display text-2xl font-semibold text-ivory">
                  Guest access
                </h2>
                <p className="text-xs text-muted">
                  Enter your 8-character invite code
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={closeProfileMenu}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-gold/25 bg-white/5 text-muted hover:text-ivory"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-5 space-y-2.5">
          {isLoggedIn && currentGuest ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoChange(e)}
                className="hidden"
              />

              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[46px] w-full items-center justify-between rounded-2xl border border-gold/30 bg-white/5 px-4 text-left text-sm font-medium text-ivory transition-colors hover:bg-white/10 disabled:opacity-50"
              >
                <span className="flex items-center gap-2.5">
                  <Camera size={16} className="text-cyan" />
                  <span>
                    {uploadingPhoto ? 'Uploading photo...' : 'Set my photo'}
                  </span>
                </span>
                {uploadingPhoto && (
                  <RefreshCw size={14} className="animate-spin text-cyan" />
                )}
              </button>

              <button
                type="button"
                onClick={handleUseDifferentCode}
                className="flex min-h-[46px] w-full items-center gap-2.5 rounded-2xl border border-gold/25 bg-white/5 px-4 text-left text-sm font-medium text-ivory transition-colors hover:bg-white/10"
              >
                <KeyRound size={16} className="text-gold" />
                <span>Use a different code</span>
              </button>

              <button
                type="button"
                disabled={loggingOut}
                onClick={() => void handleLogout()}
                className="flex min-h-[46px] w-full items-center gap-2.5 rounded-2xl border border-coral/35 bg-coral/10 px-4 text-left text-sm font-medium text-coral transition-colors hover:bg-coral/18 disabled:opacity-50"
              >
                <LogOut size={16} />
                <span>{loggingOut ? 'Logging out...' : 'Log out'}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleEnterCode}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-magenta/55 bg-magenta/20 px-4 text-sm font-medium text-ivory shadow-[0_0_22px_rgba(255,46,147,0.22)] transition-opacity hover:bg-magenta/28"
            >
              <KeyRound size={16} className="text-magenta" />
              <span>Enter your code</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleAddToHomeScreen}
            className="flex min-h-[44px] w-full items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 text-left text-xs font-medium text-muted transition-colors hover:text-ivory"
          >
            <span className="flex items-center gap-2.5">
              <PlusSquare size={15} className="text-teal" />
              <span>Add to Home Screen</span>
            </span>
          </button>

          {isAdminSession && (
            <Link
              to="/admin"
              onClick={closeProfileMenu}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-2xl border border-gold/30 bg-white/[0.04] px-4 text-xs font-medium text-ivory transition-colors hover:bg-white/10"
            >
              <ShieldCheck size={15} className="text-gold" />
              <span>Admin portal</span>
            </Link>
          )}
        </div>

        <footer className="mt-5 border-t border-white/10 pt-3.5 text-center">
          <Link
            to="/admin"
            onClick={closeProfileMenu}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3 text-xs text-muted transition-colors hover:text-ivory"
          >
            <ShieldCheck size={14} className="text-gold/80" />
            <span>
              {isAdminSession ? 'Admin portal' : 'Organiser sign-in'}
            </span>
          </Link>
        </footer>
      </motion.div>
    </div>
  )
}

export function ProfileMenu() {
  const { isProfileMenuOpen } = useSession()

  return (
    <AnimatePresence>
      {isProfileMenuOpen && <ProfileMenuPanel />}
    </AnimatePresence>
  )
}
