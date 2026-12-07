import { AlertTriangle, X } from 'lucide-react'
import {
  ADMIN_DANGER_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from './AdminPrimitives'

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
      className="fixed inset-0 z-[90] flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close confirmation dialog"
        onClick={onCancel}
        disabled={busy}
        className="fixed inset-0 bg-black/75"
      />

      <div className="relative z-10 w-full max-w-sm rounded-2xl border border-white/15 bg-[#11162B] p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-coral/35 bg-coral/15 text-coral">
              <AlertTriangle size={17} />
            </span>
            <h3
              id="admin-confirm-title"
              className="text-lg font-semibold text-ivory"
            >
              {title}
            </h3>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Cancel"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-muted hover:text-ivory"
          >
            <X size={16} />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-muted">{description}</p>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={ADMIN_SECONDARY_BTN_CLASS}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={ADMIN_DANGER_BTN_CLASS}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
