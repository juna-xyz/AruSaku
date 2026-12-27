import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { addTransaction, expect, importBackup, open, seed, test } from './fixtures'
import type { Page } from '@playwright/test'

async function downloadFrom(page: Page, button: string | RegExp) {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60_000 }),
    page.getByRole('button', { name: button }).click(),
  ])
  return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) }
}

async function createBackup(page: Page, password?: string) {
  await page.goto('/backup')
  if (password) {
    await page.getByRole('switch', { name: 'Lindungi dengan password' }).check()
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByLabel('Ulangi password').fill(password)
  }
  const file = await downloadFrom(page, 'Unduh backup')
  await page.getByRole('button', { name: 'Ya, sudah' }).click()
  await expect(page.getByText('Backup terbaru')).toBeVisible()
  return file
}

async function resetEverything(page: Page) {
  await page.goto('/pengaturan')
  await page.getByRole('button', { name: 'Hapus semua data keuangan' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Hapus semua data', exact: true })).toBeDisabled()
  await dialog.getByLabel('Ketik HAPUS untuk melanjutkan').fill('HAPUS')
  await dialog.getByRole('button', { name: 'Hapus semua data', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Semua data keuangan dihapus')
}

test('a plain backup restores everything after a reset', async ({ page }) => {
  await open(page)
  await addTransaction(page, { amount: '77000', category: 'Makanan', note: 'sebelum backup' })
  const file = await createBackup(page)
  expect(JSON.parse(file.bytes.toString()).schemaVersion).toBe(1)

  await resetEverything(page)
  await page.goto('/transaksi')
  await expect(page.getByText('Belum ada transaksi')).toBeVisible()

  await page.goto('/backup')
  await importBackup(page, file.bytes.toString(), 'Ganti semua')
  await page.goto('/transaksi')
  await expect(page.getByRole('button', { name: /sebelum backup.*77\.000/ })).toBeVisible()
})

test('an encrypted backup needs the right password, and damaged files are refused', async ({ page }) => {
  await open(page)
  await addTransaction(page, { amount: '31000', category: 'Makanan', note: 'rahasia' })
  const file = await createBackup(page, 'kata-sandi-panjang')
  expect(file.name).toContain('terenkripsi')
  expect(file.bytes.toString()).not.toContain('rahasia')

  const input = page.getByLabel('Pilih file backup (.json)')
  const choose = (content: string) =>
    input.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(content) })

  await choose('{"app":"AruSaku", rusak')
  await expect(page.getByText('File bukan JSON yang valid')).toBeVisible()

  await choose(file.bytes.toString())
  await page.getByLabel('Password backup').fill('salah-sekali')
  await page.getByRole('button', { name: 'Buka', exact: true }).click()
  await expect(page.getByText('Password salah atau file backup rusak')).toBeVisible()
  await page.getByLabel('Password backup').fill('kata-sandi-panjang')
  await page.getByRole('button', { name: 'Buka', exact: true }).click()
  await expect(page.getByText('Pratinjau impor')).toBeVisible()
})

test('exports produce real PDF, Excel and CSV files', async ({ page }) => {
  await seed(page, 300)
  await page.goto('/laporan')
  await page.getByText('Ekspor', { exact: true }).click()
  const today = new Date().toLocaleDateString('en-CA')
  await page.getByLabel('Dari').fill(`${Number(today.slice(0, 4)) - 1}-01-01`)
  await page.getByLabel('Sampai').fill(today)

  const pdf = await downloadFrom(page, /Ekspor PDF/)
  const pdfText = pdf.bytes.toString('latin1')
  expect(pdfText.startsWith('%PDF-')).toBe(true)
  expect(pdfText.match(/\/Type \/Page\b/g)!.length).toBeGreaterThan(4)
  expect(pdfText).toContain('Rincian transaksi \\(300\\)')

  const xlsx = await downloadFrom(page, /Ekspor Excel/)
  const zip = unzipSync(new Uint8Array(xlsx.bytes))
  const workbook = new TextDecoder().decode(zip['xl/workbook.xml'])
  expect(workbook).toContain('Target Tabungan')
  const rows = new TextDecoder().decode(zip['xl/worksheets/sheet2.xml']).match(/<row /g)!
  expect(rows).toHaveLength(301)

  const csv = await downloadFrom(page, /Ekspor CSV/)
  expect([...csv.bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]) // UTF-8 BOM for Excel
  const lines = csv.bytes.toString('utf8').trim().split('\r\n') // trim() also drops the BOM
  expect(lines[0]).toBe('Tanggal;Jam;Jenis;Kategori;Dompet;Dompet Tujuan;Jumlah;Catatan')
  expect(lines).toHaveLength(301)
})

test('snapshots can bring back data erased by mistake', async ({ page }) => {
  await open(page)
  await addTransaction(page, { amount: '64000', category: 'Makanan' })
  await resetEverything(page)
  await page.goto('/backup')
  await page.getByRole('button', { name: 'Pulihkan' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Pulihkan' }).click()
  await expect(page.getByRole('status')).toContainText('Snapshot dipulihkan')
  await page.goto('/transaksi')
  await expect(page.getByRole('button', { name: /64\.000/ })).toBeVisible()
})

test('a denied or full storage never reports success', async ({ page }) => {
  await open(page)
  await page.evaluate(() => {
    IDBObjectStore.prototype.add = () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
  })
  await page.getByRole('button', { name: 'Tambah', exact: true }).click()
  await page.getByLabel('Nominal', { exact: true }).fill('5000')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByRole('dialog').getByText('Penyimpanan perangkat penuh')).toBeVisible()
  await expect(page.getByText('disimpan.')).toHaveCount(0)
})
