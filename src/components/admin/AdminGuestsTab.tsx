import {
  CalendarClock,
  Camera,
  Check,
  Copy,
  MessageCircle,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { formatShortDate, useToast } from '../../data'
import {
  adminRepo,
  type AdminGuest,
  type GuestWriteInput,
} from '../../data/adminRepo'
import type { AccentToken, GuestRole, RsvpStatus } from '../../data/types'
import { mapRpcError } from '../../lib/errors'
import { resolveCoverUrl } from '../../lib/siteConfig'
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
  ROLE_LABELS,
  ROLE_OPTIONS,
  RSVP_OPTIONS,
  RSVP_STYLE,
  buildInviteLink,
  copyTextToClipboard,
  openWhatsAppWithText,
} from './adminUtils'

interface AdminGuestsTabProps {
  guests: AdminGuest[]
  rsvpDeadlineIso: string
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

function formatDeadline(iso: string): string {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return formatShortDate(iso)
  return dt.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function AdminGuestsTab({
  guests,
  rsvpDeadlineIso,
  villaName,
  place,
  onGuestsChange,
  onRequestDeleteGuest,
}: AdminGuestsTabProps) {
  const { showToast } = useToast()

  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<GuestWriteInput>(EMPTY_FORM)
  const [editError, setEditError] = useState<string | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  const [addOpen, setAddOpen] = useState(false)
  const [addForm, setAddForm] = useState<GuestWriteInput>(EMPTY_FORM)
  const [addError, setAddError] = useState<string | null>(null)
  const [savingAdd, setSavingAdd] = useState(false)

  const [busyGuestId, setBusyGuestId] = useState<string | null>(null)
  const [photoBusyId, setPhotoBusyId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const photoInputRef = useRef<HTMLInputElement | null>(null)
  const photoTargetGuestRef = useRef<AdminGuest | null>(null)

  const counts = useMemo(() => {
    let inCount = 0
    let outCount = 0
    let pendingCount = 0
    for (const g of guests) {
      if (g.rsvp === 'in') inCount += 1
      else if (g.rsvp === 'out') outCount += 1
      else pendingCount += 1
    }
    return { inCount, outCount, pendingCount }
  }, [guests])

  const handleToggleRow = (guest: AdminGuest) => {
    if (expandedId === guest.id) {
      setExpandedId(null)
      setEditError(null)
      return
    }
    setExpandedId(guest.id)
    setEditError(null)
    setEditDraft({
      name: guest.name,
      nickname: guest.nickname,
      tagline: guest.tagline,
      initials: guest.initials,
      role: guest.role,
      accent: guest.accent,
      rsvp: guest.rsvp,
    })
  }

  const handleSaveEdit = async (guestId: string) => {
    if (savingEdit) return
    if (!editDraft.name.trim()) {
      setEditError('Guest name is required.')
      return
    }
    setEditError(null)
    setSavingEdit(true)
    try {
      const updated = await adminRepo.updateGuest(guestId, editDraft)
      onGuestsChange(guests.map((g) => (g.id === updated.id ? updated : g)))
      showToast(`Updated ${updated.name}.`, 'success')
      setExpandedId(null)
    } catch (err) {
      const msg = mapRpcError(err, 'Could not update guest.').message
      setEditError(msg)
      showToast(msg, 'error')
    } finally {
      setSavingEdit(false)
    }
  }

  const handleOpenAdd = () => {
    setAddForm(EMPTY_FORM)
    setAddError(null)
    setAddOpen(true)
  }

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (savingAdd) return
    if (!addForm.name.trim()) {
      setAddError('Guest name is required.')
      return
    }
    setAddError(null)
    setSavingAdd(true)
    try {
      const created = await adminRepo.addGuest(addForm)
      onGuestsChange([...guests, created])
      showToast(`Added ${created.name} (${created.inviteCode}).`, 'success')
      setAddOpen(false)
      setAddForm(EMPTY_FORM)
    } catch (err) {
      const msg = mapRpcError(err, 'Could not add guest.').message
      setAddError(msg)
      showToast(msg, 'error')
    } finally {
      setSavingAdd(false)
    }
  }

  const handleQuickRsvp = async (guest: AdminGuest, status: RsvpStatus) => {
    if (guest.rsvp === status || busyGuestId) return
    setBusyGuestId(guest.id)
    try {
      const updated = await adminRepo.setRsvp(guest.id, status)
      onGuestsChange(guests.map((g) => (g.id === updated.id ? updated : g)))
      if (expandedId === guest.id) {
        setEditDraft((prev) => ({ ...prev, rsvp: status }))
      }
      showToast(
        `${updated.name} marked ${RSVP_STYLE[status].label}.`,
        'success',
      )
    } catch (err) {
      showToast(mapRpcError(err, 'Unable to update RSVP.').message, 'error')
    } finally {
      setBusyGuestId(null)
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

  const handleTriggerPhotoPick = (guest: AdminGuest) => {
    photoTargetGuestRef.current = guest
    photoInputRef.current?.click()
  }

  const handlePhotoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    const target = photoTargetGuestRef.current
    if (!file || !target || photoBusyId) return
    setPhotoBusyId(target.id)
    try {
      const updated = await adminRepo.uploadGuestPhotoAdmin(
        target.id,
        file,
        target.photoPath,
      )
      onGuestsChange(guests.map((g) => (g.id === updated.id ? updated : g)))
      showToast(`Updated photo for ${updated.name}.`, 'success')
    } catch (err) {
      showToast(
        mapRpcError(err, 'Could not upload guest photo.').message,
        'error',
      )
    } finally {
      setPhotoBusyId(null)
    }
  }

  const handleRemovePhoto = async (guest: AdminGuest) => {
    if (!guest.photoPath || photoBusyId) return
    setPhotoBusyId(guest.id)
    try {
      const updated = await adminRepo.removeGuestPhotoAdmin(
        guest.id,
        guest.photoPath,
      )
      onGuestsChange(guests.map((g) => (g.id === updated.id ? updated : g)))
      showToast(`Removed photo for ${updated.name}.`, 'success')
    } catch (err) {
      showToast(
        mapRpcError(err, 'Could not remove guest photo.').message,
        'error',
      )
    } finally {
      setPhotoBusyId(null)
    }
  }

  return (
    <div className="space-y-4 pb-20 md:pb-4">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handlePhotoFileChange(e)}
        className="hidden"
      />

      {/* Desktop section header */}
      <div className="hidden items-center justify-between gap-3 md:flex">
        <div>
          <h2 className="text-xl font-semibold text-ivory">Guests & RSVPs</h2>
          <p className="text-sm text-muted">
            {guests.length} {guests.length === 1 ? 'guest' : 'guests'} · tap any
            row to edit details, RSVP, or invite pass.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={guests.length === 0}
            onClick={() => void handleCopyAllLinks()}
            className={ADMIN_SECONDARY_BTN_CLASS}
          >
            <Copy size={15} className="text-cyan" />
            <span>Copy all links</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className={ADMIN_PRIMARY_BTN_CLASS}
          >
            <Plus size={16} />
            <span>Add guest</span>
          </button>
        </div>
      </div>

      {/* RSVP summary strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className={`${ADMIN_CARD_CLASS} p-3.5`}>
          <p className="text-xs font-medium text-teal">In</p>
          <p className="tabular-lining mt-1 text-2xl font-semibold text-ivory">
            {counts.inCount}
          </p>
        </div>
        <div className={`${ADMIN_CARD_CLASS} p-3.5`}>
          <p className="text-xs font-medium text-coral">Out</p>
          <p className="tabular-lining mt-1 text-2xl font-semibold text-ivory">
            {counts.outCount}
          </p>
        </div>
        <div className={`${ADMIN_CARD_CLASS} p-3.5`}>
          <p className="text-xs font-medium text-gold">Pending</p>
          <p className="tabular-lining mt-1 text-2xl font-semibold text-ivory">
            {counts.pendingCount}
          </p>
        </div>
        <div className={`${ADMIN_CARD_CLASS} p-3.5`}>
          <p className="flex items-center gap-1 text-xs font-medium text-muted">
            <CalendarClock size={13} className="text-cyan" />
            <span>Deadline</span>
          </p>
          <p className="tabular-lining mt-1.5 text-sm font-medium text-ivory">
            {formatDeadline(rsvpDeadlineIso)}
          </p>
        </div>
      </div>

      {/* Mobile secondary utility row */}
      <div className="flex items-center justify-between gap-2 md:hidden">
        <p className="text-sm text-muted">
          {guests.length} {guests.length === 1 ? 'guest' : 'guests'}
        </p>
        <button
          type="button"
          disabled={guests.length === 0}
          onClick={() => void handleCopyAllLinks()}
          className={ADMIN_SECONDARY_BTN_CLASS}
        >
          <Copy size={14} className="text-cyan" />
          <span>Copy all links</span>
        </button>
      </div>

      {guests.length === 0 ? (
        <div className={`${ADMIN_CARD_CLASS} p-6 text-center text-sm text-muted`}>
          No guests yet. Tap + to add the crew.
        </div>
      ) : (
        <div className="space-y-2.5">
          {guests.map((guest) => {
            const expanded = expandedId === guest.id
            const busy = busyGuestId === guest.id
            const photoBusy = photoBusyId === guest.id
            const photoUrl = resolveCoverUrl(guest.photoPath)
            const rsvpBadge = RSVP_STYLE[guest.rsvp]

            return (
              <AdminAccordionRow
                key={guest.id}
                expanded={expanded}
                onToggle={() => handleToggleRow(guest)}
                title={guest.name}
                subtitle={`${ROLE_LABELS[guest.role]}${
                  guest.nickname && guest.nickname !== guest.name
                    ? ` · ${guest.nickname}`
                    : ''
                }`}
                leading={
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-[#0B1026] text-xs font-semibold text-ivory">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={guest.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      guest.initials || '?'
                    )}
                  </span>
                }
                rightMeta={
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${rsvpBadge.className}`}
                  >
                    {rsvpBadge.label}
                  </span>
                }
              >
                {/* Quick RSVP bar */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-muted">
                    Quick RSVP
                  </span>
                  <div
                    role="group"
                    aria-label={`RSVP status for ${guest.name}`}
                    className="grid grid-cols-3 gap-2"
                  >
                    {RSVP_OPTIONS.map((status) => {
                      const active = guest.rsvp === status
                      return (
                        <button
                          key={status}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleQuickRsvp(guest, status)}
                          aria-pressed={active}
                          className={`min-h-[44px] rounded-xl border text-sm font-medium transition-colors disabled:opacity-50 ${
                            active
                              ? RSVP_STYLE[status].className
                              : 'border-white/12 bg-[#0B1026] text-muted hover:text-ivory'
                          }`}
                        >
                          {RSVP_STYLE[status].label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Invite code & Share */}
                <div className="space-y-2 rounded-xl border border-white/10 bg-[#0B1026] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs text-muted">Invite code</p>
                      <p className="tabular-lining font-mono text-base font-semibold tracking-widest text-ivory">
                        {guest.inviteCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRegenerateCode(guest)}
                      className={ADMIN_SECONDARY_BTN_CLASS}
                    >
                      <RefreshCw
                        size={14}
                        className={busy ? 'animate-spin text-cyan' : 'text-cyan'}
                      />
                      <span>Regen</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyInviteLink(guest)}
                      className={ADMIN_SECONDARY_BTN_CLASS}
                    >
                      {copiedId === guest.id ? (
                        <Check size={15} className="text-teal" />
                      ) : (
                        <Copy size={15} className="text-cyan" />
                      )}
                      <span>Copy link</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleWhatsApp(guest)}
                      className={ADMIN_SECONDARY_BTN_CLASS}
                    >
                      <MessageCircle size={15} className="text-teal" />
                      <span>WhatsApp</span>
                    </button>
                  </div>
                </div>

                {/* Photo upload */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B1026] p-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-[#11162B] text-xs font-semibold text-ivory">
                      {photoUrl ? (
                        <img
                          src={photoUrl}
                          alt={guest.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        guest.initials || '?'
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-ivory">
                        Crew photo
                      </p>
                      <p className="text-xs text-muted">
                        512px square avatar
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={() => handleTriggerPhotoPick(guest)}
                      className={ADMIN_SECONDARY_BTN_CLASS}
                    >
                      <Camera size={14} className="text-cyan" />
                      <span>
                        {photoBusy
                          ? 'Uploading...'
                          : photoUrl
                            ? 'Replace'
                            : 'Upload'}
                      </span>
                    </button>
                    {guest.photoPath && (
                      <button
                        type="button"
                        disabled={photoBusy}
                        onClick={() => void handleRemovePhoto(guest)}
                        aria-label={`Remove photo for ${guest.name}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-coral/35 bg-coral/12 text-coral hover:bg-coral/20 disabled:opacity-45"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline edit fields */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">
                      Name *
                    </span>
                    <input
                      type="text"
                      value={editDraft.name}
                      onChange={(e) => {
                        setEditDraft({ ...editDraft, name: e.target.value })
                        if (editError) setEditError(null)
                      }}
                      className={ADMIN_INPUT_CLASS}
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">
                      Nickname
                    </span>
                    <input
                      type="text"
                      value={editDraft.nickname}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, nickname: e.target.value })
                      }
                      className={ADMIN_INPUT_CLASS}
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">
                      Initials
                    </span>
                    <input
                      type="text"
                      maxLength={3}
                      value={editDraft.initials}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          initials: e.target.value.toUpperCase(),
                        })
                      }
                      className={`${ADMIN_INPUT_CLASS} uppercase`}
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">Role</span>
                    <select
                      value={editDraft.role}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          role: e.target.value as GuestRole,
                        })
                      }
                      className={ADMIN_SELECT_CLASS}
                    >
                      {ROLE_OPTIONS.map((role) => (
                        <option key={role} value={role}>
                          {ROLE_LABELS[role]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">
                      Accent
                    </span>
                    <select
                      value={editDraft.accent}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          accent: e.target.value as AccentToken,
                        })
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

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">
                      Tagline
                    </span>
                    <input
                      type="text"
                      value={editDraft.tagline}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, tagline: e.target.value })
                      }
                      className={ADMIN_INPUT_CLASS}
                    />
                  </label>
                </div>

                {editError && (
                  <p role="alert" className="text-sm text-coral">
                    {editError}
                  </p>
                )}

                <AdminActionBar
                  saving={savingEdit}
                  onSave={() => void handleSaveEdit(guest.id)}
                  onCancel={() => {
                    setExpandedId(null)
                    setEditError(null)
                  }}
                  onDelete={() => onRequestDeleteGuest(guest)}
                />
              </AdminAccordionRow>
            )
          })}
        </div>
      )}

      <AdminFloatingAddButton label="Add guest" onClick={handleOpenAdd} />

      <AdminBottomSheet
        open={addOpen}
        title="Add guest"
        subtitle="New Crew Member"
        busy={savingAdd}
        onClose={() => {
          if (!savingAdd) setAddOpen(false)
        }}
      >
        <form noValidate onSubmit={(e) => void handleAddSubmit(e)} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Name *</span>
              <input
                type="text"
                autoFocus
                value={addForm.name}
                onChange={(e) => {
                  setAddForm({ ...addForm, name: e.target.value })
                  if (addError) setAddError(null)
                }}
                placeholder="e.g. Rohan"
                className={ADMIN_INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Nickname</span>
              <input
                type="text"
                value={addForm.nickname}
                onChange={(e) =>
                  setAddForm({ ...addForm, nickname: e.target.value })
                }
                placeholder="Optional"
                className={ADMIN_INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Initials</span>
              <input
                type="text"
                maxLength={3}
                value={addForm.initials}
                onChange={(e) =>
                  setAddForm({
                    ...addForm,
                    initials: e.target.value.toUpperCase(),
                  })
                }
                placeholder="Auto"
                className={`${ADMIN_INPUT_CLASS} uppercase`}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Role</span>
              <select
                value={addForm.role}
                onChange={(e) =>
                  setAddForm({ ...addForm, role: e.target.value as GuestRole })
                }
                className={ADMIN_SELECT_CLASS}
              >
                {ROLE_OPTIONS.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Accent</span>
              <select
                value={addForm.accent}
                onChange={(e) =>
                  setAddForm({
                    ...addForm,
                    accent: e.target.value as AccentToken,
                  })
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

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">RSVP</span>
              <select
                value={addForm.rsvp ?? 'pending'}
                onChange={(e) =>
                  setAddForm({
                    ...addForm,
                    rsvp: e.target.value as RsvpStatus,
                  })
                }
                className={ADMIN_SELECT_CLASS}
              >
                {RSVP_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {RSVP_STYLE[status].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-muted">Tagline</span>
              <input
                type="text"
                value={addForm.tagline}
                onChange={(e) =>
                  setAddForm({ ...addForm, tagline: e.target.value })
                }
                placeholder="Optional vibe or role note"
                className={ADMIN_INPUT_CLASS}
              />
            </label>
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
              {savingAdd ? 'Adding...' : 'Add guest'}
            </button>
          </div>
        </form>
      </AdminBottomSheet>
    </div>
  )
}
