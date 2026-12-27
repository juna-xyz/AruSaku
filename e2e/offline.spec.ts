import { addTransaction, expect, open, test } from './fixtures'

test('reopens, records and exports while offline, keeping data across the update check', async ({
  page,
  context,
}) => {
  await open(page)
  await addTransaction(page, { amount: '15000', category: 'Makanan', note: 'online' })
  // Wait until the service worker controls the page and everything is precached.
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Beranda' })).toBeVisible()
  await addTransaction(page, { amount: '20000', category: 'Makanan', note: 'offline' })
  await page.reload()
  await expect(page.getByRole('button', { name: /offline/ })).toBeVisible()

  // License texts ship with the app, so they open offline; other file paths never get the app shell.
  const licenses = await context.newPage()
  await licenses.goto('/licenses.txt')
  await expect(licenses.locator('body')).toContainText('SIL OPEN FONT LICENSE')
  await expect(licenses.locator('body')).toContainText('## dexie ')
  await expect(licenses.goto('/tidak-ada.json')).rejects.toThrow(
    /ERR_INTERNET_DISCONNECTED|NS_ERROR_OFFLINE|WebKit encountered/,
  )
  await licenses.close()

  // Lazy routes and export libraries must work from the cache alone.
  await page.goto('/laporan')
  await page.getByText('Ekspor', { exact: true }).click()
  for (const format of ['PDF', 'Excel', 'CSV']) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: new RegExp(`Ekspor ${format}`) }).click(),
    ])
    expect(download.suggestedFilename()).toMatch(/arusaku-laporan-/)
  }
})

test('the manifest is installable', async ({ page, request }) => {
  await page.goto('/')
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest).toMatchObject({ name: 'AruSaku', display: 'standalone', start_url: '/' })
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true)
})
