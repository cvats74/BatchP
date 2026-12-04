import {
  BarChart3,
  Clock3,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useToast } from '../../data'
import { adminRepo, type AdminPoll } from '../../data/adminRepo'
import { mapRpcError } from '../../lib/errors'
import {
  formatIstDateTime,
  isoToIstLocalInput,
  istLocalInputToIso,
} from './adminUtils'

interface AdminPollsTabProps {
  polls: AdminPoll[]
  onPollsChange: (next: AdminPoll[]) => void
  onRequestDeletePoll: (poll: AdminPoll) => void
}

const MIN_OPTIONS = 2
const MAX_OPTIONS = 6

export function AdminPollsTab({
  polls,
  onPollsChange,
  onRequestDeletePoll,
}: AdminPollsTabProps) {
  const { showToast } = useToast()

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [question, setQuestion] = useState('')
  const [closesAtLocal, setClosesAtLocal] = useState('')
  const [options, setOptions] = useState<string[]>(['', ''])
  const [saving, setSaving] = useState(false)
  const [busyPollId, setBusyPollId] = useState<string | null>(null)

  const openCreate = () => {
    setEditingId(null)
    setQuestion('')
    setClosesAtLocal('')
    setOptions(['', ''])
    setFormOpen(true)
  }

  const openEdit = (poll: AdminPoll) => {
    if (poll.totalVotes > 0) {
      showToast(
        'Cannot edit question or options once votes have been cast.',
        'info',
      )
      return
    }
    setEditingId(poll.id)
    setQuestion(poll.question)
    setClosesAtLocal(isoToIstLocalInput(poll.closesAtIso))
    const labels = poll.options.map((o) => o.label)
    while (labels.length < MIN_OPTIONS) labels.push('')
    setOptions(labels.slice(0, MAX_OPTIONS))
    setFormOpen(true)
  }

  const closeForm = () => {
    if (saving) return
    setFormOpen(false)
    setEditingId(null)
  }

  const handleOptionChange = (idx: number, val: string) => {
    setOptions((prev) => prev.map((item, i) => (i === idx ? val : item)))
  }

  const addOptionSlot = () => {
    if (options.length >= MAX_OPTIONS) return
    setOptions((prev) => [...prev, ''])
  }

  const removeOptionSlot = (idx: number) => {
    if (options.length <= MIN_OPTIONS) return
    setOptions((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    const trimmedQuestion = question.trim()
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean)

    if (!trimmedQuestion) {
      showToast('Enter a poll question.', 'error')
      return
    }
    if (cleanOptions.length < MIN_OPTIONS || cleanOptions.length > MAX_OPTIONS) {
      showToast('Enter between 2 and 6 non-empty options.', 'error')
      return
    }

    const closesAtIso = istLocalInputToIso(closesAtLocal)

    setSaving(true)
    try {
      if (editingId) {
        const updated = await adminRepo.updatePoll(editingId, {
          question: trimmedQuestion,
          options: cleanOptions,
          closesAtIso,
        })
        onPollsChange(polls.map((p) => (p.id === updated.id ? updated : p)))
        showToast('Poll updated.', 'success')
      } else {
        const created = await adminRepo.createPoll({
          question: trimmedQuestion,
          options: cleanOptions,
          closesAtIso,
        })
        onPollsChange([created, ...polls])
        showToast('Poll created.', 'success')
      }
      setFormOpen(false)
      setEditingId(null)
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to save poll.').message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleOpen = async (poll: AdminPoll) => {
    if (busyPollId) return
    const nextOpen = !poll.isOpen
    setBusyPollId(poll.id)
    try {
      await adminRepo.setPollOpen(poll.id, nextOpen)
      onPollsChange(
        polls.map((p) => (p.id === poll.id ? { ...p, isOpen: nextOpen } : p)),
      )
      showToast(nextOpen ? 'Poll reopened.' : 'Poll closed.', 'success')
    } catch (err) {
      showToast(
        mapRpcError(err, 'Unable to change poll status.').message,
        'error',
      )
    } finally {
      setBusyPollId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="font-display text-xl font-semibold text-ivory">
            Crew Polls
          </h2>
          <p className="text-xs text-muted">
            {polls.length} {polls.length === 1 ? 'poll' : 'polls'} · live vote
            tallies from poll_results.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan/50 bg-cyan/15 px-3.5 text-xs font-semibold text-ivory hover:bg-cyan/22"
        >
          <Plus size={15} className="text-cyan" />
          <span>New poll</span>
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="glass-card space-y-4 p-4 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-ivory">
              {editingId ? 'Edit poll (no votes yet)' : 'Create poll'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Close poll form"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/25 bg-white/5 text-muted hover:text-ivory"
            >
              <X size={15} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1 sm:col-span-2">
              <span className="caps-label text-muted">Question *</span>
              <input
                type="text"
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g. Saturday afternoon boat or chill?"
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1 sm:col-span-2">
              <span className="caps-label text-muted">
                Close time (IST +05:30, optional)
              </span>
              <input
                type="datetime-local"
                value={closesAtLocal}
                onChange={(e) => setClosesAtLocal(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory focus:border-cyan focus:outline-none sm:max-w-xs"
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="caps-label text-muted">
                Options ({options.length}/{MAX_OPTIONS})
              </span>
              {options.length < MAX_OPTIONS && (
                <button
                  type="button"
                  onClick={addOptionSlot}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-gold/30 bg-white/5 px-2.5 text-xs text-cyan hover:bg-white/10"
                >
                  <Plus size={13} />
                  <span>Add option</span>
                </button>
              )}
            </div>

            <div className="space-y-2">
              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    required={idx < MIN_OPTIONS}
                    value={opt}
                    onChange={(e) => handleOptionChange(idx, e.target.value)}
                    placeholder={`Option ${idx + 1}`}
                    className="min-h-[44px] flex-1 rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
                  />
                  {options.length > MIN_OPTIONS && (
                    <button
                      type="button"
                      onClick={() => removeOptionSlot(idx)}
                      aria-label={`Remove option ${idx + 1}`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-coral/35 bg-coral/10 text-coral hover:bg-coral/20"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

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
              disabled={saving}
              className="min-h-[44px] rounded-xl border border-cyan/55 bg-cyan/20 px-4 text-xs font-semibold text-ivory hover:bg-cyan/28 disabled:opacity-50"
            >
              {saving
                ? 'Saving...'
                : editingId
                  ? 'Save poll'
                  : 'Create poll'}
            </button>
          </div>
        </form>
      )}

      {polls.length === 0 ? (
        <div className="glass-card p-6 text-center text-sm text-muted">
          No polls yet. Create one to ask the crew.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {polls.map((poll) => {
            const busy = busyPollId === poll.id
            const canEdit = poll.totalVotes === 0
            return (
              <article key={poll.id} className="glass-card space-y-3 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                          poll.isOpen
                            ? 'border-teal/50 bg-teal/15 text-teal'
                            : 'border-coral/50 bg-coral/15 text-coral'
                        }`}
                      >
                        {poll.isOpen ? 'Open' : 'Closed'}
                      </span>
                      <span className="tabular-lining inline-flex items-center gap-1 text-xs text-muted">
                        <BarChart3 size={12} className="text-cyan" />
                        {poll.totalVotes}{' '}
                        {poll.totalVotes === 1 ? 'vote' : 'votes'}
                      </span>
                      {poll.closesAtIso && (
                        <span className="tabular-lining inline-flex items-center gap-1 text-xs text-muted">
                          <Clock3 size={12} className="text-gold" />
                          Closes {formatIstDateTime(poll.closesAtIso)} IST
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 font-display text-lg font-semibold text-ivory">
                      {poll.question}
                    </h3>
                  </div>
                </div>

                <div className="space-y-2">
                  {poll.options.map((opt) => {
                    const pct =
                      poll.totalVotes > 0
                        ? Math.round((opt.votes / poll.totalVotes) * 100)
                        : 0
                    return (
                      <div
                        key={opt.id}
                        className="relative overflow-hidden rounded-xl border border-white/12 bg-bg/65 px-3 py-2"
                      >
                        <div
                          aria-hidden="true"
                          style={{ width: `${pct}%` }}
                          className="pointer-events-none absolute inset-y-0 left-0 bg-cyan/16"
                        />
                        <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-ivory">
                            {opt.label}
                          </span>
                          <span className="tabular-lining shrink-0 text-muted">
                            <span className="font-semibold text-ivory">
                              {opt.votes}
                            </span>{' '}
                            ({pct}%)
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleOpen(poll)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-gold/30 bg-white/5 px-3 text-xs font-medium text-ivory hover:bg-white/10 disabled:opacity-50"
                    >
                      {poll.isOpen ? (
                        <>
                          <Lock size={13} className="text-coral" />
                          <span>Close poll</span>
                        </>
                      ) : (
                        <>
                          <LockOpen size={13} className="text-teal" />
                          <span>Reopen poll</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => openEdit(poll)}
                      title={
                        canEdit
                          ? 'Edit question and options'
                          : 'Locked once votes exist'
                      }
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-gold/30 bg-white/5 px-3 text-xs font-medium text-ivory hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Pencil size={13} className="text-cyan" />
                      <span>{canEdit ? 'Edit' : 'Locked (voted)'}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRequestDeletePoll(poll)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-coral/40 bg-coral/12 px-3 text-xs font-medium text-coral hover:bg-coral/20"
                  >
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
