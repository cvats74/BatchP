PROJECT: private bachelor-weekend web app, mobile-first PWA for ~10 friends, Android + iOS. Used for ~20 days then deleted.
STACK: React + TypeScript + Vite + Tailwind + Framer Motion + react-router (HashRouter) + lucide-react. Supabase comes in later phases. No real payments, no AI calls, no extra dependencies without a note in NOTES.md.
DATA LAYER: all data goes through src/data/repo.ts (an interface) with a mock implementation. Types in src/data/types.ts: Guest, Charge, Poll, PollOption, Vote, Photo, ScheduleItem. Static trip content in src/data/trip.ts, photos in public/media. Swapping mock for Supabase later must not touch screens.
DESIGN SYSTEM "Midnight Mountain Neon":
 colors: bg #0B1026, bg2 #121A3D, ivory text #F4F1EA, muted #A9B0C8, magenta #FF2E93, cyan #22D3EE (accents only), teal #14B8A6, coral #FF7A59, gold #D4AF37 (hairlines at ~35% alpha).
 type: Playfair Display (display, italic for names, lining+tabular numerals) + Inter (UI, 11px tracked-caps labels). Google Fonts with system fallbacks.
 surfaces: glass cards (rgba white 6%, 1px gold hairline, radius 24, soft inner glow), subtle SVG-noise grain at ~6%, at most 3 blurred layers per screen.
 motion: spring {stiffness 260, damping 28}; durations 0.35-0.6s; animate only transform/opacity; honor prefers-reduced-motion.
 premium and classy, never gaudy; neon is a seasoning.
MOBILE: design at 390px. env(safe-area-inset-*) on nav; 100dvh not 100vh; -webkit-backdrop-filter; inputs >=16px; videos muted playsInline with a poster; touch targets >=44px.
PROCESS: use Context7 for library APIs, never guess. After each task run npm run build and npm run lint (max 3 fix rounds, leftovers in NOTES.md). If a browser tool exists, load each screen at 390px and fix console errors/layout breaks; otherwise say what to eyeball. Keep PROGRESS.md updated. Commit only if git is available. Never commit or expose secrets. Add <meta name="robots" content="noindex">.