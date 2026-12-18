# Kitab Berharakat + Terjemah

Baca PDF kitab → salin teks Arab berharakat penuh (nahwu & shorof) → terjemah Indonesia per alinea.

## Memakai
1. Terbitkan folder ini (GitHub Pages/Netlify) atau jalankan `python3 -m http.server` lalu buka `/kitab/`.
2. Isi kunci API Anthropic (tersimpan hanya di perangkat), pilih model.
3. Pilih PDF, atur halaman awal/akhir dan jumlah halaman per segmen (bawaan 4).
4. Tekan **Proses otomatis sampai selesai**. Aplikasi jalan sendiri: mengulang bila gagal/kena batas laju, menyambung kalimat terputus antar segmen, menyimpan tiap segmen. Jika berhenti, buka lagi dan tekan lagi: lanjut dari halaman terakhir.
5. Bagian "Perlu dicek dengan kitab" memuat bacaan yang diragukan. Teks bisa disunting langsung.
6. **Unduh Word (.doc)** atau **Cetak** (ukuran B5, Arab 12 pt, terjemah 10 pt).

Aturan gaya (harakat, ayat ﴿ ﴾, hadis « », syair, terjemah) ada di panel "Gaya & aturan" dan bisa disesuaikan.
Setiap halaman PDF dikirim sebagai gambar ke API Anthropic, sehingga PDF hasil scan juga terbaca.
