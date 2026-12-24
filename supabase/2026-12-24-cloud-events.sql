-- Pakhet 3.5.0 — ortak katkı günlüğü
-- Supabase > SQL Editor'e yapıştırıp bir kez "Run" demek yeterli. Tekrar çalıştırmak zarar vermez.
--
-- Neden: eski tabloda her yeni puan bir öncekinin üstüne yazılıyordu ve açılan çağrılar başka telefonlara
-- hiç gitmiyordu. Bu tabloda kayıtlar yalnızca EKLENİR; kimse başkasının kaydını değiştiremez veya silemez.

create table if not exists public.cloud_events (
  id text primary key,
  device text not null,
  type text not null,
  tile_key text not null,
  area_key text not null,
  place_id text,
  product_id text,
  help_id text,
  body jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_cloud_events_tile on public.cloud_events (tile_key, created_at desc);
create index if not exists idx_cloud_events_area on public.cloud_events (area_key, created_at desc) where help_id is not null;
create index if not exists idx_cloud_events_device on public.cloud_events (device);

alter table public.cloud_events enable row level security;
revoke all on public.cloud_events from anon, authenticated;
grant select on public.cloud_events to anon, authenticated;
-- created_at bilerek verilmedi: zamanı her zaman sunucu yazar
grant insert (id, device, type, tile_key, area_key, place_id, product_id, help_id, body) on public.cloud_events to anon, authenticated;

drop policy if exists "cloud_events_read" on public.cloud_events;
create policy "cloud_events_read" on public.cloud_events for select to anon, authenticated using (true);

drop policy if exists "cloud_events_add" on public.cloud_events;
create policy "cloud_events_add" on public.cloud_events for insert to anon, authenticated
  with check (
    type in ('confirm','stock','rate','absent','reportOffer','reportPlace','entrance','help','waitHelp','answer','resolve')
    and char_length(id) between 8 and 40
    and device ~ '^[0-9a-f]{16}$'
    and char_length(tile_key) <= 24 and char_length(area_key) <= 24
    and coalesce(char_length(place_id), 0) <= 60
    and coalesce(char_length(product_id), 0) <= 120
    and coalesce(char_length(help_id), 0) <= 40
    and octet_length(body::text) <= 2000
  );

-- KVKK silme hakkı: gizli anahtar yalnızca kullanıcının telefonunda durur; anahtarı bilen kendi kayıtlarını siler.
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
  return n;
end $$;
revoke all on function public.delete_my_events(text) from public;
grant execute on function public.delete_my_events(text) to anon, authenticated;

-- Eski, üstüne yazılan tablolar artık kullanılmıyor: dışarıdan yazma kapatılır (veri silinmez).
revoke insert, update on public.cloud_offers, public.cloud_help_calls from anon, authenticated;
revoke update on public.cloud_places, public.cloud_catalog from anon, authenticated;
