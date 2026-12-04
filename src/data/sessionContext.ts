import { createContext, useContext } from 'react'
import type { Guest } from './types'

export interface SessionContextValue {
  currentGuest: Guest | null
  isLoggedIn: boolean
  activeGuestId: string | null
  isLoginSheetOpen: boolean
  prefillCode: string
  toggleDevSession: () => void
  loginWithCode: (code: string) => Promise<Guest | null>
  logout: () => Promise<void>
  openLoginSheet: (onSuccess?: (guest: Guest) => void) => void
  closeLoginSheet: () => void
  consumePendingLoginCallback: (guest: Guest) => void
}

export const SessionContext = createContext<SessionContextValue | null>(null)

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext)
  if (!ctx) {
    throw new Error('useSession must be used inside SessionProvider')
  }
  return ctx
}
