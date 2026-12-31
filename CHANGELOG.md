# Changelog

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/); versi mengikuti
[Semantic Versioning](https://semver.org/lang/id/).

## [Belum dirilis]

Sudah ada di versi web. Di Android baru berlaku setelah APK berikutnya dirilis.

### Integritas data

- Snapshot sebelum impor, reset, dan pemulihan tidak lagi langsung terbuang ketika jam perangkat sedang atau
  pernah salah. Urutannya kini mengikuti kapan ditulis, bukan tanggalnya.
- Menggabungkan backup tidak lagi membuat jadwal mencatat ulang transaksi berulang yang sudah dihapus permanen,
  dan suntingan tidak lagi ditimpa catatan dari perangkat yang jamnya jauh terlalu maju.
- Tanggal berakhir jadwal yang baru diketik sebagian tidak lagi disimpan sebagai "tanpa akhir".
- Android: salinan pemulihan tidak lagi hilang bila layar sambutan gagal menyimpannya, dan catatan yang disimpan
  saat salinan dibuat ikut tersalin berikutnya.

### Keamanan

- Android: membuka AruSaku lewat layar perangkat lain (streaming aplikasi) tidak lagi mematikan kunci aplikasi.
- PIN yang benar tidak lagi ditolak terus setelah jam perangkat dibetulkan. Percobaan dari beberapa tab
  semuanya dihitung, juga di layar error, dan layar error selalu meminta PIN.
- File impor tidak bisa lagi menyiapkan ribuan jadwal atau anggaran yang membuat semua halaman gagal dibuka
  beberapa hari kemudian.
- CSV: rumus setelah baris baru, tab, atau karakter tak terlihat di awal sel ikut dinetralkan.
- Skrip kunci menolak mengganti kunci rilis yang sudah dipakai. Gradle 9.9.4.

### Diperbaiki

- Satu file yang sempat hilang saat deploy tidak lagi menghentikan semua pembaruan sesudahnya, dan tombol "Muat
  ulang" juga bekerja pada kunjungan pertama.
- Tagihan yang dicatat lebih awal tidak lagi mengacaukan rata-rata harian dan perbandingan dengan bulan lalu.
- Ukuran huruf saldo yang disembunyikan tidak lagi menunjukkan banyaknya angka.
- Mengaktifkan kunci di satu tab tidak lagi menghapus isian di tab lain, dan form anggaran yang terbuka lewat
  tengah malam tetap menyimpan ke bulannya.
- Pengingat backup tidak lagi muncul tepat setelah menghapus semua data.

### Diubah

- Alamat web menjadi <https://arusaku-app.vercel.app>. Alamat lama tetap jalan supaya catatan di sana tidak
  hilang, dan menunjukkan cara memindahkannya lewat backup.

## [1.1.1] - 2026-12-28

Audit bug, keamanan, dan tampilan. Data dan backup versi sebelumnya tetap dapat dipakai.

### Diperbaiki

- Android dengan ukuran huruf besar: saldo tidak lagi terpotong, dan menu bawah tidak lagi hilang dari layar.
- Menyunting di tengah nominal tidak lagi memindahkan angka berikutnya ke belakang.
- Total harian tidak lagi menampilkan jumlah sebagian saat transaksi hari itu belum semua dimuat.
- Duplikat dan Favorit tidak lagi mencatat ke dompet atau kategori yang diarsipkan; penggantinya disebutkan.
- Android: tombol di layar sambutan menunggu salinan pemulihan selesai dibaca, sehingga salinan tidak hilang.
- Snapshot dan salinan harian tetap jalan setelah jam perangkat sempat salah, dan tidak dibuat ganda.
- Laporan satu dompet menyertakan transfer masuk dan keluar, sehingga saldo akhirnya cocok; filter kategori
  tidak lagi menampilkan saldo dompet; anggaran pada rentang panjang tidak terpotong.
- Angka hasil rumus di Excel terbaca juga di pratinjau yang tidak menghitung rumus. Nama panjang tidak keluar
  dari kepala PDF.
- Jadwal yang sudah berakhir tertulis "selesai", perubahan 0% tertulis "tetap", dan 100% baru tampil saat
  benar-benar tercapai.
- Sampah bisa memuat lebih dari 200 transaksi. Memulihkan backup menampilkan proses dan tidak bisa diklik dua
  kali.
- Getaran halus di Android kini juga untuk menyimpan transaksi. Warna bilah browser mengikuti tema pilihan.

### Diubah

- Teks sampai 200% tidak lagi bertumpuk atau membuat halaman bergeser, juga di layar 280px.
- Pengaturan memakai sakelar; tombol sembunyikan saldo dan Transfer berada di dekat angkanya.
- Android System WebView 111+ sudah cukup (sebelumnya 123+). Browser yang terlalu lama mendapat penjelasan,
  bukan layar kosong.
- Di tab browser iPhone dan iPad, AruSaku menyarankan pemasangan lebih dulu karena Safari bisa menghapus data
  situs yang tidak dibuka tujuh hari.
- Pencarian yang sudah diganti langsung dihentikan.

### Keamanan

- Android: jendela aplikasi tidak bisa ditumpangi aplikasi lain di Android 10 ke bawah (`taskAffinity`).
- CI berjalan juga untuk Pull Request ke `dev` dan memeriksa checksum Gradle wrapper.

## [1.1.0] - 2026-12-27

Aplikasi Android dan perombakan performa. Data dan backup dari versi 1.0 tetap dapat dipakai.

### Ditambahkan

- **Aplikasi Android** (Android 8.0+): seluruh isinya ada di dalam APK, tanpa izin internet, dengan pemilih
  file, penyimpanan, dan berbagi bawaan Android, tombol Kembali, serta salinan pemulihan harian.
- Halaman unduhan Android berisi ukuran, checksum, dan cara memasang, panduan pindah dari versi web, serta
  ajakan kecil di akhir Beranda yang bisa ditunda 30 hari atau dimatikan.
- **Kunci aplikasi** opsional: biometrik atau kunci layar ponsel di Android, PIN di web, dengan kunci
  otomatis. Batasannya dijelaskan di `SECURITY.md`.
- **Kalkulator** di kolom nominal, misalnya `12.000+5000×2`.
- **Favorit** untuk mengisi form dengan sekali ketuk.
- **Jatah harian** dari sisa anggaran total, mengikuti awal bulan yang dipilih; bisa dimatikan.
- **Periksa file backup** tanpa mengubah data, status backup yang lebih jelas, dan tombol menyelamatkan data ke
  file bila database gagal dibuka.
- Grafik tren yang bisa dipilih dengan ketukan atau keyboard; baris kategori membuka transaksinya.
- Pintasan keyboard dan menu samping berkelompok di desktop.

### Diubah

- Saldo, laporan, dan anggaran dihitung dari ringkasan per bulan di memori, bukan membaca ulang semua
  transaksi. Hasil pengukuran ada di `docs/PERFORMANCE.md`.
- Snapshot ditulis tanpa mengunci data, dan isinya disimpan terpisah dari daftarnya (skema database versi 2).
- Penulisan baru dianggap selesai setelah tersimpan di disk.
- PDF menampilkan aksara Latin lengkap, Yunani, Kiril, dan simbol umum.

### Diperbaiki

- Di web, pemberitahuan "siap dipakai offline" pada kunjungan pertama tidak lagi menimpa pesan hasil tindakan
  seperti "Data dipulihkan" atau tombol Urungkan.
- Form transaksi yang dibuka lewat tautan pada kunjungan pertama menunggu layar sambutan, tidak lagi menutupinya.

### Pengujian

- CI menjalankan test browser di Chromium, Firefox, dan WebKit serta membangun aplikasi Android.

## [1.0.1] - 2026-12-27

Perbaikan hasil audit bug dan keamanan.

### Keamanan dan integritas data

- File impor tidak bisa lagi membuat ribuan transaksi berulang tanpa pemberitahuan, menimpa anggaran lewat ID
  lain, mengurangi jumlah snapshot yang disimpan, menghentikan semua jadwal, atau membuat total melampaui
  batas hitung.
- Impor yang gagal tidak lagi menggeser snapshot lama, dan snapshot dibuat dalam satu transaksi dengan
  perubahannya.
- Netralisasi formula CSV mencakup sel setelah baris baru.
- Header `Cross-Origin-Resource-Policy`, action CI dikunci ke commit, Dependabot diaktifkan.

### Diperbaiki

- Form lama di satu tab tidak lagi menimpa perubahan dari tab lain; Sampah tidak menghapus catatan yang sudah
  dipulihkan.
- Menerima pembaruan di satu tab tidak memuat ulang tab lain.
- Penyimpanan yang diblokir kini dijelaskan, bukan "Membuka AruSaku…" tanpa akhir.
- Bulan dan hari mengikuti tanggal terbaru tanpa memuat ulang.
- Pesan error tetap terlihat di atas dialog; kegagalan menyimpan pengaturan diberitahukan.
- Tombol Kembali bekerja setelah tab yang sama diketuk berulang.
- Ketuk ganda tidak membuat data ganda; hapus catatan tabungan meminta konfirmasi.
- Nominal tempel berformat `25,000.00` tidak lagi terbaca 100 kali lipat.

### Ditambahkan

- Daftar lisensi pustaka pihak ketiga di halaman Tentang.

## [1.0.0] - 2026-12-27

Rilis pertama.

### Ditambahkan

- Catatan pemasukan, pengeluaran, dan transfer, dengan pencarian, filter, urutan, duplikat, dan Sampah
  30 hari.
- Dompet, kategori, anggaran bulanan, target tabungan, dan transaksi berulang.
- Beranda dan laporan dengan perbandingan periode, serta awal bulan yang bisa diatur.
- Ekspor PDF, Excel, CSV; backup JSON dengan enkripsi password opsional; pratinjau dan pemulihan gabung atau
  ganti; snapshot lokal.
- PWA yang bisa dipasang dan dipakai offline, mode terang dan gelap, mode ringan.
