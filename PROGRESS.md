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

## Phase 10 — Calm Crew & Moments UX, Saved Code Auto-Login, Profile Menu & Crew Photos (Complete)
- [x] Added `'guest'` role (`GuestRole = 'groom' | 'organiser' | 'crew' | 'guest'`) sorted `groom -> organiser -> crew -> guest -> name` across `types.ts`, `supabaseRepo.ts`, `mockRepo.ts`, `mockData.ts`, `adminRepo.ts`, `adminUtils.ts`, and `AdminGuestsTab.tsx`
- [x] Simplified Home `CrewTile` (`"{in} of {total} in"`, groom & organiser names + `"+N more"`, chevron, max 3 stacked avatars) and replaced 3D flip cards in `CrewSheet` with a single-sided layout (featured Groom card, `Organisers` & `Crew` two-line rows, `Guests` wrapped chips, accessible RSVP dots, `photoPath` avatars with initials fallback)
- [x] Quiet Moments UI (`EmptyMomentsCard`, Home 4-square thumb mosaic + `"{N} moments"`, `View all`, removed `OfficialImage` gradient cards and promotional headings from Home & `MomentsScreen`, simple fade-in wall)
- [x] Removed manual Neon Night toggle from `PlanScreen` (automatic `ThemeProvider` schedule stays intact)
- [x] Implemented `ProfileButton` + `ProfileMenu` across Home, Plan, Moments, Pay (`Set my photo`, `Use a different code`, `Log out`, `Add to Home Screen` placeholder, `#/admin` footer), remembered invite code (`bachparty.code.v1`, `bachparty.name.v1`, `bachparty.loggedOut.v1`), `LoginSheet` one-tap `"Continue as {name}"`, silent startup & post-admin auto-claim, and 512px square crew avatar upload/cleanup (`covers/crew/...` + `set_my_photo` RPC + Admin guest photo management)

## Phase 11 — Installable Offline PWA & Install Sheet (Complete)
- [x] Added dynamic Vercel manifest endpoint [manifest.webmanifest.ts](file:///D:/Chirag/Projects/BachParty/api/manifest.webmanifest.ts) validating 8-character `?code=` against `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (`start_url` = `/?code=XXXX` or `/`), static fallback `public/manifest.webmanifest`, DEV middleware in `vite.config.ts`, and `syncManifestCode()` updating `<link rel="manifest">` before install
- [x] Generated committed branded PNG icons (`public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon-180.png`) via `scripts/generate-icons.mjs` + `sharp`, with `apple-touch-icon` and `theme-color` tags in `index.html`
- [x] Configured `vite-plugin-pwa` (`VitePWA` `generateSW` with Vite 8 compatibility, `autoUpdate`, `skipWaiting`, `clientsClaim`, excluding lazy `AdminScreen` chunk from precache and caching it at runtime, `NetworkOnly` for `/api/*`, `/auth/*`, `/rest/v1/rpc/*`, `NetworkFirst` navigations with `/index.html` fallback, `StaleWhileRevalidate` for Supabase REST reads, `CacheFirst` 200-entry / 30-day cache for Storage images) plus `"Updated"` reload toast and quiet `"Offline - showing saved info"` toast
- [x] Built [InstallSheet.tsx](file:///D:/Chirag/Projects/BachParty/src/components/InstallSheet.tsx) (`beforeinstallprompt` native Chrome/Android prompt, 3-step iOS Safari guide with icons, WhatsApp/Instagram/Facebook webview `"Open in Chrome or Safari"` + Copy link, 3-day `localStorage` cooldown after intro poster dismiss, saved entry-code note, and `ProfileMenu` `"Add to Home Screen"` trigger)

## Phase 12 — Mobile-First Admin Redesign & App Integration (Complete)
- [x] Built calm neutral-dark UI primitives ([AdminPrimitives.tsx](file:///D:/Chirag/Projects/BachParty/src/components/admin/AdminPrimitives.tsx)): `AdminAccordionRow`, sticky bottom `AdminActionBar` (`Save`, `Cancel`, `Delete`), `AdminBottomSheet` portal, and `AdminFloatingAddButton` (`16px` inputs, `>=44px` touch targets, single cyan accent)
- [x] Redesigned [AdminScreen.tsx](file:///D:/Chirag/Projects/BachParty/src/screens/AdminScreen.tsx) with grouped mobile Section Home (`People`, `Money`, `Plan`, `Look`, `Media`), sticky section header with back arrow + `"Back to app"`, desktop left sidebar, `"Organiser sign-in"` + `"Back to app"` link returning to in-memory `lastGuestRoute`, and `"Admin portal"` entry in `ProfileMenu`
- [x] Merged RSVPs into [AdminGuestsTab.tsx](file:///D:/Chirag/Projects/BachParty/src/components/admin/AdminGuestsTab.tsx) (accordion rows, quick In/Out/Pending bar, invite pass, crew photo upload, bottom-sheet Add)
- [x] Replaced mobile matrix in [AdminPaymentsTab.tsx](file:///D:/Chirag/Projects/BachParty/src/components/admin/AdminPaymentsTab.tsx) with per-guest accordions and a 3-step Split Helper stepper sheet (`1. Amount`, `2. Who`, `3. Review`), preserving the desktop matrix (`>= 768px`)
- [x] Converted Schedule, Polls, Trip Details, Appearance, Layout, Texts, and Photos to calm accordion/sheet CRUD workflows and verified `npm.cmd run lint`, `npm.cmd run build`, `scripts/smoke-admin.mjs` (26/26), and 360px/390px/1280px headless Chrome checks

## Phase 13 — Payments v2, Partial Amounts & UPI Deep Links / QR (Complete)
- [x] Added shared INR money math/formatting (`src/lib/money.ts`: 2-decimal rounding, `Rs 1,23,456.50` / no trailing `.00` en-IN formatting, IST `paidOn` date, derived `ChargeBalanceState`) and UPI deep-link + QR helper (`src/lib/upi.ts`: `/^[\w.-]{2,}@[a-zA-Z]{2,}$/` validation, Android `upi://pay`, iOS GPay/PhonePe/Paytm/BHIM deep links, Desktop `qrcode` QR data URL, 30-min `localStorage` pending intent)
- [x] Added `upi_name` (`upiName`) across `TripStaticData`, `AdminTripPrivateDetails`, `supabaseRepo.ts`, `adminRepo.ts`, and `AdminDetailsTab.tsx`; added `Payment`, `ChargeBalance`, `listPayments`, `getChargeBalances`, `submitPayment`, `updateMyPayment`, and `deleteMyPayment` across `types.ts`, `repo.ts`, `repoClient.ts`, `mockRepo.ts`, `mockData.ts`, `supabaseRepo.ts`, and `errors.ts` (never writing `charges.status`)
- [x] Rebuilt `PayScreen.tsx`, `PaymentSheet.tsx`, and `UpiPayControls.tsx`: summary card (`Total assigned`, `Confirmed paid`, `Awaiting confirmation`, `Remaining`, two-segment bar, `Overpaid / credit`, `On account`), `"Share my statement"`, collapsible charge cards (`Overdue` badge, state chip, history with Edit/Delete on `submitted`), Record/Edit bottom sheet (`Full remaining` / `Half` / `Custom`, credit warning, UTR, IST date), UPI pay buttons/QR + return prompt (`"Did the Rs X payment go through?"`), and 20s `usePollingRefresh`
- [x] Upgraded `AdminPaymentsTab.tsx` & `adminRepo.ts`: 5 summary cards (`Expected`, `Confirmed`, `Awaiting`, `Outstanding`, `Overpaid / credit`), `"Awaiting confirmation"` queue (`Confirm`, `Adjust` recording audit note, `Reject` with required reason, multi-select `Confirm selected`), per-guest ledger accordion + desktop matrix toggle, `"Add cash payment"`, `"Allocate on-account payment"`, `"Export CSV"`, `"Copy summary for WhatsApp"`, and removed manual charge status dropdown
- [x] Extended `scripts/smoke.mjs` & `scripts/smoke-admin.mjs` with `submit_payment`, `update_my_payment`, `delete_my_payment`, admin confirmation, `charge_balances` math, anonymous blocking, and cross-guest RLS isolation

## Phase 14 — Poster Templates, Editable Poster Copy & Bento Home Layout Editor (Complete)
- [x] Added pure SVG/CSS poster templates in `PosterArtwork.tsx` & `Poster.tsx` (`midnight-mountain`, `neon-sign`, `royal-gold`, `sunset-drive`) plus `accent` (`magenta`, `cyan`, `gold`, `coral`) and all 8 `Auto`/`Custom`/Show-Hide copy fields (`kicker`, `name`, `title`, `tagline`, `date`, `location` hidden by default on new templates, `footer`, `cta`) with backward-compatible `normalizeAppearance` and `prefers-reduced-motion` / `.low-end-mode` guards
- [x] Updated `AdminAppearanceTab.tsx` with visual template thumbnails, accent selector, per-field Auto/Custom/Show-Hide controls, live phone-frame preview, and `"Reset to defaults"`
- [x] Extended `LayoutSettings.homeTiles` to `{ id, visible, w: 1 | 2, h: 's' | 'm' | 'l' }` (`normalizeLayout` + per-tile width/height constraints locking `hero` and `countdown` to Wide), updated `HomeScreen.tsx`, `CountdownTile.tsx`, `NextUpTile.tsx`, and `CrewTile.tsx` to adapt by `w`/`h`, and updated `AdminLayoutTab.tsx` with size selectors, live 390px mini-preview grid, and Reset
- [x] Extended `scripts/smoke-admin.mjs` with round-trip verification of the extended `'appearance'` and `'layout'` JSON shapes in `site_settings`

## Phase 15 — Simplified 10-Second Pay Flow, Batch Auto-Split & Downloadable QR (Complete)
- [x] Added `Payment.batchId` and `src/lib/payments.ts` (`summarize`, `computeChargeBreakdown`, `previewSplit`, `groupBatches`, `formatSplitText`) with 2-decimal rounding and matching open-charge allocation rules (`firstChargeId`, then earliest due date, remainder -> `Extra credit`)
- [x] Added `submitPaymentAuto`, `updateMyPaymentBatch`, and `deleteMyPaymentBatch` to `TripRepo`, `supabaseRepo.ts`, and `mockRepo.ts` (matching split algorithm in TypeScript for DEV) plus complete RPC error mapping in `src/lib/errors.ts` (`bad_amount`, `bad_method`, `bad_date`, `charge_not_found`, `too_many_pending`, `payment_not_editable`, `not_admin`, `guest_not_found`)
- [x] Rebuilt `PayScreen.tsx` & `PaymentSheet.tsx`: plain-English balance card (`Still to pay`, `All paid`, `You're Rs X ahead`, three plain lines, two-colour progress bar), `Pay Rs X` / `I already paid` buttons, compact `"What you owe"` rows, `"Your payments"` batch cards (`Waiting for organiser` / `Confirmed` / `Not accepted`, `Edit` / `Delete` / `Add again`), unified 10-second `PaymentSheet` (`Pay now` / `I already paid`, optional `"Choose which expense first"` when >1 open charge, compact UPI return check banner, success confirmation view), and 20s polling + optimistic updates
- [x] Added `src/lib/qrImage.ts` (`buildQrImageBlob` 1080x1350 navy+gold PNG canvas via `QRCode.toCanvas`, `saveQrImageBlob` using `navigator.share({ files })` or anchor download) and simplified `UpiPayControls.tsx` (`Open UPI app` Android, 4 iOS apps, Desktop QR, `Copy UPI ID`, `Copy amount`, `Show QR`, `Include amount` toggle, `Save QR image`)
- [x] Updated `AdminPaymentsTab.tsx` & `adminRepo.ts`: grouped `"Awaiting confirmation"` queue by `batch_id` (`Confirm`, `Reject`, multi-select bulk confirm, per-row `Adjust` & confirm), `admin_add_payment` cash sheet with live split preview, and removed dead legacy single-row admin helpers
- [x] Extended `scripts/smoke.mjs` & `scripts/smoke-admin.mjs` with `submit_payment_auto`, `update_my_payment_batch`, `delete_my_payment_batch`, batch confirm, `admin_add_payment`, anonymous block, and cross-guest isolation checks

## Phase 16 — 5-Zone Poster Text Layout & Per-Line Placement Editor (Complete)
- [x] Extended `PosterCopyField` with `zone` (`top | upper | middle | lower | bottom`), `align` (`left | center | right`), and `size` (`s | m | l`) plus backward-compatible `normalizePosterCopy` defaults and `resetPosterCopyLayout` (`src/data/types.ts`, `src/data/index.ts`, `src/lib/siteConfig.ts`, `src/lib/posterCopy.ts`)
- [x] Replaced the `justify-between` flex stack in `src/components/Poster.tsx` with five fixed absolutely-anchored zone containers (`top: 0`, `upper: 27%`, `middle: 48%`, `lower: 69%`, `bottom: 0`) so hiding/showing any line never shifts other zones, stacking visible lines in fixed canonical order with per-line alignment and `0.85x / 1x / 1.2x` type scaling plus contained `preview` rendering for Admin
- [x] Upgraded `src/components/admin/AdminAppearanceTab.tsx` with `"Intro | Home"` preview switch, compact 5x3 `Position` placement pad + `Small / Medium / Large` size controls, `"Reset text layout"`, and live DOM bounding-box `"Overlaps with ..."` warning chips
- [x] Extended `scripts/smoke-admin.mjs` `'appearance'` round-trip check to assert persisted `zone`, `align`, and `size` fields on `poster.copy`
