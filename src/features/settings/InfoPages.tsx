import { version } from '../../../package.json'
import { NATIVE } from '../../lib/platform'
import { PageHeader } from '../../ui/bits'
import { AndroidDownload } from '../android/AndroidDownload'

export function AboutPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Tentang AruSaku" back="/lainnya" />
      <div className="flex items-center gap-3">
        <img src="/favicon.svg" alt="" width="56" height="56" />
        <div>
          <p className="text-xl font-extrabold">AruSaku</p>
          <p className="text-sm text-muted">Kenali ke mana uangmu pergi. Versi {version}</p>
        </div>
      </div>
      <div>
        <p>
          Developed by{' '}
          <a
            className="inline-flex min-h-11 items-center font-semibold text-primary underline"
            href="https://github.com/juna-xyz"
            rel="noreferrer"
          >
            Juna (@juna-xyz)
          </a>
        </p>
        <p>
          <a
            className="inline-flex min-h-11 items-center font-semibold text-primary underline"
            href="https://github.com/juna-xyz/AruSaku"
            rel="noreferrer"
          >
            Kode sumber di GitHub
          </a>
        </p>
        <p>
          <a
            className="inline-flex min-h-11 items-center font-semibold text-primary underline"
            href="/licenses.txt"
            target="_blank"
          >
            Lisensi pustaka pihak ketiga
          </a>
        </p>
      </div>
      <AndroidDownload />
      <section className="text-sm text-muted">
        <h2 className="mb-1 text-ink">Lisensi MIT</h2>
        <p>Copyright (c) 2026 Juna (juna-xyz)</p>
        <p className="mt-2">
          Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
          associated documentation files (the &quot;Software&quot;), to deal in the Software without
          restriction, including without limitation the rights to use, copy, modify, merge, publish,
          distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
          Software is furnished to do so, subject to the following conditions:
        </p>
        <p className="mt-2">
          The above copyright notice and this permission notice shall be included in all copies or substantial
          portions of the Software.
        </p>
        <p className="mt-2">
          THE SOFTWARE IS PROVIDED &quot;AS IS&quot;, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED,
          INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
          NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES
          OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
          CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
        </p>
      </section>
    </div>
  )
}

const PRIVACY = [
  [
    'Di mana data disimpan',
    NATIVE
      ? 'Semua catatan disimpan di penyimpanan pribadi aplikasi ini, yang tidak bisa dibuka aplikasi lain. Tidak ada akun, server, atau database di luar perangkat.'
      : 'Semua catatan disimpan di IndexedDB, penyimpanan milik browser di perangkatmu. Tidak ada akun, server, atau database di luar perangkat.',
  ],
  [
    'Apa yang dikirim',
    NATIVE
      ? 'Tidak ada. AruSaku tanpa analitik, iklan, pelacakan, atau telemetri. Aplikasi ini bahkan tidak meminta izin internet.'
      : 'Tidak ada. AruSaku tanpa analitik, iklan, pelacakan, atau telemetri. Server hanya mengirim file aplikasi, seperti situs web biasa.',
  ],
  [
    'Batasannya',
    NATIVE
      ? 'AruSaku tidak menambah enkripsi sendiri; Android sudah mengenkripsi penyimpanan ponsel. Kunci aplikasi menutup tampilan dari orang yang meminjam ponselmu.'
      : 'Data di perangkat tidak dienkripsi oleh AruSaku. Kunci aplikasi hanya menutup tampilan: orang yang paham teknis dan memegang perangkatmu tetap bisa membaca penyimpanan browser. Gunakan kunci layar, dan hindari perangkat bersama.',
  ],
  [
    'Risiko kehilangan',
    NATIVE
      ? 'Mencopot aplikasi, menghapus data aplikasi, atau berganti ponsel membuat data hilang, termasuk snapshot lokal. Hanya file backup di luar aplikasi yang bisa menyelamatkannya.'
      : 'Menghapus data situs, mode privat, berganti browser, perangkat, atau alamat situs membuat data tidak tersedia. Snapshot lokal ikut hilang. Hanya file backup di luar browser yang bisa menyelamatkannya.',
  ],
  [
    'File yang kamu ekspor',
    'Backup tanpa password, CSV, Excel, dan PDF bisa dibaca siapa pun yang memegang filenya. Simpan dengan hati-hati.',
  ],
] as const

export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Privasi" back="/lainnya" />
      {PRIVACY.map(([title, body]) => (
        <section key={title}>
          <h2 className="mb-1">{title}</h2>
          <p className="text-sm">{body}</p>
        </section>
      ))}
    </div>
  )
}
