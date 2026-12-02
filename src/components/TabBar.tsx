import { motion } from 'framer-motion'
import { Camera, Compass, Home, Wallet } from 'lucide-react'
import { NavLink, useLocation } from 'react-router'

const TABS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/plan', label: 'Plan', icon: Compass },
  { to: '/moments', label: 'Moments', icon: Camera },
  { to: '/pay', label: 'Pay', icon: Wallet },
] as const

export function TabBar() {
  const { pathname } = useLocation()

  return (
    <nav
      aria-label="Primary navigation"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(14px,env(safe-area-inset-bottom))]"
    >
      <div className="glass-pill pointer-events-auto flex w-full max-w-[358px] items-center justify-between gap-1 rounded-full p-1.5">
        {TABS.map(({ to, label, icon: Icon }) => {
          const isActive = to === '/' ? pathname === '/' : pathname.startsWith(to)

          return (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className="relative flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-medium tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan"
              style={{
                color: isActive ? 'var(--color-ivory)' : 'var(--color-muted)',
              }}
            >
              {isActive && (
                <motion.span
                  layoutId="tab-neon-indicator"
                  transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                  className="absolute inset-0 rounded-full"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(255, 46, 147, 0.24) 0%, rgba(34, 211, 238, 0.16) 100%)',
                    border: '1px solid rgba(255, 46, 147, 0.55)',
                    boxShadow:
                      '0 0 18px rgba(255, 46, 147, 0.28), inset 0 0 10px rgba(34, 211, 238, 0.16)',
                  }}
                />
              )}
              <Icon
                size={16}
                strokeWidth={isActive ? 2.1 : 1.75}
                className="relative z-10 shrink-0"
                style={{
                  color: isActive ? 'var(--color-cyan)' : 'currentColor',
                }}
              />
              <span className="relative z-10">{label}</span>
            </NavLink>
          )
        })}
      </div>
    </nav>
  )
}
