# Changelog

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/); versi mengikuti
[Semantic Versioning](https://semver.org/lang/id/).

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
