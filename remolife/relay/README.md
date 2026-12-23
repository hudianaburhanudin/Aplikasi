# Server penghubung RemoLife

Meneruskan data terenkripsi antara komputer dan ponsel, sehingga keduanya tersambung dari mana saja
tanpa Tailscale atau Cloudflare.

## Memasang di VPS
Perlu VPS Linux dengan Docker, dan domain yang diarahkan ke alamat IP VPS.

```bash
git clone https://github.com/hudianaburhanudin/Aplikasi.git && cd Aplikasi/remolife/relay
```
```bash
DOMAIN=remolife.contoh.id docker compose up -d --build
```

## Masuk dengan email
Aktif bila SMTP diatur. Buat berkas `.env` di folder `relay` sebelum `docker compose up`:

```
SMTP_HOST=smtp.penyedia.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASSWORD=...
SMTP_FROM=RemoLife <noreply@contoh.id>
```

1. Di komputer: menu **Masuk dengan email** (atau `python server.py --login`).
2. Di ponsel: buka alamat server, masuk dengan email yang sama, pilih komputer.
3. Cocokkan kode 6 angka di kedua layar, lalu **Izinkan** di komputer. Cukup sekali per ponsel.

Kunci enkripsi dikirim komputer ke ponsel secara terenkripsi (ECDH), tidak disimpan di server.
Mengeluarkan akun di ponsel tidak mengubah kunci; untuk memutus ponsel yang sudah tertaut,
hapus `~/.remolife-key` di komputer lalu buka RemoLife lagi.

## Memakai di komputer
```bash
echo https://remolife.contoh.id > ~/.remolife-relay
```
Keluar dari RemoLife, buka lagi, lalu pindai QR baru. Alamatnya tetap.

## Keamanan
- Layar, ketikan, dan berkas dienkripsi (AES-256-GCM) dengan kunci yang hanya ada di komputer dan ponsel.
  Server penghubung tidak memiliki kuncinya.
- Halaman web untuk ponsel dikirim oleh server ini, jadi pemilik server bisa saja mengubahnya.
  Pakai server milik sendiri. Aplikasi iPhone asli (tahap berikutnya) menghilangkan ketergantungan ini.
- Kunci tersimpan di `~/.remolife-key`. Hapus berkas itu untuk memutus semua ponsel.
