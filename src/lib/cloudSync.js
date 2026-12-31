// Pakhet Bulut Senkronizasyonu (Supabase)
//
// Katkılar tek bir "olay günlüğü" tablosuna EKLENİR, hiçbir kayıt başkasının kaydının üstüne yazmaz.
// Puanlar bu yüzden birikir; herkesin cihazı aynı olaylardan aynı puanı hesaplar.
// - Yazma: var / yok / stok / puan / çağrı / cevap olayları (çevrimdışıysa kuyrukta bekler)
// - Okuma: bulunulan çevredeki karelerin olayları + yaklaşık 20 km içindeki çağrılar
// - Kimlik: kurulumda üretilen rastgele takma kimlik. Ad, telefon, e-posta veya sürekli konum gönderilmez.
import * as db from './db.js';
import { fetchWithTimeout } from './net.js';
import { tileKey, keysAround } from './tiles.js';
import { analyzeItem } from './taxonomy.js';
import { checkQuerySafety } from './safetyFilter.js';
import { norm } from './text.js';

const OUTBOX_KEY = 'pakhet_outbox_v2';
const CACHE_KEY = 'cloud_events_v1';
const HELP_TYPES = ['help', 'waitHelp', 'answer', 'resolve', 'helpCheckMiss'];
const PLACE_TYPES = ['confirm', 'stock', 'rate', 'absent', 'reportOffer', 'reportPlace', 'entrance'];
const pulledRegions = new Set();
const sinceBy = new Map();
let pausedUntil = 0;

function getSupabaseCfg() {
  if (typeof window === 'undefined') return null;
  const url = window.PAKHET_SUPABASE_URL || '';
  const key = window.PAKHET_SUPABASE_ANON_KEY || '';
  if (!url || !key) return null;
  return { url: url.replace(/\/+$/, ''), key };
}

const sbHeaders = (key, extra = {}) => ({ apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...extra });

// ---- Takma kimlik: gizli anahtar cihazda kalır, buluta yalnızca özeti gider ----
let deviceP = null;
async function device() {
  deviceP ||= (async () => {
    let secret = await db.get('cloud_secret');
    if (!secret) {
      const b = new Uint8Array(24);
      crypto.getRandomValues(b);
      secret = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
      await db.set('cloud_secret', secret);
    }
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
    return { secret, id: [...new Uint8Array(h)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('') };
  })();
  return deviceP;
}

/** Cihazın herkese açık 16 karakterlik anonim kimliğini döndürür (gizli anahtar asla dışarı çıkmaz). */
export async function getDeviceId() {
  const d = await device();
  return d.id;
}

/** ~20 km'lik bölge anahtarı (çağrılar dükkan karelerinden daha geniş alana ulaşır) */
const areaKey = (lat, lon) => `${Math.floor(lat * 5)}_${Math.floor(lon * 5)}`;
function areasAround(lat, lon) {
  const a = Math.floor(lat * 5);
  const b = Math.floor(lon * 5);
  const out = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push(`${a + i}_${b + j}`);
  return out;
}
const inList = (arr) => encodeURIComponent(`(${arr.map((k) => `"${k}"`).join(',')})`);
const cut = (s, n) => String(s || '').slice(0, n);

/** Uygulama olayını bulut satırına çevirir. Buluta gitmemesi gereken olaylarda null döner. */
export function buildCloudEvent(ev, { place = null, near = null } = {}) {
  if (!ev?.type) return null;
  const at = place || near || (ev.type === 'help' ? ev : null);
  if (!at || at.lat == null) return null;
  const row = { id: ev.eid, type: ev.type, tile_key: tileKey(at.lat, at.lon), area_key: areaKey(at.lat, at.lon), place_id: null, product_id: null, help_id: null, body: {} };
  switch (ev.type) {
    case 'confirm':
      row.body = { name: cut(ev.name, 80), stock: ev.stock ?? null, note: cut(ev.note, 180), price: cut(ev.price, 24), variantCode: cut(ev.variantCode || '', 16) };
      break;
    case 'stock':
      row.body = { name: cut(ev.name, 80), count: ev.count, delta: ev.delta ?? null, note: cut(ev.note, 180), variantCode: cut(ev.variantCode || '', 16) };
      break;
    case 'rate':
      row.body = { name: cut(ev.name, 80), r: ev.r, text: cut(ev.text, 400) };
      break;
    case 'absent':
      row.body = { name: cut(ev.name, 80) };
      break;
    case 'reportOffer':
      [row.place_id, row.product_id] = String(ev.key).split('|');
      break;
    case 'reportPlace':
      row.body = { kind: cut(ev.kind, 24) };
      break;
    case 'entrance':
      row.body = { lat: +(+ev.lat).toFixed(5), lon: +(+ev.lon).toFixed(5) };
      break;
    case 'help':
      // Çağrının yeri ~100 m'ye yuvarlanır: tam konum paylaşılmaz
      row.help_id = ev.id;
      row.body = { text: cut(ev.text, 140), lat: +(+ev.lat).toFixed(3), lon: +(+ev.lon).toFixed(3) };
      break;
    case 'waitHelp':
      row.help_id = ev.helpId;
      break;
    case 'answer':
      row.help_id = ev.helpId;
      row.body = { id: ev.id, stock: ev.stock ?? null, note: cut(ev.note, 180) };
      break;
    case 'resolve':
      row.help_id = ev.helpId;
      row.body = { answerId: ev.answerId, ok: Boolean(ev.ok) };
      break;
    case 'helpCheckMiss':
      row.help_id = ev.helpId;
      row.body = { note: cut(ev.note, 140) };
      break;
    default:
      return null;
  }
  if (ev.placeId) row.place_id = ev.placeId;
  if (ev.productId) row.product_id = ev.productId;
  return row;
}

const safeText = (s, n) => {
  const v = cut(s, n);
  return v && checkQuerySafety(v).blocked ? '' : v;
};
const num = (v, lo, hi) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : null);

/** Bulut satırını uygulama olayına çevirir; bozuk veya uygunsuz içerik atılır. */
export function parseCloudEvent(r) {
  const b = r.body || {};
  const ev = { eid: String(r.id), type: r.type, u: `c_${r.device}`, t: new Date(r.created_at).getTime() };
  if (!r.id || !r.device || !Number.isFinite(ev.t)) return null;
  if (r.place_id) ev.placeId = r.place_id;
  if (r.product_id) ev.productId = r.product_id;
  if (r.help_id) ev.helpId = r.help_id;
  switch (r.type) {
    case 'confirm':
      return ev.placeId && ev.productId ? { ...ev, name: safeText(b.name, 80), stock: num(b.stock, 0, 99999), note: safeText(b.note, 180), price: safeText(b.price, 24), variantCode: cut(b.variantCode || '', 16) } : null;
    case 'stock': {
      const count = num(b.count, 0, 99999);
      return ev.placeId && ev.productId && count != null ? { ...ev, name: safeText(b.name, 80), count, delta: num(b.delta, -99999, 99999), note: safeText(b.note, 180), variantCode: cut(b.variantCode || '', 16) } : null;
    }
    case 'rate': {
      const v = num(b.r, 0.5, 5);
      return ev.placeId && ev.productId && v ? { ...ev, name: safeText(b.name, 80), r: v, text: safeText(b.text, 400) } : null;
    }
    case 'absent':
      return ev.placeId && ev.productId ? { ...ev, name: safeText(b.name, 80) } : null;
    case 'reportOffer':
      return ev.placeId && ev.productId ? { ...ev, key: `${ev.placeId}|${ev.productId}`, placeId: undefined } : null;
    case 'reportPlace':
      return ev.placeId ? { ...ev, kind: cut(b.kind, 24) } : null;
    case 'entrance':
      return ev.placeId && b.lat && b.lon ? { ...ev, lat: +b.lat, lon: +b.lon } : null;
    case 'help': {
      const text = safeText(b.text, 140);
      return text.length >= 2 && b.lat && b.lon ? { ...ev, id: r.help_id, helpId: undefined, text, lat: +b.lat, lon: +b.lon } : null;
    }
    case 'waitHelp':
      return ev.helpId ? ev : null;
    case 'answer':
      return ev.helpId && ev.placeId && b.id ? { ...ev, id: String(b.id), stock: num(b.stock, 0, 99999), note: safeText(b.note, 180) } : null;
    case 'resolve':
      return ev.helpId && b.answerId ? { ...ev, answerId: String(b.answerId), ok: Boolean(b.ok) } : null;
    case 'helpCheckMiss':
      return ev.helpId && ev.placeId ? { ...ev, note: safeText(b.note, 140) } : null;
    default:
      return null;
  }
}

let catalogPulled = false;
let profilesPulledAt = 0;
let lastProfileSyncAt = 0;
let lastProfileSig = '';

/** Topluluğun eklediği dükkanlar ve öğrenilen ürün adları (cloud_places + cloud_catalog). */
export async function pullCloudRegion(lat, lon, S, nearestMahFn, onCatalogItem = null) {
  const none = { places: 0, products: 0 };
  const cfg = getSupabaseCfg();
  if (!cfg) return none;
  const keys = keysAround(lat, lon, 3200, 12);
  const sig = keys[0];
  let places = 0;
  let products = 0;
  if (!pulledRegions.has(sig)) {
    pulledRegions.add(sig);
    try {
      const res = await fetchWithTimeout(`${cfg.url}/rest/v1/cloud_places?country_code=eq.TR&tile_key=in.${inList(keys)}&limit=300`, { headers: sbHeaders(cfg.key) }, 5000);
      if (res.ok) {
        for (const r of await res.json()) {
          if (!r.id || S.placeById.has(r.id) || !safeText(r.name, 120)) continue;
          const p = { id: r.id, name: r.name, cat: r.cat, lat: r.lat, lon: r.lon, brand: r.brand || '', addr: r.addr || '', hours: r.hours || '', mah: nearestMahFn(r.lat, r.lon), src: 4, user: true, cloud: true };
          S.places.push(p);
          S.placeById.set(p.id, p);
          places++;
        }
      }
    } catch {
      pulledRegions.delete(sig);
    }
  }
  if (!catalogPulled && typeof onCatalogItem === 'function') {
    catalogPulled = true;
    try {
      const res = await fetchWithTimeout(`${cfg.url}/rest/v1/cloud_catalog?select=id,canonical_name,brand,cats,synonyms,source&order=updated_at.desc&limit=300`, { headers: sbHeaders(cfg.key) }, 5000);
      if (res.ok) {
        for (const r of await res.json()) {
          const nm = safeText(r.canonical_name, 120);
          if (!r.id || !nm) continue;
          onCatalogItem({ id: r.id, name: nm, brand: r.brand || '', cats: Array.isArray(r.cats) ? r.cats : [], syn: Array.isArray(r.synonyms) ? r.synonyms : [] });
          products++;
        }
      } else {
        catalogPulled = false;
      }
    } catch {
      catalogPulled = false;
    }
  }
  return { places, products };
}

/** Kullanıcının öğrettiği yeni ürünü topluluk kataloğuna (cloud_catalog) ekler (0 PII). */
export async function pushLearnedProductToCloud(item) {
  if (!item?.id || !item?.name || !getSupabaseCfg()) return false;
  const clean = safeText(item.name, 120);
  if (clean.length < 2) return false;
  const row = {
    id: cut(item.id, 80),
    canonical_name: clean,
    brand: cut(item.brand || '', 60),
    cats: (item.cats || []).slice(0, 5),
    synonyms: (item.syn || []).slice(0, 8),
    country_code: 'TR',
    lang: 'tr',
    source: item.id.startsWith('off_') ? 'openfoodfacts' : 'community',
  };
  const r = await send({ table: 'cloud_catalog', row });
  return r === 'ok';
}

/** Liderlik panosu için anonim profil özetini buluta kaydeder (0 PII, gizli anahtar korumalı RPC). */
export async function syncMyProfileToCloud({ nick, avatarConfig, xp, level, title, province = '', district = '' } = {}) {
  const cfg = getSupabaseCfg();
  if (!cfg || !nick || !String(nick).trim()) return false;
  const cleanNick = safeText(nick, 32);
  if (!cleanNick) return false;
  const sig = `${cleanNick}|${xp}|${level}|${title}|${province}|${district}|${JSON.stringify(avatarConfig || {})}`;
  const now = Date.now();
  if (sig === lastProfileSig || now - lastProfileSyncAt < 12000) return false;
  lastProfileSyncAt = now;
  try {
    const { secret } = await device();
    const res = await fetchWithTimeout(`${cfg.url}/rest/v1/rpc/upsert_my_profile`, {
      method: 'POST',
      headers: sbHeaders(cfg.key),
      body: JSON.stringify({
        p_secret: secret,
        p_nick: cleanNick,
        p_avatar: avatarConfig || {},
        p_xp: Math.max(0, Math.round(xp || 0)),
        p_level: Math.max(1, Math.min(100, Math.round(level || 1))),
        p_title: cut(title || 'Çırak', 48),
        p_province: cut(province || '', 40),
        p_district: cut(district || '', 40),
      }),
    }, 5000);
    if (res.ok) {
      lastProfileSig = sig;
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** Çok kullanıcılı liderlik panosu için anonim topluluk profillerini getirir. */
export async function pullCloudProfiles({ force = false, limit = 60 } = {}) {
  const cfg = getSupabaseCfg();
  if (!cfg) return [];
  const now = Date.now();
  if (!force && now - profilesPulledAt < 45000) return (await db.get('cloud_profiles_v1').catch(() => null)) || [];
  profilesPulledAt = now;
  try {
    const me = await device();
    const res = await fetchWithTimeout(`${cfg.url}/rest/v1/cloud_profiles?select=device,nick,avatar_json,xp,level,title,province,district,updated_at&order=xp.desc&limit=${limit}`, { headers: sbHeaders(cfg.key) }, 5000);
    if (!res.ok) return (await db.get('cloud_profiles_v1').catch(() => null)) || [];
    const rows = (await res.json())
      .filter((r) => r?.device && r.device !== me.id && safeText(r.nick, 32))
      .map((r) => ({
        u: `c_${r.device}`,
        nick: safeText(r.nick, 32) || 'Kaşif',
        avatarConfig: r.avatar_json && typeof r.avatar_json === 'object' ? r.avatar_json : null,
        xp: Math.max(0, Number(r.xp) || 0),
        level: Math.max(1, Math.min(100, Number(r.level) || 1)),
        title: safeText(r.title, 48) || 'Çırak',
        province: safeText(r.province, 40) || '',
        district: safeText(r.district, 40) || '',
      }));
    db.set('cloud_profiles_v1', rows).catch(() => {});
    return rows;
  } catch {
    return (await db.get('cloud_profiles_v1').catch(() => null)) || [];
  }
}

/** Çevredeki diğer kullanıcıların olaylarını getirir (yalnızca son bakıştan sonrakiler). */
export async function pullCloudEvents(lat, lon) {
  const cfg = getSupabaseCfg();
  if (!cfg || Date.now() < pausedUntil) return [];
  const me = await device();
  const keys = keysAround(lat, lon, 3200, 12);
  const half = new Date(Date.now() - 180 * 86400000).toISOString();
  const month = new Date(Date.now() - 45 * 86400000).toISOString();
  const jobs = [
    { sig: `k:${keys[0]}`, q: `type=in.(${PLACE_TYPES.join(',')})&tile_key=in.${inList(keys)}`, from: half },
    { sig: `a:${areaKey(lat, lon)}`, q: `type=in.(${HELP_TYPES.join(',')})&area_key=in.${inList(areasAround(lat, lon))}`, from: month },
  ];
  const out = [];
  await Promise.all(jobs.map(async (j) => {
    try {
      const since = sinceBy.get(j.sig) || j.from;
      const res = await fetchWithTimeout(`${cfg.url}/rest/v1/cloud_events?${j.q}&device=neq.${me.id}&created_at=gt.${encodeURIComponent(since)}&order=created_at.desc&limit=1000`, { headers: sbHeaders(cfg.key) }, 6000);
      if (res.status === 404) pausedUntil = Date.now() + 10 * 60000; // tablo henüz kurulmamış
      if (!res.ok) return;
      const rows = await res.json();
      if (rows.length) sinceBy.set(j.sig, rows[0].created_at);
      for (const r of rows) {
        const ev = parseCloudEvent(r);
        if (ev) out.push(ev);
      }
    } catch { /* çevrimdışı: sonraki turda yeniden denenir */ }
  }));
  out.sort((a, b) => a.t - b.t);
  if (out.length) {
    const map = new Map((await cachedCloudEvents()).map((e) => [e.eid, e]));
    for (const e of out) map.set(e.eid, e);
    db.set(CACHE_KEY, [...map.values()].sort((a, b) => a.t - b.t).slice(-4000)).catch(() => {});
  }
  return out;
}

export async function cachedCloudEvents() {
  return (await db.get(CACHE_KEY).catch(() => null)) || [];
}

/** Kullanıcının yeni katkısını buluta ekler; gönderilemezse kuyruklar. */
export async function pushContributionToCloud(ev, ctx = {}) {
  let rec = null;
  if (ev.type === 'addPlace' && ev.place) {
    const p = ev.place;
    rec = { table: 'cloud_places', row: { id: p.id, country_code: 'TR', tile_key: tileKey(p.lat, p.lon), name: cut(p.name, 120), cat: p.cat || 'market', lat: p.lat, lon: p.lon, addr: p.addr || '', hours: p.hours || '', source_flags: 4 } };
  } else {
    const row = buildCloudEvent(ev, ctx);
    if (row) rec = { table: 'cloud_events', row: { ...row, device: (await device()).id } };
  }
  if (!rec) return { pushed: false, queued: false };
  const r = await send(rec);
  if (r === 'retry') {
    const list = (await db.get(OUTBOX_KEY)) || [];
    list.push(rec);
    await db.set(OUTBOX_KEY, list.slice(-500));
  }
  return { pushed: r === 'ok', queued: r === 'retry' };
}

/** 'ok' gönderildi · 'retry' sonra yeniden dene · 'drop' sunucu bu kaydı kabul etmiyor */
async function send(rec) {
  const cfg = getSupabaseCfg();
  if (!cfg) return 'retry';
  try {
    const res = await fetchWithTimeout(`${cfg.url}/rest/v1/${rec.table}`, { method: 'POST', headers: sbHeaders(cfg.key, { Prefer: 'return=minimal' }), body: JSON.stringify(rec.row) }, 6000);
    if (res.ok || res.status === 409) return 'ok';
    return res.status === 400 || res.status === 422 ? 'drop' : 'retry';
  } catch {
    return 'retry';
  }
}

let flushing = false;
export async function flushCloudOutbox() {
  if (flushing || !getSupabaseCfg() || Date.now() < pausedUntil) return 0;
  flushing = true;
  try {
    const list = (await db.get(OUTBOX_KEY)) || [];
    let i = 0;
    let sent = 0;
    for (; i < list.length; i++) {
      const r = await send(list[i]);
      if (r === 'retry') break; // bağlantı ya da tablo yok: kalanlar da bekler
      if (r === 'ok') sent++;
    }
    if (i) {
      const now = (await db.get(OUTBOX_KEY)) || [];
      await db.set(OUTBOX_KEY, now.slice(i));
    }
    return sent;
  } finally {
    flushing = false;
  }
}

/** KVKK: bu cihazın buluta gönderdiği tüm katkıları siler. */
export async function deleteMyCloudData() {
  await db.set(OUTBOX_KEY, []);
  const cfg = getSupabaseCfg();
  if (!cfg) return true;
  try {
    const { secret } = await device();
    const res = await fetchWithTimeout(`${cfg.url}/rest/v1/rpc/delete_my_events`, { method: 'POST', headers: sbHeaders(cfg.key), body: JSON.stringify({ secret }) }, 8000);
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}

/**
 * Küresel Açık Ürün Kütüphanesi (OpenFoodFacts — 3.5M+ gerçek marka/barkod/paketli ürün, ücretsiz & açık lisans).
 * Yerel katalogda olmayan spesifik paketli ürün/marka arandığında 5 sn zaman aşımıyla buluttan öğrenir.
 */
export async function searchOpenFoodFacts(rawQuery, lang = 'tr') {
  const qn = norm(rawQuery);
  if (qn.length < 3) return [];
  const ck = `off_q_${qn.slice(0, 40)}`;
  try {
    const cached = await db.get(ck);
    if (cached && Date.now() - cached.t < 7 * 86400000) return cached.items;
  } catch { /* ignore */ }

  try {
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(rawQuery.trim())}&search_simple=1&action=process&json=1&page_size=5&fields=code,product_name,brands,categories_tags`;
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Pakhet/3.5 (batmazlabs.com)' } }, 5000);
    if (!res.ok) return [];
    const js = await res.json();
    const items = [];
    for (const pr of js.products || []) {
      const nm = (pr.product_name || '').trim();
      if (!nm) continue;
      const brand = (pr.brands || '').split(',')[0].trim();
      const display = brand && !norm(nm).includes(norm(brand)) ? `${brand} ${nm}` : nm;
      const tax = analyzeItem(display);
      items.push({
        id: `off_${pr.code || norm(display).replace(/ /g, '_').slice(0, 32)}`,
        name: display.slice(0, 90),
        brand,
        cats: tax.cats?.length ? tax.cats : ['market'],
        syn: [norm(nm), norm(brand)].filter(Boolean),
        source: 'openfoodfacts',
        lang,
      });
    }
    db.set(ck, { t: Date.now(), items }).catch(() => {});
    return items;
  } catch {
    return [];
  }
}

/**
 * Kendini geliştiren DB: öğrenme sinyalini (yeni SKU + Bayesian ağırlık + eş anlamlı) Supabase RPC'ye yollar (0 PII).
 */
export async function pushLearningSignalToCloud({
  skuId = '',
  name = '',
  brand = '',
  seriesKey = '',
  cats = [],
  ean = '',
  topicKey = '',
  storeBucket = '',
  isPositive = true,
  rawQuery = '',
} = {}) {
  const cfg = getSupabaseCfg();
  if (!cfg || Date.now() < pausedUntil) return false;
  try {
    const res = await fetchWithTimeout(`${cfg.url}/rest/v1/rpc/record_learning_signal`, {
      method: 'POST',
      headers: sbHeaders(cfg.key),
      body: JSON.stringify({
        p_sku_id: cut(skuId, 80),
        p_name: safeText(name, 140),
        p_brand: cut(brand, 60),
        p_series_key: cut(seriesKey, 60),
        p_cats: (cats || []).slice(0, 5),
        p_ean: String(ean || '').replace(/\D/g, '').slice(0, 14),
        p_topic_key: cut(topicKey, 64),
        p_store_bucket: cut(storeBucket, 64),
        p_is_positive: Boolean(isPositive),
        p_raw_query: safeText(rawQuery, 100),
      }),
    }, 5000);
    return res.ok;
  } catch {
    return false;
  }
}

let learningPulledAt = 0;
/** Topluluğun onayladığı yeni SKU'ları ve öğrenilmiş tahmin ağırlıklarını Supabase'den çeker (5 sn timeout). */
export async function pullCloudLearning() {
  const cfg = getSupabaseCfg();
  if (!cfg || Date.now() - learningPulledAt < 60000) return { skus: [], weights: [] };
  learningPulledAt = Date.now();
  try {
    const [rSkus, rWeights] = await Promise.all([
      fetchWithTimeout(`${cfg.url}/rest/v1/learned_skus?select=id,canonical_name,brand,series_key,cats,ean,status&order=updated_at.desc&limit=400`, { headers: sbHeaders(cfg.key) }, 5000),
      fetchWithTimeout(`${cfg.url}/rest/v1/store_signal_weights?select=topic_key,store_bucket,yes_count,no_count&order=updated_at.desc&limit=600`, { headers: sbHeaders(cfg.key) }, 5000),
    ]);
    const skus = rSkus.ok ? await rSkus.json() : [];
    const weights = rWeights.ok ? await rWeights.json() : [];
    return { skus: Array.isArray(skus) ? skus : [], weights: Array.isArray(weights) ? weights : [] };
  } catch {
    learningPulledAt = 0;
    return { skus: [], weights: [] };
  }
}

/** Barkod (EAN-8 / EAN-13) ile OpenFoodFacts canlı ürün sorgulama (5 sn zaman aşımı, çevrimdışı güvenli). */
export async function lookupBarcodeOnline(rawEan) {
  const ean = String(rawEan || '').replace(/\D/g, '');
  if (ean.length < 8 || ean.length > 14) return null;
  const ck = `ean_lookup_${ean}`;
  try {
    const cached = await db.get(ck);
    if (cached && Date.now() - cached.t < 14 * 86400000) return cached.item;
  } catch { /* ignore */ }
  for (const host of ['world.openfoodfacts.org', 'world.openbeautyfacts.org', 'world.openproductsfacts.org']) {
    try {
      const res = await fetchWithTimeout(
        `https://${host}/api/v2/product/${ean}.json?fields=code,product_name,product_name_tr,brands,quantity`,
        { headers: { 'User-Agent': 'Pakhet/3.8 (batmazlabs.com)' } },
        4500,
      );
      if (!res.ok) continue;
      const js = await res.json();
      if (js.status !== 1 || !js.product) continue;
      const pr = js.product;
      const rawName = (pr.product_name_tr || pr.product_name || '').trim();
      if (!rawName) continue;
      const brand = (pr.brands || '').split(',')[0].trim();
      const qty = (pr.quantity || '').trim();
      let name = brand && !norm(rawName).includes(norm(brand)) ? `${brand} ${rawName}` : rawName;
      if (qty && !norm(name).includes(norm(qty))) name = `${name} ${qty}`;
      const tax = analyzeItem(name);
      const item = {
        id: `ean_${ean}`,
        barcode: ean,
        name: name.slice(0, 100),
        brand,
        cats: tax.cats?.length ? tax.cats : ['market'],
        source: host,
      };
      db.set(ck, { t: Date.now(), item }).catch(() => {});
      return item;
    } catch { /* try next host */ }
  }
  return null;
}
