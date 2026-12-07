import { ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw, Save } from 'lucide-react'
import { useState } from 'react'
import {
  useToast,
  useTripSettingsRefresh,
  type HomeTileConfig,
  type HomeTileHeight,
  type HomeTileWidth,
  type LayoutSettings,
} from '../../data'
import { adminRepo } from '../../data/adminRepo'
import { mapRpcError } from '../../lib/errors'
import {
  HOME_TILE_CONSTRAINTS,
  HOME_TILE_LABELS,
  createDefaultHomeTiles,
} from '../../lib/siteConfig'
import {
  ADMIN_CARD_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from './AdminPrimitives'

interface AdminLayoutTabProps {
  layout: LayoutSettings
  onLayoutChange: (next: LayoutSettings) => void
}

const HEIGHT_OPTIONS: Array<{ id: HomeTileHeight; label: string }> = [
  { id: 's', label: 'Compact' },
  { id: 'm', label: 'Regular' },
  { id: 'l', label: 'Tall' },
]

const PREVIEW_HEIGHT_CLASS: Record<HomeTileHeight, string> = {
  s: 'h-9',
  m: 'h-14',
  l: 'h-20',
}

export function AdminLayoutTab({
  layout,
  onLayoutChange,
}: AdminLayoutTabProps) {
  const { showToast } = useToast()
  const refreshSettings = useTripSettingsRefresh()

  const [tiles, setTiles] = useState<HomeTileConfig[]>(layout.homeTiles)
  const [saving, setSaving] = useState(false)

  const handleToggleVisible = (index: number) => {
    setTiles((prev) =>
      prev.map((t, i) => (i === index ? { ...t, visible: !t.visible } : t)),
    )
  }

  const handleSetWidth = (index: number, w: HomeTileWidth) => {
    setTiles((prev) =>
      prev.map((t, i) => {
        if (i !== index) return t
        const allowed = HOME_TILE_CONSTRAINTS[t.id].allowedWidths
        if (!allowed.includes(w)) return t
        return { ...t, w }
      }),
    )
  }

  const handleSetHeight = (index: number, h: HomeTileHeight) => {
    setTiles((prev) =>
      prev.map((t, i) => {
        if (i !== index) return t
        const allowed = HOME_TILE_CONSTRAINTS[t.id].allowedHeights
        if (!allowed.includes(h)) return t
        return { ...t, h }
      }),
    )
  }

  const handleMove = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction
    if (targetIdx < 0 || targetIdx >= tiles.length) return
    setTiles((prev) => {
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.splice(targetIdx, 0, moved)
      return next
    })
  }

  const handleResetDefault = () => {
    setTiles(createDefaultHomeTiles())
  }

  const handleSave = async () => {
    if (saving) return
    setSaving(true)
    try {
      const payload: LayoutSettings = { homeTiles: tiles }
      await adminRepo.saveLayoutSettings(payload)
      onLayoutChange(payload)
      await refreshSettings()
      showToast('Home layout saved.', 'success')
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to save layout.').message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const visibleTiles = tiles.filter((t) => t.visible)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="hidden text-xl font-semibold text-ivory md:block">
            Home Screen Layout
          </h2>
          <p className="text-sm text-muted">
            Reorder tiles, toggle visibility, and adjust width or height.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefault}
            className={ADMIN_SECONDARY_BTN_CLASS}
          >
            <RotateCcw size={14} className="text-muted" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className={ADMIN_PRIMARY_BTN_CLASS}
          >
            <Save size={15} />
            <span>{saving ? 'Saving...' : 'Save layout'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_280px]">
        {/* Tile Editor List */}
        <div className={`${ADMIN_CARD_CLASS} divide-y divide-white/10`}>
          {tiles.map((tile, idx) => {
            const meta = HOME_TILE_LABELS[tile.id]
            const constraints = HOME_TILE_CONSTRAINTS[tile.id]
            const wideOnly =
              constraints.allowedWidths.length === 1 &&
              constraints.allowedWidths[0] === 2

            return (
              <div
                key={tile.id}
                className={`space-y-3 p-4 ${tile.visible ? '' : 'opacity-60'}`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-lining flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#0B1026] text-xs font-semibold text-ivory">
                        {idx + 1}
                      </span>
                      <h3 className="text-base font-semibold text-ivory">
                        {meta.label}
                      </h3>
                      {wideOnly && (
                        <span className="rounded-full border border-white/15 bg-[#0B1026] px-2 py-0.5 text-[11px] text-muted">
                          Wide only
                        </span>
                      )}
                      {!tile.visible && (
                        <span className="rounded-full border border-coral/40 bg-coral/12 px-2 py-0.5 text-xs font-medium text-coral">
                          Hidden
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-muted">{meta.description}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleVisible(idx)}
                      aria-pressed={tile.visible}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-sm font-medium transition-colors ${
                        tile.visible
                          ? 'border-teal/45 bg-teal/12 text-teal hover:bg-teal/20'
                          : 'border-white/15 bg-[#0B1026] text-muted hover:text-ivory'
                      }`}
                    >
                      {tile.visible ? <Eye size={15} /> : <EyeOff size={15} />}
                      <span>{tile.visible ? 'Visible' : 'Hidden'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      aria-label={`Move ${meta.label} up`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#0B1026] text-ivory hover:bg-white/10 disabled:opacity-30"
                    >
                      <ArrowUp size={15} />
                    </button>

                    <button
                      type="button"
                      disabled={idx === tiles.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      aria-label={`Move ${meta.label} down`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#0B1026] text-ivory hover:bg-white/10 disabled:opacity-30"
                    >
                      <ArrowDown size={15} />
                    </button>
                  </div>
                </div>

                {/* Size Controls */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-muted">
                      Width:
                    </span>
                    <div className="inline-flex rounded-xl border border-white/12 bg-[#0B1026] p-0.5">
                      {([1, 2] as const).map((wVal) => {
                        const allowed =
                          constraints.allowedWidths.includes(wVal)
                        const active = tile.w === wVal
                        return (
                          <button
                            key={wVal}
                            type="button"
                            disabled={!allowed}
                            onClick={() => handleSetWidth(idx, wVal)}
                            className={`min-h-[38px] rounded-lg px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                              active
                                ? 'bg-cyan text-[#0B1026]'
                                : 'text-muted hover:text-ivory'
                            }`}
                          >
                            {wVal === 1 ? 'Half' : 'Wide'}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-muted">
                      Height:
                    </span>
                    <div className="inline-flex rounded-xl border border-white/12 bg-[#0B1026] p-0.5">
                      {HEIGHT_OPTIONS.map((opt) => {
                        const allowed =
                          constraints.allowedHeights.includes(opt.id)
                        const active = tile.h === opt.id
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={!allowed}
                            onClick={() => handleSetHeight(idx, opt.id)}
                            className={`min-h-[38px] rounded-lg px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                              active
                                ? 'bg-cyan/20 text-cyan'
                                : 'text-muted hover:text-ivory'
                            }`}
                          >
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {/* Live Mini-Preview Grid */}
        <aside className={`${ADMIN_CARD_CLASS} self-start p-4`}>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Home Mini-Preview (390px)
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Half tiles sit side by side when adjacent.
          </p>

          <div className="mt-3 rounded-2xl border border-white/12 bg-[#0B1026] p-3">
            {visibleTiles.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted">
                All tiles hidden.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {visibleTiles.map((tile) => {
                  const meta = HOME_TILE_LABELS[tile.id]
                  const span = tile.w === 2 ? 'col-span-2' : 'col-span-1'
                  const heightCls =
                    tile.id === 'hero'
                      ? tile.h === 's'
                        ? 'h-16'
                        : tile.h === 'l'
                          ? 'h-24'
                          : 'h-20'
                      : PREVIEW_HEIGHT_CLASS[tile.h]

                  return (
                    <div
                      key={tile.id}
                      className={`${span} ${heightCls} flex flex-col justify-between rounded-xl border border-gold/30 bg-[#121A3D] p-2`}
                    >
                      <span className="truncate text-[11px] font-semibold text-ivory">
                        {meta.label}
                      </span>
                      <span className="text-[10px] text-cyan">
                        {tile.w === 1 ? 'Half' : 'Wide'} ·{' '}
                        {tile.h.toUpperCase()}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
