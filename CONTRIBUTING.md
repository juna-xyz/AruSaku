# Berkontribusi ke AruSaku

Terima kasih sudah mau membantu. Aturan teknis lengkap (arsitektur, konvensi, aturan integritas data) ada di
[AGENTS.md](AGENTS.md); berlaku untuk manusia maupun coding agent.

## Menyiapkan lingkungan

```sh
git clone https://github.com/juna-xyz/AruSaku.git
cd AruSaku
npm ci
npm run dev
```

Butuh Node.js 22.12 sampai 24 (CI dan produksi memakai 24, lihat `.nvmrc`). Untuk test end-to-end, pasang browser
sekali saja: `npx playwright install chromium firefox webkit`. Proyek Android: [docs/ANDROID.md](docs/ANDROID.md).

## Alur kerja

1. Buat branch dari `dev`. Jangan commit fitur ke `main`.
2. Satu perubahan logis per commit, dengan format [Conventional Commits](https://www.conventionalcommits.org/).
3. Sebelum push: `npm run check`, lalu `npm run e2e` (perlu build terbaru).
4. Buka Pull Request ke `dev`. Pemelihara menggabungkan `dev` ke `main` lewat PR setelah CI hijau.

## Yang perlu diperhatikan

- Perubahan perhitungan uang, tanggal, backup, atau database wajib disertai test.
- Perubahan skema database wajib menambah `version().upgrade()` yang memanggil `snapshotInUpgrade`, dan
  format backup lama harus tetap bisa diimpor.
- Pakai data sintetis. Jangan pernah melampirkan backup atau catatan keuangan asli di issue, PR, atau test.
- Dependency baru perlu alasan: ukuran bundle awal dijaga tetap kecil.
- AruSaku tidak memuat apa pun dari jaringan saat dipakai; jangan menambah CDN, font jarak jauh, analitik,
  atau API eksternal.

## Melaporkan bug

Sertakan langkah reproduksi, browser dan versinya, serta perilaku yang diharapkan. Untuk celah keamanan,
ikuti [SECURITY.md](SECURITY.md).
