import { expect, seed, test } from './fixtures'

const ROUTES = [
  '/',
  '/transaksi',
  '/laporan',
  '/lainnya',
  '/dompet',
  '/anggaran',
  '/target',
  '/kategori',
  '/berulang',
  '/sampah',
  '/backup',
  '/pengaturan',
  '/tentang',
  '/privasi',
]

for (const [width, text] of [
  [280, 1],
  [320, 1],
  [360, 1],
  [390, 1],
  [412, 1],
  [768, 1],
  [1024, 1],
  [1440, 1],
  // WCAG 1.4.4: text twice as large, as people with low vision set it.
  [360, 2],
] as const) {
  test(`no horizontal overflow or clipped controls at ${width}px, text ${text * 100}%`, async ({ page }) => {
    await page.addInitScript((size) => {
      new MutationObserver((_, me) => {
        document.documentElement.style.fontSize = `${size * 100}%`
        me.disconnect()
      }).observe(document, { childList: true })
    }, text)
    await page.setViewportSize({ width, height: width < 768 ? 740 : 900 })
    await seed(page, 60)
    const check = async (name: string) => {
      const overflow = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth
        const root = document.querySelector('dialog[open]') ?? document.body
        return [...root.querySelectorAll<HTMLElement>('button, a, input, select, .amount, h1, h2')]
          .filter((el) => {
            const box = el.getBoundingClientRect()
            // A wide table may scroll inside its own box.
            if (el.closest('.overflow-x-auto table')) return false
            return box.width > 1 && (box.right > limit + 1 || box.left < -1)
          })
          .map((el) => `${el.tagName} ${el.textContent?.slice(0, 40)}`)
          .concat(document.documentElement.scrollWidth > limit ? ['page scrolls sideways'] : [])
      })
      expect(overflow, `${name} at ${width}px`).toEqual([])
    }
    for (const route of ROUTES) {
      await page.goto(route)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await check(route)
    }
    await page.goto('/tambah')
    await expect(page.getByRole('dialog')).toBeVisible()
    await check('quick add')
  })
}
