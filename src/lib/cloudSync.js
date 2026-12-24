// Pakhet Çift Yönlü Bulut Senkronizasyonu (Supabase Bölgesel Parçalama + OpenFoodFacts 3.5M+ Küresel Ürün API)
// - Okuma (Cloud -> Cihaz): Kullanıcının bulunduğu ülke ve 2 km'lik karelere ait dükkan/stok/ürün verilerini çeker.
// - Yazma (Cihaz -> Cloud): Yeni ürün, stok, puan ve dükkan katkıları çevrimdışı kuyrukla buluta kaydedilir.
// - Küresel Paketli Ürün Araması: OpenFoodFacts açık API'sinden (3.5M+ ürün) marka/model ürün sorgular.
import * as db from './db.js';
import { fetchWithTimeout } from './net.js';
import { tileKey, keysAround, resolveCountryShard } from './tiles.js';
import { analyzeItem } from './taxonomy.js';
import { norm } from './text.js';

const OUTBOX_KEY = 'pakhet_cloud_outbox_v1';
const pulledRegions = new Set();

function getSupabaseCfg() {
  if (typeof window === 'undefined') return null;
  const url = window.PAKHET_SUPABASE_URL || '';
  const key = window.PAKHET_SUPABASE_ANON_KEY || '';
  if (!url || !key) return null;
  return { url: url.replace(/\/+$/, ''), key };
}

function sbHeaders(key, extra = {}) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

/**
 * Kullanıcının bulunduğu ülke ve bölge kareleri (ör. Afyon'daysa yalnızca Afyon kareleri) için
 * Supabase bulut kütüphanesinden güncel dükkan, stok ve öğrenilmiş ürünleri çeker.
 */
export async function pullCloudRegion(lat, lon, S, nearestMahFn, { countryHint = '' } = {}) {
  const cfg = getSupabaseCfg();
  if (!cfg) return { places: 0, offers: 0, products: 0, offline: true };

  const cc = resolveCountryShard(lat, lon, countryHint).toUpperCase();
  const keys = keysAround(lat, lon, 3200, 12);
  const sig = `${cc}:${keys[0]}`;
  if (pulledRegions.has(sig)) return { places: 0, offers: 0, products: 0, cached: true };
  pulledRegions.add(sig);

  const inFilter = `(${keys.map((k) => `"${k}"`).join(',')})`;
  let addedPlaces = 0;
  let addedOffers = 0;
  let addedProducts = 0;

  try {
    const [plRes, ofRes, catRes] = await Promise.all([
      fetchWithTimeout(`${cfg.url}/rest/v1/cloud_places?country_code=eq.${cc}&tile_key=in.${encodeURIComponent(inFilter)}&limit=300`, {
        headers: sbHeaders(cfg.key),
      }, 5000),
      fetchWithTimeout(`${cfg.url}/rest/v1/cloud_offers?country_code=eq.${cc}&tile_key=in.${encodeURIComponent(inFilter)}&limit=400`, {
        headers: sbHeaders(cfg.key),
      }, 5000),
      fetchWithTimeout(`${cfg.url}/rest/v1/cloud_catalog?country_code=in.(${cc},GLOBAL)&order=uses_count.desc&limit=200`, {
        headers: sbHeaders(cfg.key),
      }, 5000),
    ]);

    if (plRes.ok) {
      const rows = await plRes.json();
      for (const r of rows) {
        if (!r.id || S.placeById.has(r.id)) continue;
        const p = {
          id: r.id, name: r.name, cat: r.cat, lat: r.lat, lon: r.lon,
          brand: r.brand || '', cuisine: r.cuisine || '', addr: r.addr || '', hours: r.hours || '',
          mah: nearestMahFn(r.lat, r.lon), src: r.source_flags || 4, cloud: true,
        };
        S.places.push(p);
        S.placeById.set(p.id, p);
        addedPlaces++;
      }
    }

    if (catRes.ok) {
      const rows = await catRes.json();
      for (const r of rows) {
        if (!r.id || S.learnedCatalog.has(r.id)) continue;
        const item = {
          id: r.id, name: r.canonical_name, cats: r.cats || [], syn: r.synonyms || [],
          learned: true, cloud: true, uses: r.uses_count || 1,
        };
        S.learnedCatalog.set(r.id, item);
        S.customProducts.set(r.id, item);
        addedProducts++;
      }
    }

    if (ofRes.ok) {
      const rows = await ofRes.json();
      for (const r of rows) {
        if (!r.offer_key || S.offers.has(r.offer_key)) continue;
        const ts = new Date(r.last_seen_at || Date.now()).getTime();
        const o = {
          key: r.offer_key,
          placeId: r.place_id,
          productId: r.product_id,
          confirms: [{ u: 'cloud', t: ts, stock: r.stock_count, note: r.stock_note || '' }],
          ratings: r.rating_count > 0 ? [{ u: 'cloud', t: ts, r: +(r.rating_sum / r.rating_count).toFixed(1), text: '' }] : [],
          reports: [],
          stockLog: r.stock_count != null ? [{ u: 'cloud', t: ts, count: r.stock_count, note: r.stock_note || '' }] : [],
          closed: false,
          cloud: true,
        };
        S.offers.set(r.offer_key, o);
        const arr = S.offersByProduct.get(r.product_id) || [];
        arr.push(o);
        S.offersByProduct.set(r.product_id, arr);
        addedOffers++;
      }
    }
  } catch {
    pulledRegions.delete(sig); // Çevrimdışıysa daha sonra tekrar denenebilsin
  }

  return { places: addedPlaces, offers: addedOffers, products: addedProducts };
}

/**
 * Kullanıcının yeni dükkan / ürün / stok / puan katkısını bulut kütüphanesine yazar.
 * İnternet yoksa çevrimdışı giden kutusuna (outbox) kuyruklar.
 */
export async function pushContributionToCloud(ev, { place = null, countryHint = '' } = {}) {
  const rec = buildCloudPayload(ev, place, countryHint);
  if (!rec) return { pushed: false, queued: false };

  const cfg = getSupabaseCfg();
  if (!cfg) {
    await enqueueOutbox(rec);
    return { pushed: false, queued: true };
  }
  try {
    const res = await fetchWithTimeout(`${cfg.url}/rest/v1/${rec.table}`, {
      method: 'POST',
      headers: sbHeaders(cfg.key, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(rec.row),
    }, 5000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { pushed: true, queued: false };
  } catch {
    await enqueueOutbox(rec);
    return { pushed: false, queued: true };
  }
}

export function buildCloudPayload(ev, place, countryHint = '') {
  if (!ev?.type) return null;
  if (ev.type === 'addPlace' && ev.place) {
    const p = ev.place;
    const cc = resolveCountryShard(p.lat, p.lon, countryHint).toUpperCase();
    return {
      table: 'cloud_places',
      row: {
        id: p.id,
        country_code: cc,
        tile_key: tileKey(p.lat, p.lon),
        name: String(p.name || '').slice(0, 120),
        cat: p.cat || 'market',
        lat: p.lat,
        lon: p.lon,
        addr: p.addr || '',
        hours: p.hours || '',
        source_flags: 4,
      },
    };
  }
  if ((ev.type === 'confirm' || ev.type === 'stock' || ev.type === 'rate') && place) {
    const cc = resolveCountryShard(place.lat, place.lon, countryHint).toUpperCase();
    return {
      table: 'cloud_offers',
      row: {
        offer_key: `${ev.placeId}|${ev.productId}`,
        place_id: ev.placeId,
        product_id: ev.productId,
        product_name: String(ev.name || ev.productId).slice(0, 140),
        country_code: cc,
        tile_key: tileKey(place.lat, place.lon),
        stock_count: ev.stock ?? ev.count ?? null,
        stock_note: String(ev.note || ev.text || '').slice(0, 180),
        rating_sum: ev.r || 0,
        rating_count: ev.r ? 1 : 0,
        confirm_count: 1,
        last_seen_at: new Date().toISOString(),
      },
    };
  }
  if (ev.type === 'help' && ev.lat != null && ev.lon != null) {
    const cc = resolveCountryShard(ev.lat, ev.lon, countryHint).toUpperCase();
    return {
      table: 'cloud_help_calls',
      row: {
        id: ev.id,
        country_code: cc,
        tile_key: tileKey(ev.lat, ev.lon),
        lat: ev.lat,
        lon: ev.lon,
        query_text: String(ev.text || '').slice(0, 140),
        product_id: ev.productId || null,
        waiters_count: 1,
        status: 'open',
      },
    };
  }
  return null;
}

async function enqueueOutbox(rec) {
  try {
    const list = (await db.get(OUTBOX_KEY)) || [];
    list.push({ ...rec, queuedAt: Date.now() });
    await db.set(OUTBOX_KEY, list.slice(-150));
  } catch { /* ignore */ }
}

export async function flushCloudOutbox() {
  const cfg = getSupabaseCfg();
  if (!cfg) return 0;
  const list = (await db.get(OUTBOX_KEY)) || [];
  if (!list.length) return 0;
  const keep = [];
  let sent = 0;
  for (const item of list) {
    try {
      const res = await fetchWithTimeout(`${cfg.url}/rest/v1/${item.table}`, {
        method: 'POST',
        headers: sbHeaders(cfg.key, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify(item.row),
      }, 5000);
      if (res.ok) sent++;
      else keep.push(item);
    } catch {
      keep.push(item);
    }
  }
  await db.set(OUTBOX_KEY, keep);
  return sent;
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
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Pakhet/3.4 (batmazlabs.com)' } }, 5000);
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
        cats: tax.cats?.length ? tax.cats : ['market', 'bufe'],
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
