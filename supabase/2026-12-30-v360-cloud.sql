-- Pakhet 3.6.0 — Anonim Liderlik Profilleri (cloud_profiles) & Topluluk Katalog Güncellemesi
-- Supabase > SQL Editor'e yapıştırıp bir kez "Run" demek yeterli (idempotent).
-- 0 PII: Yalnızca takma ad (nick), avatar konfigürasyonu, seviye, XP, ünvan ve genel il/ilçe tutulur.
-- Güvenlik: Kimse başkasının profilini değiştiremez veya silemez; yalnızca cihazdaki gizli anahtarı (secret)
-- bilen cihaz kendi SHA-256 device kimliğini güncelleyebilir veya KVKK kapsamında kalıcı silebilir.

create table if not exists public.cloud_profiles (
  device text primary key,
  nick text not null default 'Kaşif',
  avatar_json jsonb not null default '{}'::jsonb,
  xp integer not null default 0,
  level integer not null default 1,
  title text not null default 'Çırak',
  province text not null default '',
  district text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists idx_cloud_profiles_xp on public.cloud_profiles (xp desc);
create index if not exists idx_cloud_profiles_province on public.cloud_profiles (province, xp desc);

alter table public.cloud_profiles enable row level security;
revoke all on public.cloud_profiles from anon, authenticated;
grant select on public.cloud_profiles to anon, authenticated;

drop policy if exists "cloud_profiles_read" on public.cloud_profiles;
create policy "cloud_profiles_read" on public.cloud_profiles
  for select to anon, authenticated using (true);

create or replace function public.upsert_my_profile(
  p_secret text,
  p_nick text,
  p_avatar jsonb default '{}'::jsonb,
  p_xp integer default 0,
  p_level integer default 1,
  p_title text default 'Çırak',
  p_province text default '',
  p_district text default ''
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev text;
  v_nick text;
  v_xp integer;
  v_lv integer;
begin
  if p_secret is null or char_length(p_secret) < 32 then return false; end if;
  v_dev := left(encode(sha256(convert_to(p_secret, 'UTF8')), 'hex'), 16);
  v_nick := left(coalesce(nullif(btrim(p_nick), ''), 'Kaşif'), 32);
  v_xp := greatest(0, least(coalesce(p_xp, 0), 5000000));
  v_lv := greatest(1, least(coalesce(p_level, 1), 100));
  if octet_length(coalesce(p_avatar, '{}'::jsonb)::text) > 1500 then
    p_avatar := '{}'::jsonb;
  end if;
  insert into public.cloud_profiles (device, nick, avatar_json, xp, level, title, province, district, updated_at)
  values (
    v_dev, v_nick, coalesce(p_avatar, '{}'::jsonb), v_xp, v_lv,
    left(coalesce(p_title, 'Çırak'), 48),
    left(coalesce(p_province, ''), 40),
    left(coalesce(p_district, ''), 40),
    now()
  )
  on conflict (device) do update set
    nick = excluded.nick,
    avatar_json = excluded.avatar_json,
    xp = excluded.xp,
    level = excluded.level,
    title = excluded.title,
    province = excluded.province,
    district = excluded.district,
    updated_at = now();
  return true;
end $$;

revoke all on function public.upsert_my_profile(text, text, jsonb, integer, integer, text, text, text) from public;
grant execute on function public.upsert_my_profile(text, text, jsonb, integer, integer, text, text, text) to anon, authenticated;

-- KVKK silme hakkı: hem cloud_events hem cloud_profiles satırlarını gizli anahtarla siler.
create or replace function public.delete_my_events(secret text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  if secret is null or char_length(secret) < 32 then return 0; end if;
  delete from public.cloud_events
   where device = left(encode(sha256(convert_to(secret, 'UTF8')), 'hex'), 16);
  get diagnostics n = row_count;
  delete from public.cloud_profiles
   where device = left(encode(sha256(convert_to(secret, 'UTF8')), 'hex'), 16);
  return n;
end $$;

revoke all on function public.delete_my_events(text) from public;
grant execute on function public.delete_my_events(text) to anon, authenticated;
