import { unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import type { Data } from '../db/data'
import { defaultCategories, defaultWallets } from '../db/defaults'
import { DEFAULT_PREFERENCES } from '../db/settings'
import type { Transaction } from '../domain/types'
import { escapeCell, toCSV } from './csv'
import { buildPdf, printable } from './pdf'
import { buildReport } from './report'
import { toXlsx } from './xlsx'

const tx = (id: string, over: Partial<Transaction>): Transaction => ({
  id,
  type: 'expense',
  amount: 10_000,
  walletId: 'wallet-tunai',
  categoryId: 'cat-makanan',
  note: '',
  date: '2026-01-15',
  time: '09:00',
  deletedAt: 0,
  createdAt: 0,
  updatedAt: 0,
  ...over,
})
const data: Data = {
  wallets: [...defaultWallets(), { ...defaultWallets()[0]!, id: 'bank', name: 'Bank' }],
  categories: defaultCategories(),
  transactions: [
    tx('0', { type: 'income', categoryId: 'cat-gaji', amount: 1_000_000, date: '2025-12-30' }),
    tx('1', { type: 'income', categoryId: 'cat-gaji', amount: 500_000 }),
    tx('2', { note: '=HYPERLINK("x"); "kopi"' }),
    tx('3', { type: 'transfer', categoryId: undefined, toWalletId: 'bank', amount: 100_000 }),
    tx('4', { deletedAt: 5, amount: 999 }),
    tx('5', { date: '2026-02-01', amount: 7 }),
  ],
  budgets: [{ id: 'b', categoryId: 'cat-makanan', periodKey: '2025-12', amount: 50_000, updatedAt: 0 }],
  goals: [],
  goalEntries: [],
  recurring: [],
  templates: [],
  settings: DEFAULT_PREFERENCES,
}
const january = { start: '2026-01-01', end: '2026-01-31' }
const report = buildReport(data, january, '2026-02-02')

describe('report', () => {
  it('computes opening and closing balances, excluding transfers and deleted rows', () => {
    expect(report).toMatchObject({
      opening: 1_000_000,
      income: 500_000,
      expense: 10_000,
      net: 490_000,
      closing: 1_490_000,
    })
    expect(report.rows).toHaveLength(3)
    expect(report.budgets).toEqual([{ month: '2026-01', category: 'Makanan', limit: 50_000, spent: 10_000 }])
  })
  it('applies wallet and category filters', () => {
    expect(buildReport(data, { ...january, walletId: 'bank' }, '2026-02-02')).toMatchObject({
      opening: 0,
      income: 0,
      closing: 100_000,
    })
    expect(buildReport(data, { ...january, categoryId: 'cat-makanan' }, '2026-02-02')).toMatchObject({
      opening: null,
      income: 0,
      expense: 10_000,
    })
  })
})

describe('csv', () => {
  it('neutralises formulas and escapes separators and quotes', () => {
    expect(escapeCell('=1+1')).toBe("'=1+1")
    expect(escapeCell('@x')).toBe("'@x")
    expect(escapeCell(-500)).toBe('-500')
    expect(escapeCell('a;"b"')).toBe('"a;""b"""')
    const csv = toCSV(report)
    expect(csv.startsWith('\ufeffTanggal;')).toBe(true)
    expect(csv).toContain(`"'=HYPERLINK(""x""); ""kopi"""`)
    expect(csv).toContain(';500000;')
  })
})

describe('xlsx', () => {
  it('has the six sheets with typed cells, formulas, filters and frozen headers', async () => {
    const zip = unzipSync(new Uint8Array(await (await toXlsx(report)).arrayBuffer()))
    const read = (path: string) => new TextDecoder().decode(zip[path])
    for (const name of ['Ringkasan', 'Transaksi', 'Dompet', 'Kategori', 'Anggaran', 'Target Tabungan'])
      expect(read('xl/workbook.xml')).toContain(`name="${name}"`)
    const transactions = read('xl/worksheets/sheet2.xml')
    expect(transactions).toContain('state="frozen"')
    expect(transactions).toContain('<autoFilter ref="A1:H4"')
    expect(transactions).toContain('<v>46037</v>') // 15 Jan 2026 as a date serial
    expect(transactions).toContain('<v>500000</v>') // a number, not text
    expect(read('xl/worksheets/sheet1.xml')).toContain('SUMIFS(Transaksi!G2:G4')
    expect(read('xl/styles.xml')).toContain('Rp')
  })
})

describe('pdf', () => {
  it('renders the summary, chart and table with page numbers', () => {
    const output = buildPdf(report).output()
    expect(output.startsWith('%PDF-')).toBe(true)
    for (const text of ['AruSaku', 'Saldo awal', 'Rincian transaksi', 'Halaman 1 dari 1'])
      expect(output).toContain(text)
  })
  it('paginates long tables and tolerates long notes and unsupported characters', () => {
    const rows = Array.from({ length: 200 }, () => ({ ...report.rows[0]!, note: 'panjang '.repeat(60) }))
    const doc = buildPdf({ ...report, rows })
    const pages = doc.getNumberOfPages()
    expect(pages).toBeGreaterThan(3)
    expect(doc.output()).toContain(`Halaman ${pages} dari ${pages}`)
    expect(printable('Kopi \u2615 \u2014 enak')).toBe('Kopi ? - enak')
  })
})
