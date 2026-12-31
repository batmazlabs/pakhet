-- Pakhet Kendini Geliştiren Veritabanı & Akıllı Av Panosu (Faz 1 + Faz 2 + Faz 3)
-- 0 PII, sıkı RLS (satır düzeyi güvenlik) ve topluluk spam koruması ile.
-- Supabase SQL Editor'de bir kez çalıştırılması yeterlidir (idempotent).

-- 1. community_events tablosuna 'helpCheckMiss' ("Burada da yok" çağrı eleme olayı) iznini ekle
do $$
declare
  c_name text;
begin
  select conname into c_name
  from pg_constraint
  where conrelid = 'public.community_events'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%waitHelp%';
  if c_name is not null then
    execute format('alter table public.community_events drop constraint %I', c_name);
  end if;
  alter table public.community_events
    add constraint community_events_type_check
    check (type in ('confirm','stock','rate','absent','reportOffer','reportPlace','entrance','help','waitHelp','answer','resolve','helpCheckMiss'));
exception when undefined_table then
  null;
end $$;

-- 2. Topluluktan Otomatik Doğan Yeni SKU'lar (Self-Evolving Master Catalog)
create table if not exists public.learned_skus (
  id text primary key,
  canonical_name text not null check (length(canonical_name) between 2 and 140),
  brand text not null default '',
  series_key text not null default '',
  cats text[] not null default '{}',
  ean text not null default '',
  confirm_count integer not null default 1 check (confirm_count >= 1),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  country_code text not null default 'TR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists learned_skus_status_idx on public.learned_skus (status, updated_at desc);
create index if not exists learned_skus_series_idx on public.learned_skus (series_key) where series_key <> '';
create index if not exists learned_skus_ean_idx on public.learned_skus (ean) where ean <> '';

alter table public.learned_skus enable row level security;

drop policy if exists "learned_skus_public_read" on public.learned_skus;
create policy "learned_skus_public_read" on public.learned_skus
  for select to anon, authenticated
  using (status = 'approved' or confirm_count >= 2);

-- Doğrudan UPDATE/DELETE istemciye kapalı; yazma yalnızca güvenli RPC üzerinden yapılır.

-- 3. Kendini Eğiten Dükkan <-> Ürün Tahmin Ağırlıkları (Bayesian Yes/No)
create table if not exists public.store_signal_weights (
  topic_key text not null,
  store_bucket text not null,
  yes_count integer not null default 0 check (yes_count >= 0),
  no_count integer not null default 0 check (no_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (topic_key, store_bucket)
);

alter table public.store_signal_weights enable row level security;

drop policy if exists "store_signal_weights_public_read" on public.store_signal_weights;
create policy "store_signal_weights_public_read" on public.store_signal_weights
  for select to anon, authenticated
  using (yes_count + no_count >= 1);

-- 4. Öğrenilen Arama Eş Anlamlıları & Yazım Varyantları
create table if not exists public.search_synonyms (
  norm_query text primary key check (length(norm_query) between 2 and 100),
  sku_id text not null,
  hit_count integer not null default 1 check (hit_count >= 1),
  updated_at timestamptz not null default now()
);

alter table public.search_synonyms enable row level security;

drop policy if exists "search_synonyms_public_read" on public.search_synonyms;
create policy "search_synonyms_public_read" on public.search_synonyms
  for select to anon, authenticated
  using (hit_count >= 2);

-- 5. Güvenli, 0 PII Öğrenme Sinyali RPC Fonksiyonu (istemci sadece +1 sinyal ekler, mevcut veriyi silemez)
create or replace function public.record_learning_signal(
  p_sku_id text,
  p_name text,
  p_brand text default '',
  p_series_key text default '',
  p_cats text[] default '{}',
  p_ean text default '',
  p_topic_key text default '',
  p_store_bucket text default '',
  p_is_positive boolean default true,
  p_raw_query text default ''
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_is_positive and length(trim(coalesce(p_name, ''))) >= 2 and length(trim(coalesce(p_sku_id, ''))) >= 3 then
    insert into public.learned_skus (id, canonical_name, brand, series_key, cats, ean, confirm_count, status, updated_at)
    values (
      left(trim(p_sku_id), 80),
      left(trim(p_name), 140),
      left(trim(coalesce(p_brand, '')), 60),
      left(trim(coalesce(p_series_key, '')), 60),
      coalesce(p_cats, '{}'),
      left(regexp_replace(coalesce(p_ean, ''), '[^0-9]', '', 'g'), 14),
      1,
      'pending',
      now()
    )
    on conflict (id) do update set
      confirm_count = public.learned_skus.confirm_count + 1,
      status = case when public.learned_skus.confirm_count + 1 >= 2 then 'approved' else public.learned_skus.status end,
      ean = case when public.learned_skus.ean = '' then excluded.ean else public.learned_skus.ean end,
      updated_at = now();
  end if;

  if length(trim(coalesce(p_topic_key, ''))) >= 2 and length(trim(coalesce(p_store_bucket, ''))) >= 2 then
    insert into public.store_signal_weights (topic_key, store_bucket, yes_count, no_count, updated_at)
    values (
      left(trim(p_topic_key), 64),
      left(trim(p_store_bucket), 64),
      case when p_is_positive then 1 else 0 end,
      case when p_is_positive then 0 else 1 end,
      now()
    )
    on conflict (topic_key, store_bucket) do update set
      yes_count = public.store_signal_weights.yes_count + case when p_is_positive then 1 else 0 end,
      no_count = public.store_signal_weights.no_count + case when p_is_positive then 0 else 1 end,
      updated_at = now();
  end if;

  if p_is_positive and length(trim(coalesce(p_raw_query, ''))) >= 2 and length(trim(coalesce(p_sku_id, ''))) >= 3 then
    insert into public.search_synonyms (norm_query, sku_id, hit_count, updated_at)
    values (left(lower(trim(p_raw_query)), 100), left(trim(p_sku_id), 80), 1, now())
    on conflict (norm_query) do update set
      hit_count = public.search_synonyms.hit_count + 1,
      updated_at = now();
  end if;
end;
$$;

grant execute on function public.record_learning_signal(text, text, text, text, text[], text, text, text, boolean, text) to anon, authenticated;
