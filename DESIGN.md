# Design System: AruSaku

Disusun dengan format `taste-design`, diperiksa dengan `ui-ux-pro-max`.

## 1. Tema dan suasana

"Buku kas yang tenang": kertas gading hangat, tinta arang, satu aksen hijau hutan. Density 6, variance 4, motion 3.
Angka adalah pahlawan; dekorasi tidak ada. Elemen khas: **garis alur** — satu bar bersegmen yang menunjukkan ke mana uang pergi.

## 2. Warna (token di `src/styles.css`)

| Token     | Terang    | Gelap     | Peran                             |
| --------- | --------- | --------- | --------------------------------- |
| `bg`      | `#F6F3EA` | `#121614` | Latar                             |
| `surface` | `#FFFDF7` | `#1A201D` | Panel, sheet                      |
| `sunken`  | `#ECE8DB` | `#232B27` | Track, chip                       |
| `ink`     | `#1E2421` | `#ECE8DC` | Teks utama                        |
| `muted`   | `#525D57` | `#A5AFA8` | Teks sekunder                     |
| `line`    | `#DCD6C6` | `#2F3934` | Pembatas 1px                      |
| `primary` | `#1F4D3A` | `#8FC7A6` | Satu-satunya aksen aksi           |
| `teal`    | `#376863` | `#83B9B2` | Data sekunder                     |
| `amber`   | `#855708` | `#DFAA48` | Peringatan                        |
| `spend`   | `#B0771C` | `#DFAA48` | Isian bar pengeluaran pada grafik |
| `danger`  | `#9E3B33` | `#EA9A90` | Destruktif, melebihi anggaran     |

Arti tidak pernah hanya lewat warna: selalu ada tanda `+`/`−`, label, atau ikon.

## 3. Tipografi

Plus Jakarta Sans Variable (buatan foundry Indonesia), self-hosted, `tabular-nums` untuk semua nominal.
Skala 12 / 14 / 16 / 18 / 22 px, saldo `clamp(28px, 9vw, 40px)`. Tanpa serif, tanpa Inter.

## 4. Komponen

- Radius 10px (kontrol) dan 16px (sheet). Bayangan hanya untuk sheet dan toast.
- Daftar memakai pembatas garis, bukan kartu bertumpuk. Panel hanya untuk ringkasan saldo.
- Tombol minimal 44px, tekan = `scale(.98)`. Label selalu di atas input, error di bawahnya.
- Empty state menjelaskan langkah berikutnya dengan satu tombol.
- Grafik adalah kontrol: batang bisa dipilih dengan ketukan atau panah, rinciannya tampil sebagai teks di bawah
  grafik dengan tinggi tetap, bukan tooltip melayang.
- Ajakan mengunduh aplikasi Android hanya satu panel di akhir Beranda, bisa ditunda atau dimatikan.

## 5. Layout

Mobile: satu kolom, bottom nav 5 item dengan "Tambah" di tengah, safe area dihormati.
Aplikasi Android: konten sampai ke tepi layar, bilah sistem mengikuti tema. Ukuran teks sistem dihormati sampai 2×;
lebar minimum yang harus ikut membesar memakai `ch`, karena `rem` tidak mengikuti setelan itu di WebView.
Desktop ≥ 1024px: sidebar ringkas berkelompok, dashboard dua kolom asimetris, konten maks 1080px.

## 6. Motion

Hanya `transform` dan `opacity`, 140–200ms `ease-out`. Tidak ada animasi berulang
(menyimpang dari default `taste-design` demi perangkat low-end). `prefers-reduced-motion`
dan Mode Ringan mematikan transisi dan blur.

## 7. Dilarang

Gradien ungu-biru, neon, glassmorphism penuh, emoji sebagai ikon, tiga kartu sejajar, statistik palsu, copy marketing kosong.
