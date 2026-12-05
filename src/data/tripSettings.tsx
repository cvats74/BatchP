import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { DEFAULT_SITE_CONFIG } from '../lib/siteConfig'
import { tripRepo } from './repoClient'
import { useSession } from './sessionContext'
import { TRIP_DATA, stripPrivateTripFields } from './trip'
import {
  TripSettingsContext,
  type TripSettingsContextValue,
} from './tripSettingsContext'
import type { SiteConfig, TripStaticData } from './types'

export function TripSettingsProvider({ children }: { children: ReactNode }) {
  const { isLoggedIn, activeGuestId } = useSession()
  const [settings, setSettings] = useState<TripStaticData>(() =>
    stripPrivateTripFields(TRIP_DATA),
  )
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG)

  const refreshSettings = useCallback(async () => {
    try {
      const [nextSettings, nextConfig] = await Promise.all([
        tripRepo.getTripSettings(isLoggedIn),
        tripRepo.getSiteConfig(),
      ])
      setSettings(nextSettings)
      setSiteConfig(nextConfig)
    } catch {
      // Keep current/default trip settings if fetch fails
    }
  }, [isLoggedIn])

  useEffect(() => {
    let active = true
    void Promise.all([
      tripRepo.getTripSettings(isLoggedIn),
      tripRepo.getSiteConfig(),
    ])
      .then(([nextSettings, nextConfig]) => {
        if (!active) return
        setSettings(nextSettings)
        setSiteConfig(nextConfig)
      })
      .catch(() => {
        // Keep defaults on transient load error
      })

    return () => {
      active = false
    }
  }, [isLoggedIn, activeGuestId])

  const exposedSettings = useMemo(
    () => (isLoggedIn ? settings : stripPrivateTripFields(settings)),
    [isLoggedIn, settings],
  )

  const value = useMemo<TripSettingsContextValue>(
    () => ({ settings: exposedSettings, siteConfig, refreshSettings }),
    [exposedSettings, siteConfig, refreshSettings],
  )

  return (
    <TripSettingsContext.Provider value={value}>
      {children}
    </TripSettingsContext.Provider>
  )
}
