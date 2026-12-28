# AruSaku — instruksi untuk agent dan kontributor

PWA dan aplikasi Android keuangan pribadi berbahasa Indonesia: offline-first, 100% client-side, tanpa backend,
tanpa telemetry.
Lanjutkan pekerjaan dari [docs/CHECKLIST.md](docs/CHECKLIST.md). Arahan visual ada di [DESIGN.md](DESIGN.md).

## Perintah

| Perintah                | Fungsi                                              |
| ----------------------- | --------------------------------------------------- |
| `npm ci`                | Pasang dependency dari lockfile                     |
| `npm run dev`           | Server pengembangan                                 |
| `npm run check`         | Lint, format, typecheck, unit test, build           |
| `npm test`              | Unit dan integration test (Vitest + fake-indexeddb) |
| `npm run e2e`           | Playwright terhadap build produksi                  |
| `npm run icons`         | Render ulang ikon PWA dari SVG                      |
| `npm run build:android` | Build web untuk Android, disalin ke `android/`      |

Satu browser saja: `npm run e2e -- --project=mobile` (juga `firefox`, `webkit`). Android dan rilis APK:
[docs/ANDROID.md](docs/ANDROID.md).

## Arsitektur

- `src/lib` — uang dan tanggal (murni). `src/domain` — perhitungan finansial (murni, tanpa IndexedDB).
- `src/db` — skema Dexie, operasi tulis, migrasi. **Semua mutasi data lewat `src/db/ops.ts`.**
- `src/backup` — format backup, enkripsi, restore, snapshot. `src/export` — CSV/XLSX/PDF (worker).
- `src/native` — jembatan ke plugin Android; `android/` — proyek Gradle. Pilih jalur dengan `NATIVE`
  (`src/lib/platform.ts`), konstanta saat build: bundle web tidak boleh memuat Capacitor.
- `src/features/<fitur>` — halaman UI. `src/ui` — komponen bersama. `src/app` — shell dan router.

Arah dependency: `features → db/backup/export → domain → lib`. Domain tidak boleh mengimpor UI atau Dexie.

## Konvensi

- TypeScript strict. Teks UI bahasa Indonesia; kode dan komentar bahasa Inggris.
- Utamakan fitur platform (`<dialog>`, `Intl`, WebCrypto, CSS) sebelum menambah dependency.
- Warna hanya lewat token CSS di `src/styles.css`; tidak ada hex mentah di komponen (kecuali warna data pilihan user).
- Komentar hanya untuk _mengapa_. Conventional Commits, commit per satuan logis.

## Integritas data (tidak boleh dilanggar)

1. Uang disimpan sebagai integer Rupiah (`Number.isSafeInteger`); penjumlahan lewat `sum()` di `src/lib/money.ts`.
2. Saldo tidak pernah disimpan: saldo = saldo awal dompet + transaksi aktif.
3. Transfer tidak dihitung sebagai pemasukan atau pengeluaran.
4. Target tabungan hanya _menandai_ uang di dompet; setoran tidak mengubah saldo, jadi tidak terhitung dua kali.
5. Tanggal transaksi adalah string lokal `YYYY-MM-DD`; jangan konversi lewat UTC.
6. Transaksi berulang idempoten lewat `occurrenceKey` unik.
7. Perubahan terkait dilakukan dalam satu transaksi Dexie. Jangan laporkan sukses sebelum commit.
8. Snapshot dibuat sebelum impor destruktif, reset, dan migrasi. Setiap `version().upgrade()` baru wajib memanggil `snapshotInUpgrade`.
9. Data finansial nyata tidak boleh masuk repository, log, atau jaringan.
10. Asal WebView Android (`https://localhost`), ID aplikasi, dan kunci tanda tangan tidak boleh berubah.

## Skill yang diwajibkan

| Skill           | Kapan                                              |
| --------------- | -------------------------------------------------- |
| `ui-ux-pro-max` | Riset desain, IA, aksesibilitas, layout            |
| `taste-design`  | Arah visual, identitas, `DESIGN.md`                |
| `ponytail`      | Sepanjang pengembangan: solusi terkecil yang benar |
| `impeccable`    | Audit desain akhir setelah implementasi            |

Jika sebuah skill tidak tersedia, laporkan; jangan mengaku sudah menjalankannya.

## Alur rilis (wajib)

`dev` → audit → push `dev` → Pull Request ke `main` → CI hijau → merge → verifikasi `main` (build + smoke test)
→ deploy Vercel dari `main` → verifikasi produksi → sinkronkan `dev`.

Rilis Android: APK bertanda tangan dibuat dari `main`, diunggah ke GitHub Releases, lalu `release.json` diperbarui
lewat PR biasa sebelum deploy (urutan lengkap di [docs/ANDROID.md](docs/ANDROID.md)).

Jangan commit fitur langsung ke `main`, jangan force-push branch bersama, jangan deploy `dev` ke produksi, jangan
commit APK, AAB, atau kunci.

`context.md` hanya catatan lokal untuk agent: jangan pernah di-commit atau di-push, termasuk dengan `git add -f`.
