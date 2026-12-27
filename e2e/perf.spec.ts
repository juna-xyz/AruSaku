import { expect, seed, test } from './fixtures'

/**
 * `PERF=1 npx playwright test perf --workers=1` measures the production build with a 4x slower
 * CPU. Numbers are printed, not asserted, because they depend on the host machine.
 */
test.skip(!process.env.PERF, 'only when measuring performance')

for (const count of [100, 1_000, 10_000]) {
  test(`${count} transactions`, async ({ page }) => {
    test.setTimeout(400_000)
    await seed(page, count)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    const result: Record<string, number> = {}
    const time = async (label: string, run: () => Promise<unknown>) => {
      const start = Date.now()
      await run()
      result[label] = Date.now() - start
    }

    await time('beranda', async () => {
      await page.goto('/')
      await expect(page.getByRole('region', { name: 'Total saldo' })).toBeVisible()
    })
    await time('transaksi', async () => {
      await page.getByRole('link', { name: 'Transaksi', exact: true }).click()
      await expect(page.getByRole('button', { name: /Rp/ }).first()).toBeVisible()
    })
    await time('cari', async () => {
      await page.getByLabel('Cari transaksi').fill('catatan 8')
      await expect(page.getByRole('button', { name: /Contoh catatan 8/ }).first()).toBeVisible()
    })
    await time('buka_form', async () => {
      await page.getByRole('button', { name: 'Tambah', exact: true }).click()
      await expect(page.getByLabel('Nominal', { exact: true })).toBeFocused()
    })
    await time('simpan', async () => {
      await page.keyboard.type('12000')
      await page.keyboard.press('Enter')
      await expect(page.getByRole('dialog')).toHaveCount(0)
    })
    await time('laporan', async () => {
      await page.getByRole('link', { name: 'Laporan', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Tren arus kas' })).toBeVisible()
    })
    await page.getByText('Ekspor', { exact: true }).click()
    await page.getByLabel('Dari').fill('2000-01-01')
    for (const format of ['PDF', 'Excel', 'CSV']) {
      await time(`ekspor_${format.toLowerCase()}`, () =>
        Promise.all([
          page.waitForEvent('download', { timeout: 300_000 }),
          page.getByRole('button', { name: new RegExp(`Ekspor ${format}`) }).click(),
        ]),
      )
    }
    process.stdout.write(`PERF ${count} ${JSON.stringify(result)}\n`)
  })
}
