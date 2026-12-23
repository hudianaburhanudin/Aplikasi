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
