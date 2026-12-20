import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { SECURITY_HEADERS } from './security-headers.mjs'

export default defineConfig(({ mode }) => {
  // `npm run build:demo`: losse demoversie met fictieve gegevens, zonder cloud en zonder service worker.
  const demo = mode === 'demo'
  // Online onder een submap (bv. GitHub Pages: /mijn-klas/)? Zet dan BASE_PATH bij het bouwen.
  const base = demo ? './' : normalizeBase(process.env.BASE_PATH)
  return {
  base,
  define: demo
    ? {
        'import.meta.env.VITE_DEMO': JSON.stringify('true'),
        'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(''),
        'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(''),
      }
    : undefined,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Mijn Klas',
        short_name: 'Mijn Klas',
        description: 'Digitaal gedrags- en leerlingvolgsysteem voor de leerkracht.',
        lang: 'nl',
        dir: 'ltr',
        start_url: demo ? '/' : base,
        scope: demo ? '/' : base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#f5f6fb',
        theme_color: '#5b5bd6',
        categories: ['education', 'productivity'],
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // De volledige app (ook rapporten en instellingen) werkt offline.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: demo ? '/index.html' : `${base}index.html`,
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        // Gegevens van Supabase worden nooit door de service worker gecachet:
        // de app bewaart ze zelf in IndexedDB.
        navigateFallbackDenylist: [/^\/auth\//, /^\/rest\//],
      },
      devOptions: { enabled: false },
      disable: demo,
    }),
  ],
  // `npm run preview` gebruikt dezelfde beveiligingsheaders als de productiehosting.
  preview: { headers: SECURITY_HEADERS },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: demo ? 5000 : 900,
    // De demo wordt één zelfstandig HTML-bestand (zie scripts/inline-demo.mjs).
    assetsInlineLimit: demo ? 100_000_000 : 4096,
    rolldownOptions: {
      output: {
        // Bibliotheken in aparte bestanden: sneller laden en beter cachen bij updates.
        codeSplitting: demo ? false : {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            { name: 'charts', test: /node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|@reduxjs|redux|immer|reselect|es-toolkit|decimal\.js-light)[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            { name: 'data', test: /node_modules[\\/](dexie|dexie-react-hooks|date-fns)[\\/]/ },
          ],
        },
      },
    },
  },
}
})

/** Maakt van '', 'mijn-klas' of '/mijn-klas' een geldig Vite-basispad zoals '/mijn-klas/'. */
function normalizeBase(value: string | undefined): string {
  const trimmed = (value ?? '').trim().replace(/^\/+|\/+$/g, '')
  return trimmed ? `/${trimmed}/` : '/'
}
