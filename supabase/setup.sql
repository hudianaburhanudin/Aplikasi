-- Tahfidz in Brabo — skema Supabase (tanpa kata sandi; satu NISN = satu perangkat).
-- Jalankan SELURUH berkas ini di Supabase → SQL Editor → New query → Run. Aman dijalankan ulang.

-- 1) Daftar siswa yang boleh memakai aplikasi (diisi admin dari Excel/CSV).
create table if not exists public.siswa_terdaftar (
  nisn           text primary key check (nisn ~ '^[0-9]{10}$'),
  nama           text not null,
  tanggal_lahir  date not null,
  jenjang        text,                 -- RA / MI / SMP / SMK
  kelas          text,
  status         text not null default 'aktif' check (status in ('aktif','lulus','nonaktif')),
  diperbarui     timestamptz not null default now()
);

-- 2) Perangkat yang terikat pada satu NISN. Yang disimpan hanya hash kunci rahasia perangkat.
create table if not exists public.perangkat (
  nisn            text primary key references public.siswa_terdaftar(nisn) on update cascade on delete cascade,
  kunci_hash      text not null,
  nama_lengkap    text,
  email           text,
  tempat_lahir    text,
  dibuat          timestamptz not null default now(),
  terakhir_dibuka timestamptz not null default now()
);

-- 3) Progres hafalan per NISN.
create table if not exists public.progres (
  nisn        text primary key references public.siswa_terdaftar(nisn) on update cascade on delete cascade,
  data        jsonb not null,
  diperbarui  timestamptz not null default now()
);

-- 4) Pembatas percobaan salah tanggal lahir (10x per jam per NISN).
create table if not exists public.percobaan (
  nisn    text primary key references public.siswa_terdaftar(nisn) on delete cascade,
  jumlah  int not null default 0,
  sejak   timestamptz not null default now()
);

-- Semua tabel tertutup untuk aplikasi; akses hanya lewat fungsi di bawah.
alter table public.siswa_terdaftar enable row level security;
alter table public.perangkat       enable row level security;
alter table public.progres         enable row level security;
alter table public.percobaan       enable row level security;
revoke all on public.siswa_terdaftar, public.perangkat, public.progres, public.percobaan from anon, authenticated;

create or replace function public._hash(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select encode(sha256(convert_to(coalesce(p,''), 'UTF8')), 'hex');
$$;
revoke all on function public._hash(text) from public, anon, authenticated;

-- 5) Mendaftarkan perangkat (sekali, di awal pemakaian).
create or replace function public.daftar_perangkat(
  p_nisn text, p_tgl date, p_nama text, p_email text, p_tempat text, p_kunci text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_nisn text := regexp_replace(coalesce(p_nisn,''), '\D', '', 'g');
  s record; c record;
begin
  if length(v_nisn) <> 10 or length(coalesce(p_kunci,'')) < 32 then
    return jsonb_build_object('ok', false, 'alasan', 'tidak_cocok'); end if;
  select * into s from public.siswa_terdaftar where nisn = v_nisn;
  if s.nisn is null then return jsonb_build_object('ok', false, 'alasan', 'tidak_cocok'); end if;

  select * into c from public.percobaan where nisn = v_nisn;
  if c.nisn is not null and c.sejak > now() - interval '1 hour' and c.jumlah >= 10 then
    return jsonb_build_object('ok', false, 'alasan', 'terlalu_banyak'); end if;

  if s.tanggal_lahir is distinct from p_tgl then
    insert into public.percobaan (nisn, jumlah, sejak) values (v_nisn, 1, now())
    on conflict (nisn) do update set
      jumlah = case when public.percobaan.sejak > now() - interval '1 hour' then public.percobaan.jumlah + 1 else 1 end,
      sejak  = case when public.percobaan.sejak > now() - interval '1 hour' then public.percobaan.sejak else now() end;
    return jsonb_build_object('ok', false, 'alasan', 'tidak_cocok');
  end if;
  if s.status <> 'aktif' then return jsonb_build_object('ok', false, 'alasan', 'tidak_aktif'); end if;

  if exists (select 1 from public.perangkat where nisn = v_nisn) then
    if exists (select 1 from public.perangkat where nisn = v_nisn and kunci_hash = public._hash(p_kunci)) then
      return jsonb_build_object('ok', true, 'nama', (select nama_lengkap from public.perangkat where nisn = v_nisn),
                                'jenjang', s.jenjang, 'kelas', s.kelas);
    end if;
    return jsonb_build_object('ok', false, 'alasan', 'perangkat_lain');
  end if;

  insert into public.perangkat (nisn, kunci_hash, nama_lengkap, email, tempat_lahir)
  values (v_nisn, public._hash(p_kunci), nullif(trim(p_nama),''), nullif(trim(p_email),''), nullif(trim(p_tempat),''));
  delete from public.percobaan where nisn = v_nisn;
  return jsonb_build_object('ok', true, 'nama', coalesce(nullif(trim(p_nama),''), s.nama), 'jenjang', s.jenjang, 'kelas', s.kelas);
end $$;

-- 6) Dipanggil setiap aplikasi dibuka: perangkat dikenal dan siswa masih aktif?
create or replace function public.status_perangkat(p_nisn text, p_kunci text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare s record; d record;
begin
  select * into d from public.perangkat where nisn = p_nisn and kunci_hash = public._hash(p_kunci);
  if d.nisn is null then return jsonb_build_object('ok', false, 'alasan', 'perangkat_tidak_dikenal'); end if;
  select * into s from public.siswa_terdaftar where nisn = d.nisn;
  if s.nisn is null or s.status <> 'aktif' then return jsonb_build_object('ok', false, 'alasan', 'tidak_aktif'); end if;
  update public.perangkat set terakhir_dibuka = now() where nisn = d.nisn;
  return jsonb_build_object('ok', true, 'nama', coalesce(d.nama_lengkap, s.nama), 'jenjang', s.jenjang, 'kelas', s.kelas);
end $$;

-- 7) Progres hafalan.
create or replace function public.ambil_progres(p_nisn text, p_kunci text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (public.status_perangkat(p_nisn, p_kunci)->>'ok')::boolean then
    return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'data', (select data from public.progres where nisn = p_nisn));
end $$;

create or replace function public.simpan_progres(p_nisn text, p_kunci text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (public.status_perangkat(p_nisn, p_kunci)->>'ok')::boolean then
    return jsonb_build_object('ok', false); end if;
  if p_data is null or octet_length(p_data::text) > 1500000 then
    return jsonb_build_object('ok', false, 'alasan', 'terlalu_besar'); end if;
  insert into public.progres (nisn, data, diperbarui) values (p_nisn, p_data, now())
  on conflict (nisn) do update set data = excluded.data, diperbarui = now();
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.daftar_perangkat(text, date, text, text, text, text) from public;
revoke all on function public.status_perangkat(text, text) from public;
revoke all on function public.ambil_progres(text, text) from public;
revoke all on function public.simpan_progres(text, text, jsonb) from public;
grant execute on function public.daftar_perangkat(text, date, text, text, text, text) to anon, authenticated;
grant execute on function public.status_perangkat(text, text) to anon, authenticated;
grant execute on function public.ambil_progres(text, text) to anon, authenticated;
grant execute on function public.simpan_progres(text, text, jsonb) to anon, authenticated;

-- 8) Akses admin/guru tanpa NISN: memakai kode admin rahasia (yang disimpan hanya hash-nya).
create table if not exists public.admin_akses (
  kode_hash       text primary key,
  nama            text not null,
  aktif           boolean not null default true,
  maks_perangkat  int not null default 3,
  dibuat          timestamptz not null default now()
);
create table if not exists public.admin_perangkat (
  kunci_hash      text primary key,
  kode_hash       text not null references public.admin_akses(kode_hash) on update cascade on delete cascade,
  nama_lengkap    text,
  email           text,
  dibuat          timestamptz not null default now(),
  terakhir_dibuka timestamptz not null default now()
);
alter table public.admin_akses enable row level security;
alter table public.admin_perangkat enable row level security;
revoke all on public.admin_akses, public.admin_perangkat from anon, authenticated;

create or replace function public.daftar_admin(p_kode text, p_nama text, p_email text, p_kunci text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare a record; h text := public._hash(upper(trim(coalesce(p_kode,''))));
begin
  if length(coalesce(p_kunci,'')) < 32 then return jsonb_build_object('ok', false, 'alasan', 'kode_salah'); end if;
  select * into a from public.admin_akses where kode_hash = h;
  if a.kode_hash is null then return jsonb_build_object('ok', false, 'alasan', 'kode_salah'); end if;
  if not a.aktif then return jsonb_build_object('ok', false, 'alasan', 'admin_nonaktif'); end if;
  if exists (select 1 from public.admin_perangkat where kunci_hash = public._hash(p_kunci) and kode_hash = h) then
    return jsonb_build_object('ok', true, 'nama', coalesce((select nama_lengkap from public.admin_perangkat where kunci_hash = public._hash(p_kunci)), a.nama));
  end if;
  if (select count(*) from public.admin_perangkat where kode_hash = h) >= a.maks_perangkat then
    return jsonb_build_object('ok', false, 'alasan', 'batas_perangkat'); end if;
  insert into public.admin_perangkat (kunci_hash, kode_hash, nama_lengkap, email)
  values (public._hash(p_kunci), h, nullif(trim(p_nama),''), nullif(trim(p_email),''));
  return jsonb_build_object('ok', true, 'nama', coalesce(nullif(trim(p_nama),''), a.nama));
end $$;

create or replace function public.status_admin(p_kunci text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare d record; a record;
begin
  select * into d from public.admin_perangkat where kunci_hash = public._hash(p_kunci);
  if d.kunci_hash is null then return jsonb_build_object('ok', false, 'alasan', 'perangkat_tidak_dikenal'); end if;
  select * into a from public.admin_akses where kode_hash = d.kode_hash;
  if a.kode_hash is null or not a.aktif then return jsonb_build_object('ok', false, 'alasan', 'admin_nonaktif'); end if;
  update public.admin_perangkat set terakhir_dibuka = now() where kunci_hash = d.kunci_hash;
  return jsonb_build_object('ok', true, 'nama', coalesce(d.nama_lengkap, a.nama));
end $$;

revoke all on function public.daftar_admin(text, text, text, text) from public;
revoke all on function public.status_admin(text) from public;
grant execute on function public.daftar_admin(text, text, text, text) to anon, authenticated;
grant execute on function public.status_admin(text) to anon, authenticated;

-- Membuat kode admin (ganti KODE-RAHASIA-ANDA dengan kode panjang yang acak, lalu jalankan):
--   insert into public.admin_akses (kode_hash, nama) values (public._hash(upper(trim('KODE-RAHASIA-ANDA'))), 'Nama Admin');
-- Mencabut: update public.admin_akses set aktif = false where nama = 'Nama Admin';
-- 9) Panel admin/guru: cari siswa, reset perangkat, ringkasan progres.
-- Semua fungsi memeriksa dulu bahwa perangkat pemanggil adalah perangkat admin yang aktif.
create or replace function public._admin_ok(p_kunci text) returns boolean
language sql security definer stable set search_path = public, pg_temp as $$
  select exists (select 1 from public.admin_perangkat d join public.admin_akses a on a.kode_hash = d.kode_hash
                 where d.kunci_hash = public._hash(p_kunci) and a.aktif);
$$;

create or replace function public.admin_cari(p_kunci text, p_q text default '', p_jenjang text default null, p_kelas text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare q text := trim(coalesce(p_q,'')); r jsonb;
begin
  if not public._admin_ok(p_kunci) then return jsonb_build_object('ok', false, 'alasan', 'bukan_admin'); end if;
  select coalesce(jsonb_agg(x order by x->>'nama'), '[]'::jsonb) into r from (
    select jsonb_build_object(
      'nisn', s.nisn, 'nama', s.nama, 'jenjang', s.jenjang, 'kelas', s.kelas, 'status', s.status,
      'terdaftar', (p.nisn is not null),
      'terakhir', p.terakhir_dibuka,
      'ayat_dihafal', coalesce((select count(*) from jsonb_object_keys(coalesce(g.data->'srs','{}'::jsonb))), 0),
      'ayat_dibaca', coalesce((select count(*) from jsonb_object_keys(coalesce(g.data->'read','{}'::jsonb))), 0),
      'kata_7hari', coalesce((select sum(coalesce((v->>'words')::int,0)) from jsonb_each(coalesce(g.data->'daily','{}'::jsonb)) e(k,v)
                              where e.k >= to_char(current_date - 6, 'YYYY-MM-DD')), 0)
    ) x
    from public.siswa_terdaftar s
    left join public.perangkat p on p.nisn = s.nisn
    left join public.progres g on g.nisn = s.nisn
    where (q = '' or s.nisn like q || '%' or s.nama ilike '%' || q || '%')
      and (p_jenjang is null or p_jenjang = '' or s.jenjang = p_jenjang)
      and (p_kelas is null or p_kelas = '' or s.kelas = p_kelas)
    limit 200
  ) t;
  return jsonb_build_object('ok', true, 'siswa', r);
end $$;

create or replace function public.admin_reset_perangkat(p_kunci text, p_nisn text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if not public._admin_ok(p_kunci) then return jsonb_build_object('ok', false, 'alasan', 'bukan_admin'); end if;
  delete from public.perangkat where nisn = p_nisn; get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'dihapus', n);
end $$;

create or replace function public.admin_ubah_status(p_kunci text, p_nisn text, p_status text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public._admin_ok(p_kunci) then return jsonb_build_object('ok', false, 'alasan', 'bukan_admin'); end if;
  if p_status not in ('aktif','lulus','nonaktif') then return jsonb_build_object('ok', false, 'alasan', 'status_salah'); end if;
  update public.siswa_terdaftar set status = p_status where nisn = p_nisn;
  return jsonb_build_object('ok', found);
end $$;

revoke all on function public._admin_ok(text) from public, anon, authenticated;
revoke all on function public.admin_cari(text, text, text, text) from public;
revoke all on function public.admin_reset_perangkat(text, text) from public;
revoke all on function public.admin_ubah_status(text, text, text) from public;
grant execute on function public.admin_cari(text, text, text, text) to anon, authenticated;
grant execute on function public.admin_reset_perangkat(text, text) to anon, authenticated;
grant execute on function public.admin_ubah_status(text, text, text) to anon, authenticated;
