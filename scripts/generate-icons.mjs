import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = dirname(fileURLToPath(import.meta.url))
const outDir = resolve(__dirname, '../public/icons')
mkdirSync(outDir, { recursive: true })

function buildIconSvg({ size, maskable = false }) {
  const pad = maskable ? Math.round(size * 0.14) : Math.round(size * 0.05)
  const innerSize = size - pad * 2
  const scale = innerSize / 512
  const offset = pad

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <radialGradient id="bgGlow" cx="50%" cy="38%" r="65%">
      <stop offset="0%" stop-color="#182352" />
      <stop offset="65%" stop-color="#0E1533" />
      <stop offset="100%" stop-color="#0B1026" />
    </radialGradient>
    <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF0C2" />
      <stop offset="48%" stop-color="#D4AF37" />
      <stop offset="100%" stop-color="#A88424" />
    </linearGradient>
    <linearGradient id="ridgeCyan" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#22D3EE" stop-opacity="0" />
      <stop offset="50%" stop-color="#22D3EE" stop-opacity="0.7" />
      <stop offset="100%" stop-color="#FF2E93" stop-opacity="0.65" />
    </linearGradient>
  </defs>

  <rect width="${size}" height="${size}" fill="url(#bgGlow)" />

  <g transform="translate(${offset}, ${offset}) scale(${scale})">
    ${
      maskable
        ? ''
        : `<rect x="28" y="28" width="456" height="456" rx="92" fill="none" stroke="#D4AF37" stroke-opacity="0.34" stroke-width="3" />`
    }

    <!-- Subtle mountain ridge horizon below monogram -->
    <path
      d="M 96 364 L 184 298 L 242 334 L 314 276 L 416 364"
      fill="none"
      stroke="url(#ridgeCyan)"
      stroke-width="4"
      stroke-linecap="round"
      stroke-linejoin="round"
    />

    <!-- Editorial gold serif 'M' monogram -->
    <path
      d="M 114 352
         L 114 340
         C 132 338 140 330 140 308
         L 140 184
         C 140 162 132 154 114 152
         L 114 140
         L 178 140
         L 256 276
         L 334 140
         L 398 140
         L 398 152
         C 380 154 372 162 372 184
         L 372 308
         C 372 330 380 338 398 340
         L 398 352
         L 318 352
         L 318 340
         C 334 338 342 330 342 308
         L 342 192
         L 262 332
         L 250 332
         L 170 192
         L 170 308
         C 170 330 178 338 194 340
         L 194 352
         Z"
      fill="url(#goldGrad)"
    />

    <!-- Tiny crescent moon accent top-right -->
    <path
      d="M 392 92 A 18 18 0 1 0 412 118 A 14 14 0 1 1 392 92 Z"
      fill="#F4F1EA"
      fill-opacity="0.82"
    />
  </g>
</svg>
`.trim()
}

const targets = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon-180.png', size: 180, maskable: false },
]

for (const t of targets) {
  const svg = Buffer.from(buildIconSvg(t))
  const outPath = resolve(outDir, t.file)
  await sharp(svg)
    .resize(t.size, t.size)
    .flatten({ background: '#0B1026' })
    .png({ compressionLevel: 9 })
    .toFile(outPath)
  console.log(`Generated ${t.file} (${t.size}x${t.size})`)
}
