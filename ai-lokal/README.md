# Open Mind

Asisten AI ala Claude yang berjalan 100% di komputer Anda, memakai [Ollama](https://ollama.com). Tanpa langganan, tanpa internet saat dipakai, tanpa dependensi npm.

## Menjalankan

```bash
# 1. Pasang Ollama (ollama.com), lalu unduh model:
ollama pull qwen3:8b        # model umum yang bagus; untuk gambar: llava / gemma3 / qwen2.5vl
ollama pull nomic-embed-text  # untuk pencarian dokumen (RAG); teks Arab/campuran: bge-m3

# 2. Jalankan aplikasi (butuh Node 18+)
cd ai-lokal && npm start   # Open Mind    # buka http://127.0.0.1:3000
```

Variabel opsional: `PORT`, `HOST` (mis. `0.0.0.0` agar bisa diakses dari HP di jaringan yang sama), `OLLAMA_HOST`.

## Fitur

| Fitur ala Claude Pro | Di sini |
|---|---|
| Chat streaming, riwayat, cari obrolan | ✅ tersimpan di browser (IndexedDB) |
| Ganti model kapan saja | ✅ + unduh model dari Pengaturan |
| Proyek (instruksi + basis pengetahuan berkas) | ✅ berkas besar (>12 rb karakter) otomatis diindeks (RAG), hanya bagian relevan yang dikirim + sumbernya |
| Profil/preferensi (mirip memori) | ✅ Pengaturan |
| Artefak (pratinjau HTML/SVG, unduh) | ✅ tombol “Pratinjau” pada blok kode |
| Lampiran PDF, berkas teks & gambar (model visi) | ✅ klik 📎, seret, atau tempel (PDF dibaca lokal via pdf.js) |
| Pencarian web dengan sumber [1], [2] | ✅ tombol 🌐 Web (opsional, default mati) |
| Proses berpikir (model reasoning) | ✅ |
| Ubah pesan, ulangi jawaban, stop, salin, ekspor .md | ✅ |
| Skill tersimpan (instruksi reusable) | ✅ buat/edit/hapus, panggil dengan `/nama-skill`, bisa “selalu aktif”, impor/ekspor format `.SKILL.md`, atau “Jadikan skill” dari pesan Anda |
| Akses folder lokal (baca, cari, tulis berkas) | ✅ tombol 📁 Folder; penulisan selalu minta persetujuan, tanpa fitur hapus, cadangan otomatis saat menimpa |
| Favorit ★, riwayat dikelompokkan per tanggal, obrolan sementara 👻, mode berpikir 🧠, sapaan beranda, pintasan Ctrl/Cmd+K (cari) dan Ctrl/Cmd+Shift+O (obrolan baru) | ✅ |
| Halaman Proyek (kartu, sematkan, arsip, cari, urutkan) dan halaman detail proyek (instruksi, konteks, folder, obrolan terbaru) | ✅ |
| Artefak (galeri pratinjau), Terjadwal (tugas harian/mingguan/sekali), Skill sebagai halaman | ✅ |
| Sidebar “Disematkan” bertingkat, tombol ‹ › riwayat navigasi, menu profil, Pengaturan dua kolom (akun, tampilan, personalisasi, kemampuan, model, data & penggunaan) | ✅ |
| Folder kerja per proyek/obrolan lewat menu di bawah kotak pesan | ✅ |
| Panel sesi di kanan (Lingkungan, Konteks, Konektor, Output, Perubahan +/−), judul obrolan dengan menu ▾, sidebar dikelompokkan per proyek | ✅ |
| Gaya jawaban (ringkas, penjelas, formal, santai) | ✅ pilihan di kotak pesan |
| Judul obrolan otomatis, ganti nama (klik dua kali) | ✅ |
| Jalankan kode JavaScript dari jawaban (sandbox) | ✅ tombol “Jalankan” |
| Dipasang sebagai aplikasi (PWA) | ✅ menu browser → Install |
| Input suara (id-ID), tema gelap | ✅ |
| Ekspor/impor indeks Perpustakaan antar komputer (`.omlib`) | ✅ tombol Ekspor dan Impor di menu Perpustakaan; tanpa mengindeks atau OCR ulang |
| OCR PDF hasil scan (Arab, Indonesia), sepenuhnya lokal | ✅ sakelar di menu Perpustakaan; juga untuk lampiran (40 hal.) dan sumber Terjemah Kitab (100 hal.) |
| Perpustakaan: indeks kitab/buku (pdf berteks, docx, txt, md, html) dari folder komputer sebagai rujukan di obrolan & Terjemah Kitab (bukan melatih ulang model; pakai `ollama pull bge-m3`) | ✅ menu Perpustakaan |

## Batasan jujur

Kualitas jawaban bergantung pada model lokal dan RAM/GPU Anda; model 7–14B belum menyamai Claude. Belum ada: eksekusi kode/analisis data, dan sinkronisasi antar perangkat.

**Privasi pencarian web:** saat tombol 🌐 Web aktif, teks pertanyaan Anda dikirim ke DuckDuckGo dan beberapa halaman hasil diunduh oleh server lokal. Matikan tombol itu untuk pemakaian sepenuhnya offline.

## Akses folder: cara kerja & keamanan

Klik **📁 Folder**, pilih satu folder di dalam home Anda (atau ketik path di Pengaturan). Model lalu bisa memakai tool `list_files`, `read_file`, `search_files`, dan `write_file` pada folder itu saja. Butuh model yang mendukung tool (mis. `qwen3`, `llama3.1`+, `mistral-nemo`).

- Hanya di dalam folder kerja; symlink yang mengarah keluar ditolak.
- Berkas/folder tersembunyi (diawali titik: `.git`, `.ssh`, `.env`) tidak bisa dibaca atau ditulis. Folder root dan home tidak boleh dipilih.
- Setiap penulisan menampilkan pratinjau dan harus Anda setujui. Berkas yang ditimpa dicadangkan di `.ai-lokal-backup/`.
- Tidak ada tool hapus.
- Hanya aktif jika server terikat ke `127.0.0.1` (default). Jika memakai `HOST=0.0.0.0`, akses folder dinonaktifkan. Permintaan ke `/fs/*` juga wajib berasal dari halaman aplikasi ini sendiri.

## Tugas terjadwal

Tugas dijalankan saat Open Mind terbuka di browser (diperiksa tiap 20 detik) dan hanya ketika Anda tidak sedang mengetik atau menunggu jawaban. Tugas yang terlewat saat aplikasi tertutup dijalankan sekali begitu Anda membukanya lagi (maks. 36 jam ke belakang). Jika perlu berjalan saat browser tertutup, itu butuh penjadwal di sisi server (belum ada).
