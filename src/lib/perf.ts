import { useReducedMotion } from 'framer-motion'

export function isLowHardwareDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const cores = navigator.hardwareConcurrency
  return typeof cores === 'number' && cores <= 4
}

export function usePerfBudget(): {
  reduceMotion: boolean
  lowHardware: boolean
  isConstrained: boolean
} {
  const reduceMotion = Boolean(useReducedMotion())
  const lowHardware = isLowHardwareDevice()
  return {
    reduceMotion,
    lowHardware,
    isConstrained: reduceMotion || lowHardware,
  }
}
