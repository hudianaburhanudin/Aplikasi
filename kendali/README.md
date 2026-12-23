# Kendali

Lihat dan kendalikan komputer (Mac, Windows, Linux) dari ponsel lewat peramban. Tanpa akun dan tanpa server cloud.

## Memasang (di komputer yang akan dikendalikan)
Perlu Python 3.9 atau lebih baru.

```bash
cd kendali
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
- Akses dilindungi token acak di `~/.kendali-token`. Buat ulang dengan `python server.py --reset-token`.
- Sambungan memakai HTTP **tanpa enkripsi**. Pakai hanya di jaringan rumah yang Anda percayai; jangan di Wi-Fi umum, dan jangan buka portnya ke internet.
- Untuk akses dari luar atau yang terenkripsi, pakai [Tailscale](https://tailscale.com): jalankan `python server.py --host 127.0.0.1`, lalu `tailscale serve --bg 8765`, dan buka `https://<nama-perangkat>.<tailnet>.ts.net/#<token>`.

## Belum ada
Suara komputer, mikrofon, Apple Watch, widget, dan Apple Pencil (fitur aplikasi asli yang butuh aplikasi native). Komputer harus menyala, tidak tidur, dan sudah login.
