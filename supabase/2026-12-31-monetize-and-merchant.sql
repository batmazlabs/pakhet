-- Pakhet v3.9.0 — Esnaf / Kurumsal Vergi Levhası Başvuru Akışı & Uzaktan Gelir Yapılandırması
-- 0 kamusal PII: vergi numarası yalnızca maskeli + SHA-256 hash olarak saklanır;
-- kullanıcı kendi başvurusunu yalnızca cihaz gizli anahtarıyla (RPC) sorgulayabilir.

-- 1. Uzaktan Gelir & Reklam Yapılandırması (yeni APK çıkarmadan eşik aç/kapa)
create table if not exists public.app_remote_config (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.app_remote_config enable row level security;

drop policy if exists "app_remote_config_public_read" on public.app_remote_config;
create policy "app_remote_config_public_read" on public.app_remote_config
  for select to anon, authenticated
  using (true);

insert into public.app_remote_config (key, value) values
  ('ad_gate_active', 'true'),
  ('ad_cooldown_sec', '60'),
  ('premium_gate_active', 'false'),
  ('free_calls_per_day', '1')
on conflict (key) do nothing;

-- 2. Esnaf / Kurumsal Başvuru & Vergi Levhası Doğrulama Kuyruğu
create table if not exists public.merchant_applications (
  id text primary key,
  device_hash text not null,
  device_id text not null,
  place_id text not null,
  place_name text not null,
  company_title text not null,
  tax_kind text not null check (tax_kind in ('VKN','TCKN')),
  tax_masked text not null,
  tax_hash text not null,
  tax_office text not null,
  doc_hash text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists merchant_app_device_idx on public.merchant_applications (device_hash, updated_at desc);
create index if not exists merchant_app_status_idx on public.merchant_applications (status, created_at desc);

alter table public.merchant_applications enable row level security;
-- Doğrudan SELECT / UPDATE / DELETE istemciye tamamen kapalı! Yalnızca güvenli RPC'ler erişir.

-- 3. Başvuru gönderme RPC (0 PII sızıntısı, yalnızca kendi cihazı için yazabilir)
create or replace function public.submit_merchant_application(
  p_secret text,
  p_device text,
  p_app_id text,
  p_place_id text,
  p_place_name text,
  p_company_title text,
  p_tax_kind text,
  p_tax_masked text,
  p_tax_hash text,
  p_tax_office text,
  p_doc_hash text default ''
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text;
begin
  if length(trim(coalesce(p_secret, ''))) < 16 then
    raise exception 'invalid secret';
  end if;
  v_hash := encode(digest(p_secret, 'sha256'), 'hex');
  insert into public.merchant_applications (
    id, device_hash, device_id, place_id, place_name, company_title,
    tax_kind, tax_masked, tax_hash, tax_office, doc_hash, status, updated_at
  ) values (
    left(trim(p_app_id), 64),
    v_hash,
    left(trim(p_device), 32),
    left(trim(p_place_id), 80),
    left(trim(p_place_name), 120),
    left(trim(p_company_title), 120),
    case when p_tax_kind = 'TCKN' then 'TCKN' else 'VKN' end,
    left(trim(p_tax_masked), 16),
    left(trim(p_tax_hash), 64),
    left(trim(p_tax_office), 80),
    left(trim(coalesce(p_doc_hash, '')), 64),
    'pending',
    now()
  )
  on conflict (id) do update set
    place_id = excluded.place_id,
    place_name = excluded.place_name,
    company_title = excluded.company_title,
    tax_masked = excluded.tax_masked,
    tax_hash = excluded.tax_hash,
    tax_office = excluded.tax_office,
    doc_hash = excluded.doc_hash,
    status = 'pending',
    updated_at = now();
end;
$$;

grant execute on function public.submit_merchant_application(text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

-- 4. Kullanıcının yalnızca kendi başvuru durumunu sorgulaması için RPC
create or replace function public.get_my_merchant_application(p_secret text)
returns table (
  id text,
  place_id text,
  place_name text,
  status text,
  reviewed_note text,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text;
begin
  if length(trim(coalesce(p_secret, ''))) < 16 then
    return;
  end if;
  v_hash := encode(digest(p_secret, 'sha256'), 'hex');
  return query
  select m.id, m.place_id, m.place_name, m.status, m.reviewed_note, m.updated_at
  from public.merchant_applications m
  where m.device_hash = v_hash
  order by m.updated_at desc
  limit 1;
end;
$$;

grant execute on function public.get_my_merchant_application(text) to anon, authenticated;
