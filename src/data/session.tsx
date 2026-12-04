import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { tripRepo } from './repoClient'
import { SessionContext, type SessionContextValue } from './sessionContext'
import type { Guest } from './types'

function readUrlCodeParam(): string {
  try {
    const searchParams = new URLSearchParams(window.location.search)
    const fromSearch = searchParams.get('code')
    if (fromSearch) {
      return fromSearch.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
    }

    const hash = window.location.hash
    const qIdx = hash.indexOf('?')
    if (qIdx >= 0) {
      const hashParams = new URLSearchParams(hash.slice(qIdx + 1))
      const fromHash = hashParams.get('code')
      if (fromHash) {
        return fromHash.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
      }
    }
  } catch {
    // Ignore URL parsing errors
  }
  return ''
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [currentGuest, setCurrentGuest] = useState<Guest | null>(null)
  const [prefillCode] = useState<string>(() => readUrlCodeParam())
  const [isLoginSheetOpen, setIsLoginSheetOpen] = useState<boolean>(false)
  const pendingCallbackRef = useRef<((guest: Guest) => void) | undefined>(
    undefined,
  )

  useEffect(() => {
    let active = true
    void tripRepo
      .restoreSession()
      .then((guest) => {
        if (!active) return
        setCurrentGuest(guest)
      })
      .catch(() => {
        if (!active) return
        setCurrentGuest(null)
      })
    return () => {
      active = false
    }
  }, [])

  const loginWithCode = useCallback(
    async (code: string): Promise<Guest | null> => {
      const guest = await tripRepo.loginWithCode(code)
      if (!guest) return null
      setCurrentGuest(guest)
      return guest
    },
    [],
  )

  const logout = useCallback(async () => {
    await tripRepo.logout()
    setCurrentGuest(null)
  }, [])

  const toggleDevSession = useCallback(() => {
    if (!import.meta.env.DEV) return
    if (currentGuest) {
      void logout()
    } else {
      void loginWithCode('CREW24K9')
    }
  }, [currentGuest, loginWithCode, logout])

  const openLoginSheet = useCallback((onSuccess?: (guest: Guest) => void) => {
    pendingCallbackRef.current = onSuccess
    setIsLoginSheetOpen(true)
  }, [])

  const closeLoginSheet = useCallback(() => {
    pendingCallbackRef.current = undefined
    setIsLoginSheetOpen(false)
  }, [])

  const consumePendingLoginCallback = useCallback((guest: Guest) => {
    const cb = pendingCallbackRef.current
    pendingCallbackRef.current = undefined
    cb?.(guest)
  }, [])

  const value = useMemo<SessionContextValue>(
    () => ({
      currentGuest,
      isLoggedIn: currentGuest !== null,
      activeGuestId: currentGuest?.id ?? null,
      isLoginSheetOpen,
      prefillCode,
      toggleDevSession,
      loginWithCode,
      logout,
      openLoginSheet,
      closeLoginSheet,
      consumePendingLoginCallback,
    }),
    [
      currentGuest,
      isLoginSheetOpen,
      prefillCode,
      toggleDevSession,
      loginWithCode,
      logout,
      openLoginSheet,
      closeLoginSheet,
      consumePendingLoginCallback,
    ],
  )

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  )
}
