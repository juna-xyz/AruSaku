# Konteks proyek AruSaku

Ringkasan untuk melanjutkan di sesi baru. Aturan kerja ada di [AGENTS.md](AGENTS.md), arahan visual di
[DESIGN.md](DESIGN.md), riwayat di [CHANGELOG.md](CHANGELOG.md). Jika dokumen ini berbeda dengan kode atau
git, kode dan git yang benar.

## Status per 2026-12-27

- Versi **1.0.1** live di <https://arusaku-gamma.vercel.app> (project Vercel `arusaku`, deploy dari commit
  `8c0f294` di `main`).
- Seluruh item [docs/CHECKLIST.md](docs/CHECKLIST.md) selesai. PR #1 sampai #4 sudah di-merge.
- Commit yang menambahkan file ini ada di `dev` saja (dokumentasi, tidak perlu deploy).
- PWA keuangan pribadi berbahasa Indonesia: offline-first, 100% client-side, tanpa backend dan telemetri.

## Perintah

`npm ci`, `npm run check` (lint, format, typecheck, unit test, build), `npm run e2e`. Performa:
`PERF=1 npx playwright test e2e/perf.spec.ts`. Screenshot: `SHOTS=1`.

Hasil terakhir: 65 unit/integration test lolos, 28 tes browser lolos (6 dilewati: screenshot dan performa),
27 lolos terhadap produksi, CI dan CodeQL hijau.

## Rilis

Kerjakan di `dev` → `npm run check` dan e2e → push → PR ke `main` → CI hijau → merge → verifikasi `main` →
deploy Vercel **manual** dari SHA `main` (deploy otomatis dari git dimatikan di `vercel.json`) → tes
produksi → samakan `dev`.

Tes produksi: jalankan Playwright dengan config sementara yang mengisi `baseURL` URL produksi, tanpa
`webServer`, dan mengabaikan `update.spec.ts`.

## Setelan GitHub

- `main` dan `dev`: tanpa force-push dan hapus branch, berlaku juga untuk admin. `main` wajib lolos `check`.
- Actions hanya boleh buatan GitHub, dikunci ke commit SHA.
- Aktif: pelaporan kerentanan privat, Dependabot (PR ke `dev`), CodeQL, secret scanning.

## Batasan yang diketahui

- Baru diuji di Chromium; belum Firefox, Safari, pembaca layar, atau perangkat fisik.
- Dompet, kategori, target, dan jadwal yang diedit di dua tab: yang disimpan terakhir menang.
- 404 di bawah `/assets/` ikut mendapat cache `immutable` (hanya berpengaruh jika rilis lama dipulihkan).
- Data di perangkat tidak dienkripsi.
- PDF mengganti karakter non-Latin dan emoji dengan `?`.
- Pada 10.000 transaksi, menyimpan masih terasa lambat di HP lemah.
- Mengganti domain membuat data lokal tidak terbawa; pengguna harus ekspor lalu impor.

## Catatan teknis yang gampang terlewat

- Header keamanan di `vercel.json` juga dipakai `vite preview`, jadi e2e berjalan di bawah CSP asli.
- Semua mutasi lewat `src/db/ops.ts`; impor, pulihkan, dan reset memakai satu transaksi bersama snapshot.
- Jangan memilih target portal DOM saat render; error di dialog dirender oleh `src/ui/Dialog.tsx`.
- Upgrade skema Dexie wajib memanggil `snapshotInUpgrade`.
