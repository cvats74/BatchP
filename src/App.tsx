import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { DevSessionBar } from './components/DevSessionBar'
import { InstallSheet } from './components/InstallSheet'
import { LoginSheet } from './components/LoginSheet'
import { Poster } from './components/Poster'
import { ProfileMenu } from './components/ProfileMenu'
import { TabBar } from './components/TabBar'
import {
  SessionProvider,
  ThemeProvider,
  ToastProvider,
  TripSettingsProvider,
  useNeonNight,
  useSession,
  useToast,
} from './data'
import { usePerfBudget } from './lib/perf'
import {
  consumeSwUpdatedFlag,
  shouldAutoShowInstallPrompt,
  syncManifestCode,
} from './lib/pwa'
import { HomeScreen } from './screens/HomeScreen'
import { MomentsScreen } from './screens/MomentsScreen'
import { PayScreen } from './screens/PayScreen'
import { PlanScreen } from './screens/PlanScreen'

const AdminScreen = lazy(() => import('./screens/AdminScreen'))

const INTRO_LAST_SEEN_KEY = 'bachparty.intro.lastSeenAt.v1'
const INTRO_TTL_MS = 12 * 60 * 60 * 1000

function shouldShowIntro(): boolean {
  try {
    const raw = window.localStorage.getItem(INTRO_LAST_SEEN_KEY)
    if (!raw) return true
    const lastSeen = Number(raw)
    if (Number.isNaN(lastSeen)) return true
    return Date.now() - lastSeen >= INTRO_TTL_MS
  } catch {
    return true
  }
}

function markIntroSeen(): void {
  try {
    window.localStorage.setItem(INTRO_LAST_SEEN_KEY, String(Date.now()))
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function AdminRouteFallback() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-4">
      <div className="glass-card px-6 py-4 text-sm text-muted">
        Loading admin console...
      </div>
    </div>
  )
}

function AnimatedRoutes() {
  const location = useLocation()

  return (
    <AnimatePresence mode="wait">
      <motion.main
        key={location.pathname}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="min-h-[100dvh]"
      >
        <Routes location={location}>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/plan" element={<PlanScreen />} />
          <Route path="/moments" element={<MomentsScreen />} />
          <Route path="/pay" element={<PayScreen />} />
          <Route
            path="/admin"
            element={
              <Suspense fallback={<AdminRouteFallback />}>
                <AdminScreen />
              </Suspense>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </motion.main>
    </AnimatePresence>
  )
}

function AppShell() {
  const location = useLocation()
  const isAdminRoute = location.pathname.startsWith('/admin')
  const [showIntro, setShowIntro] = useState<boolean>(() => shouldShowIntro())
  const {
    isLoggedIn,
    sessionChecked,
    hasUrlCode,
    rememberedCode,
    isLoginSheetOpen,
    isProfileMenuOpen,
    isInstallSheetOpen,
    openLoginSheet,
    openInstallSheet,
    setLastGuestRoute,
  } = useSession()
  const { showToast } = useToast()
  const { isNeonNight } = useNeonNight()
  const { isConstrained } = usePerfBudget()
  const didNotifyInitialStatusRef = useRef(false)
  const didAutoTriggerInstallRef = useRef(false)

  useEffect(() => {
    if (!isAdminRoute) {
      setLastGuestRoute(`${location.pathname}${location.search}`)
    }
  }, [isAdminRoute, location.pathname, location.search, setLastGuestRoute])

  useEffect(() => {
    if (didNotifyInitialStatusRef.current) return
    didNotifyInitialStatusRef.current = true
    if (consumeSwUpdatedFlag()) {
      showToast('Updated', 'info')
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showToast('Offline - showing saved info', 'info')
    }
  }, [showToast])

  useEffect(() => {
    const handleOffline = () => {
      showToast('Offline - showing saved info', 'info')
    }
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('offline', handleOffline)
    }
  }, [showToast])

  useEffect(() => {
    if (
      !isAdminRoute &&
      !showIntro &&
      sessionChecked &&
      !isLoggedIn &&
      hasUrlCode
    ) {
      openLoginSheet()
    }
  }, [
    isAdminRoute,
    showIntro,
    sessionChecked,
    isLoggedIn,
    hasUrlCode,
    openLoginSheet,
  ])

  useEffect(() => {
    if (
      didAutoTriggerInstallRef.current ||
      isAdminRoute ||
      showIntro ||
      !sessionChecked ||
      isLoginSheetOpen ||
      isProfileMenuOpen ||
      isInstallSheetOpen
    ) {
      return
    }
    if (!shouldAutoShowInstallPrompt()) {
      didAutoTriggerInstallRef.current = true
      return
    }
    const timer = window.setTimeout(() => {
      didAutoTriggerInstallRef.current = true
      syncManifestCode(rememberedCode)
      openInstallSheet()
    }, 900)
    return () => {
      window.clearTimeout(timer)
    }
  }, [
    isAdminRoute,
    showIntro,
    sessionChecked,
    isLoginSheetOpen,
    isProfileMenuOpen,
    isInstallSheetOpen,
    rememberedCode,
    openInstallSheet,
  ])

  const handleEnter = () => {
    markIntroSeen()
    setShowIntro(false)
  }

  return (
    <div
      data-theme={!isAdminRoute && isNeonNight ? 'neon-night' : 'default'}
      className={`relative min-h-[100dvh] bg-bg text-ivory ${
        isConstrained ? 'low-end-mode' : ''
      }`}
    >
      {/* Subtle 6% SVG-noise grain overlay */}
      <div className="grain-overlay" aria-hidden="true" />

      {/* Ambient Neon Night tint when active on guest screens */}
      {!isAdminRoute && isNeonNight && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0"
          style={{
            background:
              'radial-gradient(circle at 50% 12%, rgba(255,46,147,0.14) 0%, transparent 55%)',
          }}
        />
      )}

      {/* Dev-only session & intro replay bar (tree-shaken in production builds) */}
      {import.meta.env.DEV && !isAdminRoute && (
        <DevSessionBar onReplayPoster={() => setShowIntro(true)} />
      )}

      {/* Main routes */}
      <AnimatedRoutes />

      {!isAdminRoute && (
        <>
          {/* Floating glass pill navigation */}
          <TabBar />

          {/* Shared 8-box invite code sheet */}
          <LoginSheet />

          {/* Profile & account menu sheet */}
          <ProfileMenu />

          {/* Add to Home Screen install sheet */}
          <InstallSheet />

          {/* First-visit full-bleed poster intro (once per 12h per device) */}
          <AnimatePresence>
            {showIntro && <Poster variant="intro" onEnter={handleEnter} />}
          </AnimatePresence>
        </>
      )}
    </div>
  )
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <ThemeProvider>
          <SessionProvider>
            <TripSettingsProvider>
              <HashRouter>
                <AppShell />
              </HashRouter>
            </TripSettingsProvider>
          </SessionProvider>
        </ThemeProvider>
      </ToastProvider>
    </MotionConfig>
  )
}

export default App
