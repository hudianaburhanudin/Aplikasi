# Catatan Proyek: AI Lokal

## Status
- v1: chat streaming, proyek, profil, artefak, lampiran teks/gambar, ubah/ulangi pesan, suara, tema.
- v1.1: baca PDF (pdf.js di `public/vendor/`), pencarian web via DuckDuckGo (`/search` di `server.js`).
- Diuji dengan Ollama tiruan; pencarian web langsung belum teruji di sandbox (jaringan dibatasi).

## Keputusan
- Tanpa dependensi npm; server hanya menyajikan UI dan meneruskan /api/* ke Ollama.
- Data obrolan di IndexedDB browser; pengaturan di localStorage.
- Pencarian web opsional dan default mati demi privasi.

## Langkah berikutnya (usulan)
- RAG untuk kitab/dokumen besar (embedding via `nomic-embed-text` + indeks lokal).
- OCR PDF scan, ekspor/impor semua obrolan, sinkronisasi antar perangkat.
