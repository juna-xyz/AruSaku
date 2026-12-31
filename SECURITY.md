# Kebijakan keamanan

## Melaporkan kerentanan

Jangan buka issue publik untuk kerentanan. Gunakan
[pelaporan privat GitHub](https://github.com/juna-xyz/AruSaku/security/advisories/new). Sertakan langkah
reproduksi dan dampaknya, tanpa data keuangan asli. Proyek ini dikelola satu orang, jadi balasan diusahakan
secepatnya tanpa janji waktu tertentu.

Versi yang diperbaiki hanya versi terbaru di branch `main`.

## Model keamanan

- Tidak ada server aplikasi, akun, atau database jarak jauh. Data keuangan berada di IndexedDB browser, atau di
  folder privat aplikasi pada Android.
- Tidak ada analitik, iklan, pelacakan, atau telemetri.
- Content Security Policy membatasi skrip, gaya, font, dan koneksi ke origin aplikasi sendiri.
- Rantai pasok: dependency dikunci di lockfile, GitHub Actions dikunci ke commit, Dependabot dan CodeQL aktif.
- File impor diperlakukan sebagai input tidak tepercaya: ukuran dibatasi, skema divalidasi per field, field
  asing dibuang, checksum diperiksa, dan penulisan dilakukan dalam satu transaksi setelah membuat snapshot.
- Backup opsional dienkripsi dengan AES-256-GCM; kunci diturunkan dari password dengan PBKDF2-SHA-256
  (600.000 iterasi) lewat Web Crypto. Password dan kunci tidak disimpan.
- Ekspor CSV menetralkan sel yang dapat dibaca sebagai formula.
- Kalkulator nominal memakai parser kecil sendiri, bukan `eval`.
- Aplikasi Android tidak punya izin internet, tidak ikut cadangan otomatis Google, dan hanya meminta izin
  biometrik. APK dirilis dengan checksum SHA-256; kunci tanda tangan tidak pernah ada di repository atau CI.

## Kunci aplikasi

Kunci bersifat opsional. Tujuannya mencegah orang yang memegang perangkatmu sebentar melihat catatan. Kunci
**menutup layar, bukan mengenkripsi data**.

- **Android:** memakai sidik jari, wajah, atau kunci layar ponsel lewat BiometricPrompt. AruSaku tidak pernah
  melihat atau menyimpannya. Bila kunci layar ponsel dihapus, kunci AruSaku ikut dimatikan
  dengan pemberitahuan. Di layar perangkat lain (streaming aplikasi) AruSaku tidak bisa dibuka selama terkunci.
- **Web:** PIN 6–12 angka. PIN tidak disimpan; yang disimpan hanya penanda terenkripsi (PBKDF2-SHA-256 600.000
  iterasi, AES-256-GCM) untuk memeriksa PIN. Lima kali salah menimbulkan jeda 30 detik yang terus berlipat
  sampai satu jam. Hitungan itu ada di database, jadi tidak berlaku di layar error saat database tidak bisa dibuka.
- **Batas versi web:** siapa pun yang bisa membuka alat pengembang, folder profil browser, atau mengubah jam
  perangkat dapat melewati kunci. PIN angka juga bisa ditebak dari salinan penyimpanan. Untuk perlindungan
  sungguhan, kunci perangkat dan akun sistem operasinya.
- Lupa PIN: satu-satunya jalan adalah menghapus data situs, lalu memulihkan dari file backup.
- Pratinjau aplikasi terbaru dikosongkan di Android. Di bawah Android 13 hal ini juga memblokir tangkapan
  layar; keduanya bisa dimatikan di Pengaturan.

### Mengapa data lokal tidak dienkripsi

Sudah dipertimbangkan dan sengaja tidak dilakukan:

- Android sudah mengenkripsi penyimpanan dan memisahkan folder tiap aplikasi. Lapisan kedua hanya menambah
  perlindungan bila ponsel sudah di-root atau terbuka, dan di sana kuncinya pun ikut terjangkau.
- Kunci di Keystore dapat hilang saat pengaturan kunci layar berubah, dan PIN bisa terlupa. Akibatnya semua
  catatan hilang permanen, risiko yang lebih nyata bagi pengguna daripada pencurian file database.
- Pencarian, saldo, dan index bekerja pada data terbuka; mendekripsi seluruh riwayat setiap kali dibuka
  memberatkan ponsel kelas bawah.

File yang keluar dari perangkat adalah titik yang paling berisiko, dan backup sudah bisa dienkripsi.

## Batasan yang perlu diketahui

- Data di perangkat **tidak** dienkripsi oleh AruSaku, juga saat kunci aplikasi aktif. Siapa pun yang bisa
  membuka penyimpanan profil browser itu dapat membacanya.
- Ekstensi browser atau malware di perangkat dapat mengakses data halaman; aplikasi web tidak bisa mencegahnya.
- Backup tanpa password, CSV, Excel, dan PDF adalah file biasa yang bisa dibaca siapa pun.
- Checksum backup mendeteksi file rusak, bukan pemalsuan. Hanya backup berpassword yang terautentikasi.
- Password backup yang lupa tidak bisa dipulihkan.
