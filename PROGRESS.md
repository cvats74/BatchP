# Progress

## Phase 1 — Foundation, Poster Intro & Home (Complete)
- [x] Tailwind v4 `@theme` Midnight Mountain Neon palette & Playfair Display / Inter font setup (`src/index.css`, `index.html`)
- [x] Global 6% SVG-noise grain overlay, `noindex` meta, `100dvh`, safe-area padding, `>=16px` input sizing
- [x] `HashRouter` with 4 routes (`/`, `/plan`, `/crew`, `/pay`), animated screen transitions (fade + 12px rise), and floating glass pill tab bar with Framer Motion `layoutId` neon indicator
- [x] Data layer: `src/data/types.ts`, `src/data/trip.ts`, `src/data/repo.ts`, `src/data/mockRepo.ts`, and `src/data/session.tsx`
- [x] Pure SVG + CSS `<Poster />` component (`intro` full-screen swipe/tap-to-enter with `sessionStorage` + shorter `hero` variant)
- [x] `HomeScreen` 2-column 390px bento grid (`CountdownTile`, `StaySheet`, `RSVP`, `NextUpTile`, `Moments`, `CrewTile`)

## Phase 2 — Plan, Crew, Pay & Shared Login Sheet (Complete)
- [x] Extended `src/data/types.ts`, `src/data/repo.ts`, `src/data/trip.ts`, and `src/data/mockRepo.ts` so every guest (`guest-1`..`guest-9`) has RSVP, 8-char invite code, tagline, per-guest charges, and poll votes with `localStorage` persistence
- [x] Shared `LoginSheet` (`src/components/LoginSheet.tsx`) with paste-friendly auto-uppercase 8-box code input (`>=16px`), `?code=` URL prefill, confetti success state (`Welcome, {name}`), and login gating for RSVP, Polls, and Pay
- [x] `PlanScreen` (`/plan`): `Schedule | Polls` animated pill control, Day 1/2/3 chips + horizontal swipe, glowing vertical timeline with `"now"` marker, magenta neon Night 2 treatment, and live interactive Polls with `"closes in..."` timer and `"you voted"` check
- [x] `CrewScreen` (`/crew`): `People | Photos` animated pill control, 2-col Framer Motion 3D flip cards (`rotateY`) revealing taglines, gradient-ring monograms, RSVP chips, and masonry Photos wall with fullscreen swipe + spring-zoom + drag-down viewer
- [x] `PayScreen` (`/pay`): logged-in wallet card with Playfair total due, SVG progress ring, Copy UPI ID, charge list with `I've paid` -> `Marked paid` state, and logged-out blurred lock overlay with `"Enter your code"`
- [x] `prefers-reduced-motion` honored across flips, confetti, parallax, and spring sheets
