<p align="center">
  <a href="https://arusaku-app.vercel.app/"><img src="docs/assets/arusaku.svg" alt="Logo AruSaku" width="80" height="80"></a>
</p>

<h1 align="center">AruSaku</h1>

<p align="center">
  <strong>Kenali ke mana uangmu pergi.</strong><br>
  Catat pengeluaran, atur anggaran, dan pantau tabungan di HP atau laptop.<br>
  Tanpa akun, tanpa iklan, dan tetap bisa dipakai saat offline.
</p>

<p align="center">
  <strong><a href="https://arusaku-app.vercel.app/">Buka AruSaku ↗</a></strong> ·
  <a href="https://arusaku-app.vercel.app/android">Unduh untuk Android</a> ·
  <a href="#fitur">Fitur</a> ·
  <a href="#privasi-dan-backup">Privasi &amp; backup</a> ·
  <a href="#jalankan-lokal">Jalankan lokal</a>
</p>

<p align="center">
  <a href="#yang-baru"><strong>v1.1.1</strong></a> · PWA dan Android · Data 100% di perangkatmu · <a href="LICENSE">MIT</a>
</p>

## Pratinjau

<table>
  <tr>
    <th width="63%">Desktop · Beranda dan Laporan</th>
    <th width="37%">HP · Transaksi</th>
  </tr>
  <tr>
    <td align="center">
      <a href="docs/assets/beranda-gelap.webp"><img src="docs/assets/beranda-gelap.webp" width="100%" alt="Beranda mode gelap dengan saldo, pengeluaran per kategori, sisa anggaran, dan target tabungan"></a><br>
      <a href="docs/assets/laporan-terang.webp"><img src="docs/assets/laporan-terang.webp" width="100%" alt="Laporan bulanan mode terang dengan perbandingan pemasukan dan pengeluaran setiap pekan"></a>
    </td>
    <td align="center">
      <a href="docs/assets/transaksi-hp.webp"><img src="docs/assets/transaksi-hp.webp" width="100%" alt="Riwayat transaksi mode gelap di HP, dikelompokkan per hari dengan pencarian dan filter"></a>
    </td>
  </tr>
</table>

_Semua angka dan catatan di gambar memakai data contoh. Ketuk gambar untuk memperbesar._

## Mulai mencatat

1. Buka [Dompet](https://arusaku-app.vercel.app/dompet) dan isi saldo awal uang tunai, rekening, atau dompet digital.
2. Pilih **Tambah → Pengeluaran**. Misalnya, masukkan Rp25.000 untuk makan siang, pilih kategori **Makanan** dan dompet yang kamu pakai, lalu simpan.
3. Buka [Anggaran](https://arusaku-app.vercel.app/anggaran) untuk menentukan batas belanja. Di Beranda, kamu bisa melihat sisa anggaran dan jatah per hari.

<details>
<summary><strong>Lihat contoh pencatatan dan anggaran di HP</strong></summary>

<p align="center">
  <a href="docs/assets/tambah-hp.webp"><img src="docs/assets/tambah-hp.webp" width="43%" alt="Form pengeluaran Rp25.000 dengan kategori Makanan dan dompet Bank Contoh"></a>
  <a href="docs/assets/anggaran-hp.webp"><img src="docs/assets/anggaran-hp.webp" width="43%" alt="Anggaran bulanan dengan batas total, sisa per kategori, dan riwayat pemakaian"></a>
</p>

</details>

## Fitur

| Kebutuhan                                                                                               | Yang bisa kamu lakukan                                                                                                                            |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Catatan harian](https://arusaku-app.vercel.app/transaksi)                                              | Catat uang masuk dan keluar dengan bantuan kalkulator. Cari, urutkan, filter, ubah, atau duplikat transaksi.                                      |
| [Dompet](https://arusaku-app.vercel.app/dompet) dan [kategori](https://arusaku-app.vercel.app/kategori) | Beri ikon dan warna, lalu arsipkan yang tak dipakai. Transfer antardompet tidak menambah pemasukan atau pengeluaran.                              |
| [Favorit](https://arusaku-app.vercel.app/favorit)                                                       | Simpan transaksi yang sering kamu buat, misalnya ongkos ke kampus, untuk dipakai lagi.                                                            |
| [Transaksi berulang](https://arusaku-app.vercel.app/berulang)                                           | Atur atau jeda jadwal harian hingga tahunan. Saat aplikasi dibuka lagi, jadwal yang terlewat dicatat sekali.                                      |
| [Anggaran](https://arusaku-app.vercel.app/anggaran)                                                     | Pasang batas total atau per kategori. Lihat riwayat dan peringatan saat belanja mendekati atau melewati batas.                                    |
| [Target tabungan](https://arusaku-app.vercel.app/target)                                                | Tandai sebagian saldo untuk tujuan tertentu, misalnya laptop baru. Saldo tetap sama dan uangnya tidak dihitung dua kali.                          |
| [Laporan dan ekspor](https://arusaku-app.vercel.app/laporan)                                            | Pilih rentang tanggal, bandingkan periode, dan cek rasio tabungan. Unduh PDF, Excel, atau CSV.                                                    |
| [Sampah](https://arusaku-app.vercel.app/sampah)                                                         | Salah hapus? Langsung urungkan atau pulihkan dari Sampah dalam 30 hari.                                                                           |
| [Pengaturan](https://arusaku-app.vercel.app/pengaturan)                                                 | Sesuaikan awal bulan dengan tanggal gajian, pilih tema terang atau gelap, dan aktifkan mode ringan. Di desktop, tekan `?` untuk melihat pintasan. |

## Pasang di perangkatmu

| Perangkat                        | Cara memasang                                                                                                                                                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Android · APK                    | Buka [halaman Android](https://arusaku-app.vercel.app/android) atau [GitHub Releases](https://github.com/juna-xyz/AruSaku/releases). Perlu Android 8.0+ dan Android System WebView 111+. Pasang pembaruan secara manual. |
| Android · Chrome                 | Buka [AruSaku](https://arusaku-app.vercel.app/), ketuk **⋮**, lalu **Instal aplikasi** atau **Tambahkan ke layar utama**.                                                                                                |
| iPhone atau iPad · Safari        | Pilih **Bagikan → Tambah ke Layar Utama**.                                                                                                                                                                               |
| Laptop atau PC · Chrome dan Edge | Klik ikon instal di bilah alamat.                                                                                                                                                                                        |

Versi web (PWA) bisa dibuka tanpa internet setelah selesai dimuat pertama kali. Aplikasi Android sudah memuat semua yang diperlukan di dalam APK dan tidak meminta izin internet.

**Pindah dari web ke Android?** Catatan di browser dan aplikasi Android tersimpan terpisah. Buat backup di web, lalu pilih **Impor backup AruSaku** di aplikasi Android. [Panduan pindah data](docs/ANDROID.md#pindah-dari-versi-web)

## Privasi dan backup

Catatan keuangan disimpan di perangkatmu. AruSaku tidak punya server penyimpan data, analitik, pelacak, atau sinkronisasi otomatis antarperangkat.

**Simpan backup di luar browser.** Menghapus data situs juga menghapus salinan lokal (snapshot). Catatan bisa hilang saat memakai mode privat, mereset perangkat, atau ketika browser membersihkan penyimpanan yang hampir penuh.

1. Buka **Lainnya → [Backup & pemulihan](https://arusaku-app.vercel.app/backup)**. Aktifkan **Lindungi dengan password** jika ingin mengenkripsi file JSON.
2. Pilih **Unduh backup** di web atau **Simpan backup** di Android. Pastikan file tersimpan dan salin ke tempat lain. Password yang terlupa tidak bisa dipulihkan.
3. Untuk mengecek file, buka **Periksa atau pulihkan file**. Cek jumlah transaksi dan saldo di pratinjau. Data baru berubah setelah kamu memilih **Gabungkan** atau **Ganti semua** dan mengonfirmasi **Pulihkan**.

> **Masih punya catatan di [alamat lama](https://arusaku-gamma.vercel.app/)?** Buka alamat itu di browser dan perangkat yang kamu pakai dulu. Unduh backup, lalu pulihkan di [alamat baru](https://arusaku-app.vercel.app/). Setiap alamat punya penyimpanan sendiri.

<details>
<summary><strong>Apa yang dilindungi kunci aplikasi?</strong></summary>

PIN di web serta biometrik atau kunci layar di Android membatasi akses ke tampilan aplikasi. Data lokal tetap tidak terenkripsi oleh AruSaku. File PDF, Excel, CSV, dan backup tanpa password dapat dibaca siapa pun yang memegang filenya.

AruSaku meminta penyimpanan persisten, tetapi browser bisa menolaknya. Snapshot membantu membatalkan perubahan selama data situs masih ada. Aplikasi Android juga membuat salinan pemulihan harian.

Baca [model keamanan dan cara melaporkan kerentanan](SECURITY.md).

</details>

## Yang baru

**[v1.1.1](https://github.com/juna-xyz/AruSaku/releases/tag/v1.1.1)** memperbaiki tampilan saat ukuran huruf diperbesar, penyuntingan nominal, dan perhitungan total harian. Laporan satu dompet kini menyertakan transfer masuk dan keluar agar saldo akhir sesuai.

<details>
<summary>Rilis sebelumnya, kompatibilitas, dan batasan</summary>

- **v1.1.0** menghadirkan aplikasi Android, kalkulator nominal, favorit, jatah harian, dan kunci aplikasi. Lihat [riwayat lengkap](CHANGELOG.md).
- **Browser** yang dituju adalah Chrome dan Edge 111+, Firefox 128+, serta Safari 16.4+. Pengujian otomatis memakai Chromium, Firefox, dan WebKit. APK sudah diuji di emulator Android 11, 15, dan 17.
- **Mata uang** yang didukung adalah Rupiah tanpa desimal. Jadwal berulang diproses saat aplikasi dibuka.
- **PDF** mendukung aksara Latin, Yunani, dan Kiril. Emoji dihilangkan dan aksara lain bisa tampil sebagai `?`. Gunakan CSV atau Excel untuk mempertahankannya.
- **Rencana tanpa jadwal** mencakup impor CSV dari aplikasi lain serta pengujian di iPhone, Android kelas bawah fisik, dan pembaca layar.

</details>

## Jalankan lokal

Gunakan **Node.js 24** sesuai [`.nvmrc`](.nvmrc) dan npm.

```sh
git clone --branch dev https://github.com/juna-xyz/AruSaku.git
cd AruSaku
npm ci
npm run dev
```

Buka alamat lokal yang ditampilkan Vite di terminal.

<details>
<summary><strong>Teknologi dan arsitektur</strong></summary>

| Bagian                                                         | Isi                                                                                                                                |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| [Aplikasi](src/app), [fitur](src/features), [komponen](src/ui) | React 19, TypeScript strict, Tailwind CSS, dan [sistem desain AruSaku](DESIGN.md).                                                 |
| [Logika dasar](src/lib) dan [domain](src/domain)               | Nominal berupa bilangan bulat Rupiah, tanggal lokal, perhitungan saldo, anggaran, dan jadwal.                                      |
| [Database](src/db)                                             | Dexie 4 di atas IndexedDB. Semua perubahan data lewat [ops.ts](src/db/ops.ts). Saldo dihitung dari saldo awal dan transaksi aktif. |
| [Backup](src/backup)                                           | Validasi, snapshot, dan enkripsi opsional dengan Web Crypto, PBKDF2, dan AES-256-GCM.                                              |
| [Ekspor](src/export)                                           | Worker memuat jsPDF, AutoTable, dan write-excel-file saat diperlukan.                                                              |
| [Web](vite.config.ts)                                          | Vite 8 dan Workbox untuk PWA. [CSP](vercel.json) membatasi koneksi ke alamat aplikasi sendiri.                                     |
| [Android](android)                                             | Capacitor 9 dengan [penghubung native](src/native) dan plugin Java. Bundle web tidak memuat Capacitor.                             |

Dependensi mengalir dari `features → db/backup/export → domain → lib`. Logika domain dapat diuji tanpa UI atau IndexedDB.

</details>

<details>
<summary><strong>Pengujian, performa, dan rilis</strong></summary>

| Perintah                               | Kegunaan                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `npm run check`                        | Jalankan lint, pemeriksaan format, tipe, tes, dan build produksi.                                |
| `npm test`                             | Jalankan tes unit dan integrasi dengan Vitest dan fake-indexeddb.                                |
| `npm run build` lalu `npm run preview` | Buat dan sajikan hasil build di `dist/` dengan header keamanan.                                  |
| `npm run e2e`                          | Uji build dengan Playwright di Chromium, Firefox, dan WebKit, termasuk aksesibilitas dengan axe. |
| `PERF=1 npx playwright test perf`      | Ukur waktu interaksi dengan data sintetis.                                                       |
| `npm run build:android`                | Siapkan build web untuk proyek Android.                                                          |

Sebelum tes lintas browser pertama, jalankan `npx playwright install chromium firefox webkit`.

Pada 10.000 transaksi, waktu dari menyimpan hingga saldo tampil turun dari 562 ms di v1.0.1 menjadi 81 ms di v1.1.0. Pengukuran memakai Chromium dengan CPU diperlambat 4× di laptop. Pada v1.1.0, unduhan awal mencakup 132 KB JavaScript dan 8 KB CSS (gzip). Uji Lighthouse seluler lokal mencatat skor performa 98 dan aksesibilitas 100. Lihat [metode, hasil lengkap, dan batas pengukuran](docs/PERFORMANCE.md).

Kerjakan perubahan di `dev`, lalu jalankan pemeriksaan dan buka PR ke `main`. Setelah CI hijau dan PR digabung, verifikasi build dan fungsi utama di `main`. Deploy otomatis dari Git dimatikan. Deploy produksi ke Vercel dari `main`, periksa situs, lalu sinkronkan `dev`.

Lihat [panduan kontribusi](CONTRIBUTING.md), [aturan proyek](AGENTS.md), dan [panduan rilis Android](docs/ANDROID.md).

</details>

## Kontribusi dan lisensi

Punya ide atau menemukan bug? Buka [GitHub Issues](https://github.com/juna-xyz/AruSaku/issues) dengan data contoh. Untuk masalah keamanan, ikuti [panduan pelaporan privat](SECURITY.md). Jangan lampirkan catatan atau backup keuangan asli.

Dibuat oleh [Juna (@juna-xyz)](https://github.com/juna-xyz) · [Lisensi MIT](LICENSE)
