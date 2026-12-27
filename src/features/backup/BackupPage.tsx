import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, type FormEvent } from 'react'
import { serializeBackup } from '../../backup/format'
import { createSnapshot, deleteSnapshots, restoreSnapshot } from '../../backup/snapshots'
import { db } from '../../db/db'
import { readData } from '../../db/data'
import { useSettings } from '../../db/hooks'
import { setSettings } from '../../db/settings'
import { download } from '../../export/run'
import { todayISO } from '../../lib/date'
import { Field, PageHeader, Toggle } from '../../ui/bits'
import { attempt, confirm, errorMessage, toast, saveSettings } from '../../ui/feedback'
import { BackupStatusLine } from './BackupStatusLine'
import { ImportPanel } from './ImportPanel'

const size = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

function StorageStatus() {
  const [state, setState] = useState<{ persisted?: boolean; usage?: number; quota?: number }>({})
  const read = async () => {
    const persisted = await navigator.storage?.persisted?.()
    const estimate = await navigator.storage?.estimate?.()
    setState({ persisted, usage: estimate?.usage, quota: estimate?.quota })
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads an external, async browser API
    void read()
  }, [])

  const request = async () => {
    const granted = await navigator.storage.persist()
    await read()
    toast(
      granted
        ? 'Browser setuju tidak menghapus data otomatis.'
        : 'Browser belum mengizinkan. Pasang AruSaku atau buat backup berkala.',
    )
  }

  return (
    <section>
      <h2 className="mb-1">Penyimpanan</h2>
      <p className="text-sm">
        {state.persisted === undefined
          ? 'Browser ini tidak melaporkan status penyimpanan persisten.'
          : state.persisted
            ? 'Penyimpanan persisten aktif: browser tidak akan menghapus data secara otomatis.'
            : 'Penyimpanan belum persisten: browser bisa menghapus data saat ruang menipis.'}
      </p>
      {state.usage !== undefined && state.quota ? (
        <p className="text-sm text-muted">
          Terpakai {size(state.usage)} dari sekitar {size(state.quota)}.
        </p>
      ) : null}
      <p className="text-sm text-muted">Menghapus data situs tetap menghapus semuanya.</p>
      {state.persisted === false && (
        <button type="button" className="btn mt-2" onClick={request}>
          Minta penyimpanan persisten
        </button>
      )}
    </section>
  )
}

function CreateBackup() {
  const [protect, setProtect] = useState(false)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const problem = !protect
    ? ''
    : password.length < 8
      ? 'Password minimal 8 karakter'
      : password !== repeat
        ? 'Password belum sama'
        : ''

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      const takenAt = Date.now()
      const file = await serializeBackup(await readData(), protect ? password : undefined)
      const suffix = protect ? '-terenkripsi' : ''
      download(new Blob([file], { type: 'application/json' }), `arusaku-backup-${todayISO()}${suffix}.json`)
      setPassword('')
      setRepeat('')
      // A download request alone does not prove the file was stored anywhere.
      const saved = await confirm({
        title: 'Sudah tersimpan?',
        body: 'Cek folder unduhan, lalu pindahkan file backup ke tempat aman di luar browser (mis. Drive atau komputer).',
        confirmLabel: 'Ya, sudah',
      })
      if (saved) {
        await setSettings({ lastBackupAt: takenAt })
        toast('Backup dicatat')
      }
    } catch (error) {
      toast(errorMessage(error), { error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <h2 className="mb-1">Buat backup</h2>
      <p className="text-sm text-muted">Satu file JSON berisi semua data dan pengaturan.</p>
      <form onSubmit={submit} className="space-y-2">
        <Toggle label="Lindungi dengan password" checked={protect} onChange={setProtect} />
        {protect && (
          <>
            <Field label="Password">
              <input
                type="password"
                className="input"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <Field label="Ulangi password">
              <input
                type="password"
                className="input"
                autoComplete="new-password"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
              />
            </Field>
            <p className="text-sm font-semibold text-amber">
              Password yang terlupa tidak bisa dipulihkan oleh siapa pun.
            </p>
            {problem && password && <p className="text-sm text-muted">{problem}</p>}
          </>
        )}
        <button type="submit" className="btn btn-primary w-full" disabled={busy || !!problem}>
          {busy ? 'Menyiapkan…' : 'Unduh backup'}
        </button>
      </form>
    </section>
  )
}

function Snapshots() {
  const { snapshotLimit } = useSettings()
  const snapshots = useLiveQuery(() => db.snapshots.orderBy('createdAt').reverse().toArray())

  const restore = async (id: string) => {
    const ok = await confirm({
      title: 'Pulihkan snapshot?',
      body: 'Data saat ini diganti. Kondisi sekarang disimpan dulu sebagai snapshot baru.',
      confirmLabel: 'Pulihkan',
      danger: true,
    })
    if (ok) await attempt(() => restoreSnapshot(id), 'Snapshot dipulihkan')
  }
  const remove = async (id: string) => {
    const ok = await confirm({
      title: 'Hapus snapshot?',
      body: 'Salinan pemulihan ini tidak bisa dikembalikan.',
      confirmLabel: 'Hapus',
      danger: true,
    })
    if (ok) await attempt(() => deleteSnapshots([id]), 'Snapshot dihapus')
  }

  return (
    <section>
      <h2 className="mb-1">Snapshot lokal</h2>
      <p className="text-sm text-muted">
        Salinan otomatis di perangkat ini. Ikut hilang jika data situs dihapus, jadi bukan pengganti backup.
      </p>
      <div className="my-2 flex flex-wrap items-end gap-2">
        <Field label="Simpan paling banyak">
          <select
            className="input"
            value={snapshotLimit}
            onChange={(e) => saveSettings({ snapshotLimit: Number(e.target.value) })}
          >
            {[3, 5, 10].map((n) => (
              <option key={n} value={n}>
                {n} snapshot
              </option>
            ))}
          </select>
        </Field>
        <button
          type="button"
          className="btn"
          onClick={() => attempt(() => createSnapshot('Manual'), 'Snapshot dibuat')}
        >
          Buat snapshot
        </button>
      </div>
      {snapshots?.length === 0 && <p className="text-sm text-muted">Belum ada snapshot.</p>}
      <ul className="rows">
        {snapshots?.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-2 py-2">
            <div className="mr-auto basis-full text-sm sm:basis-48">
              <p className="font-semibold">{s.reason}</p>
              <p className="text-muted">
                {new Date(s.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
                {s.transactions} transaksi · {size(s.size)}
              </p>
            </div>
            <button type="button" className="btn" onClick={() => restore(s.id)}>
              Pulihkan
            </button>
            <button type="button" className="btn btn-danger" onClick={() => remove(s.id)}>
              Hapus
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function BackupPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Backup & pemulihan" back="/lainnya" />
      <BackupStatusLine />
      <CreateBackup />
      <ImportPanel />
      <Snapshots />
      <StorageStatus />
    </div>
  )
}
