import { registerSW } from 'virtual:pwa-register'

const VALID_CODE_REGEX = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/
const INSTALL_DISMISS_KEY = 'bachparty.installPrompt.dismissedAt.v1'
const INSTALL_DISMISS_TTL_MS = 3 * 24 * 60 * 60 * 1000
const SW_UPDATED_FLAG_KEY = 'bachparty.swUpdated.v1'

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed'
    platform: string
  }>
  prompt: () => Promise<void>
}

export type InstallPlatform = 'native' | 'ios' | 'in_app' | 'manual'

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null
let swRegistered = false
const promptListeners = new Set<() => void>()

function notifyPromptListeners(): void {
  for (const listener of promptListeners) {
    listener()
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredInstallPrompt = event as BeforeInstallPromptEvent
    notifyPromptListeners()
  })

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null
    notifyPromptListeners()
  })
}

export function subscribeInstallPrompt(listener: () => void): () => void {
  promptListeners.add(listener)
  return () => {
    promptListeners.delete(listener)
  }
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredInstallPrompt
}

export function clearDeferredInstallPrompt(): void {
  deferredInstallPrompt = null
  notifyPromptListeners()
}

export function isStandaloneInstalled(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  )
}

export function detectInstallPlatform(): InstallPlatform {
  if (typeof navigator === 'undefined') return 'manual'
  const ua = navigator.userAgent || ''

  if (
    /\b(FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Snapchat|Line|MicroMessenger)\b/i.test(
      ua,
    )
  ) {
    return 'in_app'
  }

  if (deferredInstallPrompt) {
    return 'native'
  }

  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (isIos) {
    return 'ios'
  }

  return 'manual'
}

export function shouldAutoShowInstallPrompt(): boolean {
  if (isStandaloneInstalled()) return false
  try {
    const raw = window.localStorage.getItem(INSTALL_DISMISS_KEY)
    if (!raw) return true
    const ts = Number(raw)
    if (Number.isNaN(ts)) return true
    return Date.now() - ts >= INSTALL_DISMISS_TTL_MS
  } catch {
    return true
  }
}

export function markInstallPromptDismissed(): void {
  try {
    window.localStorage.setItem(INSTALL_DISMISS_KEY, String(Date.now()))
  } catch {
    // Ignore storage errors in restricted browsers
  }
}

export function syncManifestCode(rawCode?: string | null): void {
  if (typeof document === 'undefined') return
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
  if (!link) return

  const normalized = (rawCode ?? '').trim().toUpperCase()
  const targetHref = VALID_CODE_REGEX.test(normalized)
    ? `/api/manifest.webmanifest?code=${normalized}`
    : '/api/manifest.webmanifest'

  if (link.getAttribute('href') !== targetHref) {
    link.setAttribute('href', targetHref)
  }
}

export function registerPwaServiceWorker(): void {
  if (swRegistered || typeof window === 'undefined') return
  swRegistered = true

  registerSW({
    immediate: true,
    onNeedReload() {
      try {
        window.sessionStorage.setItem(SW_UPDATED_FLAG_KEY, '1')
      } catch {
        // Ignore sessionStorage failures
      }
      window.location.reload()
    },
  })
}

export function consumeSwUpdatedFlag(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const val = window.sessionStorage.getItem(SW_UPDATED_FLAG_KEY)
    if (val === '1') {
      window.sessionStorage.removeItem(SW_UPDATED_FLAG_KEY)
      return true
    }
  } catch {
    // Ignore sessionStorage failures
  }
  return false
}
