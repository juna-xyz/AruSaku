import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// `vite preview` serves the production security headers, so e2e tests run under the real CSP.
const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[]
}
const securityHeaders = Object.fromEntries(
  vercel.headers.find((h) => h.source === '/(.*)')!.headers.map((h) => [h.key, h.value]),
)

// jsPDF lazily imports these for HTML/SVG rendering, which AruSaku never uses.
const unused = fileURLToPath(new URL('./src/export/unused.ts', import.meta.url))

export default defineConfig({
  resolve: { alias: { html2canvas: unused, canvg: unused, dompurify: unused } },
  worker: { format: 'es' },
  // Inlined `data:` assets would be blocked by the CSP.
  build: { assetsInlineLimit: 0 },
  preview: { headers: securityHeaders },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: '/',
        name: 'AruSaku',
        short_name: 'AruSaku',
        description: 'Kenali ke mana uangmu pergi. Catatan keuangan pribadi yang tersimpan di perangkatmu.',
        lang: 'id',
        start_url: '/',
        display: 'standalone',
        background_color: '#F6F3EA',
        theme_color: '#1F4D3A',
        categories: ['finance'],
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [{ name: 'Tambah transaksi', url: '/tambah' }],
      },
      // Everything is precached (including lazy export chunks) so reports work offline.
      // Workbox only manages Cache Storage; IndexedDB user data is never touched.
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        globIgnores: ['**/*-{cyrillic,cyrillic-ext,vietnamese}-*.woff2'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
