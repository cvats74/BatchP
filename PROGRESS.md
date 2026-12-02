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
