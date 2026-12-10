# Buku Bersuara

Aplikasi web untuk mengubah buku menjadi suara dan mendengarkannya kalimat demi kalimat.

## Memakai aplikasi
**Cara tercepat (di komputer):** unduh folder ini, lalu buka `index.html` di Chrome/Edge/Safari.

**Agar bisa diinstal di HP/komputer (PWA) dan dibuka dari mana saja:** publikasikan lewat GitHub Pages.
1. Gabungkan (merge) branch ini ke `main`.
2. Di GitHub: *Settings → Pages → Build and deployment → Source: GitHub Actions*.
3. Workflow `.github/workflows/pages.yml` akan menerbitkan aplikasi di `https://<pengguna>.github.io/<repo>/`.
4. Buka alamat itu di Chrome/Edge lalu pilih **Instal aplikasi** / **Tambahkan ke layar utama**. Setelah terpasang, aplikasi juga bisa dibuka tanpa internet (suara bawaan perangkat; suara natural dan terjemahan online tetap butuh internet).

Alternatif lokal: `python3 -m http.server` lalu buka `http://localhost:8000`.

## Instal di iPhone / iPad
Aplikasi ini PWA, jadi dipasang lewat Safari (bukan App Store) dan memerlukan alamat **https** (file lokal tidak bisa dipasang).
1. Terbitkan aplikasi: cara termudah, buka <https://app.netlify.com/drop> lalu seret folder hasil ekstrak ZIP ini; Anda mendapat alamat https. Alternatif: GitHub Pages (lihat di atas).
2. Buka alamat itu di **Safari** pada iPhone (iOS/iPadOS **16.4 atau lebih baru**).
3. Ketuk **Bagikan** (kotak berpanah) → **Tambahkan ke Layar Utama** → **Tambah**.
4. Buka dari ikon di layar utama: tampil layar penuh seperti aplikasi biasa.

Catatan iOS: pembacaan hanya dimulai dari ketukan tombol **Putar**; suara bawaan (Siri/Premium) bisa diunduh di *Pengaturan → Aksesibilitas → Konten Lisan → Suara*; dan suara bawaan berhenti saat layar terkunci, sedangkan mesin suara natural (OpenAI/ElevenLabs) tetap berjalan di latar belakang.

## Cara pakai
Buka `index.html` di Chrome, Edge, atau Safari (tanpa instalasi, tanpa server). Atau jalankan `python3 -m http.server` lalu buka `http://localhost:8000`.

1. Klik **Buka buku**: pilih file **TXT, PDF, EPUB**, atau tempel teks.
2. Tekan **Putar**. Kalimat yang dibaca disorot; klik kalimat mana pun untuk loncat ke sana.
3. Atur suara di **Pengaturan suara**.

## Fitur
- Format: PDF (berteks), **DOC, DOCX, ODT, RTF**, EPUB, HTML, TXT/MD (encoding Arab windows-1256/UTF-16 dikenali otomatis), teks tempelan; seret-lepas file. Jenis file dikenali dari isinya, bukan hanya ekstensi.
- Teks Arab dibaca langsung dari file **tanpa OCR**: bentuk huruf presentasi PDF dinormalkan, ligatur lam-alif yang terbalik diperbaiki, tatwil dan tanda arah dibuang, dan teks yang tersimpan terbalik dapat dideteksi otomatis atau dibalik manual di dialog Buka buku. PDF hasil scan (gambar) tetap tidak bisa dibaca tanpa OCR.
- DOCX/ODT: judul (Heading) dipakai sebagai pembagi bab.
- Pembagian bab otomatis (Bab/Chapter/Bagian/Pasal/Kitab…), atau per ±6000 karakter.
- Pembacaan per kalimat dengan sorotan, bilah posisi, perkiraan sisa waktu.
- Kontrol: putar/jeda, kalimat sebelumnya/berikutnya, ulangi kalimat, bab sebelumnya/berikutnya.
- Pengaturan: pilihan suara & bahasa (Indonesia, Inggris, Arab), kecepatan, nada, volume, jeda antar kalimat, ukuran huruf, timer tidur, lanjut bab otomatis, tema gelap/terang.
- Terjemahan Arab disimpan per buku (tidak diterjemahkan ulang saat dibuka lagi); tombol **Ekspor** menyimpan teks Arab + terjemahan ke file .txt.
- Pustaka tersimpan di peramban (IndexedDB) dan **melanjutkan dari posisi terakhir**.
- Pintasan: `Spasi` putar/jeda, `←`/`→` kalimat, `R` ulangi.

## Suara natural
Di **Pengaturan suara → Mesin suara** pilih:
- **OpenAI** (model `gpt-4o-mini-tts`, suara alloy/nova/coral/dll.) atau layanan lain yang kompatibel lewat kolom *Alamat API*.
- **ElevenLabs** (`eleven_multilingual_v2`, isi Voice ID).

Isi kunci API sendiri; kunci hanya disimpan di peramban dan dikirim langsung ke penyedia (biaya ditagih penyedia). Tiga kalimat berikutnya diunduh lebih dulu agar pembacaan mulus. Mesin “Bawaan perangkat” tetap gratis dan offline.

## Mode Arab → Indonesia
Untuk buku berbahasa Arab (terdeteksi otomatis, atau tombol **Mode Arab**): teks dipotong di setiap titik, koma, titik dua, dan titik koma. Tiap potongan dibacakan dalam bahasa Arab asli, lalu diterjemahkan dan dibacakan dalam bahasa Indonesia. Teks Arab dan terjemahannya tampil berdampingan, dan terjemahan berikutnya disiapkan lebih dulu.

Penerjemah (Pengaturan suara): **MyMemory** (gratis, kuota harian terbatas), **Claude** (kunci Anthropic), atau **OpenAI**. Untuk kitab/teks keagamaan, pakai Claude atau OpenAI agar mutunya baik. Pilihan “Yang dibacakan”: Arab+terjemahan, Arab saja, atau terjemahan saja. Suara Arab bawaan perangkat harus terpasang (ar-SA); mesin suara natural otomatis mengenali Arab.

## Unduh audio (MP3)
Tombol **Unduh audio** membuat satu file MP3 untuk bab yang dibuka atau seluruh buku. Di mode Arab, isinya teks Arab lalu terjemahan Indonesia, sesuai pilihan “Yang dibacakan”. Fitur ini butuh mesin suara natural (OpenAI/ElevenLabs) dan kunci API, karena suara bawaan perangkat tidak bisa direkam ke file oleh peramban. Biaya ditagih penyedia per karakter; kecepatan file normal.

## Catatan
- Suara memakai Web Speech API bawaan perangkat. Kualitas dan ketersediaan suara bahasa Indonesia tergantung sistem (pasang suara id-ID di pengaturan sistem jika tidak muncul).
- PDF hasil scan (gambar) tidak bisa dibacakan tanpa OCR.
- PDF/EPUB memuat pustaka pdf.js/JSZip dari CDN, jadi butuh internet saat pertama kali membuka file jenis itu.

## Tahfidz in Brabo (Tahfidz Al-Qur'an 30 Juz) (`tahfidz.html`)
Aplikasi hafalan dengan tampilan mushaf Madinah 15 baris (604 halaman, 30 juz) bergaya Tarteel, tema gelap. Satu file, teks Qur'an tertanam (tanpa internet; hanya pengenalan suara yang butuh internet).

**Pembaca**: bilah atas (menu, penanda halaman, cari, pengaturan), mushaf bergaris dengan penanda ayat, bilah bawah (Kesalahan, mode & aksi, sembunyikan/tampilkan, halaman sebelumnya/berikutnya, mikrofon). Mode **Baca**, **Hafalan** (ayat tertutup, kata muncul saat dibaca benar dan berurutan), **Uji Acak**. Ketuk kata untuk mulai dari situ; geser untuk pindah halaman.

**Menu → Home**: tab **Dashboard** (progres penamatan/hafalan, waktu bersama, ayat dilafalkan, aktivitas terakhir + muat sesi, perolehan), **Target** (target harian menghafal/murojaah, arsip), **Menghafal** (progres per juz, tinjauan berjadwal 1/3/7/14/30/60 hari), **Aktivitas** (grafik waktu, statistik hari/pekan/bulan/tahun/seumur hidup, kesalahan tersering), **Cari** (nama surah, `2:255`, `hal 62`, `juz 30`, penanda).

**Pengaturan**: Melafalkan (ketelitian, lanjut otomatis, kotak ketik), Tampilan Mushaf, Penyembunyian Ayat (garis/kotak, kata pertama), Penyorotan, Tema, Peringatan Kesalahan (bunyi/getar), Bunyi sesi, Mode Pengujian, Penggunaan Data, Hapus Data.

Batasan: pengenal suara peramban (`ar-SA`) mengenali kata, bukan menilai tajwid/makhraj secara teknis; gunakan sebagai pendamping setoran, bukan pengganti guru. Data hafalan hanya tersimpan di perangkat. Nomor hizb belum ditampilkan.

### Pasang Tahfidz di iPhone / iPad
`tahfidz.html` adalah PWA terpisah dengan ikon dan nama sendiri (**Tahfidz**).
1. Terbitkan lewat GitHub Pages (merge ke `main`, workflow akan menerbitkan) atau seret folder ke <https://app.netlify.com/drop>; alamatnya harus **https**.
2. Buka `https://…/tahfidz.html` di **Safari** (iOS/iPadOS 16.4+).
3. **Bagikan** → **Tambahkan ke Layar Utama** → **Tambah**. Buka dari ikon: tampil layar penuh.
4. Pertama kali tekan 🎙️, izinkan **Mikrofon** dan **Pengenalan Ucapan** (Pengaturan iOS → Siri & Pencarian harus aktif). Teks halaman yang pernah dibuka tersimpan, jadi bisa dibuka lagi tanpa internet; pengenalan suara tetap butuh internet.

### Data teks Qur'an
`tahfidz.html` memuat teks Uthmani (6.236 ayat), nama surah Arab, dan pembagian baris mushaf Madinah langsung di dalam file, jadi tidak perlu internet untuk menampilkan ayat (hanya pengenalan suara yang perlu). Sumber: paket npm [`quran-json`](https://github.com/risan/quran-json) v3.1.2 oleh Risan Bagja, lisensi **CC BY-SA 4.0**; teks asli dari [The Noble Qur'an Encyclopedia](https://quranenc.com). Blok data di dalam file tetap berlisensi CC BY-SA 4.0 (wajib mencantumkan atribusi ini bila disebarkan). Pembagian 604 halaman mengikuti mushaf Madinah standar.

## Akun siswa (Supabase)
Aplikasi hanya bisa dipakai siswa yang NISN-nya ada di daftar sekolah. Lihat `supabase/PANDUAN.md` (setup server, impor Excel, pembaruan tiap tahun ajaran). Jangan pernah mengunggah data siswa ke repo ini.
