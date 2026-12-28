import { Download } from 'lucide-react'
import { Link } from '../../app/router'
import { formatBytes } from '../../lib/bytes'
import { NATIVE } from '../../lib/platform'
import { androidOffer, release } from './release'

/** Everything needed to install the app and to check the file before trusting it. */
export function AndroidDownload({ heading = true }) {
  if (NATIVE || !release) return null
  const Heading = heading ? 'h3' : 'h2'
  const facts = [
    ['Versi', release.version],
    ['Ukuran', formatBytes(release.size)],
    ['Minimal', `Android ${release.minAndroid}`],
  ]
  return (
    <section className="space-y-3">
      {heading && <h2>Aplikasi Android</h2>}
      <p className="text-sm">
        Sama seperti versi web, tetapi terpasang sebagai aplikasi: langsung jalan tanpa internet dan bisa
        dikunci dengan sidik jari.
      </p>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex flex-wrap gap-2">
          <a className="btn btn-primary" href={release.apk} rel="noreferrer">
            <Download size={18} aria-hidden /> Unduh APK
          </a>
          <Link to="/pindah" className="btn">
            Pindahkan data
          </Link>
        </div>
        {androidOffer() === 'page' && (
          <figure className="flex items-center gap-3 text-sm text-muted">
            <img
              src="/android-qr.svg"
              alt="Kode QR ke halaman unduhan AruSaku untuk Android"
              width="112"
              height="112"
              className="rounded-lg"
            />
            <figcaption className="max-w-40">
              Pindai dengan kamera ponsel untuk membuka halaman ini.
            </figcaption>
          </figure>
        )}
      </div>
      <div>
        <Heading className="mb-1 text-sm font-semibold">Cara memasang</Heading>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Unduh APK di ponsel Android, lalu buka filenya.</li>
          <li>
            Jika Android meminta, izinkan browser atau pengelola file memasang aplikasi. Izin ini bisa dicabut
            lagi sesudahnya.
          </li>
          <li>Pilih Instal, lalu buka AruSaku.</li>
        </ol>
        <p className="mt-2 text-sm">
          <strong>Pemasangan ditolak?</strong> Android bisa membatasi aplikasi dari luar toko. Versi web punya
          fitur utama yang sama: buka situs ini di Chrome, ketuk menu ⋮, lalu “Instal aplikasi” atau “Tambahkan
          ke layar utama”.
        </p>
        <p className="mt-2 text-sm text-muted">
          Aplikasi tidak memperbarui diri. Versi baru dipasang di atas yang lama tanpa menghapus data.
        </p>
      </div>
      <details className="text-sm">
        <summary className="min-h-11 py-3 font-semibold">Periksa keaslian file</summary>
        <p>SHA-256 dari file APK:</p>
        <code className="mt-1 block rounded-lg bg-sunken p-3 text-xs break-all select-all">
          {release.sha256}
        </code>
        <a
          className="mt-1 inline-flex min-h-11 items-center font-semibold text-primary underline"
          href={release.page}
          rel="noreferrer"
        >
          Rilis di GitHub
        </a>
      </details>
    </section>
  )
}
