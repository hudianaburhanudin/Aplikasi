# YouTube Downloader untuk macOS

Aplikasi unduh video/audio YouTube dengan pilihan **format** dan **kualitas** lengkap.
Antarmuka berupa jendela web lokal (berjalan hanya di Mac Anda, `127.0.0.1`); mesin unduh memakai
[`yt-dlp`](https://github.com/yt-dlp/yt-dlp) dan konversi memakai `ffmpeg`.

## Format

| Video | Audio |
|---|---|
| MP4, MKV, WebM (tanpa re-encode) | MP3, M4A (AAC), AAC, Opus, OGG (Vorbis) |
| MOV, M4V, **MPEG-2 (.mpg)**, **MPEG-1 (.mpg)** | FLAC, WAV, AIFF, ALAC (lossless) |
| MPEG-4/AVI (Xvid), AVI (H.264), WMV, FLV | WMA, AC-3, MP2 |
| 3GP, OGV (Theora), MPEG-TS, GIF animasi | |

### Pengaturan lanjutan & perkiraan ukuran
Tombol **⚙ Pengaturan lanjutan** membuka kontrol rinci:

- **Video:** codec (H.264, H.265/HEVC, VP9, MPEG-4, MPEG-2, dll. sesuai kontainer), kualitas konstan (CRF) atau bitrate target,
  frame rate (15–60 fps), kecepatan encode.
- **Audio:** codec (AAC, MP3, Opus, Vorbis, AC-3, MP2, FLAC, atau tanpa audio), bitrate, sample rate, mono/stereo.
- Format MP4/MKV/WebM tanpa perubahan = disalin tanpa re-encode (cepat, kualitas asli); mengubah pengaturan hanya meng-encode ulang bagian yang diubah.
- **Perkiraan ukuran file** tampil dan ter-update otomatis setiap Anda mengganti format, resolusi, atau pengaturan.
  Untuk salinan tanpa re-encode, angkanya dari ukuran asli stream YouTube; untuk hasil encode ulang berupa perkiraan kasar.

Kualitas video: Terbaik, 2160p, 1440p, 1080p, 720p, 480p, 360p, 240p, 144p (hanya yang tersedia di video tsb).
Kualitas audio: 320 / 256 / 192 / 128 / 96 kbps. Mendukung playlist dan tombol batal.

## Pasang di MacBook (Intel maupun Apple Silicon)

Buka **Terminal**, lalu:

```bash
git clone https://github.com/hudianaburhanudin/aplikasi.git
cd aplikasi/ytdl-mac
./install.sh
```

`install.sh` memasang Homebrew (bila belum ada), `yt-dlp`, `ffmpeg`, `python`, lalu membangun
**YouTube Downloader.app** di `/Applications` dan membukanya. Setelah itu aplikasi ada di Launchpad.

Hanya ingin `.app`/`.dmg` (dependensi sudah ada)?

```bash
./build_app.sh --install   # salin ke /Applications
./build_app.sh --dmg       # buat dist/YouTube-Downloader.dmg
```

Tanpa membangun `.app`, cukup: `python3 server.py --open`.

## Catatan

- File tersimpan di `~/Downloads/YouTube Downloader` (bisa diubah di aplikasi).
- Aplikasi menutup dirinya beberapa menit setelah tab browser ditutup dan tidak ada unduhan berjalan.
- Bila YouTube mengubah sistemnya dan unduhan gagal, klik **Perbarui yt-dlp** di bagian bawah halaman
  (atau `brew upgrade yt-dlp`).
- MP4 di atas 1080p memakai VP9/AV1 yang tidak diputar QuickTime; pakai MKV/WebM atau ≤1080p.
- Konversi ke MPEG-1/2, WMV, dsb. dilakukan ulang oleh ffmpeg sehingga lebih lama dan ukuran file bisa besar.
- Gunakan hanya untuk konten milik sendiri, berlisensi bebas, atau yang diizinkan pemiliknya. Mengunduh dari
  YouTube dapat melanggar ketentuan layanannya dan hukum hak cipta setempat.
