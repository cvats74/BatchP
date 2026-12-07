import { createContext, useContext } from 'react'
import type { Guest } from './types'

export interface OpenLoginSheetOptions {
  startWithCodeEntry?: boolean
}

export interface SessionContextValue {
  currentGuest: Guest | null
  isLoggedIn: boolean
  activeGuestId: string | null
  sessionChecked: boolean
  isLoginSheetOpen: boolean
  loginStartWithCodeEntry: boolean
  isProfileMenuOpen: boolean
  isInstallSheetOpen: boolean
  hasUrlCode: boolean
  prefillCode: string
  rememberedCode: string
  rememberedName: string
  isAdminSession: boolean
  lastGuestRoute: string
  crewVersion: number
  toggleDevSession: () => void
  loginWithCode: (code: string) => Promise<Guest | null>
  claimRememberedGuest: () => Promise<Guest | null>
  logout: () => Promise<void>
  openLoginSheet: (
    onSuccess?: (guest: Guest) => void,
    options?: OpenLoginSheetOptions,
  ) => void
  closeLoginSheet: () => void
  consumePendingLoginCallback: (guest: Guest) => void
  openProfileMenu: () => void
  closeProfileMenu: () => void
  openInstallSheet: () => void
  closeInstallSheet: () => void
  refreshAdminStatus: () => Promise<boolean>
  setLastGuestRoute: (route: string) => void
  setMyPhoto: (file: File) => Promise<void>
  bumpCrewVersion: () => void
}

export const SessionContext = createContext<SessionContextValue | null>(null)

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext)
  if (!ctx) {
    throw new Error('useSession must be used inside SessionProvider')
  }
  return ctx
}
