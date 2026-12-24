// Türkiye dükkan kareleri (0,02° ≈ 2 km). Yalnızca bulunulan çevrenin kareleri indirilir ve telefonda saklanır.
// Ağ hatası asla "burada dükkan yok" diye kaydedilmez; eski kare varsa o gösterilir.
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

let index = null;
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

export async function loadIndex() {
  if (index) return index;
  try {
    const res = await fetchWithTimeout(`${DATA_BASE}tr/index.json`, { cache: 'no-cache' }, 5000);
    if (!res.ok) throw new Error(`Index HTTP ${res.status}`);
    index = await res.json();
    db.set('kare:index', index).catch(() => {});
    db.delPrefix('tile:').catch(() => {}); // 3.4 ve öncesinin (hatalı boş kare içerebilen) önbelleği
  } catch (e) {
    index = await db.get('kare:index');
    if (!index) throw e;
  }
  return index;
}

async function fetchTile(key) {
  const gen = index?.generated || '';
  const ck = `kare:tr:${key}`;
  const cached = await db.get(ck).catch(() => null);
  if (cached && cached.g === gen) return cached.d;
  try {
    const res = await fetchWithTimeout(`${DATA_BASE}tr/t/${key}.json`, {}, 7000);
    let data;
    if (res.status === 404) data = { p: [], l: {} }; // sunucu "bu karede dükkan yok" diyor
    else if (res.ok) data = await res.json();
    else throw new Error(`Kare HTTP ${res.status}`);
    db.set(ck, { g: gen, d: data }).catch(() => {});
    return data;
  } catch (e) {
    if (cached) return cached.d;
    throw e;
  }
}

export async function ensureTiles(keys, onTile, concurrency = 6) {
  const todo = keys.filter((k) => !done.has(k));
  let i = 0;
  let failed = 0;
  const worker = async () => {
    while (i < todo.length) {
      const key = todo[i++];
      const p = fetchTile(key);
      done.set(key, p);
      try {
        onTile(key, await p);
      } catch {
        done.delete(key);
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
