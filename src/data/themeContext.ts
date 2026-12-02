import { createContext, useContext } from 'react'

export interface ThemeContextValue {
  isNeonNight: boolean
  isAutoNeonNight: boolean
  manualNeonNight: boolean | null
  toggleNeonNight: () => void
  resetAutoNeonNight: () => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useNeonNight(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useNeonNight must be used inside ThemeProvider')
  }
  return ctx
}
