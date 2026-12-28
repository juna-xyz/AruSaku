# Konteks proyek AruSaku

Ringkasan untuk melanjutkan di sesi baru. Aturan kerja ada di [AGENTS.md](AGENTS.md), arahan visual di
[DESIGN.md](DESIGN.md), riwayat di [CHANGELOG.md](CHANGELOG.md), Android di [docs/ANDROID.md](docs/ANDROID.md).
Jika dokumen ini berbeda dengan kode atau git, kode dan git yang benar.

## Status

- Versi web live: <https://arusaku-app.vercel.app> (project Vercel `arusaku`, deploy manual dari `main`). Alamat pertama,
  `arusaku-gamma.vercel.app`, **jangan dihapus atau dialihkan**: catatan pengguna tersimpan per alamat.
- 1.1.1 dirilis 28 Desember 2026: web di produksi dan APK di
  [GitHub Releases](https://github.com/juna-xyz/AruSaku/releases/tag/v1.1.1). Riwayat kerjanya di
  [docs/CHECKLIST.md](docs/CHECKLIST.md).
- `src/features/android/release.json` menentukan apakah situs menawarkan APK. Isinya hanya ditulis oleh
  `scripts/android-release.mjs publish`; `null` menyembunyikan semua ajakan mengunduh.
- Kunci tanda tangan hanya ada di komputer pemelihara (`~/.config/arusaku/`).

## Rilis

Kerjakan di `dev` → `npm run check` dan e2e → push → PR ke `main` → CI hijau → merge → verifikasi `main` →
deploy Vercel **manual** dari SHA `main` (deploy otomatis dari git dimatikan di `vercel.json`) → tes
produksi → samakan `dev`. Rilis APK punya langkah tambahan di [docs/ANDROID.md](docs/ANDROID.md#merilis).

Tes produksi: jalankan Playwright dengan config sementara yang mengisi `baseURL` URL produksi, tanpa
`webServer`, dan mengabaikan `update.spec.ts`.

## Setelan GitHub

- `main` dan `dev`: tanpa force-push dan hapus branch, berlaku juga untuk admin. `main` wajib lolos `check`,
  yaitu job penutup yang menunggu semua job CI lain.
- Actions hanya boleh buatan GitHub, dikunci ke commit SHA.
- Aktif: pelaporan kerentanan privat, Dependabot (PR ke `dev`), CodeQL, secret scanning.

## Cara kerja saldo dan ringkasan

`src/db/ledger.ts` menyimpan ringkasan transaksi per bulan di memori dan hanya membaca ulang bulan yang
berubah. Tidak ada saldo yang ditulis ke database. Ukuran dan cara mengukur: [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

## Batasan yang diketahui

- Belum diuji di iPhone, pembaca layar, atau perangkat Android fisik.
- Dompet, kategori, target, dan jadwal yang diedit di dua tab: yang disimpan terakhir menang.
- 404 di bawah `/assets/` ikut mendapat cache `immutable` (hanya berpengaruh jika rilis lama dipulihkan).
- Data di perangkat tidak dienkripsi, dan alasannya ada di [SECURITY.md](SECURITY.md).
- Mengganti domain web, asal WebView, atau ID aplikasi membuat data lokal tidak terbawa.

## Catatan teknis yang gampang terlewat

- Header keamanan di `vercel.json` juga dipakai `vite preview`, jadi e2e berjalan di bawah CSP asli. Versi
  Android memakai CSP yang sama lewat `<meta>`.
- Semua mutasi lewat `src/db/ops.ts`; impor, pulihkan, dan reset memakai satu transaksi bersama snapshot.
- Jangan memilih target portal DOM saat render; error di dialog dirender oleh `src/ui/Dialog.tsx`.
- Upgrade skema Dexie wajib memanggil `snapshotInUpgrade`.
- Browser memaksa `dialog:modal` tetap terlihat; saat terkunci, dialog disembunyikan lewat aturan `[inert]`.
- Selama DevTools atau Playwright menempel ke WebView, `document.hidden` selalu `false`. Uji kunci otomatis di
  Android tanpa DevTools.
- WebKit dari Playwright butuh pustaka Ubuntu; di distro lain jalankan lewat CI.
