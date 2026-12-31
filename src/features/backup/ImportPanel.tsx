import { CircleCheck } from 'lucide-react'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { MAX_FILE_BYTES, parseBackup, PasswordRequired } from '../../backup/format'
import { applyImport, previewImport, type ImportOptions } from '../../backup/restore'
import { readData, type Data } from '../../db/data'
import { setSettings } from '../../db/settings'
import { formatDate } from '../../lib/date'
import { NATIVE } from '../../lib/platform'
import { Field, Money, Segmented } from '../../ui/bits'
import { attempt, confirm, errorMessage } from '../../ui/feedback'

interface Loaded {
  data: Data
  preview: ReturnType<typeof previewImport>
}

const covers = (p: Loaded['preview']) => p.recorded > 0 && !p.missing && !p.conflicts

/** The verdict on the file itself, before any question about restoring it. */
function Verdict({ preview }: { preview: Loaded['preview'] }) {
  const behind = preview.missing + preview.conflicts
  return (
    <p className="flex gap-2 text-sm font-semibold">
      <CircleCheck size={18} className="shrink-0 text-primary" aria-hidden />
      <span>
        File utuh dan bisa dipulihkan.{' '}
        {!preview.recorded
          ? ''
          : covers(preview)
            ? 'Semua data di perangkat ini ada di dalamnya, jadi dicatat sebagai backup terbaru.'
            : `${behind} data di perangkat ini berbeda atau belum ada di dalamnya.`}
      </span>
    </p>
  )
}

export function ImportPanel() {
  const [text, setText] = useState('')
  const [password, setPassword] = useState('')
  const [needsPassword, setNeedsPassword] = useState(false)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [restored, setRestored] = useState<{ transactions: number; wallets: number; balance: number }>()
  const [options, setOptions] = useState<ImportOptions>({
    mode: 'merge',
    conflict: 'newer',
    skipLookalikes: true,
  })

  const reset = () => {
    setText('')
    setPassword('')
    setNeedsPassword(false)
    setLoaded(null)
    setError('')
  }

  async function load(content: string, secret?: string) {
    setBusy(true)
    setError('')
    try {
      const data = await parseBackup(content, secret)
      const checkedAt = Date.now()
      const preview = previewImport(await readData(), data)
      setLoaded({ data, preview })
      // The best proof there is of a good backup: a file that came back, intact and complete.
      if (covers(preview)) await setSettings({ lastBackupAt: checkedAt })
      setNeedsPassword(false)
    } catch (cause) {
      if (cause instanceof PasswordRequired) setNeedsPassword(true)
      else setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    reset()
    setRestored(undefined)
    if (file.size > MAX_FILE_BYTES) return setError('File terlalu besar untuk backup AruSaku')
    // Reading can take a while already, for a file that still has to come from the cloud.
    setBusy(true)
    try {
      const content = await file.text()
      setText(content)
      await load(content)
    } catch (cause) {
      setError(errorMessage(cause))
    }
    setBusy(false)
  }

  async function restore() {
    const replace = options.mode === 'replace'
    const ok = await confirm({
      title: replace ? 'Ganti semua data?' : 'Gabungkan data?',
      body: replace
        ? 'Semua data di perangkat ini diganti dengan isi file. Snapshot dibuat lebih dulu.'
        : 'Data dari file ditambahkan ke data di perangkat ini. Snapshot dibuat lebih dulu.',
      confirmLabel: 'Pulihkan',
      danger: replace,
    })
    if (!ok || !loaded) return
    const work = async () => {
      await applyImport(loaded.data, options)
      const now = previewImport({ ...loaded.data, transactions: [] }, await readData())
      setRestored({ ...now.counts, balance: now.balance })
    }
    setBusy(true)
    if (await attempt(work, 'Data dipulihkan')) reset()
    setBusy(false)
  }

  return (
    <section className="space-y-3">
      <div>
        <h2>Periksa atau pulihkan file</h2>
        <p className="text-sm text-muted">
          File diperiksa dulu. Data baru berubah setelah kamu memilih Pulihkan.
        </p>
      </div>
      <Field label="Pilih file backup (.json)">
        <input
          type="file"
          // Android hides files whose type it does not know, and chat apps often drop the type.
          accept={NATIVE ? undefined : '.json,application/json'}
          className="input py-2"
          // A slow file must not finish after, and replace, the one chosen next.
          disabled={busy}
          onChange={choose}
        />
      </Field>
      {restored && (
        <p className="panel text-sm">
          Sekarang ada <strong>{restored.transactions} transaksi</strong> di {restored.wallets} dompet, dengan
          total saldo <Money value={restored.balance} className="font-bold" />. Cocokkan dengan perangkat
          asal.
        </p>
      )}
      <div aria-live="polite">
        {busy && !loaded && <p className="text-sm text-muted">Memeriksa file…</p>}
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
      </div>
      {needsPassword && (
        <form
          className="flex gap-2"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            void load(text, password)
          }}
        >
          <input
            type="password"
            className="input"
            aria-label="Password backup"
            placeholder="Password backup"
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!password || busy}>
            Buka
          </button>
        </form>
      )}
      {loaded && (
        <div className="panel space-y-3">
          <Verdict preview={loaded.preview} />
          <div>
            <p className="font-bold">Pratinjau impor</p>
            <p className="text-sm">
              {loaded.preview.counts.transactions} transaksi
              {loaded.preview.from &&
                ` (${formatDate(loaded.preview.from)} – ${formatDate(loaded.preview.to!)})`}
              , {loaded.preview.counts.wallets} dompet, {loaded.preview.counts.categories} kategori,{' '}
              {loaded.preview.counts.budgets} anggaran, {loaded.preview.counts.goals} target,{' '}
              {loaded.preview.counts.goalEntries} catatan tabungan, {loaded.preview.counts.recurring} jadwal
              berulang, {loaded.preview.counts.templates} favorit. Total saldo{' '}
              <Money value={loaded.preview.balance} />.
            </p>
            {(loaded.preview.paused || loaded.preview.backlog > 0) && (
              <p className="text-sm font-semibold text-amber">
                {loaded.preview.paused
                  ? 'Jadwal di file ini akan mencatat terlalu banyak transaksi, jadi diimpor dalam keadaan dijeda.'
                  : `Jadwal di file ini akan langsung mencatat hingga ${loaded.preview.backlog} transaksi yang sudah jatuh tempo.`}
              </p>
            )}
            <p className="text-sm text-muted">
              {loaded.preview.added} data baru · {loaded.preview.identical} sama persis ·{' '}
              {loaded.preview.conflicts} berbeda · {loaded.preview.lookalikes} mirip transaksi yang ada
            </p>
          </div>
          <Segmented
            label="Cara memulihkan"
            value={options.mode}
            onChange={(mode) => setOptions({ ...options, mode })}
            options={[
              ['merge', 'Gabungkan'],
              ['replace', 'Ganti semua'],
            ]}
          />
          {options.mode === 'merge' && (
            <>
              <Field label="Jika data yang sama berbeda isi">
                <select
                  className="input"
                  value={options.conflict}
                  onChange={(e) =>
                    setOptions({ ...options, conflict: e.target.value as ImportOptions['conflict'] })
                  }
                >
                  <option value="newer">Pakai yang paling baru diubah</option>
                  <option value="local">Pertahankan data perangkat ini</option>
                  <option value="file">Pakai data dari file</option>
                </select>
              </Field>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-5 accent-primary"
                  checked={options.skipLookalikes}
                  onChange={(e) => setOptions({ ...options, skipLookalikes: e.target.checked })}
                />
                Lewati transaksi yang mirip (kemungkinan duplikat)
              </label>
            </>
          )}
          <div className="pair">
            <button type="button" className="btn" disabled={busy} onClick={reset}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={restore}>
              {busy ? 'Memulihkan…' : 'Pulihkan'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
