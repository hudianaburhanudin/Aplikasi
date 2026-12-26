# RemoLife

Lihat dan kendalikan komputer (Mac, Windows, Linux) dari ponsel lewat peramban. Tanpa akun. Bisa dari mana saja asal komputer dan ponsel sama-sama tersambung internet.

## Unduhan siap pakai
Di GitHub, buka tab **Actions**, pilih jalannya yang terbaru, lalu unduh dari bagian **Artifacts** (perlu login).

| Perangkat | Alur kerja | Berkas |
|---|---|---|
| Mac (Apple Silicon) | Buat DMG RemoLife | RemoLife-dmg |
| Windows 10/11 | Buat RemoLife Windows dan Linux | RemoLife-windows |
| Linux x86_64 (X11) | Buat RemoLife Windows dan Linux | RemoLife-linux |
| iPhone/iPad | Buat RemoLife iPhone | RemoLife-ios |

- **Windows:** ekstrak ZIP, jalankan `RemoLife.exe`. Bila SmartScreen muncul: *More info → Run anyway*. Izinkan firewall untuk **jaringan privat** saja.
- **Linux:** `tar -xzf RemoLife-linux-x86_64.tar.gz && ./RemoLife`. Perlu sesi X11; papan klip perlu `xclip`.
- **iPhone:** `RemoLife-unsigned.ipa` belum ditandatangani, jadi tidak bisa dibuka langsung. Pasang dengan [Sideloadly](https://sideloadly.io) atau AltStore memakai Apple ID Anda (berlaku 7 hari untuk akun gratis), atau lewat Xcode di bawah.

## Mac: pasang lewat DMG (tanpa Terminal)
Khusus Mac Apple Silicon (M1 ke atas).

1. Di GitHub, buka tab **Actions → Buat DMG RemoLife**, pilih jalannya yang terbaru, lalu unduh **RemoLife-dmg** (perlu login).
2. Buka ZIP-nya, buka `RemoLife.dmg`, seret **RemoLife** ke **Applications**.
3. Buka RemoLife. macOS akan menolak karena aplikasi ini tidak dinotarisasi Apple: buka *System Settings → Privacy & Security*, gulir ke bawah, pilih **Open Anyway**.
4. Beri izin **Screen Recording** dan **Accessibility** untuk RemoLife, lalu keluar dari menu **⌨︎ RemoLife** di menu bar dan buka lagi.
5. Pindai kode QR yang muncul (ponsel boleh di jaringan mana pun).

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
.venv/bin/python server.py --internet
```

Opsi `--internet` perlu [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) (di Mac: `brew install cloudflared`). Aplikasi jadi (DMG, .exe, Linux) sudah menyertakannya.

Di Windows, ganti `.venv/bin/` dengan `.venv\Scripts\`.

Terminal menampilkan alamat dan kode QR. Pindai dengan kamera ponsel. Di iPhone: **Bagikan → Tambahkan ke Layar Utama**. Tambahkan dari alamat lengkap (yang masih berisi `#token`).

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

## Aplikasi per perangkat
| Perangkat | Berkas | Catatan |
|---|---|---|
| Mac | `RemoLife.dmg` | `./build_mac.sh` |
| Windows | `RemoLife-Setup.exe` (pemasang) atau `RemoLife.exe` | dirakit di GitHub Actions |
| Linux | `remolife_1.1.0_amd64.deb` | `./build_linux.sh` |
| iPhone, iPad | proyek `ios/` | pasang lewat Xcode; IPA dari GitHub belum ditandatangani |
| Android 8+ | `RemoLife.apk` | proyek `android/`; APK uji, belum ditandatangani untuk Play Store |

Semua hasil bisa dikumpulkan ke folder `hasil/` di Mac dengan `remolife/kumpulkan.sh`.

## Susunan di ponsel
Layar komputer di atas, area sentuh di bawahnya, lalu dek dan lima tab. Saat dibuka, seluruh layar adalah area sentuh;
tombol di sudut membuka papan ketik atau dek, dan mengetuk tab yang aktif kembali ke area sentuh penuh.
Di iPad atau ponsel miring, tab pindah ke kiri dan dek ke kanan.

- **Gerak**: dek berbentuk tetikus (tombol Kiri/Kanan bisa ditahan untuk menyeret, roda untuk menggulir),
  mode **Presentasi** (maju, mundur, layar hitam, penghitung waktu), dan **Media**.
- **Ketik**: tulis dulu lalu kirim, atau langsung terketik; tombol khusus, dikte, dan **teks cepat** (tahan untuk menghapus).
- **Pintas**: ubin pintasan, buka aplikasi, dan makro beberapa langkah, misalnya `cmd+space, "safari", enter`.
- **Kirim**: foto, berkas, dan papan klip.
- **Atur**: tema malam/siang, mutu (termasuk otomatis), kecepatan, sambungan, dan kunci komputer
  (sekarang juga, atau satu menit setelah ponsel terputus).

Di Mac, menu **⌨︎ RemoLife** mengatur kendali dari ponsel, papan klip, penerimaan berkas dan foldernya,
Mac tetap terjaga, buka saat login, izin, dan reset pairing. Di Windows dan Linux pengaturan yang sama ada di jendelanya.

Huruf: Plus Jakarta Sans, lisensi SIL Open Font (`web/font-LICENSE.txt`).

## Gestur
| Gerakan | Hasil |
|---|---|
| Geser 1 jari | Gerakkan kursor |
| Ketuk | Klik |
| Ketuk 2 jari | Klik kanan |
| Geser 2 jari | Gulir |
| Tahan lalu geser | Seret |
| Cubit | Perbesar tampilan |

Di **Kontrol** bisa dipilih mode: pada mode Sentuh, kursor pindah ke titik yang disentuh.

- **Apple Pencil** menunjuk langsung; tekan lalu geser untuk menggambar atau tanda tangan.
- **Mouse dan keyboard fisik** yang tersambung ke iPad/iPhone ikut mengendalikan komputer.
- Aplikasi iPhone bisa **dikunci dengan Face ID** (sakelar di layar sambung).

## Saat tutup MacBook ditutup
Nyalakan **Tetap tampil saat MacBook ditutup** di menu bar. RemoLife membuat layar virtual, jadi tayangan tidak mati bersama layar bawaan.
Sambungkan charger, karena dengan baterai macOS biasanya tetap tidur saat ditutup. Mac juga bisa tetap **tidak terkunci** selama ditutup.

## Dari jauh dengan Tailscale (disarankan)
1. Pasang [Tailscale](https://tailscale.com/download) di komputer dan di iPhone (App Store).
2. Masuk dengan **akun yang sama** di keduanya, lalu aktifkan.
3. Keluar dari RemoLife, buka lagi, dan pindai QR (menu **Tampilkan kode QR**). Alamatnya diawali `http://100.` dan **tidak berubah**, jadi cukup dipindai sekali.

Sambungan terenkripsi antarperangkat oleh Tailscale, dan RemoLife tidak membuka alamat publik Cloudflare. Komputer harus menyala dan Tailscale aktif di kedua perangkat.

## Tanpa Tailscale: Cloudflare (cadangan)
Saat dibuka, tunggu sekitar satu menit sampai QR muncul. RemoLife membuat alamat `https://….trycloudflare.com` lewat Cloudflare Quick Tunnel, tanpa akun dan tanpa membuka port router.

- Alamat **berubah setiap RemoLife dibuka ulang**. Biarkan RemoLife berjalan sebelum bepergian, dan pindai QR-nya dulu di ponsel.
- Komputer harus menyala, sudah login, dan tersambung internet. RemoLife menahan komputer agar tidak tidur; untuk MacBook, biarkan tutupnya terbuka dan charger terpasang.
- Alamat baru kadang tidak aktif (gangguan di sisi Cloudflare). RemoLife mencoba sampai 3 kali; bila QR yang tampil masih alamat lokal, tunggu beberapa menit lalu buka **Tampilkan kode QR** lagi, atau pakai Tailscale.
- Quick Tunnel gratis tanpa jaminan layanan; berkas yang dikirim dibatasi sekitar 100 MB.
- Tayangan layar memakai kuota data. Pilih mutu **Hemat** bila memakai data seluler.

## Keamanan
- Siapa pun yang memegang alamat lengkap (dengan `#token`) bisa mengendalikan komputer dari mana saja. Jangan dibagikan atau difoto.
- Bila bocor: keluar dari RemoLife, hapus `~/.remolife-token`, lalu buka lagi.
- Sambungan ke Cloudflare terenkripsi, tetapi enkripsinya dibuka di server Cloudflare sebelum diteruskan, jadi secara teknis Cloudflare bisa melihat isinya.
- Di jaringan lokal (cadangan bila internet gagal) sambungan memakai HTTP tanpa enkripsi.
- Ingin jalur pribadi dengan alamat tetap? Pakai [Tailscale](https://tailscale.com) di kedua perangkat: `tailscale serve --bg 8765`, lalu buka `https://<nama-perangkat>.<tailnet>.ts.net/#<token>`.

## Belum ada
Suara komputer, mikrofon, Apple Watch, widget, Siri/Shortcuts, dan papan klip otomatis. Komputer harus menyala, tidak tidur, dan sudah login.
