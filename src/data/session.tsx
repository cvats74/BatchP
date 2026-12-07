import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { syncManifestCode } from '../lib/pwa'
import { hasSupabaseEnv, supabase } from '../lib/supabase'
import { tripRepo } from './repoClient'
import {
  SessionContext,
  type OpenLoginSheetOptions,
  type SessionContextValue,
} from './sessionContext'
import type { Guest } from './types'

const CODE_STORAGE_KEY = 'bachparty.code.v1'
const NAME_STORAGE_KEY = 'bachparty.name.v1'
const LOGGED_OUT_STORAGE_KEY = 'bachparty.loggedOut.v1'

function normalizeInviteCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
}

function extractFirstName(fullName: string): string {
  const trimmed = fullName.trim()
  if (!trimmed) return ''
  return trimmed.split(/\s+/)[0] || trimmed
}

function readStorage(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Ignore storage access failures in private/restricted browsers
  }
}

function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Ignore storage access failures
  }
}

function readUrlCodeParam(): string {
  try {
    const searchParams = new URLSearchParams(window.location.search)
    const fromSearch = searchParams.get('code')
    if (fromSearch) {
      return normalizeInviteCode(fromSearch)
    }

    const hash = window.location.hash
    const qIdx = hash.indexOf('?')
    if (qIdx >= 0) {
      const hashParams = new URLSearchParams(hash.slice(qIdx + 1))
      const fromHash = hashParams.get('code')
      if (fromHash) {
        return normalizeInviteCode(fromHash)
      }
    }
  } catch {
    // Ignore URL parsing errors
  }
  return ''
}

function initRememberedFromStorage(urlCode: string): {
  code: string
  name: string
} {
  const storedCode = normalizeInviteCode(readStorage(CODE_STORAGE_KEY))
  const storedName = readStorage(NAME_STORAGE_KEY).trim()

  if (urlCode) {
    if (urlCode !== storedCode) {
      writeStorage(CODE_STORAGE_KEY, urlCode)
      removeStorage(NAME_STORAGE_KEY)
      return { code: urlCode, name: '' }
    }
    return { code: urlCode, name: storedName }
  }

  return { code: storedCode, name: storedName }
}

async function queryIsAdminSession(): Promise<boolean> {
  if (!hasSupabaseEnv || !supabase) return false
  try {
    const { data: sessionData, error: sessionErr } =
      await supabase.auth.getSession()
    if (sessionErr || !sessionData.session) return false
    const { data: isAdmin, error: adminErr } = await supabase.rpc('is_admin')
    return !adminErr && isAdmin === true
  } catch {
    return false
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [urlCode] = useState<string>(() => readUrlCodeParam())
  const initialRemembered = useMemo(
    () => initRememberedFromStorage(urlCode),
    [urlCode],
  )

  const [currentGuest, setCurrentGuest] = useState<Guest | null>(null)
  const [sessionChecked, setSessionChecked] = useState<boolean>(false)
  const [rememberedCode, setRememberedCode] = useState<string>(
    initialRemembered.code,
  )
  const [rememberedName, setRememberedName] = useState<string>(
    initialRemembered.name,
  )
  const [isLoginSheetOpen, setIsLoginSheetOpen] = useState<boolean>(false)
  const [loginStartWithCodeEntry, setLoginStartWithCodeEntry] =
    useState<boolean>(false)
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState<boolean>(false)
  const [isInstallSheetOpen, setIsInstallSheetOpen] = useState<boolean>(false)
  const [isAdminSession, setIsAdminSession] = useState<boolean>(false)
  const [lastGuestRoute, setLastGuestRouteState] = useState<string>('/')
  const [crewVersion, setCrewVersion] = useState<number>(0)

  const pendingCallbackRef = useRef<((guest: Guest) => void) | undefined>(
    undefined,
  )

  const persistSuccessfulClaim = useCallback((code: string, guest: Guest) => {
    const normalized = normalizeInviteCode(code)
    const firstName = extractFirstName(guest.name)
    removeStorage(LOGGED_OUT_STORAGE_KEY)
    if (normalized) {
      writeStorage(CODE_STORAGE_KEY, normalized)
      setRememberedCode(normalized)
    }
    if (firstName) {
      writeStorage(NAME_STORAGE_KEY, firstName)
      setRememberedName(firstName)
    }
  }, [])

  const clearRememberedCode = useCallback(() => {
    removeStorage(CODE_STORAGE_KEY)
    removeStorage(NAME_STORAGE_KEY)
    setRememberedCode('')
    setRememberedName('')
  }, [])

  useEffect(() => {
    syncManifestCode(rememberedCode)
  }, [rememberedCode])

  const refreshAdminStatus = useCallback(async (): Promise<boolean> => {
    const ok = await queryIsAdminSession()
    setIsAdminSession(ok)
    return ok
  }, [])

  const trySilentClaimRemembered = useCallback(async (): Promise<Guest | null> => {
    const explicitlyLoggedOut = readStorage(LOGGED_OUT_STORAGE_KEY) === '1'
    const storedCode = normalizeInviteCode(readStorage(CODE_STORAGE_KEY))
    if (explicitlyLoggedOut || storedCode.length < 8) {
      return null
    }
    try {
      const guest = await tripRepo.loginWithCode(storedCode)
      if (!guest) {
        clearRememberedCode()
        return null
      }
      persistSuccessfulClaim(storedCode, guest)
      setCurrentGuest(guest)
      return guest
    } catch {
      clearRememberedCode()
      return null
    }
  }, [clearRememberedCode, persistSuccessfulClaim])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const guest = await tripRepo.restoreSession()
        if (!active) return
        if (guest) {
          setCurrentGuest(guest)
          const firstName = extractFirstName(guest.name)
          if (firstName) {
            writeStorage(NAME_STORAGE_KEY, firstName)
            setRememberedName(firstName)
          }
          removeStorage(LOGGED_OUT_STORAGE_KEY)
        } else {
          const claimed = await trySilentClaimRemembered()
          if (!active) return
          if (!claimed) {
            setCurrentGuest(null)
          }
        }
      } catch {
        if (!active) return
        setCurrentGuest(null)
      } finally {
        if (active) {
          setSessionChecked(true)
          void queryIsAdminSession().then((ok) => {
            if (active) setIsAdminSession(ok)
          })
        }
      }
    })()

    return () => {
      active = false
    }
  }, [trySilentClaimRemembered])

  const loginWithCode = useCallback(
    async (code: string): Promise<Guest | null> => {
      const normalized = normalizeInviteCode(code)
      const guest = await tripRepo.loginWithCode(normalized)
      if (!guest) {
        if (normalized && normalized === normalizeInviteCode(readStorage(CODE_STORAGE_KEY))) {
          clearRememberedCode()
        }
        return null
      }
      persistSuccessfulClaim(normalized, guest)
      setCurrentGuest(guest)
      return guest
    },
    [clearRememberedCode, persistSuccessfulClaim],
  )

  const claimRememberedGuest = useCallback(async (): Promise<Guest | null> => {
    const res = await trySilentClaimRemembered()
    void refreshAdminStatus()
    return res
  }, [refreshAdminStatus, trySilentClaimRemembered])

  const logout = useCallback(async () => {
    writeStorage(LOGGED_OUT_STORAGE_KEY, '1')
    await tripRepo.logout()
    setCurrentGuest(null)
    void refreshAdminStatus()
  }, [refreshAdminStatus])

  const toggleDevSession = useCallback(() => {
    if (!import.meta.env.DEV) return
    if (currentGuest) {
      void logout()
    } else {
      void loginWithCode('CREW24K9')
    }
  }, [currentGuest, loginWithCode, logout])

  const openLoginSheet = useCallback(
    (onSuccess?: (guest: Guest) => void, options?: OpenLoginSheetOptions) => {
      pendingCallbackRef.current = onSuccess
      setLoginStartWithCodeEntry(Boolean(options?.startWithCodeEntry))
      setIsLoginSheetOpen(true)
    },
    [],
  )

  const closeLoginSheet = useCallback(() => {
    pendingCallbackRef.current = undefined
    setLoginStartWithCodeEntry(false)
    setIsLoginSheetOpen(false)
  }, [])

  const consumePendingLoginCallback = useCallback((guest: Guest) => {
    const cb = pendingCallbackRef.current
    pendingCallbackRef.current = undefined
    cb?.(guest)
  }, [])

  const openProfileMenu = useCallback(() => {
    setIsProfileMenuOpen(true)
    void refreshAdminStatus()
  }, [refreshAdminStatus])

  const closeProfileMenu = useCallback(() => {
    setIsProfileMenuOpen(false)
  }, [])

  const openInstallSheet = useCallback(() => {
    syncManifestCode(rememberedCode || normalizeInviteCode(readStorage(CODE_STORAGE_KEY)))
    setIsInstallSheetOpen(true)
  }, [rememberedCode])

  const closeInstallSheet = useCallback(() => {
    setIsInstallSheetOpen(false)
  }, [])

  const bumpCrewVersion = useCallback(() => {
    setCrewVersion((v) => v + 1)
  }, [])

  const setLastGuestRoute = useCallback((route: string) => {
    if (!route || route.startsWith('/admin')) return
    setLastGuestRouteState(route)
  }, [])

  const setMyPhoto = useCallback(
    async (file: File) => {
      if (!currentGuest) {
        throw new Error('Please log in with your invite code first.')
      }
      const nextPath = await tripRepo.setMyPhoto(
        currentGuest.id,
        file,
        currentGuest.photoPath,
      )
      setCurrentGuest((prev) =>
        prev ? { ...prev, photoPath: nextPath } : prev,
      )
      setCrewVersion((v) => v + 1)
    },
    [currentGuest],
  )

  const prefillCode = urlCode || rememberedCode

  const value = useMemo<SessionContextValue>(
    () => ({
      currentGuest,
      isLoggedIn: currentGuest !== null,
      activeGuestId: currentGuest?.id ?? null,
      sessionChecked,
      isLoginSheetOpen,
      loginStartWithCodeEntry,
      isProfileMenuOpen,
      isInstallSheetOpen,
      hasUrlCode: urlCode.length > 0,
      prefillCode,
      rememberedCode,
      rememberedName,
      isAdminSession,
      lastGuestRoute,
      crewVersion,
      toggleDevSession,
      loginWithCode,
      claimRememberedGuest,
      logout,
      openLoginSheet,
      closeLoginSheet,
      consumePendingLoginCallback,
      openProfileMenu,
      closeProfileMenu,
      openInstallSheet,
      closeInstallSheet,
      refreshAdminStatus,
      setLastGuestRoute,
      setMyPhoto,
      bumpCrewVersion,
    }),
    [
      currentGuest,
      sessionChecked,
      isLoginSheetOpen,
      loginStartWithCodeEntry,
      isProfileMenuOpen,
      isInstallSheetOpen,
      urlCode,
      prefillCode,
      rememberedCode,
      rememberedName,
      isAdminSession,
      lastGuestRoute,
      crewVersion,
      toggleDevSession,
      loginWithCode,
      claimRememberedGuest,
      logout,
      openLoginSheet,
      closeLoginSheet,
      consumePendingLoginCallback,
      openProfileMenu,
      closeProfileMenu,
      openInstallSheet,
      closeInstallSheet,
      refreshAdminStatus,
      setLastGuestRoute,
      setMyPhoto,
      bumpCrewVersion,
    ],
  )

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  )
}
