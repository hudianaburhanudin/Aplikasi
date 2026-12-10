# Panduan Admin — Tahfidz in Brabo (Supabase)

Aplikasi hanya bisa dipakai siswa yang **NISN-nya ada di daftar sekolah**. Daftar itu tersimpan di Supabase dan **tidak pernah dikirim ke aplikasi**; aplikasi hanya bertanya "cocok atau tidak".
**Jangan unggah data siswa ke GitHub** (repo ini publik).

## 1. Buat proyek Supabase (sekali saja)
1. Daftar di https://supabase.com lalu **New project** (pilih region terdekat, mis. Singapore). Simpan *Database password* di tempat aman.
2. **SQL Editor → New query**, tempel isi `supabase/setup.sql`, klik **Run**.
3. **Authentication → Providers → Email**: pastikan aktif. Disarankan matikan **Confirm email** agar siswa kecil tidak bingung (keamanan tetap dijaga oleh NISN + tanggal lahir). Kalau dibiarkan menyala, siswa harus membuka email konfirmasi dulu.
4. **Project Settings → API**: salin **Project URL** dan **anon public key**. Kirim keduanya ke pengembang untuk dipasang di aplikasi.
   - **Jangan pernah** membagikan *service_role key*. Anon key memang boleh publik; datanya dilindungi aturan keamanan (RLS) dari `setup.sql`.

## 2. Mengisi daftar siswa dari Excel
Siapkan Excel dengan kolom (persis seperti `supabase/siswa_template.csv`):

| nisn | nama | tanggal_lahir | jenjang | kelas | status |
|---|---|---|---|---|---|
| 0123456789 | NAMA SISWA | 2012-05-17 | MI | 5 | aktif |

- **nisn**: 10 digit, format **Teks** (agar angka 0 di depan tidak hilang).
- **tanggal_lahir**: format `TAHUN-BULAN-TANGGAL` (2012-05-17).
- **jenjang**: RA, MI, SMP, atau SMK. **status**: `aktif`, `lulus`, atau `nonaktif`.
- Simpan sebagai **CSV (UTF-8)**.

Impor: **Table Editor → siswa_terdaftar → Insert → Import data from CSV**.
Impor hanya **menambah** baris baru (NISN yang sudah ada akan ditolak sebagai duplikat). Untuk mengubah siswa yang sudah ada, edit barisnya langsung di Table Editor atau pakai SQL.

## 3. Setiap tahun ajaran
- Siswa **lulus MI dan tidak lanjut SMP**: ubah `status` menjadi `lulus` (atau `nonaktif`). Akses mereka tertutup saat aplikasi berikutnya terhubung ke internet; tanpa internet masih bisa dipakai paling lama 7 hari.
- Siswa **naik kelas atau lanjut ke jenjang berikutnya di yayasan**: biarkan `aktif`, perbarui `jenjang` dan `kelas`.
- Siswa baru: tambahkan barisnya.
- SQL cepat menutup satu jenjang: `update siswa_terdaftar set status='lulus' where jenjang='MI' and kelas='6';`

## 4. Catatan privasi
Ini data pribadi anak. Sebaiknya sekolah meminta persetujuan wali murid, hanya mengumpulkan data yang perlu, dan membatasi siapa yang punya akses ke dashboard Supabase.
