# Official Curated Images

Place curated high-resolution trip highlights in this folder (`public/media/official/`).

## Format Guidelines
- **Dimensions**: `1600x1000` (16:10 landscape) or matching portrait/square crops
- **Encoding**: WebP or JPEG at quality `85` (`q85`)
- **Handling**: Curated assets in `public/media/official/` are served statically and are **never recompressed** by the client-side upload pipeline (`src/lib/image.ts`).
- **Sourcing**: Only use owned/crew photography or local gradient/SVG art—never scrape or hotlink third-party images.
