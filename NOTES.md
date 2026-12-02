# Design Decisions, Defaults & Assumptions

## Trip Data Placeholders (`src/data/trip.ts`)
- Bracketed placeholders (`[GROOM]`, `[START ISO]`, `[END ISO]`, `[VILLA NAME]`, `[LOCATION]`, `[ADDRESS]`, `[MAPS URL]`, `[PHONE]`, `[NAME / NICKNAME x N]`) are preserved verbatim in `src/data/trip.ts`.
- **Preview date fallback**: When `startIso` or `endIso` remain bracketed placeholders, `getResolvedTripWindow()` defaults to `2026-12-12T15:00:00+05:30` through `2026-12-14T12:00:00+05:30` (`"12 - 14 DEC"`) so the Poster typography, live Countdown (`before` / `during` / `after`), and 3-day schedule chips render and tick without invalid-date errors.
- **Action guards for bracketed links/phones**: `isPlaceholder()` checks whether `mapsUrl` or `hostPhone` is still bracketed; tapping **Open in Maps** or **Call host** in the Stay bottom sheet shows a non-destructive status notice instead of navigating to a literal `[MAPS URL]` or dialing `[PHONE]`.
- **Crew defaults & invite codes**: `INITIAL_CREW` seeds 9 placeholder crew entries (`[GROOM]` + `[NAME 2]`..`[NAME 9]`, initials `GR`, `L2`..`L9`) with 7 confirmed (`in`) and 2 `pending`, one-line taglines, and 8-character uppercase invite codes (`GROOM001`, `LEGEND02`..`LEGEND09`).
- **Schedule, polls & charges defaults**:
  - `buildSchedule()` drafts a 7-event, 3-day mountain weekend itinerary with **Day 2 · 21:30** set to **Neon Night** (magenta neon accent treatment; all other items default to cyan).
  - `buildInitialPolls()` seeds 3 open crew polls with pre-seeded votes across all 9 guests so percentages, `"you voted"` checks, and `"closes in..."` timers work immediately.
  - `buildInitialCharges()` seeds 3 INR charges per guest (`Villa 2-Night Share`, `Bar & Mixology Kitty`, `Neon Night & Mountain Transfer`) with varied `confirmed` / `marked_paid` / `unpaid` statuses, plus a placeholder `upiId: 'crew.bachweekend@upi'` for the Copy UPI ID action.

## Architecture & Performance Choices
- **Glass blur budget (`<= 3` blurred layers per screen)**: Bento tiles (`.glass-card`) use a layered translucent gradient with 1px gold hairline (`rgba(212, 175, 55, 0.35)`) and inner highlight without `backdrop-filter`. `backdrop-filter: blur(20px)` (`.glass-pill`) is reserved for the floating tab bar and bottom sheets (`StaySheet`, `LoginSheet`), plus the single `blur-[8px]` locked preview on logged-out `PayScreen`.
- **Countdown isolation**: `CountdownTile` owns its single `setInterval(1000)` and memoizes `FlipDigit` so only the changing digit flips and `HomeScreen` does not re-render every second.
- **Session & Login gating**: `SessionProvider` starts signed out (`Guest`), reads `?code=` from either `window.location.search` or `window.location.hash` query params to prefill the 8-box `LoginSheet`, and gates RSVP (`HomeScreen`), voting (`PlanScreen`), and `PayScreen` when logged out. A dev-only (`import.meta.env.DEV`) bar lets you toggle session state or replay the intro poster.
- **Dependencies**: Uses only `tailwindcss`, `@tailwindcss/vite`, `framer-motion`, `react-router`, and `lucide-react` per `GEMINI.md` (no extra packages).
