import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Suspense, lazy, useEffect, useState } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { DevSessionBar } from './components/DevSessionBar'
import { LoginSheet } from './components/LoginSheet'
import { Poster } from './components/Poster'
import { TabBar } from './components/TabBar'
import {
  SessionProvider,
  ThemeProvider,
  ToastProvider,
  TripSettingsProvider,
  useNeonNight,
  useSession,
} from './data'
import { usePerfBudget } from './lib/perf'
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
  const { isLoggedIn, prefillCode, openLoginSheet } = useSession()
  const { isNeonNight } = useNeonNight()
  const { isConstrained } = usePerfBudget()

  useEffect(() => {
    if (!isAdminRoute && !showIntro && !isLoggedIn && prefillCode) {
      openLoginSheet()
    }
  }, [isAdminRoute, showIntro, isLoggedIn, prefillCode, openLoginSheet])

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
