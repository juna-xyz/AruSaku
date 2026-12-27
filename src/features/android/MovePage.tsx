import { Link } from '../../app/router'
import { NATIVE } from '../../lib/platform'
import { PageHeader } from '../../ui/bits'

export default function MovePage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Pindah dari versi web" back={NATIVE ? '/lainnya' : '/tentang'} />
      <p>
        Versi web dan aplikasi Android menyimpan data di tempat terpisah. Memasang aplikasi tidak memindahkan
        apa pun, jadi datanya dibawa lewat file backup. Data di versi web tidak dihapus.
      </p>
      <ol className="list-decimal space-y-3 pl-5">
        <li>
          <strong>Di versi web</strong>, buka Backup & pemulihan, lalu pilih Unduh backup.
        </li>
        <li>
          <strong>Jika versi web ada di perangkat lain</strong>, kirim filenya ke ponsel. Pakai password saat
          membuat backup kalau mengirimnya lewat internet.
        </li>
        <li>
          <strong>Di aplikasi Android</strong>, buka Backup & pemulihan, pilih file tadi, lalu Pulihkan.
        </li>
        <li>
          <strong>Cocokkan</strong> total saldo dan jumlah transaksi yang ditampilkan dengan versi web.
        </li>
        <li>
          <strong>Setelah cocok, catat di satu tempat saja.</strong> Keduanya tidak saling menyamakan data.
        </li>
      </ol>
      <Link to="/backup" className="btn btn-primary">
        {NATIVE ? 'Pilih file backup' : 'Buat backup'}
      </Link>
    </div>
  )
}
