// Ülke & Bölge Bazlı Bulut Veri Kareleri (0,02° ≈ 2 km — Afyon'daysa sadece Afyon, Berlin'deyse sadece Berlin çekilir!)
// Offline-first + 5 sn AbortController zaman aşımı + yalnızca kurumsal Batmaz Labs uç noktası (0 PII).
import * as db from './db.js';
import { fetchWithTimeout } from './net.js';

export const TILE = 0.02;
const PER = Math.round(1 / TILE);
const CORPORATE_DATA = 'https://batmazlabs.github.io/pakhet/';

export const DATA_BASE = (() => {
  try {
    if (typeof window !== 'undefined' && window.PAKHET_DATA_BASE) {
      return window.PAKHET_DATA_BASE.endsWith('/') ? window.PAKHET_DATA_BASE : `${window.PAKHET_DATA_BASE}/`;
    }
    const h = location.hostname;
    if (h === 'batmazlabs.com' || h.endsWith('.batmazlabs.com') || h === 'localhost' || h.startsWith('127.') || /^192\.168\./.test(h)) {
      return new URL('./data/', location.href).href;
    }
  } catch { /* ignore */ }
  return CORPORATE_DATA;
})();

/** Koordinat Türkiye sınırları içindeyse true döner. */
export function isInTurkey(lat, lon) {
  return lat >= 35.8 && lat <= 42.2 && lon >= 25.6 && lon <= 45.0;
}

/**
 * Koordinata göre bulut veri parçacığının (shard) ülke kodunu belirler.
 * Kullanıcı Afyon'daysa 'tr', Berlin'deyse 'de', Londra'daysa 'gb' karesini çeker!
 */
export function resolveCountryShard(lat, lon, hintCountryCode = '') {
  const hint = String(hintCountryCode || '').toLowerCase().trim();
  if (hint && /^[a-z]{2}$/.test(hint)) return hint;
  if (isInTurkey(lat, lon)) return 'tr';
  if (lat >= 47.2 && lat <= 55.1 && lon >= 5.8 && lon <= 15.1) return 'de';
  if (lat >= 49.8 && lat <= 60.9 && lon >= -8.2 && lon <= 1.8) return 'gb';
  if (lat >= 41.3 && lat <= 51.1 && lon >= -5.2 && lon <= 9.6) return 'fr';
  if (lat >= 36.0 && lat <= 43.8 && lon >= -9.3 && lon <= 3.3) return 'es';
  if (lat >= 36.6 && lat <= 47.1 && lon >= 6.6 && lon <= 18.6) return 'it';
  if (lat >= 50.7 && lat <= 53.6 && lon >= 3.3 && lon <= 7.2) return 'nl';
  if (lat >= 24.4 && lat <= 49.4 && lon >= -124.8 && lon <= -66.9) return 'us';
  if (lat >= 30.0 && lat <= 45.6 && lon >= 129.0 && lon <= 146.0) return 'jp';
  if (lat >= 33.0 && lat <= 38.7 && lon >= 124.5 && lon <= 131.0) return 'kr';
  if (lat >= 49.0 && lat <= 54.9 && lon >= 14.1 && lon <= 24.2) return 'pl';
  if (lat >= 55.3 && lat <= 69.1 && lon >= 10.9 && lon <= 24.2) return 'se';
  if (lat >= -33.8 && lat <= 5.3 && lon >= -73.9 && lon <= -34.7) return 'br';
  if (lat >= 22.6 && lat <= 26.1 && lon >= 51.5 && lon <= 56.4) return 'ae';
  return 'global';
}

const indices = new Map();
const done = new Map();

export function tileKey(lat, lon) {
  return `${Math.floor(lat * PER)}_${Math.floor(lon * PER)}`;
}

export function keysAround(lat, lon, radiusM = 2200, max = 36) {
  const dLat = radiusM / 111000;
  const dLon = radiusM / (111000 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const a0 = Math.floor((lat - dLat) * PER);
  const a1 = Math.floor((lat + dLat) * PER);
  const b0 = Math.floor((lon - dLon) * PER);
  const b1 = Math.floor((lon + dLon) * PER);
  const ca = Math.floor(lat * PER);
  const cb = Math.floor(lon * PER);
  const keys = [];
  for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) keys.push([a, b, (a - ca) ** 2 + (b - cb) ** 2]);
  keys.sort((x, y) => x[2] - y[2]);
  return keys.slice(0, max).map(([a, b]) => `${a}_${b}`);
}

export function keysInBounds(s, w, n, e, max = 16) {
  const lat = (s + n) / 2;
  const lon = (w + e) / 2;
  const r = Math.max(800, Math.min(6000, ((n - s) * 111000) / 2 + 300));
  return keysAround(lat, lon, r, max);
}

export async function loadIndex(shard = 'tr') {
  const cc = shard.toLowerCase();
  if (indices.has(cc)) return indices.get(cc);
  const urls = [`${DATA_BASE}${cc}/index.json`, `${DATA_BASE}index.json`];
  let lastErr = null;
  for (const url of urls) {
    try {
      const res = await fetchWithTimeout(url, { cache: 'no-cache' }, 5000);
      if (!res.ok) throw new Error(`Index HTTP ${res.status}`);
      const data = await res.json();
      indices.set(cc, data);
      return data;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Shard index unavailable');
}

export function dataVersion(shard = 'tr') {
  return indices.get(shard.toLowerCase())?.generated || 'v0';
}

async function fetchTile(key, shard = 'tr') {
  const cc = shard.toLowerCase();
  const ck = `tile:${cc}:${dataVersion(cc)}:${key}`;
  try {
    const cached = await db.get(ck);
    if (cached) return cached;
  } catch { /* ignore */ }
  let data = { p: [], l: {} };
  const urls = [`${DATA_BASE}${cc}/t/${key}.json`, `${DATA_BASE}t/${key}.json`];
  for (const url of urls) {
    try {
      const res = await fetchWithTimeout(url, {}, 5000);
      if (res.status === 404) continue;
      if (!res.ok) throw new Error(String(res.status));
      data = await res.json();
      break;
    } catch { /* sonraki URL'i dene */ }
  }
  db.set(ck, data).catch(() => {});
  return data;
}

export async function ensureTiles(keys, onTile, concurrency = 6, shard = 'tr') {
  const cc = shard.toLowerCase();
  const todo = keys.filter((k) => !done.has(`${cc}:${k}`));
  if (!todo.length) return { requested: 0, failed: 0 };
  let i = 0;
  let failed = 0;
  const worker = async () => {
    while (i < todo.length) {
      const key = todo[i++];
      const dk = `${cc}:${key}`;
      const p = fetchTile(key, cc);
      done.set(dk, p);
      try {
        const data = await p;
        onTile(key, data);
      } catch {
        done.delete(dk);
        failed++;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));
  return { requested: todo.length, failed };
}

export function loadedTileCount() {
  return done.size;
}
