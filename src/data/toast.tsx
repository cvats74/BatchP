import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  ToastContext,
  type ToastContextValue,
  type ToastItem,
  type ToastTone,
} from './toastContext'

export function ToastProvider({ children }: { children: ReactNode }) {
  const prefersReducedMotion = useReducedMotion()
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextIdRef = useRef(1)

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = nextIdRef.current++
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }])
      window.setTimeout(() => {
        dismissToast(id)
      }, 4200)
    },
    [dismissToast],
  )

  const value = useMemo<ToastContextValue>(
    () => ({ showToast }),
    [showToast],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}

      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed inset-x-0 top-[max(14px,env(safe-area-inset-top))] z-[95] mx-auto flex w-full max-w-[390px] flex-col gap-2 px-4"
      >
        <AnimatePresence>
          {toasts.map((toast) => {
            const borderClass =
              toast.tone === 'error'
                ? 'border-coral/60 bg-bg/95 text-ivory'
                : toast.tone === 'success'
                  ? 'border-teal/60 bg-bg/95 text-ivory'
                  : 'border-cyan/50 bg-bg/95 text-ivory'

            const Icon =
              toast.tone === 'error'
                ? AlertCircle
                : toast.tone === 'success'
                  ? CheckCircle2
                  : Info

            const iconClass =
              toast.tone === 'error'
                ? 'text-coral'
                : toast.tone === 'success'
                  ? 'text-teal'
                  : 'text-cyan'

            return (
              <motion.div
                key={toast.id}
                role="status"
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }
                }
                transition={{ duration: 0.2 }}
                className={`glass-pill pointer-events-auto flex items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs shadow-[0_12px_30px_rgba(4,7,20,0.6)] ${borderClass}`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Icon size={15} className={`shrink-0 ${iconClass}`} />
                  <span className="leading-snug">{toast.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted hover:text-ivory"
                >
                  <X size={14} />
                </button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}
