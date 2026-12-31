import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { addTransaction, expect, open, test } from './fixtures'

const PIN = '246810'
const lockScreen = (page: Page) => page.getByRole('dialog', { name: 'AruSaku terkunci' })

async function turnOn(page: Page) {
  await page.goto('/pengaturan')
  await page.getByRole('switch', { name: /Kunci aplikasi/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Buat PIN' })
  await dialog.getByLabel('PIN baru').fill(PIN)
  await dialog.getByLabel('Ulangi PIN').fill('111111')
  await expect(dialog.getByRole('button', { name: 'Aktifkan kunci' })).toBeDisabled()
  await dialog.getByLabel('Ulangi PIN').fill(PIN)
  await dialog.getByRole('button', { name: 'Aktifkan kunci' }).click()
  await expect(page.getByRole('switch', { name: /Kunci aplikasi/ })).toBeChecked()
}

/** Playwright pages never become hidden by themselves. */
const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)

test('the lock hides everything until the right PIN is entered', async ({ page }) => {
  await open(page)
  await addTransaction(page, { amount: '45000', category: 'Makanan', note: 'catatan pribadi' })
  await turnOn(page)

  // The PIN itself is nowhere in storage.
  const stored = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('arusaku')
      request.onsuccess = () => resolve(request.result)
    })
    const rows = await new Promise((resolve) => {
      const request = db.transaction('settings').objectStore('settings').getAll()
      request.onsuccess = () => resolve(request.result)
    })
    db.close()
    return JSON.stringify([rows, { ...localStorage }])
  })
  expect(stored).toContain('ciphertext')
  expect(stored).not.toContain(PIN)

  await page.goto('/transaksi')
  const lock = lockScreen(page)
  await expect(lock).toBeVisible()
  await expect(page.getByText('catatan pribadi')).toHaveCount(0)
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(lock).toBeVisible()

  await lock.getByLabel('PIN').fill('000000')
  await lock.getByRole('button', { name: 'Buka kunci' }).click()
  await expect(lock.getByRole('alert')).toHaveText('PIN salah')
  await lock.getByLabel('PIN').fill(PIN)
  await lock.getByRole('button', { name: 'Buka kunci' }).click()
  await expect(lock).toBeHidden()
  await expect(page.getByRole('button', { name: /catatan pribadi/ })).toBeVisible()
})

test('repeated wrong PINs have to wait, also after a reload', async ({ page }) => {
  await open(page)
  await turnOn(page)
  await page.reload()
  const lock = lockScreen(page)
  for (let i = 0; i < 5; i++) {
    await lock.getByLabel('PIN').fill('999999')
    await lock.getByRole('button', { name: 'Buka kunci' }).click()
    await expect(lock.getByLabel('PIN')).toHaveValue('')
  }
  await page.reload()
  await lock.getByLabel('PIN').fill(PIN)
  await lock.getByRole('button', { name: 'Buka kunci' }).click()
  await expect(lock.getByRole('alert')).toContainText('Terlalu banyak percobaan')
})

test('leaving locks at once when asked to, and keeps what was being typed', async ({ page }) => {
  await open(page)
  await turnOn(page)
  await page.getByLabel('Kunci otomatis').selectOption('0')
  await page.goto('/')
  const lock = lockScreen(page)
  await lock.getByLabel('PIN').fill(PIN)
  await lock.getByRole('button', { name: 'Buka kunci' }).click()

  await page
    .getByRole('button', { name: /^Tambah/ })
    .first()
    .click()
  await page.getByLabel('Nominal', { exact: true }).fill('12345')
  await setHidden(page, true)
  await setHidden(page, false)
  await expect(lock).toBeVisible()
  await expect(page.getByLabel('Nominal', { exact: true })).toBeHidden()
  await lock.getByLabel('PIN').fill(PIN)
  await lock.getByRole('button', { name: 'Buka kunci' }).click()
  await expect(page.getByLabel('Nominal', { exact: true })).toHaveValue('12.345')
})

test('a dialog that opens behind the lock does not take its place', async ({ page }) => {
  await open(page)
  await turnOn(page)
  await page.reload()
  const lock = lockScreen(page)
  await expect(lock).toBeVisible()
  await page.evaluate(() => {
    const late = document.createElement('dialog')
    late.textContent = 'Terlambat'
    document.body.append(late)
    late.showModal()
  })
  await lock.getByLabel('PIN').click()
  await page.keyboard.type(PIN)
  await page.keyboard.press('Enter')
  await expect(lock).toBeHidden()
})

test('a lock set in another tab keeps what is being typed in this one', async ({ page, context }) => {
  await open(page)
  const other = await context.newPage()
  await other.goto('/tambah')
  const amount = other.getByLabel('Nominal', { exact: true })
  await amount.fill('48500')
  await turnOn(page)
  await page.getByLabel('Kunci otomatis').selectOption('0')
  const lock = lockScreen(other)
  // The other tab hears of the new settings a moment later.
  await expect(async () => {
    await setHidden(other, true)
    await setHidden(other, false)
    await expect(lock).toBeVisible({ timeout: 300 })
  }).toPass()
  await lock.getByLabel('PIN').fill(PIN)
  await lock.getByRole('button', { name: 'Buka kunci' }).click()
  await expect(lock).toBeHidden()
  await expect(amount).toHaveValue('48.500')
})

test('the error screen hands over the records only for the right PIN', async ({ page: first, context }) => {
  await open(first)
  await addTransaction(first, { amount: '52000', category: 'Makanan', note: 'rahasia' })
  await turnOn(first)
  await first.close()
  // A page of its own, because the failure is also reported in the console.
  const page = await context.newPage()
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open
    IDBFactory.prototype.open = function (name, version) {
      if (version) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
      return open.call(this, name)
    }
  })
  await page.goto('/')
  const save = page.getByRole('button', { name: 'Selamatkan data ke file' })
  page.once('dialog', (dialog) => dialog.accept('999999'))
  await save.click()
  await expect(page.getByText('Kunci tidak terbuka')).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept(PIN))
  await Promise.all([page.waitForEvent('download'), save.click()])
})

test('turning the lock off needs the PIN', async ({ page }) => {
  await open(page)
  await turnOn(page)
  const toggle = page.getByRole('switch', { name: /Kunci aplikasi/ })
  await toggle.click()
  const dialog = page.getByRole('dialog', { name: 'Matikan kunci aplikasi' })
  await dialog.getByLabel('PIN saat ini').fill('135790')
  await dialog.getByRole('button', { name: 'Matikan' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('PIN salah')
  await dialog.getByLabel('PIN saat ini').fill(PIN)
  await dialog.getByRole('button', { name: 'Matikan' }).click()
  await expect(toggle).not.toBeChecked()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Pengaturan' })).toBeVisible()
})
