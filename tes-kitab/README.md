# Tes Baca Kitab Gundul — Fathul Qorib

Latihan membaca kitab gundul. Teks **lengkap** Fathul Qorib (17 kitab, 215 fasal, ±37 ribu kata) diambil dari
berkas Maktabah `2026-09-10-fathul-qorib-mukharrak-lengkap.docx` (berharakat penuh), lalu ditampilkan **tanpa harakat**.
Harakat baru tertulis setelah kata dibaca/dijawab dengan benar, dan di kolom kanan muncul penjelasan nahwu-sharaf
kata itu (contoh: `الْمِيَاهُ` → isim jamak taksir · marfu' dengan dhammah · mubtada').

## Cara pakai
Buka `tes-kitab/index.html` di Chrome/Edge/Safari (atau `python3 -m http.server` lalu buka `/tes-kitab/`).
Pilih kitab dan fasal, lalu pilih mode:

* **🎤 Baca lisan** — tekan *Mulai membaca*, bacakan teksnya. Kata yang terdengar cocok langsung ditulis berharakat
  (hijau); kata yang dilewati berwarna oranye. Memakai Web Speech API (`ar-SA`, perlu internet).
* **✋ Uji harakat** — kata yang diuji disorot; pilih harakat **huruf terakhir** (dhammah, fathah, kasrah, sukun,
  tanwin, atau tanpa harakat). Benar → kata ditulis berharakat lengkap beserta i'rab-nya. Salah dua kali → muncul
  petunjuk kedudukan kata; tiga kali → jawaban dibuka.
* **Hanya matan** — cakupan tes dibatasi pada kata di dalam tanda kurung `( … )`; syarah ditampilkan berharakat redup.
* Kemajuan tiap fasal tersimpan di peramban.

## Penjelasan nahwu — tiga lapis
1. **Terkurasi** (label hijau): ditulis dan diperiksa manual. Saat ini baru satu paragraf contoh
   (*Anwa' al-Miyah*, kitab Thaharah) — tambahkan di `CURATED` pada `nahwu.js`.
2. **Claude** (label ungu): tombol *✨ Analisis Claude* meminta i'rab per kata untuk kalimat yang sedang dibuka.
   Isi kunci API di Pengaturan; hasil disimpan sehingga tidak diminta ulang.
3. **Perkiraan otomatis** (label abu-abu): aturan berbasis harakat dan pola kata (huruf jar, inna, kana, jamak
   taksir, fi'il madhi/mudhari', dll). Cepat dan offline, tetapi **bisa keliru** pada kalimat rumit.

## Batasan yang perlu diketahui
* Pengenal suara peramban hanya menuliskan huruf, **tidak harakat**. Mode *Baca lisan* memeriksa bahwa kata yang
  diucapkan benar, bukan bahwa i'rab-nya benar secara pendengaran; harakat yang tertulis berasal dari teks Maktabah.
  Untuk menguji i'rab sungguhan, pakai mode *Uji harakat*.
* Mutu harakat tergantung berkas sumber; salah ketik di Word akan ikut terbawa.

## Memperbarui teks
```bash
python3 -I tes-kitab/tools/build-data.py /jalan/ke/fathul-qorib-mukharrak.docx tes-kitab/kitab.js
```
Gaya Word yang dibaca: `Judul1` = kitab, `Judul2` = fasal; gaya `TOC*` diabaikan.
