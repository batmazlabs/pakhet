// Pakhet uygulama durumu: Türkiye dükkan kareleri + kullanıcı katkıları (kendi cihazı + buluttan gelenler)
// + kendi kendini güncelleyen ürün kütüphanesi + stok, çağrı, seviye ve esnaf takibi.
// Burada hiçbir uydurma kullanıcı, yorum veya çağrı üretilmez; tahminler yalnızca data/assortment.js'ten gelir.
import * as db from './db.js';
import { clearVault } from './vault.js';
import { CATEGORIES, PRODUCT_BY_ID, isFoodProduct } from '../data/catalog.js';
import { chainOf } from '../data/assortment.js';
import { analyzeItem, detectSpecialties, detectDominantDomain } from './taxonomy.js';
import { computeScores, isTrusted } from './engine.js';
import { syncLivePlacesAt, reverseGeocodeArea } from './livePlaces.js';
import { loadIndex, keysAround, keysInBounds, ensureTiles } from './tiles.js';
import {
  pullCloudRegion,
  pushContributionToCloud,
  pushLearnedProductToCloud,
  pushLearningSignalToCloud,
  pullCloudLearning,
  flushCloudOutbox,
  pullCloudEvents,
  cachedCloudEvents,
  deleteMyCloudData,
  syncMyProfileToCloud,
  pullCloudProfiles,
} from './cloudSync.js';
import {
  initLearning,
  recordDiscovery,
  recordNegativeSignal,
  mergeCloudLearning,
  topicKeyFor,
} from './learningEngine.js';
import { resolveModelQuery } from './modelResolver.js';
import { distance } from './geo.js';
import { norm, matchScore } from './text.js';
import {
  XP, levelOf, combineTitle, emptyStats, noteActivity, badgesFrom, badgeProgressFrom, pinLevel, freshness, TITLE_RULES,
  bountyInfo, computeTrust, PLACE_CLOSE_REPORTS, PLACE_AUTOCLOSE_REPORTS, MERCHANT_PRODUCT_THRESHOLD,
  MERCHANT_BONUS, MERCHANT_RECOVER,
} from './game.js';

export const DEFAULT_SETTINGS = {
  geofence: true,
  geofenceM: 50,
  voice: true,
  mode: 'foot',
  mapStyle: 'city', // 'city' | 'night' | 'satellite'
  onboarded: false,
  kvkkAccepted: false,
  kvkkAt: null,
  bgNotify: true,
  nearbyNotify: true,
  habitVaultConsent: false, // KVKK Açık Rıza: Şifreli yerel alışveriş/ziyaret kasası (isteğe bağlı)
  knownMahs: [],
  showWorkOnProfile: true,
  lastSearch: null, // { q, t, count }
  trackFilter: 'all', // 'all' | 'product' | 'food'
  premium: false,
  merchantPro: false,
  activeSku: '',
  accountRole: 'explorer', // 'explorer' (Kaşif) | 'merchant' (Esnaf / İşletme)
  merchantAccount: null, // { appId, placeId, placeName, companyTitle, taxKind, taxMasked, taxOffice, status }
  promoCode: '',
  isAdmin: false,
  lang: 'auto', // 'auto' = Türkçe
  installedAt: 0,
  lastReviewPromptAt: 0,
  updateSnoozeUntil: 0,
  lastAdAt: 0,
  dailyCalls: { date: '', count: 0 },
};

export const S = {
  meta: null,
  places: [],
  placeById: new Map(),
  mahalle: [],
  districts: [],
  center: [41.0082, 28.9784],
  liveArea: { mah: '', district: '', province: '' },
  liveCount: 0,
  offers: new Map(),
  offersByProduct: new Map(), // productId -> Offer[] (hızlı harita/arama indeksi)
  users: new Map(),
  help: new Map(),
  placeReports: new Map(),
  closedPlaces: new Set(),
  reviewed: new Map(),
  entrances: new Map(),
  customProducts: new Map(),
  learnedCatalog: new Map(), // kullanıcı girdilerinden öğrenilen ürünler
  merchants: new Map(), // placeId -> { role: 'owner'|'staff', placeName, t }
  merchantDismissed: new Set(),
  photos: new Map(),
  events: [],
  remote: new Map(), // buluttan gelen, başka kullanıcılara ait katkılar (eid -> olay)
  cloudProfiles: new Map(), // c_<device> -> { u, nick, avatarConfig, xp, level, title, province, district }
  absents: new Map(), // `${placeId}|${productId}` -> [{ u, t }] "burada yok" diyenler
  me: null,
  settings: { ...DEFAULT_SETTINGS },
  scores: null,
  stats: new Map(),
  titles: new Map(),
  specialties: new Map(),
  placeTop: new Map(),
  pos: null,
  listeners: new Set(),
  locIndex: new Map(), // veri setindeki yerleşim kimliği -> S.mahalle sırası
  pending: [], // dükkanı henüz yüklenmemiş katkılar
  merchantTL: new Map(),
};

export function onChange(fn) {
  S.listeners.add(fn);
  return () => S.listeners.delete(fn);
}
function emit() {
  for (const fn of S.listeners) fn();
}

let loadPromise = null;
/** Türkiye dükkan dizinini bağlar. İnternet yoksa son indirilen dizin kullanılır. */
export async function loadData() {
  if (S.meta) return;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const idx = await loadIndex();
    if (idx) S.meta = { ...idx, remoteTiles: true };
  })();
  try {
    await loadPromise;
  } finally {
    loadPromise = null;
  }
}

/** Bir karenin dükkan ve yerleşimlerini duruma ekler, yeni dükkanları döndürür. */
function addTileData(data) {
  for (const [gid, row] of Object.entries(data.l || {})) {
    if (S.locIndex.has(gid)) continue;
    let dIdx = -1;
    if (row[3]) {
      dIdx = S.districts.indexOf(row[3]);
      if (dIdx < 0) {
        dIdx = S.districts.length;
        S.districts.push(row[3]);
      }
    }
    S.locIndex.set(gid, S.mahalle.length);
    S.mahalle.push([row[0], row[1], row[2], dIdx]);
  }
  const fresh = [];
  for (const r of data.p || []) {
    if (S.placeById.has(r[0])) continue;
    const p = { id: r[0], name: r[1], cat: r[2], lat: r[3], lon: r[4], mah: r[5] >= 0 ? (S.locIndex.get(String(r[5])) ?? -1) : -1, addr: r[6], hours: r[7], src: r[8], brand: r[9] || '' };
    // Kaynak haritada türü yanlış yazılmış zincir şubeleri (Madame Coco "hırdavat" gibi) kendi türüne alınır
    const chain = chainOf(p);
    if (chain && CATEGORIES[chain.tur]) p.cat = chain.tur;
    S.places.push(p);
    S.placeById.set(p.id, p);
    fresh.push(p);
  }
  return fresh;
}

/** Yeni yüklenen dükkanlara, dükkanı yüklenmeden gelmiş katkıları uygular. */
function integratePlaces(fresh) {
  if (!fresh.length) return;
  const ids = new Set(fresh.map((p) => p.id));
  const still = [];
  const ready = [];
  for (const ev of S.pending) (ids.has(ev.placeId) ? ready : still).push(ev);
  S.pending = still;
  for (const ev of ready) apply(ev);
}

let recomputeTimer = null;
function scheduleRecompute() {
  clearTimeout(recomputeTimer);
  recomputeTimer = setTimeout(() => {
    recompute();
    emit();
  }, 150);
}

export async function init() {
  const rawEvents = (await db.get('events')) || [];
  // Eski sürümlerden (v3.4.x) kalmış olabilecek demo/simülasyon kayıtlarını temizle, kullanıcının kendi kayıtlarını koru
  S.events = rawEvents.filter((e) => e && !e.demo && !e.sim && (!e.u || e.u === 'me'));
  if (S.events.length !== rawEvents.length) db.set('events', S.events).catch(() => {});
  db.delPrefix('demo:').catch(() => {});
  db.delPrefix('sim:').catch(() => {});
  S.me = (await db.get('me')) || { nick: '', avatar: null, title: '', createdAt: Date.now() };
  const savedSettings = (await db.get('settings')) || {};
  if (savedSettings.geofenceM === 150) savedSettings.geofenceM = 50;
  if (!savedSettings.installedAt) {
    savedSettings.installedAt = Date.now();
    db.set('settings', { ...DEFAULT_SETTINGS, ...savedSettings }).catch(() => {});
  }
  S.settings = { ...DEFAULT_SETTINGS, ...savedSettings };
  const learned = (await db.get('learnedCatalog')) || [];
  S.learnedCatalog = new Map(learned.map((p) => [p.id, p]));
  await initLearning();
  const photoIds = S.events.map((e) => e.photo).filter(Boolean);
  for (const id of photoIds) {
    const d = await db.get(`photo:${id}`);
    if (d) S.photos.set(id, d);
  }
  for (const ev of await cachedCloudEvents()) S.remote.set(ev.eid, ev);
  rebuild();
}

export function meUser() {
  return {
    id: 'me',
    nick: S.me?.nick || 'Sen',
    avatar: S.me?.avatar || null,
    avatarConfig: S.me?.avatarConfig || null,
    emoji: '🧭',
    color: '#A31621',
    baseXp: S.me?.bonusXp || 0,
  };
}

export function productOf(id) {
  const hit = PRODUCT_BY_ID[id] || S.learnedCatalog.get(id) || S.customProducts.get(id);
  if (hit) return hit;
  const clean = String(id || '').replace(/^c_/, '').replace(/_/g, ' ').trim();
  const nice = clean ? clean[0].toLocaleUpperCase('tr-TR') + clean.slice(1) : 'Ürün';
  return { id, name: nice, cats: [], syn: [] };
}
export function allProducts() {
  const seen = new Set(Object.keys(PRODUCT_BY_ID));
  const out = [...Object.values(PRODUCT_BY_ID)];
  for (const p of S.learnedCatalog.values()) if (!seen.has(p.id)) { seen.add(p.id); out.push(p); }
  for (const p of S.customProducts.values()) if (!seen.has(p.id)) { seen.add(p.id); out.push(p); }
  return out;
}

export const placeOf = (id) => S.placeById.get(id);
const AV = ['🧭', '🦊', '🐢', '🦉', '🐝', '🦔', '🐬', '🐧'];
/** Başka kullanıcılar: ad bilgisi buluta hiç gitmez; takma kimliğin son 4 hanesi gösterilir. */
export function userOf(id) {
  const hit = S.users.get(id);
  if (hit) return hit;
  const cp = S.cloudProfiles.get(id);
  if (cp) {
    const u = { id, nick: cp.nick, avatarConfig: cp.avatarConfig || null, emoji: '🦁', color: '#A31621' };
    S.users.set(id, u);
    return u;
  }
  const tail = String(id || '').replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase() || '0000';
  const u = { id, nick: `Avcı ${tail}`, emoji: AV[parseInt(tail, 36) % AV.length || 0], color: '#7C6A6E' };
  S.users.set(id, u);
  return u;
}
export const mahName = (i) => (i >= 0 && S.mahalle[i] ? S.mahalle[i][0] : '');
export const districtOfMah = (i) => (i >= 0 && S.mahalle[i] && S.mahalle[i][3] >= 0 ? S.districts[S.mahalle[i][3]] : '');

function indexOffer(o) {
  let arr = S.offersByProduct.get(o.productId);
  if (!arr) {
    arr = [];
    S.offersByProduct.set(o.productId, arr);
  }
  if (!arr.includes(o)) arr.push(o);
}

function rebuildOfferIndex() {
  S.offersByProduct = new Map();
  for (const o of S.offers.values()) indexOffer(o);
}

function getOffer(placeId, productId) {
  const key = `${placeId}|${productId}`;
  let o = S.offers.get(key);
  if (!o) {
    o = { key, placeId, productId, confirms: [], ratings: [], reports: [], stockLog: [], closed: false };
    S.offers.set(key, o);
    indexOffer(o);
  }
  return o;
}

export function customProductId(name) {
  return `c_${norm(name).replace(/ /g, '_')}`;
}

/**
 * Kullanıcı girdisinden ürün kütüphanesini otomatik günceller & taksonomi ağacına yerleştirir.
 */
export function learnProduct(name, { productId = null, placeCat = null, persist = true, syncCloud = true, syn = [], brand = '' } = {}) {
  const clean = String(name || '').trim();
  if (!clean || clean.length < 2) return null;
  const id = productId || customProductId(clean);
  if (PRODUCT_BY_ID[id]) return PRODUCT_BY_ID[id];
  const tax = analyzeItem(clean, { productId: id, placeCat });
  const existing = S.learnedCatalog.get(id) || S.customProducts.get(id);
  const synSet = new Set([...(existing?.syn || []), ...syn.map((x) => norm(x)), norm(clean)].filter(Boolean));
  const catSet = new Set([...(existing?.cats || []), ...(placeCat ? [placeCat] : []), ...tax.cats]);
  const item = {
    id,
    name: existing?.name || clean,
    brand: existing?.brand || brand || '',
    cats: [...catSet].slice(0, 6),
    syn: [...synSet].slice(0, 8),
    track: tax.track,
    taxonomy: tax,
    learned: true,
    uses: (existing?.uses || 0) + 1,
    updatedAt: Date.now(),
  };
  S.customProducts.set(id, item);
  S.learnedCatalog.set(id, item);
  if (persist) {
    db.set('learnedCatalog', [...S.learnedCatalog.values()]).catch(() => {});
    if (syncCloud && !existing) {
      pushLearnedProductToCloud(item).catch(() => {});
    }
  }
  return item;
}

function ensureCustom(productId, name, place) {
  if (!productId || PRODUCT_BY_ID[productId]) return;
  if (!S.customProducts.has(productId)) {
    learnProduct(name || productId.replace(/^c_/, '').replace(/_/g, ' '), { productId, placeCat: place?.cat || null, persist: false });
  }
}

export function rebuild() {
  S.offers = new Map();
  S.help = new Map();
  S.placeReports = new Map();
  S.closedPlaces = new Set();
  S.reviewed = new Map();
  S.entrances = new Map();
  S.merchants = new Map();
  S.merchantDismissed = new Set();
  S.absents = new Map();
  S.customProducts = new Map(S.learnedCatalog);
  const keepPlaces = S.places.filter((p) => !p.user || p.cloud);
  S.placeById = new Map(keepPlaces.map((p) => [p.id, p]));
  S.places = keepPlaces;

  S.users = new Map([['me', meUser()]]);
  S.pending = [];
  for (const ev of [...S.events, ...S.remote.values()].sort((a, b) => a.t - b.t)) apply(ev);
  rebuildOfferIndex();
  recompute();
}

/**
 * Çevredeki dükkanları yükler: önce Türkiye veri karelerinden, kare verisi yoksa canlı OpenStreetMap'ten.
 * bounds verilirse haritada görünen alan yüklenir.
 */
export async function syncLiveAround(lat, lon, { updateArea = false, radiusM = 2200, bounds = null, lang = 'tr', forceOverpass = false } = {}) {
  let fresh = [];
  let tilesOk = false;
  if (!S.meta) await loadData().catch(() => {});
  if (S.meta?.remoteTiles) {
    const keys = bounds ? keysInBounds(...bounds) : keysAround(lat, lon, radiusM);
    try {
      const r = await ensureTiles(keys, (key, data) => fresh.push(...addTileData(data)));
      tilesOk = r.failed < Math.max(1, r.requested);
    } catch { /* ağ hatası */ }
  }
  pullCloudRegion(lat, lon, S, nearestMah, (item) => {
    learnProduct(item.name, { productId: item.id, placeCat: item.cats?.[0] || null, syn: item.syn || [], brand: item.brand || '', persist: true, syncCloud: false });
  }).then((cr) => {
    if (cr.places || cr.products) scheduleRecompute();
  }).catch(() => {});
  refreshCommunity(lat, lon).catch(() => {});
  let res = { added: fresh.length };
  integratePlaces(fresh);
  if (fresh.length) scheduleRecompute();
  // Bölgede paketli veri azsa veya harita uzak bir bölgeye kaydırıldıysa canlı OpenStreetMap'ten çek
  let nearCount = 0;
  for (const p of S.places) {
    if (Math.abs(p.lat - lat) < 0.012 && Math.abs(p.lon - lon) < 0.016) {
      nearCount++;
      if (nearCount >= 18) break;
    }
  }
  if (forceOverpass || (nearCount < 18 && !tilesOk)) {
    try {
      const ovRadius = Math.min(4500, Math.max(1500, radiusM));
      res = await syncLivePlacesAt(lat, lon, S, nearestMah, { radius: ovRadius });
      if (res.added > 0) {
        S.liveCount += res.added;
        scheduleRecompute();
      }
    } catch { /* ignore */ }
  }
  if (updateArea) {
    const area = await reverseGeocodeArea(lat, lon, lang);
    if (area) {
      S.liveArea = {
        mah: area.mah || S.liveArea.mah,
        district: area.district || S.liveArea.district,
        province: area.province || S.liveArea.province,
        countryCode: area.countryCode || S.liveArea.countryCode || '',
      };
      emit();
    }
  }
  return { added: (fresh.length || 0) + (res.added || 0) };
}

/** Çevredeki diğer kullanıcıların katkı ve çağrılarını buluttan alır (append-only olaylar + anonim liderlik profilleri + kendini geliştiren öğrenme sinyalleri). */
export async function refreshCommunity(lat, lon, { onCallUpdate = null } = {}) {
  flushCloudOutbox().catch(() => {});
  const [list, profs, learned] = await Promise.all([
    pullCloudEvents(lat, lon),
    pullCloudProfiles(),
    pullCloudLearning(),
  ]);
  let n = 0;
  for (const ev of list) {
    if (S.remote.has(ev.eid)) continue;
    S.remote.set(ev.eid, ev);
    apply(ev);
    n++;
    if (typeof onCallUpdate === 'function' && (ev.type === 'answer' || ev.type === 'resolve')) {
      const h = S.help.get(ev.helpId);
      if (h && (h.u === 'me' || (h.waiterIds || []).includes('me'))) {
        onCallUpdate({ help: h, ev });
      }
    }
  }
  for (const cp of profs || []) {
    S.cloudProfiles.set(cp.u, cp);
    S.users.set(cp.u, { id: cp.u, nick: cp.nick, avatarConfig: cp.avatarConfig || null, emoji: '🦁', color: '#A31621' });
  }
  const learnedAdded = mergeCloudLearning(learned || {});
  if (learnedAdded) {
    for (const r of learned.skus || []) {
      if (r?.id && r?.canonical_name) {
        learnProduct(r.canonical_name, { productId: r.id, placeCat: r.cats?.[0] || null, brand: r.brand || '', persist: true, syncCloud: false });
      }
    }
  }
  if (n || (profs && profs.length) || learnedAdded) scheduleRecompute();
  return n;
}

/**
 * Bölge optimizasyonlu çağrı birleştirme:
 * Aynı mahalle veya aynı semt / en fazla 3.5 km içindeki benzer açık çağrıyı bulur.
 * Farklı uzak ilçelerdeki çağrıları (ör. Tuzla ile Kadıköy) asla birleştirmez.
 */
export const HELP_STACK_RADIUS_M = 3500;
export function findMatchingHelp(text, lat, lon, productId = null) {
  const qn = norm(text);
  if (qn.length < 2) return null;
  const reqMah = nearestMah(lat, lon);
  const reqDist = reqMah >= 0 ? S.mahalle[reqMah]?.[3] ?? -1 : -1;
  let best = null;
  let bestScore = 0;
  for (const h of S.help.values()) {
    if (h.status !== 'open') continue;
    const d = distance(lat, lon, h.lat, h.lon);
    const hMah = h.mah != null && h.mah >= 0 ? h.mah : nearestMah(h.lat, h.lon);
    const sameMah = reqMah >= 0 && hMah === reqMah;
    const hDist = hMah >= 0 ? S.mahalle[hMah]?.[3] ?? -1 : -1;
    const diffDist = reqDist >= 0 && hDist >= 0 && reqDist !== hDist;
    // Farklı ilçelerde 2.2 km üstünü asla birleştirme; aynı semtte max 3.5 km (aynı mahallede 4.5 km)
    const maxR = sameMah ? 4500 : diffDist ? 2200 : HELP_STACK_RADIUS_M;
    if (d > maxR) continue;
    let s = matchScore(qn, norm(h.text));
    if (productId && h.productId && productId === h.productId) s = Math.max(s, 0.92);
    if (s >= 0.72 && s > bestScore) {
      bestScore = s;
      best = { help: h, score: s, d };
    }
  }
  return best;
}

function apply(ev) {
  const U = ev.u || 'me';
  const place = ev.placeId ? S.placeById.get(ev.placeId) : null;
  if (ev.placeId && !place && ['confirm', 'stock', 'rate', 'absent'].includes(ev.type)) {
    S.pending.push(ev); // dükkanın karesi yüklenince uygulanır
    return;
  }
  switch (ev.type) {
    case 'confirm': {
      if (!place) return;
      ensureCustom(ev.productId, ev.name, place);
      const o = getOffer(ev.placeId, ev.productId);
      const stock = ev.stock != null && ev.stock !== '' ? Math.max(0, Number(ev.stock)) : null;
      o.confirms.push({ u: U, t: ev.t, photo: ev.photo || null, note: ev.note || '', price: ev.price || '', stock, variantCode: ev.variantCode || '', barcode: ev.barcode || '' });
      if (stock != null) {
        o.stockLog.push({ u: U, t: ev.t, count: stock, delta: null, note: ev.note || `${stock} adet görüldü`, variantCode: ev.variantCode || '' });
      }
      recordDiscovery({ name: ev.name || productOf(ev.productId).name, productId: ev.productId, place, userId: U, barcode: ev.barcode || '', trusted: S.merchants.has(place.id) });
      break;
    }
    case 'stock': {
      if (!place) return;
      ensureCustom(ev.productId, ev.name, place);
      const o = getOffer(ev.placeId, ev.productId);
      const count = Math.max(0, Number(ev.count));
      o.stockLog.push({ u: U, t: ev.t, count, delta: ev.delta ?? null, note: ev.note || '' });
      if (!o.confirms.length) {
        o.confirms.push({ u: U, t: ev.t, note: ev.note || `Stok: ${count} adet`, stock: count });
      }
      break;
    }
    case 'rate': {
      if (!place) return;
      ensureCustom(ev.productId, ev.name, place);
      const o = getOffer(ev.placeId, ev.productId);
      o.ratings = o.ratings.filter((x) => x.u !== U);
      o.ratings.push({ u: U, r: ev.r, t: ev.t, text: ev.text || '', photo: ev.photo || null });
      break;
    }
    case 'absent': {
      // "Burada yok": tahmini kaldırır; kayıtlı ürün varsa ona "yok" bildirimi olarak da işler ve öğrenme motorunu besler
      if (!place) return;
      const key = `${ev.placeId}|${ev.productId}`;
      const arr = (S.absents.get(key) || []).filter((x) => x.u !== U);
      arr.push({ u: U, t: ev.t });
      S.absents.set(key, arr);
      const o = S.offers.get(key);
      if (o) o.reports.push({ u: U, t: ev.t });
      recordNegativeSignal({ name: ev.name || productOf(ev.productId).name, productId: ev.productId, place });
      break;
    }
    case 'reportOffer': {
      const o = S.offers.get(ev.key);
      if (o) o.reports.push({ u: U, t: ev.t });
      else if (!S.placeById.has(ev.key.split('|')[0])) S.pending.push({ ...ev, placeId: ev.key.split('|')[0] });
      break;
    }
    case 'reportPlace': {
      const arr = S.placeReports.get(ev.placeId) || [];
      arr.push({ u: U, t: ev.t, kind: ev.kind });
      S.placeReports.set(ev.placeId, arr);
      if (arr.length >= PLACE_AUTOCLOSE_REPORTS && !(S.reviewed.get(ev.placeId) >= ev.t)) {
        S.closedPlaces.add(ev.placeId);
      }
      break;
    }
    case 'help': {
      const tax = ev.taxonomy || analyzeItem(ev.text, { productId: ev.productId });
      S.help.set(ev.id, {
        id: ev.id,
        u: U,
        lat: ev.lat,
        lon: ev.lon,
        mah: nearestMah(ev.lat, ev.lon),
        text: ev.text,
        productId: ev.productId || null,
        taxonomy: tax,
        waiters: 1,
        waiterIds: [U],
        t: ev.t,
        answers: [],
        misses: [],
        status: 'open',
      });
      const wait = S.pending.filter((x) => x.helpId === ev.id);
      if (wait.length) {
        S.pending = S.pending.filter((x) => x.helpId !== ev.id);
        for (const w of wait) apply(w);
      }
      break;
    }
    case 'waitHelp': {
      const h = S.help.get(ev.helpId);
      if (!h) return void S.pending.push(ev);
      h.waiterIds ||= [];
      if (!h.waiterIds.includes(U)) {
        h.waiterIds.push(U);
        h.waiters = (h.waiters || 1) + 1;
      }
      break;
    }
    case 'answer': {
      const h = S.help.get(ev.helpId);
      if (!h) return void S.pending.push(ev);
      if (h.answers.some((x) => x.id === ev.id)) return;
      const stock = ev.stock != null && ev.stock !== '' ? Math.max(0, Number(ev.stock)) : null;
      h.answers.push({ id: ev.id, u: U, placeId: ev.placeId, note: ev.note || '', stock, t: ev.t, status: 'pending' });
      break;
    }
    case 'helpCheckMiss': {
      const h = S.help.get(ev.helpId);
      if (!h) return void S.pending.push(ev);
      h.misses ||= [];
      if (!h.misses.some((m) => m.placeId === ev.placeId && m.u === U)) {
        h.misses.push({ placeId: ev.placeId, u: U, t: ev.t, note: ev.note || '' });
      }
      const pid = h.productId || customProductId(h.text);
      if (ev.placeId && pid) {
        const key = `${ev.placeId}|${pid}`;
        const arr = (S.absents.get(key) || []).filter((x) => x.u !== U);
        arr.push({ u: U, t: ev.t });
        S.absents.set(key, arr);
      }
      if (place) recordNegativeSignal({ name: h.text, productId: h.productId, place });
      break;
    }
    case 'resolve': {
      const h = S.help.get(ev.helpId);
      if (!h) return void S.pending.push(ev);
      // Sonucu yalnızca çağrıyı açan ya da bekleyenler bildirebilir
      if (h.u !== U && !(h.waiterIds || []).includes(U)) return;
      const a = h.answers.find((x) => x.id === ev.answerId);
      if (!a || a.status !== 'pending') return;
      a.status = ev.ok ? 'ok' : 'wrong';
      const pl = S.placeById.get(a.placeId);
      if (ev.ok) {
        h.status = 'solved';
        const pid = h.productId || customProductId(h.text);
        ensureCustom(pid, h.text, pl);
        if (pl) {
          const o = getOffer(a.placeId, pid);
          o.confirms.push({ u: U, t: ev.t, note: a.note || 'Çağrı sonucu bulundu', stock: a.stock ?? null, viaHelp: true });
          if (a.stock != null) o.stockLog.push({ u: a.u, t: ev.t, count: a.stock, delta: null, note: 'Çağrı cevabıyla stok girildi' });
          recordDiscovery({ name: h.text, productId: pid, place: pl, userId: a.u || U, trusted: true });
        }
      } else if (pl) {
        recordNegativeSignal({ name: h.text, productId: h.productId, place: pl });
      }
      break;
    }
    case 'merchantClaim': {
      if (ev.role === 'none') {
        S.merchantDismissed.add(ev.placeId);
        S.merchants.delete(ev.placeId);
      } else {
        S.merchants.set(ev.placeId, { role: ev.role, placeName: ev.placeName || place?.name || 'Dükkan', t: ev.t });
      }
      break;
    }
    case 'addPlace': {
      const p = { ...ev.place, user: true };
      if (!S.placeById.has(p.id)) {
        S.places.push(p);
        S.placeById.set(p.id, p);
      }
      break;
    }
    case 'entrance':
      S.entrances.set(ev.placeId, { lat: ev.lat, lon: ev.lon, u: U, t: ev.t });
      break;
    case 'admin': {
      if (ev.kind === 'offer') {
        const o = S.offers.get(ev.id);
        if (o && ev.decision === 'close') o.closed = true;
      } else if (ev.decision === 'close') S.closedPlaces.add(ev.id);
      else S.closedPlaces.delete(ev.id);
      S.reviewed.set(ev.id, ev.t);
      break;
    }
    default:
  }
}

export async function addEvent(ev) {
  // Esnaf tarafsızlık kilidi: onaylı/başvurulu esnaf kendi dükkanına asla puan/yorum kaydedemez!
  if (ev?.type === 'rate' && ev.placeId && (!ev.u || ev.u === 'me')) {
    const mAcc = S.settings?.merchantAccount;
    const ownShop = (mAcc && mAcc.placeId === ev.placeId && (mAcc.status === 'approved' || mAcc.status === 'pending')) || S.merchants.has(ev.placeId);
    if (ownShop) return { xp: 0, levelUp: null, newBadges: [], newTitles: [], askMerchantPlaceId: null, blockedOwnRating: true };
  }
  ev.t = ev.t || Date.now();
  ev.eid = ev.eid || newId('e');
  const before = myProgress();
  // Kütüphane otomatik öğrenme
  if ((ev.type === 'confirm' || ev.type === 'rate' || ev.type === 'stock') && ev.name) {
    const pl = S.placeById.get(ev.placeId);
    learnProduct(ev.name, { productId: ev.productId, placeCat: pl?.cat || null, persist: true });
  } else if (ev.type === 'help' && ev.text) {
    learnProduct(ev.text, { productId: ev.productId || customProductId(ev.text), persist: true });
  }

  S.events.push(ev);
  apply(ev);
  recompute();
  await db.set('events', S.events);
  // Katkıyı buluta ekle (çevrimdışıysa kuyrukta bekler)
  const hc = ev.helpId ? S.help.get(ev.helpId) : null;
  const evPlace = S.placeById.get(ev.placeId || String(ev.key || '').split('|')[0]) || null;
  pushContributionToCloud(ev, {
    place: evPlace,
    near: hc ? { lat: hc.lat, lon: hc.lon } : null,
  }).catch(() => {});

  // Kendini geliştiren bulut hafızasına anonim öğrenme sinyali yolla (0 PII)
  if (evPlace && ['confirm', 'stock', 'absent', 'helpCheckMiss', 'resolve'].includes(ev.type)) {
    const isPos = ev.type === 'confirm' || ev.type === 'stock' || (ev.type === 'resolve' && ev.ok);
    const sigName = ev.name || hc?.text || '';
    const mInfo = resolveModelQuery(sigName);
    const ch = chainOf(evPlace);
    const bucket = ch?.id ? `chain:${norm(ch.id)}` : `cat:${evPlace.cat || 'other'}`;
    pushLearningSignalToCloud({
      skuId: ev.productId || (sigName ? customProductId(sigName) : ''),
      name: sigName,
      brand: mInfo?.brand || '',
      seriesKey: mInfo?.seriesKey || '',
      cats: [evPlace.cat, ...(mInfo?.cats || [])].filter(Boolean),
      ean: ev.barcode || '',
      topicKey: topicKeyFor(sigName, ev.productId),
      storeBucket: bucket,
      isPositive: isPos,
      rawQuery: sigName,
    }).catch(() => {});
  }
  const after = myProgress();

  // Aynı dükkanda 5+ ürün/stok girdisi tespiti -> Esnaf / Çalışan sorusu tetikle
  let askMerchantPlaceId = null;
  if (ev.placeId && (ev.type === 'confirm' || ev.type === 'stock' || ev.type === 'rate')) {
    const prodSet = after.stats.perPlaceProducts.get(ev.placeId);
    const totalHere = after.stats.perPlace.get(ev.placeId) || 0;
    const qualified = (prodSet && prodSet.size >= MERCHANT_PRODUCT_THRESHOLD) || totalHere >= MERCHANT_PRODUCT_THRESHOLD + 1;
    if (qualified && !S.merchants.has(ev.placeId) && !S.merchantDismissed.has(ev.placeId)) {
      askMerchantPlaceId = ev.placeId;
    }
  }

  emit();
  pushProfileSnapshot();
  return {
    xp: after.xp - before.xp,
    levelUp: after.level.n > before.level.n ? after.level : null,
    newBadges: [...after.badges].filter((b) => !before.badges.has(b)),
    newTitles: after.titles.filter((t) => !before.titles.includes(t)),
    askMerchantPlaceId,
  };
}

export async function savePhoto(dataUrl) {
  const id = `p${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  S.photos.set(id, dataUrl);
  await db.set(`photo:${id}`, dataUrl);
  return id;
}

function pushProfileSnapshot() {
  if (!S.me?.nick) return;
  const p = myProgress();
  const [lat, lon] = S.pos ? [S.pos.lat, S.pos.lon] : S.center;
  const m = nearestMah(lat, lon);
  const district = (m >= 0 ? districtOfMah(m) : '') || S.liveArea?.district || '';
  const province = S.liveArea?.province || '';
  syncMyProfileToCloud({
    nick: S.me.nick,
    avatarConfig: S.me.avatarConfig || null,
    xp: p.xp,
    level: p.level.n,
    title: p.combinedTitle || p.level.name,
    province,
    district,
  }).catch(() => {});
}

export async function saveMe(patch) {
  S.me = { ...S.me, ...patch };
  await db.set('me', S.me);
  S.users.set('me', meUser());
  recompute();
  pushProfileSnapshot();
  emit();
}

export async function saveSettings(patch, rebuildNeeded = false) {
  S.settings = { ...S.settings, ...patch };
  await db.set('settings', S.settings);
  if (rebuildNeeded) rebuild();
  emit();
}

export async function resetAll() {
  await clearVault();
  await db.clearAll();
  S.events = [];
  S.remote.clear();
  S.cloudProfiles.clear();
  S.photos.clear();
  S.learnedCatalog.clear();
  S.me = { nick: '', avatar: null, avatarConfig: null, title: '', createdAt: Date.now() };
  S.settings = { ...DEFAULT_SETTINGS, onboarded: false };
  rebuild();
  emit();
}

/** KVKK: Kullanıcının katkı ve arama geçmişini temizler, profilini korur. */
export async function clearMyActivity() {
  const cloudOk = await deleteMyCloudData();
  const photoKeys = S.events.map((e) => e.photo).filter(Boolean);
  for (const id of photoKeys) await db.del(`photo:${id}`).catch(() => {});
  await clearVault();
  S.events = [];
  S.photos.clear();
  S.learnedCatalog.clear();
  await db.set('events', []);
  await db.set('learnedCatalog', []);
  await saveSettings({ lastSearch: null, knownMahs: [], dailyCalls: { date: '', count: 0 } }, true);
  return cloudOk;
}

/** KVKK: Profili ve tüm kişisel verileri cihazdan kalıcı olarak siler. */
export async function deleteMyProfile() {
  const cloudOk = await deleteMyCloudData();
  if (!cloudOk) return false; // önce buluttakiler silinmeli; çevrimdışıysa kullanıcı uyarılır
  await resetAll();
  try { localStorage.clear(); } catch { /* */ }
  return true;
}

/** KVKK Madde 11: Kullanıcının kendi verilerini taşınabilir JSON olarak dışa aktarır. */
export function exportMyData() {
  return {
    exportedAt: new Date().toISOString(),
    app: 'Pakhet',
    profile: {
      nick: S.me?.nick || '',
      title: S.me?.title || '',
      createdAt: S.me?.createdAt || null,
      hasCustomAvatar: Boolean(S.me?.avatar || S.me?.avatarConfig),
    },
    settings: {
      kvkkAccepted: S.settings.kvkkAccepted,
      kvkkAt: S.settings.kvkkAt,
      geofenceM: S.settings.geofenceM,
      mapStyle: S.settings.mapStyle,
      knownMahs: S.settings.knownMahs,
      showWorkOnProfile: S.settings.showWorkOnProfile,
      bgNotify: S.settings.bgNotify,
      nearbyNotify: S.settings.nearbyNotify,
    },
    eventsCount: S.events.length,
    events: S.events,
    learnedProducts: [...S.learnedCatalog.values()].map((p) => ({ name: p.name, cats: p.cats })),
  };
}

// ---- türetilmiş bilgiler -------------------------------------------------

export function offerInfo(o) {
  const count = o.confirms.length;
  let lastT = 0;
  let latestStock = null;
  for (const c of o.confirms) {
    if (c.t > lastT) lastT = c.t;
    if (c.stock != null && (!latestStock || c.t >= latestStock.t)) {
      latestStock = { count: c.stock, t: c.t, u: c.u, note: c.note || '' };
    }
  }
  const stockLog = [...(o.stockLog || [])].sort((a, b) => b.t - a.t);
  if (stockLog.length && (!latestStock || stockLog[0].t >= latestStock.t)) {
    latestStock = { count: stockLog[0].count, t: stockLog[0].t, u: stockLog[0].u, note: stockLog[0].note || '' };
    if (stockLog[0].t > lastT) lastT = stockLog[0].t;
  }
  const openReps = o.reports.filter((r) => r.t > lastT);
  const reportsOpen = openReps.length;
  const reportsLast = openReps.reduce((m, r) => Math.max(m, r.t), 0);
  return {
    count,
    last: lastT,
    level: pinLevel(count),
    fresh: freshness(lastT),
    score: S.scores?.offer.get(o.key),
    stock: latestStock,
    stockLog,
    reportsOpen,
    reportsLast,
    ratings: o.ratings.length,
    photos: [...o.confirms, ...o.ratings].filter((x) => x.photo).map((x) => x.photo),
  };
}

export const ABSENT_DAYS = 45;
/** Biri "burada yok" dediyse ve sonrasında gören olmadıysa en son bildirimi döndürür (45 gün geçerli). */
export function absentInfo(placeId, productId) {
  const arr = S.absents.get(`${placeId}|${productId}`);
  if (!arr?.length) return null;
  const last = arr.reduce((m, x) => Math.max(m, x.t), 0);
  if (Date.now() - last > ABSENT_DAYS * 86400000) return null;
  const o = S.offers.get(`${placeId}|${productId}`);
  if (o && o.confirms.some((c) => c.t > last)) return null;
  return { t: last, n: arr.length, mine: arr.some((x) => x.u === 'me') };
}

export function storeScore(placeId) {
  return S.scores?.store.get(placeId);
}

export function offersAt(placeId) {
  const out = [];
  for (const o of S.offers.values()) if (o.placeId === placeId && !o.closed) out.push(o);
  return out;
}

export function adminQueue() {
  const q = [];
  for (const o of S.offers.values()) {
    if (o.closed) continue;
    const inf = offerInfo(o);
    const lastRep = Math.max(0, ...o.reports.map((r) => r.t));
    if (inf.reportsOpen >= 3 && !(S.reviewed.get(o.key) >= lastRep)) q.push({ kind: 'offer', id: o.key, o, inf });
  }
  for (const [pid, reps] of S.placeReports) {
    const lastRep = Math.max(0, ...reps.map((r) => r.t));
    if (reps.length >= PLACE_CLOSE_REPORTS && !(S.reviewed.get(pid) >= lastRep)) q.push({ kind: 'place', id: pid, reps, autoClosed: S.closedPlaces.has(pid) });
  }
  return q;
}

// Ürün + dükkan türü başına sınıflandırma bir kez hesaplanır (kalabalık semtlerde binlerce teklif var)
const TAX_CACHE = new Map();

function recompute() {
  S.scores = computeScores(S.offers, (key) => S.offers.get(key).placeId);
  const stats = new Map();
  const st = (u) => stats.get(u) || stats.set(u, emptyStats()).get(u);
  const placeCount = new Map();
  const bump = (pid, u, n = 1) => {
    const m = placeCount.get(pid) || placeCount.set(pid, new Map()).get(pid);
    m.set(u, (m.get(u) || 0) + n);
  };
  S.merchantTL = new Map();
  for (const pid of S.merchants.keys()) S.merchantTL.set(pid, merchantTimeline(pid));
  const addXp = (u, pts, track, placeId = null, t = Date.now()) => {
    const s = st(u);
    const mult = u === 'me' && placeId && merchantActiveAt(placeId, t) ? 1 + MERCHANT_BONUS : 1;
    const val = Math.round(pts * mult);
    s.xp += val;
    if (track === 'food') s.foodXp += val;
    else s.productXp += val;
  };
  const noteDomain = (u, domId, weight = 1) => {
    if (!domId) return;
    const s = st(u);
    s.domains.set(domId, (s.domains.get(domId) || 0) + weight);
  };

  for (const o of S.offers.values()) {
    const place = S.placeById.get(o.placeId);
    const pr = productOf(o.productId);
    const food = isFoodProduct(pr) || !!(place && CATEGORIES[place.cat]?.food);
    const track = food ? 'food' : 'product';
    const tk = `${o.productId}|${place?.cat || ''}`;
    let tax = pr.taxonomy || TAX_CACHE.get(tk);
    if (!tax) TAX_CACHE.set(tk, (tax = analyzeItem(pr.name, { productId: o.productId, placeCat: place?.cat })));

    let first = null;
    for (const c of o.confirms) if (!first || c.t < first.t) first = c;
    for (const c of o.confirms) {
      const s = st(c.u);
      s.confirms++;
      if (c.photo) s.photos++;
      if (c === first) s.newPins++;
      noteActivity(s, place, c.t, o.productId);
      noteDomain(c.u, tax.domainId, 1);
      bump(o.placeId, c.u);
      if (c.u === 'me') {
        addXp('me', XP.confirm + (c.photo ? XP.photo : 0) + (c === first ? XP.newPin : 0), track, o.placeId, c.t);
      }
    }
    for (const sl of o.stockLog || []) {
      const s = st(sl.u);
      s.stockUpdates++;
      noteActivity(s, place, sl.t, o.productId);
      if (sl.u === 'me') addXp('me', XP.stockUpdate, track, o.placeId, sl.t);
    }
    for (const r of o.ratings) {
      const s = st(r.u);
      s.rates++;
      if (food) s.foodRates++;
      if ((r.text || '').trim().length >= 15) s.longReviews++;
      if (r.photo) s.photos++;
      noteActivity(s, place, r.t, o.productId);
      noteDomain(r.u, tax.domainId, 1);
      bump(o.placeId, r.u);
      if (r.u === 'me') {
        addXp('me', XP.rate + ((r.text || '').length >= 15 ? XP.longText : 0) + (r.photo ? XP.photo : 0), track, o.placeId, r.t);
      }
    }
    for (const r of o.reports) {
      st(r.u).reports++;
      if (r.u === 'me') addXp('me', XP.report, track);
    }
  }
  for (const [key, arr] of S.absents) {
    if (S.offers.has(key)) continue; // kayıtlı üründe zaten bildirim olarak sayıldı
    const pl = S.placeById.get(key.split('|')[0]);
    for (const r of arr) {
      st(r.u).reports++;
      noteActivity(st(r.u), pl, r.t, key.split('|')[1]);
      if (r.u === 'me') addXp('me', XP.report, CATEGORIES[pl?.cat]?.food ? 'food' : 'product');
    }
  }
  for (const reps of S.placeReports.values()) {
    for (const r of reps) {
      st(r.u).reports++;
      if (r.u === 'me') addXp('me', XP.report, 'product');
    }
  }

  for (const h of S.help.values()) {
    const tax = h.taxonomy || analyzeItem(h.text, { productId: h.productId });
    const track = tax.track;
    st(h.u).helpsAsked++;
    if (h.u === 'me') addXp('me', XP.help, track);
    if ((h.waiterIds || []).includes('me') && h.u !== 'me') {
      st('me').waitsJoined++;
      addXp('me', XP.waitHelp, track);
    }

    for (const m of h.misses || []) {
      const pl = S.placeById.get(m.placeId);
      st(m.u).reports++;
      noteActivity(st(m.u), pl, m.t, h.productId);
      if (m.u === 'me') addXp('me', XP.helpCheckMiss, track, m.placeId, m.t);
    }
    const bInfo = bountyInfo(h);
    for (const a of h.answers) {
      const s = st(a.u);
      s.answers++;
      noteDomain(a.u, tax.domainId, 2);
      if (a.u === 'me') addXp('me', XP.answer, track, a.placeId, a.t);
      if (a.status === 'ok') {
        s.accepted++;
        if (bInfo.isSavior) s.saviorSolved++;
        const pl = S.placeById.get(a.placeId);
        for (let k = 0; k < 3; k++) noteActivity(s, pl, a.t, h.productId);
        noteDomain(a.u, tax.domainId, 4);
        if (pl) bump(pl.id, a.u, 3);
        if (a.u === 'me') addXp('me', bInfo.xp, track, a.placeId, a.t);
      } else if (a.status === 'wrong') {
        s.rejected++;
      }
    }
  }

  for (const p of S.places) {
    if (p.user && !p.cloud) {
      st('me').addedPlaces++;
      addXp('me', XP.addPlace, CATEGORIES[p.cat]?.food ? 'food' : 'product');
    }
  }
  const myEntr = [...S.entrances.values()].filter((e) => e.u === 'me').length;
  if (myEntr) {
    st('me').entrances = myEntr;
    addXp('me', myEntr * XP.entrance, 'product');
  }

  // Diğer kullanıcıların seviyesi, bu bölgede görülen gerçek katkılarından hesaplanır
  for (const [u, s] of stats) {
    if (u === 'me') {
      const bonus = S.me?.bonusXp || 0;
      s.xp += bonus;
      s.productXp += Math.round(bonus * 0.7);
      s.foodXp += Math.round(bonus * 0.3);
    } else {
      s.xp = s.confirms * XP.confirm + s.rates * XP.rate + s.answers * XP.answer + s.accepted * 60;
      s.productXp = Math.round(s.xp / 2);
      s.foodXp = s.xp - s.productXp;
    }
    s.helped = s.accepted;
  }
  S.stats = stats;

  S.placeTop = new Map();
  for (const [pid, m] of placeCount) {
    let best = null;
    for (const [u, c] of m) if (c >= 5 && (!best || c > best.c)) best = { u, c };
    if (best) S.placeTop.set(pid, best);
  }

  const titles = new Map();
  const specialties = new Map();
  const addT = (u, t) => (titles.get(u) || titles.set(u, []).get(u)).push(t);
  for (const [u, s] of stats) {
    const sp = detectSpecialties(s.domains);
    if (sp.length) {
      specialties.set(u, sp);
      for (const item of sp) addT(u, { kind: 'specialty', text: `${item.icon} ${item.title}` });
    }
  }
  for (const [pid, m] of S.merchants) {
    addT('me', { kind: 'merchant', id: pid, text: `🏪 ${m.placeName} ${m.role === 'owner' ? 'sahibi' : 'çalışanı'}` });
  }
  const mahBoard = board('mah');
  for (const [m, rows] of mahBoard) if (rows[0] && rows[0].score >= 25) addT(rows[0].u, { kind: 'mah', id: m, text: TITLE_RULES.mah(mahName(m)) });
  const distBoard = board('district');
  for (const [d, rows] of distBoard) if (rows[0] && rows[0].score >= 60) addT(rows[0].u, { kind: 'district', id: d, text: TITLE_RULES.district(S.districts[d]) });
  S.titles = titles;
  S.specialties = specialties;
  S.mahBoard = mahBoard;
  S.distBoard = distBoard;
}

/**
 * Esnaf (sahip/çalışan) bonusu: dükkanında girdiği bir ürün için başka biri "yok" derse +%10 bonus durur.
 * Sonra MERCHANT_RECOVER kez doğru stok girer ya da olumlu teyit / çağrı sonucu gelirse geri açılır.
 */
function merchantTimeline(pid) {
  const m = S.merchants.get(pid);
  if (!m) return null;
  const evs = [];
  for (const o of S.offers.values()) {
    if (o.placeId !== pid) continue;
    const mine = [];
    for (const sl of o.stockLog || []) if (sl.u === 'me') {
      evs.push({ t: sl.t, k: 'upd' });
      if (sl.count > 0) mine.push(sl.t);
    }
    for (const c of o.confirms) if (c.u === 'me') {
      evs.push({ t: c.t, k: 'upd' });
      if (c.stock == null || c.stock > 0) mine.push(c.t);
    }
    if (!mine.length) continue;
    const first = Math.min(...mine);
    for (const c of o.confirms) if (c.u !== 'me' && c.t > first) evs.push({ t: c.t, k: 'pos' });
    for (const r of o.reports) if (r.u !== 'me' && r.t > first) evs.push({ t: r.t, k: 'neg', productId: o.productId });
  }
  for (const h of S.help.values()) for (const a of h.answers) {
    if (a.u !== 'me' || a.placeId !== pid) continue;
    if (a.status === 'ok') evs.push({ t: a.t + 1, k: 'pos' });
    else if (a.status === 'wrong') evs.push({ t: a.t + 1, k: 'neg', productId: h.productId });
  }
  evs.sort((a, b) => a.t - b.t);
  const segs = [];
  let active = true;
  let streak = 0;
  let lost = null;
  for (const e of evs) {
    if (e.t < m.t) continue;
    if (e.k === 'neg') {
      if (active) segs.push({ t: e.t, active: false });
      active = false;
      streak = 0;
      lost = e;
    } else if (!active) {
      streak++;
      if (streak >= MERCHANT_RECOVER) {
        active = true;
        streak = 0;
        lost = null;
        segs.push({ t: e.t, active: true });
      }
    }
  }
  return { since: m.t, segs, active, streak, lost };
}

function merchantActiveAt(pid, t) {
  const tl = S.merchantTL.get(pid);
  if (!tl || t < tl.since) return false;
  let on = true;
  for (const sg of tl.segs) if (sg.t <= t) on = sg.active;
  return on;
}

/** Arayüz için: bu dükkandaki esnaf bonusunun şu anki durumu */
export function merchantStatus(pid) {
  const tl = S.merchantTL.get(pid);
  if (!tl) return null;
  return { active: tl.active, streak: tl.streak, need: MERCHANT_RECOVER, lostProduct: tl.lost?.productId || null, lostAt: tl.lost?.t || null, bonus: MERCHANT_BONUS };
}

function board(kind) {
  const out = new Map();
  for (const [u, s] of S.stats) {
    for (const [m, c] of s.perMah) {
      const key = kind === 'mah' ? m : S.mahalle[m]?.[3] ?? -1;
      if (key < 0) continue;
      const rows = out.get(key) || out.set(key, new Map()).get(key);
      rows.set(u, (rows.get(u) || 0) + c * 5);
    }
  }
  const res = new Map();
  for (const [k, rows] of out) res.set(k, [...rows].map(([u, score]) => ({ u, score })).sort((a, b) => b.score - a.score));
  return res;
}

export function progressOf(u) {
  const s = S.stats.get(u) || emptyStats();
  const level = levelOf(s.xp);
  const trusted = isTrusted(S.scores?.user.get(u));
  const isMerchant = u === 'me' && S.merchants.size > 0;
  const trust = computeTrust(s, { trustedRatings: trusted, isMerchant });
  const badgeProgress = badgeProgressFrom(s, { trust, isMerchant });
  const badges = new Set(badgeProgress.filter((b) => b.earned).map((b) => b.id));
  const dominantDomain = detectDominantDomain(s.domains);
  const combinedTitle = combineTitle(dominantDomain?.prefix, level.n);
  const rawTitles = [combinedTitle];
  const extraTitles = (S.titles.get(u) || [])
    .filter((t) => t.kind !== 'specialty' && !(t.kind === 'merchant' && u === 'me' && !S.settings.showWorkOnProfile))
    .map((t) => t.text);
  for (const t of extraTitles) if (!rawTitles.includes(t)) rawTitles.push(t);
  const specialties = S.specialties.get(u) || [];
  return {
    stats: s,
    xp: s.xp,
    level,
    productLevel: level,
    foodLevel: level,
    trust,
    badges,
    badgeProgress,
    dominantDomain,
    combinedTitle,
    titles: rawTitles,
    specialties,
    trusted,
    isMerchant,
  };
}
export const myProgress = () => progressOf('me');

export function nearestMah(lat, lon) {
  let best = -1;
  let bd = Infinity;
  S.mahalle.forEach((m, i) => {
    const d = distance(lat, lon, m[1], m[2]);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return bd < 3500 ? best : -1;
}

export function newId(prefix) {
  return `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1e5).toString(36)}`;
}

export { CATEGORIES };
