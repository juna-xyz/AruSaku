# Kebijakan keamanan

## Melaporkan kerentanan

Jangan buka issue publik untuk kerentanan. Gunakan
[pelaporan privat GitHub](https://github.com/juna-xyz/AruSaku/security/advisories/new). Sertakan langkah
reproduksi dan dampaknya, tanpa data keuangan asli. Proyek ini dikelola satu orang, jadi balasan diusahakan
secepatnya tanpa janji waktu tertentu.

Versi yang diperbaiki hanya versi terbaru di branch `main`.

## Model keamanan

- Tidak ada server aplikasi, akun, atau database jarak jauh. Data keuangan berada di IndexedDB browser.
- Tidak ada analitik, iklan, pelacakan, atau telemetri.
- Content Security Policy membatasi skrip, gaya, font, dan koneksi ke origin aplikasi sendiri.
- Rantai pasok: dependency dikunci di lockfile, GitHub Actions dikunci ke commit, Dependabot dan CodeQL aktif.
- File impor diperlakukan sebagai input tidak tepercaya: ukuran dibatasi, skema divalidasi per field, field
  asing dibuang, checksum diperiksa, dan penulisan dilakukan dalam satu transaksi setelah membuat snapshot.
- Backup opsional dienkripsi dengan AES-256-GCM; kunci diturunkan dari password dengan PBKDF2-SHA-256
  (600.000 iterasi) lewat Web Crypto. Password dan kunci tidak disimpan.
- Ekspor CSV menetralkan sel yang dapat dibaca sebagai formula.

## Batasan yang perlu diketahui

- Data di perangkat **tidak** dienkripsi oleh AruSaku. Siapa pun yang bisa membuka profil browser itu dapat
  membacanya.
- Ekstensi browser atau malware di perangkat dapat mengakses data halaman; aplikasi web tidak bisa mencegahnya.
- Backup tanpa password, CSV, Excel, dan PDF adalah file biasa yang bisa dibaca siapa pun.
- Checksum backup mendeteksi file rusak, bukan pemalsuan. Hanya backup berpassword yang terautentikasi.
- Password backup yang lupa tidak bisa dipulihkan.
