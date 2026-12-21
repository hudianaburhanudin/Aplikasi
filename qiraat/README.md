# Qira'at bit Taghonni

Aplikasi Flutter (Android) untuk latihan seni baca Al-Qur'an.

- `assets/konten/konten.json`: lagu, tingkatan, surah tartil, latihan dasar.
- `assets/quran/quran-uthmani.txt`: teks Tanzil (lihat README di folder itu).
- Uji: `flutter test`. Tangkapan layar: `flutter test --update-goldens`.
- APK: `flutter build apk --release` (perlu Android SDK).
- Rilis bertanda tangan: buat `android/key.properties` (tidak masuk repo) berisi
  `storeFile`, `storePassword`, `keyAlias`. Pakai kunci yang sama untuk setiap pembaruan.
- Uji di perangkat: `UJI-HP.md`.
