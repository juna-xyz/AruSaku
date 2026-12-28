<img src="public/logo-light.svg" alt="AruSaku" width="220" />

# AruSaku

**Kenali ke mana uangmu pergi.**

**Coba langsung: <https://arusaku-app.vercel.app>**

AruSaku adalah aplikasi pencatat keuangan pribadi untuk pelajar, mahasiswa, dan siapa saja yang ingin tahu
arus uangnya tanpa membuat akun. Tersedia sebagai PWA di browser dan sebagai aplikasi Android: data tersimpan
di perangkatmu dan tidak dikirim ke mana pun.

<p>
  <img src="docs/screenshots/beranda-light.png" alt="Beranda dengan total saldo dan pengeluaran per kategori" width="240" />
  <img src="docs/screenshots/tambah-light.png" alt="Form tambah transaksi" width="240" />
  <img src="docs/screenshots/beranda-dark.png" alt="Beranda dalam mode gelap" width="240" />
</p>
<p>
  <img src="docs/screenshots/beranda-desktop.png" alt="Beranda pada layar desktop" width="736" />
</p>

_Semua angka pada screenshot adalah data sintetis._

## Fitur

- **Transaksi:** pemasukan, pengeluaran, transfer; ubah, duplikat, hapus, urungkan; cari, urutkan, filter;
  kalkulator di kolom nominal; favorit untuk catatan yang sering dibuat.
- **Berulang:** harian, mingguan, bulanan, tahunan; jadwal bisa diubah, dijeda, atau dihapus. Yang
  terlewat dibuat saat aplikasi dibuka lagi, tanpa duplikat.
- **Dompet dan kategori:** saldo awal, ikon, warna, arsip; kategori bisa dipindahkan sebelum dihapus.
- **Anggaran:** batas total dan per kategori, peringatan saat mendekati dan melewati batas, riwayat,
  dan jatah harian dari sisa anggaran.
- **Target tabungan:** menandai uang yang sudah ada di dompet, sehingga tidak terhitung dua kali.
- **Beranda dan laporan:** harian sampai tahunan atau rentang bebas, perbandingan periode sebelumnya, rasio
  tabungan, awal bulan bisa disesuaikan dengan tanggal gajian.
- **Ekspor:** PDF siap cetak, Excel (`.xlsx`), CSV, dan backup JSON.
- **Pemulihan:** backup berpassword opsional, pemeriksaan file tanpa mengubah data, pratinjau sebelum impor,
  gabung atau ganti, snapshot lokal, Sampah 30 hari.
- **Kunci aplikasi:** biometrik atau kunci layar di Android, PIN di web ([batasannya](SECURITY.md)).
- **PWA:** bisa dipasang, dipakai offline, mode terang/gelap, mode ringan untuk perangkat lambat, dan pintasan
  keyboard (tekan `?`).

## Teknologi

| Bagian   | Pilihan                                   | Alasan singkat                                    |
| -------- | ----------------------------------------- | ------------------------------------------------- |
| UI       | React 19, TypeScript strict, Tailwind CSS | Komponen ringan buatan sendiri di atas token CSS  |
| Build    | Vite 8, vite-plugin-pwa (Workbox)         | Pemecahan kode per halaman, precache untuk luring |
| Data     | Dexie 4 di atas IndexedDB                 | Transaksi atomik, index, migrasi                  |
| Ekspor   | jsPDF + AutoTable, write-excel-file       | Dimuat hanya saat diminta, dijalankan di worker   |
| Android  | Capacitor 9, satu plugin Java kecil       | Kode web yang sama, tanpa izin internet           |
| Enkripsi | Web Crypto (PBKDF2, AES-256-GCM)          | Bawaan browser, tanpa kripto buatan sendiri       |
| Test     | Vitest, fake-indexeddb, Playwright, axe   | Unit, integrasi, end-to-end, aksesibilitas        |

Tidak ada router, library state global, library grafik, atau library tanggal: kebutuhan AruSaku cukup
dengan fitur browser.

## Arsitektur

```
src/lib        uang (integer Rupiah) dan tanggal lokal, fungsi murni
src/domain     saldo, ringkasan, anggaran, target, jadwal berulang, validasi
src/db         skema Dexie dan semua operasi tulis (ops.ts)
src/backup     format backup, enkripsi, restore, snapshot
src/export     laporan, CSV, XLSX, PDF, worker
src/features   halaman per fitur
src/native     jembatan ke plugin Android (android/ berisi proyek Gradle)
src/ui         komponen bersama
src/app        shell, router, registrasi service worker
```

Dependency mengalir satu arah: `features → db/backup/export → domain → lib`. Saldo tidak pernah disimpan;
selalu dihitung dari saldo awal dompet dan transaksi aktif.

## Menjalankan secara lokal

Butuh Node.js 22.12 sampai 24.

```sh
git clone https://github.com/juna-xyz/AruSaku.git
cd AruSaku
npm ci
npm run dev
```

| Perintah                          | Fungsi                                        |
| --------------------------------- | --------------------------------------------- |
| `npm run dev`                     | Server pengembangan                           |
| `npm run build`                   | Build produksi ke `dist/`                     |
| `npm run preview`                 | Sajikan `dist/` dengan header keamanan        |
| `npm run check`                   | Lint, format, typecheck, unit test, dan build |
| `npm test`                        | Unit dan integration test                     |
| `npm run e2e`                     | Playwright terhadap build (`build` dulu)      |
| `PERF=1 npx playwright test perf` | Ukur waktu interaksi 100–10.000 transaksi     |
| `npm run build:android`           | Siapkan isi aplikasi Android                  |

Untuk e2e pertama kali: `npx playwright install chromium firefox webkit`. Membangun dan merilis APK dijelaskan
di [docs/ANDROID.md](docs/ANDROID.md).

## Memasang sebagai aplikasi

- **Android, aplikasi (APK):** unduh dari [GitHub Releases](https://github.com/juna-xyz/AruSaku/releases) atau
  dari halaman [Android](https://arusaku-app.vercel.app/android) di situs. Butuh Android 8.0 ke atas dengan
  Android System WebView 111+. Penyimpanannya terpisah dari versi web; lihat
  [cara pindah](docs/ANDROID.md#pindah-dari-versi-web).
- **Android (Chrome), PWA:** buka situsnya, menu ⋮, lalu “Instal aplikasi” atau “Tambahkan ke layar utama”.
- **iPhone/iPad (Safari):** tombol Bagikan, lalu “Tambah ke Layar Utama”.
- **Desktop (Chrome/Edge):** ikon instal di bilah alamat.

Setelah dimuat sekali, AruSaku bisa dibuka dan dipakai tanpa internet.

## Backup dan pemulihan

1. Buka **Lainnya → Backup & pemulihan**, lalu **Unduh backup**. Centang “Lindungi dengan password” bila
   filenya akan disimpan di tempat yang bisa diakses orang lain.
2. Simpan file di luar browser, misalnya di drive lain atau perangkat lain, dan pastikan filenya benar-benar
   ada. Browser tidak memberi tahu aplikasi apakah unduhan tersimpan.
3. Untuk memulihkan, pilih file di bagian **Pulihkan dari file**. AruSaku menampilkan isinya dahulu, lalu
   kamu memilih **Gabung** atau **Ganti semua**.

Password yang lupa tidak bisa dipulihkan. Alamat situs yang berbeda punya penyimpanan yang berbeda: saat
pindah domain, ekspor backup di alamat lama lalu impor di alamat baru. Alamat pertama,
`arusaku-gamma.vercel.app`, tetap hidup karena alasan ini.

## Penyimpanan data dan privasi

- Semua catatan ada di IndexedDB pada perangkatmu. Tidak ada backend, akun, analitik, iklan, atau telemetri.
- Server hanya mengirim file aplikasi. Content Security Policy membatasi koneksi ke origin aplikasi sendiri.
- AruSaku meminta penyimpanan persisten, tetapi browser berhak menolak.

### Risiko kehilangan data

Data bisa hilang atau tidak tersedia jika kamu menghapus data situs, memakai mode privat, berganti browser
atau perangkat, mereset perangkat, atau browser membersihkan penyimpanan saat ruang menipis. Snapshot lokal
ikut hilang bersama data situs. Hanya file backup di luar browser yang melindungimu dari hal itu.

Detail model keamanan ada di [SECURITY.md](SECURITY.md).

## Kompatibilitas browser

Dibangun untuk Chrome dan Edge 111+, Firefox 128+, serta Safari 16.4+. Test otomatis berjalan di Chromium,
Firefox, dan WebKit versi terbaru. Aplikasi Android diuji di emulator Android 11, 15, dan 17. Safari di iPhone,
perangkat Android fisik, dan pembaca layar belum diuji.

## Performa

Unduhan awal 132 KB JavaScript dan 8 KB CSS (gzip). Lighthouse mobile: Performance 98, Accessibility 100. Pada 10.000
transaksi dengan CPU diperlambat 4×:

| Interaksi                       |    1.0.1 |  1.1.0 |
| ------------------------------- | -------: | -----: |
| Membuka aplikasi                |   749 ms | 424 ms |
| Simpan sampai saldo baru tampil |   562 ms |  81 ms |
| Mencari catatan terlama         | 1.165 ms | 342 ms |
| Mengurutkan dari terbesar       | 1.291 ms | 386 ms |

Cara mengukur, ukuran data lain, dan yang tidak membaik ada di [docs/PERFORMANCE.md](docs/PERFORMANCE.md). Ponsel fisik
belum diukur.

## Batasan yang diketahui

- PDF mendukung aksara Latin, Yunani, dan Kiril. Emoji dihilangkan dan aksara lain, misalnya Arab atau
  Tionghoa, tampil sebagai `?`. CSV dan Excel menyimpannya utuh.
- Data di perangkat tidak dienkripsi, juga saat kunci aplikasi aktif.
- Aplikasi Android tidak memperbarui dirinya sendiri; versi baru diunduh dan dipasang manual.
- Tidak ada sinkronisasi antar perangkat; pindah data lewat backup.
- Transaksi berulang dibuat saat aplikasi dibuka, bukan di latar belakang.
- Satu mata uang: Rupiah tanpa desimal.

## Roadmap

Belum dijadwalkan, dan hanya akan dikerjakan bila tidak mengorbankan prinsip lokal-dulu:

- Uji pada iPhone, pembaca layar, dan perangkat Android kelas bawah fisik.
- Impor CSV dari aplikasi lain.

## Kontribusi dan alur branch

Pengembangan dilakukan di `dev`, lalu masuk ke `main` lewat Pull Request setelah CI hijau. Produksi di-deploy
dari `main`. Lihat [CONTRIBUTING.md](CONTRIBUTING.md) dan [CHANGELOG.md](CHANGELOG.md).

## Deploy

Produksi di Vercel hanya di-deploy dari commit `main` yang sudah lolos CI dan diverifikasi. Deploy otomatis
dari Git dimatikan di `vercel.json`, sehingga push saja tidak mengubah situs.

## Lisensi dan penulis

[MIT](LICENSE). Developed by [Juna (@juna-xyz)](https://github.com/juna-xyz).
