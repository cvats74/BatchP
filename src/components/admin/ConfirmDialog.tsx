import { AlertTriangle, X } from 'lucide-react'

export interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close confirmation dialog"
        onClick={onCancel}
        disabled={busy}
        className="fixed inset-0 bg-black/75"
      />

      <div className="glass-card relative z-10 w-full max-w-sm !bg-bg/98 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-coral/40 bg-coral/15 text-coral">
              <AlertTriangle size={16} />
            </span>
            <h3
              id="admin-confirm-title"
              className="font-display text-lg font-semibold text-ivory"
            >
              {title}
            </h3>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Cancel"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/25 bg-white/5 text-muted hover:text-ivory"
          >
            <X size={15} />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-muted">{description}</p>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[44px] rounded-xl border border-gold/30 bg-white/5 px-4 text-xs font-medium text-ivory hover:bg-white/10 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="min-h-[44px] rounded-xl border border-coral/60 bg-coral/20 px-4 text-xs font-semibold text-coral hover:bg-coral/30 disabled:opacity-50"
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
