-- Tahfidz in Brabo — skema Supabase.
-- Jalankan SELURUH berkas ini sekali di Supabase → SQL Editor → New query → Run.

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
alter table public.siswa_terdaftar enable row level security;
revoke all on public.siswa_terdaftar from anon, authenticated;   -- tidak terbaca dari aplikasi sama sekali

-- 2) Profil akun siswa (dibuat otomatis setelah NISN + tanggal lahir cocok).
create table if not exists public.profil (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  nisn           text unique not null references public.siswa_terdaftar(nisn) on update cascade on delete cascade,
  nama_lengkap   text,
  email          text,
  tempat_lahir   text,
  tanggal_lahir  date,
  dibuat         timestamptz not null default now()
);
alter table public.profil enable row level security;
revoke all on public.profil from anon;
grant select on public.profil to authenticated;
drop policy if exists profil_baca_sendiri on public.profil;
create policy profil_baca_sendiri on public.profil for select to authenticated using (user_id = auth.uid());

-- 3) Akun aktif? (siswa terdaftar dengan status 'aktif')
create or replace function public.akun_aktif() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profil p
    join public.siswa_terdaftar s on s.nisn = p.nisn
    where p.user_id = auth.uid() and s.status = 'aktif');
$$;
revoke all on function public.akun_aktif() from public, anon;
grant execute on function public.akun_aktif() to authenticated;

-- 4) Progres hafalan per akun (hanya akun aktif yang bisa membaca/menulis).
create table if not exists public.progres (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  data        jsonb not null,
  diperbarui  timestamptz not null default now()
);
alter table public.progres enable row level security;
revoke all on public.progres from anon;
grant select, insert, update on public.progres to authenticated;
drop policy if exists progres_baca on public.progres;
drop policy if exists progres_tulis on public.progres;
drop policy if exists progres_ubah on public.progres;
create policy progres_baca  on public.progres for select to authenticated using (user_id = auth.uid() and public.akun_aktif());
create policy progres_tulis on public.progres for insert to authenticated with check (user_id = auth.uid() and public.akun_aktif());
create policy progres_ubah  on public.progres for update to authenticated using (user_id = auth.uid() and public.akun_aktif()) with check (user_id = auth.uid() and public.akun_aktif());

-- 5) Pemeriksaan sebelum mendaftar: NISN + tanggal lahir harus cocok dengan data sekolah.
--    Jawabannya sengaja hanya ya/tidak supaya daftar siswa tidak bisa ditebak.
create or replace function public.cek_pendaftaran(p_nisn text, p_tgl date) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('ok', exists (
    select 1 from public.siswa_terdaftar s
    where s.nisn = regexp_replace(coalesce(p_nisn,''), '\D', '', 'g')
      and s.tanggal_lahir = p_tgl
      and s.status = 'aktif'
      and not exists (select 1 from public.profil p where p.nisn = s.nisn)));
$$;
revoke all on function public.cek_pendaftaran(text, date) from public;
grant execute on function public.cek_pendaftaran(text, date) to anon, authenticated;

-- 6) Dipanggil aplikasi setiap dibuka: membuat profil (pertama kali) lalu memastikan siswa masih aktif.
create or replace function public.aktifkan_akun() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare
  u record; p record; s record; m jsonb; v_nisn text; v_tgl date;
begin
  select id, email, raw_user_meta_data into u from auth.users where id = auth.uid();
  if u.id is null then return jsonb_build_object('ok', false, 'alasan', 'belum_masuk'); end if;

  select * into p from public.profil where user_id = u.id;
  if p.user_id is null then
    m := coalesce(u.raw_user_meta_data, '{}'::jsonb);
    v_nisn := regexp_replace(coalesce(m->>'nisn',''), '\D', '', 'g');
    begin v_tgl := nullif(m->>'tanggal_lahir','')::date; exception when others then v_tgl := null; end;

    select * into s from public.siswa_terdaftar where nisn = v_nisn;
    if s.nisn is null then return jsonb_build_object('ok', false, 'alasan', 'nisn_tidak_terdaftar'); end if;
    if s.tanggal_lahir is distinct from v_tgl then return jsonb_build_object('ok', false, 'alasan', 'data_tidak_cocok'); end if;
    if exists (select 1 from public.profil where nisn = s.nisn) then
      return jsonb_build_object('ok', false, 'alasan', 'nisn_sudah_dipakai'); end if;

    insert into public.profil (user_id, nisn, nama_lengkap, email, tempat_lahir, tanggal_lahir)
    values (u.id, s.nisn, coalesce(nullif(m->>'nama_lengkap',''), s.nama), u.email, m->>'tempat_lahir', v_tgl);
    select * into p from public.profil where user_id = u.id;
  else
    select * into s from public.siswa_terdaftar where nisn = p.nisn;
  end if;

  if s.nisn is null or s.status <> 'aktif' then
    return jsonb_build_object('ok', false, 'alasan', 'tidak_aktif'); end if;
  return jsonb_build_object('ok', true, 'nama', p.nama_lengkap, 'nisn', p.nisn, 'jenjang', s.jenjang, 'kelas', s.kelas);
end $$;
revoke all on function public.aktifkan_akun() from public, anon;
grant execute on function public.aktifkan_akun() to authenticated;
