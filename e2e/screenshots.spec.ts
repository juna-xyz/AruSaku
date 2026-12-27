import { expect, seed, test } from './fixtures'

/** `SHOTS=1 npx playwright test screenshots` refreshes docs/screenshots with synthetic data. */
test.skip(!process.env.SHOTS, 'only when refreshing screenshots')
test.use({ deviceScaleFactor: 2 })

const views = [
  { name: 'beranda', path: '/' },
  { name: 'transaksi', path: '/transaksi' },
  { name: 'laporan', path: '/laporan' },
  { name: 'anggaran', path: '/anggaran' },
  { name: 'target', path: '/target' },
  { name: 'backup', path: '/backup' },
  { name: 'pengaturan', path: '/pengaturan' },
  { name: 'tambah', path: '/tambah' },
]

for (const colorScheme of ['light', 'dark'] as const) {
  test(`mobile ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 390, height: 844 })
    await seed(page, 90)
    for (const view of views) {
      await page.goto(view.path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForTimeout(400)
      await page.screenshot({ path: `docs/screenshots/${view.name}-${colorScheme}.png` })
    }
  })
}

test('desktop', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'id-ID' })
  const page = await context.newPage()
  await seed(page, 90)
  for (const view of views.slice(0, 3)) {
    await page.goto(view.path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: `docs/screenshots/${view.name}-desktop.png` })
  }
  await context.close()
})

test('empty state', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'docs/screenshots/onboarding.png' })
  await page.getByRole('button', { name: 'Saya Mengerti' }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'docs/screenshots/kosong.png' })
})
