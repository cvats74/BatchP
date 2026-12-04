import { useEffect, useRef } from 'react'

/**
 * Polls `onRefresh` every `intervalMs` while the tab is visible,
 * and triggers immediately on window focus or tab becoming visible.
 */
export function usePollingRefresh(
  onRefresh: () => void | Promise<void>,
  intervalMs = 20000,
): void {
  const callbackRef = useRef(onRefresh)

  useEffect(() => {
    callbackRef.current = onRefresh
  }, [onRefresh])

  useEffect(() => {
    const runIfVisible = () => {
      if (document.visibilityState === 'visible') {
        void callbackRef.current()
      }
    }

    const intervalId = window.setInterval(runIfVisible, intervalMs)
    window.addEventListener('focus', runIfVisible)
    document.addEventListener('visibilitychange', runIfVisible)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', runIfVisible)
      document.removeEventListener('visibilitychange', runIfVisible)
    }
  }, [intervalMs])
}
