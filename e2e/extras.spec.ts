import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import type { AndroidRelease } from '../src/features/android/release'
import { addTransaction, expect, form, importBackup, open, seed, syntheticBackup, test } from './fixtures'

const release = JSON.parse(
  readFileSync(new URL('../src/features/android/release.json', import.meta.url), 'utf8'),
) as AndroidRelease | null

test('a favourite fills in the form and survives renaming and removal', async ({ page }) => {
  await open(page)
  await addTransaction(page, { amount: '18000', category: 'Makanan', note: 'Makan siang kampus' })
  await page.getByRole('button', { name: /Makan siang kampus/ }).click()
  await page.getByRole('button', { name: 'Favoritkan' }).click()
  await page.getByRole('status').getByRole('button', { name: 'Lihat' }).click()
  await expect(page.getByRole('heading', { name: 'Favorit' })).toBeVisible()

  await page.getByRole('button', { name: 'Ubah favorit Makan siang kampus' }).click()
  await page.getByLabel('Nama').fill('Makan siang')
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByText('Favorit disimpan')).toBeVisible()

  await page.goto('/')
  await page
    .getByRole('button', { name: /^Tambah/ })
    .first()
    .click()
  await form(page).getByRole('button', { name: 'Makan siang', exact: true }).click()
  await expect(form(page).getByLabel('Nominal', { exact: true })).toHaveValue('18.000')
  await expect(form(page).getByLabel('Catatan (opsional)')).toHaveValue('Makan siang kampus')
  await form(page)
    .getByRole('button', { name: /simpan/i })
    .click()
  await expect(page.getByRole('button', { name: /Makan siang kampus/ })).toHaveCount(2)

  // With its wallet put away it would quietly use another one, so it is not offered.
  await page.goto('/dompet')
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const request = indexedDB.open('arusaku')
        request.onsuccess = () => {
          const tx = request.result.transaction(['wallets', 'templates'], 'readwrite')
          const templates = tx.objectStore('templates').getAll()
          templates.onsuccess = () => {
            const wallet = tx.objectStore('wallets').get(templates.result[0].walletId)
            wallet.onsuccess = () => {
              tx.objectStore('wallets').put({ ...wallet.result, id: 'lain', name: 'Dompet lain' })
              tx.objectStore('wallets').put({ ...wallet.result, archived: true })
            }
          }
          tx.oncomplete = () => {
            request.result.close()
            done()
          }
        }
      }),
  )
  await page.goto('/tambah')
  await expect(form(page).getByLabel('Nominal', { exact: true })).toBeVisible()
  await expect(form(page).getByRole('button', { name: 'Makan siang', exact: true })).toHaveCount(0)

  // Chosen on its own page it is, with the replacement pointed out.
  await page.goto('/favorit')
  await page.getByRole('button', { name: /^Makan siang/ }).click()
  await expect(form(page).getByText('sudah diarsipkan')).toBeVisible()
  await expect(form(page).getByRole('radio', { name: 'Dompet lain' })).toBeChecked()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Ubah favorit Makan siang' }).click()
  await page.getByRole('button', { name: 'Hapus dari Favorit' }).click()
  await expect(page.getByText('Belum ada favorit')).toBeVisible()
})

test('the daily allowance counts today and can be turned off', async ({ page }) => {
  await seed(page, 30)
  await page.goto('/')
  await expect(page.getByText(/Jatah hari ini/)).toBeVisible()
  await page.goto('/pengaturan')
  await page.getByRole('switch', { name: /Jatah harian/ }).click()
  await expect(page.getByRole('switch', { name: /Jatah harian/ })).not.toBeChecked()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Anggaran' })).toBeVisible()
  await expect(page.getByText(/Jatah hari ini/)).toHaveCount(0)
})

test('a schedule is not saved without the end date that was only half typed', async ({ page }, {
  project,
}) => {
  test.skip(project.name !== 'mobile', 'Other browsers fill in a date differently')
  await open(page)
  await page.getByRole('button', { name: 'Tambah', exact: true }).click()
  await form(page).getByLabel('Nominal', { exact: true }).fill('50000')
  await form(page).getByLabel('Ulangi').selectOption('monthly')
  await form(page)
    .getByRole('button', { name: /simpan/i })
    .click()
  await expect(form(page)).toBeHidden()

  await page.goto('/berulang')
  await page.getByRole('button', { name: 'Ubah' }).click()
  const end = page.getByLabel('Berakhir (opsional)')
  await end.focus()
  await page.keyboard.type('0131')
  await page.getByRole('button', { name: 'Simpan jadwal' }).click()
  // The browser points at the unfinished field instead of saving.
  await expect(end).toBeFocused()
  await end.fill('2099-01-31')
  await page.getByRole('button', { name: 'Simpan jadwal' }).click()
  await expect(page.getByText('Jadwal diperbarui')).toBeVisible()
})

test('checking a file changes nothing and recognises a complete backup', async ({ page }) => {
  const file = syntheticBackup(40)
  await open(page, '/backup')
  await importBackup(page, file, 'Ganti semua')
  await expect(page.getByText(/Sekarang ada 40 transaksi/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Belum pernah backup' })).toBeVisible()

  const choose = (content: string) =>
    page.getByLabel('Pilih file backup (.json)').setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(content),
    })
  await choose(file)
  await expect(page.getByText(/Semua data di perangkat ini ada di dalamnya/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Backup terbaru' })).toBeVisible()

  await page.goto('/')
  await addTransaction(page, { amount: '9000', category: 'Makanan', note: 'sesudah backup' })
  await page.goto('/backup')
  await expect(page.getByText(/Perubahan sesudahnya belum ikut tersimpan/)).toBeVisible()
  await choose(file)
  await expect(page.getByText(/1 data di perangkat ini berbeda atau belum ada/)).toBeVisible()
  await page.goto('/transaksi')
  await expect(page.getByRole('button', { name: /sesudah backup/ })).toBeVisible()
})

test('data can be saved to a file when the database cannot be opened', async ({ page: first, context }) => {
  await open(first)
  await addTransaction(first, { amount: '52000', category: 'Makanan', note: 'harus selamat' })
  await first.close()
  // A page of its own, because the failure is also reported in the console.
  const page = await context.newPage()
  // Upgrading on a full disk: the app cannot open its database, but the records are still there.
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open
    IDBFactory.prototype.open = function (name, version) {
      if (version) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
      return open.call(this, name)
    }
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Penyimpanan perangkat penuh')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Selamatkan data ke file' }).click(),
  ])
  const chunks: Buffer[] = []
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer)
  const saved = JSON.parse(Buffer.concat(chunks).toString()) as { data: { transactions: { note: string }[] } }
  expect(saved.data.transactions.map((t) => t.note)).toEqual(['harus selamat'])
})

test.describe('the Android card', () => {
  const card = (page: Page) => page.getByRole('region', { name: 'Lebih praktis dengan AruSaku di Android' })

  test('stays away while no signed APK is published', async ({ page }) => {
    test.skip(!!release, 'A release is published')
    await open(page)
    await expect(page.getByRole('heading', { name: 'Anggaran' })).toBeVisible()
    await expect(card(page)).toHaveCount(0)
    await page.goto('/android')
    await expect(page.getByText(/belum tersedia/)).toBeVisible()
  })

  test('offers each device what it can use', async ({ page }, { project }) => {
    test.skip(!release, 'No release is published')
    await open(page)
    await expect(page.getByRole('heading', { name: 'Anggaran' })).toBeVisible()
    const link = card(page).getByRole('link', { name: 'Unduh aplikasi' })
    if (project.name === 'webkit') await expect(card(page)).toHaveCount(0)
    else await expect(link).toHaveAttribute('href', project.name === 'mobile' ? release!.apk : '/android')
  })

  test('can be put off or removed', async ({ page }, { project }) => {
    test.skip(!release, 'No release is published')
    test.skip(project.name === 'webkit', 'An iPhone never sees the card')
    await open(page)
    await card(page).getByRole('button', { name: 'Nanti saja' }).click()
    await expect(card(page)).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Anggaran' })).toBeVisible()
    await expect(card(page)).toHaveCount(0)
    const later = (days: number) => page.clock.setFixedTime(Date.now() + days * 86_400_000)
    await later(29)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Anggaran' })).toBeVisible()
    await expect(card(page)).toHaveCount(0)
    await later(31)
    await page.reload()
    await card(page).getByRole('button', { name: 'Jangan tampilkan lagi' }).click()
    await expect(card(page)).toHaveCount(0)
    await later(400)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Anggaran' })).toBeVisible()
    await expect(card(page)).toHaveCount(0)
  })

  test('the permanent download section has what is needed to check the file', async ({ page }) => {
    test.skip(!release, 'No release is published')
    await open(page, '/tentang')
    await expect(page.getByRole('link', { name: 'Unduh APK' })).toHaveAttribute('href', release!.apk)
    await page.getByText('Periksa keaslian file').click()
    await expect(page.getByText(release!.sha256)).toBeVisible()
    await page.getByRole('link', { name: 'Pindahkan data' }).click()
    await expect(page.getByRole('heading', { name: 'Pindah dari versi web' })).toBeVisible()
  })
})
