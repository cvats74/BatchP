import {
  ArrowDown,
  ArrowUp,
  Download,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useToast } from '../../data'
import {
  adminRepo,
  type AdminScheduleItem,
  type ScheduleWriteInput,
} from '../../data/adminRepo'
import type { AccentToken, ScheduleIcon } from '../../data/types'
import { mapRpcError } from '../../lib/errors'
import {
  ACCENT_DOT_CLASS,
  ACCENT_OPTIONS,
  SCHEDULE_ICON_OPTIONS,
  formatIstDateTime,
  isoToIstLocalInput,
  istLocalInputToIso,
} from './adminUtils'

interface AdminScheduleTabProps {
  items: AdminScheduleItem[]
  onItemsChange: (next: AdminScheduleItem[]) => void
  onRequestDeleteItem: (item: AdminScheduleItem) => void
}

const DAYS: Array<1 | 2 | 3> = [1, 2, 3]

const DAY_DEFAULT_START: Record<1 | 2 | 3, string> = {
  1: '2026-12-11T10:00:00+05:30',
  2: '2026-12-12T09:00:00+05:30',
  3: '2026-12-13T08:00:00+05:30',
}

interface ScheduleFormState {
  day: 1 | 2 | 3
  title: string
  subtitle: string
  startLocal: string
  endLocal: string
  location: string
  dressCode: string
  icon: ScheduleIcon | ''
  accent: AccentToken
  highlight: boolean
}

function makeDefaultForm(day: 1 | 2 | 3 = 1): ScheduleFormState {
  return {
    day,
    title: '',
    subtitle: '',
    startLocal: isoToIstLocalInput(DAY_DEFAULT_START[day]),
    endLocal: '',
    location: '',
    dressCode: '',
    icon: 'compass',
    accent: 'cyan',
    highlight: false,
  }
}

function sortScheduleItems(list: AdminScheduleItem[]): AdminScheduleItem[] {
  return [...list].sort((a, b) => {
    if (a.day !== b.day) return a.day - b.day
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder
    return a.startIso.localeCompare(b.startIso)
  })
}

export function AdminScheduleTab({
  items,
  onItemsChange,
  onRequestDeleteItem,
}: AdminScheduleTabProps) {
  const { showToast } = useToast()

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<ScheduleFormState>(() => makeDefaultForm(1))
  const [saving, setSaving] = useState(false)
  const [loadingDefaults, setLoadingDefaults] = useState(false)
  const [reorderingId, setReorderingId] = useState<string | null>(null)

  const byDay = useMemo(() => {
    const grouped: Record<1 | 2 | 3, AdminScheduleItem[]> = {
      1: [],
      2: [],
      3: [],
    }
    for (const item of sortScheduleItems(items)) {
      grouped[item.day].push(item)
    }
    return grouped
  }, [items])

  const openAdd = (day: 1 | 2 | 3 = 1) => {
    setEditingId(null)
    setForm(makeDefaultForm(day))
    setFormOpen(true)
  }

  const openEdit = (item: AdminScheduleItem) => {
    setEditingId(item.id)
    setForm({
      day: item.day,
      title: item.title,
      subtitle: item.subtitle,
      startLocal: isoToIstLocalInput(item.startIso),
      endLocal: isoToIstLocalInput(item.endIso),
      location: item.location,
      dressCode: item.dressCode,
      icon: item.icon,
      accent: item.accent,
      highlight: item.highlight,
    })
    setFormOpen(true)
  }

  const closeForm = () => {
    if (saving) return
    setFormOpen(false)
    setEditingId(null)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving || !form.title.trim()) return

    const startIso = istLocalInputToIso(form.startLocal)
    if (!startIso) {
      showToast('Start time is required.', 'error')
      return
    }
    const endIso = istLocalInputToIso(form.endLocal)

    setSaving(true)
    try {
      if (editingId) {
        const existing = items.find((i) => i.id === editingId)
        const payload: Partial<ScheduleWriteInput> = {
          day: form.day,
          title: form.title,
          subtitle: form.subtitle,
          startIso,
          endIso,
          location: form.location,
          dressCode: form.dressCode,
          icon: form.icon,
          accent: form.accent,
          highlight: form.highlight,
          sortOrder: existing?.sortOrder ?? 1,
        }
        const updated = await adminRepo.updateScheduleItem(editingId, payload)
        onItemsChange(
          sortScheduleItems(
            items.map((i) => (i.id === updated.id ? updated : i)),
          ),
        )
        showToast(`Updated "${updated.title}".`, 'success')
      } else {
        const dayMaxOrder = byDay[form.day].reduce(
          (max, item) => Math.max(max, item.sortOrder),
          0,
        )
        const created = await adminRepo.addScheduleItem({
          day: form.day,
          title: form.title,
          subtitle: form.subtitle,
          startIso,
          endIso,
          location: form.location,
          dressCode: form.dressCode,
          icon: form.icon,
          accent: form.accent,
          highlight: form.highlight,
          sortOrder: dayMaxOrder + 1,
        })
        onItemsChange(sortScheduleItems([...items, created]))
        showToast(`Added "${created.title}" to Day ${created.day}.`, 'success')
      }
      setFormOpen(false)
      setEditingId(null)
    } catch (err) {
      showToast(
        mapRpcError(err, 'Unable to save schedule item.').message,
        'error',
      )
    } finally {
      setSaving(false)
    }
  }

  const handleMove = async (
    day: 1 | 2 | 3,
    index: number,
    direction: -1 | 1,
  ) => {
    if (reorderingId) return
    const dayList = [...byDay[day]]
    const targetIdx = index + direction
    if (targetIdx < 0 || targetIdx >= dayList.length) return

    const movedItem = dayList[index]
    dayList.splice(index, 1)
    dayList.splice(targetIdx, 0, movedItem)

    setReorderingId(movedItem.id)
    try {
      const orderedIds = dayList.map((item) => item.id)
      await adminRepo.reorderScheduleDay(orderedIds)

      const updatedOrderMap = new Map<string, number>()
      dayList.forEach((item, idx) => {
        updatedOrderMap.set(item.id, idx + 1)
      })
      onItemsChange(
        sortScheduleItems(
          items.map((item) =>
            updatedOrderMap.has(item.id)
              ? { ...item, sortOrder: updatedOrderMap.get(item.id)! }
              : item,
          ),
        ),
      )
      showToast(`Moved "${movedItem.title}".`, 'success')
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to reorder item.').message, 'error')
    } finally {
      setReorderingId(null)
    }
  }

  const handleLoadDefaults = async () => {
    if (loadingDefaults || items.length > 0) return
    setLoadingDefaults(true)
    try {
      const inserted = await adminRepo.loadDefaultSchedule()
      onItemsChange(sortScheduleItems(inserted))
      showToast(`Loaded ${inserted.length} default schedule items.`, 'success')
    } catch (err) {
      showToast(
        mapRpcError(err, 'Unable to load default schedule.').message,
        'error',
      )
    } finally {
      setLoadingDefaults(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="font-display text-xl font-semibold text-ivory">
            Weekend Schedule
          </h2>
          <p className="text-xs text-muted">
            {items.length} {items.length === 1 ? 'item' : 'items'} across 3 days
            · times in IST (+05:30).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {items.length === 0 && (
            <button
              type="button"
              disabled={loadingDefaults}
              onClick={() => void handleLoadDefaults()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-gold/45 bg-gold/15 px-3.5 text-xs font-semibold text-ivory hover:bg-gold/22 disabled:opacity-50"
            >
              <Download size={14} className="text-gold" />
              <span>
                {loadingDefaults
                  ? 'Loading defaults...'
                  : 'Load defaults from trip.ts'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openAdd(1)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan/50 bg-cyan/15 px-3.5 text-xs font-semibold text-ivory hover:bg-cyan/22"
          >
            <Plus size={15} className="text-cyan" />
            <span>Add item</span>
          </button>
        </div>
      </div>

      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="glass-card space-y-4 p-4 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-ivory">
              {editingId ? 'Edit schedule item' : 'Add schedule item'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Close schedule form"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/25 bg-white/5 text-muted hover:text-ivory"
            >
              <X size={15} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block space-y-1">
              <span className="caps-label text-muted">Day *</span>
              <select
                value={form.day}
                onChange={(e) =>
                  setForm({
                    ...form,
                    day: Number(e.target.value) as 1 | 2 | 3,
                  })
                }
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg2 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
              >
                <option value={1}>Day 1</option>
                <option value={2}>Day 2</option>
                <option value={3}>Day 3</option>
              </select>
            </label>

            <label className="block space-y-1 sm:col-span-2">
              <span className="caps-label text-muted">Title *</span>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. NEON NIGHT"
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1 sm:col-span-2 lg:col-span-3">
              <span className="caps-label text-muted">Subtitle</span>
              <input
                type="text"
                value={form.subtitle}
                onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                placeholder="Short description for the card"
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Start (IST) *</span>
              <input
                type="datetime-local"
                required
                value={form.startLocal}
                onChange={(e) =>
                  setForm({ ...form, startLocal: e.target.value })
                }
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">End (IST, optional)</span>
              <input
                type="datetime-local"
                value={form.endLocal}
                onChange={(e) => setForm({ ...form, endLocal: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Location</span>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="e.g. Villa Courtyard"
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Dress code</span>
              <input
                type="text"
                value={form.dressCode}
                onChange={(e) =>
                  setForm({ ...form, dressCode: e.target.value })
                }
                placeholder="Optional"
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Icon</span>
              <select
                value={form.icon}
                onChange={(e) =>
                  setForm({ ...form, icon: e.target.value as ScheduleIcon | '' })
                }
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg2 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
              >
                <option value="">None (default)</option>
                {SCHEDULE_ICON_OPTIONS.map((icon) => (
                  <option key={icon} value={icon}>
                    {icon}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Accent</span>
              <select
                value={form.accent}
                onChange={(e) =>
                  setForm({ ...form, accent: e.target.value as AccentToken })
                }
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg2 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
              >
                {ACCENT_OPTIONS.map((accent) => (
                  <option key={accent} value={accent}>
                    {accent}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2.5 text-xs text-ivory">
            <input
              type="checkbox"
              checked={form.highlight}
              onChange={(e) =>
                setForm({ ...form, highlight: e.target.checked })
              }
              className="h-4 w-4 accent-[#FF2E93]"
            />
            <span>Highlight event (Neon Night treatment)</span>
          </label>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={closeForm}
              disabled={saving}
              className="min-h-[44px] rounded-xl border border-gold/30 bg-white/5 px-4 text-xs font-medium text-muted hover:text-ivory"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !form.title.trim()}
              className="min-h-[44px] rounded-xl border border-cyan/55 bg-cyan/20 px-4 text-xs font-semibold text-ivory hover:bg-cyan/28 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingId ? 'Save changes' : 'Add item'}
            </button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <div className="glass-card space-y-3 p-6 text-center">
          <p className="text-sm text-muted">
            The <code>schedule_items</code> table is currently empty.
          </p>
          <p className="text-xs text-muted">
            Load the Bhimtal defaults from <code>trip.ts</code> or add items
            manually.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {DAYS.map((day) => {
            const list = byDay[day]
            return (
              <section key={day} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="caps-label text-gold">
                    Day {day} ({list.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => openAdd(day)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-gold/30 bg-white/5 px-2.5 text-[11px] font-medium text-cyan hover:bg-white/10"
                  >
                    <Plus size={12} />
                    <span>Add to Day {day}</span>
                  </button>
                </div>

                {list.length === 0 ? (
                  <div className="glass-card p-4 text-xs text-muted">
                    No items for Day {day}.
                  </div>
                ) : (
                  <div className="glass-card divide-y divide-white/8">
                    {list.map((item, idx) => {
                      const busy = reorderingId === item.id
                      return (
                        <div
                          key={item.id}
                          className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`h-2 w-2 rounded-full ${ACCENT_DOT_CLASS[item.accent]}`}
                              />
                              <span className="tabular-lining text-xs font-medium text-cyan">
                                {formatIstDateTime(item.startIso)}
                                {item.endIso
                                  ? ` → ${formatIstDateTime(item.endIso)}`
                                  : ''}
                              </span>
                              {item.highlight && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-magenta/50 bg-magenta/15 px-2 py-0.5 text-[10px] font-medium text-ivory">
                                  <Sparkles size={10} className="text-magenta" />
                                  Highlight
                                </span>
                              )}
                              {item.icon && (
                                <span className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] text-muted">
                                  {item.icon}
                                </span>
                              )}
                            </div>

                            <p className="font-display text-base font-semibold text-ivory">
                              {item.title}
                            </p>

                            {item.subtitle && (
                              <p className="text-xs text-muted">
                                {item.subtitle}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-ivory/80">
                              {item.location && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin size={11} className="text-cyan" />
                                  {item.location}
                                </span>
                              )}
                              {item.dressCode && (
                                <span className="rounded-full border border-magenta/40 bg-magenta/10 px-2 py-0.5 text-[10px]">
                                  {item.dressCode}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              disabled={idx === 0 || busy}
                              onClick={() => void handleMove(day, idx, -1)}
                              aria-label={`Move ${item.title} up`}
                              className="flex h-10 w-10 items-center justify-center rounded-lg border border-gold/25 bg-white/5 text-muted hover:text-ivory disabled:opacity-30"
                            >
                              <ArrowUp size={14} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === list.length - 1 || busy}
                              onClick={() => void handleMove(day, idx, 1)}
                              aria-label={`Move ${item.title} down`}
                              className="flex h-10 w-10 items-center justify-center rounded-lg border border-gold/25 bg-white/5 text-muted hover:text-ivory disabled:opacity-30"
                            >
                              <ArrowDown size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              aria-label={`Edit ${item.title}`}
                              className="flex h-10 w-10 items-center justify-center rounded-lg border border-gold/25 bg-white/5 text-muted hover:text-ivory"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDeleteItem(item)}
                              aria-label={`Delete ${item.title}`}
                              className="flex h-10 w-10 items-center justify-center rounded-lg border border-coral/35 bg-coral/12 text-coral hover:bg-coral/22"
                            >
                              <Trash2 size={14} />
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
      )}
    </div>
  )
}
