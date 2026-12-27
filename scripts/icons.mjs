// Renders the PWA PNG icons from favicon.svg with the Chromium that Playwright already provides.
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8')
// Full-bleed background with the glyph inside the maskable safe zone.
const maskable = svg
  .replace('rx="112" ', '')
  .replace('<path', '<g transform="translate(56 56) scale(0.78)"><path')
  .replace('</svg>', '</g></svg>')
const out = [
  ['icon-192.png', svg, 192],
  ['icon-512.png', svg, 512],
  ['icon-maskable-512.png', maskable, 512],
  ['apple-touch-icon.png', svg.replace('rx="112" ', ''), 180],
]

const browser = await chromium.launch()
const page = await browser.newPage()
for (const [name, source, size] of out) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${source}`,
  )
  await page.screenshot({
    path: new URL(`../public/${name}`, import.meta.url).pathname,
    omitBackground: true,
  })
}
await browser.close()
