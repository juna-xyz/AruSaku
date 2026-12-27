# Performa

Hasil ukur 1.0.1 dibanding 1.1.0, 27 Desember 2026. Semua data sintetis.

## Cara mengukur

- Build produksi kedua versi disajikan dari server statis lokal yang sama, bergantian (lama, baru, lama, baru), satu
  per satu, di laptop Ryzen 7 5800H.
- Chromium headless, layar ponsel, CPU diperlambat 4×. Waktu dihitung di halaman, dari input sampai hasil
  tergambar.
- Setiap angka adalah rata-rata dari dua putaran, dan tiap putaran memakai median beberapa ulangan. Selisih di
  bawah kira-kira 50 ms berada dalam variasi antar putaran.

Bukan pengganti pengukuran di ponsel sungguhan, yang belum dilakukan.

## Hasil (lama → baru, milidetik)

| Interaksi                            |       100 |     1.000 |      10.000 |        50.000 |
| ------------------------------------ | --------: | --------: | ----------: | ------------: |
| Membuka aplikasi sampai saldo tampil | 132 → 165 | 308 → 200 |   749 → 424 | 3.050 → 1.634 |
| Thread utama terblokir saat membuka  |     0 → 0 |     0 → 0 |      56 → 0 |       516 → 0 |
| Membuka form tambah                  | 108 → 134 | 113 → 181 |   231 → 128 |     564 → 149 |
| Simpan sampai saldo baru tampil      |   72 → 80 |  103 → 72 |    562 → 81 |    3.097 → 90 |
| Tugas terlama setelah simpan         |     0 → 0 |     0 → 0 |     204 → 0 |     1.119 → 0 |
| Membuka Transaksi                    | 161 → 145 | 114 → 100 |   148 → 100 |      98 → 155 |
| Mencari catatan terlama              |   90 → 69 | 158 → 111 | 1.165 → 342 | 6.112 → 1.494 |
| Mengurutkan dari terbesar            | 121 → 118 | 292 → 144 | 1.291 → 386 | 6.676 → 1.549 |
| Membuka Laporan                      |  110 → 86 |  121 → 94 |    148 → 81 |      378 → 91 |
| Interaksi terlambat (INP, p98)       |   68 → 68 |   68 → 56 |     60 → 76 |       64 → 64 |
| Snapshot                             |   95 → 95 | 150 → 138 |   848 → 911 | 2.450 → 2.696 |
| Heap JS (MB)                         |   18 → 18 |   21 → 19 |     25 → 26 |       85 → 79 |

Pada 10.000 transaksi, target perbaikan 30% tercapai untuk interaksi yang tadinya lambat: menyimpan sampai saldo
tampil (−86%), mencari (−71%), mengurutkan (−70%), membuka aplikasi (−43%). Pada 50.000 transaksi keempatnya turun
46–97%.

Yang tidak membaik:

- Pada 100–1.000 transaksi semuanya sudah cepat, dan sebagian terukur sedikit lebih lambat: membuka form tambah
  (sekitar 25–70 ms) dan membuka aplikasi dengan 100 transaksi (sekitar 30 ms). Semuanya masih di bawah 200 ms.
- Membuka Transaksi pada 50.000 catatan terukur 155 ms, sebelumnya 98 ms.
- Snapshot memakan waktu yang sama. Bedanya, sekarang ditulis tanpa mengunci data dan ditunda sampai layar pertama
  selesai.
- Heap JS setara.

## Apa yang diubah

- **Ringkasan per bulan di memori** (`src/db/ledger.ts`). Dulu setiap perubahan membaca ulang semua transaksi untuk
  saldo, laporan, dan anggaran. Sekarang hanya bulan yang berubah.
- **Pencarian per bulan**: transaksi dibaca per potongan bulan, bukan lewat kursor per catatan.
- **Isi snapshot di tabel sendiri**, sehingga membuka daftar snapshot tidak memuat isinya.
- **Cache salinan Dexie dimatikan**; ringkasan di atas menggantikannya tanpa menyalin seluruh hasil query.
- Penulisan memakai `durability: strict`: sedikit lebih lambat per simpan, tetapi catatan tidak hilang bila ponsel
  mati tepat setelahnya.

## Ukuran unduhan

| Aset awal (gzip) |  1.0.1 |  1.1.0 | Batas  |
| ---------------- | -----: | -----: | ------ |
| JavaScript       | 126 KB | 132 KB | 150 KB |
| CSS              |   7 KB |   8 KB | 30 KB  |

APK rilis sekitar 1,3 MB.

## Lighthouse 13.9.1

Preset mobile, build lokal, tiga kali jalan: Performance 98, Accessibility 100, Best Practices 100, SEO 100.
FCP 0,9–1,0 s, LCP 2,3–2,4 s, TBT 10–30 ms, CLS 0.

## Android

Emulator Android 15 (WebView 124, RAM 3 GB, tanpa GPU), 10.000 transaksi, build debug: membuka Transaksi 312 ms,
Laporan 689 ms, Beranda 132 ms, memori 117 MB PSS. Build rilis dengan data kecil di emulator Android 17: buka dingin
426–490 ms. Emulator tidak mewakili kecepatan ponsel kelas bawah.
