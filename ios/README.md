# Tahfidz untuk iOS

Aplikasi iOS asli (SwiftUI + WKWebView) yang membundel `../tahfidz.html` (satu sumber kebenaran dengan versi web) dan menambahkan:

- **Pengenal suara bawaan iOS** (`SFSpeechRecognizer`, bahasa `ar-SA`), dipakai menggantikan Web Speech API yang tidak ada di WKWebView. Bila perangkat mendukung, pengenalan berjalan **di perangkat** (tanpa internet, tanpa batas durasi).
- **Haptik** saat salah baca, **layar tetap menyala** saat melafalkan, dan dialog `confirm()` bawaan iOS.
- Teks Qur'an tertanam di dalam `tahfidz.html`, jadi aplikasi sepenuhnya berjalan offline.

## Cara membuild (perlu Mac + Xcode 15+)
```bash
brew install xcodegen
cd ios
xcodegen generate
open Tahfidz.xcodeproj
```
Di Xcode:
1. Pilih target **Tahfidz** → **Signing & Capabilities** → pilih **Team** Anda (akun Apple gratis cukup untuk uji di iPhone sendiri; profil berlaku 7 hari).
2. Ubah **Bundle Identifier** dari `com.tahfidz.app` menjadi milik Anda (mis. `com.namaanda.tahfidz`), atau ubah `PRODUCT_BUNDLE_IDENTIFIER` di `project.yml`.
3. Sambungkan iPhone, pilih sebagai tujuan, tekan **Run (⌘R)**. Pertama kali: *Pengaturan → Umum → VPN & Manajemen Perangkat* → percayai developer Anda. Izinkan **Mikrofon** dan **Pengenalan Ucapan** saat diminta.

Untuk App Store/TestFlight diperlukan Apple Developer Program berbayar: **Product → Archive → Distribute App**.

## Berkas
- `project.yml` — definisi proyek (XcodeGen); `Tahfidz.xcodeproj` dibuat otomatis dan tidak dikomit.
- `Tahfidz/TahfidzApp.swift` — titik masuk SwiftUI.
- `Tahfidz/WebView.swift` — WKWebView, penyaji skema `app://localhost/`, polyfill SpeechRecognition.
- `Tahfidz/NativeBridge.swift` — jembatan ke SFSpeechRecognizer, AVAudioEngine, haptik.
- `Tahfidz/Assets.xcassets` — ikon aplikasi dan warna layar peluncuran.

Setelah mengubah `../tahfidz.html`, cukup Run ulang; berkas itu otomatis ikut terbundel.

Catatan: kode ini diverifikasi kompilasinya oleh workflow GitHub Actions `Build iOS` (macOS), tetapi belum pernah dijalankan di iPhone sungguhan oleh pembuatnya; laporkan bila ada masalah saat uji pertama.
