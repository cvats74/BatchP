import { RotateCcw, Save, Search } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import {
  useToast,
  useTripSettingsRefresh,
  type TextOverrides,
} from '../../data'
import { adminRepo } from '../../data/adminRepo'
import { mapRpcError } from '../../lib/errors'
import { TEXT_ENTRIES, TEXT_GROUPS } from '../../lib/texts'
import {
  ADMIN_CARD_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  AdminAccordionRow,
} from './AdminPrimitives'

interface AdminTextTabProps {
  texts: TextOverrides
  onTextsChange: (next: TextOverrides) => void
}

export function AdminTextTab({ texts, onTextsChange }: AdminTextTabProps) {
  const { showToast } = useToast()
  const refreshSettings = useTripSettingsRefresh()

  const [openGroup, setOpenGroup] = useState<string | null>(
    TEXT_GROUPS[0] ?? null,
  )
  const [draft, setDraft] = useState<TextOverrides>(texts)
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)

  const filteredByGroup = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = q
      ? TEXT_ENTRIES.filter(
          (e) =>
            e.label.toLowerCase().includes(q) ||
            e.defaultValue.toLowerCase().includes(q) ||
            e.id.toLowerCase().includes(q) ||
            (draft[e.id] ?? '').toLowerCase().includes(q),
        )
      : TEXT_ENTRIES

    return TEXT_GROUPS.map((group) => ({
      group,
      entries: filtered.filter((e) => e.group === group),
    })).filter((g) => g.entries.length > 0)
  }, [search, draft])

  const overrideCount = useMemo(
    () =>
      TEXT_ENTRIES.filter(
        (e) =>
          typeof draft[e.id] === 'string' &&
          draft[e.id].trim().length > 0 &&
          draft[e.id] !== e.defaultValue,
      ).length,
    [draft],
  )

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return

    const cleaned: TextOverrides = {}
    for (const entry of TEXT_ENTRIES) {
      const val = draft[entry.id]
      if (
        typeof val === 'string' &&
        val.trim().length > 0 &&
        val !== entry.defaultValue
      ) {
        cleaned[entry.id] = val
      }
    }

    setSaving(true)
    try {
      await adminRepo.saveTextOverrides(cleaned)
      setDraft(cleaned)
      onTextsChange(cleaned)
      await refreshSettings()
      showToast('Text overrides saved.', 'success')
    } catch (err) {
      showToast(
        mapRpcError(err, 'Unable to save text overrides.').message,
        'error',
      )
    } finally {
      setSaving(false)
    }
  }

  const handleResetOne = (id: string) => {
    setDraft((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }

  const searching = search.trim().length > 0

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="hidden text-xl font-semibold text-ivory md:block">
            App Copy & Texts
          </h2>
          <p className="text-sm text-muted">
            {TEXT_ENTRIES.length} curated strings · {overrideCount} active{' '}
            {overrideCount === 1 ? 'override' : 'overrides'}.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className={ADMIN_PRIMARY_BTN_CLASS}
        >
          <Save size={15} />
          <span>{saving ? 'Saving...' : 'Save texts'}</span>
        </button>
      </div>

      <label className="relative block">
        <span className="sr-only">Search copy strings</span>
        <Search
          size={16}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
        />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search labels, defaults, or overrides..."
          className={`${ADMIN_INPUT_CLASS} pl-10`}
        />
      </label>

      {filteredByGroup.length === 0 ? (
        <div className={`${ADMIN_CARD_CLASS} p-6 text-center text-sm text-muted`}>
          No copy entries match &ldquo;{search}&rdquo;.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredByGroup.map(({ group, entries }) => {
            const groupOverrides = entries.filter(
              (entry) =>
                typeof draft[entry.id] === 'string' &&
                draft[entry.id].trim().length > 0 &&
                draft[entry.id] !== entry.defaultValue,
            ).length

            return (
              <AdminAccordionRow
                key={group}
                expanded={searching || openGroup === group}
                onToggle={() =>
                  setOpenGroup((prev) => (prev === group ? null : group))
                }
                title={group}
                subtitle={`${entries.length} strings${
                  groupOverrides > 0 ? ` · ${groupOverrides} customized` : ''
                }`}
              >
                <div className="divide-y divide-white/10">
                  {entries.map((entry) => {
                    const currentOverride = draft[entry.id] ?? ''
                    const isModified =
                      currentOverride.trim().length > 0 &&
                      currentOverride !== entry.defaultValue

                    return (
                      <div
                        key={entry.id}
                        className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ivory">
                              {entry.label}
                            </p>
                            <p className="text-xs text-muted">
                              Default: &ldquo;{entry.defaultValue}&rdquo;
                            </p>
                          </div>

                          {isModified && (
                            <button
                              type="button"
                              onClick={() => handleResetOne(entry.id)}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/15 px-3 text-xs font-medium text-muted hover:text-ivory"
                            >
                              <RotateCcw size={12} />
                              <span>Reset</span>
                            </button>
                          )}
                        </div>

                        <input
                          type="text"
                          value={currentOverride}
                          placeholder={entry.defaultValue}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              [entry.id]: e.target.value,
                            }))
                          }
                          className={`min-h-[44px] w-full rounded-xl border px-3.5 text-base text-ivory placeholder:text-muted/45 focus:border-cyan focus:outline-none ${
                            isModified
                              ? 'border-cyan/50 bg-cyan/8'
                              : 'border-white/15 bg-[#0B1026]'
                          }`}
                        />
                      </div>
                    )
                  })}
                </div>
              </AdminAccordionRow>
            )
          })}
        </div>
      )}
    </form>
  )
}
