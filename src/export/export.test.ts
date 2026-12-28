import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { describe, expect, it, vi } from 'vitest'
import type { Data } from '../db/data'
import { defaultCategories, defaultWallets } from '../db/defaults'
import { DEFAULT_PREFERENCES } from '../db/settings'
import type { Transaction } from '../domain/types'
import { escapeCell, toCSV } from './csv'
import { buildPdf, printable, toPdf } from './pdf'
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
      transfers: { in: 100_000, out: 0 },
      closing: 100_000,
    })
    expect(buildReport(data, { ...january, categoryId: 'cat-makanan' }, '2026-02-02')).toMatchObject({
      opening: null,
      income: 0,
      expense: 10_000,
      wallets: [],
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
    expect(read('xl/worksheets/sheet1.xml')).toMatch(/SUMIFS\(Transaksi!G2:G4[^<]*<\/f><v>500000<\/v>/)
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
  })
  it('drops emoji and invisible characters, tidying what is left', () => {
    expect(printable('Kopi \u2615 \u2014 enak')).toBe('Kopi - enak')
    expect(printable('Liburan 🏝️ keluarga 👨‍👩‍👧 👍🏽 🇮🇩')).toBe('Liburan keluarga')
    expect(printable('☝🏽 1️⃣')).toBe('1')
    expect(printable('🎉🎂')).toBe('(emoji)')
    expect(printable('')).toBe('')
  })
  it('composes accents and marks what no font can draw', () => {
    expect(printable('Cafe\u0301 © ½')).toBe('Café © ½')
    expect(printable('寿司 Ω')).toBe('?? ?')
  })
})

/** What a PDF reader extracts from the text drawn with an embedded font: glyph ids mapped back. */
function embeddedText(pdf: string) {
  const unicode = new Map(
    [...pdf.matchAll(/^<([0-9a-f]{4})><([0-9a-f]{4})>$/gm)].map((m) => [
      m[1],
      String.fromCharCode(parseInt(m[2]!, 16)),
    ]),
  )
  return [...pdf.matchAll(/<([0-9a-f]+)> Tj/g)].map((m) =>
    m[1]!
      .match(/.{4}/g)!
      .map((glyph) => unicode.get(glyph) ?? '\ufffd')
      .join(''),
  )
}

describe('pdf beyond WinAnsi', () => {
  const file = readFileSync(new URL('./fonts/noto-sans-subset.ttf', import.meta.url))
  const notes = ['Dvořák', 'Đặng', 'Şirin', 'Ελληνικά', 'Привет Қазақ', '→ ✓ ≈ € • …', '“Kopi” – ₫ ★']
  const unicode = {
    ...report,
    walletLabel: 'Dompet Łódź',
    expenseByCategory: [{ ...report.expenseByCategory[0]!, name: 'Продукты' }],
    rows: notes.map((note) => ({ ...report.rows[0]!, note })),
  }

  it('embeds the font and keeps names and notes readable', () => {
    const text = embeddedText(buildPdf(unicode, file.toString('latin1')).output())
    for (const expected of [...notes, 'Dompet Łódź · Semua kategori', 'Продукты'])
      expect(text).toContain(expected)
  })
  it('keeps a wallet named only with emoji visible in a transfer', () => {
    const rows = [{ ...report.rows[0]!, wallet: 'Tunai', toWallet: '💰', note: '🎉' }]
    const output = buildPdf({ ...report, rows }).output()
    expect(output).toContain('Tunai > \\(emoji\\)')
    expect(output).toContain('\\(emoji\\)')
  })
  it('fetches the font only when the report needs it', async () => {
    const fetch = vi.fn(async () => new Response(new Uint8Array(file)))
    vi.stubGlobal('fetch', fetch)
    const rows = [{ ...report.rows[0]!, note: '“Kopi” … 🎉' }]
    const ordinary = await (await toPdf({ ...report, rows })).text()
    expect(fetch).not.toHaveBeenCalled()
    expect(ordinary).not.toContain('NotoSans')
    expect(await (await toPdf(unicode)).text()).toContain('/BaseFont /NotoSans')
    expect(fetch).toHaveBeenCalledOnce()
    vi.unstubAllGlobals()
  })
})
