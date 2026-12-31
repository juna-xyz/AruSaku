# AruSaku untuk Android

Aplikasi Android memakai kode React yang sama dengan versi web, dibungkus [Capacitor](https://capacitorjs.com).
Semua aset ada di dalam APK; aplikasi tidak memuat situs dan tidak punya izin internet.

| Hal             | Nilai                                                                     |
| --------------- | ------------------------------------------------------------------------- |
| ID aplikasi     | `com.junaxyz.arusaku`                                                     |
| Versi           | `versionName` dari `package.json`, `versionCode` di `app/build.gradle`    |
| Android minimum | 8.0 (API 26), dengan Android System WebView 111 atau lebih baru           |
| Izin            | `USE_BIOMETRIC`, `USE_FINGERPRINT` (kunci aplikasi). Tidak ada izin lain. |
| Penyimpanan     | IndexedDB di folder privat aplikasi, asal `https://localhost`             |

## Yang tidak boleh berubah

- **Asal `https://localhost`** (`capacitor.config.json`). IndexedDB terikat pada asal; menggantinya membuat
  semua catatan pengguna tidak terlihat.
- **ID aplikasi dan kunci tanda tangan.** Android hanya menerima pembaruan dengan keduanya sama.
- **`versionCode` selalu naik** pada setiap rilis.

## Membangun

Butuh JDK 21 dan Android SDK (platform 37, build-tools 37). Atur `JAVA_HOME` dan `ANDROID_HOME`.

```sh
npm ci
npm run build:android            # dist-android/, lalu disalin ke proyek Android
cd android && ./gradlew assembleDebug
```

APK debug memakai ID `com.junaxyz.arusaku.debug`, jadi bisa dipasang berdampingan dengan versi rilis. Jangan
pernah membagikannya sebagai rilis.

## Cara kerjanya

- `NATIVE` (`src/lib/platform.ts`) bernilai tetap saat build. Versi web tidak memuat Capacitor, dan versi
  Android tidak memuat service worker.
- Hal yang perlu Android lewat satu plugin kecil, `AruSakuPlugin.java`: kunci ponsel, menyimpan dan
  membagikan file, getaran, warna bilah sistem, dan salinan pemulihan. Sisi web-nya `src/native/bridge.ts`.
- **File** disimpan lewat pemilih dokumen Android, sehingga tidak perlu izin penyimpanan.
- **Salinan pemulihan:** sekali sehari, isi snapshot otomatis ditulis juga ke folder privat aplikasi di luar
  WebView. Bila database WebView rusak atau hilang, layar pertama menawarkan salinan itu. Salinan ikut hilang
  saat aplikasi dicopot atau datanya dihapus; ia bukan pengganti backup. Bila dilewati, salinan itu disimpan sebagai
  snapshot.
- **SQLite tidak dipakai.** IndexedDB bertahan pada tutup paksa, pembaruan aplikasi, dan 10.000 transaksi
  dalam pengujian, dan satu mesin data berarti satu format backup dan satu set test.
- Cadangan otomatis Google (`allowBackup`) dimatikan: catatan keuangan tidak keluar dari ponsel tanpa
  tindakan pengguna.

## Kunci tanda tangan

Kunci hanya ada di komputer pemelihara, di luar repository dan CI.

```sh
bash scripts/android-keystore.sh
```

Skrip membuat `~/.config/arusaku/arusaku-release.p12` dan `signing.properties`, serta menolak bila sudah ada. Sidik
jari sertifikatnya, yang boleh publik, ditulis ke `android/release-certificate.sha256`; skrip rilis menolak APK dan AAB
dengan kunci lain. Selama sidik jari itu ada, skrip juga menolak membuat kunci baru: di komputer lain, pulihkan
salinannya. (Fork dengan ID aplikasi sendiri menghapus file itu lebih dulu.)
**Simpan salinan keduanya di tempat lain.** Tanpa kunci itu, aplikasi yang sudah terpasang tidak bisa
diperbarui lagi. `ARUSAKU_SIGNING` menunjuk `signing.properties` di lokasi lain.

## Merilis

1. Naikkan `version` di `package.json` dan `versionCode` di `android/app/build.gradle`, lalu ikuti alur biasa
   sampai `main` hijau.
2. Dari `main` yang bersih: `node scripts/android-release.mjs build`. Skrip menjalankan lint, membuat APK dan
   AAB, lalu menolak bila tanda tangan, ID, versi, izin, atau status debug tidak sesuai. Hasilnya di
   `release/`, yang diabaikan Git.
3. Uji APK itu di perangkat, termasuk pemasangan di atas versi sebelumnya.
4. Buat GitHub Release `v<versi>` pada commit yang sama dengan `AruSaku-v<versi>.apk` dan `SHA256SUMS.txt`.
5. `node scripts/android-release.mjs publish` mengunduh file publik itu, memeriksanya, dan menulis
   `src/features/android/release.json`. Baru setelah file ini masuk `main` dan di-deploy, situs menawarkan
   unduhan. Selama isinya `null`, semua ajakan mengunduh tersembunyi.

AAB hanya untuk kemungkinan Google Play di kemudian hari; saat ini tidak dipublikasikan di sana.

## Memeriksa unduhan

```sh
sha256sum -c SHA256SUMS.txt --ignore-missing
apksigner verify --print-certs AruSaku-v1.1.1.apk
```

Sidik jari sertifikat harus sama dengan isi `android/release-certificate.sha256`.

## Pindah dari versi web

Situs dan aplikasi Android punya penyimpanan terpisah; memasang aplikasi tidak memindahkan catatan.

1. Di versi web, buka **Lainnya → Backup & pemulihan**, lalu **Unduh backup**.
2. Di aplikasi Android, pilih **Impor backup AruSaku**, lalu pilih file itu.
3. Periksa jumlah transaksi dan total saldo yang ditampilkan. Setelah cocok, catat hanya di satu tempat.

Data di versi web tidak dihapus. Backup dari versi 1.0 dapat dipakai, dengan atau tanpa password.
