import { createContext, useContext } from 'react'
import type { TripStaticData } from './types'

export interface TripSettingsContextValue {
  settings: TripStaticData
  refreshSettings: () => Promise<void>
}

export const TripSettingsContext =
  createContext<TripSettingsContextValue | null>(null)

export function useTripSettings(): TripStaticData {
  const ctx = useContext(TripSettingsContext)
  if (!ctx) {
    throw new Error(
      'useTripSettings must be used inside TripSettingsProvider',
    )
  }
  return ctx.settings
}

export function useTripSettingsRefresh(): () => Promise<void> {
  const ctx = useContext(TripSettingsContext)
  if (!ctx) {
    throw new Error(
      'useTripSettingsRefresh must be used inside TripSettingsProvider',
    )
  }
  return ctx.refreshSettings
}
