import { appendFile, cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preview, type PreviewServer } from 'vite'
import { addTransaction, expect, open, test } from './fixtures'

// A private copy of the build on its own port, so the service worker can be changed mid-test.
const PORT = 4174
let dir: string
let server: PreviewServer

test.use({ baseURL: `http://localhost:${PORT}` })

test.beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'arusaku-update-'))
  await cp('dist', join(dir, 'dist'), { recursive: true })
  // Its own root: Vite allows only one preview server per project, and the suite already runs one.
  server = await preview({
    configFile: false,
    root: dir,
    build: { outDir: 'dist' },
    preview: { port: PORT, strictPort: true },
  })
})

test.afterAll(async () => {
  await server.close()
  await rm(dir, { recursive: true, force: true })
})

test('announces a new version and keeps the data after updating', async ({ page, context }) => {
  await open(page)
  await addTransaction(page, { amount: '15000', category: 'Makanan', note: 'sebelum update' })
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

  // A second tab with a half-filled form must survive the first tab accepting the update.
  const other = await context.newPage()
  await other.goto('/tambah')
  await other.getByLabel('Nominal', { exact: true }).fill('777')

  await appendFile(join(dir, 'dist', 'sw.js'), '\n// next release')
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())

  const apply = page.getByRole('button', { name: 'Muat ulang' })
  await expect(apply).toBeVisible()
  await Promise.all([page.waitForEvent('load'), apply.click()])
  await expect(page.getByRole('button', { name: /sebelum update/ })).toBeVisible()
  await expect(apply).toBeHidden()

  await expect.poll(() => other.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  // Give an unwanted reload the chance to happen before checking that it did not.
  await other.waitForTimeout(1000)
  await expect(other.getByLabel('Nominal', { exact: true })).toHaveValue('777')
})
