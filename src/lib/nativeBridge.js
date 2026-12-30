// Android Native Köprü (window.LazimNative) + Tarayıcı / PWA yedeği
// Arka plan varış takibi, Türkçe ses, Vibilia'ya aktarma, yakındaki çağrı bildirimleri ve izin yönetimi.
import { S } from './state.js';
import { getDeviceId } from './cloudSync.js';
import { bountyInfo } from './game.js';
import { distance } from './geo.js';
import { shouldTriggerNearbyCall } from './contextGuard.js';
import { nearestShopsForBgSync } from './dwellDetector.js';
import { APP_META } from './net.js';

const nativeApi = () => (typeof window !== 'undefined' ? (window.PakhetNative || window.LazimNative || null) : null);
const hasNative = () => Boolean(nativeApi());

const notifiedWebCalls = new Map();
let lastWebNotifyAt = 0;

export function isNativeAndroid() {
  return hasNative();
}

export function getPermissionsStatus() {
  if (hasNative()) {
    try {
      return JSON.parse(nativeApi().getPermissionsStatus());
    } catch { /* fallback */ }
  }
  return {
    location: Boolean(S.pos),
    backgroundLocation: false,
    camera: false,
    notifications: typeof Notification !== 'undefined' && Notification.permission === 'granted',
    batteryUnrestricted: true,
    native: false,
  };
}

export async function requestAppPermission(kind) {
  if (hasNative()) {
    try {
      nativeApi().requestPermission(kind);
      return true;
    } catch { return false; }
  }
  if (kind === 'notifications' && typeof Notification !== 'undefined' && Notification.requestPermission) {
    const r = await Notification.requestPermission().catch(() => 'denied');
    window.__pakhetPermsChanged?.();
    return r === 'granted';
  }
  if (kind === 'location' && navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(() => window.__pakhetPermsChanged?.(), () => {}, { enableHighAccuracy: true });
    return true;
  }
  if (kind === 'camera' && navigator.mediaDevices?.getUserMedia) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      s.getTracks().forEach((t) => t.stop());
      window.__pakhetPermsChanged?.();
      return true;
    } catch { return false; }
  }
  return false;
}

export function openOsAppSettings() {
  if (hasNative()) {
    try { nativeApi().openAppSettings(); } catch { /* */ }
  }
}

export function requestBatteryUnrestricted() {
  if (hasNative()) {
    try { nativeApi().requestIgnoreBatteryOptimizations(); return true; } catch { /* */ }
  }
  return false;
}

export function openStoreReview() {
  if (hasNative()) {
    try { nativeApi().openStoreReview(); return true; } catch { /* */ }
  }
  try { window.open(APP_META.playStoreUrl, '_blank', 'noopener'); } catch { /* */ }
  return true;
}

/** Ekran kapalıyken de varış bildirimi gelsin diye Android konum servisini başlatır (başka uygulama açmaz). */
export function startNativeNavTracking(lat, lon, label, placeId) {
  try { nativeApi()?.startBackgroundNav?.(lat, lon, label, placeId); } catch { /* */ }
}

/** Türkçe sesli okuma: Android'de telefonun kendi okuyucusu, tarayıcıda speechSynthesis. */
export function speakTr(text) {
  try {
    if (nativeApi()?.speak) return void nativeApi().speak(String(text));
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'tr-TR';
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch { /* */ }
}
export function stopSpeaking() {
  try {
    if (nativeApi()?.stopSpeaking) nativeApi().stopSpeaking();
    else window.speechSynthesis?.cancel();
  } catch { /* */ }
}

let wake = null;
export function keepScreenOn(on) {
  try {
    if (nativeApi()?.keepScreenOn) return void nativeApi().keepScreenOn(Boolean(on));
    if (on) navigator.wakeLock?.request('screen').then((w) => { wake = w; }).catch(() => {});
    else { wake?.release(); wake = null; }
  } catch { /* */ }
}

/** Hedefi Vibilia'ya gönderir (toplu taşıma). Vibilia kurulu değilse mağaza sayfası açılır. */
export function openVibilia(lat, lon, label) {
  try {
    if (nativeApi()?.openVibilia) return void nativeApi().openVibilia(lat, lon, label || '');
  } catch { /* */ }
  window.open('https://play.google.com/store/apps/details?id=com.vibilia.app', '_blank', 'noopener');
}

export function stopNativeNavTracking() {
  if (hasNative()) {
    try { nativeApi().stopBackgroundNav(); } catch { /* */ }
  }
}

/**
 * Açık çağrıları Android arka plan servisine senkronize eder.
 * Kullanıcı hareket halindeyken yakında açık çağrı varsa bildirim alır.
 */
export function syncBackgroundNearbyCalls() {
  const enabled = S.settings.nearbyNotify !== false && S.settings.bgNotify !== false;
  const open = [...S.help.values()]
    .filter((h) => h.status === 'open' && h.u !== 'me' && !h.answers.some((a) => a.u === 'me'))
    .slice(0, 50)
    .map((h) => ({ id: h.id, text: h.text, lat: h.lat, lon: h.lon, xp: bountyInfo(h).xp }));

  if (hasNative()) {
    try {
      nativeApi().syncNearbyCalls(JSON.stringify(open), enabled && open.length > 0);
    } catch { /* */ }
  }
}

/**
 * Kullanıcının etrafındaki dükkanları + kategori bekleme eşiklerini Android arka plan servisine senkronize eder.
 */
export function syncBackgroundNearbyShops() {
  const enabled = S.settings.bgNotify !== false;
  const pos = S.pos || (S.center ? { lat: S.center[0], lon: S.center[1] } : null);
  const shops = pos ? nearestShopsForBgSync(pos, S.places, 120) : [];
  if (hasNative() && typeof nativeApi().syncNearbyShops === 'function') {
    try {
      nativeApi().syncNearbyShops(JSON.stringify(shops), enabled && shops.length > 0);
    } catch { /* */ }
  }
}

/**
 * Uygulama kapalıyken canlı Supabase çağrı/cevap kontrolü için bağlantı ve açık çağrı listesini Android servisine aktarır.
 */
export async function syncBackgroundCloudWatch() {
  if (!hasNative() || typeof nativeApi().syncCloudWatch !== 'function') return;
  const sbUrl = (typeof window !== 'undefined' && window.PAKHET_SUPABASE_URL) || '';
  const sbKey = (typeof window !== 'undefined' && window.PAKHET_SUPABASE_ANON_KEY) || '';
  const enabled = Boolean(sbUrl && sbKey && S.settings.bgNotify !== false);
  const myCalls = [...S.help.values()]
    .filter((h) => h.status === 'open' && (h.u === 'me' || h.waiters?.includes('me')))
    .slice(0, 35)
    .map((h) => ({ id: h.id, text: h.text }));
  try {
    const devId = await getDeviceId();
    nativeApi().syncCloudWatch(sbUrl, sbKey, devId || '', JSON.stringify(myCalls), enabled);
  } catch { /* */ }
}

/**
 * Ön planda veya PWA modunda konum güncellendikçe yakındaki açık çağrıları kontrol eder.
 */
export function checkWebNearbyCalls(pos, onHit) {
  if (!pos || S.settings.nearbyNotify === false) return;
  const now = Date.now();
  for (const h of S.help.values()) {
    if (h.status !== 'open' || h.u === 'me' || h.answers.some((a) => a.u === 'me')) continue;
    const prev = notifiedWebCalls.get(h.id) || 0;
    if (!shouldTriggerNearbyCall({ pos, call: h, now, lastCallNotifAt: prev, lastGlobalNotifAt: lastWebNotifyAt })) continue;
    const d = distance(pos.lat, pos.lon, h.lat, h.lon);
    notifiedWebCalls.set(h.id, now);
    lastWebNotifyAt = now;
    const xp = bountyInfo(h).xp;
    onHit?.(h, Math.round(d), xp);
    sendWebNotification('Yakında açık av var, puan kaçırma!', `${h.text} (${Math.round(d)} m · +${xp} XP)`);
    return;
  }
}

export function sendWebNotification(title, body) {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(title, { body, icon: './icons/icon-192.png' });
    }
  } catch { /* */ }
}
