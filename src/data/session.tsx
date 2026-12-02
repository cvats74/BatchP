import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { tripRepo } from './mockRepo'
import { SessionContext, type SessionContextValue } from './sessionContext'
import { INITIAL_CREW } from './trip'
import type { Guest } from './types'

const DEFAULT_DEV_GUEST_ID = 'guest-2'
const SESSION_GUEST_STORAGE_KEY = 'bachparty.session.guestId.v1'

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
    return window.sessionStorage.getItem(SESSION_GUEST_STORAGE_KEY)
  } catch {
    return null
  }
}

function saveStoredGuestId(guestId: string | null): void {
  try {
    if (guestId) {
      window.sessionStorage.setItem(SESSION_GUEST_STORAGE_KEY, guestId)
    } else {
      window.sessionStorage.removeItem(SESSION_GUEST_STORAGE_KEY)
    }
  } catch {
    // Ignore storage errors
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  // Starts as guest / not logged in unless already verified in this session
  const [guestId, setGuestId] = useState<string | null>(() => loadStoredGuestId())
  const [prefillCode] = useState<string>(() => readUrlCodeParam())
  const [isLoginSheetOpen, setIsLoginSheetOpen] = useState<boolean>(false)
  const pendingCallbackRef = useRef<((guest: Guest) => void) | undefined>(
    undefined,
  )

  const loginWithCode = useCallback(async (code: string): Promise<Guest | null> => {
    const guest = await tripRepo.getGuestByCode(code)
    if (!guest) return null
    setGuestId(guest.id)
    saveStoredGuestId(guest.id)
    return guest
  }, [])

  const logout = useCallback(() => {
    setGuestId(null)
    saveStoredGuestId(null)
  }, [])

  const toggleDevSession = useCallback(() => {
    setGuestId((prev) => {
      const next = prev === null ? DEFAULT_DEV_GUEST_ID : null
      saveStoredGuestId(next)
      return next
    })
  }, [])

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

  const value = useMemo<SessionContextValue>(() => {
    const currentGuest = guestId
      ? (INITIAL_CREW.find((g) => g.id === guestId) ?? INITIAL_CREW[1])
      : null

    return {
      currentGuest,
      isLoggedIn: currentGuest !== null,
      activeGuestId: currentGuest?.id ?? DEFAULT_DEV_GUEST_ID,
      isLoginSheetOpen,
      prefillCode,
      toggleDevSession,
      loginWithCode,
      logout,
      openLoginSheet,
      closeLoginSheet,
      consumePendingLoginCallback,
    }
  }, [
    guestId,
    isLoginSheetOpen,
    prefillCode,
    toggleDevSession,
    loginWithCode,
    logout,
    openLoginSheet,
    closeLoginSheet,
    consumePendingLoginCallback,
  ])

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  )
}
