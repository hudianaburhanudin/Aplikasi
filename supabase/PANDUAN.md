# Panduan Admin — Tahfidz in Brabo (Supabase)

Aplikasi hanya bisa dipakai siswa yang **NISN-nya ada di daftar sekolah**. Daftar itu tersimpan di Supabase dan **tidak pernah dikirim ke aplikasi**; aplikasi hanya bertanya "cocok atau tidak".
**Jangan unggah data siswa ke GitHub** (repo ini publik).

## 1. Server (sudah terpasang)
Proyek Supabase sekolah sudah dibuat dan skemanya (`setup.sql`) sudah dijalankan. Tidak ada kata sandi: siswa mendaftar **sekali** di awal dengan nama lengkap, email, tempat dan tanggal lahir, serta NISN. Setelah itu aplikasi langsung membuka dashboard.
- Pendaftaran berhasil hanya jika **NISN + tanggal lahir cocok** dengan daftar sekolah dan statusnya `aktif`.
- **Satu NISN = satu perangkat.** Perangkat ditandai kunci rahasia acak yang tersimpan di aplikasi (di server hanya hash-nya).
- Salah tanggal lahir 10 kali dalam satu jam untuk satu NISN akan dikunci sementara.
- **Jangan pernah** membagikan *service_role key*. Kunci publik (anon) di aplikasi aman karena tabel tertutup dan hanya bisa dipakai lewat fungsi.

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
- Siswa **lulus MI dan tidak lanjut SMP**: ubah `status` menjadi `lulus` (atau `nonaktif`). Akses mereka tertutup saat aplikasi berikutnya terhubung ke internet; tanpa internet masih bisa dipakai paling lama 7 hari. (Atau ubah massal dengan SQL di bawah.)
- Siswa **naik kelas atau lanjut ke jenjang berikutnya di yayasan**: biarkan `aktif`, perbarui `jenjang` dan `kelas`.
- Siswa baru: tambahkan barisnya.
- SQL cepat menutup satu jenjang: `update siswa_terdaftar set status='lulus' where jenjang='MI' and kelas='6';`

## 4. Catatan privasi
Ini data pribadi anak. Sebaiknya sekolah meminta persetujuan wali murid, hanya mengumpulkan data yang perlu, dan membatasi siapa yang punya akses ke dashboard Supabase.

## 5. Memindahkan siswa ke perangkat baru (HP hilang, ganti HP, aplikasi dihapus)
Aplikasi di perangkat baru akan menolak dengan pesan "sudah terdaftar di perangkat lain". Admin menghapus ikatan perangkat lama di **SQL Editor**:

```sql
delete from public.perangkat where nisn = '0123456789';
```
Lalu siswa mendaftar ulang di perangkat baru; progres hafalannya otomatis ikut karena tersimpan per NISN. Daftar perangkat terdaftar: `select nisn, nama_lengkap, email, dibuat, terakhir_dibuka from public.perangkat order by terakhir_dibuka desc;`

## 6. Akses admin / guru (tanpa NISN)
Admin atau guru masuk lewat tautan **"Saya admin/guru (tanpa NISN)"** di layar pendaftaran, dengan **kode admin** rahasia. Di server hanya hash kodenya yang tersimpan.
- Satu kode bisa dipakai di beberapa perangkat (bawaan 3, kolom `maks_perangkat`). Perangkat tidak perlu terdaftar di daftar siswa.
- Progres hafalan admin hanya di perangkat itu (tidak disinkronkan ke server).

Membuat kode baru (pilih kode panjang dan acak, jangan dibagikan di grup):
```sql
insert into public.admin_akses (kode_hash, nama, maks_perangkat)
values (public._hash(upper(trim('KODE-RAHASIA-ANDA'))), 'Nama Admin', 3);
```
Mencabut akses (langsung berlaku saat aplikasi berikutnya tersambung internet):
```sql
update public.admin_akses set aktif = false where nama = 'Nama Admin';
```
Melepas satu perangkat admin: `delete from public.admin_perangkat where nama_lengkap = 'Pak Guru';`
Melihat perangkat admin: `select nama_lengkap, email, dibuat, terakhir_dibuka from public.admin_perangkat order by terakhir_dibuka desc;`

## 7. Panel Admin di dalam aplikasi
Masuk lewat "Saya admin/guru" memakai kode admin. Di menu samping muncul **Panel Admin**: cari siswa
(NISN/nama), filter jenjang, lihat ayat hafal/dibaca dan kata 7 hari terakhir, **reset perangkat**
(agar siswa bisa pindah HP; progres tetap), dan ubah status (aktif/lulus/nonaktif).
Bila fungsi belum ada di proyek Anda, jalankan ulang `supabase/setup.sql` (aman diulang).
