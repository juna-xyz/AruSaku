import { addTransaction, expect, form, open, test } from './fixtures'

const balance = (page: import('@playwright/test').Page) => page.getByRole('region', { name: 'Total saldo' })

test('onboarding warns about local storage and stays dismissed', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Data kamu disimpan di perangkat ini.')).toBeVisible()
  await page.getByRole('button', { name: 'Saya Mengerti' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Beranda' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('an iPhone tab says to install first, because Safari clears it after a week', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: false }))
  await page.goto('/')
  await expect(page.getByText('pasang dulu sebelum mencatat')).toBeVisible()
  await page.getByRole('button', { name: 'Saya Mengerti' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.goto('/backup')
  await expect(page.getByText('dihapus otomatis bila AruSaku tidak dibuka')).toBeVisible()
})

test.describe('at the old address', () => {
  test.use({ baseURL: 'https://arusaku-gamma.vercel.app', serviceWorkers: 'block' })

  test('nothing is lost, and the way to the new one is shown', async ({ page }) => {
    await page.route('https://arusaku-gamma.vercel.app/**', async (route) => {
      const { pathname } = new URL(route.request().url())
      await route.fulfill({ response: await page.request.get(`http://localhost:4173${pathname}`) })
    })
    await page.goto('/')
    const link = page.getByRole('link', { name: 'Buka alamat baru' })
    await expect(page.getByRole('dialog').getByRole('link', { name: 'Buka alamat baru' })).toHaveAttribute(
      'href',
      'https://arusaku-app.vercel.app',
    )
    await page.getByRole('button', { name: 'Saya Mengerti' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(link).toHaveAttribute('href', 'https://arusaku-app.vercel.app/backup')
    await addTransaction(page, { amount: '25000', category: 'Makanan' })
    await page.reload()
    await expect(balance(page)).toContainText('25.000')
    await page.getByRole('link', { name: 'Unduh backup' }).click()
    await expect(page.getByRole('button', { name: 'Unduh backup' })).toBeVisible()
  })
})

test('create, edit, delete, undo and restore keep the balance right and persist', async ({ page }) => {
  await open(page)
  await addTransaction(page, { amount: '500000', type: 'Pemasukan', category: 'Uang Saku' })
  await addTransaction(page, { amount: '25000', category: 'Makanan', note: 'Nasi goreng' })
  await expect(balance(page)).toContainText('475.000')

  await page.getByRole('button', { name: /Makanan.*Nasi goreng/ }).click()
  await page.getByRole('button', { name: 'Ubah' }).click()
  await form(page).getByLabel('Nominal', { exact: true }).fill('40000')
  await form(page)
    .getByRole('button', { name: /simpan/i })
    .click()
  await expect(balance(page)).toContainText('460.000')

  await page.getByRole('button', { name: /Makanan.*Nasi goreng/ }).click()
  await page.getByRole('button', { name: 'Hapus' }).click()
  await expect(balance(page)).toContainText('500.000')
  await page.getByRole('button', { name: 'Urungkan' }).click()
  await expect(balance(page)).toContainText('460.000')

  await page.getByRole('button', { name: /Makanan.*Nasi goreng/ }).click()
  await page.getByRole('button', { name: 'Hapus' }).click()
  await expect(page.getByRole('status')).toContainText('Dipindahkan ke Sampah')
  await page.goto('/sampah')
  await page.getByRole('button', { name: 'Pulihkan' }).click()
  await expect(page.getByText('Sampah kosong')).toBeVisible()
  await page.goto('/')
  await page.reload()
  await expect(balance(page)).toContainText('460.000')
})

test('transfers move money without counting as income or expense', async ({ page }) => {
  await open(page, '/dompet')
  await page.getByRole('button', { name: 'Dompet', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Dompet baru' })
  await dialog.getByLabel('Nama').fill('Bank Contoh')
  await dialog.getByLabel('Saldo awal', { exact: true }).fill('1000000')
  await dialog.getByRole('button', { name: 'Simpan' }).click()

  await page.getByRole('button', { name: 'Transfer' }).click()
  await form(page).getByLabel('Nominal', { exact: true }).fill('200000')
  await expect(form(page).getByText('Saldo Tunai tidak cukup')).toBeVisible()
  await form(page).getByRole('group', { name: 'Dari dompet' }).getByText('Bank Contoh').click()
  await form(page).getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByRole('button', { name: /^Tunai/ })).toContainText('200.000')
  await expect(page.getByRole('button', { name: /^Bank Contoh/ })).toContainText('800.000')

  await page.goto('/')
  await expect(balance(page)).toContainText('1.000.000')
  const stats = balance(page).locator('dl > div')
  await expect(stats.filter({ hasText: 'Pemasukan' })).toContainText('Rp 0')
  await expect(stats.filter({ hasText: 'Pengeluaran' })).toContainText('Rp 0')
})

test('budgets warn, goals earmark, and recurring entries are not duplicated', async ({ page }) => {
  await open(page, '/anggaran')
  await page.getByRole('button', { name: /^Makanan/ }).click()
  await page.getByLabel('Batas per bulan', { exact: true }).fill('100000')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await addTransaction(page, { amount: '85000', category: 'Makanan' })
  await expect(page.getByRole('status')).toContainText('Anggaran Makanan sudah 85%')

  await page.goto('/target')
  await page.getByRole('button', { name: 'Target', exact: true }).click()
  await page.getByLabel('Nama target').fill('Sepeda')
  await page.getByLabel('Jumlah target', { exact: true }).fill('1000000')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await page.getByRole('button', { name: /^Sepeda/ }).click()
  await page.getByLabel('Jumlah', { exact: true }).fill('250000')
  await page.getByRole('button', { name: 'Setor ke target' }).click()
  await expect(page.getByRole('dialog', { name: 'Sepeda' })).toContainText('250.000')
  // An error raised from inside a dialog is shown there, and survives a confirm opening and closing.
  const target = page.getByRole('dialog', { name: 'Sepeda' })
  await target.getByText('Tarik', { exact: true }).click()
  await target.getByLabel('Jumlah', { exact: true }).fill('900000')
  await target.getByRole('button', { name: 'Tarik dari target' }).click()
  await expect(target.getByRole('alert')).toContainText('Penarikan melebihi dana')
  // Deleting a savings entry asks first, on top of the open target.
  await page.getByRole('button', { name: 'Hapus catatan ini' }).click()
  await page
    .getByRole('dialog', { name: 'Hapus catatan ini?' })
    .getByRole('button', { name: 'Batal' })
    .click()
  await expect(page.getByRole('dialog', { name: 'Sepeda' })).toContainText('250.000')

  await page.goto('/')
  await expect(balance(page)).toContainText('85.000')
  await page.getByRole('button', { name: 'Tambah', exact: true }).click()
  await form(page).getByLabel('Nominal', { exact: true }).fill('10000')
  const start = new Date()
  start.setMonth(start.getMonth() - 2, 1)
  await form(page).getByLabel('Tanggal').fill(start.toLocaleDateString('en-CA'))
  await form(page).getByLabel('Ulangi').selectOption('monthly')
  await form(page)
    .getByRole('button', { name: /simpan/i })
    .click()
  await expect(form(page)).toBeHidden()
  await page.reload()
  await page.reload()
  await page.goto('/transaksi')
  await page.getByLabel('Cari transaksi').fill('10000')
  await expect(page.getByRole('button', { name: /10\.000/ })).toHaveCount(3)
})

test('a bill entered ahead of time does not distort the figures so far', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-03-05T10:00:00+07:00'))
  await open(page)
  const spend = async (amount: string, date: string) => {
    await page.getByRole('button', { name: 'Tambah', exact: true }).click()
    await form(page).getByLabel('Nominal', { exact: true }).fill(amount)
    await form(page).getByLabel('Tanggal').fill(date)
    await form(page)
      .getByRole('button', { name: /simpan/i })
      .click()
    await expect(form(page)).toBeHidden()
  }
  await spend('100000', '2026-02-03')
  await spend('100000', '2026-03-03')
  await spend('3000000', '2026-03-31')
  const spent = balance(page).locator('dl > div').filter({ hasText: 'Pengeluaran' })
  await expect(spent).toContainText('Rp 3.100.000')
  await expect(spent).toContainText('tetap')
  await page.goto('/laporan')
  const row = (name: string) => page.locator('dl.rows > div').filter({ hasText: name }).first()
  await expect(row('Pengeluaran')).toContainText('tetap')
  await expect(row('Rata-rata pengeluaran harian')).toContainText('Rp 20.000')
})

test('a budget goes to the month its form was opened for', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T23:58:30+07:00') })
  await open(page, '/anggaran')
  await page.getByRole('button', { name: /^Semua pengeluaran/ }).click()
  await page.getByLabel('Batas per bulan', { exact: true }).fill('2000000')
  await page.clock.runFor('03:00')
  await expect(page.getByText('1 Des 2026 – 31 Des 2026')).toBeAttached()
  await page.getByRole('button', { name: 'Simpan' }).click()
  await page.getByRole('button', { name: 'Periode sebelumnya' }).click()
  await expect(page.getByRole('button', { name: /^Semua pengeluaran/ })).toContainText('2.000.000')
})

test('hide balance, theme and routing survive a reload', async ({ page }) => {
  await open(page)
  await addTransaction(page, { amount: '12345', category: 'Makanan' })
  await page.getByRole('button', { name: 'Sembunyikan saldo' }).click()
  await expect(balance(page)).not.toContainText('12.345')
  // Nor does the size of the hidden balance follow the number of digits.
  const hidden = balance(page).locator('p').first()
  const style = (await hidden.getAttribute('style'))!
  await addTransaction(page, { amount: '999999999999', type: 'Pemasukan' })
  await page.reload()
  await expect(hidden).toHaveAttribute('style', style)
  await page.goto('/pengaturan')
  await page.getByText('Gelap', { exact: true }).click()
  // Applied only after the preference is committed.
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('meta[name="theme-color"][media="all"]')).toHaveAttribute('content', '#121614')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('heading', { name: 'Pengaturan' })).toBeVisible()
})

test('deep links and unknown paths never leave a blank screen', async ({ page }) => {
  await page.goto('/tambah')
  const welcome = page.getByRole('button', { name: 'Saya Mengerti' })
  await expect(welcome).toBeVisible()
  // The form waits for the welcome instead of opening over it.
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  await welcome.click()
  await expect(form(page)).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
  await page.goto('/tidak-ada')
  await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeVisible()
})
