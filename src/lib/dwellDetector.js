// Pakhet Kategori Uyarlı Bekleme Süresi (Dwell-Time) & Alışveriş Ziyareti Algılayıcısı
// Araştırma tabanlı ortalama mağaza bekleme eşikleri:
// - Fırın, pastane, büfe, eczane, çiçekçi: 60 sn (1 dk) hızlı alışveriş
// - Perakende / market / hırdavat / kozmetik / kırtasiye / petshop: 180-240 sn (3-4 dk)
// - Kafe / fast food / dönerci / pideci: 600 sn (10 dk)
// - Restoran / kebapçı / balıkçı / AVM / yapı market: 1200-1500 sn (20-25 dk)
// Ayrıca: Bir dükkanın yakınında >= 60 sn duran kullanıcı, sonraki 30 dakika boyunca o dükkanı yorumlayabilir!
import { distance } from './geo.js';
import { appendVaultInsight } from './vault.js';
import * as db from './db.js';

export const RECENT_VISIT_WINDOW_MS = 30 * 60 * 1000; // 30 dakika yorumlama penceresi
export const MIN_ELIGIBLE_DWELL_SEC = 60; // En az 1 dk durma şartı
export const DWELL_RADIUS_M = 48; // Dükkan içi / hemen önü eşleşme yarıçapı
export const SHOP_PROMPT_COOLDOWN_MS = 6 * 3600 * 1000; // Aynı dükkan için 6 saat soğuma
export const GLOBAL_PROMPT_COOLDOWN_MS = 45 * 60 * 1000; // Genel bildirim için 45 dk soğuma

export const DWELL_SECONDS_BY_CAT = {
  // Hızlı durak / al-götür (1 dk)
  firin: 60, pastane: 60, bufe: 60, eczane: 60, cicekci: 60,
  kuruyemis: 60, cigkofte: 60, anahtarci: 60, akaryakit: 60, fotograf: 90,
  // Günlük perakende (3-4 dk)
  manav: 150, kasap: 150, sarkuteri: 150, balikci: 150,
  market: 180, kozmetik: 240, hirdavat: 240, kirtasiye: 180, kitapci: 240,
  petshop: 180, telefoncu: 240, tuhafiye: 240, terzi: 240, oto_parca: 240,
  oyuncak: 240, bebek: 240, hediyelik: 240, boya: 240, elektrik: 240, tesisat: 240,
  // Kafe & hızlı yeme-içme (8-10 dk)
  fastfood: 480, donerci: 480, pideci: 600, corbaci: 600, tatlici: 480,
  kafe: 600, cay_kahve: 600, pazar: 600, spor: 600, bisiklet: 480,
  ayakkabi: 480, canta: 480, optik: 600, kuyumcu: 480, muzik: 480,
  // Oturmalı restoran & büyük mağaza (20-25 dk)
  lokanta: 900, pizzaci: 1200, kebapci: 1200, restoran: 1500, balikci_rest: 1500,
  yapi_market: 1200, avm: 1500, mobilya: 1200, giyim: 900, kuafor: 1200,
  oto_servis: 1200, beyaz_esya: 900, elektronik: 600, zuccaciye: 600, perde: 600,
};

export function dwellThresholdSec(cat) {
  return DWELL_SECONDS_BY_CAT[cat] || 180;
}

const recentVisits = new Map(); // placeId -> { placeId, name, cat, enteredAt, lastSeenAt, dwellSec, prompted, reviewed }
let activeStay = null; // { placeId, name, cat, startedAt, lastAt }
let lastGlobalPromptAt = 0;
const promptedAtByPlace = new Map();

export async function loadRecentVisits() {
  try {
    const saved = (await db.get('recent_visits')) || [];
    const now = Date.now();
    for (const v of saved) {
      if (now - v.lastSeenAt <= RECENT_VISIT_WINDOW_MS) {
        recentVisits.set(v.placeId, v);
      }
    }
  } catch { /* ignore */ }
}

function persistRecentVisits(now = Date.now()) {
  const list = [];
  for (const [k, v] of recentVisits.entries()) {
    if (now - v.lastSeenAt > RECENT_VISIT_WINDOW_MS) recentVisits.delete(k);
    else list.push(v);
  }
  db.set('recent_visits', list).catch(() => {});
}

export function recordRecentVisit(place, dwellSec = MIN_ELIGIBLE_DWELL_SEC, now = Date.now()) {
  if (!place?.id) return null;
  const prev = recentVisits.get(place.id);
  const rec = {
    placeId: place.id,
    name: place.name || '',
    cat: place.cat || '',
    enteredAt: prev?.enteredAt || (now - dwellSec * 1000),
    lastSeenAt: now,
    dwellSec: Math.max(prev?.dwellSec || 0, Math.round(dwellSec)),
    prompted: Boolean(prev?.prompted),
    reviewed: Boolean(prev?.reviewed),
  };
  recentVisits.set(place.id, rec);
  persistRecentVisits(now);
  return rec;
}

export function markVisitReviewed(placeId) {
  const v = recentVisits.get(placeId);
  if (v) {
    v.reviewed = true;
    persistRecentVisits();
  }
}

/** Kullanıcı son 30 dk içinde bu dükkanın yakınında >= 1 dk durdu mu? */
export function hasRecentVisit(placeId, now = Date.now()) {
  const v = recentVisits.get(placeId);
  if (!v) return false;
  if (now - v.lastSeenAt > RECENT_VISIT_WINDOW_MS) {
    recentVisits.delete(placeId);
    return false;
  }
  return v.dwellSec >= MIN_ELIGIBLE_DWELL_SEC;
}

/** Ana sayfada veya bildirimde göstermek için en son yorumlanmamış ziyareti döndürür */
export function getLatestRecentVisit(now = Date.now()) {
  let best = null;
  for (const v of recentVisits.values()) {
    if (v.reviewed) continue;
    if (now - v.lastSeenAt > RECENT_VISIT_WINDOW_MS) continue;
    if (v.dwellSec < MIN_ELIGIBLE_DWELL_SEC) continue;
    if (!best || v.lastSeenAt > best.lastSeenAt) best = v;
  }
  return best;
}

/**
 * GPS güncellemesi geldikçe dükkan içi bekleme süresini hesaplar.
 * - Eşik >= 60 sn olunca 30 dakikalık yorum penceresini açar & şifreli kasaya kaydeder.
 * - Eşik >= kategori bekleme süresine ulaşınca bildirim / yorum istemi tetikler.
 */
export function processDwellFix(pos, places, { now = Date.now(), enabled = true, vaultConsent = false } = {}) {
  if (!pos || !places?.length) return null;
  if (pos.acc != null && pos.acc > 55) return null;

  let nearest = null;
  let bestD = DWELL_RADIUS_M;
  for (const p of places) {
    if (Math.abs(p.lat - pos.lat) > 0.0008 || Math.abs(p.lon - pos.lon) > 0.001) continue;
    const d = distance(pos.lat, pos.lon, p.lat, p.lon);
    if (d <= bestD) {
      bestD = d;
      nearest = p;
    }
  }

  if (!nearest) {
    // Dükkan çevresinden 90 sn'den uzun uzaklaştıysa aktif kalışı sıfırla
    if (activeStay && now - activeStay.lastAt > 90000) activeStay = null;
    return null;
  }

  if (!activeStay || activeStay.placeId !== nearest.id) {
    activeStay = {
      placeId: nearest.id,
      name: nearest.name,
      cat: nearest.cat,
      startedAt: now,
      lastAt: now,
      vaultLogged: false,
    };
    return null;
  }

  activeStay.lastAt = now;
  const dwellSec = (now - activeStay.startedAt) / 1000;

  if (dwellSec >= MIN_ELIGIBLE_DWELL_SEC) {
    recordRecentVisit(nearest, dwellSec, now);
    if (!activeStay.vaultLogged) {
      activeStay.vaultLogged = true;
      appendVaultInsight({ kind: 'visit', placeCat: nearest.cat, dwellSec: Math.round(dwellSec) }, { consent: vaultConsent });
    }
  }

  if (!enabled) return null;
  const needSec = dwellThresholdSec(nearest.cat);
  if (dwellSec < needSec) return null;

  const prevShop = promptedAtByPlace.get(nearest.id) || 0;
  if (now - prevShop < SHOP_PROMPT_COOLDOWN_MS) return null;
  if (now - lastGlobalPromptAt < GLOBAL_PROMPT_COOLDOWN_MS) return null;

  promptedAtByPlace.set(nearest.id, now);
  lastGlobalPromptAt = now;
  const rec = recentVisits.get(nearest.id);
  if (rec) {
    rec.prompted = true;
    persistRecentVisits(now);
  }
  return { place: nearest, dwellSec: Math.round(dwellSec), thresholdSec: needSec };
}

/** Android arka plan servisi için kullanıcının etrafındaki en yakın dükkanları kompakt JSON olarak seçer */
export function nearestShopsForBgSync(pos, places, limit = 120) {
  if (!pos || !places?.length) return [];
  const near = [];
  for (const p of places) {
    if (!p.name) continue;
    if (Math.abs(p.lat - pos.lat) > 0.015 || Math.abs(p.lon - pos.lon) > 0.02) continue;
    const d = distance(pos.lat, pos.lon, p.lat, p.lon);
    if (d <= 1500) near.push({ p, d });
  }
  near.sort((a, b) => a.d - b.d);
  return near.slice(0, limit).map(({ p }) => ({
    id: p.id,
    name: p.name,
    cat: p.cat,
    lat: p.lat,
    lon: p.lon,
    minSec: dwellThresholdSec(p.cat),
  }));
}

export function resetDwellStateForTest() {
  recentVisits.clear();
  activeStay = null;
  lastGlobalPromptAt = 0;
  promptedAtByPlace.clear();
}
