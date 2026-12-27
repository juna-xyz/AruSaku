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

for (const width of [320, 360, 390, 412, 768, 1024, 1440]) {
  test(`no horizontal overflow or clipped controls at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 768 ? 740 : 900 })
    await seed(page, 60)
    const check = async (name: string) => {
      const overflow = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth
        const root = document.querySelector('dialog[open]') ?? document.body
        return [...root.querySelectorAll<HTMLElement>('button, a, input, select, .amount, h1, h2')]
          .filter((el) => {
            const box = el.getBoundingClientRect()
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
