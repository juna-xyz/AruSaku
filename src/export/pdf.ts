import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatDate } from '../lib/date'
import { formatIDR } from '../lib/money'
import fontUrl from './fonts/noto-sans-subset.ttf?url'
import type { ReportData } from './report'

const MARGIN = 14
const WIDTH = 210 - MARGIN * 2
const FOREST: [number, number, number] = [31, 77, 58]
const INK: [number, number, number] = [30, 36, 33]
const MUTED: [number, number, number] = [82, 93, 87]
const DANGER: [number, number, number] = [158, 59, 51]

/** Embedded only when a report needs it: Latin Extended, Greek, Cyrillic and common symbols. */
const UNICODE_FONT = 'NotoSans'
/** Which code points the embedded font can draw. Absent while only the built-in fonts are in use. */
type Has = (code: number) => boolean

// No font here draws emoji, so whole sequences go: pictures, skin tones, flags and keycaps.
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F|\u20E3/gu
// Joiners, variation selectors and other invisible characters.
const INVISIBLE = /\p{Default_Ignorable_Code_Point}/gu

// NFC, because jsPDF cannot place combining marks.
const clean = (text: string) =>
  text.normalize('NFC').replace(/\r/g, '').replace(/\t/g, ' ').replace(EMOJI, '').replace(INVISIBLE, '')

/** The built-in PDF fonts are WinAnsi only; typographic punctuation has a plain spelling there. */
const plain = (text: string) =>
  text
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, '...')

const needsFont = (text: string) => /[^\n\x20-\x7e\xa0-\xff]/u.test(plain(clean(text)))

/** Text as the chosen font can print it: `has` for the embedded font, otherwise a built-in one. */
export function printable(text: string, has?: Has) {
  const source = text.normalize('NFC')
  let dropped = source.search(EMOJI) >= 0
  const result = (has ? clean(source) : plain(clean(source))).replace(/[^\n]/gu, (char) => {
    const code = char.codePointAt(0)!
    if (has ? has(code) : (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) return char
    if (!/\p{Extended_Pictographic}/u.test(char)) return '?'
    dropped = true
    return ''
  })
  if (!dropped) return result
  return result.replace(/ {2,}/g, ' ').replace(/^ +| +$/gm, '') || '(emoji)'
}

/** For a name inside a longer line, where dropping its emoji would leave nothing to read. */
const named = (name: string) => (clean(name).trim() ? name : '(emoji)')

/** Picks the font for user text: the embedded one only where the built-in ones fall short. */
const fit = (text: string, has?: Has) =>
  has && needsFont(text)
    ? { font: UNICODE_FONT, text: printable(text, has) }
    : { font: 'helvetica', text: printable(text) }

/** Writes with the font `fit` chose and leaves it selected, so widths are measured correctly. */
function choose(doc: jsPDF, text: string, has?: Has) {
  const chosen = fit(text, has)
  doc.setFont(chosen.font, 'normal')
  return chosen.text
}

/** Returns the y below it; long wallet and category names take more than one line. */
function header(doc: jsPDF, report: ReportData, has?: Has) {
  doc.setFillColor(...FOREST).roundedRect(MARGIN, 12, 13, 13, 3, 3, 'F')
  doc.setDrawColor(255, 253, 247).setLineWidth(1.3).setLineCap('round').setLineJoin('round')
  doc.lines(
    [
      [3.2, -6.6],
      [3.2, 6.6],
    ],
    MARGIN + 3.3,
    22,
  )
  doc
    .setDrawColor(224, 168, 75)
    .setLineWidth(1)
    .line(MARGIN + 3.8, 20, MARGIN + 10, 19)
  doc
    .setTextColor(...INK)
    .setFont('helvetica', 'bold')
    .setFontSize(16)
    .text('AruSaku', MARGIN + 17, 18)
  doc
    .setFont('helvetica', 'normal')
    .setFontSize(10)
    .setTextColor(...MUTED)
  doc.text('Laporan Keuangan', MARGIN + 17, 23.5)
  const right = 210 - MARGIN
  doc.text(printable(report.periodLabel), right, 17, { align: 'right' })
  const filter = choose(doc, `${named(report.walletLabel)} · ${named(report.categoryLabel)}`, has)
  const lines = doc.splitTextToSize(filter, 110) as string[]
  doc.text(lines, right, 22, { align: 'right' })
  return 34 + (lines.length - 1) * 4.5
}

/** Ensures `height` mm are free, otherwise starts a new page; returns the y to draw at. */
function room(doc: jsPDF, y: number, height: number) {
  if (y + height <= 280) return y
  doc.addPage()
  return 16
}

function title(doc: jsPDF, text: string, y: number) {
  doc
    .setTextColor(...INK)
    .setFont('helvetica', 'bold')
    .setFontSize(11)
    .text(text, MARGIN, y)
  doc.setFont('helvetica', 'normal').setFontSize(8.5)
  return y + 5
}

function categoryChart(doc: jsPDF, report: ReportData, y: number, has?: Has) {
  const all = report.expenseByCategory
  if (!all.length) return y
  const rest = all.slice(8)
  const rows = rest.length
    ? [
        ...all.slice(0, 8),
        {
          name: 'Kategori lain',
          total: rest.reduce((s, c) => s + c.total, 0),
          share: rest.reduce((s, c) => s + c.share, 0),
        },
      ]
    : all
  y = title(doc, 'Pengeluaran per kategori', room(doc, y, rows.length * 6 + 8))
  const max = Math.max(...rows.map((r) => r.total))
  for (const row of rows) {
    const name = choose(doc, row.name, has)
    doc.setTextColor(...INK).text(doc.splitTextToSize(name, 42)[0] as string, MARGIN, y + 2.8)
    doc.setFont('helvetica', 'normal')
    doc.setFillColor(...FOREST).rect(MARGIN + 45, y, Math.max(0.5, (row.total / max) * 80), 3.6, 'F')
    const share = `${Math.round(row.share * 100)}%`
    doc.text(`${formatIDR(row.total)}  (${share})`, 210 - MARGIN, y + 2.8, { align: 'right' })
    y += 6
  }
  return y + 4
}

function trendChart(doc: jsPDF, report: ReportData, y: number) {
  const buckets = report.trend
  const max = Math.max(0, ...buckets.flatMap((b) => [b.income, b.expense]))
  if (!max) return y
  y = title(doc, 'Tren pemasukan (hijau) dan pengeluaran (merah)', room(doc, y, 48))
  doc.setTextColor(...MUTED).text(`Skala tertinggi ${formatIDR(max)}`, 210 - MARGIN, y - 5, {
    align: 'right',
  })
  const base = y + 30
  const slot = WIDTH / buckets.length
  const bar = Math.min(6, slot * 0.38)
  const every = Math.ceil(buckets.length / 9)
  buckets.forEach((b, i) => {
    const x = MARGIN + i * slot + slot / 2
    doc.setFillColor(...FOREST).rect(x - bar, base - (b.income / max) * 30, bar, (b.income / max) * 30, 'F')
    doc.setFillColor(...DANGER).rect(x, base - (b.expense / max) * 30, bar, (b.expense / max) * 30, 'F')
    if (i % every === 0) doc.text(printable(b.label), x, base + 4, { align: 'center' })
  })
  doc
    .setDrawColor(220, 214, 198)
    .setLineWidth(0.2)
    .line(MARGIN, base, 210 - MARGIN, base)
  return base + 12
}

/** `font` is the embedded font's file as a binary string. */
export function buildPdf(report: ReportData, font?: string): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: false })
  let has: Has | undefined
  if (font) {
    doc.addFileToVFS('noto.ttf', font)
    doc.addFont('noto.ttf', UNICODE_FONT, 'normal')
    doc.setFont(UNICODE_FONT)
    const { metadata } = doc.getFont() as unknown as {
      metadata: { characterToGlyph: (code: number) => number }
    }
    has = (code) => metadata.characterToGlyph(code) > 0
  }
  const cell = (text: string) => {
    const chosen = fit(text, has)
    return { content: chosen.text, styles: { font: chosen.font } }
  }
  let y = header(doc, report, has)

  const summary: [string, number | null][] = [
    ['Saldo awal', report.opening],
    ['Total pemasukan', report.income],
    ['Total pengeluaran', report.expense],
    ['Arus kas bersih', report.net],
    ['Transfer masuk', report.transfers && report.transfers.in],
    ['Transfer keluar', report.transfers && report.transfers.out],
    ['Saldo akhir', report.closing],
  ]
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN },
    theme: 'plain',
    styles: { fontSize: 10, textColor: INK, cellPadding: 1.4 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    body: summary.filter(([, v]) => v !== null).map(([label, v]) => [label, formatIDR(v!)]),
    didDrawPage: (data) => {
      y = data.cursor?.y ?? y
    },
  })
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9

  y = categoryChart(doc, report, y, has)
  y = trendChart(doc, report, y)

  y = title(doc, `Rincian transaksi (${report.rows.length})`, room(doc, y, 30))
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN, bottom: 18 },
    head: [['Tanggal', 'Jenis', 'Kategori', 'Dompet', 'Catatan', 'Jumlah']],
    body: report.rows.length
      ? report.rows.map((r) =>
          [
            formatDate(r.date, 'medium'),
            r.type,
            r.category || '-',
            r.toWallet ? `${named(r.wallet)} > ${named(r.toWallet)}` : r.wallet,
            r.note,
            r.signed ? formatIDR(r.signed) : formatIDR(r.amount),
          ].map(cell),
        )
      : [[{ content: 'Tidak ada transaksi pada periode ini.', colSpan: 6 }]],
    styles: { fontSize: 8, textColor: INK, cellPadding: 1.6, overflow: 'linebreak' },
    headStyles: { fillColor: FOREST, textColor: [255, 253, 247] },
    alternateRowStyles: { fillColor: [246, 243, 234] },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 22 },
      2: { cellWidth: 26 },
      3: { cellWidth: 30 },
      5: { cellWidth: 30, halign: 'right' },
    },
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
  })

  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    doc
      .setPage(page)
      .setFont('helvetica', 'normal')
      .setFontSize(8)
      .setTextColor(...MUTED)
    doc.text(`Dibuat ${formatDate(report.generatedOn)} dengan AruSaku`, MARGIN, 290)
    doc.text(`Halaman ${page} dari ${pages}`, 210 - MARGIN, 290, { align: 'right' })
  }
  return doc
}

/** Everything the user typed that the PDF prints. */
const userTexts = (report: ReportData) => [
  report.walletLabel,
  report.categoryLabel,
  ...report.expenseByCategory.map((c) => c.name),
  ...report.rows.flatMap((r) => [r.category, r.wallet, r.toWallet, r.note]),
]

/** jsPDF takes a TrueType file as a binary string. */
async function loadFont() {
  const response = await fetch(fontUrl)
  if (!response.ok) throw new Error(`Font ${response.status}`)
  let file = ''
  for (const byte of new Uint8Array(await response.arrayBuffer())) file += String.fromCharCode(byte)
  return file
}

export async function toPdf(report: ReportData): Promise<Blob> {
  const font = userTexts(report).some(needsFont) ? await loadFont() : undefined
  return buildPdf(report, font).output('blob')
}
