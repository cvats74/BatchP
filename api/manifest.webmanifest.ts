import type { IncomingMessage, ServerResponse } from 'node:http'

const VALID_CODE_REGEX = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/

export function buildWebManifest(rawCode?: string | null) {
  const normalized = (rawCode ?? '').trim().toUpperCase()
  const startUrl = VALID_CODE_REGEX.test(normalized)
    ? `/?code=${normalized}`
    : '/'

  return {
    name: "Monty's Bachelor Weekend",
    short_name: "Monty's Trip",
    id: '/',
    start_url: startUrl,
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    theme_color: '#0B1026',
    background_color: '#0B1026',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}

export default function handler(
  req: IncomingMessage,
  res: ServerResponse,
): void {
  const url = new URL(req.url || '/', 'http://localhost')
  const code = url.searchParams.get('code')
  const manifest = buildWebManifest(code)

  res.statusCode = 200
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(`${JSON.stringify(manifest, null, 2)}\n`)
}
