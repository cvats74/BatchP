import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { tripRepo } from './mockRepo'
import { SessionContext, type SessionContextValue } from './sessionContext'
import type { Guest } from './types'

const STORAGE_GUEST_ID_KEY = 'bachparty.session.guestId.v2'
const DEV_TOGGLE_GUEST_CODE = 'CREW24K9'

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

function loadStoredGuestId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_GUEST_ID_KEY)
  } catch {
    return null
  }
}

function saveStoredGuestId(guestId: string | null): void {
  try {
    if (guestId) {
      window.localStorage.setItem(STORAGE_GUEST_ID_KEY, guestId)
    } else {
      window.localStorage.removeItem(STORAGE_GUEST_ID_KEY)
    }
  } catch {
    // Ignore storage access errors
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [currentGuest, setCurrentGuest] = useState<Guest | null>(null)
  const [prefillCode] = useState<string>(() => readUrlCodeParam())
  const [isLoginSheetOpen, setIsLoginSheetOpen] = useState<boolean>(false)
  const pendingCallbackRef = useRef<((guest: Guest) => void) | undefined>(
    undefined,
  )

  useEffect(() => {
    const storedId = loadStoredGuestId()
    if (!storedId) return

    let active = true
    void tripRepo.getGuests().then((guests) => {
      if (!active) return
      const match = guests.find((g) => g.id === storedId) ?? null
      setCurrentGuest(match)
      if (!match) {
        saveStoredGuestId(null)
      }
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
      saveStoredGuestId(guest.id)
      return guest
    },
    [],
  )

  const logout = useCallback(() => {
    setCurrentGuest(null)
    saveStoredGuestId(null)
  }, [])

  const toggleDevSession = useCallback(() => {
    if (!import.meta.env.DEV) return
    if (currentGuest) {
      logout()
    } else {
      void loginWithCode(DEV_TOGGLE_GUEST_CODE)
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
