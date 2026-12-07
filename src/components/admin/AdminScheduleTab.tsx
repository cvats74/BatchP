import { ArrowDown, ArrowUp, Download, Plus, Sparkles } from 'lucide-react'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { useToast } from '../../data'
import {
  adminRepo,
  type AdminScheduleItem,
  type ScheduleWriteInput,
} from '../../data/adminRepo'
import type { AccentToken, ScheduleIcon } from '../../data/types'
import { mapRpcError } from '../../lib/errors'
import {
  ADMIN_CARD_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
  ADMIN_SELECT_CLASS,
  AdminAccordionRow,
  AdminActionBar,
  AdminBottomSheet,
  AdminFloatingAddButton,
} from './AdminPrimitives'
import {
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

function validateScheduleDraft(
  form: ScheduleFormState,
): { error: string } | { error: null; startIso: string; endIso: string | null } {
  if (!form.title.trim()) {
    return { error: 'Title is required.' }
  }
  const startIso = istLocalInputToIso(form.startLocal)
  if (!startIso || Number.isNaN(new Date(startIso).getTime())) {
    return { error: 'Enter a valid start date and time.' }
  }
  const endIso = istLocalInputToIso(form.endLocal)
  if (endIso) {
    const endMs = new Date(endIso).getTime()
    const startMs = new Date(startIso).getTime()
    if (Number.isNaN(endMs)) {
      return { error: 'Enter a valid end date and time.' }
    }
    if (endMs < startMs) {
      return { error: 'End time cannot be earlier than start time.' }
    }
  }
  return { error: null, startIso, endIso }
}

export function AdminScheduleTab({
  items,
  onItemsChange,
  onRequestDeleteItem,
}: AdminScheduleTabProps) {
  const { showToast } = useToast()

  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<ScheduleFormState>(() =>
    makeDefaultForm(1),
  )
  const [editError, setEditError] = useState<string | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  const [addOpen, setAddOpen] = useState(false)
  const [addForm, setAddForm] = useState<ScheduleFormState>(() =>
    makeDefaultForm(1),
  )
  const [addError, setAddError] = useState<string | null>(null)
  const [savingAdd, setSavingAdd] = useState(false)

  const [loadingDefaults, setLoadingDefaults] = useState(false)
  const [reorderingId, setReorderingId] = useState<string | null>(null)
  const addTitleRef = useRef<HTMLInputElement | null>(null)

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

  const handleToggleRow = (item: AdminScheduleItem) => {
    if (expandedId === item.id) {
      setExpandedId(null)
      setEditError(null)
      return
    }
    setExpandedId(item.id)
    setEditError(null)
    setEditDraft({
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
  }

  const handleSaveEdit = async (item: AdminScheduleItem) => {
    if (savingEdit) return
    const check = validateScheduleDraft(editDraft)
    if (check.error !== null) {
      setEditError(check.error)
      return
    }
    setEditError(null)
    setSavingEdit(true)
    try {
      const payload: Partial<ScheduleWriteInput> = {
        day: editDraft.day,
        title: editDraft.title,
        subtitle: editDraft.subtitle,
        startIso: check.startIso,
        endIso: check.endIso,
        location: editDraft.location,
        dressCode: editDraft.dressCode,
        icon: editDraft.icon,
        accent: editDraft.accent,
        highlight: editDraft.highlight,
        sortOrder: item.sortOrder,
      }
      const updated = await adminRepo.updateScheduleItem(item.id, payload)
      onItemsChange(
        sortScheduleItems(
          items.map((i) => (i.id === updated.id ? updated : i)),
        ),
      )
      showToast(`Updated "${updated.title}".`, 'success')
      setExpandedId(null)
    } catch (err) {
      const msg = mapRpcError(err, 'Unable to update schedule item.').message
      setEditError(msg)
      showToast(msg, 'error')
    } finally {
      setSavingEdit(false)
    }
  }

  const openAdd = (day: 1 | 2 | 3 = 1) => {
    setAddForm(makeDefaultForm(day))
    setAddError(null)
    setAddOpen(true)
    window.requestAnimationFrame(() => addTitleRef.current?.focus())
  }

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (savingAdd) return
    const check = validateScheduleDraft(addForm)
    if (check.error !== null) {
      setAddError(check.error)
      return
    }
    setAddError(null)
    setSavingAdd(true)
    try {
      const dayMaxOrder = byDay[addForm.day].reduce(
        (max, item) => Math.max(max, item.sortOrder),
        0,
      )
      const created = await adminRepo.addScheduleItem({
        day: addForm.day,
        title: addForm.title,
        subtitle: addForm.subtitle,
        startIso: check.startIso,
        endIso: check.endIso,
        location: addForm.location,
        dressCode: addForm.dressCode,
        icon: addForm.icon,
        accent: addForm.accent,
        highlight: addForm.highlight,
        sortOrder: dayMaxOrder + 1,
      })
      onItemsChange(sortScheduleItems([...items, created]))
      showToast(`Added "${created.title}" to Day ${created.day}.`, 'success')
      setAddOpen(false)
    } catch (err) {
      const msg = mapRpcError(err, 'Unable to add schedule item.').message
      setAddError(msg)
      showToast(msg, 'error')
    } finally {
      setSavingAdd(false)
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
      await adminRepo.reorderScheduleDay(dayList.map((item) => item.id))
      const updatedOrderMap = new Map<string, number>()
      dayList.forEach((item, idx) => updatedOrderMap.set(item.id, idx + 1))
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

  const renderFormFields = (
    form: ScheduleFormState,
    setForm: (next: ScheduleFormState) => void,
    firstRef?: React.RefObject<HTMLInputElement | null>,
  ) => (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block space-y-1 sm:col-span-2">
          <span className="text-xs font-medium text-muted">Title *</span>
          <input
            ref={firstRef}
            type="text"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="e.g. NEON NIGHT"
            className={ADMIN_INPUT_CLASS}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted">Day *</span>
          <select
            value={form.day}
            onChange={(e) =>
              setForm({ ...form, day: Number(e.target.value) as 1 | 2 | 3 })
            }
            className={ADMIN_SELECT_CLASS}
          >
            <option value={1}>Day 1</option>
            <option value={2}>Day 2</option>
            <option value={3}>Day 3</option>
          </select>
        </label>

        <label className="block space-y-1 sm:col-span-2 lg:col-span-3">
          <span className="text-xs font-medium text-muted">Subtitle</span>
          <input
            type="text"
            value={form.subtitle}
            onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
            placeholder="Short description"
            className={ADMIN_INPUT_CLASS}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted">Start (IST) *</span>
          <input
            type="datetime-local"
            value={form.startLocal}
            onChange={(e) => setForm({ ...form, startLocal: e.target.value })}
            className={ADMIN_INPUT_CLASS}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted">
            End (IST, optional)
          </span>
          <input
            type="datetime-local"
            value={form.endLocal}
            onChange={(e) => setForm({ ...form, endLocal: e.target.value })}
            className={ADMIN_INPUT_CLASS}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted">Location</span>
          <input
            type="text"
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            placeholder="e.g. Villa Courtyard"
            className={ADMIN_INPUT_CLASS}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted">Dress code</span>
          <input
            type="text"
            value={form.dressCode}
            onChange={(e) => setForm({ ...form, dressCode: e.target.value })}
            placeholder="Optional"
            className={ADMIN_INPUT_CLASS}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted">Icon</span>
          <select
            value={form.icon}
            onChange={(e) =>
              setForm({ ...form, icon: e.target.value as ScheduleIcon | '' })
            }
            className={ADMIN_SELECT_CLASS}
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
          <span className="text-xs font-medium text-muted">Accent</span>
          <select
            value={form.accent}
            onChange={(e) =>
              setForm({ ...form, accent: e.target.value as AccentToken })
            }
            className={ADMIN_SELECT_CLASS}
          >
            {ACCENT_OPTIONS.map((accent) => (
              <option key={accent} value={accent}>
                {accent}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-ivory">
        <input
          type="checkbox"
          checked={form.highlight}
          onChange={(e) => setForm({ ...form, highlight: e.target.checked })}
          className="h-4 w-4 accent-[#22D3EE]"
        />
        <span>Highlight event (Neon Night treatment)</span>
      </label>
    </div>
  )

  return (
    <div className="space-y-4 pb-20 md:pb-4">
      <div className="hidden items-center justify-between gap-3 md:flex">
        <div>
          <h2 className="text-xl font-semibold text-ivory">Schedule</h2>
          <p className="text-sm text-muted">
            {items.length} {items.length === 1 ? 'item' : 'items'} across 3 days
            · times in IST (+05:30).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {items.length === 0 && (
            <button
              type="button"
              disabled={loadingDefaults}
              onClick={() => void handleLoadDefaults()}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              <Download size={15} className="text-cyan" />
              <span>
                {loadingDefaults ? 'Loading...' : 'Load defaults from trip.ts'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openAdd(1)}
            className={ADMIN_PRIMARY_BTN_CLASS}
          >
            <Plus size={16} />
            <span>Add item</span>
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className={`${ADMIN_CARD_CLASS} space-y-3 p-6 text-center`}>
          <p className="text-sm text-muted">No schedule items yet.</p>
          <button
            type="button"
            disabled={loadingDefaults}
            onClick={() => void handleLoadDefaults()}
            className={ADMIN_SECONDARY_BTN_CLASS}
          >
            <Download size={15} className="text-cyan" />
            <span>
              {loadingDefaults
                ? 'Loading defaults...'
                : 'Load defaults from trip.ts'}
            </span>
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {DAYS.map((day) => {
            const list = byDay[day]
            return (
              <section key={day} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold tracking-wider uppercase text-cyan">
                    Day {day} ({list.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => openAdd(day)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-3 text-xs font-medium text-ivory hover:bg-white/[0.08]"
                  >
                    <Plus size={13} className="text-cyan" />
                    <span>Day {day}</span>
                  </button>
                </div>

                {list.length === 0 ? (
                  <div className={`${ADMIN_CARD_CLASS} p-4 text-sm text-muted`}>
                    No items for Day {day}.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {list.map((item, idx) => {
                      const expanded = expandedId === item.id
                      const reordering = reorderingId === item.id

                      return (
                        <AdminAccordionRow
                          key={item.id}
                          expanded={expanded}
                          onToggle={() => handleToggleRow(item)}
                          title={item.title}
                          subtitle={`${formatIstDateTime(item.startIso)}${
                            item.location ? ` · ${item.location}` : ''
                          }`}
                          badge={
                            item.highlight ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-cyan/40 bg-cyan/12 px-2 py-0.5 text-xs font-medium text-cyan">
                                <Sparkles size={11} />
                                Highlight
                              </span>
                            ) : undefined
                          }
                        >
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B1026] px-3 py-2">
                            <span className="text-xs font-medium text-muted">
                              Position {idx + 1} of {list.length}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={idx === 0 || reordering}
                                onClick={() => void handleMove(day, idx, -1)}
                                aria-label={`Move ${item.title} up`}
                                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#11162B] text-ivory hover:bg-white/10 disabled:opacity-35"
                              >
                                <ArrowUp size={15} />
                              </button>
                              <button
                                type="button"
                                disabled={idx === list.length - 1 || reordering}
                                onClick={() => void handleMove(day, idx, 1)}
                                aria-label={`Move ${item.title} down`}
                                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#11162B] text-ivory hover:bg-white/10 disabled:opacity-35"
                              >
                                <ArrowDown size={15} />
                              </button>
                            </div>
                          </div>

                          {renderFormFields(editDraft, (next) => {
                            setEditDraft(next)
                            if (editError) setEditError(null)
                          })}

                          {editError && (
                            <p role="alert" className="text-sm text-coral">
                              {editError}
                            </p>
                          )}

                          <AdminActionBar
                            saving={savingEdit}
                            onSave={() => void handleSaveEdit(item)}
                            onCancel={() => {
                              setExpandedId(null)
                              setEditError(null)
                            }}
                            onDelete={() => onRequestDeleteItem(item)}
                          />
                        </AdminAccordionRow>
                      )
                    })}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      )}

      <AdminFloatingAddButton
        label="Add schedule item"
        onClick={() => openAdd(1)}
      />

      <AdminBottomSheet
        open={addOpen}
        title="Add schedule item"
        subtitle="New Event"
        busy={savingAdd}
        onClose={() => {
          if (!savingAdd) setAddOpen(false)
        }}
      >
        <form
          noValidate
          onSubmit={(e) => void handleAddSubmit(e)}
          className="space-y-4"
        >
          {renderFormFields(
            addForm,
            (next) => {
              setAddForm(next)
              if (addError) setAddError(null)
            },
            addTitleRef,
          )}

          {addError && (
            <p role="alert" className="text-sm text-coral">
              {addError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={savingAdd}
              onClick={() => setAddOpen(false)}
              className={ADMIN_SECONDARY_BTN_CLASS}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingAdd}
              className={ADMIN_PRIMARY_BTN_CLASS}
            >
              {savingAdd ? 'Adding...' : 'Add item'}
            </button>
          </div>
        </form>
      </AdminBottomSheet>
    </div>
  )
}
