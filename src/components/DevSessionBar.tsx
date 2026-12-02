import { Sparkles, UserCheck, UserX } from 'lucide-react'
import { useSession } from '../data/sessionContext'

interface DevSessionBarProps {
  onReplayPoster: () => void
}

export function DevSessionBar({ onReplayPoster }: DevSessionBarProps) {
  const { currentGuest, isLoggedIn, toggleDevSession } = useSession()

  if (!import.meta.env.DEV) {
    return null
  }

  return (
    <div className="mx-auto flex w-full max-w-[390px] items-center justify-between gap-2 px-4 pt-[max(10px,env(safe-area-inset-top))] pb-1">
      <button
        type="button"
        onClick={toggleDevSession}
        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-gold/30 bg-white/5 px-3 py-1 text-[11px] font-medium text-muted transition-colors hover:text-ivory"
      >
        {isLoggedIn ? (
          <>
            <UserCheck size={12} className="text-teal" />
            <span>Dev: {currentGuest?.name}</span>
          </>
        ) : (
          <>
            <UserX size={12} className="text-coral" />
            <span>Dev: Guest (signed out)</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={onReplayPoster}
        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-gold/30 bg-white/5 px-3 py-1 text-[11px] font-medium text-muted transition-colors hover:text-ivory"
      >
        <Sparkles size={12} className="text-magenta" />
        <span>Replay poster</span>
      </button>
    </div>
  )
}
