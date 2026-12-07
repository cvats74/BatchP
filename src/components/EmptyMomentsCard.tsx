import { Camera, Plus } from 'lucide-react'

interface EmptyMomentsCardProps {
  onAddMoment: () => void
  className?: string
}

export function EmptyMomentsCard({
  onAddMoment,
  className = '',
}: EmptyMomentsCardProps) {
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-2xl border border-dashed border-gold/35 bg-white/[0.02] px-4 py-3.5 ${className}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gold/30 bg-white/5 text-muted">
          <Camera size={17} />
        </span>
        <p className="text-sm font-medium text-ivory">Add the first moment</p>
      </div>

      <button
        type="button"
        onClick={onAddMoment}
        aria-label="Add the first moment"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-cyan/50 bg-cyan/15 text-cyan transition-colors hover:bg-cyan/25"
      >
        <Plus size={18} />
      </button>
    </div>
  )
}
