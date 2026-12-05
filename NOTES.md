# Design Decisions, Defaults & Assumptions

## Real Trip Configuration & Estimated Times (`src/data/trip.ts`)
- **Trip identity**: Groom `Monty`, title `"Monty's Bachelor Weekend"`, villa `The Lake Hideout`, location `Bhimtal, Uttarakhand`, meeting point `"Monty's den"`, Google Maps search link `https://www.google.com/maps/search/?api=1&query=The+Lake+Hideout+Bhimtal+Uttarakhand`.
- **Estimated & assumed timestamps**:
  - `departIso`: `2026-12-11T10:00:00+05:30` (explicit convoy departure / countdown target).
  - `arriveIso`: `2026-12-11T18:00:00+05:30` (**ESTIMATE** — ~7.5h drive with lunch + Haldwani/Kathgodam supplies stop).
  - `leaveIso`: `2026-12-13T09:30:00+05:30` (**ESTIMATE** — after 08:00 breakfast and pack/checkout).
  - `homeIso`: `2026-12-13T18:00:00+05:30` (**ESTIMATE** — evening return).
  - `rsvpDeadlineIso`: `2026-12-06T23:59:00+05:30` (assumed 5 days before departure).
  - Explicit ISO schedule items across Fri 11–Sun 13 Dec (`13:30` lunch, `16:15` Haldwani/Kathgodam supplies, `18:00` villa arrival, Day 2 `21:30` **NEON NIGHT**, Day 3 `09:30` departure, `18:00` home) are easy to edit in `SCHEDULE_ITEMS`.
- **Bracketed placeholders kept**: `listingUrl: '[LISTING URL]'`, `address: '[ADDRESS]'`, `hostPhone: '[PHONE]'`, `organiserPhone: '[PHONE]'`, `upiId: '[UPI ID]'`, and crew names `[NAME 2]`..`[NAME 9]`.

## Moments Uploads & Image Pipeline (`src/lib/image.ts`, `src/data/photoStore.ts`)
- **Client-side compression**: `processImageFile()` validates `image/*` and `<= 25 MB`, decodes via `createImageBitmap(..., { imageOrientation: 'from-image' })`, draws onto fresh `<canvas>` elements (stripping EXIF/GPS metadata), and encodes `display` (`<= 1600px` long edge, WebP `q0.78`) + `thumb` (`<= 480px` long edge, WebP `q0.7`), checking `blob.type === 'image/webp'` and falling back to `image/jpeg` on unsupported browsers (e.g., older iOS).
- **IndexedDB persistence**: `photoStore.ts` persists `{ displayBlob, thumbBlob, metadata }` in IndexedDB (`bachparty-moments-db`, `try/catch`) with an automatic in-memory `Map` fallback; `MockTripRepo` enforces a **30 photos per guest** cap and owner-only `deletePhoto()`.
- **Official curated images (`public/media/official/`)**: Never recompressed by the client pipeline; documented in `public/media/official/README.md` (`1600x1000`, WebP/JPEG `q85`). Gradient art placeholders remain active until real images are added.

## Polish, Performance & Production Cleanup
- **Intro cadence**: Intro poster displays once per device every **12 hours** (`bachparty.intro.lastSeenAt.v1` in `localStorage`, `try/catch`).
- **Auto Neon Night theme**: Automatically activates from `2026-12-12T20:00:00+05:30` to `2026-12-13T04:00:00+05:30`, with a manual `"Neon Night"` toggle in `PlanScreen`.
- **Low-end & reduced-motion guard (`src/lib/perf.ts`)**: When `prefers-reduced-motion` is enabled or `navigator.hardwareConcurrency <= 4`, star count drops (`58` -> `24`), parallax/shimmer/sweeps/shooting-star/aurora animations stop, and `.low-end-mode` removes extra `backdrop-filter` blur.
- **AA contrast**: `--color-muted` bumped to `#B8C0D8` for >6:1 contrast against `#0B1026`/`#121A3D`.
- **DEV-only tree-shaking**: `DevSessionBar` and mock code helper hints are strictly gated behind `import.meta.env.DEV` so Vite strips them from `dist/`.
- **Added dependencies**: `@fontsource/playfair-display`, `@fontsource/inter` (self-hosted offline fonts), `@supabase/supabase-js` (Supabase Auth, PostgREST & Storage client), `fflate` (client-side ZIP archive builder for admin `"Download all (ZIP)"` inside the lazy `#/admin` chunk), plus stack packages `tailwindcss`, `@tailwindcss/vite`, `framer-motion`, `react-router`, `lucide-react`.

## Supabase Data Layer (`src/lib/supabase.ts`, `src/data/supabaseRepo.ts`, `src/data/tripSettings.tsx`)
- **Client & routing**: `createClient` configured with `persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: false` (compatible with `HashRouter`). `.env.example` documents `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (no `service_role` key anywhere).
- **Production bundle isolation**: Sample invite codes and mock seed data live in `src/data/mockData.ts` / `src/data/mockRepo.ts`, imported dynamically only inside `import.meta.env.DEV` when Supabase env vars are missing. Verified `CREW24K9` and `MNTY26GR` are absent from `dist/`.
- **Settings & privacy**: `useTripSettings()` renders public defaults immediately, merges `site_settings` (`'trip'`) and (when logged in) `member_settings` (`'trip_private'`), treats empty strings as placeholders, and strips `address`, `mapsUrl`, `listingUrl`, `hostPhone`, `organiserPhone`, and `upiId` while logged out. `StaySheet` prompts logged-out visitors to enter their invite code.
- **Polling refresh**: `usePollingRefresh()` refreshes guests, polls, and schedule every 20s while `document.visibilityState === 'visible'` and on window focus (no Realtime).
- **Live DB grants note from `scripts/smoke.mjs`**: Running `node --env-file=.env.local scripts/smoke.mjs` passed `auth.signInAnonymously` and `crew_public` (`15 rows, no invite_code`), while `guests`, `charges`, and `site_settings` returned `permission denied for table ...` because `supabase/schema.sql` grants `SELECT` on the views (`crew_public`, `poll_results`) but relies on default schema privileges for the base tables. Run these grants in Supabase SQL Editor alongside `supabase/seed_schedule.sql`:
  ```sql
  grant select on public.site_settings, public.schedule_items, public.polls, public.poll_options, public.photos to anon, authenticated;
  grant select on public.guests, public.member_settings, public.charges, public.poll_votes to authenticated;
  grant delete on public.photos to authenticated;
  ```

## Moments Storage, Viewer Download & Photo Smoke Test
- **Storage layout & caching**: Display and thumbnail images are uploaded to `moments` at `${guestId}/${uuid}.${ext}` and `${guestId}/${uuid}_t.${ext}` (`ext` derived from `blob.type`: `webp` or `jpg`) with `cacheControl: '31536000'` and `upsert: false`. If `add_photo` fails (e.g., `photo_limit`), both objects are removed from storage and a friendly error toast is shown.
- **Gallery-ready JPEG download**: `downloadImageAsJpeg()` (`src/lib/image.ts`) fetches the display image (`mode: 'cors'`), re-encodes to `image/jpeg` (`q0.92`) on a `<canvas>`, and calls `navigator.share({ files })` when `navigator.canShare({ files })` is true (so iOS shows "Save Image"), falling back to an `<a download>` object URL named `monty-weekend-<n>.jpg`.
- **Polling & viewer stability**: `MomentsScreen` polls `listPhotos()` every 20s while visible (`usePollingRefresh`), increments the `"N new photos"` pill for newly discovered IDs, and tracks the open viewer photo by `id` (`viewerItemId`) so background updates never shift the viewed frame.
- **Smoke test**: `node --env-file=.env.local scripts/smoke-photos.mjs <INVITE_CODE>` verifies anonymous auth, `claim_guest`, RLS blocking uploads to another guest's folder, display + `_t` uploads, `add_photo`, `photos` + `crew_public(name)` listing, and DB-first delete + `storage.remove`.

## Hidden Admin Area (`#/admin`, `src/data/adminRepo.ts`)
- **Session replacement**: Because `adminRepo` shares the same Supabase client (`persistSession: true` in `localStorage`), signing in as admin at `#/admin` replaces any active anonymous guest session in that browser. To use the guest view again on the same browser, sign out of `#/admin` and re-enter an invite code (or use a private window).
- **Code splitting & isolation**: `#/admin` is loaded via `React.lazy(() => import('./screens/AdminScreen'))` in `src/App.tsx` and is never linked from guest screens, so guests never download `AdminScreen` or `adminRepo.ts`.
- **Split helper rounding**: Whole-rupee totals distribute `Math.floor(total / count)` with `+₹1` to the first `total % count` paying guests (decimal totals split in paise) so the sum always equals the entered total.
- **Admin smoke test**: `node --env-file=.env.local scripts/smoke-admin.mjs` reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env.local` (never `VITE_`-prefixed, so credentials never enter the client bundle).
- **IST timestamps & ZIP export**: Admin `Details`, `Polls`, and `Schedule` `datetime-local` inputs convert deterministically to/from IST (`+05:30`) regardless of browser timezone (`isoToIstLocalInput` / `istLocalInputToIso`). Admin `"Download all (ZIP)"` uses `fflate.zip` with `{ level: 0 }` (store-only for already-compressed JPEG/WebP) and fetches display images with concurrency `4`.
- **Schedule portal modal & z-index layering**: `AdminScheduleTab` renders its add/edit modal via `createPortal(..., document.body)` at `z-[80]` (escaping `<motion.main>` transform/scroll context so Edit/Add never opens off-screen), with `ToastProvider` bumped to `z-[95]` so validation and RPC error toasts remain visible above modals.
- **Calendar feed (`api/calendar.ics.ts`, `src/lib/calendar.ts`, `src/components/CalendarSheet.tsx`)**: Production `"Apple / Outlook"` requests `/api/calendar.ics` (all events) or `/api/calendar.ics?id=<uuid>` (single Plan item), reading `schedule_items` and `site_settings` (`'trip'`) from Supabase REST with `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`. In `import.meta.env.DEV`, `CalendarSheet` falls back to generating the RFC 5545 `.ics` in the browser via `buildIcsCalendar()`.
- **Custom Payment Splitter**: `AdminPaymentsTab` `"Custom"` audience + `"Custom amounts"` mode tracks allocations in integer paise (`remainingPaise === 0`) to prevent floating-point drift when enabling `Create`.
- **Site Appearance, Covers & Poster Pipeline (`src/lib/image.ts`, `src/lib/siteConfig.ts`)**: `processCoverFile` encodes up to 1600px long edge (WebP q=0.85 with JPEG fallback); `processPosterFile` starts at 2400px with q=0.9 locked and steps down max dimensions (`2400, 2048, 1792, 1536, 1280`) only if needed to stay under 3 MB (never lowering quality below 0.9). `measureLuminance` averages luminance in canvas (`0..1`) to suggest scrim strength. Covers/posters upload to public bucket `'covers'` under `site/<slot>/<uuid>.<ext>` (`cacheControl: '31536000'`); replaced/removed paths are deleted from storage after saving `'appearance'` in `site_settings`.
- **Public Customization Keys (`site_settings`)**: `'appearance'`, `'texts'`, and `'layout'` are stored as JSON in `site_settings` (public read, admin write via `upsert` on `key`) and fetched via `repo.getSiteConfig()` without requiring guest login. `normalizeAppearance`, `normalizeTexts`, and `normalizeLayout` in `src/lib/siteConfig.ts` merge stored configs with safe defaults.
- **Text Overrides (`src/lib/texts.ts`)**: `TEXT_REGISTRY` holds curated UI copy defaults grouped by screen (`Poster`, `Home`, `Countdown`, `Sheets`, `Plan`, `Moments`, `Pay & Pass`). `useText(id)` trims non-empty overrides and falls back to `TEXT_REGISTRY[id].default` if missing or blank so empty overrides never break the UI.
