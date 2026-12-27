import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, open, seed, test } from './fixtures'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function audit(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const summary = violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4)}`)
  expect(summary, name).toEqual([])
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`no WCAG A/AA violations in ${colorScheme} mode`, async ({ page }) => {
    test.setTimeout(120_000)
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.getByRole('dialog')).toBeVisible()
    await audit(page, 'onboarding')
    await page.getByRole('button', { name: 'Saya Mengerti' }).click()
    await audit(page, 'empty dashboard')

    await page.goto('/backup')
    await seed(page, 80)
    for (const route of [
      '/',
      '/transaksi',
      '/laporan',
      '/dompet',
      '/anggaran',
      '/target',
      '/kategori',
      '/backup',
      '/pengaturan',
      '/tentang',
      '/favorit',
      '/privasi',
      '/pindah',
      '/android',
    ]) {
      await page.goto(route)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await audit(page, route)
    }
    await page.goto('/tambah')
    await expect(page.getByRole('dialog')).toBeVisible()
    await audit(page, 'quick add')
  })
}

test('quick entry works with the keyboard alone', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Tambah', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Nominal', { exact: true })).toBeFocused()
  await page.keyboard.type('45000')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Total saldo' })).toContainText('45.000')
  await page.getByRole('button', { name: 'Tambah', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
