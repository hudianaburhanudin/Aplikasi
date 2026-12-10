# Tahfidz untuk Android (APK)

Aplikasi Android (WebView) yang membundel `../tahfidz.html` dan menambahkan **pengenal suara bawaan Android** (`SpeechRecognizer`, bahasa `ar-SA`, mode offline bila tersedia), getar saat salah baca, layar tetap menyala saat melafalkan, dan tombol Kembali yang menutup menu/pengaturan dulu. Teks Qur'an tertanam, jadi berjalan offline.

## Mengunduh APK
GitHub → tab **Actions** → run **Build APK Android** terbaru → bagian **Artifacts** → `Tahfidz-apk` (zip berisi `app-release.apk`).

## Memasang di HP
1. Pindahkan `app-release.apk` ke HP, buka, izinkan **Pasang dari sumber ini** bila diminta (Pengaturan → Keamanan).
2. Buka **Tahfidz**, tekan 🎙️, izinkan **Mikrofon**.
3. Untuk pengenalan Arab yang baik, pastikan **Layanan Google / Google app** terpasang dan bahasa **Arab (Arab Saudi)** diunduh untuk pengenalan offline (Pengaturan → Google → Pengenalan suara).

## Build sendiri (Android Studio atau Gradle)
Perlu JDK 17 + Android SDK 34: `cd android && gradle assembleRelease`; hasil di `app/build/outputs/apk/release/`.

Catatan: APK ditandatangani dengan kunci `app/tahfidz.keystore` yang dikomit (kata sandi publik) agar pembaruan bisa menimpa versi lama. Itu cukup untuk pemakaian pribadi; buat kunci sendiri bila ingin merilis ke Play Store.
