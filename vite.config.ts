import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import manifestHandler from './api/manifest.webmanifest.ts'

function devManifestPlugin(): Plugin {
  return {
    name: 'dev-manifest-endpoint',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/manifest.webmanifest', (req, res) => {
        manifestHandler(req, res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [
    react(),
    tailwindcss(),
    devManifestPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: false,
      injectRegister: false,
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        navigateFallback: null,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'],
        globIgnores: [
          '**/AdminScreen-*.js',
          '**/AdminScreen-*.css',
          '**/sw*',
          '**/workbox-*',
        ],
        runtimeCaching: [
          {
            urlPattern: /\/api\/.*/i,
            handler: 'NetworkOnly',
            method: 'GET',
          },
          {
            urlPattern: /\/api\/.*/i,
            handler: 'NetworkOnly',
            method: 'POST',
          },
          {
            urlPattern: /^https:\/\/[^/]+\/auth\/.*/i,
            handler: 'NetworkOnly',
            method: 'GET',
          },
          {
            urlPattern: /^https:\/\/[^/]+\/auth\/.*/i,
            handler: 'NetworkOnly',
            method: 'POST',
          },
          {
            urlPattern: /^https:\/\/[^/]+\/rest\/v1\/rpc\/.*/i,
            handler: 'NetworkOnly',
            method: 'GET',
          },
          {
            urlPattern: /^https:\/\/[^/]+\/rest\/v1\/rpc\/.*/i,
            handler: 'NetworkOnly',
            method: 'POST',
          },
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'pages-navigation',
              networkTimeoutSeconds: 4,
              precacheFallback: {
                fallbackURL: '/index.html',
              },
            },
          },
          {
            urlPattern: ({ url }) =>
              /\/assets\/AdminScreen-.*\.(js|css)$/i.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'admin-runtime-chunk',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 7,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern:
              /^https:\/\/[^/]+\/rest\/v1\/(site_settings|schedule_items|crew_public|polls|poll_options|poll_results|photos)(\?.*)?$/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'supabase-rest-swr',
              expiration: {
                maxEntries: 80,
                maxAgeSeconds: 60 * 60 * 24 * 7,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern:
              /^https:\/\/[^/]+\/storage\/v1\/(object|render)\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'supabase-storage-images',
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
})
