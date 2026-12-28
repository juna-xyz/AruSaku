import writeXlsxFile from 'write-excel-file/universal-single-thread'
import type { ReportData } from './report'

const RUPIAH = '"Rp" #,##0;-"Rp" #,##0'

type Cell = Record<string, unknown> | string | null

const bold = (value: string): Cell => ({ value, fontWeight: 'bold' })
/** The value goes along with the formula: previews in chat and mail apps do not calculate. */
const money = (value: number, formula?: string): Cell => ({ type: Number, value, formula, format: RUPIAH })
const ratio = (part: number, whole: number, formula: string): Cell => ({
  type: Number,
  value: whole > 0 ? part / whole : 0,
  formula,
  format: '0%',
})
const int = (value: number): Cell => ({ type: Number, value, format: '#,##0' })
const date = (iso: string): Cell => {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number)
  return { type: Date, value: new Date(Date.UTC(y, m - 1, d)), format: 'dd/mm/yyyy' }
}
const text = (value: string): Cell => (value ? { type: String, value } : null)

function table(sheet: string, header: string[], widths: number[], rows: Cell[][]) {
  return {
    sheet,
    columns: widths.map((width) => ({ width })),
    stickyRowsCount: 1,
    autoFilter: { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: header.length } },
    data: [header.map(bold), ...rows],
  }
}

function buildSheets(report: ReportData) {
  const last = Math.max(2, report.rows.length + 1)
  const total = (type: string) => `SUMIFS(Transaksi!G2:G${last},Transaksi!C2:C${last},"${type}")`
  const summary: Cell[][] = [
    [bold('AruSaku — Laporan Keuangan'), null],
    ['Periode', report.periodLabel],
    ['Dompet', report.walletLabel],
    ['Kategori', report.categoryLabel],
    ['Dibuat', date(report.generatedOn)],
    [null, null],
    ['Saldo awal', report.opening === null ? '-' : money(report.opening)],
    ['Total pemasukan', money(report.income, total('Pemasukan'))],
    ['Total pengeluaran', money(report.expense, total('Pengeluaran'))],
    ['Arus kas bersih', money(report.net, 'B8-B9')],
    ...(report.transfers
      ? [
          ['Transfer masuk', money(report.transfers.in)],
          ['Transfer keluar', money(report.transfers.out)],
        ]
      : []),
    ['Saldo akhir', report.closing === null ? '-' : money(report.closing)],
    [null, null],
    [bold('Pengeluaran per kategori'), bold('Jumlah')],
    ...report.expenseByCategory.map((c): Cell[] => [c.name, money(c.total)]),
  ]

  return [
    { sheet: 'Ringkasan', columns: [{ width: 28 }, { width: 24 }], data: summary },
    table(
      'Transaksi',
      ['Tanggal', 'Jam', 'Jenis', 'Kategori', 'Dompet', 'Dompet Tujuan', 'Jumlah', 'Catatan'],
      [13, 8, 14, 18, 18, 18, 18, 48],
      report.rows.map((r) => [
        date(r.date),
        r.time,
        r.type,
        text(r.category),
        r.wallet,
        text(r.toWallet),
        money(r.amount),
        text(r.note),
      ]),
    ),
    table(
      'Dompet',
      [
        'Dompet',
        'Jenis',
        'Saldo awal',
        'Pemasukan',
        'Pengeluaran',
        'Transfer masuk',
        'Transfer keluar',
        'Saldo akhir',
      ],
      [22, 16, 18, 18, 18, 18, 18, 18],
      report.wallets.map((w, i) => {
        const n = i + 2
        return [
          w.name,
          w.kind,
          money(w.opening),
          money(w.income),
          money(w.expense),
          money(w.transferIn),
          money(w.transferOut),
          money(w.closing, `C${n}+D${n}-E${n}+F${n}-G${n}`),
        ]
      }),
    ),
    table(
      'Kategori',
      ['Kategori', 'Jenis', 'Status', 'Jumlah transaksi', 'Total'],
      [22, 16, 14, 18, 18],
      report.categories.map((c) => [c.name, c.kind, c.status, int(c.count), money(c.total)]),
    ),
    table(
      'Anggaran',
      ['Bulan', 'Kategori', 'Batas', 'Terpakai', 'Sisa', 'Terpakai (%)'],
      [10, 24, 18, 18, 18, 14],
      report.budgets.map((b, i) => {
        const n = i + 2
        return [
          b.month,
          b.category,
          money(b.limit),
          money(b.spent),
          money(b.limit - b.spent, `C${n}-D${n}`),
          ratio(b.spent, b.limit, `IF(C${n}>0,D${n}/C${n},0)`),
        ]
      }),
    ),
    table(
      'Target Tabungan',
      ['Target', 'Jumlah target', 'Tersimpan', 'Sisa', 'Progres', 'Tanggal target'],
      [26, 18, 18, 18, 12, 16],
      report.goals.map((g, i) => {
        const n = i + 2
        return [
          g.name,
          money(g.target),
          money(g.saved),
          money(Math.max(g.target - g.saved, 0), `MAX(B${n}-C${n},0)`),
          ratio(g.saved, g.target, `IF(B${n}>0,C${n}/B${n},0)`),
          g.targetDate ? date(g.targetDate) : null,
        ]
      }),
    ),
  ]
}

export const toXlsx = (report: ReportData): Promise<Blob> =>
  writeXlsxFile(buildSheets(report) as never).toBlob()
