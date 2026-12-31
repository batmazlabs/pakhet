// Pakhet Esnaf / Kurumsal Kimlik, GİB VKN/TCKN Matematiksel Doğrulama & Kendi Dükkanına Puan Engeli
// - Gerçek 10 haneli Vergi Kimlik Numarası (VKN) modulo-10 algoritması
// - Gerçek 11 haneli Şahıs İşletmesi TCKN algoritması
// - Kendi onaylı dükkanına puan verme / yorum yapma YASAĞI (platform güven bütünlüğü)
// - Supabase merchant_applications ile gizli anahtar korumalı başvuru & onay takibi
import { S, saveSettings } from './state.js';
import { getDeviceId } from './cloudSync.js';
import * as db from './db.js';
import { fetchWithTimeout } from './net.js';

/** Resmi 10 haneli Türk Vergi Kimlik Numarası (VKN) doğrulama algoritması (GİB) */
export function validateTurkishVkn(raw) {
  const s = String(raw || '').replace(/\D/g, '');
  if (s.length !== 10) return false;
  const d = [...s].map(Number);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    const tmp = (d[i] + (9 - i)) % 10;
    let val = (tmp * (1 << (9 - i))) % 9;
    if (tmp !== 0 && val === 0) val = 9;
    sum += val;
  }
  const check = (10 - (sum % 10)) % 10;
  return check === d[9];
}

/** Resmi 11 haneli Şahıs İşletmesi TCKN doğrulama algoritması */
export function validateTurkishTckn(raw) {
  const s = String(raw || '').replace(/\D/g, '');
  if (s.length !== 11 || s[0] === '0') return false;
  const d = [...s].map(Number);
  const odd = d[0] + d[2] + d[4] + d[6] + d[8];
  const even = d[1] + d[3] + d[5] + d[7];
  const d10 = ((odd * 7 - even) % 10 + 10) % 10;
  if (d10 !== d[9]) return false;
  const d11 = (d.slice(0, 10).reduce((a, b) => a + b, 0)) % 10;
  return d11 === d[10];
}

/** Vergi Levhası numarasını (10 hane VKN veya 11 hane Şahıs TCKN) doğrular */
export function validateTaxNumber(raw) {
  const clean = String(raw || '').replace(/\D/g, '');
  if (clean.length === 10) {
    return validateTurkishVkn(clean)
      ? { ok: true, kind: 'VKN', clean, reason: 'Geçerli 10 haneli VKN' }
      : { ok: false, kind: 'VKN', clean, reason: 'VKN doğrulama basamağı hatalı. Vergi levhandaki 10 haneli numarayı kontrol et.' };
  }
  if (clean.length === 11) {
    return validateTurkishTckn(clean)
      ? { ok: true, kind: 'TCKN', clean, reason: 'Geçerli 11 haneli Şahıs İşletmesi TCKN' }
      : { ok: false, kind: 'TCKN', clean, reason: '11 haneli numara doğrulamadan geçemedi. Kontrol edip tekrar dene.' };
  }
  return { ok: false, kind: '', clean, reason: '10 haneli Vergi Kimlik No (VKN) veya şahıs işletmesi için 11 haneli TCKN gir.' };
}

/** Kullanıcının mevcut hesap rolü: 'explorer' (Kaşif) | 'merchant' (Esnaf / İşletme) */
export function accountRole() {
  return S.settings?.accountRole === 'merchant' ? 'merchant' : 'explorer';
}

export function merchantApplication() {
  return S.settings?.merchantAccount || null;
}

/** Onaylı esnaf dükkan ID'si (varsa) */
export function verifiedMerchantPlaceId() {
  const m = S.settings?.merchantAccount;
  if (m && m.status === 'approved' && m.placeId) return m.placeId;
  return null;
}

/**
 * Kendi dükkanına puan verme / yorum yapma YASAĞI kontrolü.
 * Onaylı esnaf (veya o dükkanın kayıtlı sahibi/çalışanı) kendi dükkanını puanlayamaz!
 */
export function isOwnShop(placeId) {
  if (!placeId) return false;
  const m = S.settings?.merchantAccount;
  if (m && m.placeId === placeId && (m.status === 'approved' || m.status === 'pending')) return true;
  if (S.merchants?.has(placeId)) return true;
  return false;
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(str || '')));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Esnaf / Kurumsal başvurusunu doğrular, yerel durumu kaydeder ve Supabase'e güvenli (hash'li) iletir.
 * Vergi numarasının açık hali cihazda maskelenir, buluta yalnızca maskeli biçimi + SHA-256 özeti gider.
 */
export async function submitMerchantApplication({
  placeId,
  placeName,
  placeCat = '',
  companyTitle,
  taxNumber,
  taxOffice,
  docPhotoDataUrl = '',
} = {}) {
  const v = validateTaxNumber(taxNumber);
  if (!v.ok) return { ok: false, reason: v.reason };
  if (!placeId || !placeName) return { ok: false, reason: 'Lütfen işletmene ait dükkanı seç veya kaydet.' };
  if (!String(companyTitle || '').trim() || String(companyTitle).trim().length < 2) {
    return { ok: false, reason: 'Ticari unvan veya işletme adını yaz.' };
  }
  if (!String(taxOffice || '').trim() || String(taxOffice).trim().length < 2) {
    return { ok: false, reason: 'Bağlı olduğun Vergi Dairesini yaz.' };
  }

  const taxHash = await sha256Hex(`pakhet_tax_v1:${v.clean}`);
  const taxMasked = `${v.clean.slice(0, 2)}${'*'.repeat(v.clean.length - 4)}${v.clean.slice(-2)}`;
  const docHash = docPhotoDataUrl ? (await sha256Hex(docPhotoDataUrl.slice(0, 4096))).slice(0, 24) : '';
  const appId = `ma_${Date.now().toString(36)}_${taxHash.slice(0, 6)}`;

  const record = {
    appId,
    placeId,
    placeName: String(placeName).trim(),
    placeCat,
    companyTitle: String(companyTitle).trim().slice(0, 120),
    taxKind: v.kind,
    taxMasked,
    taxHash,
    taxOffice: String(taxOffice).trim().slice(0, 80),
    hasDoc: Boolean(docPhotoDataUrl),
    docHash,
    status: 'pending', // 'pending' | 'approved' | 'rejected'
    submittedAt: Date.now(),
    reviewedNote: '',
  };

  await saveSettings({
    accountRole: 'merchant',
    merchantAccount: record,
  });

  // Supabase'e güvenli gönderim (çevrimdışıysa yerel kayıt kalır, tekrar senkronize edilir)
  let cloudSynced = false;
  if (typeof window !== 'undefined' && window.PAKHET_SUPABASE_URL && window.PAKHET_SUPABASE_ANON_KEY) {
    try {
      const secret = (await db.get('cloud_secret')) || '';
      const deviceId = await getDeviceId();
      const url = window.PAKHET_SUPABASE_URL.replace(/\/+$/, '');
      const key = window.PAKHET_SUPABASE_ANON_KEY;
      const res = await fetchWithTimeout(`${url}/rest/v1/rpc/submit_merchant_application`, {
        method: 'POST',
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          p_secret: secret,
          p_device: deviceId,
          p_app_id: appId,
          p_place_id: placeId,
          p_place_name: record.placeName,
          p_company_title: record.companyTitle,
          p_tax_kind: v.kind,
          p_tax_masked: taxMasked,
          p_tax_hash: taxHash,
          p_tax_office: record.taxOffice,
          p_doc_hash: docHash,
        }),
      }, 6000);
      cloudSynced = res.ok;
    } catch { /* offline-safe */ }
  }

  return { ok: true, record, cloudSynced };
}

/** Supabase'den esnaf başvurusunun güncel onay durumunu (pending / approved / rejected) sorgular */
export async function syncMerchantApplicationStatus() {
  const cur = S.settings?.merchantAccount;
  if (!cur?.appId) return cur || null;
  if (typeof window === 'undefined' || !window.PAKHET_SUPABASE_URL || !window.PAKHET_SUPABASE_ANON_KEY) return cur;
  try {
    const secret = (await db.get('cloud_secret')) || '';
    if (!secret) return cur;
    const url = window.PAKHET_SUPABASE_URL.replace(/\/+$/, '');
    const key = window.PAKHET_SUPABASE_ANON_KEY;
    const res = await fetchWithTimeout(`${url}/rest/v1/rpc/get_my_merchant_application`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_secret: secret }),
    }, 5000);
    if (!res.ok) return cur;
    const rows = await res.json();
    const row = Array.isArray(rows) ? rows[0] : rows;
    if (row && row.status && (row.status !== cur.status || row.reviewed_note !== cur.reviewedNote)) {
      const updated = {
        ...cur,
        status: row.status,
        reviewedNote: row.reviewed_note || '',
        approvedAt: row.status === 'approved' ? Date.now() : cur.approvedAt,
      };
      await saveSettings({ merchantAccount: updated });
      return updated;
    }
  } catch { /* ignore */ }
  return cur;
}
