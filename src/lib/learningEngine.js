// Pakhet Kendini Geliştiren Veritabanı & Öğrenme Motoru (Self-Evolving DB)
//
// Her gerçek kullanıcı hareketinden 4 şey öğrenir (100% çevrimdışı çalışır, Supabase ile eşitlenir):
// 1. Yeni SKU Doğumu: Katalogda olmayan model ("Beko BM 4144") bulunduğunda topluluk SKU'su olur
//    (2+ farklı kullanıcı teyidiyle 'approved', tek kullanıcıyla 'pending' -> spam korumalı).
// 2. Kardeş Seri Hafızası: "Beko BM 4044" bir bayide teyit edildiyse, "Beko BM 4144" aramasında o bayi öne çıkar.
// 3. Kendini Eğiten Tahmin Ağırlıkları (Bayesian Yes/No): Sürekli "Var" çıkan dükkan-kategori eşleşmesi güçlenir,
//    sürekli "Yok" yiyen eşleşme otomatik bastırılır.
// 4. Barkod (EAN) Hafızası: Raftan okutulan barkodları saklar, sonraki taramada 1 saniyede tanır.
import * as db from './db.js';
import { resolveModelQuery } from './modelResolver.js';
import { chainOf } from '../data/assortment.js';
import { norm, squashRepeats } from './text.js';

const STORAGE_KEY = 'pakhet_learning_v1';
const sq = (s) => squashRepeats(norm(s || ''));

export const L = {
  skus: new Map(),         // id -> { id, name, brand, seriesKey, cats[], barcode, confirmers[], status, places[], updatedAt }
  weights: new Map(),      // `${topicKey}|${bucket}` -> { yes, no, updatedAt }
  seriesPlaces: new Map(), // seriesKey -> Set(placeId)
  barcodes: new Map(),     // ean -> skuId
  synonyms: new Map(),     // normQuery -> skuId
};

function storeBucket(pl) {
  if (!pl) return 'unknown';
  const ch = chainOf(pl);
  if (ch?.id) return `chain:${sq(ch.id)}`;
  if (pl.brand) return `brand:${sq(pl.brand)}`;
  return `cat:${pl.cat || 'other'}`;
}

export function topicKeyFor(name, productId = null) {
  const m = resolveModelQuery(name || '');
  if (m?.topicKey) return m.topicKey;
  if (productId && !String(productId).startsWith('c_')) return `prod:${productId}`;
  const s = sq(name || '');
  return s ? `q:${s.slice(0, 48)}` : '';
}

function makeSkuId(name, barcode = '') {
  if (barcode && /^\d{8,14}$/.test(barcode)) return `ean_${barcode}`;
  const s = sq(name).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 36);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `usr_${s.slice(0, 22)}_${(h >>> 0).toString(36).slice(0, 5)}`;
}

let saveTimer = null;
function schedulePersist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    persistLearning().catch(() => {});
  }, 250);
}

export async function persistLearning() {
  const payload = {
    skus: [...L.skus.values()],
    weights: [...L.weights.entries()],
    seriesPlaces: [...L.seriesPlaces.entries()].map(([k, set]) => [k, [...set]]),
    barcodes: [...L.barcodes.entries()],
    synonyms: [...L.synonyms.entries()],
  };
  await db.set(STORAGE_KEY, payload);
}

export async function initLearning() {
  const saved = await db.get(STORAGE_KEY);
  L.skus.clear();
  L.weights.clear();
  L.seriesPlaces.clear();
  L.barcodes.clear();
  L.synonyms.clear();
  if (!saved) return;
  for (const s of saved.skus || []) if (s?.id) L.skus.set(s.id, s);
  for (const [k, v] of saved.weights || []) L.weights.set(k, v);
  for (const [k, arr] of saved.seriesPlaces || []) L.seriesPlaces.set(k, new Set(arr || []));
  for (const [k, v] of saved.barcodes || []) L.barcodes.set(k, v);
  for (const [k, v] of saved.synonyms || []) L.synonyms.set(k, v);
}

/**
 * Bir ürün dükkanda doğrulandığında / çağrı çözüldüğünde / barkod okutulduğunda sistemi eğitir.
 */
export function recordDiscovery({ name, productId = null, place = null, userId = 'me', barcode = '', rawQuery = '', trusted = false } = {}) {
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2) return null;
  const m = resolveModelQuery(cleanName);
  const id = productId || makeSkuId(cleanName, barcode);
  const existing = L.skus.get(id);
  const cats = new Set(existing?.cats || []);
  if (place?.cat) cats.add(place.cat);
  for (const c of m?.cats || []) cats.add(c);

  const confirmers = new Set(existing?.confirmers || []);
  confirmers.add(userId || 'me');
  const places = new Set(existing?.places || []);
  if (place?.id) places.add(place.id);

  const status = trusted || confirmers.size >= 2 ? 'approved' : (existing?.status || 'pending');
  const sku = {
    id,
    name: existing?.name || cleanName,
    brand: existing?.brand || m?.brand || '',
    seriesKey: existing?.seriesKey || m?.seriesKey || '',
    cats: [...cats],
    barcode: barcode || existing?.barcode || '',
    confirmers: [...confirmers],
    places: [...places],
    status,
    updatedAt: Date.now(),
  };
  L.skus.set(id, sku);

  if (sku.barcode) L.barcodes.set(sku.barcode, id);
  if (rawQuery && sq(rawQuery) !== sq(sku.name)) L.synonyms.set(sq(rawQuery), id);
  if (sku.seriesKey && place?.id) {
    let set = L.seriesPlaces.get(sku.seriesKey);
    if (!set) L.seriesPlaces.set(sku.seriesKey, (set = new Set()));
    set.add(place.id);
  }

  // Pozitif ağırlık güncellemesi (topic <-> storeBucket)
  if (place) {
    const tk = topicKeyFor(cleanName, productId);
    const bk = storeBucket(place);
    if (tk) bumpWeight(`${tk}|${bk}`, 1, 0);
    if (place.cat && tk) bumpWeight(`${tk}|cat:${place.cat}`, 1, 0);
  }
  schedulePersist();
  return sku;
}

/**
 * "Burada yok" veya çağrıdaki "Burada da yok" sinyalinden negatif ağırlık öğrenir.
 */
export function recordNegativeSignal({ name = '', productId = null, place = null } = {}) {
  if (!place) return;
  const tk = topicKeyFor(name, productId);
  if (!tk) return;
  const bk = storeBucket(place);
  bumpWeight(`${tk}|${bk}`, 0, 1);
  if (place.cat) bumpWeight(`${tk}|cat:${place.cat}`, 0, 1);
  schedulePersist();
}

function bumpWeight(key, dy, dn) {
  const cur = L.weights.get(key) || { yes: 0, no: 0, updatedAt: 0 };
  cur.yes += dy;
  cur.no += dn;
  cur.updatedAt = Date.now();
  L.weights.set(key, cur);
}

/**
 * Öğrenilmiş Bayesian ağırlık çarpanı (0.58 - 1.42 arası).
 * Yeterli sinyal yoksa nötr 1.0 döner.
 */
export function getLearnedWeightBoost(topicKey, pl) {
  if (!topicKey || !pl) return 1.0;
  const bk = storeBucket(pl);
  const w1 = L.weights.get(`${topicKey}|${bk}`);
  const w2 = pl.cat ? L.weights.get(`${topicKey}|cat:${pl.cat}`) : null;
  const yes = (w1?.yes || 0) * 1.5 + (w2?.yes || 0) * 0.6;
  const no = (w1?.no || 0) * 1.5 + (w2?.no || 0) * 0.6;
  if (yes + no < 0.5) return 1.0;
  // Laplace düzleştirilmiş oran (prior = 0.5)
  const p = (yes + 2) / (yes + no + 4);
  return Math.max(0.58, Math.min(1.42, 0.58 + p * 0.84));
}

/**
 * Aynı seriden (örn. "beko|bm") bir modelin daha önce doğrulandığı dükkan ID'lerini döndürür.
 */
export function findSeriesConfirmedPlaces(seriesKey) {
  if (!seriesKey) return new Set();
  return L.seriesPlaces.get(seriesKey) || new Set();
}

/**
 * Yerel öğrenilmiş barkod sözlüğünde EAN arar.
 */
export function lookupBarcodeLocal(ean) {
  const clean = String(ean || '').replace(/\D/g, '');
  if (!clean) return null;
  const id = L.barcodes.get(clean);
  return id ? L.skus.get(id) || null : null;
}

/**
 * Buluttan gelen topluluk öğrenme sinyallerini (learned_skus + store_signal_weights) yerel hafızayla birleştirir.
 */
export function mergeCloudLearning({ skus = [], weights = [] } = {}) {
  let added = 0;
  for (const r of skus) {
    if (!r?.id || !r?.canonical_name) continue;
    const prev = L.skus.get(r.id);
    if (!prev || (r.status === 'approved' && prev.status !== 'approved')) {
      L.skus.set(r.id, {
        id: r.id,
        name: r.canonical_name,
        brand: r.brand || '',
        seriesKey: r.series_key || '',
        cats: Array.isArray(r.cats) ? r.cats : [],
        barcode: r.ean || '',
        confirmers: prev?.confirmers || ['cloud'],
        places: prev?.places || [],
        status: r.status || 'approved',
        updatedAt: Date.now(),
      });
      if (r.ean) L.barcodes.set(r.ean, r.id);
      added++;
    }
  }
  for (const w of weights) {
    if (!w?.topic_key || !w?.store_bucket) continue;
    const k = `${w.topic_key}|${w.store_bucket}`;
    const cur = L.weights.get(k) || { yes: 0, no: 0, updatedAt: 0 };
    cur.yes = Math.max(cur.yes, Number(w.yes_count) || 0);
    cur.no = Math.max(cur.no, Number(w.no_count) || 0);
    cur.updatedAt = Date.now();
    L.weights.set(k, cur);
  }
  if (added || weights.length) schedulePersist();
  return added;
}

export function learningSummary() {
  let approved = 0;
  for (const s of L.skus.values()) if (s.status === 'approved') approved++;
  return {
    learnedSkus: L.skus.size,
    approvedSkus: approved,
    weightPairs: L.weights.size,
    seriesFamilies: L.seriesPlaces.size,
    barcodes: L.barcodes.size,
  };
}
