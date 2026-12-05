import type {
  AppearanceSettings,
  CoverSlotKey,
  HomeTileConfig,
  HomeTileId,
  ImagePlacement,
  LayoutSettings,
  PosterMode,
  SiteConfig,
  TextOverrides,
} from '../data/types'
import { supabase } from './supabase'

export const DEFAULT_HOME_TILE_ORDER: HomeTileId[] = [
  'hero',
  'countdown',
  'stay',
  'rsvp',
  'nextUp',
  'moments',
  'crew',
]

export const HOME_TILE_LABELS: Record<
  HomeTileId,
  { label: string; description: string }
> = {
  hero: {
    label: 'Hero Poster',
    description: 'Top poster artwork or custom image + tagline',
  },
  countdown: {
    label: 'Countdown',
    description: 'Live flip-clock & trip phase banner',
  },
  stay: {
    label: 'Stay',
    description: 'Villa card opening directions, host & calendar',
  },
  rsvp: {
    label: 'RSVP',
    description: 'Confirmed count & Accept / Decline buttons',
  },
  nextUp: {
    label: 'Next Up',
    description: 'Swipeable next 3 itinerary events',
  },
  moments: {
    label: 'Moments',
    description: 'Latest crew uploads & preview strip',
  },
  crew: {
    label: 'The Crew',
    description: 'Initials ring opening the flip-card crew sheet',
  },
}

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  poster: {
    mode: 'generated',
    path: '',
    focalX: 50,
    focalY: 50,
    overlay: 0.5,
  },
  covers: {
    stay: [],
    countdown: [],
    planDay1: [],
    planDay2: [],
    planDay3: [],
  },
}

export const DEFAULT_LAYOUT: LayoutSettings = {
  homeTiles: DEFAULT_HOME_TILE_ORDER.map((id) => ({ id, visible: true })),
}

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  appearance: DEFAULT_APPEARANCE,
  texts: {},
  layout: DEFAULT_LAYOUT,
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

function normalizePlacement(raw: unknown): ImagePlacement | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  const path = typeof obj.path === 'string' ? obj.path.trim() : ''
  if (!path) return null
  const focalX =
    typeof obj.focalX === 'number' && !Number.isNaN(obj.focalX)
      ? clamp(Math.round(obj.focalX), 0, 100)
      : 50
  const focalY =
    typeof obj.focalY === 'number' && !Number.isNaN(obj.focalY)
      ? clamp(Math.round(obj.focalY), 0, 100)
      : 50
  const overlay =
    typeof obj.overlay === 'number' && !Number.isNaN(obj.overlay)
      ? clamp(obj.overlay, 0, 0.95)
      : 0.5
  return { path, focalX, focalY, overlay }
}

function normalizeCoverList(raw: unknown, maxCount: number): ImagePlacement[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map(normalizePlacement)
    .filter((x): x is ImagePlacement => x !== null)
    .slice(0, maxCount)
}

export function normalizeAppearance(raw: unknown): AppearanceSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      poster: { ...DEFAULT_APPEARANCE.poster },
      covers: {
        stay: [],
        countdown: [],
        planDay1: [],
        planDay2: [],
        planDay3: [],
      },
    }
  }
  const obj = raw as Record<string, unknown>
  const rawPoster =
    obj.poster && typeof obj.poster === 'object'
      ? (obj.poster as Record<string, unknown>)
      : {}
  const mode: PosterMode =
    rawPoster.mode === 'full' || rawPoster.mode === 'photo'
      ? rawPoster.mode
      : 'generated'
  const path = typeof rawPoster.path === 'string' ? rawPoster.path.trim() : ''
  const focalX =
    typeof rawPoster.focalX === 'number' && !Number.isNaN(rawPoster.focalX)
      ? clamp(Math.round(rawPoster.focalX), 0, 100)
      : 50
  const focalY =
    typeof rawPoster.focalY === 'number' && !Number.isNaN(rawPoster.focalY)
      ? clamp(Math.round(rawPoster.focalY), 0, 100)
      : 50
  const overlay =
    typeof rawPoster.overlay === 'number' && !Number.isNaN(rawPoster.overlay)
      ? clamp(rawPoster.overlay, 0, 0.95)
      : 0.5

  const rawCovers =
    obj.covers && typeof obj.covers === 'object'
      ? (obj.covers as Record<string, unknown>)
      : {}

  const covers: Record<CoverSlotKey, ImagePlacement[]> = {
    stay: normalizeCoverList(rawCovers.stay, 4),
    countdown: normalizeCoverList(rawCovers.countdown, 1),
    planDay1: normalizeCoverList(rawCovers.planDay1, 1),
    planDay2: normalizeCoverList(rawCovers.planDay2, 1),
    planDay3: normalizeCoverList(rawCovers.planDay3, 1),
  }

  return {
    poster: { mode, path, focalX, focalY, overlay },
    covers,
  }
}

export function normalizeTexts(raw: unknown): TextOverrides {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: TextOverrides = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'string' && v.trim().length > 0) {
      out[k] = v
    }
  }
  return out
}

export function normalizeLayout(raw: unknown): LayoutSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      homeTiles: DEFAULT_HOME_TILE_ORDER.map((id) => ({ id, visible: true })),
    }
  }
  const obj = raw as Record<string, unknown>
  const list = Array.isArray(obj.homeTiles) ? obj.homeTiles : []
  const seen = new Set<HomeTileId>()
  const normalized: HomeTileConfig[] = []

  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue
    const item = entry as Record<string, unknown>
    const id = item.id as HomeTileId
    if (!DEFAULT_HOME_TILE_ORDER.includes(id) || seen.has(id)) continue
    seen.add(id)
    normalized.push({
      id,
      visible: item.visible !== false,
    })
  }

  for (const id of DEFAULT_HOME_TILE_ORDER) {
    if (!seen.has(id)) {
      normalized.push({ id, visible: true })
    }
  }

  return { homeTiles: normalized }
}

export function resolveCoverUrl(path: string | null | undefined): string | null {
  const trimmed = path?.trim()
  if (!trimmed) return null
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed
  }
  if (!supabase) return null
  const { data } = supabase.storage.from('covers').getPublicUrl(trimmed)
  return data.publicUrl || null
}
