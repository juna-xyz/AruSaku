<img src="public/logo-light.svg" alt="AruSaku" width="220" />

# AruSaku

**Kenali ke mana uangmu pergi.**

**Coba langsung: <https://arusaku-gamma.vercel.app>**

AruSaku adalah aplikasi pencatat keuangan pribadi untuk pelajar, mahasiswa, dan siapa saja yang ingin tahu
arus uangnya tanpa membuat akun. Aplikasi berupa PWA yang berjalan sepenuhnya di browser: data tersimpan di
perangkatmu dan tidak dikirim ke mana pun.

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

- **Transaksi:** pemasukan, pengeluaran, transfer; ubah, duplikat, hapus, urungkan; cari, urutkan, filter.
- **Berulang:** harian, mingguan, bulanan, tahunan; jadwal bisa diubah, dijeda, atau dihapus. Yang
  terlewat dibuat saat aplikasi dibuka lagi, tanpa duplikat.
- **Dompet dan kategori:** saldo awal, ikon, warna, arsip; kategori bisa dipindahkan sebelum dihapus.
- **Anggaran:** batas total dan per kategori, peringatan saat mendekati dan melewati batas, riwayat.
- **Target tabungan:** menandai uang yang sudah ada di dompet, sehingga tidak terhitung dua kali.
- **Beranda dan laporan:** harian sampai tahunan atau rentang bebas, perbandingan periode sebelumnya, rasio
  tabungan, awal bulan bisa disesuaikan dengan tanggal gajian.
- **Ekspor:** PDF siap cetak, Excel (`.xlsx`), CSV, dan backup JSON.
- **Pemulihan:** backup berpassword opsional, pratinjau sebelum impor, gabung atau ganti, snapshot lokal,
  Sampah 30 hari.
- **PWA:** bisa dipasang, dipakai offline, mode terang/gelap, dan mode ringan untuk perangkat lambat.

## Teknologi

| Bagian   | Pilihan                                   | Alasan singkat                                    |
| -------- | ----------------------------------------- | ------------------------------------------------- |
| UI       | React 19, TypeScript strict, Tailwind CSS | Komponen ringan buatan sendiri di atas token CSS  |
| Build    | Vite 8, vite-plugin-pwa (Workbox)         | Pemecahan kode per halaman, precache untuk luring |
| Data     | Dexie 4 di atas IndexedDB                 | Transaksi atomik, index, migrasi                  |
| Ekspor   | jsPDF + AutoTable, write-excel-file       | Dimuat hanya saat diminta, dijalankan di worker   |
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
src/ui         komponen bersama
src/app        shell, router, registrasi service worker
```

Dependency mengalir satu arah: `features → db/backup/export → domain → lib`. Saldo tidak pernah disimpan;
selalu dihitung dari saldo awal dompet dan transaksi aktif.

## Menjalankan secara lokal

Butuh Node.js 22.12 atau lebih baru.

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

Untuk e2e pertama kali: `npx playwright install chromium`.

## Memasang sebagai aplikasi

- **Android (Chrome):** buka situsnya, menu ⋮, lalu “Instal aplikasi” atau “Tambahkan ke layar utama”.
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
pindah domain, ekspor backup di alamat lama lalu impor di alamat baru.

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

Dibangun untuk Chrome dan Edge 111+, Firefox 128+, serta Safari 16.4+. Test otomatis hanya berjalan di
Chromium (emulasi ponsel); Firefox, Safari, dan perangkat fisik belum diuji.

## Performa

Diukur pada build produksi yang disajikan lokal (`vite preview`), laptop Ryzen 7 5800H, 27 Desember 2026.

**Unduhan awal (gzip):** JavaScript 124 KB (target < 150 KB), CSS 7 KB (target < 30 KB). Library PDF dan
Excel baru dimuat saat diminta; seluruh aset untuk pemakaian offline sekitar 1,1 MB.

**Lighthouse 13.9.1, preset mobile** (throttling simulasi, tiga kali jalan, muat pertama tanpa data):
Performance 98, Accessibility 100, Best Practices 100, SEO 100. FCP 0,9 s, LCP 2,3 s, TBT 10 ms, CLS 0.
Terhadap situs produksi: Performance 99–100, tiga kategori lain 100, LCP 1,7–2,0 s, CLS ≤ 0,001.

**Waktu interaksi** di Chromium dengan CPU diperlambat 4×, dalam milidetik, termasuk overhead Playwright
(`PERF=1 npx playwright test perf --workers=1`):

| Interaksi           | 100 transaksi | 1.000 | 10.000 |
| ------------------- | ------------: | ----: | -----: |
| Membuka Beranda     |           318 |   392 |  1.122 |
| Membuka Transaksi   |           533 |   512 |    507 |
| Mencari             |           178 |   173 |    127 |
| Membuka form tambah |           239 |   299 |    317 |
| Mengetik dan simpan |           251 |   473 |  1.066 |
| Membuka Laporan     |           416 |   434 |    630 |
| Ekspor PDF          |           152 |   380 |  2.202 |
| Ekspor Excel        |           126 |   233 |  1.052 |
| Ekspor CSV          |           105 |   193 |    835 |

Yang belum tercapai atau belum diukur: pada 10.000 transaksi masih ada pekerjaan sekitar 0,2 detik di thread
utama setelah menyimpan, sehingga target INP 200 ms belum terjamin di perangkat lambat. INP lapangan dan
perangkat Android fisik belum diukur.

## Batasan yang diketahui

- PDF memakai font bawaan, sehingga emoji dan aksara non-Latin pada catatan tampil sebagai `?`. CSV dan
  Excel menyimpannya utuh.
- Data di perangkat tidak dienkripsi.
- Tidak ada sinkronisasi antar perangkat; pindah data lewat backup.
- Transaksi berulang dibuat saat aplikasi dibuka, bukan di latar belakang.
- Satu mata uang: Rupiah tanpa desimal.

## Roadmap

Belum dijadwalkan, dan hanya akan dikerjakan bila tidak mengorbankan prinsip lokal-dulu:

- Uji pada Firefox, Safari, dan perangkat Android kelas bawah fisik.
- Font PDF yang mendukung lebih banyak aksara.
- Impor CSV dari aplikasi lain.

## Kontribusi dan alur branch

Pengembangan dilakukan di `dev`, lalu masuk ke `main` lewat Pull Request setelah CI hijau. Produksi di-deploy
dari `main`. Lihat [CONTRIBUTING.md](CONTRIBUTING.md) dan [CHANGELOG.md](CHANGELOG.md).

## Deploy

Produksi di Vercel hanya di-deploy dari commit `main` yang sudah lolos CI dan diverifikasi. Deploy otomatis
dari Git dimatikan di `vercel.json`, sehingga push saja tidak mengubah situs.

## Lisensi dan penulis

[MIT](LICENSE). Developed by [Juna (@juna-xyz)](https://github.com/juna-xyz).
