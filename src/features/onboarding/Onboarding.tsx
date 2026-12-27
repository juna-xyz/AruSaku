import { useLiveQuery } from 'dexie-react-hooks'
import { navigate } from '../../app/router'
import { db } from '../../db/db'
import { setSettings } from '../../db/settings'
import { Dialog } from '../../ui/Dialog'

export default function Onboarding() {
  const count = useLiveQuery(() => db.transactions.count())

  const acknowledge = async (next?: string) => {
    await setSettings({ onboarded: true })
    // Best effort: browsers may refuse, and the Backup page shows the real status.
    void navigator.storage?.persist?.().catch(() => false)
    if (next) navigate(next)
  }

  return (
    <Dialog title="Selamat datang di AruSaku" onClose={() => void acknowledge()}>
      <p className="text-sm font-semibold text-primary">Kenali ke mana uangmu pergi.</p>
      <p className="mt-2">
        Data kamu disimpan di perangkat ini. Menghapus data situs, menggunakan mode privat, mengganti browser,
        atau berpindah perangkat dapat menyebabkan data tidak tersedia atau hilang. Lakukan backup secara
        berkala agar catatan keuanganmu tetap aman.
      </p>
      <div className="mt-4 grid gap-2">
        <button type="button" className="btn btn-primary" data-autofocus onClick={() => acknowledge()}>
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
