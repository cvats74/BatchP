import type {
  AppearanceSettings,
  CoverSlotKey,
  HomeTileConfig,
  HomeTileHeight,
  HomeTileId,
  HomeTileWidth,
  ImagePlacement,
  LayoutSettings,
  PosterAccent,
  PosterAlign,
  PosterAppearance,
  PosterCopyField,
  PosterCopyKey,
  PosterCopySettings,
  PosterMode,
  PosterTemplateId,
  PosterTextSize,
  PosterZone,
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

export const HOME_TILE_CONSTRAINTS: Record<
  HomeTileId,
  {
    allowedWidths: ReadonlyArray<HomeTileWidth>
    allowedHeights: ReadonlyArray<HomeTileHeight>
    defaultW: HomeTileWidth
    defaultH: HomeTileHeight
  }
> = {
  hero: {
    allowedWidths: [2],
    allowedHeights: ['s', 'm', 'l'],
    defaultW: 2,
    defaultH: 'm',
  },
  countdown: {
    allowedWidths: [2],
    allowedHeights: ['s', 'm', 'l'],
    defaultW: 2,
    defaultH: 'm',
  },
  stay: {
    allowedWidths: [1, 2],
    allowedHeights: ['s', 'm', 'l'],
    defaultW: 1,
    defaultH: 'm',
  },
  rsvp: {
    allowedWidths: [1, 2],
    allowedHeights: ['s', 'm', 'l'],
    defaultW: 1,
    defaultH: 'm',
  },
  nextUp: {
    allowedWidths: [1, 2],
    allowedHeights: ['s', 'm', 'l'],
    defaultW: 2,
    defaultH: 'm',
  },
  moments: {
    allowedWidths: [1, 2],
    allowedHeights: ['s', 'm', 'l'],
    defaultW: 2,
    defaultH: 'm',
  },
  crew: {
    allowedWidths: [1, 2],
    allowedHeights: ['s', 'm', 'l'],
    defaultW: 2,
    defaultH: 'm',
  },
}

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
    description: 'Upcoming itinerary events',
  },
  moments: {
    label: 'Moments',
    description: 'Latest crew uploads & preview strip',
  },
  crew: {
    label: 'The Crew',
    description: 'Attendance summary opening the crew sheet',
  },
}

export const POSTER_COPY_KEYS: PosterCopyKey[] = [
  'kicker',
  'location',
  'name',
  'title',
  'tagline',
  'date',
  'footer',
  'cta',
]

export const POSTER_ZONES: PosterZone[] = [
  'top',
  'upper',
  'middle',
  'lower',
  'bottom',
]

export const POSTER_ALIGNS: PosterAlign[] = ['left', 'center', 'right']

export const POSTER_TEXT_SIZES: PosterTextSize[] = ['s', 'm', 'l']

export const POSTER_COPY_DEFAULT_PLACEMENT: Record<
  PosterCopyKey,
  { zone: PosterZone; align: PosterAlign; size: PosterTextSize }
> = {
  kicker: { zone: 'top', align: 'center', size: 'm' },
  location: { zone: 'top', align: 'center', size: 'm' },
  name: { zone: 'middle', align: 'center', size: 'l' },
  title: { zone: 'middle', align: 'center', size: 'm' },
  tagline: { zone: 'middle', align: 'center', size: 'm' },
  date: { zone: 'middle', align: 'center', size: 'm' },
  footer: { zone: 'bottom', align: 'center', size: 'm' },
  cta: { zone: 'bottom', align: 'center', size: 'm' },
}

export const POSTER_TEMPLATES: PosterTemplateId[] = [
  'midnight-mountain',
  'neon-sign',
  'royal-gold',
  'sunset-drive',
]

export const POSTER_ACCENTS: PosterAccent[] = [
  'magenta',
  'cyan',
  'gold',
  'coral',
]

export function createDefaultPosterCopy(
  template: PosterTemplateId = 'midnight-mountain',
): PosterCopySettings {
  const mk = (key: PosterCopyKey, visible = true): PosterCopyField => ({
    mode: 'auto',
    custom: '',
    visible,
    ...POSTER_COPY_DEFAULT_PLACEMENT[key],
  })

  return {
    kicker: mk('kicker', true),
    location: mk('location', template === 'midnight-mountain'),
    name: mk('name', true),
    title: mk('title', true),
    tagline: mk('tagline', true),
    date: mk('date', true),
    footer: mk('footer', true),
    cta: mk('cta', true),
  }
}

export function resetPosterCopyLayout(
  copy: PosterCopySettings,
): PosterCopySettings {
  const next = { ...copy }
  for (const key of POSTER_COPY_KEYS) {
    next[key] = {
      ...copy[key],
      ...POSTER_COPY_DEFAULT_PLACEMENT[key],
    }
  }
  return next
}

export function createDefaultPosterAppearance(): PosterAppearance {
  return {
    mode: 'generated',
    template: 'midnight-mountain',
    accent: 'magenta',
    copy: createDefaultPosterCopy('midnight-mountain'),
    path: '',
    focalX: 50,
    focalY: 50,
    overlay: 0.5,
  }
}

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  poster: createDefaultPosterAppearance(),
  covers: {
    stay: [],
    countdown: [],
    planDay1: [],
    planDay2: [],
    planDay3: [],
  },
}

export function createDefaultHomeTiles(): HomeTileConfig[] {
  return DEFAULT_HOME_TILE_ORDER.map((id) => ({
    id,
    visible: true,
    w: HOME_TILE_CONSTRAINTS[id].defaultW,
    h: HOME_TILE_CONSTRAINTS[id].defaultH,
  }))
}

export const DEFAULT_LAYOUT: LayoutSettings = {
  homeTiles: createDefaultHomeTiles(),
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

function normalizePosterCopyField(
  key: PosterCopyKey,
  raw: unknown,
  fallbackVisible: boolean,
): PosterCopyField {
  const defaultPlacement = POSTER_COPY_DEFAULT_PLACEMENT[key]
  if (!raw || typeof raw !== 'object') {
    return {
      mode: 'auto',
      custom: '',
      visible: fallbackVisible,
      ...defaultPlacement,
    }
  }
  const obj = raw as Record<string, unknown>
  const zone: PosterZone = POSTER_ZONES.includes(obj.zone as PosterZone)
    ? (obj.zone as PosterZone)
    : defaultPlacement.zone
  const align: PosterAlign = POSTER_ALIGNS.includes(obj.align as PosterAlign)
    ? (obj.align as PosterAlign)
    : defaultPlacement.align
  const size: PosterTextSize = POSTER_TEXT_SIZES.includes(
    obj.size as PosterTextSize,
  )
    ? (obj.size as PosterTextSize)
    : defaultPlacement.size

  return {
    mode: obj.mode === 'custom' ? 'custom' : 'auto',
    custom: typeof obj.custom === 'string' ? obj.custom : '',
    visible:
      typeof obj.visible === 'boolean' ? obj.visible : fallbackVisible,
    zone,
    align,
    size,
  }
}

export function normalizePosterCopy(
  raw: unknown,
  template: PosterTemplateId,
): PosterCopySettings {
  const defaults = createDefaultPosterCopy(template)
  if (!raw || typeof raw !== 'object') return defaults
  const obj = raw as Record<string, unknown>
  return {
    kicker: normalizePosterCopyField('kicker', obj.kicker, defaults.kicker.visible),
    location: normalizePosterCopyField(
      'location',
      obj.location,
      defaults.location.visible,
    ),
    name: normalizePosterCopyField('name', obj.name, defaults.name.visible),
    title: normalizePosterCopyField('title', obj.title, defaults.title.visible),
    tagline: normalizePosterCopyField(
      'tagline',
      obj.tagline,
      defaults.tagline.visible,
    ),
    date: normalizePosterCopyField('date', obj.date, defaults.date.visible),
    footer: normalizePosterCopyField('footer', obj.footer, defaults.footer.visible),
    cta: normalizePosterCopyField('cta', obj.cta, defaults.cta.visible),
  }
}

export function normalizeAppearance(raw: unknown): AppearanceSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      poster: createDefaultPosterAppearance(),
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
  const template: PosterTemplateId = POSTER_TEMPLATES.includes(
    rawPoster.template as PosterTemplateId,
  )
    ? (rawPoster.template as PosterTemplateId)
    : 'midnight-mountain'
  const accent: PosterAccent = POSTER_ACCENTS.includes(
    rawPoster.accent as PosterAccent,
  )
    ? (rawPoster.accent as PosterAccent)
    : 'magenta'
  const copy = normalizePosterCopy(rawPoster.copy, template)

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
    poster: { mode, template, accent, copy, path, focalX, focalY, overlay },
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

function normalizeTileWidth(
  id: HomeTileId,
  rawW: unknown,
): HomeTileWidth {
  const c = HOME_TILE_CONSTRAINTS[id]
  if (rawW === 1 || rawW === 2) {
    return c.allowedWidths.includes(rawW) ? rawW : c.defaultW
  }
  return c.defaultW
}

function normalizeTileHeight(
  id: HomeTileId,
  rawH: unknown,
): HomeTileHeight {
  const c = HOME_TILE_CONSTRAINTS[id]
  if (rawH === 's' || rawH === 'm' || rawH === 'l') {
    return c.allowedHeights.includes(rawH) ? rawH : c.defaultH
  }
  return c.defaultH
}

export function normalizeLayout(raw: unknown): LayoutSettings {
  if (!raw || typeof raw !== 'object') {
    return { homeTiles: createDefaultHomeTiles() }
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
      w: normalizeTileWidth(id, item.w),
      h: normalizeTileHeight(id, item.h),
    })
  }

  for (const id of DEFAULT_HOME_TILE_ORDER) {
    if (!seen.has(id)) {
      const c = HOME_TILE_CONSTRAINTS[id]
      normalized.push({
        id,
        visible: true,
        w: c.defaultW,
        h: c.defaultH,
      })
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
