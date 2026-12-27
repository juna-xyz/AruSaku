# Checklist implementasi

Perbarui saat sebuah item selesai **dan diverifikasi**.

- [x] 1. Inspeksi repo, bootstrap `main`, buat `dev`, temukan skill
- [x] 2. Arsitektur dan design system
- [x] 3. Database dan mesin perhitungan (+ unit test)
- [x] 4. Fitur inti: dashboard, transaksi, dompet, kategori, anggaran, target, berulang, sampah
- [x] 5. Laporan, ekspor (PDF/XLSX/CSV/JSON), backup, restore, snapshot
- [x] 6. PWA dan offline
- [x] 7. Responsif dan polish interaksi
- [x] 8. Optimasi performa (100 / 1.000 / 10.000 transaksi)
- [x] 9. Test otomatis dan audit (fungsi, finansial, data, performa, a11y, keamanan, ponytail, impeccable)
- [x] 10. Dokumentasi
- [x] 11. PR, CI, merge
- [x] 12. Verifikasi pasca-merge dan deploy Vercel
- [x] 13. Verifikasi produksi dan laporan akhir
- [x] 14. Audit bug dan keamanan putaran kedua, rilis 1.0.1 (lihat `CHANGELOG.md`)

Produksi: <https://arusaku-gamma.vercel.app> (project Vercel `arusaku`).

## v1.1.0 — optimasi dan rilis Android

- [x] 1. Baseline performa build 1.0.1 (100 / 1.000 / 10.000 / 50.000 transaksi) → `docs/PERFORMANCE.md`
- [ ] 2. Mesin saldo dan ringkasan per bulan, pencarian per potongan, skema v2, snapshot ringan
- [ ] 3. Ketahanan: penyimpanan penuh, impor gagal, migrasi, durability, periksa file backup
- [ ] 4. Kalkulator nominal, karakter PDF (subagent)
- [ ] 5. Grafik interaktif, grup navigasi desktop, pintasan keyboard (subagent)
- [ ] 6. Favorit, jatah harian, status backup
- [ ] 7. Kunci aplikasi (PIN web, biometrik Android)
- [ ] 8. Proyek Android (Capacitor), plugin native, ikon, splash, onboarding, panduan pindah
- [ ] 9. Banner dan halaman unduhan Android
- [ ] 10. CI Android dan lintas browser
- [ ] 11. Uji emulator: instal, buka, resume, force-stop, file, upgrade, persistensi
- [ ] 12. Audit akhir: rekayasa, privasi, dependency, performa, a11y, impeccable
- [ ] 13. Dokumentasi
- [ ] 14. PR, CI, merge, verifikasi `main`
- [ ] 15. APK bertanda tangan, GitHub Release, checksum
- [ ] 16. Deploy Vercel, verifikasi produksi, samakan `dev`
