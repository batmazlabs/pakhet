// Batmaz Labs Kurumsal Kimlik, Platform Tespiti ve 5 sn Zaman Aşımlı Ağ Yardımcıları
export const APP_META = {
  appName: 'Pakhet',
  appSlug: 'pakhet',
  version: '3.5.2',
  versionCode: 11,
  company: 'Batmaz Labs',
  team: 'Batmaz Labs Ekibi',
  website: 'https://batmazlabs.com',
  privacyUrl: 'https://batmazlabs.com/pakhet-privacy.html',
  deleteAccountUrl: 'https://batmazlabs.com/pakhet-privacy.html#delete',
  eulaUrl: 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/',
  versionUrl: 'https://batmazlabs.com/version.json',
  supportEmail: 'support@batmazlabs.com',
  infoEmail: 'info@batmazlabs.com',
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.pakhet.app',
  appStoreUrl: 'https://apps.apple.com/app/id6851661063',
};

export function isIOS() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isAndroid() {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '') || Boolean(typeof window !== 'undefined' && window.PakhetNative);
}

export function getPlatform() {
  if (isIOS()) return 'ios';
  if (isAndroid()) return 'android';
  return 'web';
}

export function deviceSummary() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : 'node';
  const plat = getPlatform();
  const osMatch = ua.match(/Android\s([\d.]+)|OS\s([\d_]+)\slike Mac/i);
  const osVersion = osMatch ? (osMatch[1] || (osMatch[2] || '').replace(/_/g, '.')) : plat;
  const modelMatch = ua.match(/Android [^;]+;\s*([^)]+)\)/i);
  const deviceModel = modelMatch ? modelMatch[1].split('Build/')[0].trim().slice(0, 48) : plat;
  return { platform: plat, osVersion, deviceModel };
}

/**
 * Standart Batmaz Labs ağ çağrısı:
 * Varsayılan 5 sn AbortController zaman aşımı; internet yoksa asla donmaz.
 */
export async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function compareSemver(a = '0.0.0', b = '0.0.0') {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}
