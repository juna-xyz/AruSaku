import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { navigate } from '../../app/router'
import { parseBackup } from '../../backup/format'
import { applyImport } from '../../backup/restore'
import { storeSnapshot } from '../../backup/snapshots'
import { db } from '../../db/db'
import { setSettings } from '../../db/settings'
import { IOS_TAB, NATIVE, OLD_SITE, SITE } from '../../lib/platform'
import { native } from '../../native/bridge'
import { Dialog } from '../../ui/Dialog'
import { attempt } from '../../ui/feedback'

const acknowledge = async (next?: string) => {
  await setSettings({ onboarded: true })
  // Best effort: browsers may refuse, and the Backup page shows the real status.
  void navigator.storage?.persist?.().catch(() => false)
  if (next) navigate(next)
}

function WebWelcome() {
  const count = useLiveQuery(() => db.transactions.count())
  const moved = OLD_SITE && count === 0
  return (
    <Dialog title="Selamat datang di AruSaku" onClose={() => void acknowledge()}>
      <p className="text-sm font-semibold text-primary">Kenali ke mana uangmu pergi.</p>
      <p className="mt-2">
        Data kamu disimpan di perangkat ini. Menghapus data situs, menggunakan mode privat, mengganti browser,
        atau berpindah perangkat dapat menyebabkan data tidak tersedia atau hilang. Lakukan backup secara
        berkala agar catatan keuanganmu tetap aman.
      </p>
      {IOS_TAB && (
        <p className="mt-2 font-semibold text-amber">
          Di iPhone dan iPad, pasang dulu sebelum mencatat: Bagikan, lalu “Tambahkan ke Layar Utama”. Di tab
          browser, data bisa dihapus otomatis bila AruSaku tidak dibuka selama tujuh hari.
        </p>
      )}
      {moved && (
        <p className="mt-2 font-semibold">
          AruSaku pindah ke <span className="inline-block">{SITE}</span>. Mulai di sana supaya catatanmu tidak
          perlu dipindahkan nanti.
        </p>
      )}
      <div className="mt-4 grid gap-2">
        {moved && (
          <a href={`https://${SITE}`} className="btn btn-primary">
            Buka alamat baru
          </a>
        )}
        <button
          type="button"
          className={moved ? 'btn' : 'btn btn-primary'}
          data-autofocus
          onClick={() => acknowledge()}
        >
          Saya Mengerti
        </button>
        <button type="button" className="btn" onClick={() => acknowledge('/privasi')}>
          Pelajari Selengkapnya
        </button>
        {!!count && (
          <button type="button" className="btn" onClick={() => acknowledge('/backup')}>
            Backup Sekarang
          </button>
        )}
      </div>
    </Dialog>
  )
}

function AndroidWelcome() {
  const [kept, setKept] = useState<string>()
  // Leaving waits for this answer: a copy that is still being read must not be lost.
  const [copy] = useState(() =>
    native.kept().then(
      ({ data }) => data,
      () => undefined,
    ),
  )
  useEffect(() => void copy.then(setKept), [copy])
  const recoverButton = useRef<HTMLButtonElement>(null)
  useEffect(() => recoverButton.current?.focus(), [kept])

  /** Starting without the copy must not lose it: the next daily copy takes its place. */
  const leave = async (next?: string) => {
    const data = await copy
    if (data) {
      const backup = parseBackup(data)
      const readable = await attempt(() => backup)
      // Not stored means staying: the next daily copy would replace the only one left.
      if (readable && !(await attempt(async () => storeSnapshot(await backup, 'Salinan pemulihan')))) return
    }
    await acknowledge(next)
  }

  // An empty app that still has its recovery copy has lost its database.
  const recover = async () => {
    const restore = async () =>
      applyImport(await parseBackup(kept!), { mode: 'replace', conflict: 'file', skipLookalikes: false })
    if (await attempt(restore, 'Data dipulihkan')) await acknowledge()
  }

  return (
    <Dialog title="Selamat datang di AruSaku" onClose={() => void leave()}>
      <p className="text-sm font-semibold text-primary">Kenali ke mana uangmu pergi.</p>
      <p className="mt-2">
        Catatanmu hanya disimpan di ponsel ini, tanpa akun dan tanpa internet. Mencopot aplikasi ikut
        menghapus catatan, jadi buat backup secara berkala.
      </p>
      {kept && (
        <div className="panel mt-3 !border-amber">
          <p className="text-sm">
            Data utama tidak ditemukan, tetapi salinan pemulihan harian masih ada di ponsel ini. Bila
            dilewati, salinan itu tetap tersedia sebagai snapshot di halaman Backup.
          </p>
          <button type="button" className="btn btn-primary mt-2 w-full" onClick={recover} ref={recoverButton}>
            Pulihkan salinan terakhir
          </button>
        </div>
      )}
      <div className="mt-4 grid gap-2">
        <button
          type="button"
          className={`btn ${kept ? '' : 'btn-primary'}`}
          data-autofocus
          onClick={() => leave()}
        >
          Mulai dari awal
        </button>
        <button type="button" className="btn" onClick={() => leave('/backup')}>
          Impor backup AruSaku
        </button>
        <button type="button" className="btn" onClick={() => leave('/pindah')}>
          Panduan pindah dari versi web
        </button>
      </div>
    </Dialog>
  )
}

export default NATIVE ? AndroidWelcome : WebWelcome
