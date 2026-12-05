import {
  Crosshair,
  ImagePlus,
  Loader2,
  Replace,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useRef, useState, type ChangeEvent, type MouseEvent } from 'react'
import {
  useToast,
  useTripSettingsRefresh,
  type AppearanceSettings,
  type CoverSlotKey,
  type ImagePlacement,
  type PosterMode,
} from '../../data'
import { adminRepo } from '../../data/adminRepo'
import { mapRpcError } from '../../lib/errors'
import { resolveCoverUrl } from '../../lib/siteConfig'
import { Poster } from '../Poster'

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
    hint: 'Up to 4 photos. First image tints the Home Stay tile; all show in StaySheet.',
    max: 4,
  },
  {
    key: 'countdown',
    title: 'Countdown Cover',
    hint: 'Subtle photo backdrop behind the Home countdown tile.',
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
    desc: 'SVG stars & neon ridges',
  },
  {
    id: 'full',
    label: 'Full poster image',
    desc: 'Uploaded image as-is',
  },
  {
    id: 'photo',
    label: 'Photo background',
    desc: 'Photo + scrim + title/dates',
  },
]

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
      className="relative aspect-[16/10] w-full cursor-crosshair overflow-hidden rounded-xl border border-gold/30 bg-bg2 select-none"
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
        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan bg-bg/80 p-1 text-cyan shadow-[0_0_10px_rgba(34,211,238,0.6)]"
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="font-display text-xl font-semibold text-ivory">
            Poster & Section Covers
          </h2>
          <p className="text-xs text-muted">
            Public imagery loaded without login. Save after adjusting focal
            points or scrims.
          </p>
        </div>

        <button
          type="button"
          disabled={saving || Boolean(busySlot)}
          onClick={() => void handleSaveManual()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan/55 bg-cyan/18 px-4 text-xs font-semibold text-ivory hover:bg-cyan/26 disabled:opacity-50"
        >
          <Save size={14} className="text-cyan" />
          <span>{saving ? 'Saving...' : 'Save appearance'}</span>
        </button>
      </div>

      {/* Poster Configuration Card */}
      <section className="glass-card space-y-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="caps-label flex items-center gap-1.5 text-gold">
              <Sparkles size={12} className="text-magenta" />
              <span>Hero & Intro Poster</span>
            </p>
            <h3 className="mt-1 font-display text-lg font-semibold text-ivory">
              Poster Mode & Artwork
            </h3>
            <p className="text-xs text-muted">
              Max 2400px, quality 0.9 (&lt; 3 MB). Both intro splash and home
              hero use this mode.
            </p>
          </div>

          <input
            ref={posterFileRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handlePosterUpload(e)}
            className="sr-only"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busySlot === 'poster'}
              onClick={() => posterFileRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan/50 bg-cyan/15 px-3.5 text-xs font-semibold text-ivory hover:bg-cyan/22 disabled:opacity-50"
            >
              {busySlot === 'poster' ? (
                <Loader2 size={14} className="animate-spin text-cyan" />
              ) : draft.poster.path ? (
                <Replace size={14} className="text-cyan" />
              ) : (
                <ImagePlus size={14} className="text-cyan" />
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
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-coral/40 bg-coral/12 px-3 text-xs font-medium text-coral hover:bg-coral/22 disabled:opacity-50"
              >
                <Trash2 size={14} />
                <span>Remove</span>
              </button>
            )}
          </div>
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
                className={`min-h-[48px] rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? 'border-cyan/55 bg-cyan/16 text-ivory'
                    : 'border-white/15 bg-white/[0.03] text-muted hover:text-ivory'
                }`}
              >
                <p className="text-xs font-semibold text-ivory">{m.label}</p>
                <p className="mt-0.5 text-[11px] text-muted">{m.desc}</p>
              </button>
            )
          })}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[330px_1fr]">
          {/* Phone frame live preview */}
          <div className="mx-auto w-full max-w-[330px] rounded-[34px] border-2 border-gold/35 bg-bg p-3 shadow-[0_18px_40px_rgba(0,0,0,0.55)]">
            <div className="mb-2 flex justify-center">
              <span className="h-1.5 w-14 rounded-full bg-white/15" />
            </div>
            <div
              onClick={handlePosterFocalTap}
              className={`relative overflow-hidden rounded-[24px] ${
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
                  className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan bg-bg/85 p-1 text-cyan shadow-[0_0_10px_rgba(34,211,238,0.65)]"
                >
                  <Crosshair size={12} />
                </span>
              )}
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-col justify-center space-y-4">
            {draft.poster.mode !== 'generated' && posterUrl ? (
              <>
                <div className="rounded-xl border border-white/12 bg-bg/60 p-3.5 text-xs text-muted">
                  <p className="font-medium text-ivory">
                    Focal point: {draft.poster.focalX}% × {draft.poster.focalY}%
                  </p>
                  <p className="mt-1">
                    Tap anywhere on the phone preview to reposition the focal
                    point.
                  </p>
                </div>

                {draft.poster.mode === 'photo' && (
                  <div className="space-y-2 rounded-xl border border-white/12 bg-bg/60 p-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ivory">
                        Scrim overlay strength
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
                      <p className="text-[11px] text-gold">
                        {suggestedNote.poster}
                      </p>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-xl border border-white/12 bg-bg/60 p-4 text-xs text-muted">
                Using the built-in Midnight Mountain Neon SVG poster. Upload an
                image above to enable <strong>Full poster image</strong> or{' '}
                <strong>Photo background</strong> modes.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Shared hidden file input for cover slots */}
      <input
        ref={(el) => {
          coverFileRefs.current.shared = el
        }}
        type="file"
        accept="image/*"
        onChange={(e) => void handleCoverUpload(e)}
        className="sr-only"
      />

      {/* Cover Slots */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {COVER_SLOTS.map((slotCfg) => {
          const list = draft.covers[slotCfg.key]
          const canAdd = list.length < slotCfg.max

          return (
            <section key={slotCfg.key} className="glass-card space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-semibold text-ivory">
                    {slotCfg.title}
                  </h3>
                  <p className="text-xs text-muted">{slotCfg.hint}</p>
                </div>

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
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-cyan/45 bg-cyan/14 px-3 text-xs font-medium text-ivory hover:bg-cyan/22 disabled:opacity-50"
                  >
                    {busySlot === `${slotCfg.key}-new` ? (
                      <Loader2 size={13} className="animate-spin text-cyan" />
                    ) : (
                      <ImagePlus size={13} className="text-cyan" />
                    )}
                    <span>
                      Add ({list.length}/{slotCfg.max})
                    </span>
                  </button>
                )}
              </div>

              {list.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/15 bg-bg/40 p-4 text-center text-xs text-muted">
                  No cover uploaded yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {list.map((item, idx) => {
                    const url = resolveCoverUrl(item.path)
                    const itemBusy = busySlot === `${slotCfg.key}-${idx}`
                    const noteKey = `${slotCfg.key}-${idx}`

                    return (
                      <div
                        key={item.path}
                        className="space-y-2.5 rounded-xl border border-white/12 bg-bg/55 p-3"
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
                          <div className="flex items-center justify-between text-[11px] text-muted">
                            <span>
                              Focal: {item.focalX}% × {item.focalY}%
                            </span>
                            <span className="tabular-lining text-cyan">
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
                            <p className="text-[10.5px] text-gold">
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
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-gold/30 bg-white/5 px-3 text-xs text-ivory hover:bg-white/10 disabled:opacity-50"
                          >
                            {itemBusy ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Replace size={12} className="text-cyan" />
                            )}
                            <span>Replace</span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busySlot)}
                            onClick={() =>
                              void handleRemoveCover(slotCfg.key, idx)
                            }
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-coral/40 bg-coral/12 px-3 text-xs text-coral hover:bg-coral/20 disabled:opacity-50"
                          >
                            <Trash2 size={12} />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
