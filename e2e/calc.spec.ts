import type { Page } from '@playwright/test'
import { expect, form, open, test } from './fixtures'

const amount = (page: Page) => form(page).getByLabel('Nominal', { exact: true })
const result = (page: Page) => form(page).locator('p[aria-live="polite"]').first()
const addButton = (page: Page) => page.getByRole('button', { name: 'Tambah', exact: true })

async function openForm(page: Page) {
  await open(page)
  await addButton(page).click()
  await expect(amount(page)).toBeFocused()
}

async function save(page: Page) {
  await form(page)
    .getByRole('button', { name: /simpan/i })
    .click()
  await expect(form(page)).toBeHidden()
}

test('plain digits are formatted as before', async ({ page }) => {
  await openForm(page)
  await amount(page).pressSequentially('25000')
  await expect(amount(page)).toHaveValue('25.000')
  await expect(result(page)).toBeEmpty()
  await form(page).getByRole('button', { name: '000, tambahkan tiga nol' }).click()
  await expect(amount(page)).toHaveValue('25.000.000')
})

test('digits typed in the middle of an amount stay where they were typed', async ({ page }) => {
  await openForm(page)
  await amount(page).fill('100000')
  await amount(page).press('Home')
  await amount(page).pressSequentially('25')
  await expect(amount(page)).toHaveValue('25.100.000')
  await amount(page).press('Backspace')
  await expect(amount(page)).toHaveValue('2.100.000')
  await amount(page).press('End')
  await amount(page).pressSequentially('5')
  await expect(amount(page)).toHaveValue('21.000.005')
})

test('a typed sum shows its result, collapses on blur and is what gets saved', async ({ page }) => {
  await openForm(page)
  await amount(page).pressSequentially('12000+5000*2')
  await expect(amount(page)).toHaveValue('12.000+5000*2')
  await expect(result(page)).toHaveText('= Rp 22.000')
  await amount(page).blur()
  await expect(amount(page)).toHaveValue('22.000')
  await expect(result(page)).toBeHidden()
  await save(page)
  await expect(page.getByRole('button', { name: /22\.000/ })).toBeVisible()
})

test('Enter saves the result, "=" collapses, and typing mid-sum keeps the caret', async ({ page }) => {
  await openForm(page)
  await amount(page).pressSequentially('9000+1000=')
  await expect(amount(page)).toHaveValue('10.000')

  await amount(page).fill('1000+2000')
  await amount(page).press('Home')
  await amount(page).press('ArrowRight')
  await amount(page).pressSequentially('5*')
  await expect(amount(page)).toHaveValue('15*000+2000')
  expect(await amount(page).evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(3)

  await amount(page).fill('50000/3')
  await amount(page).press('Enter')
  await expect(form(page)).toBeHidden()
  await expect(page.getByRole('button', { name: /16\.667/ })).toBeVisible()
})

test('an impossible sum is explained and never saved', async ({ page }) => {
  await openForm(page)
  await amount(page).fill('5000/0')
  await expect(result(page)).toHaveText('Tidak bisa dibagi nol')
  await expect(amount(page)).toHaveAttribute('aria-invalid', 'true')
  await form(page)
    .getByRole('button', { name: /simpan/i })
    .click()
  await expect(form(page).getByText('Isi nominal terlebih dahulu')).toBeVisible()
  await expect(amount(page)).toHaveValue('5000/0')
})

test('operator buttons work by touch without dropping focus, down to 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await openForm(page)
  const toggle = form(page).getByRole('button', { name: 'Kalkulator' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.tap()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(amount(page)).toBeFocused()

  const key = (name: string) => form(page).getByRole('button', { name, exact: true })
  for (const name of ['tambah', 'kurang', 'kali', 'bagi', 'sama dengan']) {
    const box = (await key(name).boundingBox())!
    expect(Math.min(box.width, box.height), name).toBeGreaterThanOrEqual(44)
  }

  // Eight digits of a plain amount still fit next to both buttons.
  await amount(page).pressSequentially('15000000')
  // Safari counts the caret as one more pixel.
  expect(await amount(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)

  await amount(page).fill('12000')
  await key('tambah').tap()
  await key('kurang').tap()
  await key('tambah').tap()
  await expect(amount(page)).toHaveValue('12.000+')
  await expect(amount(page)).toBeFocused()
  await amount(page).pressSequentially('5')
  await form(page).getByRole('button', { name: '000, tambahkan tiga nol' }).tap()
  await key('kali').tap()
  await amount(page).pressSequentially('2')
  await expect(amount(page)).toHaveValue('12.000+5000×2')
  await expect(result(page)).toHaveText('= Rp 22.000')

  const overflow = await page.evaluate(() => {
    const limit = document.documentElement.clientWidth
    return [...document.querySelectorAll('dialog[open] button, dialog[open] input')].filter(
      (el) => el.getBoundingClientRect().right > limit + 1,
    ).length
  })
  expect(overflow).toBe(0)

  await key('sama dengan').tap()
  await expect(amount(page)).toHaveValue('22.000')
  await expect(amount(page)).toBeFocused()
  await save(page)
})

test('other amount fields calculate too and refuse to save an unfinished problem', async ({ page }) => {
  await open(page, '/dompet')
  await page.getByRole('button', { name: 'Dompet', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Dompet baru' })
  await dialog.getByLabel('Nama').fill('Bank Contoh')
  await expect(dialog.getByRole('button', { name: 'Kalkulator' })).toHaveCount(0)
  const opening = dialog.getByLabel('Saldo awal', { exact: true })
  await opening.fill('1000-2000')
  await dialog.getByRole('button', { name: 'Simpan' }).click()
  await expect(dialog).toBeVisible()
  await opening.fill('1000000+500000')
  await dialog.getByRole('button', { name: 'Simpan' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: /^Bank Contoh/ })).toContainText('1.500.000')
})

test('a reset from the form clears the sum', async ({ page }) => {
  await open(page, '/target')
  await page.getByRole('button', { name: 'Target', exact: true }).click()
  await page.getByLabel('Nama target').fill('Sepeda')
  await page.getByLabel('Jumlah target', { exact: true }).fill('500000*2')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await page.getByRole('button', { name: /^Sepeda/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Sepeda' })
  await expect(dialog).toContainText('1.000.000')
  const deposit = dialog.getByLabel('Jumlah', { exact: true })
  await deposit.fill('100000+150000')
  await deposit.press('Enter')
  await expect(dialog).toContainText('250.000')
  await expect(deposit).toHaveValue('')
  await expect(dialog.getByText('= Rp')).toHaveCount(0)
})
