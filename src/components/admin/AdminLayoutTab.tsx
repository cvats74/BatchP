import { ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw, Save } from 'lucide-react'
import { useState } from 'react'
import {
  useToast,
  useTripSettingsRefresh,
  type HomeTileConfig,
  type LayoutSettings,
} from '../../data'
import { adminRepo } from '../../data/adminRepo'
import { mapRpcError } from '../../lib/errors'
import { DEFAULT_LAYOUT, HOME_TILE_LABELS } from '../../lib/siteConfig'

interface AdminLayoutTabProps {
  layout: LayoutSettings
  onLayoutChange: (next: LayoutSettings) => void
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
    setTiles(DEFAULT_LAYOUT.homeTiles.map((t) => ({ ...t })))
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="font-display text-xl font-semibold text-ivory">
            Home Screen Layout
          </h2>
          <p className="text-xs text-muted">
            Show, hide, or reorder Home bento tiles. Guests see updates on
            refresh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-gold/30 bg-white/5 px-3.5 text-xs font-medium text-ivory hover:bg-white/10"
          >
            <RotateCcw size={13} className="text-gold" />
            <span>Reset default</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan/55 bg-cyan/18 px-4 text-xs font-semibold text-ivory hover:bg-cyan/26 disabled:opacity-50"
          >
            <Save size={14} className="text-cyan" />
            <span>{saving ? 'Saving...' : 'Save layout'}</span>
          </button>
        </div>
      </div>

      <div className="glass-card divide-y divide-white/8">
        {tiles.map((tile, idx) => {
          const meta = HOME_TILE_LABELS[tile.id]
          return (
            <div
              key={tile.id}
              className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                tile.visible ? '' : 'opacity-60'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="tabular-lining flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-gold/30 bg-bg2 text-[11px] font-semibold text-gold">
                    {idx + 1}
                  </span>
                  <h3 className="font-display text-base font-semibold text-ivory">
                    {meta.label}
                  </h3>
                  {!tile.visible && (
                    <span className="rounded-full border border-coral/40 bg-coral/12 px-2 py-0.5 text-[10px] font-medium text-coral">
                      Hidden
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted">{meta.description}</p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleVisible(idx)}
                  aria-pressed={tile.visible}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                    tile.visible
                      ? 'border-teal/45 bg-teal/12 text-teal hover:bg-teal/20'
                      : 'border-white/20 bg-white/5 text-muted hover:text-ivory'
                  }`}
                >
                  {tile.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                  <span>{tile.visible ? 'Visible' : 'Hidden'}</span>
                </button>

                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, -1)}
                  aria-label={`Move ${meta.label} up`}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-gold/25 bg-white/5 text-muted hover:text-ivory disabled:opacity-30"
                >
                  <ArrowUp size={14} />
                </button>

                <button
                  type="button"
                  disabled={idx === tiles.length - 1}
                  onClick={() => handleMove(idx, 1)}
                  aria-label={`Move ${meta.label} down`}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-gold/25 bg-white/5 text-muted hover:text-ivory disabled:opacity-30"
                >
                  <ArrowDown size={14} />
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
