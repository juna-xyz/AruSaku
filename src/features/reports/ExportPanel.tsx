import { FileSpreadsheet, FileText, Table } from 'lucide-react'
import { useState } from 'react'
import { Link } from '../../app/router'
import { readData } from '../../db/data'
import { useCategories, useWallets } from '../../db/hooks'
import { buildReport } from '../../export/report'
import { saveFile, shareFile } from '../../export/files'
import { runExport, type ExportKind } from '../../export/run'
import { isISODate, todayISO, type Range } from '../../lib/date'
import { NATIVE } from '../../lib/platform'
import { Field, Segmented } from '../../ui/bits'
import { errorMessage, toast } from '../../ui/feedback'

const FORMATS = [
  ['pdf', 'PDF', 'Laporan A4 siap cetak', FileText],
  ['xlsx', 'Excel', 'Workbook .xlsx dengan 6 lembar', FileSpreadsheet],
  ['csv', 'CSV', 'Daftar transaksi mentah', Table],
] as const

export function ExportPanel({ initial }: { initial: Range }) {
  const wallets = useWallets()
  const categories = useCategories()
  const [start, setStart] = useState(initial.start)
  const [end, setEnd] = useState(initial.end)
  const [walletId, setWalletId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [busy, setBusy] = useState<ExportKind | null>(null)
  const [share, setShare] = useState(false)
  const invalid = !isISODate(start) || !isISODate(end) || start > end

  async function run(kind: ExportKind) {
    setBusy(kind)
    try {
      const filter = { start, end, walletId: walletId || undefined, categoryId: categoryId || undefined }
      const report = buildReport(await readData(), filter, todayISO())
      const file = await runExport(kind, report)
      const name = `arusaku-laporan-${start}-sd-${end}.${kind}`
      if (NATIVE && share) await shareFile(file, name)
      else if (await saveFile(file, name))
        toast(NATIVE ? 'Laporan disimpan' : 'File dibuat di perangkatmu. Cek folder unduhan.')
    } catch (error) {
      toast(errorMessage(error), { error: true })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mt-3 space-y-3">
      <div className="pair">
        <Field label="Dari">
          <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Sampai">
          <input type="date" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />
        </Field>
        <Field label="Dompet">
          <select className="input" value={walletId} onChange={(e) => setWalletId(e.target.value)}>
            <option value="">Semua dompet</option>
            {wallets?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Kategori">
          <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Semua kategori</option>
            {categories?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.kind === 'income' ? 'masuk' : 'keluar'})
              </option>
            ))}
          </select>
        </Field>
      </div>
      {invalid && <p className="text-sm font-semibold text-danger">Rentang tanggal tidak valid.</p>}
      {categoryId && (
        <p className="text-sm text-muted">
          Dengan filter kategori, saldo awal dan akhir tidak disertakan karena tidak bermakna.
        </p>
      )}
      {NATIVE && (
        <Segmented
          label="Setelah laporan dibuat"
          value={share ? 'share' : 'save'}
          onChange={(value) => setShare(value === 'share')}
          options={[
            ['save', 'Simpan ke ponsel'],
            ['share', 'Bagikan'],
          ]}
        />
      )}
      <ul className="rows">
        {FORMATS.map(([kind, name, hint, Icon]) => (
          <li key={kind}>
            <button
              type="button"
              className="row"
              disabled={invalid || busy !== null}
              onClick={() => run(kind)}
            >
              <Icon size={22} aria-hidden />
              <span className="flex-1">
                <span className="block font-semibold">
                  {busy === kind ? `Menyiapkan ${name}…` : `Ekspor ${name}`}
                </span>
                <span className="block text-sm text-muted">{hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">
        File laporan untuk dibaca, bukan untuk dipulihkan. Untuk menyelamatkan data, buat{' '}
        <Link to="/backup" className="font-semibold text-primary underline">
          backup JSON
        </Link>
        .
      </p>
    </div>
  )
}
