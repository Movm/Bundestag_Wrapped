import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'
import { createRequire } from 'module'
import { editionAssetPatterns } from './pwa-cache-routes.ts'
import { devEditionsPlugin } from './dev-editions.ts'
import { coverShellPlugin } from './cover-shell.ts'

// Bump this only when the runtime-data cache schema changes. Workbox then removes
// the old named caches while leaving unrelated browser storage untouched.
// Same targets as apps/wrapped/node_modules/{react,react-dom}, resolved instead of hard-coded.
const localRequire = createRequire(import.meta.url)
const reactDir = path.dirname(localRequire.resolve('react/package.json'))
const reactDomDir = path.dirname(localRequire.resolve('react-dom/package.json'))

const editionCacheVersion = process.env.VITE_EDITION_CACHE_VERSION ?? 'edition-v2'
// Protected previews stay out of the public PWA cache (same registry rule as scripts/check-preview-auth.mjs).
const protectedEditionIds = (localRequire('./public/data/editions.json') as { editions: { id: string; status: string; access?: string }[] }).editions
  .filter(edition => edition.status === 'preview' && edition.access === 'basic-auth')
  .map(edition => edition.id)
const EDITION_ASSET_PATTERNS = editionAssetPatterns(protectedEditionIds)

export default defineConfig({
  plugins: [
    devEditionsPlugin(),
    coverShellPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'logo.png', 'cover-adler.webp', 'fonts/*.woff2'],
      manifest: {
        name: 'Bundestag Wrapped',
        short_name: 'BT Wrapped',
        description: 'Entdecke die Sprache des Bundestags mit interaktiven, editionsbasierten Statistiken.',
        theme_color: '#0e0a14',
        background_color: '#0e0a14',
        display: 'standalone',
        orientation: 'any',
        scope: '/',
        start_url: '/',
        lang: 'de',
        icons: [
          {
            src: '/icons/icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Let document navigations reach the network before serving the offline shell.
        // Otherwise Workbox maps "/" to the precached index before runtime routes run.
        directoryIndex: null,
        navigateFallback: null,
        // Edition URLs contain both the edition and its immutable dataVersion.
        // That makes CacheFirst safe without ever serving one edition's data for another.
        runtimeCaching: [
          {
            urlPattern: ({ request, sameOrigin, url }) => request.mode === 'navigate'
              && sameOrigin && !/^\/(?:zugang|data)(?:\/|$)/.test(url.pathname),
            handler: 'NetworkOnly',
            options: {
              precacheFallback: { fallbackURL: 'index.html' },
            },
          },
          {
            // Range responses are intentionally excluded: only bounded index/detail
            // resources enter the public PWA cache. Protected previews never match.
            urlPattern: EDITION_ASSET_PATTERNS.searchIndex,
            handler: 'CacheFirst',
            options: {
              cacheName: `speech-index-${editionCacheVersion}`,
              expiration: { maxEntries: 128, maxAgeSeconds: 60 * 60 * 24 * 7, purgeOnQuotaError: true },
            },
          },
          {
            urlPattern: EDITION_ASSET_PATTERNS.wrapped,
            handler: 'CacheFirst',
            options: {
              cacheName: `wrapped-data-${editionCacheVersion}`,
              expiration: {
                maxAgeSeconds: 60 * 60 * 24 * 7, // 1 week
              },
            },
          },
          {
            urlPattern: EDITION_ASSET_PATTERNS.speakers,
            handler: 'CacheFirst',
            options: {
              cacheName: `speaker-data-${editionCacheVersion}`,
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24 * 7, // 1 week
              },
            },
          },
          {
            urlPattern: EDITION_ASSET_PATTERNS.speeches,
            handler: 'CacheFirst',
            options: {
              cacheName: `speeches-data-${editionCacheVersion}`,
              expiration: {
                maxAgeSeconds: 60 * 60 * 24 * 7, // 1 week
              },
            },
          },
          {
            urlPattern: EDITION_ASSET_PATTERNS.rankings,
            handler: 'CacheFirst',
            options: {
              cacheName: `words-data-${editionCacheVersion}`,
              expiration: {
                maxAgeSeconds: 60 * 60 * 24 * 7, // 1 week
              },
            },
          },
          {
            urlPattern: /\/fonts\/.*\.woff2$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'fonts',
              expiration: {
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
            },
          },
        ],
        // Pre-cache critical assets
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        // Don't pre-cache large JSON files (they'll be runtime cached). The
        // password page (/zugang/) is served by nginx, never from the cache.
        globIgnores: ['**/speeches_*.json', '**/words_index.json', '**/word_rankings.json', 'zugang/**'],
      },
    }),
  ],
  resolve: {
    // Always resolve one app-local React instance for web dependencies and peers.
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    manifest: true,
    rollupOptions: {
      output: {
        // Vite 8's bundler only accepts the function form of manualChunks.
        manualChunks: (id) => {
          if (!id.includes('node_modules')) return
          if (/[\\/](react|react-dom|react-router)[\\/]/.test(id)) return 'vendor-react'
          if (id.includes('@tanstack')) return 'vendor-query'
          if (/[\\/]motion[\\/]/.test(id)) return 'vendor-motion'
          if (id.includes('lucide-react')) return 'vendor-icons'
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    // Hoisted installs (apps/wrapped-app pins another React at the root) give
    // dependencies their own React copies; inline them so the alias below applies.
    server: { deps: { inline: [/node_modules/] } },
    alias: [
      // CJS entry (exports "node") would require its own nested React; take the ESM build so the aliases below apply.
      { find: /^lucide-react$/, replacement: 'lucide-react/dist/esm/lucide-react.mjs' },
      { find: /^react$/, replacement: reactDir },
      { find: /^react\/(.*)$/, replacement: reactDir + '/$1' },
      { find: /^react-dom$/, replacement: reactDomDir },
      { find: /^react-dom\/(.*)$/, replacement: reactDomDir + '/$1' },
    ],
  },
})
