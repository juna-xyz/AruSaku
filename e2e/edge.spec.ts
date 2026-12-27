import { createHash } from 'node:crypto'
import type { Page } from '@playwright/test'
import { expect, importBackup, open, seed, syntheticBackup, test } from './fixtures'

const HUGE = 999_999_999_999
const LONG = 'W'.repeat(40)

/** A backup with the longest values the app accepts. */
function extremeBackup() {
  const file = JSON.parse(syntheticBackup(10))
  const { data } = file
  data.wallets[0].name = LONG
  data.categories[0].name = LONG
  data.goals[0].name = LONG
  data.goals[0].target = HUGE
  data.transactions[0].amount = HUGE
  data.transactions[1].amount = HUGE
  data.transactions[1].categoryId = data.categories[0].id
  file.checksum = createHash('sha256').update(JSON.stringify(data)).digest('hex')
  return JSON.stringify(file)
}

async function expectContained(page: Page, name: string) {
  const overflow = await page.evaluate(() => {
    const dialog = document.querySelector('dialog[open]')
    const limit = document.documentElement.clientWidth
    const wide: string[] = []
    if (document.documentElement.scrollWidth > limit) wide.push('page scrolls sideways')
    if (dialog && dialog.scrollWidth > dialog.clientWidth) wide.push('dialog scrolls sideways')
    const close = dialog?.querySelector('[aria-label="Tutup"]')?.getBoundingClientRect()
    if (close && close.right > limit) wide.push('close button off screen')
    return wide
  })
  expect(overflow, name).toEqual([])
}

test('the largest amounts and unbroken names stay on a 320px screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await seed(page, 10)
  await page.goto('/backup')
  await importBackup(page, extremeBackup(), 'Ganti semua')

  for (const route of ['/', '/transaksi', '/laporan', '/dompet', '/anggaran', '/target', '/kategori']) {
    await page.goto(route)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expectContained(page, route)
  }

  const openDialog = async (route: string, name: RegExp) => {
    await page.goto(route)
    await page.getByRole('button', { name }).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expectContained(page, `dialog on ${route}`)
  }
  await openDialog('/dompet', /WWWW/)
  await openDialog('/target', /WWWW/)
  await openDialog('/anggaran', /WWWW/)
  await openDialog('/', /^Tambah$/)
})

test('closing a dialog returns focus, and leaving wallet history clears its filter', async ({ page }) => {
  await seed(page, 10)
  await page.goto('/transaksi')
  const row = page.getByRole('button', { name: /Rp/ }).first()
  await row.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(row).toBeFocused()

  await page.goto('/dompet')
  await page.getByRole('button', { name: /Bank Contoh/ }).click()
  await page.getByRole('link', { name: 'Riwayat' }).click()
  await expect(page.getByText('Filter (1 aktif)')).toBeVisible()
  await page.getByRole('link', { name: 'Transaksi', exact: true }).click()
  await expect(page.getByText('Filter', { exact: true })).toBeVisible()
})

test('tapping the current tab again does not bury the previous page', async ({ page }) => {
  await open(page)
  const tab = page.getByRole('navigation').getByRole('link', { name: 'Transaksi' }).first()
  await tab.click()
  await tab.click()
  await tab.click()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Beranda' })).toBeVisible()
})

test('says so when the browser refuses storage instead of loading forever', async ({ context }) => {
  // A separate page: the error screen is expected to log, which the default page guard rejects.
  const page = await context.newPage()
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Ada yang tidak beres')
})
