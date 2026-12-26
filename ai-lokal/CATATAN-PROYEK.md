# Catatan Proyek: Open Mind

## Status
- v1: chat streaming, proyek, profil, artefak, lampiran teks/gambar, ubah/ulangi pesan, suara, tema.
- v1.1: baca PDF (pdf.js di `public/vendor/`), pencarian web via DuckDuckGo (`/search` di `server.js`).
- Diuji dengan Ollama tiruan; pencarian web langsung belum teruji di sandbox (jaringan dibatasi).

- v1.3: RAG proyek (chunk 900 karakter, embedding via /api/embed, indeks di IndexedDB, cosine top-6). Diuji dengan embedding tiruan; kualitas nyata bergantung model embedding.
- v1.4: Skill (store IndexedDB `skills`, DB v2), menu `/`, impor/ekspor SKILL.md, 2 skill contoh. Perbaikan: pesan asisten kosong tidak lagi ikut terkirim ke model.
- v1.5: Akses folder (`fs-tools.js`, endpoint `/fs/*`, loop tool-calling di klien maks 10 langkah, dialog persetujuan tulis). Diuji dengan Ollama tiruan + uji keamanan path/symlink; belum diuji dengan model sungguhan.
- v1.6: favorit, grup tanggal, obrolan sementara, tombol berpikir, sapaan, pintasan keyboard. Layout Claude asli belum dipelajari (tidak ada akses ke browser pengguna); minta tangkapan layar untuk penyesuaian.
- v2.0: ganti nama jadi Open Mind (logo/warna sendiri); layout halaman (Proyek, detail proyek, Artefak, Terjadwal, Skill), menu profil, menu folder, Pengaturan dua kolom, riwayat navigasi. Layout mengacu pada tangkapan layar dari pengguna; tanpa aset/nama pihak lain. `public/views.js` baru.
- v2.1: panel sesi kanan (konteks = perkiraan chars/4, perubahan dihitung server dari diff baris saat write_file), menu judul obrolan, sidebar per proyek.
- v2.2: perbaikan sidebar (tutup di layar sempit: tombol, latar, Escape; status diingat di layar lebar) dan akses folder (alias argumen/path longgar dari model, path berkutip/escape Terminal, pesan galat macOS EPERM, folder kerja pulih setelah server restart, tombol “Tes akses folder”).

## Keputusan
- Tanpa dependensi npm; server hanya menyajikan UI dan meneruskan /api/* ke Ollama.
- Data obrolan di IndexedDB browser; pengaturan di localStorage.
- Akses folder lewat server lokal (bukan File System Access API) agar jalan di semua browser; tanpa hapus, tanpa dotfile.
- Pencarian web opsional dan default mati demi privasi.

## Langkah berikutnya (usulan)
- Uji RAG dengan model embedding sungguhan (bge-m3 untuk teks Arab) dan tuning ukuran potongan.
- RAG untuk lampiran obrolan (saat ini hanya basis pengetahuan Proyek).
- OCR PDF scan, ekspor/impor semua obrolan, sinkronisasi antar perangkat.

- Terjadwal: penjadwal di sisi klien (hanya saat browser terbuka). Opsi lanjut: penjadwal server + simpan hasil ke berkas.
- Belum ada: pemisahan Proyek Diarsipkan di sidebar, urutan manual proyek, ikon SVG untuk semua tombol.

## v2.3 — Server lama masih berjalan
- Gejala: banner "Akses folder tidak tersedia: HTTP 404" + Terminal `EADDRINUSE` = server versi lama masih memakai port 3000.
- Server: endpoint `/version`, pesan jelas saat port terpakai. Klien: banner bila server tidak punya `/version` / `/fs/*`.
- `install-mac.sh`: menghentikan `server.js` lama di port itu, atau memakai port bebas berikutnya.
- Setelah `git pull`, selalu hentikan server lama: `lsof -ti tcp:3000 | xargs kill` lalu `npm start`.

## v2.4 — Jalan tanpa Terminal
- `install-mac.sh` memasang LaunchAgent `com.openmind.server` (otomatis jalan saat login, restart sendiri bila mati; log `~/Library/Logs/open-mind.log`) dan ikon `~/Applications/Open Mind.app` yang memastikan Ollama + server hidup lalu membuka browser.
- Hentikan: `launchctl bootout gui/$(id -u)/com.openmind.server`. Perbarui: jalankan ulang `install-mac.sh`.

## v2.5 — Pembuat dokumen (Word / Excel / PowerPoint / PDF)
- `public/docs.js`: tanpa pustaka (ZIP + OOXML buatan sendiri; PDF Helvetica). Model menulis Markdown di blok kode ```docx / ```xlsx / ```pptx / ```pdf (+ nama berkas), aplikasi mengubahnya jadi berkas dengan tombol unduh.
  - docx/pdf: judul, paragraf (**tebal**, *miring*), daftar, tabel. xlsx: tabel Markdown, `##` = sheet baru, rumus `=...` didukung. pptx: slide dipisah `---`.
- Bila folder kerja aktif, dokumen otomatis disimpan di folder itu (`POST /fs/save`; hanya .docx/.xlsx/.pptx/.pdf, cek isi berkas, path aman, berkas lama dicadangkan di `.ai-lokal-backup/`).
- Batasan: PDF hanya huruf Latin (teks Arab/non-Latin jadi "?"); pakai Word untuk teks Arab. Diuji dengan python-docx, openpyxl, python-pptx, dan LibreOffice.

## v2.6 — Ikon buatan sendiri
- Semua emoji dan simbol keyboard (⚡ 📁 🎤 ✕ ▾ dst.) diganti set ikon SVG khusus di `public/icons.js` (garis 1.7px, ujung membulat, 24×24, mengikuti warna teks sehingga ikut tema gelap/terang).
- Pakai `ic('nama', ukuran)` di JS, `I.nama`, atau `<i data-ic="nama" data-s="16"></i>` di HTML. Ikon baru cukup ditambah ke `ICONP`.

## v2.7 — Folder per proyek, Pesan instan, sidebar
- Folder kerja kini milik PROYEK (`project.folder`, `project.folderOff`). `applyProjectFolder()` dipanggil tiap pindah tampilan/proyek: pindah proyek → folder ikut berganti; obrolan di luar proyek → tanpa folder. Memilih folder hanya bisa di dalam proyek. Penyimpanan dokumen dan tool folder memakai folder yang terkunci saat pesan dikirim (`genRoot`), jadi pindah proyek di tengah jawaban tidak salah folder.
- Tombol "Pesan instan" (header): obrolan baru di luar proyek tanpa folder, tampil bila sedang di halaman proyek/halaman lain atau obrolan milik proyek.
- Sidebar: Proyek dipindah ke bagian bawah (setelah obrolan per tanggal).
- Perbaikan: kotak pesan hilang saat berpindah dari satu halaman proyek ke proyek lain.

## v2.8 — Cek versi
- Berkas halaman dikirim dengan `Cache-Control: no-cache`; `install-mac.sh` memakai `fetch + reset --hard` (tidak gagal diam-diam bila riwayat lokal berbeda).
- Tampilan membandingkan versinya (`APP_VERSION`) dengan `/version` server: bila beda, banner meminta server dimulai ulang. Versi juga tampil di menu profil → "Tentang Open Mind".

## v2.9
- Tombol "Pesan instan" selalu tampil di header (di obrolan kosong tanpa proyek ia hanya memfokuskan kolom ketik).

## v3.0 — Terjemah Kitab
- Menu samping "Terjemah kitab" (`public/kitab.js`): tempel teks Arab atau ambil dari .docx/.pdf berteks/.txt → dipecah per alinea (judul bab/subjudul/alinea/catatan kaki terdeteksi; `#`/`##` dan "(١)" juga dikenali).
- Tiap alinea diproses model: ARAB berharakat penuh + TERJEMAH Indonesia + CATATAN (bacaan meragukan). Prompt memuat aturan: ayat ﴿ ﴾ + rujukan, hadis « », syair (… dan ◆), honorifik (ﷺ, radhiyallahu 'anhu, dst.), istilah ikut glosarium, jangan menambah/membuang isi, jangan menebak diam-diam.
- Pengaman: format keluaran salah → diulang sekali; kerangka huruf Arab hasil dibandingkan dengan sumber (Levenshtein): menyimpang >12% → harakat dibuang dan ditandai; 2,5–12% → dicatat. Alinea >1400 karakter dipecah per kalimat. Alinea sebelumnya dikirim sebagai konteks konsistensi.
- Glosarium bawaan per bidang (fikih, hadis, tafsir, nahwu-sharaf, akidah, tasawuf, sirah) + glosarium pengguna (tersimpan).
- Hasil tersimpan di IndexedDB (store `works`, DB v4) sehingga bisa dilanjutkan; teks Arab/terjemah bisa disunting, per alinea bisa "Ulangi".
- Keluaran Word B5 (`DOCS.kitab`): 9979×14173 twips, margin L1247 R1021 T/B1134, mirrorMargins, footer nomor halaman Georgia 9; Arab Amiri tebal 12 (RTL, spasi 1,6), terjemah Georgia 10 (spasi 1,25), h1 16 + halaman baru, h2 13, catatan kaki Arab 9 tanpa terjemah. Bisa diunduh atau disimpan ke folder proyek (+ `catatan-cek.md`).
- Belum: daftar isi bernomor, angka Arab-Indic untuk nomor halaman, seksi romawi, OCR untuk PDF scan.

## v3.1 — Terjemah Kitab tampil seperti obrolan
- Setelah dimulai, halaman berupa percakapan: pesan pengguna (ringkasan permintaan) + pesan asisten berisi progres (bar + "n/total · %") dan laporan ringkas. Isi terjemahan TIDAK ditampilkan selama proses.
- Kendala (model berhenti, format gagal, harakat tidak diterapkan, bacaan meragukan) dirangkum di "Laporan": 5 catatan pertama tampil, sisanya dilipat; kendala yang menghentikan proses disimpan di `work.lastError` dan ada tombol Lanjutkan.
- "Tinjau dan sunting hasil" (dilipat, dibuat saat dibuka) untuk menyunting Arab/terjemah dan Ulangi per alinea.

## v3.2 — Perpustakaan (rujukan dari kitab & buku di komputer)
- Bukan melatih ulang model: berkas pengguna diindeks lalu potongan yang relevan disisipkan sebagai rujukan (RAG) di obrolan dan Terjemah Kitab. Sumber (nama berkas, halaman PDF) ditampilkan; prompt melarang mengarang kutipan/halaman.
- Server: `/fs/lib/list` (POST) dan `/fs/lib/file` (GET biner), hanya-baca; folder harus di dalam home (bukan home), tanpa berkas tersembunyi/symlink, ekstensi pdf/docx/txt/md/html, ≤200 MB, ≤20000 berkas. Galat dikirim sebagai JSON `{ok:false}`.
- Klien (`public/library.js`): ekstraksi teks di browser (pdf.js, DOCX, teks utf-8 / windows-1256), pemotongan ±1000 kata, indeks di IndexedDB (`libdocs`, `libchunks`, DB v5), pemindaian inkremental (ukuran+mtime). Pencarian hibrida: BM25 dengan normalisasi Arab (harakat, alif/ya/waw, awalan ال) + embedding `bge-m3` (cadangan: `nomic-embed-text`; tanpa model → kata kunci saja).
- Pengaktifan: menu Perpustakaan (tambah folder, indeks, uji cari), chip/menu "+" di obrolan, kotak centang di Terjemah Kitab (`useLib`).
- Perbaikan: model embedding tidak lagi muncul di pilihan model obrolan. Installer menarik `bge-m3`.
- Belum: OCR PDF scan; indeks berjalan di browser selama halaman terbuka.

## v3.3 — Indeks Perpustakaan dipadatkan (hemat memori)
- Format simpan baru (`fmt:2`): teks digzip per berkas (dibuka hanya untuk hasil teratas), vektor int8 + skala (¼ float32), kata kunci berupa hash 32-bit terurut + tf 1 byte. Potongan 1400 karakter (tumpang tindih 100) → ±30% lebih sedikit potongan.
- Pencarian membaca berkas satu per satu dari IndexedDB (tanpa cache global), jadi RAM hanya sebesar satu berkas. Uji 6000 potongan×1024 dim: 46,8 MB → 11,9 MB, cari 126 ms.
- Indeks format lama otomatis ditandai "menunggu" dan diindeks ulang. Halaman menampilkan ukuran indeks per folder; `navigator.storage.persist()` diminta agar tidak dihapus browser.

## v3.4 — Indeks seluruh Maktabah
- Satu folder induk (mis. Maktabah) dipindai rekursif (kedalaman 10, 20000 berkas). Indeks yang belum selesai dilanjutkan otomatis 3 detik setelah aplikasi dibuka (banner info); estimasi sisa waktu tampil di halaman Perpustakaan.
- Server melaporkan berkas format belum didukung (.doc .epub .rtf .odt .djvu .chm .mobi .bok .shamela) per folder; ditampilkan sebagai catatan di kartu folder.
- Batas praktis: pencarian ~126 ms per 6000 potongan (linear); ratusan ribu potongan masih terasa wajar (beberapa detik), jutaan lambat. Waktu indeks didominasi embedding bge-m3.

## v3.5 — OCR PDF hasil scan
- `public/ocr.js` + `public/vendor/tess/` (Tesseract.js 7, core SIMD-LSTM, data `best_int` ara & ind, Apache-2.0). Semua lokal. Perlu browser dengan WASM SIMD (Safari ≥16.4).
- Halaman dirender selebar 1500 px; PSM 3, bila keyakinan <60 dicoba PSM 6; keyakinan <35 dibuang. 2 pekerja CPU, dilepas 20 detik setelah selesai.
- Pilihan data diuji (teks render Amiri, bukan scan asli): `best_int` CER 1–3% tanpa harakat dan 10–25% berharakat (harakat diabaikan). `tessdata_fast` tidak stabil di sebagian resolusi; `tessdata_best` (float) membuat core LSTM abort.
- Perpustakaan: PDF tanpa teks berstatus `scan`; OCR hanya bila sakelar aktif, dikerjakan setelah semua berkas berteks. Hasil per halaman disimpan di store `ocr` (DB v6), dapat dilanjutkan. Rujukan ditandai "(OCR)" dan model diminta tidak mengutip persis.
- Perbaikan: penanda `[Halaman N]` dulu dihitung sebagai teks sehingga PDF scan gagal dengan galat; `sw.js` dulu meng-cache isi `/fs/` (menyalin seluruh kitab), kini dikecualikan dan cache lama dihapus.
- Belum: PDF campuran (sebagian halaman scan) hanya dibaca halaman yang berteks.

## v3.6 — OCR disempurnakan dan diperkecil
- Akar masalah OCR Arab di Tesseract adalah pemotongan baris, bukan pengenalan huruf. `public/ocr-prep.js` (Web Worker, tanpa pustaka): ambang lokal → komponen terhubung → pelurusan ±5° → buang bingkai/garis/noda → pisah catatan pinggir dan dua kolom → baris lewat garis dasar tulisan (titik/harakat ikut huruf terdekat) → pangkas atas-bawah rapat → Tesseract PSM 13 per baris → alinea.
- Pangkasan rapat paling berpengaruh (pengenal menskalakan tinggi gambar): harakat 11,5% → 5% huruf salah. Yang dicoba dan DITOLAK karena memperburuk: menghapus harakat dari gambar, menambah tepi, menggandakan resolusi, pembacaan ulang berdasar keyakinan (manfaat kecil, waktu 2×).
- Uji (OpenITI OCR_GS_Data, scan kitab asli, CC BY-NC-SA: hanya untuk uji, tidak disertakan; halaman dirakit dari baris asli, baris yang tidak dipakai menyetel): lurus 14,8% → 4,7%; miring 1,9° + kotor 12,9% → 6,0%; kata utuh benar ±73% → ±85%.
- Mesin: data `tessdata_fast` + wasm terpisah, disimpan .gz (server mengirim `content-encoding: gzip` untuk `/vendor/*`): 6,8 MB → 2,5 MB.
- PDF campuran: halaman kosong/berlapisan teks rusak (`pageBad`) di-OCR, sisanya memakai teks asli (`d.part`). Hasil OCR lama (`d.ocr !== OCR_VER`) dibaca ulang otomatis. Store `ocr` di-gzip setelah selesai.
- Belum: tulisan tangan, halaman melengkung parah, diwan yang seluruh halamannya syair dua lajur bisa terbaca per kolom.

## v3.7 — Ekspor/impor indeks Perpustakaan
- `public/library-io.js`: berkas `.omlib` = "OMLIB1\n" + rekaman per kitab (JSON + larik biner: teks gzip, vektor int8, kata kunci, hasil OCR). Ditulis/dibaca per kitab. Uji: 30.000 potongan = 70 MB, ±1 detik sekali jalan.
- Impor: panjang larik divalidasi; kitab yang sudah terindeks di komputer ini didahulukan; berkas terpotong tetap memasukkan bagian yang utuh.
- Hubungkan folder (`libConnect`): cocokkan path relatif (NFC) + ukuran berkas, bukan waktu ubah. Otomatis bila letaknya sama di dalam home (`/home/x/Maktabah` → `/Users/y/Maktabah`), selain itu lewat tombol. Akar yang belum terhubung (`om-lib-frozen`) bisa dicari tetapi tidak dipindai/diindeks.
- Pengaman baru di `libScan`: folder yang tiba-tiba kosong (disk belum terpasang) tidak lagi menghapus indeks.
