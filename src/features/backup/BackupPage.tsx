import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, type FormEvent } from 'react'
import { serializeBackup } from '../../backup/format'
import { createSnapshot, deleteSnapshots, restoreSnapshot } from '../../backup/snapshots'
import { db, newestFirst } from '../../db/db'
import { readData } from '../../db/data'
import { useSettings } from '../../db/hooks'
import { setSettings } from '../../db/settings'
import { saveFile, shareFile } from '../../export/files'
import { formatDate, todayISO, toISO } from '../../lib/date'
import { IOS_TAB, NATIVE } from '../../lib/platform'
import { Field, PageHeader, Toggle } from '../../ui/bits'
import { attempt, confirm, errorMessage, toast, saveSettings } from '../../ui/feedback'
import { backupStatus } from '../../backup/status'
import { formatBytes } from '../../lib/bytes'
import { LOOK } from './BackupStatusLine'
import { ImportPanel } from './ImportPanel'

/** What would survive losing this device, in one sentence, and what to do about it. */
function Status() {
  const { lastBackupAt, lastChangeAt } = useSettings()
  const status = backupStatus({ lastBackupAt, lastChangeAt })
  const date = formatDate(toISO(new Date(lastBackupAt)))
  const pending = status === 'stale' || lastChangeAt > lastBackupAt
  return (
    <section className="panel" aria-labelledby="backup-status">
      <h2 id="backup-status" className="flex items-center gap-2">
        <span className={`size-2.5 shrink-0 rounded-full ${LOOK[status].dot}`} aria-hidden />
        {LOOK[status].text}
      </h2>
      <p className="mt-1 text-sm">
        {!lastBackupAt
          ? `Semua catatan hanya ada di ${NATIVE ? 'ponsel' : 'browser'} ini. Kalau hilang, tidak ada yang bisa mengembalikannya.`
          : pending
            ? `Backup terakhir ${date}. Perubahan sesudahnya belum ikut tersimpan.`
            : `Semua catatan sampai sekarang ada di backup ${date}.`}
      </p>
      {lastBackupAt > 0 && (
        <p className="mt-1 text-sm text-muted">
          Belum yakin filenya masih baik? Periksa di bawah tanpa mengubah data.
        </p>
      )}
    </section>
  )
}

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

  if (NATIVE)
    return (
      <section>
        <h2 className="mb-1">Penyimpanan</h2>
        {state.usage !== undefined && <p className="text-sm">Terpakai {formatBytes(state.usage)}.</p>}
        <p className="text-sm text-muted">
          Memperbarui aplikasi tidak menghapus data. Mencopot aplikasi atau menghapus data aplikasi menghapus
          semuanya. Satu salinan harian disimpan terpisah, untuk berjaga-jaga jika penyimpanan utama rusak.
        </p>
      </section>
    )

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
      {IOS_TAB && (
        <p className="text-sm font-semibold text-amber">
          Di tab ini, data juga bisa dihapus otomatis bila AruSaku tidak dibuka selama tujuh hari. Buat
          backup, tambahkan AruSaku ke Layar Utama, lalu pulihkan di sana.
        </p>
      )}
      {state.usage !== undefined && state.quota ? (
        <p className="text-sm text-muted">
          Terpakai {formatBytes(state.usage)} dari sekitar {formatBytes(state.quota)}.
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

  async function create(share: boolean) {
    setBusy(true)
    try {
      const takenAt = Date.now()
      const file = await serializeBackup(await readData(), protect ? password : undefined)
      const suffix = protect ? '-terenkripsi' : ''
      const blob = new Blob([file], { type: 'application/json' })
      const name = `arusaku-backup-${todayISO()}${suffix}.json`
      if (NATIVE && share) await shareFile(blob, name)
      else if (!(await saveFile(blob, name))) return
      setPassword('')
      setRepeat('')
      // Only the Android app knows that the file was written: a download or share request proves nothing.
      const saved =
        (NATIVE && !share) ||
        (await confirm({
          title: 'Sudah tersimpan?',
          body: share
            ? 'Pastikan file backup sampai di tempat aman di luar ponsel ini.'
            : 'Cek folder unduhan, lalu pindahkan file backup ke tempat aman di luar browser (mis. Drive atau komputer).',
          confirmLabel: 'Ya, sudah',
        }))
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
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          void create(false)
        }}
        className="space-y-2"
      >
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
          {busy ? 'Menyiapkan…' : NATIVE ? 'Simpan backup' : 'Unduh backup'}
        </button>
        {NATIVE && (
          <button
            type="button"
            className="btn w-full"
            disabled={busy || !!problem}
            onClick={() => create(true)}
          >
            Bagikan ke aplikasi lain
          </button>
        )}
      </form>
    </section>
  )
}

function Snapshots() {
  const { snapshotLimit } = useSettings()
  const snapshots = useLiveQuery(async () => newestFirst(await db.snapshots.toArray()))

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
        Salinan otomatis di perangkat ini, untuk membatalkan kesalahan. Ikut hilang jika{' '}
        {NATIVE ? 'aplikasi dicopot' : 'data situs dihapus'}, jadi bukan pengganti backup.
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
                {s.transactions} transaksi · {formatBytes(s.size)}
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
      <Status />
      <CreateBackup />
      <ImportPanel />
      <Snapshots />
      <StorageStatus />
    </div>
  )
}
