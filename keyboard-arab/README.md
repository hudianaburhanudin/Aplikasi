# Keyboard Arab iPad → MacBook

iPad jadi keyboard Arab untuk MacBook lewat Wi-Fi. Tanpa instal aplikasi di iPad (cukup Safari).

**Kenapa bukan AirDrop/Bluetooth?** AirDrop hanya untuk kirim file, bukan ketikan langsung.
iPad tidak bisa berpura-pura jadi keyboard Bluetooth. Jadi Mac menjalankan server kecil, iPad membuka halamannya.

## Pasang (sekali)
1. Pasang Node.js LTS dari https://nodejs.org (kalau belum).
2. Pengaturan Sistem → Privasi & Keamanan → **Aksesibilitas** → izinkan **Terminal**.

## Pakai
1. Di Mac: klik dua kali `jalankan.command` (atau `node server.js` di Terminal).
   Kalau macOS menolak membuka: klik kanan → Buka.
2. Mac dan iPad harus satu Wi-Fi (atau iPad tersambung ke hotspot Mac/iPhone yang sama).
3. Buka alamat `http://…:8765/?pin=…` yang tercetak di Terminal, di Safari iPad.
4. Letakkan kursor di Word/Pages/dll. di Mac, lalu ketik dari iPad.
5. Opsional: Safari → Bagikan → **Tambah ke Layar Utama** agar tampil layar penuh.

## Catatan
- PIN acak dibuat tiap server dijalankan; tanpa PIN ketikan ditolak. Jangan dipakai di Wi-Fi umum.
- Teks dikirim lewat clipboard + ⌘V, lalu isi clipboard (teks) dipulihkan otomatis.
- Tombol: harakat (َ ً ُ ٌ ِ ٍ ْ ّ ٰ ـ), hamza (ء أ إ آ ؤ ئ), angka Arab/Latin, ⌫ (tahan = berulang), ◀ ▶, ↵.
- Ganti port/PIN: `PORT=9000 PIN=4321 node server.js`.
