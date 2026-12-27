import { createHash } from 'node:crypto'
import { test as base, expect, type Page } from '@playwright/test'

/** Fails any test that logs an error, violates the CSP, or talks to another origin. */
export const test = base.extend<{ guard: void }>({
  guard: [
    async ({ page, baseURL }, use) => {
      const problems: string[] = []
      page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
      page.on('console', (m) => {
        // Safari does not know this viewport key, says so, and ignores it as intended.
        if (m.type() === 'error' && !m.text().includes('"interactive-widget" not recognized'))
          problems.push(`console: ${m.text()}`)
      })
      page.context().on('request', (r) => {
        const url = r.url()
        if (!url.startsWith(baseURL!) && !/^(blob|data):/.test(url)) problems.push(`external: ${url}`)
      })
      await use()
      expect(problems).toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

export async function open(page: Page, path = '/') {
  await page.goto(path)
  const welcome = page.getByRole('button', { name: 'Saya Mengerti' })
  await welcome.click()
  await expect(welcome).toBeHidden()
}

export const form = (page: Page) => page.getByRole('dialog', { name: /transaksi/i })

export async function addTransaction(
  page: Page,
  options: { amount: string; type?: 'Pemasukan' | 'Transfer'; category?: string; note?: string },
) {
  await page
    .getByRole('button', { name: /^Tambah( transaksi)?$/ })
    .first()
    .click()
  const dialog = form(page)
  if (options.type) await dialog.getByText(options.type, { exact: true }).click()
  await dialog.getByLabel('Nominal', { exact: true }).fill(options.amount)
  if (options.category) await dialog.getByText(options.category, { exact: true }).click()
  if (options.note) await dialog.getByLabel('Catatan (opsional)').fill(options.note)
  await dialog.getByRole('button', { name: /simpan/i }).click()
  await expect(dialog).toBeHidden()
}

/** A valid backup file with `count` synthetic transactions spread over the past year. */
export function syntheticBackup(count: number, today = new Date()) {
  const stamp = { createdAt: 1, updatedAt: 1 }
  const wallet = (id: string, name: string, kind: string, color: string, openingBalance: number) => ({
    id,
    name,
    kind,
    icon: kind === 'cash' ? 'cash' : kind === 'bank' ? 'bank' : 'phone',
    color,
    openingBalance,
    archived: false,
    ...stamp,
  })
  const category = (id: string, name: string, kind: string, icon: string, color: string) => ({
    id,
    name,
    kind,
    icon,
    color,
    archived: false,
    ...stamp,
  })
  const expenses = [
    category('cat-makanan', 'Makanan', 'expense', 'food', '#b35c44'),
    category('cat-transportasi', 'Transportasi', 'expense', 'bus', '#56708a'),
    category('cat-belanja', 'Belanja', 'expense', 'bag', '#c08a2e'),
    category('cat-pendidikan', 'Pendidikan', 'expense', 'study', '#3f7f7a'),
    category('cat-hiburan', 'Hiburan', 'expense', 'game', '#7d5a6e'),
    category('cat-tagihan', 'Tagihan', 'expense', 'bill', '#7a7f3a'),
  ]
  const pad = (n: number) => String(n).padStart(2, '0')
  const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const transactions = Array.from({ length: count }, (_, i) => {
    const daysAgo = Math.floor((i / count) * 365)
    const date = iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo))
    const income = i % 17 === 0
    return {
      id: `syn-${i}`,
      type: income ? 'income' : 'expense',
      amount: income ? 750_000 : 5_000 + ((i * 7919) % 60) * 1_000,
      walletId: ['w-tunai', 'w-bank', 'w-ewallet'][i % 3],
      categoryId: income ? 'cat-uang-saku' : expenses[(i * 5) % expenses.length]!.id,
      note: i % 4 === 0 ? `Contoh catatan ${i}` : '',
      date,
      time: `${pad(8 + (i % 12))}:${pad(i % 60)}`,
      deletedAt: 0,
      ...stamp,
    }
  })
  const month = iso(today).slice(0, 7)
  const data = {
    wallets: [
      wallet('w-tunai', 'Tunai', 'cash', '#2f6b4f', 500_000),
      wallet('w-bank', 'Bank Contoh', 'bank', '#56708a', 4_000_000),
      wallet('w-ewallet', 'E-wallet', 'ewallet', '#7d5a6e', 1_500_000),
    ],
    categories: [...expenses, category('cat-uang-saku', 'Uang Saku', 'income', 'coins', '#3f7f7a')],
    transactions,
    budgets: [
      { id: `*:${month}`, categoryId: '*', periodKey: month, amount: 1_500_000, updatedAt: 1 },
      {
        id: `cat-makanan:${month}`,
        categoryId: 'cat-makanan',
        periodKey: month,
        amount: 300_000,
        updatedAt: 1,
      },
    ],
    goals: [
      {
        id: 'g1',
        name: 'Laptop baru',
        target: 8_000_000,
        targetDate: `${today.getFullYear() + 1}-08-01`,
        icon: 'save',
        color: '#2f6b4f',
        archived: false,
        ...stamp,
      },
    ],
    goalEntries: [{ id: 'e1', goalId: 'g1', amount: 2_400_000, date: iso(today), note: '', ...stamp }],
    recurring: [],
    settings: {},
  }
  return JSON.stringify({
    app: 'AruSaku',
    kind: 'backup',
    formatVersion: 1,
    schemaVersion: 1,
    exportedAt: today.toISOString(),
    checksum: createHash('sha256').update(JSON.stringify(data)).digest('hex'),
    data,
  })
}

export async function importBackup(page: Page, content: string, mode: 'Gabungkan' | 'Ganti semua') {
  await page.getByLabel('Pilih file backup (.json)').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(content),
  })
  await expect(page.getByText('Pratinjau impor')).toBeVisible({ timeout: 30_000 })
  await page.getByText(mode, { exact: true }).click()
  await page.getByRole('button', { name: 'Pulihkan', exact: true }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Pulihkan' }).click()
  await expect(page.getByText('Data dipulihkan')).toBeVisible({ timeout: 60_000 })
}

export async function seed(page: Page, count = 120) {
  await page.goto('/backup')
  const welcome = page.getByRole('button', { name: 'Saya Mengerti' })
  await expect(page.getByRole('heading', { name: 'Backup & pemulihan' })).toBeAttached()
  // Onboarding is lazy loaded; give it a moment to appear on a first visit.
  await welcome.click({ timeout: 2000 }).catch(() => {})
  await expect(welcome).toBeHidden()
  await importBackup(page, syntheticBackup(count), 'Ganti semua')
}
