import { X } from 'lucide-react'
import { Link, navigate } from '../../app/router'
import { useSettings } from '../../db/hooks'
import { saveSettings, toast } from '../../ui/feedback'
import { androidOffer, release } from './release'

const MONTH = 30 * 86_400_000

/** One quiet card at the end of Beranda. It never appears on its own once dismissed for good. */
export function AndroidPromo() {
  const { promoAfter } = useSettings()
  const offer = androidOffer()
  // eslint-disable-next-line react-hooks/purity -- the wait is a month; a render more or less is fine
  if (!offer || promoAfter < 0 || Date.now() < promoAfter) return null

  const never = async () => {
    if (await saveSettings({ promoAfter: -1 }))
      toast('Tidak akan muncul lagi. Unduhannya tetap ada di Tentang.', {
        action: { label: 'Urungkan', run: () => void saveSettings({ promoAfter: 0 }) },
      })
  }

  return (
    <section aria-labelledby="android-promo" className="panel relative pr-12">
      <h2 id="android-promo">Lebih praktis dengan AruSaku di Android</h2>
      <p className="mt-1 text-sm text-muted">
        Catat keuangan lebih cepat, langsung dari ponselmu, bahkan tanpa internet. Data di sini dipindahkan
        lewat file backup.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {offer === 'apk' ? (
          <a
            className="btn btn-primary"
            href={release!.apk}
            rel="noreferrer"
            // The page explains installing and moving the data; the download itself starts first.
            onClick={() => setTimeout(() => navigate('/android'))}
          >
            Unduh aplikasi
          </a>
        ) : (
          <Link to="/android" className="btn btn-primary">
            Unduh aplikasi
          </Link>
        )}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => saveSettings({ promoAfter: Date.now() + MONTH })}
        >
          Nanti saja
        </button>
      </div>
      <button
        type="button"
        className="btn btn-ghost btn-icon absolute top-1 right-1"
        aria-label="Jangan tampilkan lagi"
        onClick={never}
      >
        <X size={18} aria-hidden />
      </button>
    </section>
  )
}
