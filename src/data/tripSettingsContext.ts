import { createContext, useContext } from 'react'
import { DEFAULT_SITE_CONFIG } from '../lib/siteConfig'
import type {
  AppearanceSettings,
  LayoutSettings,
  SiteConfig,
  TextOverrides,
  TripStaticData,
} from './types'

export interface TripSettingsContextValue {
  settings: TripStaticData
  siteConfig: SiteConfig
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

export function useAppearance(): AppearanceSettings {
  const ctx = useContext(TripSettingsContext)
  return ctx?.siteConfig.appearance ?? DEFAULT_SITE_CONFIG.appearance
}

export function useTexts(): TextOverrides {
  const ctx = useContext(TripSettingsContext)
  return ctx?.siteConfig.texts ?? DEFAULT_SITE_CONFIG.texts
}

export function useLayout(): LayoutSettings {
  const ctx = useContext(TripSettingsContext)
  return ctx?.siteConfig.layout ?? DEFAULT_SITE_CONFIG.layout
}
