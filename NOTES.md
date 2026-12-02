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
- **Added dependencies**: `@fontsource/playfair-display`, `@fontsource/inter` (self-hosted offline fonts), plus stack packages `tailwindcss`, `@tailwindcss/vite`, `framer-motion`, `react-router`, `lucide-react`.
