import { appendFile, cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preview, type PreviewServer } from 'vite'
import { addTransaction, expect, open, test } from './fixtures'

// A private copy of the build on its own port, so the service worker can be changed mid-test.
// Workers run side by side, so each takes its own.
const PORT = 4174 + Number(process.env.TEST_PARALLEL_INDEX ?? 0)
let dir: string
let server: PreviewServer
/** The last file the service worker stores waits for this, so a test decides when installing ends. */
let stored = Promise.resolve()

test.use({ baseURL: `http://localhost:${PORT}` })

test.beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'arusaku-update-'))
  await cp('dist', join(dir, 'dist'), { recursive: true })
  // Its own root: Vite allows only one preview server per project, and the suite already runs one.
  server = await preview({
    configFile: false,
    plugins: [
      {
        name: 'slow-install',
        configurePreviewServer: ({ middlewares }) =>
          void middlewares.use((request, _response, next) =>
            request.url?.startsWith('/licenses.txt') ? void stored.then(() => next()) : next(),
          ),
      },
    ],
    root: dir,
    build: { outDir: 'dist' },
    preview: { port: PORT, strictPort: true },
  })
})

test.afterAll(async () => {
  await server.close()
  await rm(dir, { recursive: true, force: true })
})

test('being ready for offline use does not hide the answer to an action', async ({ page }) => {
  let finish = () => {}
  stored = new Promise((resolve) => (finish = resolve))
  await open(page)
  await addTransaction(page, { amount: '15000', category: 'Makanan', note: 'kunjungan pertama' })
  const undo = page.getByRole('status').getByRole('button', { name: 'Urungkan' })
  await expect(undo).toBeVisible()
  finish()
  await page.evaluate(() => navigator.serviceWorker.ready)
  // Give the notice the chance to appear before checking that it did not.
  await page.waitForTimeout(500)
  await expect(undo).toBeVisible()
})

test('a first visit can take an update as well', async ({ page }) => {
  await open(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  // Never reloaded, so no service worker controls this page and none will announce its successor.
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(false)
  await appendFile(join(dir, 'dist', 'sw.js'), '\n// a release during the first visit')
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())
  const apply = page.getByRole('button', { name: 'Muat ulang' })
  await Promise.all([page.waitForEvent('load'), apply.click()])
  await expect(page.getByRole('heading', { name: 'Beranda' })).toBeVisible()
  await expect(apply).toBeHidden()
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
