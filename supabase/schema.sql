-- Batmaz Labs / Pakhet — Supabase Production Schema (Telemetry + Region-Sharded Cloud Directory)
-- Kurallar:
-- 1) Tum tablolarda RLS (Row Level Security) ZORUNLU.
-- 2) crash_reports & app_events anon icin YALNIZCA INSERT izni (0 PII).
-- 3) cloud_places, cloud_catalog, cloud_offers, cloud_help_calls ulke/bolge (country_code + tile_key) bazinda bolumlenmistir.

-- =========================================================================
-- A. TELEMETRI & COKME KALKANI (INSERT-ONLY, 0 PII)
-- =========================================================================
create table if not exists public.crash_reports (
  id uuid primary key default gen_random_uuid(),
  app_name text not null default 'pakhet',
  app_version text not null,
  platform text not null,
  os_version text,
  device_model text,
  locale text,
  error_message text not null,
  stack_trace text,
  route text,
  created_at timestamptz not null default now()
);

create table if not exists public.app_events (
  id uuid primary key default gen_random_uuid(),
  app_name text not null default 'pakhet',
  app_version text not null,
  platform text not null,
  locale text,
  event_name text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.crash_reports enable row level security;
alter table public.app_events enable row level security;

revoke all on public.crash_reports from anon, authenticated;
revoke all on public.app_events from anon, authenticated;

grant insert on public.crash_reports to anon, authenticated;
grant insert on public.app_events to anon, authenticated;

drop policy if exists "crash_reports_insert_only" on public.crash_reports;
create policy "crash_reports_insert_only"
  on public.crash_reports
  for insert
  to anon, authenticated
  with check (char_length(error_message) <= 2000 and app_name = 'pakhet');

drop policy if exists "app_events_insert_only" on public.app_events;
create policy "app_events_insert_only"
  on public.app_events
  for insert
  to anon, authenticated
  with check (char_length(event_name) <= 120 and app_name = 'pakhet');

-- =========================================================================
-- B. ULKE & BOLGE BAZLI BULUT DUKKAN / URUN / STOK KUTUPHANESI (0 PII)
-- =========================================================================
create table if not exists public.cloud_places (
  id text primary key,
  country_code text not null default 'TR',
  region_code text not null default '',
  tile_key text not null,
  name text not null,
  cat text not null,
  brand text not null default '',
  cuisine text not null default '',
  lat double precision not null,
  lon double precision not null,
  addr text not null default '',
  hours text not null default '',
  source_flags integer not null default 4,
  closed boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists idx_cloud_places_tile on public.cloud_places (country_code, tile_key);
create index if not exists idx_cloud_places_region on public.cloud_places (country_code, region_code);

create table if not exists public.cloud_catalog (
  id text primary key,
  canonical_name text not null,
  brand text not null default '',
  cats text[] not null default '{}',
  synonyms text[] not null default '{}',
  country_code text not null default 'GLOBAL',
  lang text not null default 'tr',
  source text not null default 'community',
  uses_count integer not null default 1,
  updated_at timestamptz not null default now()
);

create index if not exists idx_cloud_catalog_country on public.cloud_catalog (country_code, lang);

create table if not exists public.cloud_offers (
  offer_key text primary key,
  place_id text not null,
  product_id text not null,
  product_name text not null,
  country_code text not null default 'TR',
  tile_key text not null,
  stock_count integer,
  stock_note text not null default '',
  rating_sum double precision not null default 0,
  rating_count integer not null default 0,
  confirm_count integer not null default 1,
  report_count integer not null default 0,
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_cloud_offers_tile on public.cloud_offers (country_code, tile_key);
create index if not exists idx_cloud_offers_place on public.cloud_offers (place_id);

create table if not exists public.cloud_help_calls (
  id text primary key,
  country_code text not null default 'TR',
  tile_key text not null,
  lat double precision not null,
  lon double precision not null,
  query_text text not null,
  product_id text,
  waiters_count integer not null default 1,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create index if not exists idx_cloud_help_tile on public.cloud_help_calls (country_code, tile_key, status);

alter table public.cloud_places enable row level security;
alter table public.cloud_catalog enable row level security;
alter table public.cloud_offers enable row level security;
alter table public.cloud_help_calls enable row level security;

revoke all on public.cloud_places, public.cloud_catalog, public.cloud_offers, public.cloud_help_calls from anon, authenticated;
grant select, insert, update on public.cloud_places, public.cloud_catalog, public.cloud_offers, public.cloud_help_calls to anon, authenticated;

-- Okuma: Herkes yalnizca genel dukkan/urun/stok verilerini okuyabilir (0 PII)
drop policy if exists "cloud_places_read" on public.cloud_places;
create policy "cloud_places_read" on public.cloud_places for select to anon, authenticated using (closed = false);

drop policy if exists "cloud_places_write" on public.cloud_places;
create policy "cloud_places_write" on public.cloud_places for insert to anon, authenticated
  with check (char_length(name) between 2 and 120 and char_length(tile_key) <= 24);

drop policy if exists "cloud_catalog_read" on public.cloud_catalog;
create policy "cloud_catalog_read" on public.cloud_catalog for select to anon, authenticated using (true);

drop policy if exists "cloud_catalog_write" on public.cloud_catalog;
create policy "cloud_catalog_write" on public.cloud_catalog for insert to anon, authenticated
  with check (char_length(canonical_name) between 2 and 140);

drop policy if exists "cloud_catalog_update" on public.cloud_catalog;
create policy "cloud_catalog_update" on public.cloud_catalog for update to anon, authenticated
  using (true) with check (char_length(canonical_name) between 2 and 140);

drop policy if exists "cloud_offers_read" on public.cloud_offers;
create policy "cloud_offers_read" on public.cloud_offers for select to anon, authenticated using (true);

drop policy if exists "cloud_offers_write" on public.cloud_offers;
create policy "cloud_offers_write" on public.cloud_offers for insert to anon, authenticated
  with check (char_length(offer_key) <= 180 and char_length(product_name) <= 140);

drop policy if exists "cloud_offers_update" on public.cloud_offers;
create policy "cloud_offers_update" on public.cloud_offers for update to anon, authenticated
  using (true) with check (char_length(offer_key) <= 180);

drop policy if exists "cloud_help_read" on public.cloud_help_calls;
create policy "cloud_help_read" on public.cloud_help_calls for select to anon, authenticated using (true);

drop policy if exists "cloud_help_write" on public.cloud_help_calls;
create policy "cloud_help_write" on public.cloud_help_calls for insert to anon, authenticated
  with check (char_length(query_text) between 2 and 140);
