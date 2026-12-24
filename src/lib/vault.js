// Pakhet AES-256-GCM Şifreli Yerel Davranış & Ziyaret Kasası (Vault)
// Ziyaret süreleri, alışveriş/yeme alışkanlığı özetleri ve arama eğilimleri düz metin değil,
// Web Crypto API AES-256-GCM ile şifrelenerek saklanır; kullanıcı verilerini sildiğinde kasa tamamen yok edilir.
import * as db from './db.js';

const KEY_STORAGE = 'pakhet_vault_k1';
const RECORDS_STORAGE = 'pakhet_vault_enc_v1';
const MAX_RECORDS = 400;

let cachedKey = null;

function toB64(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return typeof btoa === 'function' ? btoa(s) : Buffer.from(bytes).toString('base64');
}

function fromB64(b64) {
  if (typeof atob === 'function') {
    const s = atob(b64);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

async function getVaultKey() {
  if (cachedKey) return cachedKey;
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  let rawB64 = await db.get(KEY_STORAGE);
  let rawBytes;
  if (!rawB64) {
    rawBytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(rawBytes);
    rawB64 = toB64(rawBytes);
    await db.set(KEY_STORAGE, rawB64);
  } else {
    rawBytes = fromB64(rawB64);
  }
  cachedKey = await subtle.importKey('raw', rawBytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  return cachedKey;
}

export async function encryptPayload(obj) {
  const key = await getVaultKey();
  if (!key) throw new Error('WebCrypto unavailable');
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const plain = new TextEncoder().encode(JSON.stringify(obj));
  const cipher = await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  return { v: 1, alg: 'AES-256-GCM', iv: toB64(iv), ct: toB64(cipher) };
}

export async function decryptPayload(blob) {
  if (!blob?.iv || !blob?.ct) return null;
  const key = await getVaultKey();
  if (!key) return null;
  const iv = fromB64(blob.iv);
  const ct = fromB64(blob.ct);
  const plain = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
  return JSON.parse(new TextDecoder().decode(plain));
}

/**
 * Ziyaret / alışveriş / yeme düzeni kaydını şifreli kasaya ekler (düz metin saklanmaz).
 * KVKK Açık Rıza: yalnızca `consent === true` olduğunda kayıt yazar.
 */
export async function appendVaultInsight(record, { consent = false } = {}) {
  if (!consent) return false;
  try {
    const now = Date.now();
    const dt = new Date(now);
    const entry = {
      t: now,
      hour: dt.getHours(),
      dow: dt.getDay(),
      kind: record.kind || 'visit', // 'visit' | 'purchase' | 'search'
      placeCat: record.placeCat || '',
      domainId: record.domainId || '',
      productId: record.productId || '',
      dwellSec: record.dwellSec || 0,
    };
    const enc = await encryptPayload(entry);
    const list = (await db.get(RECORDS_STORAGE)) || [];
    list.push(enc);
    await db.set(RECORDS_STORAGE, list.slice(-MAX_RECORDS));
    return true;
  } catch {
    return false;
  }
}

export async function readVaultSummary() {
  try {
    const list = (await db.get(RECORDS_STORAGE)) || [];
    const byCat = {};
    let visits = 0;
    let purchases = 0;
    for (const item of list.slice(-120)) {
      const dec = await decryptPayload(item);
      if (!dec) continue;
      if (dec.kind === 'visit') visits++;
      if (dec.kind === 'purchase') purchases++;
      if (dec.placeCat) byCat[dec.placeCat] = (byCat[dec.placeCat] || 0) + 1;
    }
    return { encryptedCount: list.length, visits, purchases, topCategories: byCat };
  } catch {
    return { encryptedCount: 0, visits: 0, purchases: 0, topCategories: {} };
  }
}

export async function clearVault() {
  cachedKey = null;
  await db.del(RECORDS_STORAGE);
  await db.del(KEY_STORAGE);
}
