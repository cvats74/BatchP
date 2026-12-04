import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { tripRepo } from './repoClient'
import { useSession } from './sessionContext'
import { TRIP_DATA, stripPrivateTripFields } from './trip'
import {
  TripSettingsContext,
  type TripSettingsContextValue,
} from './tripSettingsContext'
import type { TripStaticData } from './types'

export function TripSettingsProvider({ children }: { children: ReactNode }) {
  const { isLoggedIn, activeGuestId } = useSession()
  const [settings, setSettings] = useState<TripStaticData>(() =>
    stripPrivateTripFields(TRIP_DATA),
  )

  const refreshSettings = useCallback(async () => {
    try {
      const next = await tripRepo.getTripSettings(isLoggedIn)
      setSettings(next)
    } catch {
      // Keep current/default trip settings if fetch fails
    }
  }, [isLoggedIn])

  useEffect(() => {
    let active = true
    void tripRepo
      .getTripSettings(isLoggedIn)
      .then((next) => {
        if (active) setSettings(next)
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
    () => ({ settings: exposedSettings, refreshSettings }),
    [exposedSettings, refreshSettings],
  )

  return (
    <TripSettingsContext.Provider value={value}>
      {children}
    </TripSettingsContext.Provider>
  )
}
