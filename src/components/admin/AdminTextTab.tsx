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

interface AdminTextTabProps {
  texts: TextOverrides
  onTextsChange: (next: TextOverrides) => void
}

export function AdminTextTab({ texts, onTextsChange }: AdminTextTabProps) {
  const { showToast } = useToast()
  const refreshSettings = useTripSettingsRefresh()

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
      if (typeof val === 'string' && val.trim().length > 0 && val !== entry.defaultValue) {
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

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="font-display text-xl font-semibold text-ivory">
            App Copy & Microcopy
          </h2>
          <p className="text-xs text-muted">
            {TEXT_ENTRIES.length} curated strings · {overrideCount} active{' '}
            {overrideCount === 1 ? 'override' : 'overrides'}. Empty fields fall
            back to defaults.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan/55 bg-cyan/18 px-4 text-xs font-semibold text-ivory hover:bg-cyan/26 disabled:opacity-50"
        >
          <Save size={14} className="text-cyan" />
          <span>{saving ? 'Saving...' : 'Save text overrides'}</span>
        </button>
      </div>

      <label className="relative block">
        <span className="sr-only">Search copy strings</span>
        <Search
          size={15}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
        />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search labels, default text, or overrides..."
          className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg2/80 py-2 pr-3 pl-10 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none md:text-xs"
        />
      </label>

      {filteredByGroup.length === 0 ? (
        <div className="glass-card p-6 text-center text-sm text-muted">
          No copy entries match &ldquo;{search}&rdquo;.
        </div>
      ) : (
        <div className="space-y-5">
          {filteredByGroup.map(({ group, entries }) => (
            <section key={group} className="glass-card space-y-3 p-4 sm:p-5">
              <h3 className="caps-label text-gold">{group}</h3>

              <div className="divide-y divide-white/8">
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
                        <div>
                          <p className="text-xs font-semibold text-ivory">
                            {entry.label}
                          </p>
                          <p className="text-[11px] text-muted">
                            Default: &ldquo;{entry.defaultValue}&rdquo;
                          </p>
                        </div>

                        {isModified && (
                          <button
                            type="button"
                            onClick={() => handleResetOne(entry.id)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-gold/30 bg-white/5 px-2.5 text-[11px] text-gold hover:bg-white/10"
                          >
                            <RotateCcw size={11} />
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
                        className={`min-h-[42px] w-full rounded-xl border px-3 text-base text-ivory placeholder:text-muted/45 focus:border-cyan focus:outline-none md:text-xs ${
                          isModified
                            ? 'border-cyan/50 bg-cyan/8'
                            : 'border-white/15 bg-bg/70'
                        }`}
                      />
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </form>
  )
}
