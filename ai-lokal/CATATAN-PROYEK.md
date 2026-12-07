# Catatan Proyek: AI Lokal

## Status
- v1: chat streaming, proyek, profil, artefak, lampiran teks/gambar, ubah/ulangi pesan, suara, tema.
- v1.1: baca PDF (pdf.js di `public/vendor/`), pencarian web via DuckDuckGo (`/search` di `server.js`).
- Diuji dengan Ollama tiruan; pencarian web langsung belum teruji di sandbox (jaringan dibatasi).

- v1.3: RAG proyek (chunk 900 karakter, embedding via /api/embed, indeks di IndexedDB, cosine top-6). Diuji dengan embedding tiruan; kualitas nyata bergantung model embedding.
- v1.4: Skill (store IndexedDB `skills`, DB v2), menu `/`, impor/ekspor SKILL.md, 2 skill contoh. Perbaikan: pesan asisten kosong tidak lagi ikut terkirim ke model.
- v1.5: Akses folder (`fs-tools.js`, endpoint `/fs/*`, loop tool-calling di klien maks 10 langkah, dialog persetujuan tulis). Diuji dengan Ollama tiruan + uji keamanan path/symlink; belum diuji dengan model sungguhan.
- v1.6: favorit, grup tanggal, obrolan sementara, tombol berpikir, sapaan, pintasan keyboard. Layout Claude asli belum dipelajari (tidak ada akses ke browser pengguna); minta tangkapan layar untuk penyesuaian.

## Keputusan
- Tanpa dependensi npm; server hanya menyajikan UI dan meneruskan /api/* ke Ollama.
- Data obrolan di IndexedDB browser; pengaturan di localStorage.
- Akses folder lewat server lokal (bukan File System Access API) agar jalan di semua browser; tanpa hapus, tanpa dotfile.
- Pencarian web opsional dan default mati demi privasi.

## Langkah berikutnya (usulan)
- Uji RAG dengan model embedding sungguhan (bge-m3 untuk teks Arab) dan tuning ukuran potongan.
- RAG untuk lampiran obrolan (saat ini hanya basis pengetahuan Proyek).
- OCR PDF scan, ekspor/impor semua obrolan, sinkronisasi antar perangkat.
