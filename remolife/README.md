# RemoLife

Lihat dan kendalikan komputer (Mac, Windows, Linux) dari ponsel lewat peramban. Tanpa akun dan tanpa server cloud.

## Mac: pasang lewat DMG (tanpa Terminal)
Khusus Mac Apple Silicon (M1 ke atas).

1. Di GitHub, buka tab **Actions → Buat DMG RemoLife**, pilih jalannya yang terbaru, lalu unduh **RemoLife-dmg** (perlu login).
2. Buka ZIP-nya, buka `RemoLife.dmg`, seret **RemoLife** ke **Applications**.
3. Buka RemoLife. macOS akan menolak karena aplikasi ini tidak dinotarisasi Apple: buka *System Settings → Privacy & Security*, gulir ke bawah, pilih **Open Anyway**.
4. Beri izin **Screen Recording** dan **Accessibility** untuk RemoLife, lalu keluar dari menu **⌨︎ RemoLife** di menu bar dan buka lagi.
5. Pindai kode QR yang muncul.

Setelah memasang versi baru, hapus RemoLife dari kedua daftar izin lalu tambahkan lagi.

## Memasang lewat Terminal (di komputer yang akan dikendalikan)
Perlu Python 3.9 atau lebih baru.

```bash
cd remolife
```
```bash
python3 -m venv .venv
```
```bash
.venv/bin/pip install -r requirements.txt
```
```bash
.venv/bin/python server.py
```

Di Windows, ganti `.venv/bin/` dengan `.venv\Scripts\`.

Terminal menampilkan alamat dan kode QR. Pindai dengan kamera ponsel (Wi-Fi yang sama). Di iPhone: **Bagikan → Tambahkan ke Layar Utama**. Tambahkan dari alamat lengkap (yang masih berisi `#token`).

### Izin
- **macOS**: *System Settings → Privacy & Security* → beri Terminal izin **Screen Recording** dan **Accessibility**, lalu jalankan ulang.
- **Windows**: izinkan Python di Firewall (jaringan privat saja). Jendela berhak admin tidak bisa dikendalikan.
- **Linux**: perlu sesi X11 (Wayland belum didukung). Papan klip perlu `xclip`.

## Aplikasi iPhone
Perlu Mac dengan Xcode 16 atau lebih baru (gratis di App Store), iPhone iOS 16+, dan Apple ID biasa.

1. Buka `ios/RemoLife.xcodeproj` di Xcode.
2. *Xcode → Settings → Accounts*: masuk dengan Apple ID.
3. Pilih proyek **RemoLife** → target **RemoLife** → *Signing & Capabilities* → **Team**: nama Anda (Personal Team). Bila Bundle Identifier ditolak, tambahkan huruf unik di belakangnya.
4. Sambungkan iPhone dengan kabel, pilih sebagai tujuan di bagian atas, lalu tekan **▶**.
5. Di iPhone: aktifkan *Pengaturan → Privasi & Keamanan → Mode Pengembang*; bila diminta, percayai pengembang di *Pengaturan → Umum → VPN & Manajemen Perangkat*.
6. Buka RemoLife, pindai QR dari Mac, dan izinkan kamera serta jaringan lokal.

Dengan Apple ID gratis, aplikasi berhenti bisa dibuka setelah **7 hari**; tekan ▶ lagi untuk memperbarui.

## Gestur
| Gerakan | Hasil |
|---|---|
| Geser 1 jari | Gerakkan kursor |
| Ketuk | Klik |
| Ketuk 2 jari | Klik kanan |
| Geser 2 jari | Gulir |
| Tahan lalu geser | Seret |
| Cubit | Perbesar tampilan |

Tombol **Trackpad/Sentuh** mengganti mode: pada mode Sentuh, kursor pindah ke titik yang disentuh.

## Keamanan
- Akses dilindungi token acak di `~/.remolife-token`. Buat ulang dengan `python server.py --reset-token`.
- Sambungan memakai HTTP **tanpa enkripsi**. Pakai hanya di jaringan rumah yang Anda percayai; jangan di Wi-Fi umum, dan jangan buka portnya ke internet.
- Untuk akses dari luar atau yang terenkripsi, pakai [Tailscale](https://tailscale.com): jalankan `python server.py --host 127.0.0.1`, lalu `tailscale serve --bg 8765`, dan buka `https://<nama-perangkat>.<tailnet>.ts.net/#<token>`.

## Belum ada
Suara komputer, mikrofon, Apple Watch, widget, dan Apple Pencil (fitur aplikasi asli yang butuh aplikasi native). Komputer harus menyala, tidak tidur, dan sudah login.
