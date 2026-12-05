# Progress

## Phase 1 & 2 — Foundation, Poster, Home, Plan, Moments, Pay & Login (Complete)
- [x] Single data entrypoint `src/data/index.ts`, real Bhimtal trip data (`trip.ts`), mock repo (`mockRepo.ts`), and `localStorage`-persisted guest session (`session.tsx`)
- [x] `<Poster />`, `<CountdownTile />` (5 road-trip states), `<HomeScreen />`, `<CrewSheet />`, `<PlanScreen />`, `<PayScreen />`, `<LoginSheet />`, and self-hosted `@fontsource` fonts

## Phase 3 — Moments Uploads & Premium Party Polish (Complete)
- [x] `src/lib/image.ts`: `createImageBitmap` EXIF-aware decode, metadata strip, `1600px` display (`q0.78`) + `480px` thumb (`q0.7`), WebP with JPEG fallback (`blob.type` check), `25 MB` cap, `"X MB -> Y KB"` summary
- [x] IndexedDB blob persistence (`src/data/photoStore.ts`) with in-memory fallback, 30 photos/guest cap, and owner-only `deletePhoto`
- [x] Floating neon `"+"` button + Polaroid `UploadSheet` (up to 10 images, progress ring, `~1.2s` blur/sepia develop, shared-layout fly-in, first-upload confetti, login-gated)
- [x] `MomentsScreen` shimmer skeletons, staggered wall reveal, `"N new photos"` pill, lazy `width`/`height` thumbs, display-res fullscreen viewer with uploader/time & delete, plus `public/media/official/README.md`
- [x] Home Moments strip showing latest uploads + official highlights, tactile tile press, countdown digit glow, RSVP accept confetti, 8px spacing, AA muted contrast, `"The Final Weekend"` tagline
- [x] Poster aurora drift, rare shooting star, neon light sweep, gold-foil shimmer (transform/opacity only); 12-hour `localStorage` intro gate; `ThemeProvider` auto Neon Night + Plan toggle; `hardwareConcurrency <= 4` & `prefers-reduced-motion` guard; DEV-only tree-shaking

## Phase 4 — Supabase Data Layer Swap (Complete)
- [x] `@supabase/supabase-js` client in `src/lib/supabase.ts` (`persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: false` for `HashRouter`) and `.env.example`
- [x] `src/data/supabaseRepo.ts` implementing `TripRepo`, with `src/data/repoClient.ts` + `src/data/index.ts` exporting it when env vars exist and dynamically importing `mockRepo` only in `import.meta.env.DEV` (verified `CREW24K9` and `MNTY26GR` absent from `dist/`)
- [x] Anonymous auth + `claim_guest` / `get_me` session restore / `signOut`, public `Guest` type without `inviteCode`, and `crew_public` ordering (`groom`, `organiser`, then `name`)
- [x] Snake_case -> camelCase mapping, friendly error toasts (`src/data/toast.tsx`, `src/lib/errors.ts`), updated `Poll` DTO (`options[].votes` + `myOptionId`), `useTripSettings()` context hook gating private stay/payment fields behind login, and `supabase/seed_schedule.sql`
- [x] 20s visible-tab & window-focus polling refresh (`src/lib/usePollingRefresh.ts`) for guests, polls, schedule, and moments
- [x] Smoke test script `scripts/smoke.mjs` added and executed against Supabase

## Phase 5 — Moments Storage, Viewer Download & Polling (Complete)
- [x] `supabaseTripRepo.listPhotos()` queries `photos` ordered by `created_at desc` with `crew_public(name)` join and builds `url` / `thumbUrl` via `storage.from('moments').getPublicUrl()`
- [x] `supabaseTripRepo.uploadPhoto()` runs `processImageFile`, uploads `${guestId}/${uuid}.${ext}` and `${guestId}/${uuid}_t.${ext}` (`webp`/`jpg` from blob type, `cacheControl: '31536000'`, `upsert: false`), calls `rpc('add_photo')`, cleans up uploaded storage objects on RPC failure, and drives `UploadSheet` progress ring across both uploads
- [x] `supabaseTripRepo.deletePhoto()` deletes the `photos` row first then calls `storage.remove([path, thumb_path])`
- [x] Fullscreen viewer Download button (`monty-weekend-<n>.jpg`) converts display image to JPEG (`q0.92`) via `<canvas>` and shares via `navigator.share({ files })` when supported, else `<a download>` with object URL + error toast on failure
- [x] 20s visible-tab `listPhotos` polling updates the `"N new photos"` pill while preserving lazy-loaded `width`/`height` thumbs
- [x] Added `scripts/smoke-photos.mjs` testing sign-in, `claim_guest`, cross-guest folder upload block, upload, `add_photo`, list with join, and delete + storage cleanup

## Phase 6 — Hidden Admin Console: Guests, RSVPs & Payments (Complete)
- [x] Lazy-loaded `#/admin` route (`React.lazy(() => import('./screens/AdminScreen'))`) unlinked from guest UI; guest `TabBar`, `LoginSheet`, `DevSessionBar`, and intro `Poster` hidden on `/admin`
- [x] Admin email/password auth (`signInWithPassword` + `rpc('is_admin')` verification, signing out and showing `"Not authorized"` if false) with persisted session & sign-out
- [x] Dedicated `src/data/adminRepo.ts` with `listGuestsAdmin`, `addGuest`, `updateGuest`, `deleteGuest`, `regenerateCode` (`crypto.getRandomValues` + unique retry), `setRsvp`, `listChargesAdmin`, `addCharges`, `updateCharge`, `deleteCharge`, and `deleteChargesByTitle`
- [x] Responsive Midnight Mountain Neon admin shell (`390px` cards, `>= 768px` tables) with `Guests | RSVPs | Payments` tabs, loading/empty/error states, write toasts, and `ConfirmDialog` for deletes
- [x] `Guests` tab: CRUD, code regeneration, copy invite link, WhatsApp share, and copy all invite links
- [x] `RSVPs` tab: live `in` / `out` / `pending` counts, settings deadline, and per-guest status controls
- [x] `Payments` tab: summary cards (`Expected`, `Marked paid`, `Confirmed`, `Outstanding`), one-tap `Confirm` queue, Split helper with exact-sum rounding + live preview, single-charge form, editable guest × charge matrix, column/row totals, WhatsApp `"Remind"`, and charge/bulk-title deletes
- [x] Added and executed `scripts/smoke-admin.mjs` verifying admin login, `is_admin`, guest codes, charge insert/delete, and anonymous RLS rejection

## Phase 7 — Admin Console: Polls, Details, Schedule & Photos (Complete)
- [x] `Polls` tab (`AdminPollsTab.tsx`): live `poll_results` bars, create poll (2–6 options, optional IST close time), close/reopen (`is_open`), delete, and edit question/options guarded to zero-vote polls
- [x] `Details` tab (`AdminDetailsTab.tsx`): `site_settings` (`'trip'`) and `member_settings` (`'trip_private'`) forms with `"Visible to everyone"` vs `"Visible only after entering a code"` badges, IST (`+05:30`) `datetime-local` inputs, light URL/phone validation, and `upsert` on `key`
- [x] `Schedule` tab (`AdminScheduleTab.tsx`): Day 1–3 grouped itinerary with add/edit/delete, `sort_order` up/down reordering, supported icons/accents/highlight toggle, and `"Load defaults from trip.ts"` when empty
- [x] `Photos` tab (`AdminPhotosTab.tsx`): moderation grid with uploader/date, DB-first delete + `moments` storage cleanup, and `"Download all (ZIP)"` powered by `fflate` (concurrency 4, progress bar, `<uploader>-<n>.<ext>`)
- [x] Extended `scripts/smoke-admin.mjs` with `site_settings` upsert/restore, test poll insert/delete, and anonymous write-block verification

## Phase 8 — Schedule Portal Modal, Live Calendar Feed & Custom Payment Splitter (Complete)
- [x] Fixed `AdminScheduleTab` Add/Edit rendering via `createPortal` modal (mobile bottom sheet, desktop centered dialog, `z-[80]`, body scroll lock, Escape/backdrop close, autofocus on Title, and toast error feedback on all validation/repo failures)
- [x] Extended `scripts/smoke-admin.mjs` with `schedule_items` insert, update, delete, and anonymous write-block checks (all 17 checks passing)
- [x] Added Vercel serverless function `api/calendar.ics.ts` (plain `fetch` to Supabase REST API with anon key, `Content-Type: text/calendar; charset=utf-8`, RFC 5545 escaping + 75-octet folding, `Asia/Kolkata` `VTIMEZONE`, stable UIDs, optional `?id=` single-event filter)
- [x] Replaced plain `.ics` download in `StaySheet` and added per-item `"Add"` buttons in `PlanScreen` opening `CalendarSheet` (`Google Calendar` prefilled template + `Apple / Outlook` via `/api/calendar.ics` in prod or browser `.ics` fallback in DEV)
- [x] Upgraded `AdminPaymentsTab` Split Helper with `"Custom"` audience (searchable guest checklist, `Select all` / `None`, selection counter) and `"Custom amounts"` mode (`Remaining to allocate` counter requiring exact ₹0 match + `"Fill equal"` helper) while keeping `"Groom pays ₹0"` and exact-sum rounding preview

## Phase 9 — Appearance, Text, Layout, Covers & Poster Modes (Complete)
- [x] Extended `src/lib/image.ts` with `processCoverFile` (1600px max edge, WebP q~0.85, JPEG fallback), `processPosterFile` (2400px max edge, q=0.9 locked, dimension step-down `[2400, 2048, 1792, 1536, 1280]` to stay under 3 MB), `measureLuminance` (0..1 canvas mean luminance), and `suggestOverlayFromLuminance`
- [x] Added `'covers'` bucket asset upload/delete and `'appearance'` / `'texts'` / `'layout'` settings read/write across `src/lib/siteConfig.ts`, `src/lib/texts.ts`, `src/data/repo.ts`, `src/data/supabaseRepo.ts`, `src/data/mockRepo.ts`, `src/data/tripSettings.tsx`, and `src/data/adminRepo.ts`
- [x] Built lazy-loaded admin tabs `AdminAppearanceTab` (Poster 3 modes, phone-frame live preview, tap-to-set focal point, auto-suggested overlay slider, Stay/Countdown/Plan covers), `AdminTextTab` (~50 categorized guest UI strings with individual Reset), and `AdminLayoutTab` (Home tile show/hide & up/down reorder)
- [x] Updated `Poster`, `HomeScreen`, `CountdownTile`, `StaySheet`, `PlanScreen`, `MomentsScreen`, `PayScreen`, `CrewTile`, `CrewSheet`, `NextUpTile`, and `LoginSheet` to render public `'appearance'`, `'texts'`, and `'layout'` config without login
- [x] Extended `scripts/smoke-admin.mjs` with `'appearance'`, `'texts'`, `'layout'` upsert/restore, `'covers'` storage upload/delete, and anonymous write-block checks (26/26 checks passing), and verified `npm.cmd run build` + `npm.cmd run lint`
