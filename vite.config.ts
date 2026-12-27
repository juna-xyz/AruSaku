import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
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

// Bundled libraries require their license text to ship with the app. The list follows what is actually
// bundled (app and worker chunks); the font (imported from CSS) and the service worker are added by hand.
const shipped = new Set([
  '@fontsource-variable/plus-jakarta-sans',
  'tailwindcss',
  'workbox-core',
  'workbox-precaching',
  'workbox-routing',
  'workbox-strategies',
])

function thirdPartyLicenses(emit: boolean): Plugin {
  return {
    name: 'third-party-licenses',
    apply: 'build',
    generateBundle(_, bundle) {
      for (const chunk of Object.values(bundle))
        for (const id of chunk.type === 'chunk' ? chunk.moduleIds : []) {
          const name = id.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]
          if (name) shipped.add(name)
        }
      if (!emit) return
      const sections = [...shipped].sort().map((name) => {
        const dir = new URL(`./node_modules/${name}/`, import.meta.url)
        const pkg = JSON.parse(readFileSync(new URL('package.json', dir), 'utf8')) as {
          version: string
          license?: string
        }
        const file = readdirSync(dir).find((entry) => /^(licen[cs]e|copying)/i.test(entry))
        const text = file ? readFileSync(new URL(file, dir), 'utf8').trim() : ''
        return `## ${name} ${pkg.version} (${pkg.license ?? '?'})\n\n${text}\n`
      })
      // The PDF font is vendored in the source tree, so no package scan finds it.
      const font = readFileSync(new URL('./src/export/fonts/OFL.txt', import.meta.url), 'utf8').trim()
      sections.push(`## Noto Sans, Noto Sans Math, Noto Sans Symbols 2 (subset) (OFL-1.1)\n\n${font}\n`)
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: sections.join('\n') })
    },
  }
}

export default defineConfig({
  resolve: { alias: { html2canvas: unused, canvg: unused, dompurify: unused } },
  worker: { format: 'es', plugins: () => [thirdPartyLicenses(false)] },
  // Inlined `data:` assets would be blocked by the CSP.
  build: { assetsInlineLimit: 0 },
  preview: { headers: securityHeaders },
  plugins: [
    react(),
    tailwindcss(),
    thirdPartyLicenses(true),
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
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,ttf,webmanifest}', 'licenses.txt'],
        globIgnores: ['**/*-{cyrillic,cyrillic-ext,vietnamese}-*.woff2'],
        navigateFallback: '/index.html',
        // Real files must not be answered with the app shell.
        navigateFallbackDenylist: [/^[^?]*\.\w+(\?|$)/],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
