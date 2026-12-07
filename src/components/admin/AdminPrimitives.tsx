import { ChevronDown, Plus, X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export const ADMIN_CARD_CLASS =
  'rounded-2xl border border-white/10 bg-[#11162B]'

export const ADMIN_INPUT_CLASS =
  'min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3.5 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none'

export const ADMIN_SELECT_CLASS =
  'min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 text-base text-ivory focus:border-cyan focus:outline-none'

export const ADMIN_PRIMARY_BTN_CLASS =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-cyan px-4 text-sm font-semibold text-[#0B1026] transition-opacity hover:opacity-90 disabled:opacity-45'

export const ADMIN_SECONDARY_BTN_CLASS =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 text-sm font-medium text-ivory transition-colors hover:bg-white/[0.08] disabled:opacity-45'

export const ADMIN_DANGER_BTN_CLASS =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-coral/35 bg-coral/12 px-3.5 text-sm font-medium text-coral transition-colors hover:bg-coral/20 disabled:opacity-45'

export function AdminAccordionRow({
  expanded,
  onToggle,
  title,
  subtitle,
  leading,
  badge,
  rightMeta,
  children,
}: {
  expanded: boolean
  onToggle: () => void
  title: string
  subtitle?: string
  leading?: ReactNode
  badge?: ReactNode
  rightMeta?: ReactNode
  children: ReactNode
}) {
  return (
    <article
      className={`${ADMIN_CARD_CLASS} transition-colors ${
        expanded ? 'border-cyan/40' : ''
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {leading}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-base font-semibold text-ivory">
                {title}
              </h3>
              {badge}
            </div>
            {subtitle && (
              <p className="mt-0.5 truncate text-sm text-muted">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {rightMeta}
          <ChevronDown
            size={18}
            className={`text-muted transition-transform duration-200 ${
              expanded ? 'rotate-180 text-cyan' : ''
            }`}
          />
        </div>
      </button>

      {expanded && (
        <div className="space-y-4 border-t border-white/10 px-4 pt-4 pb-4">
          {children}
        </div>
      )}
    </article>
  )
}

export function AdminActionBar({
  onSave,
  onCancel,
  onDelete,
  saveLabel = 'Save',
  saving = false,
  saveDisabled = false,
  saveAsSubmit = false,
}: {
  onSave?: () => void
  onCancel: () => void
  onDelete?: () => void
  saveLabel?: string
  saving?: boolean
  saveDisabled?: boolean
  saveAsSubmit?: boolean
}) {
  return (
    <div className="sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/12 bg-[#0B1026]/95 p-2.5 backdrop-blur-xs">
      <div className="flex items-center gap-2">
        {onDelete && (
          <button
            type="button"
            disabled={saving}
            onClick={onDelete}
            className={ADMIN_DANGER_BTN_CLASS}
          >
            Delete
          </button>
        )}
      </div>

      <div className="flex flex-1 items-center justify-end gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className={ADMIN_SECONDARY_BTN_CLASS}
        >
          Cancel
        </button>
        <button
          type={saveAsSubmit ? 'submit' : 'button'}
          disabled={saving || saveDisabled}
          onClick={saveAsSubmit ? undefined : onSave}
          className={ADMIN_PRIMARY_BTN_CLASS}
        >
          {saving ? 'Saving...' : saveLabel}
        </button>
      </div>
    </div>
  )
}

export function AdminFloatingAddButton({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="fixed right-5 bottom-[max(20px,env(safe-area-inset-bottom))] z-30 flex h-14 w-14 items-center justify-center rounded-full bg-cyan text-[#0B1026] shadow-lg transition-transform active:scale-95 md:hidden"
    >
      <Plus size={24} strokeWidth={2.4} />
    </button>
  )
}

export function AdminBottomSheet({
  open,
  title,
  subtitle,
  onClose,
  busy = false,
  children,
}: {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  busy?: boolean
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('keydown', handleKey)
      document.body.style.overflow = prevOverflow
    }
  }, [open, busy, onClose])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4"
    >
      <button
        type="button"
        aria-label={`Close ${title}`}
        disabled={busy}
        onClick={onClose}
        className="fixed inset-0 bg-black/75"
      />

      <div className="relative z-10 max-h-[92dvh] w-full overflow-y-auto rounded-t-[24px] border border-white/12 bg-[#11162B] px-5 pt-4 pb-[max(24px,env(safe-area-inset-bottom))] sm:max-w-xl sm:rounded-2xl sm:p-6">
        <div className="mb-3 flex justify-center sm:hidden">
          <span className="h-1 w-10 rounded-full bg-white/25" />
        </div>

        <div className="flex items-start justify-between gap-3">
          <div>
            {subtitle && (
              <p className="caps-label text-cyan">{subtitle}</p>
            )}
            <h3 className="mt-0.5 text-xl font-semibold text-ivory">{title}</h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-muted hover:text-ivory disabled:opacity-45"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
