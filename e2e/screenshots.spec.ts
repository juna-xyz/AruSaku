import type { Page } from '@playwright/test'
import { expect, seed, test } from './fixtures'

/** `SHOTS=1 npx playwright test screenshots` refreshes docs/screenshots with synthetic data. */
test.skip(!process.env.SHOTS, 'only when refreshing screenshots')
test.use({ deviceScaleFactor: 2 })

const views = [
  { name: 'beranda', path: '/' },
  { name: 'transaksi', path: '/transaksi' },
  { name: 'laporan', path: '/laporan' },
  { name: 'tambah', path: '/tambah' },
]

async function shoot(page: Page, path: string, file: string) {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.waitForTimeout(400)
  await page.screenshot({ path: `docs/screenshots/${file}.png` })
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`mobile ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 390, height: 844 })
    await seed(page, 90)
    for (const view of views) await shoot(page, view.path, `${view.name}-${colorScheme}`)
  })
}

test('desktop', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'id-ID' })
  const page = await context.newPage()
  await seed(page, 90)
  await shoot(page, '/', 'beranda-desktop')
  await context.close()
})
