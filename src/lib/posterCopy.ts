import {
  formatPosterDates,
  type PosterAccent,
  type PosterCopyKey,
  type PosterCopySettings,
  type PosterTemplateId,
  type TripStaticData,
} from '../data'

export interface AccentPalette {
  id: PosterAccent
  label: string
  hex: string
  tint: string
  glowStrong: string
  glowSoft: string
  border: string
}

export const POSTER_ACCENT_PALETTES: Record<PosterAccent, AccentPalette> = {
  magenta: {
    id: 'magenta',
    label: 'Magenta',
    hex: '#FF2E93',
    tint: '#FFE7F3',
    glowStrong: 'rgba(255, 46, 147, 0.82)',
    glowSoft: 'rgba(255, 46, 147, 0.36)',
    border: 'rgba(255, 46, 147, 0.55)',
  },
  cyan: {
    id: 'cyan',
    label: 'Cyan',
    hex: '#22D3EE',
    tint: '#E4FAFF',
    glowStrong: 'rgba(34, 211, 238, 0.82)',
    glowSoft: 'rgba(34, 211, 238, 0.36)',
    border: 'rgba(34, 211, 238, 0.55)',
  },
  gold: {
    id: 'gold',
    label: 'Gold',
    hex: '#D4AF37',
    tint: '#FFF5DA',
    glowStrong: 'rgba(212, 175, 55, 0.78)',
    glowSoft: 'rgba(212, 175, 55, 0.34)',
    border: 'rgba(212, 175, 55, 0.58)',
  },
  coral: {
    id: 'coral',
    label: 'Coral',
    hex: '#FF7A59',
    tint: '#FFE8E1',
    glowStrong: 'rgba(255, 122, 89, 0.82)',
    glowSoft: 'rgba(255, 122, 89, 0.36)',
    border: 'rgba(255, 122, 89, 0.55)',
  },
}

export const POSTER_TEMPLATE_META: Array<{
  id: PosterTemplateId
  label: string
  subtitle: string
}> = [
  {
    id: 'midnight-mountain',
    label: 'Midnight Mountain',
    subtitle: 'Alpine ridges, moon & starfield',
  },
  {
    id: 'neon-sign',
    label: 'Neon Sign',
    subtitle: 'Dark brick wall, glowing tube name & smoke',
  },
  {
    id: 'royal-gold',
    label: 'Royal Gold',
    subtitle: 'Art-deco ivory & gold sunburst',
  },
  {
    id: 'sunset-drive',
    label: 'Sunset Drive',
    subtitle: 'Tropical dusk sun, palms & grid floor',
  },
]

export const POSTER_COPY_FIELD_LABELS: Record<
  PosterCopyKey,
  { label: string; placeholder: string }
> = {
  kicker: { label: 'Kicker', placeholder: 'e.g. THE FINAL WEEKEND' },
  name: { label: 'Name line', placeholder: 'e.g. Monty' },
  title: { label: 'Title', placeholder: 'e.g. BACHELOR WEEKEND' },
  tagline: { label: 'Tagline', placeholder: "e.g. Monty's Bachelor Weekend" },
  date: { label: 'Date line', placeholder: 'e.g. 11 - 13 DEC' },
  location: {
    label: 'Location line (optional)',
    placeholder: 'e.g. THE LAKE HIDEOUT - BHIMTAL',
  },
  footer: {
    label: 'Footer line',
    placeholder: 'e.g. INVITE ONLY · 9 GROUP MEMBERS',
  },
  cta: { label: 'Call to action', placeholder: 'e.g. swipe up to enter' },
}

export interface AutoTextFallbacks {
  homeTagline: string
  posterSubtitle: string
  inviteLabel: string
  swipePrompt: string
}

export function getAutoPosterLine(
  key: PosterCopyKey,
  settings: TripStaticData,
  fallbacks: AutoTextFallbacks,
): string {
  switch (key) {
    case 'kicker':
      return fallbacks.homeTagline.toUpperCase()
    case 'name':
      return settings.groom
    case 'title':
      return fallbacks.posterSubtitle.toUpperCase()
    case 'tagline':
      return settings.title
    case 'date':
      return formatPosterDates(settings.departIso, settings.homeIso)
    case 'location': {
      const placeShort = settings.place.split(',')[0]?.trim() || settings.place
      return `${settings.villaName.toUpperCase()} - ${placeShort.toUpperCase()}`
    }
    case 'footer':
      return `${fallbacks.inviteLabel.toUpperCase()} · ${settings.crewCount} GROUP MEMBERS`
    case 'cta':
      return fallbacks.swipePrompt
  }
}

export function resolvePosterCopyValues(
  copy: PosterCopySettings,
  settings: TripStaticData,
  fallbacks: AutoTextFallbacks,
): Record<PosterCopyKey, { text: string; visible: boolean }> {
  const resolveOne = (key: PosterCopyKey) => {
    const cfg = copy[key]
    const autoText = getAutoPosterLine(key, settings, fallbacks)
    const text =
      cfg.mode === 'custom' ? cfg.custom.trim() : autoText
    return {
      text,
      visible: cfg.visible && text.length > 0,
    }
  }

  return {
    kicker: resolveOne('kicker'),
    name: resolveOne('name'),
    title: resolveOne('title'),
    tagline: resolveOne('tagline'),
    date: resolveOne('date'),
    location: resolveOne('location'),
    footer: resolveOne('footer'),
    cta: resolveOne('cta'),
  }
}
