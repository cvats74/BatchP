import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { ThemeContext, type ThemeContextValue } from './themeContext'

const STORAGE_NEON_KEY = 'bachparty.theme.neonNight.v1'
const NEON_START_MS = new Date('2026-12-12T20:00:00+05:30').getTime()
const NEON_END_MS = new Date('2026-12-13T04:00:00+05:30').getTime()

function loadManualOverride(): boolean | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_NEON_KEY)
    if (raw === '1') return true
    if (raw === '0') return false
  } catch {
    // Ignore storage errors
  }
  return null
}

function saveManualOverride(val: boolean | null): void {
  try {
    if (val === null) {
      window.localStorage.removeItem(STORAGE_NEON_KEY)
    } else {
      window.localStorage.setItem(STORAGE_NEON_KEY, val ? '1' : '0')
    }
  } catch {
    // Ignore storage errors
  }
}

function checkAutoNeonWindow(nowMs: number): boolean {
  return nowMs >= NEON_START_MS && nowMs <= NEON_END_MS
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [manualNeonNight, setManualNeonNight] = useState<boolean | null>(() =>
    loadManualOverride(),
  )
  const [isAutoNeonNight, setIsAutoNeonNight] = useState<boolean>(() =>
    checkAutoNeonWindow(Date.now()),
  )

  useEffect(() => {
    const id = window.setInterval(() => {
      setIsAutoNeonNight(checkAutoNeonWindow(Date.now()))
    }, 30000)
    return () => window.clearInterval(id)
  }, [])

  const isNeonNight = manualNeonNight ?? isAutoNeonNight

  const toggleNeonNight = useCallback(() => {
    setManualNeonNight((prev) => {
      const current = prev ?? isAutoNeonNight
      const next = !current
      saveManualOverride(next)
      return next
    })
  }, [isAutoNeonNight])

  const resetAutoNeonNight = useCallback(() => {
    setManualNeonNight(null)
    saveManualOverride(null)
  }, [])

  const value = useMemo<ThemeContextValue>(
    () => ({
      isNeonNight,
      isAutoNeonNight,
      manualNeonNight,
      toggleNeonNight,
      resetAutoNeonNight,
    }),
    [
      isNeonNight,
      isAutoNeonNight,
      manualNeonNight,
      toggleNeonNight,
      resetAutoNeonNight,
    ],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
