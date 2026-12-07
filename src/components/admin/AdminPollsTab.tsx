import { BarChart3, Clock3, Lock, LockOpen, Plus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useToast } from '../../data'
import { adminRepo, type AdminPoll } from '../../data/adminRepo'
import { mapRpcError } from '../../lib/errors'
import {
  ADMIN_CARD_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
  AdminAccordionRow,
  AdminActionBar,
  AdminBottomSheet,
  AdminFloatingAddButton,
} from './AdminPrimitives'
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

  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [editQuestion, setEditQuestion] = useState('')
  const [editClosesAtLocal, setEditClosesAtLocal] = useState('')
  const [editOptions, setEditOptions] = useState<string[]>(['', ''])
  const [editError, setEditError] = useState<string | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  const [addOpen, setAddOpen] = useState(false)
  const [addQuestion, setAddQuestion] = useState('')
  const [addClosesAtLocal, setAddClosesAtLocal] = useState('')
  const [addOptions, setAddOptions] = useState<string[]>(['', ''])
  const [addError, setAddError] = useState<string | null>(null)
  const [savingAdd, setSavingAdd] = useState(false)

  const [busyPollId, setBusyPollId] = useState<string | null>(null)

  const handleToggleRow = (poll: AdminPoll) => {
    if (expandedId === poll.id) {
      setExpandedId(null)
      setEditError(null)
      return
    }
    setExpandedId(poll.id)
    setEditError(null)
    setEditQuestion(poll.question)
    setEditClosesAtLocal(isoToIstLocalInput(poll.closesAtIso))
    const labels = poll.options.map((o) => o.label)
    while (labels.length < MIN_OPTIONS) labels.push('')
    setEditOptions(labels.slice(0, MAX_OPTIONS))
  }

  const openCreate = () => {
    setAddQuestion('')
    setAddClosesAtLocal('')
    setAddOptions(['', ''])
    setAddError(null)
    setAddOpen(true)
  }

  const handleSaveEdit = async (poll: AdminPoll) => {
    if (savingEdit || poll.totalVotes > 0) return
    const trimmedQuestion = editQuestion.trim()
    const cleanOptions = editOptions.map((o) => o.trim()).filter(Boolean)

    if (!trimmedQuestion) {
      setEditError('Enter a poll question.')
      return
    }
    if (cleanOptions.length < MIN_OPTIONS || cleanOptions.length > MAX_OPTIONS) {
      setEditError('Enter between 2 and 6 non-empty options.')
      return
    }

    setEditError(null)
    setSavingEdit(true)
    try {
      const updated = await adminRepo.updatePoll(poll.id, {
        question: trimmedQuestion,
        options: cleanOptions,
        closesAtIso: istLocalInputToIso(editClosesAtLocal),
      })
      onPollsChange(polls.map((p) => (p.id === updated.id ? updated : p)))
      showToast('Poll updated.', 'success')
      setExpandedId(null)
    } catch (err) {
      const msg = mapRpcError(err, 'Unable to update poll.').message
      setEditError(msg)
      showToast(msg, 'error')
    } finally {
      setSavingEdit(false)
    }
  }

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (savingAdd) return
    const trimmedQuestion = addQuestion.trim()
    const cleanOptions = addOptions.map((o) => o.trim()).filter(Boolean)

    if (!trimmedQuestion) {
      setAddError('Enter a poll question.')
      return
    }
    if (cleanOptions.length < MIN_OPTIONS || cleanOptions.length > MAX_OPTIONS) {
      setAddError('Enter between 2 and 6 non-empty options.')
      return
    }

    setAddError(null)
    setSavingAdd(true)
    try {
      const created = await adminRepo.createPoll({
        question: trimmedQuestion,
        options: cleanOptions,
        closesAtIso: istLocalInputToIso(addClosesAtLocal),
      })
      onPollsChange([created, ...polls])
      showToast('Poll created.', 'success')
      setAddOpen(false)
    } catch (err) {
      const msg = mapRpcError(err, 'Unable to create poll.').message
      setAddError(msg)
      showToast(msg, 'error')
    } finally {
      setSavingAdd(false)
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
    <div className="space-y-4 pb-20 md:pb-4">
      <div className="hidden items-center justify-between gap-3 md:flex">
        <div>
          <h2 className="text-xl font-semibold text-ivory">Polls</h2>
          <p className="text-sm text-muted">
            {polls.length} {polls.length === 1 ? 'poll' : 'polls'} · live vote
            tallies from poll_results.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className={ADMIN_PRIMARY_BTN_CLASS}
        >
          <Plus size={16} />
          <span>New poll</span>
        </button>
      </div>

      {polls.length === 0 ? (
        <div className={`${ADMIN_CARD_CLASS} p-6 text-center text-sm text-muted`}>
          No polls yet. Tap + to ask the crew a question.
        </div>
      ) : (
        <div className="space-y-2.5">
          {polls.map((poll) => {
            const expanded = expandedId === poll.id
            const busy = busyPollId === poll.id
            const canEdit = poll.totalVotes === 0

            return (
              <AdminAccordionRow
                key={poll.id}
                expanded={expanded}
                onToggle={() => handleToggleRow(poll)}
                title={poll.question}
                subtitle={`${poll.totalVotes} ${
                  poll.totalVotes === 1 ? 'vote' : 'votes'
                }${
                  poll.closesAtIso
                    ? ` · Closes ${formatIstDateTime(poll.closesAtIso)} IST`
                    : ''
                }`}
                rightMeta={
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                      poll.isOpen
                        ? 'border-teal/40 bg-teal/12 text-teal'
                        : 'border-coral/40 bg-coral/12 text-coral'
                    }`}
                  >
                    {poll.isOpen ? 'Open' : 'Closed'}
                  </span>
                }
              >
                {/* Live results bars */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                      <BarChart3 size={13} className="text-cyan" />
                      <span>
                        {poll.totalVotes}{' '}
                        {poll.totalVotes === 1 ? 'vote' : 'votes'}
                      </span>
                      {poll.closesAtIso && (
                        <>
                          <span>·</span>
                          <Clock3 size={12} />
                          <span>{formatIstDateTime(poll.closesAtIso)} IST</span>
                        </>
                      )}
                    </span>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleOpen(poll)}
                      className={ADMIN_SECONDARY_BTN_CLASS}
                    >
                      {poll.isOpen ? (
                        <>
                          <Lock size={14} className="text-coral" />
                          <span>Close poll</span>
                        </>
                      ) : (
                        <>
                          <LockOpen size={14} className="text-teal" />
                          <span>Reopen poll</span>
                        </>
                      )}
                    </button>
                  </div>

                  {poll.options.map((opt) => {
                    const pct =
                      poll.totalVotes > 0
                        ? Math.round((opt.votes / poll.totalVotes) * 100)
                        : 0
                    return (
                      <div
                        key={opt.id}
                        className="relative overflow-hidden rounded-xl border border-white/10 bg-[#0B1026] px-3 py-2.5"
                      >
                        <div
                          aria-hidden="true"
                          style={{ width: `${pct}%` }}
                          className="pointer-events-none absolute inset-y-0 left-0 bg-cyan/15"
                        />
                        <div className="relative z-10 flex items-center justify-between gap-2 text-sm">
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

                {canEdit ? (
                  <div className="space-y-3 border-t border-white/10 pt-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-muted">
                        Question *
                      </span>
                      <input
                        type="text"
                        value={editQuestion}
                        onChange={(e) => {
                          setEditQuestion(e.target.value)
                          if (editError) setEditError(null)
                        }}
                        className={ADMIN_INPUT_CLASS}
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-muted">
                        Close time (IST +05:30, optional)
                      </span>
                      <input
                        type="datetime-local"
                        value={editClosesAtLocal}
                        onChange={(e) => setEditClosesAtLocal(e.target.value)}
                        className={ADMIN_INPUT_CLASS}
                      />
                    </label>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted">
                          Options ({editOptions.length}/{MAX_OPTIONS})
                        </span>
                        {editOptions.length < MAX_OPTIONS && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditOptions((prev) => [...prev, ''])
                            }
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/15 px-2.5 text-xs font-medium text-cyan"
                          >
                            <Plus size={13} />
                            <span>Add option</span>
                          </button>
                        )}
                      </div>

                      {editOptions.map((opt, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) =>
                              setEditOptions((prev) =>
                                prev.map((v, i) =>
                                  i === idx ? e.target.value : v,
                                ),
                              )
                            }
                            placeholder={`Option ${idx + 1}`}
                            className={ADMIN_INPUT_CLASS}
                          />
                          {editOptions.length > MIN_OPTIONS && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditOptions((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              aria-label={`Remove option ${idx + 1}`}
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-coral/35 bg-coral/10 text-coral"
                            >
                              <X size={16} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="rounded-xl border border-white/10 bg-[#0B1026] px-3 py-2.5 text-xs text-muted">
                    Question and options are locked once votes are cast. You can
                    still close, reopen, or delete this poll.
                  </p>
                )}

                {editError && (
                  <p role="alert" className="text-sm text-coral">
                    {editError}
                  </p>
                )}

                <AdminActionBar
                  saving={savingEdit}
                  saveDisabled={!canEdit}
                  saveLabel="Save"
                  onSave={() => void handleSaveEdit(poll)}
                  onCancel={() => {
                    setExpandedId(null)
                    setEditError(null)
                  }}
                  onDelete={() => onRequestDeletePoll(poll)}
                />
              </AdminAccordionRow>
            )
          })}
        </div>
      )}

      <AdminFloatingAddButton label="New poll" onClick={openCreate} />

      <AdminBottomSheet
        open={addOpen}
        title="New poll"
        subtitle="Crew Vote"
        busy={savingAdd}
        onClose={() => {
          if (!savingAdd) setAddOpen(false)
        }}
      >
        <form
          noValidate
          onSubmit={(e) => void handleAddSubmit(e)}
          className="space-y-3"
        >
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted">Question *</span>
            <input
              type="text"
              autoFocus
              value={addQuestion}
              onChange={(e) => {
                setAddQuestion(e.target.value)
                if (addError) setAddError(null)
              }}
              placeholder="e.g. Saturday afternoon boat or chill?"
              className={ADMIN_INPUT_CLASS}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted">
              Close time (IST +05:30, optional)
            </span>
            <input
              type="datetime-local"
              value={addClosesAtLocal}
              onChange={(e) => setAddClosesAtLocal(e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted">
                Options ({addOptions.length}/{MAX_OPTIONS})
              </span>
              {addOptions.length < MAX_OPTIONS && (
                <button
                  type="button"
                  onClick={() => setAddOptions((prev) => [...prev, ''])}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/15 px-2.5 text-xs font-medium text-cyan"
                >
                  <Plus size={13} />
                  <span>Add option</span>
                </button>
              )}
            </div>

            {addOptions.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => {
                    setAddOptions((prev) =>
                      prev.map((v, i) => (i === idx ? e.target.value : v)),
                    )
                    if (addError) setAddError(null)
                  }}
                  placeholder={`Option ${idx + 1}`}
                  className={ADMIN_INPUT_CLASS}
                />
                {addOptions.length > MIN_OPTIONS && (
                  <button
                    type="button"
                    onClick={() =>
                      setAddOptions((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={`Remove option ${idx + 1}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-coral/35 bg-coral/10 text-coral"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            ))}
          </div>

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
              {savingAdd ? 'Creating...' : 'Create poll'}
            </button>
          </div>
        </form>
      </AdminBottomSheet>
    </div>
  )
}
