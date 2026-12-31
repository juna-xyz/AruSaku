import type { ReportData } from './report'

/** Spreadsheet apps execute cells that start with these, so prefix such text with an apostrophe. */
export const escapeCell = (value: string | number) => {
  let text = String(value)
  if (typeof value === 'string')
    text = text
      // Nobody sees these, and an app that drops them finds the formula behind them.
      .replace(/(?![\t\r\n])\p{Cc}/gu, '')
      // Also after a comma, tab or line break, which become cell borders if the file is opened with the
      // wrong delimiter. ",-" followed by a space or nothing is ordinary price notation and is left alone.
      // The full-width signs count as well where East Asian text is usual.
      .replace(
        /(^[ "\t\r\n]*)(?=[=+\-@＝＋－＠])|([,\t\r\n][ "]*)(?=[=+@＝＋＠]|[-－](?![ \r\n]|$))/g,
        "$1$2'",
      )
  return /[";\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** `;` separated with a BOM, which Indonesian-locale Excel opens correctly. Amounts stay integers. */
export function toCSV(report: ReportData): string {
  const header = ['Tanggal', 'Jam', 'Jenis', 'Kategori', 'Dompet', 'Dompet Tujuan', 'Jumlah', 'Catatan']
  const rows = report.rows.map((r) => [
    r.date,
    r.time,
    r.type,
    r.category,
    r.wallet,
    r.toWallet,
    r.amount,
    r.note,
  ])
  return '\ufeff' + [header, ...rows].map((row) => row.map(escapeCell).join(';')).join('\r\n') + '\r\n'
}
