import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { DevSessionBar } from './components/DevSessionBar'
import { LoginSheet } from './components/LoginSheet'
import { Poster } from './components/Poster'
import { TabBar } from './components/TabBar'
import { SessionProvider } from './data/session'
import { useSession } from './data/sessionContext'
import { CrewScreen } from './screens/CrewScreen'
import { HomeScreen } from './screens/HomeScreen'
import { PayScreen } from './screens/PayScreen'
import { PlanScreen } from './screens/PlanScreen'

const INTRO_STORAGE_KEY = 'bachparty.intro.seen.v1'

function hasSeenIntro(): boolean {
  try {
    return window.sessionStorage.getItem(INTRO_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function markIntroSeen(): void {
  try {
    window.sessionStorage.setItem(INTRO_STORAGE_KEY, '1')
  } catch {
    // Ignore storage errors in restricted environments
  }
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
          <Route path="/crew" element={<CrewScreen />} />
          <Route path="/pay" element={<PayScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </motion.main>
    </AnimatePresence>
  )
}

function AppShell() {
  const [showIntro, setShowIntro] = useState<boolean>(() => !hasSeenIntro())
  const { isLoggedIn, prefillCode, openLoginSheet } = useSession()

  useEffect(() => {
    if (!showIntro && !isLoggedIn && prefillCode) {
      openLoginSheet()
    }
  }, [showIntro, isLoggedIn, prefillCode, openLoginSheet])

  const handleEnter = () => {
    markIntroSeen()
    setShowIntro(false)
  }

  return (
    <div className="relative min-h-[100dvh] bg-bg text-ivory">
      {/* Subtle 6% SVG-noise grain overlay */}
      <div className="grain-overlay" aria-hidden="true" />

      {/* Dev-only session & intro replay bar */}
      <DevSessionBar onReplayPoster={() => setShowIntro(true)} />

      {/* Main routes */}
      <AnimatedRoutes />

      {/* Floating glass pill navigation */}
      <TabBar />

      {/* Shared 8-box invite code sheet */}
      <LoginSheet />

      {/* First-visit full-bleed poster intro */}
      <AnimatePresence>
        {showIntro && <Poster variant="intro" onEnter={handleEnter} />}
      </AnimatePresence>
    </div>
  )
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <SessionProvider>
        <HashRouter>
          <AppShell />
        </HashRouter>
      </SessionProvider>
    </MotionConfig>
  )
}

export default App
