import {
  Check,
  Copy,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useToast } from '../../data'
import {
  adminRepo,
  type AdminGuest,
  type GuestWriteInput,
} from '../../data/adminRepo'
import type { AccentToken, RsvpStatus } from '../../data/types'
import { mapRpcError } from '../../lib/errors'
import {
  ACCENT_DOT_CLASS,
  ACCENT_OPTIONS,
  ROLE_OPTIONS,
  RSVP_OPTIONS,
  RSVP_STYLE,
  buildInviteLink,
  copyTextToClipboard,
  openWhatsAppWithText,
} from './adminUtils'

interface AdminGuestsTabProps {
  guests: AdminGuest[]
  villaName: string
  place: string
  onGuestsChange: (next: AdminGuest[]) => void
  onRequestDeleteGuest: (guest: AdminGuest) => void
}

const EMPTY_FORM: GuestWriteInput = {
  name: '',
  nickname: '',
  tagline: '',
  initials: '',
  role: 'crew',
  accent: 'cyan',
  rsvp: 'pending',
}

export function AdminGuestsTab({
  guests,
  villaName,
  place,
  onGuestsChange,
  onRequestDeleteGuest,
}: AdminGuestsTabProps) {
  const { showToast } = useToast()

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<GuestWriteInput>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [busyGuestId, setBusyGuestId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const openAdd = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setFormOpen(true)
  }

  const openEdit = (guest: AdminGuest) => {
    setEditingId(guest.id)
    setForm({
      name: guest.name,
      nickname: guest.nickname,
      tagline: guest.tagline,
      initials: guest.initials,
      role: guest.role,
      accent: guest.accent,
      rsvp: guest.rsvp,
    })
    setFormOpen(true)
  }

  const closeForm = () => {
    if (saving) return
    setFormOpen(false)
    setEditingId(null)
    setForm(EMPTY_FORM)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || saving) return

    setSaving(true)
    try {
      if (editingId) {
        const updated = await adminRepo.updateGuest(editingId, form)
        onGuestsChange(
          guests.map((g) => (g.id === updated.id ? updated : g)),
        )
        showToast(`Updated ${updated.name}.`, 'success')
      } else {
        const created = await adminRepo.addGuest(form)
        onGuestsChange([...guests, created])
        showToast(`Added ${created.name} (${created.inviteCode}).`, 'success')
      }
      setFormOpen(false)
      setEditingId(null)
      setForm(EMPTY_FORM)
    } catch (err) {
      showToast(mapRpcError(err, 'Could not save guest.').message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleRegenerateCode = async (guest: AdminGuest) => {
    if (busyGuestId) return
    setBusyGuestId(guest.id)
    try {
      const updated = await adminRepo.regenerateCode(guest.id)
      onGuestsChange(guests.map((g) => (g.id === updated.id ? updated : g)))
      showToast(
        `New code for ${updated.name}: ${updated.inviteCode}`,
        'success',
      )
    } catch (err) {
      showToast(
        mapRpcError(err, 'Could not regenerate invite code.').message,
        'error',
      )
    } finally {
      setBusyGuestId(null)
    }
  }

  const handleCopyInviteLink = async (guest: AdminGuest) => {
    try {
      await copyTextToClipboard(buildInviteLink(guest.inviteCode))
      setCopiedId(guest.id)
      showToast(`Copied invite link for ${guest.name}.`, 'success')
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === guest.id ? null : prev))
      }, 1800)
    } catch {
      showToast('Could not copy invite link.', 'error')
    }
  }

  const handleCopyAllLinks = async () => {
    if (guests.length === 0) return
    const lines = guests
      .map((g) => `${g.name} - ${buildInviteLink(g.inviteCode)}`)
      .join('\n')
    try {
      await copyTextToClipboard(lines)
      showToast(`Copied ${guests.length} invite links.`, 'success')
    } catch {
      showToast('Could not copy invite links.', 'error')
    }
  }

  const handleWhatsApp = (guest: AdminGuest) => {
    const link = buildInviteLink(guest.inviteCode)
    const msg = `Hey ${guest.name}! Here's your invite to Monty's Bachelor Weekend at ${villaName}, ${place}. Open your link to RSVP & check the plan: ${link} (Code: ${guest.inviteCode})`
    openWhatsAppWithText(msg)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="font-display text-xl font-semibold text-ivory">
            Crew & Invite Codes
          </h2>
          <p className="text-xs text-muted">
            {guests.length} {guests.length === 1 ? 'guest' : 'guests'} · private
            codes stay hidden from crew views.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={guests.length === 0}
            onClick={() => void handleCopyAllLinks()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-gold/35 bg-white/5 px-3.5 text-xs font-medium text-ivory hover:bg-white/10 disabled:opacity-45"
          >
            <Copy size={14} className="text-gold" />
            <span>Copy all invite links</span>
          </button>

          <button
            type="button"
            onClick={openAdd}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan/50 bg-cyan/15 px-3.5 text-xs font-semibold text-ivory hover:bg-cyan/22"
          >
            <Plus size={15} className="text-cyan" />
            <span>Add guest</span>
          </button>
        </div>
      </div>

      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="glass-card space-y-3 p-4 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-ivory">
              {editingId ? 'Edit guest' : 'Add guest'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Close guest form"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/25 bg-white/5 text-muted hover:text-ivory"
            >
              <X size={15} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block space-y-1">
              <span className="caps-label text-muted">Name *</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Rohan"
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Nickname</span>
              <input
                type="text"
                value={form.nickname}
                onChange={(e) => setForm({ ...form, nickname: e.target.value })}
                placeholder="Optional"
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Initials</span>
              <input
                type="text"
                maxLength={3}
                value={form.initials}
                onChange={(e) =>
                  setForm({ ...form, initials: e.target.value.toUpperCase() })
                }
                placeholder="Auto"
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base uppercase text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1 sm:col-span-2 lg:col-span-1">
              <span className="caps-label text-muted">Tagline</span>
              <input
                type="text"
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                placeholder="Crew vibe or role note"
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="caps-label text-muted">Role</span>
              <select
                value={form.role}
                onChange={(e) =>
                  setForm({
                    ...form,
                    role: e.target.value as GuestWriteInput['role'],
                  })
                }
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg2 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
              >
                {ROLE_OPTIONS.map((role) => (
                  <option key={role} value={role}>
                    {role}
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

            <label className="block space-y-1">
              <span className="caps-label text-muted">RSVP</span>
              <select
                value={form.rsvp ?? 'pending'}
                onChange={(e) =>
                  setForm({ ...form, rsvp: e.target.value as RsvpStatus })
                }
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg2 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
              >
                {RSVP_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {RSVP_STYLE[status].label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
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
              disabled={saving || !form.name.trim()}
              className="min-h-[44px] rounded-xl border border-cyan/55 bg-cyan/20 px-4 text-xs font-semibold text-ivory hover:bg-cyan/28 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingId ? 'Save changes' : 'Add guest'}
            </button>
          </div>
        </form>
      )}

      {guests.length === 0 ? (
        <div className="glass-card p-6 text-center text-sm text-muted">
          No guests yet. Click &ldquo;Add guest&rdquo; to invite the crew.
        </div>
      ) : (
        <>
          {/* Mobile cards (< 768px) */}
          <div className="space-y-3 md:hidden">
            {guests.map((guest) => {
              const rsvpBadge = RSVP_STYLE[guest.rsvp]
              const busy = busyGuestId === guest.id
              return (
                <article key={guest.id} className="glass-card space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-bg2 text-xs font-semibold text-ivory">
                        {guest.initials || '?'}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${ACCENT_DOT_CLASS[guest.accent]}`}
                          />
                          <h3 className="truncate font-display text-base font-semibold text-ivory">
                            {guest.name}
                          </h3>
                          {guest.nickname && guest.nickname !== guest.name && (
                            <span className="truncate text-xs text-muted">
                              ({guest.nickname})
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-muted">
                          {guest.role} · {guest.tagline || 'No tagline'}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${rsvpBadge.className}`}
                    >
                      {rsvpBadge.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-xl border border-gold/25 bg-bg/60 px-3 py-2">
                    <div>
                      <p className="text-[10px] tracking-wider uppercase text-muted">
                        Invite code
                      </p>
                      <p className="tabular-lining font-mono text-sm font-semibold tracking-widest text-ivory">
                        {guest.inviteCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRegenerateCode(guest)}
                      aria-label={`Regenerate code for ${guest.name}`}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-gold/30 bg-white/5 px-2.5 text-[11px] font-medium text-muted hover:text-ivory disabled:opacity-50"
                    >
                      <RefreshCw
                        size={12}
                        className={busy ? 'animate-spin' : ''}
                      />
                      <span>Regen</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyInviteLink(guest)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-gold/30 bg-white/5 px-3 text-xs font-medium text-ivory hover:bg-white/10"
                    >
                      {copiedId === guest.id ? (
                        <Check size={14} className="text-teal" />
                      ) : (
                        <Copy size={14} className="text-cyan" />
                      )}
                      <span>Copy invite link</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleWhatsApp(guest)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-teal/45 bg-teal/12 px-3 text-xs font-medium text-teal hover:bg-teal/20"
                    >
                      <MessageCircle size={14} />
                      <span>WhatsApp</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => openEdit(guest)}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-gold/25 bg-white/5 px-3 text-xs text-ivory"
                    >
                      <Pencil size={13} />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDeleteGuest(guest)}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-coral/40 bg-coral/12 px-3 text-xs text-coral"
                    >
                      <Trash2 size={13} />
                      <span>Delete</span>
                    </button>
                  </div>
                </article>
              )
            })}
          </div>

          {/* Desktop table (>= 768px) */}
          <div className="glass-card hidden overflow-x-auto md:block">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-gold/25 text-[11px] tracking-wider uppercase text-muted">
                  <th className="px-4 py-3 font-medium">Guest</th>
                  <th className="px-3 py-3 font-medium">Tagline</th>
                  <th className="px-3 py-3 font-medium">Role / Accent</th>
                  <th className="px-3 py-3 font-medium">RSVP</th>
                  <th className="px-3 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {guests.map((guest) => {
                  const rsvpBadge = RSVP_STYLE[guest.rsvp]
                  const busy = busyGuestId === guest.id
                  return (
                    <tr key={guest.id} className="hover:bg-white/[0.03]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gold/35 bg-bg2 text-[11px] font-semibold text-ivory">
                            {guest.initials || '?'}
                          </span>
                          <div>
                            <p className="font-medium text-ivory">
                              {guest.name}
                              {guest.nickname &&
                              guest.nickname !== guest.name ? (
                                <span className="ml-1 text-muted">
                                  ({guest.nickname})
                                </span>
                              ) : null}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[200px] truncate px-3 py-3 text-muted">
                        {guest.tagline || '—'}
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex items-center gap-1.5 text-ivory">
                          <span
                            className={`h-2 w-2 rounded-full ${ACCENT_DOT_CLASS[guest.accent]}`}
                          />
                          <span>{guest.role}</span>
                          <span className="text-muted">({guest.accent})</span>
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${rsvpBadge.className}`}
                        >
                          {rsvpBadge.label}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1.5">
                          <code className="tabular-lining rounded bg-bg/80 px-2 py-1 font-mono text-xs tracking-wider text-ivory">
                            {guest.inviteCode}
                          </code>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRegenerateCode(guest)}
                            title="Regenerate code"
                            aria-label={`Regenerate code for ${guest.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold/25 bg-white/5 text-muted hover:text-ivory disabled:opacity-50"
                          >
                            <RefreshCw
                              size={12}
                              className={busy ? 'animate-spin' : ''}
                            />
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleCopyInviteLink(guest)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-gold/25 bg-white/5 px-2.5 text-[11px] text-ivory hover:bg-white/10"
                          >
                            {copiedId === guest.id ? (
                              <Check size={12} className="text-teal" />
                            ) : (
                              <Copy size={12} className="text-cyan" />
                            )}
                            <span>Copy link</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleWhatsApp(guest)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-teal/40 bg-teal/12 px-2.5 text-[11px] text-teal hover:bg-teal/20"
                          >
                            <MessageCircle size={12} />
                            <span>WhatsApp</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(guest)}
                            aria-label={`Edit ${guest.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold/25 bg-white/5 text-muted hover:text-ivory"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestDeleteGuest(guest)}
                            aria-label={`Delete ${guest.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-coral/35 bg-coral/12 text-coral hover:bg-coral/22"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
