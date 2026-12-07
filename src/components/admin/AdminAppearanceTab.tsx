import {
  Crosshair,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Replace,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useRef, useState, type ChangeEvent, type MouseEvent } from 'react'
import {
  useToast,
  useTripSettings,
  useTripSettingsRefresh,
  type AppearanceSettings,
  type CoverSlotKey,
  type ImagePlacement,
  type PosterAccent,
  type PosterCopyKey,
  type PosterMode,
  type PosterTemplateId,
} from '../../data'
import { adminRepo } from '../../data/adminRepo'
import { mapRpcError } from '../../lib/errors'
import {
  POSTER_ACCENT_PALETTES,
  POSTER_COPY_FIELD_LABELS,
  POSTER_TEMPLATE_META,
  getAutoPosterLine,
} from '../../lib/posterCopy'
import {
  POSTER_ACCENTS,
  POSTER_COPY_KEYS,
  createDefaultPosterAppearance,
  resolveCoverUrl,
} from '../../lib/siteConfig'
import { useText } from '../../lib/texts'
import { Poster } from '../Poster'
import {
  ADMIN_CARD_CLASS,
  ADMIN_DANGER_BTN_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
  AdminAccordionRow,
} from './AdminPrimitives'

interface AdminAppearanceTabProps {
  appearance: AppearanceSettings
  onAppearanceChange: (next: AppearanceSettings) => void
}

const COVER_SLOTS: Array<{
  key: CoverSlotKey
  title: string
  hint: string
  max: number
}> = [
  {
    key: 'stay',
    title: 'Stay Covers',
    hint: 'Up to 4 photos. First tints Home Stay; all show in Stay sheet.',
    max: 4,
  },
  {
    key: 'countdown',
    title: 'Countdown Cover',
    hint: 'Subtle photo backdrop behind Home countdown tile.',
    max: 1,
  },
  {
    key: 'planDay1',
    title: 'Plan — Day 1 Cover',
    hint: 'Day 1 banner header inside The Plan.',
    max: 1,
  },
  {
    key: 'planDay2',
    title: 'Plan — Day 2 Cover',
    hint: 'Day 2 banner header inside The Plan.',
    max: 1,
  },
  {
    key: 'planDay3',
    title: 'Plan — Day 3 Cover',
    hint: 'Day 3 banner header inside The Plan.',
    max: 1,
  },
]

const POSTER_MODES: Array<{
  id: PosterMode
  label: string
  desc: string
}> = [
  {
    id: 'generated',
    label: 'Generated',
    desc: 'Pure SVG/CSS template',
  },
  {
    id: 'full',
    label: 'Full poster image',
    desc: 'Uploaded image as-is',
  },
  {
    id: 'photo',
    label: 'Photo background',
    desc: 'Photo + scrim + template text',
  },
]

function TemplateMiniThumb({
  template,
  accentHex,
}: {
  template: PosterTemplateId
  accentHex: string
}) {
  if (template === 'neon-sign') {
    return (
      <div
        aria-hidden="true"
        className="relative flex h-14 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-[#07070D]"
        style={{
          borderColor: accentHex,
          boxShadow: `inset 0 0 8px ${accentHex}44`,
        }}
      >
        <span
          className="font-display text-sm font-semibold italic"
          style={{
            color: '#F4F1EA',
            textShadow: `0 0 6px ${accentHex}`,
          }}
        >
          M
        </span>
      </div>
    )
  }
  if (template === 'royal-gold') {
    return (
      <div
        aria-hidden="true"
        className="relative flex h-14 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gold/60 bg-[#08090F]"
      >
        <span
          className="pointer-events-none absolute inset-1 border border-gold/30"
        />
        <span className="font-display text-sm font-semibold italic text-[#E7C873]">
          M
        </span>
      </div>
    )
  }
  if (template === 'sunset-drive') {
    return (
      <div
        aria-hidden="true"
        className="relative flex h-14 w-11 shrink-0 flex-col items-center justify-end overflow-hidden rounded-lg border border-white/15 pb-1.5"
        style={{
          background:
            'linear-gradient(180deg, #160828 0%, #7C1D60 55%, #FF7A59 74%, #090616 76%, #090616 100%)',
        }}
      >
        <span className="mb-1 h-4 w-4 rounded-full bg-gradient-to-b from-[#FFF0B8] to-[#FF2E93] opacity-90" />
        <span
          className="h-0.5 w-6 rounded-full"
          style={{ backgroundColor: accentHex }}
        />
      </div>
    )
  }
  return (
    <div
      aria-hidden="true"
      className="relative flex h-14 w-11 shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-gold/40 bg-gradient-to-b from-[#080C1F] via-[#121A3D] to-[#1B1B4B]"
    >
      <span className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-[#F9EDD0]/80" />
      <span className="font-display text-sm font-semibold italic text-[#E7C873]">
        M
      </span>
      <span className="mt-1 h-px w-5 bg-cyan/70" />
    </div>
  )
}

function FocalPreview({
  url,
  focalX,
  focalY,
  overlay,
  label,
  onPickFocal,
}: {
  url: string
  focalX: number
  focalY: number
  overlay: number
  label: string
  onPickFocal: (x: number, y: number) => void
}) {
  const handleTap = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const nextX = Math.min(
      100,
      Math.max(0, Math.round(((e.clientX - rect.left) / rect.width) * 100)),
    )
    const nextY = Math.min(
      100,
      Math.max(0, Math.round(((e.clientY - rect.top) / rect.height) * 100)),
    )
    onPickFocal(nextX, nextY)
  }

  return (
    <div
      onClick={handleTap}
      role="button"
      tabIndex={0}
      aria-label={`Tap to set focal point for ${label}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          onPickFocal(50, 50)
        }
      }}
      className="relative aspect-[16/10] w-full cursor-crosshair overflow-hidden rounded-xl border border-white/15 bg-[#0B1026] select-none"
    >
      <img
        src={url}
        alt={label}
        className="pointer-events-none h-full w-full object-cover"
        style={{ objectPosition: `${focalX}% ${focalY}%` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `linear-gradient(180deg, rgba(11,16,38,${overlay * 0.75}) 0%, rgba(11,16,38,${overlay * 0.95}) 100%)`,
        }}
      />
      <span
        aria-hidden="true"
        style={{ left: `${focalX}%`, top: `${focalY}%` }}
        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan bg-[#0B1026]/90 p-1 text-cyan"
      >
        <Crosshair size={12} />
      </span>
    </div>
  )
}

export function AdminAppearanceTab({
  appearance,
  onAppearanceChange,
}: AdminAppearanceTabProps) {
  const { showToast } = useToast()
  const refreshSettings = useTripSettingsRefresh()
  const settings = useTripSettings()
  const homeTagline = useText('home.tagline')
  const posterSubtitle = useText('poster.subtitle')
  const inviteLabel = useText('poster.inviteLabel')
  const swipePrompt = useText('poster.swipePrompt')

  const [openKey, setOpenKey] = useState<'poster' | CoverSlotKey | null>(
    'poster',
  )
  const [draft, setDraft] = useState<AppearanceSettings>(appearance)
  const [busySlot, setBusySlot] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [suggestedNote, setSuggestedNote] = useState<Record<string, string>>({})

  const posterFileRef = useRef<HTMLInputElement | null>(null)
  const coverFileRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const replaceTargetRef = useRef<{
    slot: CoverSlotKey
    index: number | null
  } | null>(null)

  const persistAppearance = async (
    next: AppearanceSettings,
    successMsg?: string,
  ) => {
    await adminRepo.saveAppearanceSettings(next)
    onAppearanceChange(next)
    await refreshSettings()
    if (successMsg) {
      showToast(successMsg, 'success')
    }
  }

  const handleSaveManual = async () => {
    if (saving || busySlot) return
    setSaving(true)
    try {
      await persistAppearance(draft, 'Appearance settings saved.')
    } catch (err) {
      showToast(
        mapRpcError(err, 'Unable to save appearance settings.').message,
        'error',
      )
    } finally {
      setSaving(false)
    }
  }

  const handlePosterUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || busySlot) return

    const oldPath = draft.poster.path
    setBusySlot('poster')
    try {
      const uploaded = await adminRepo.uploadCoverAsset('poster', file, 'poster')
      const nextMode: PosterMode =
        draft.poster.mode === 'generated' ? 'photo' : draft.poster.mode
      const nextAppearance: AppearanceSettings = {
        ...draft,
        poster: {
          ...draft.poster,
          mode: nextMode,
          path: uploaded.path,
          focalX: 50,
          focalY: 50,
          overlay: uploaded.suggestedOverlay,
        },
      }
      try {
        await persistAppearance(
          nextAppearance,
          `Poster uploaded (${uploaded.summaryLabel}).`,
        )
      } catch (saveErr) {
        await adminRepo.deleteCoverAssets([uploaded.path]).catch(() => undefined)
        throw saveErr
      }
      setDraft(nextAppearance)
      setSuggestedNote((prev) => ({
        ...prev,
        poster: `Auto-scrim ${Math.round(uploaded.suggestedOverlay * 100)}% (luminance ${Math.round(uploaded.luminance * 100)}%)`,
      }))
      if (oldPath && oldPath !== uploaded.path) {
        await adminRepo.deleteCoverAssets([oldPath]).catch(() => undefined)
      }
    } catch (err) {
      showToast(
        mapRpcError(err, 'Unable to upload poster image.').message,
        'error',
      )
    } finally {
      setBusySlot(null)
    }
  }

  const handleRemovePoster = async () => {
    const oldPath = draft.poster.path
    if (!oldPath || busySlot) return
    setBusySlot('poster')
    try {
      const nextAppearance: AppearanceSettings = {
        ...draft,
        poster: {
          ...draft.poster,
          mode: 'generated',
          path: '',
        },
      }
      await persistAppearance(nextAppearance, 'Poster image removed.')
      setDraft(nextAppearance)
      await adminRepo.deleteCoverAssets([oldPath]).catch(() => undefined)
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to remove poster.').message, 'error')
    } finally {
      setBusySlot(null)
    }
  }

  const handleCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    const target = replaceTargetRef.current
    replaceTargetRef.current = null
    if (!file || !target || busySlot) return

    const { slot, index } = target
    const existingList = draft.covers[slot]
    const oldPath = index !== null ? existingList[index]?.path : undefined

    setBusySlot(`${slot}-${index ?? 'new'}`)
    try {
      const uploaded = await adminRepo.uploadCoverAsset(slot, file, 'cover')
      const placement: ImagePlacement = {
        path: uploaded.path,
        focalX: 50,
        focalY: 50,
        overlay: uploaded.suggestedOverlay,
      }
      const nextList =
        index !== null
          ? existingList.map((item, i) => (i === index ? placement : item))
          : [...existingList, placement]

      const nextAppearance: AppearanceSettings = {
        ...draft,
        covers: {
          ...draft.covers,
          [slot]: nextList,
        },
      }

      try {
        await persistAppearance(
          nextAppearance,
          `Cover uploaded (${uploaded.summaryLabel}).`,
        )
      } catch (saveErr) {
        await adminRepo.deleteCoverAssets([uploaded.path]).catch(() => undefined)
        throw saveErr
      }

      setDraft(nextAppearance)
      setSuggestedNote((prev) => ({
        ...prev,
        [`${slot}-${index ?? nextList.length - 1}`]: `Suggested scrim ${Math.round(uploaded.suggestedOverlay * 100)}% (luminance ${Math.round(uploaded.luminance * 100)}%)`,
      }))

      if (oldPath && oldPath !== uploaded.path) {
        await adminRepo.deleteCoverAssets([oldPath]).catch(() => undefined)
      }
    } catch (err) {
      showToast(
        mapRpcError(err, 'Unable to upload cover image.').message,
        'error',
      )
    } finally {
      setBusySlot(null)
    }
  }

  const handleRemoveCover = async (slot: CoverSlotKey, index: number) => {
    const target = draft.covers[slot][index]
    if (!target || busySlot) return
    setBusySlot(`${slot}-${index}`)
    try {
      const nextAppearance: AppearanceSettings = {
        ...draft,
        covers: {
          ...draft.covers,
          [slot]: draft.covers[slot].filter((_, i) => i !== index),
        },
      }
      await persistAppearance(nextAppearance, 'Cover image removed.')
      setDraft(nextAppearance)
      await adminRepo.deleteCoverAssets([target.path]).catch(() => undefined)
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to remove cover.').message, 'error')
    } finally {
      setBusySlot(null)
    }
  }

  const handlePosterFocalTap = (e: MouseEvent<HTMLDivElement>) => {
    if (draft.poster.mode === 'generated' || !draft.poster.path) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const focalX = Math.min(
      100,
      Math.max(0, Math.round(((e.clientX - rect.left) / rect.width) * 100)),
    )
    const focalY = Math.min(
      100,
      Math.max(0, Math.round(((e.clientY - rect.top) / rect.height) * 100)),
    )
    setDraft((prev) => ({
      ...prev,
      poster: { ...prev.poster, focalX, focalY },
    }))
  }

  const posterUrl = resolveCoverUrl(draft.poster.path)
  const activeAccent = POSTER_ACCENT_PALETTES[draft.poster.accent]
  const autoFallbacks = {
    homeTagline,
    posterSubtitle,
    inviteLabel,
    swipePrompt,
  }

  const handleSelectTemplate = (templateId: PosterTemplateId) => {
    setDraft((prev) => {
      const currentLocation = prev.poster.copy.location
      const nextLocation =
        currentLocation.mode === 'auto'
          ? {
              ...currentLocation,
              visible: templateId === 'midnight-mountain',
            }
          : currentLocation

      return {
        ...prev,
        poster: {
          ...prev.poster,
          template: templateId,
          copy: {
            ...prev.poster.copy,
            location: nextLocation,
          },
        },
      }
    })
  }

  const handleSelectAccent = (accent: PosterAccent) => {
    setDraft((prev) => ({
      ...prev,
      poster: { ...prev.poster, accent },
    }))
  }

  const handleUpdateCopyField = (
    key: PosterCopyKey,
    patch: Partial<AppearanceSettings['poster']['copy'][PosterCopyKey]>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      poster: {
        ...prev.poster,
        copy: {
          ...prev.poster.copy,
          [key]: {
            ...prev.poster.copy[key],
            ...patch,
          },
        },
      },
    }))
  }

  const handleResetPoster = () => {
    const defaults = createDefaultPosterAppearance()
    setDraft((prev) => ({
      ...prev,
      poster: {
        ...defaults,
        path: prev.poster.path,
        mode: prev.poster.mode === 'full' && prev.poster.path ? 'full' : defaults.mode,
      },
    }))
    showToast('Poster template & copy reset (save changes to publish).', 'info')
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="hidden text-xl font-semibold text-ivory md:block">
            Poster & Section Covers
          </h2>
          <p className="text-sm text-muted">
            Tap any section to upload artwork, focal points, or scrims.
          </p>
        </div>

        <button
          type="button"
          disabled={saving || Boolean(busySlot)}
          onClick={() => void handleSaveManual()}
          className={ADMIN_PRIMARY_BTN_CLASS}
        >
          <Save size={15} />
          <span>{saving ? 'Saving...' : 'Save changes'}</span>
        </button>
      </div>

      {/* Shared hidden file inputs */}
      <input
        ref={posterFileRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handlePosterUpload(e)}
        className="sr-only"
      />
      <input
        ref={(el) => {
          coverFileRefs.current.shared = el
        }}
        type="file"
        accept="image/*"
        onChange={(e) => void handleCoverUpload(e)}
        className="sr-only"
      />

      {/* Poster Configuration */}
      <AdminAccordionRow
        expanded={openKey === 'poster'}
        onToggle={() =>
          setOpenKey((prev) => (prev === 'poster' ? null : 'poster'))
        }
        title="Poster & Intro Artwork"
        subtitle={`Mode: ${POSTER_MODES.find((m) => m.id === draft.poster.mode)?.label ?? draft.poster.mode}`}
        leading={
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#0B1026] text-cyan">
            <Sparkles size={17} />
          </span>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busySlot === 'poster'}
            onClick={() => posterFileRef.current?.click()}
            className={ADMIN_PRIMARY_BTN_CLASS}
          >
            {busySlot === 'poster' ? (
              <Loader2 size={15} className="animate-spin" />
            ) : draft.poster.path ? (
              <Replace size={15} />
            ) : (
              <ImagePlus size={15} />
            )}
            <span>
              {busySlot === 'poster'
                ? 'Uploading...'
                : draft.poster.path
                  ? 'Replace poster'
                  : 'Upload poster'}
            </span>
          </button>

          {draft.poster.path && (
            <button
              type="button"
              disabled={busySlot === 'poster'}
              onClick={() => void handleRemovePoster()}
              className={ADMIN_DANGER_BTN_CLASS}
            >
              <Trash2 size={14} />
              <span>Remove</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleResetPoster}
            className={ADMIN_SECONDARY_BTN_CLASS}
          >
            <RotateCcw size={14} className="text-muted" />
            <span>Reset to defaults</span>
          </button>
        </div>

        {/* Mode selector */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {POSTER_MODES.map((m) => {
            const active = draft.poster.mode === m.id
            const disabled = m.id !== 'generated' && !draft.poster.path
            return (
              <button
                key={m.id}
                type="button"
                disabled={disabled}
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    poster: { ...prev.poster, mode: m.id },
                  }))
                }
                className={`min-h-[52px] rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? 'border-cyan bg-cyan/12 text-ivory'
                    : 'border-white/12 bg-[#0B1026] text-muted hover:text-ivory'
                }`}
              >
                <p className="text-sm font-semibold text-ivory">{m.label}</p>
                <p className="mt-0.5 text-xs text-muted">{m.desc}</p>
              </button>
            )
          })}
        </div>

        {/* Template picker */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Poster template
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {POSTER_TEMPLATE_META.map((tpl) => {
              const selected = draft.poster.template === tpl.id
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl.id)}
                  className={`flex min-h-[68px] items-center gap-3 rounded-xl border p-2.5 text-left transition-colors ${
                    selected
                      ? 'border-cyan bg-cyan/12 text-ivory'
                      : 'border-white/12 bg-[#0B1026] text-muted hover:text-ivory'
                  }`}
                >
                  <TemplateMiniThumb
                    template={tpl.id}
                    accentHex={activeAccent.hex}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ivory">
                      {tpl.label}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">{tpl.subtitle}</p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Accent color picker */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Accent color
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {POSTER_ACCENTS.map((acc) => {
              const pal = POSTER_ACCENT_PALETTES[acc]
              const selected = draft.poster.accent === acc
              return (
                <button
                  key={acc}
                  type="button"
                  onClick={() => handleSelectAccent(acc)}
                  className={`flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-cyan bg-cyan/12 text-ivory'
                      : 'border-white/12 bg-[#0B1026] text-muted hover:text-ivory'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                    style={{ backgroundColor: pal.hex }}
                  />
                  <span>{pal.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[310px_1fr]">
          {/* Phone preview */}
          <div className="mx-auto w-full max-w-[310px] self-start rounded-[28px] border border-white/15 bg-[#0B1026] p-2.5">
            <div
              onClick={handlePosterFocalTap}
              className={`relative overflow-hidden rounded-[22px] ${
                draft.poster.mode !== 'generated' && posterUrl
                  ? 'cursor-crosshair'
                  : ''
              }`}
            >
              <Poster variant="hero" overridePoster={draft.poster} />
              {draft.poster.mode !== 'generated' && posterUrl && (
                <span
                  aria-hidden="true"
                  style={{
                    left: `${draft.poster.focalX}%`,
                    top: `${draft.poster.focalY}%`,
                  }}
                  className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan bg-[#0B1026]/90 p-1 text-cyan"
                >
                  <Crosshair size={12} />
                </span>
              )}
            </div>
          </div>

          {/* Controls */}
          <div className="space-y-3">
            {draft.poster.mode !== 'generated' && posterUrl && (
              <>
                <div className="rounded-xl border border-white/10 bg-[#0B1026] p-3.5 text-sm text-muted">
                  <p className="font-medium text-ivory">
                    Focal point: {draft.poster.focalX}% × {draft.poster.focalY}%
                  </p>
                  <p className="mt-1 text-xs">
                    Tap anywhere on the phone preview to reposition the focal
                    point.
                  </p>
                </div>

                {draft.poster.mode === 'photo' && (
                  <div className="space-y-2 rounded-xl border border-white/10 bg-[#0B1026] p-3.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-ivory">
                        Scrim overlay
                      </span>
                      <span className="tabular-lining font-semibold text-cyan">
                        {Math.round(draft.poster.overlay * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="0.95"
                      step="0.05"
                      value={draft.poster.overlay}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          poster: {
                            ...prev.poster,
                            overlay: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full accent-[#22D3EE]"
                    />
                    {suggestedNote.poster && (
                      <p className="text-xs text-muted">
                        {suggestedNote.poster}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Poster Text Field List */}
            {draft.poster.mode !== 'full' && (
              <div className="space-y-2 rounded-xl border border-white/10 bg-[#0B1026] p-3.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Poster text lines
                </p>

                <div className="space-y-2.5">
                  {POSTER_COPY_KEYS.map((key) => {
                    const fieldCfg = draft.poster.copy[key]
                    const meta = POSTER_COPY_FIELD_LABELS[key]
                    const autoPreview = getAutoPosterLine(
                      key,
                      settings,
                      autoFallbacks,
                    )

                    return (
                      <div
                        key={key}
                        className={`space-y-2 rounded-xl border p-2.5 ${
                          fieldCfg.visible
                            ? 'border-white/12 bg-[#11162B]'
                            : 'border-white/8 bg-[#11162B]/45 opacity-65'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ivory">
                            {meta.label}
                          </span>

                          <div className="flex items-center gap-1.5">
                            <div className="inline-flex rounded-lg border border-white/12 bg-[#0B1026] p-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateCopyField(key, { mode: 'auto' })
                                }
                                className={`min-h-[34px] rounded-md px-2.5 text-xs font-medium ${
                                  fieldCfg.mode === 'auto'
                                    ? 'bg-cyan text-[#0B1026]'
                                    : 'text-muted hover:text-ivory'
                                }`}
                              >
                                Auto
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateCopyField(key, {
                                    mode: 'custom',
                                    custom: fieldCfg.custom || autoPreview,
                                  })
                                }
                                className={`min-h-[34px] rounded-md px-2.5 text-xs font-medium ${
                                  fieldCfg.mode === 'custom'
                                    ? 'bg-cyan text-[#0B1026]'
                                    : 'text-muted hover:text-ivory'
                                }`}
                              >
                                Custom
                              </button>
                            </div>

                            <button
                              type="button"
                              aria-label={`${fieldCfg.visible ? 'Hide' : 'Show'} ${meta.label}`}
                              aria-pressed={fieldCfg.visible}
                              onClick={() =>
                                handleUpdateCopyField(key, {
                                  visible: !fieldCfg.visible,
                                })
                              }
                              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                                fieldCfg.visible
                                  ? 'border-teal/45 bg-teal/15 text-teal'
                                  : 'border-white/15 bg-[#0B1026] text-muted'
                              }`}
                            >
                              {fieldCfg.visible ? (
                                <Eye size={14} />
                              ) : (
                                <EyeOff size={14} />
                              )}
                            </button>
                          </div>
                        </div>

                        {fieldCfg.mode === 'auto' ? (
                          <p className="truncate text-xs text-muted">
                            Auto: <span className="text-ivory/80">{autoPreview}</span>
                          </p>
                        ) : (
                          <input
                            type="text"
                            value={fieldCfg.custom}
                            onChange={(e) =>
                              handleUpdateCopyField(key, {
                                custom: e.target.value,
                              })
                            }
                            placeholder={meta.placeholder}
                            className={ADMIN_INPUT_CLASS}
                          />
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </AdminAccordionRow>

      {/* Cover Slots */}
      {COVER_SLOTS.map((slotCfg) => {
        const list = draft.covers[slotCfg.key]
        const canAdd = list.length < slotCfg.max
        const expanded = openKey === slotCfg.key

        return (
          <AdminAccordionRow
            key={slotCfg.key}
            expanded={expanded}
            onToggle={() =>
              setOpenKey((prev) => (prev === slotCfg.key ? null : slotCfg.key))
            }
            title={slotCfg.title}
            subtitle={slotCfg.hint}
            rightMeta={
              <span className="tabular-lining rounded-full border border-white/15 bg-[#0B1026] px-2.5 py-0.5 text-xs font-medium text-ivory">
                {list.length}/{slotCfg.max}
              </span>
            }
          >
            {canAdd && (
              <button
                type="button"
                disabled={Boolean(busySlot)}
                onClick={() => {
                  replaceTargetRef.current = {
                    slot: slotCfg.key,
                    index: null,
                  }
                  coverFileRefs.current.shared?.click()
                }}
                className={ADMIN_PRIMARY_BTN_CLASS}
              >
                {busySlot === `${slotCfg.key}-new` ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <ImagePlus size={15} />
                )}
                <span>
                  Add photo ({list.length}/{slotCfg.max})
                </span>
              </button>
            )}

            {list.length === 0 ? (
              <p className={`${ADMIN_CARD_CLASS} p-4 text-center text-sm text-muted`}>
                No cover uploaded yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {list.map((item, idx) => {
                  const url = resolveCoverUrl(item.path)
                  const itemBusy = busySlot === `${slotCfg.key}-${idx}`
                  const noteKey = `${slotCfg.key}-${idx}`

                  return (
                    <div
                      key={item.path}
                      className="space-y-2.5 rounded-xl border border-white/10 bg-[#0B1026] p-3"
                    >
                      {url && (
                        <FocalPreview
                          url={url}
                          focalX={item.focalX}
                          focalY={item.focalY}
                          overlay={item.overlay}
                          label={`${slotCfg.title} ${idx + 1}`}
                          onPickFocal={(focalX, focalY) =>
                            setDraft((prev) => ({
                              ...prev,
                              covers: {
                                ...prev.covers,
                                [slotCfg.key]: prev.covers[slotCfg.key].map(
                                  (c, i) =>
                                    i === idx ? { ...c, focalX, focalY } : c,
                                ),
                              },
                            }))
                          }
                        />
                      )}

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-muted">
                          <span>
                            Focal: {item.focalX}% × {item.focalY}%
                          </span>
                          <span className="tabular-lining font-medium text-cyan">
                            Scrim: {Math.round(item.overlay * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="0.95"
                          step="0.05"
                          value={item.overlay}
                          onChange={(e) => {
                            const nextOverlay = Number(e.target.value)
                            setDraft((prev) => ({
                              ...prev,
                              covers: {
                                ...prev.covers,
                                [slotCfg.key]: prev.covers[slotCfg.key].map(
                                  (c, i) =>
                                    i === idx
                                      ? { ...c, overlay: nextOverlay }
                                      : c,
                                ),
                              },
                            }))
                          }}
                          className="w-full accent-[#22D3EE]"
                        />
                        {suggestedNote[noteKey] && (
                          <p className="text-xs text-muted">
                            {suggestedNote[noteKey]}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={Boolean(busySlot)}
                          onClick={() => {
                            replaceTargetRef.current = {
                              slot: slotCfg.key,
                              index: idx,
                            }
                            coverFileRefs.current.shared?.click()
                          }}
                          className={ADMIN_SECONDARY_BTN_CLASS}
                        >
                          {itemBusy ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <Replace size={14} className="text-cyan" />
                          )}
                          <span>Replace</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busySlot)}
                          onClick={() =>
                            void handleRemoveCover(slotCfg.key, idx)
                          }
                          className={ADMIN_DANGER_BTN_CLASS}
                        >
                          <Trash2 size={14} />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </AdminAccordionRow>
        )
      })}
    </div>
  )
}
