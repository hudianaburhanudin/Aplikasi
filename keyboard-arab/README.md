# Keyboard Arab iPad → MacBook

iPad jadi keyboard Arab untuk MacBook lewat Wi-Fi. Tanpa Terminal, tanpa membuka Safari tiap kali.

AirDrop hanya mengirim file, dan iPad tidak bisa menjadi keyboard Bluetooth, jadi Wi-Fi yang dipakai.

## Pasang (sekali saja)
**Di Mac**
1. Unduh `KeyboardArab-Mac.zip` dari tab **Actions** di GitHub (build terbaru → *Artifacts*), lalu buka zip-nya.
2. Pindahkan **Keyboard Arab.app** ke folder Aplikasi, lalu klik dua kali.
   Karena app belum bertanda tangan Apple, macOS akan menolak: buka **Pengaturan Sistem → Privasi & Keamanan**, gulir ke bawah, klik **Tetap Buka**.
3. Izinkan **Keyboard Arab** di jendela Aksesibilitas yang muncul (Pengaturan Sistem → Privasi & Keamanan → Aksesibilitas).
4. Jendela kode QR muncul otomatis.

**Di iPad**
1. Arahkan Kamera ke kode QR, ketuk tautannya, izinkan akses jaringan lokal.
2. Di Safari: ikon Bagikan → **Tambah ke Layar Utama**.

## Sehari-hari
- Mac: buka **Keyboard Arab.app** (ikon **ع** muncul di bilah menu). Bisa dibuat otomatis lewat menu ع → *Jalankan otomatis saat Mac menyala*.
- iPad: ketuk ikon **Keyboard Arab** di layar utama. Layar penuh, tanpa bilah Safari.
- Letakkan kursor di Word/Pages/dll. di Mac, lalu ketik dari iPad.

## Catatan
- Mac dan iPad harus satu Wi-Fi.
- PIN dibuat sekali dan sudah tertanam di tautan QR. Jangan pakai di Wi-Fi umum.
- Tiap kali app dibangun ulang, izin Aksesibilitas perlu diberikan lagi (tanda tangan berubah).
- Ikon ع di bilah menu: *Tampilkan kode QR* untuk memasang iPad lain.

## Alternatif: server Node (tanpa app)
`node server.js` atau klik dua kali `jalankan.command` (butuh Node.js). Cara kerjanya sama.

## Membangun sendiri
Di Mac dengan Xcode Command Line Tools: `mac/build.sh`. CI GitHub membangunnya otomatis (`.github/workflows/keyboard-arab-mac.yml`).
