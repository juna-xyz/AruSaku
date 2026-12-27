import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { addTransaction, expect, open, seed, test } from './fixtures'

const chart = (page: Page) => page.getByRole('group', { name: 'Periode pada grafik' })
/** The readout under the chart. */
const detail = (page: Page) => page.locator('figure [aria-live]')

test('a trend period is picked by tap or keyboard without moving the page', async ({ page }) => {
  await open(page)
  await addTransaction(page, { amount: '500000', type: 'Pemasukan', category: 'Uang Saku' })
  await addTransaction(page, { amount: '125000', category: 'Makanan' })

  const periods = chart(page).getByRole('radio')
  await expect(periods).toHaveCount(6)
  await expect(detail(page)).toContainText('Pilih periode')
  const height = () => detail(page).evaluate((el) => el.getBoundingClientRect().height)
  const before = await height()

  await chart(page).locator('label').last().click()
  await expect(periods.last()).toBeChecked()
  await expect(detail(page)).toContainText('500.000')
  await expect(detail(page)).toContainText('125.000')
  await expect(detail(page)).toContainText('+Rp 375.000')
  expect(await height()).toBe(before)

  await page.keyboard.press('ArrowLeft')
  await expect(periods.nth(4)).toBeChecked()
  await expect(periods.nth(4)).toBeFocused()
  await expect(detail(page)).toContainText('Rp 0')
  await page.keyboard.press('Home')
  await expect(periods.first()).toBeChecked()
  await page.keyboard.press('End')
  await expect(periods.last()).toBeChecked()
  // One tab stop: the next one leaves the whole chart.
  await page.keyboard.press('Tab')
  await expect(chart(page).locator(':focus')).toHaveCount(0)
  await page.keyboard.press('Shift+Tab')
  await expect(periods.last()).toBeFocused()

  await page.getByRole('button', { name: 'Sembunyikan saldo' }).click()
  await expect(detail(page)).toContainText('Nominal disembunyikan')
  const exposed = await page
    .locator('figure')
    .evaluate(
      (el) =>
        el.textContent +
        [...el.querySelectorAll('[title], [aria-label]')]
          .map((node) => `${node.getAttribute('title')} ${node.getAttribute('aria-label')}`)
          .join(),
    )
  expect(exposed).not.toMatch(/125\.000|500\.000|375\.000/)
})

test('a legend row leads to its transactions, and the filter can be cleared', async ({ page }) => {
  await open(page)
  await addTransaction(page, { amount: '25000', category: 'Makanan', note: 'Nasi goreng' })
  await addTransaction(page, { amount: '10000', category: 'Transportasi', note: 'Angkot' })

  const row = page.getByRole('link', { name: /Makanan.*lihat transaksi/ })
  expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await row.click()
  await expect(page).toHaveURL(/\/transaksi\?kategori=[^&]+&dari=\d{4}-\d\d-\d\d&sampai=\d{4}-\d\d-\d\d$/)
  await expect(page.getByText('Filter (3 aktif)')).toBeVisible()
  await expect(page.getByLabel('Kategori')).not.toHaveValue('')
  await expect(page.getByRole('button', { name: /Nasi goreng/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Angkot/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Hapus filter' }).click()
  await expect(page.getByRole('button', { name: /Angkot/ })).toBeVisible()
  await expect(page.getByText('Filter', { exact: true })).toBeVisible()

  // Values that are not dates are ignored.
  await page.goto('/transaksi?dari=besok&sampai=2026-02-30')
  await expect(page.getByRole('button', { name: /Angkot/ })).toBeVisible()
  await expect(page.getByText('Filter', { exact: true })).toBeVisible()
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a long trend stays usable on a 320px screen in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 320, height: 640 })
    await seed(page, 60)
    await page.goto('/laporan')
    await page.getByLabel('Jenis periode').selectOption('custom')
    const from = new Date()
    from.setMonth(from.getMonth() - 30, 1)
    await page.getByLabel('Dari').fill(from.toLocaleDateString('en-CA'))

    await expect(chart(page).getByRole('radio')).toHaveCount(31)
    await chart(page).locator('label').last().click()
    await expect(chart(page).getByRole('radio').last()).toBeChecked()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([])
  })
}

test('the desktop sidebar is grouped and fits a 768px window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 768 })
  await open(page, '/dompet')
  const nav = page.getByRole('navigation', { name: 'Utama' })
  await expect(nav.getByRole('heading')).toHaveText(['Kelola', 'Data', 'Aplikasi'])
  await expect(nav.getByRole('link')).toHaveText([
    'Beranda',
    'Transaksi',
    'Laporan',
    'Dompet',
    'Anggaran',
    'Target tabungan',
    'Kategori',
    'Transaksi berulang',
    'Favorit',
    'Backup & pemulihan',
    'Sampah',
    'Pengaturan',
    'Tentang',
  ])
  await expect(nav.getByRole('link', { name: 'Dompet' })).toHaveAttribute('aria-current', 'page')
  expect(await nav.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0)
})

test('the mobile menu keeps every destination', async ({ page }) => {
  await open(page, '/lainnya')
  const links = page.getByRole('main').getByRole('link')
  await expect(links).toHaveCount(11)
  await expect(links.last()).toHaveText('Privasi')
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
    'Kelola',
    'Data',
    'Aplikasi',
  ])
})

test.describe('keyboard shortcuts', () => {
  test.use({ viewport: { width: 1280, height: 768 }, isMobile: false, hasTouch: false })

  const help = (page: Page) => page.getByRole('dialog', { name: 'Pintasan keyboard' })
  const search = (page: Page) => page.getByLabel('Cari transaksi')

  test('open the form, the search field, pages and the list of keys', async ({ page }) => {
    await open(page)
    const add = page.getByRole('button', { name: 'Tambah transaksi', exact: true })
    await expect(add.locator('kbd')).toHaveText('n')

    await page.keyboard.press('n')
    const amount = page.getByLabel('Nominal', { exact: true })
    await expect(amount).toBeFocused()
    await expect(amount).toHaveValue('')
    // Nothing fires behind a dialog.
    await page.getByRole('dialog').getByRole('button', { name: 'Tutup' }).focus()
    await page.keyboard.press('/')
    await expect(page).toHaveURL(/\/$/)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)

    // The first visit loads the page on demand; the second one has it already.
    await page.keyboard.press('/')
    await expect(search(page)).toBeFocused()
    await expect(search(page)).toHaveValue('')
    await page.keyboard.type('ngab/?')
    await expect(search(page)).toHaveValue('ngab/?')
    await expect(page).toHaveURL(/\/transaksi$/)
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await search(page).blur()
    for (const [key, path] of [
      ['b', '/'],
      ['t', '/transaksi'],
      ['l', '/laporan'],
      ['a', '/anggaran'],
      ['d', '/dompet'],
    ]) {
      await page.keyboard.press('g')
      await page.keyboard.press(key!)
      await expect(page).toHaveURL(new RegExp(`:\\d+${path}$`))
    }
    await page.keyboard.press('/')
    await expect(search(page)).toBeFocused()

    await search(page).blur()
    await page.keyboard.press('Control+n')
    await page.keyboard.press('Alt+n')
    await page.keyboard.press('Shift+N')
    // Mid-composition keys belong to the input method.
    await page.evaluate(() =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', isComposing: true })),
    )
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.goto('/transaksi')
    await page.getByLabel('Urutkan').focus()
    await page.keyboard.press('n')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByLabel('Urutkan').blur()
    await page.keyboard.press('?')
    await expect(help(page).locator('kbd').first()).toHaveText('n')
    // Half-way through its opening animation, the dialog has less contrast than it ends up with.
    await help(page).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([])
    await page.keyboard.press('Escape')
    await expect(help(page)).toHaveCount(0)
  })

  test('can be turned off in the settings, and stays off', async ({ page }) => {
    await open(page, '/pengaturan')
    const toggle = page.getByRole('switch', { name: /Pintasan keyboard/ })
    await expect(toggle).toBeChecked()
    await toggle.click()
    await expect(toggle).not.toBeChecked()
    await page.reload()
    await expect(toggle).not.toBeChecked()
    for (const key of ['n', '?', '/', 'g', 'b']) await page.keyboard.press(key)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).toHaveURL(/\/pengaturan$/)
    await expect(page.getByRole('navigation', { name: 'Utama' }).locator('kbd')).toHaveCount(0)
  })
})

test('the shortcut setting is not shown on touch-only devices', async ({ page }) => {
  await open(page, '/pengaturan')
  await expect(page.getByRole('switch', { name: /Sembunyikan saldo/ })).toBeVisible()
  await expect(page.getByRole('switch', { name: /Pintasan keyboard/ })).toBeHidden()
})
