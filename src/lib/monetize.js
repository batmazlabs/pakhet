// Pakhet Gelir, Gerçek AdMob (1 dk soğuma) & Google Play Abonelik (Aylık/Yıllık Tam Sürüm + Esnaf Pro) Altyapısı
// - Reklam yerleşimleri (1 dakikada en fazla 1 geçiş reklamı; Tam Sürüm / Esnaf Pro / Admin / Promo için 0 reklam):
//   1) Ürün araması öncesi
//   2) AR modu açılmadan önce
//   3) Yeni çağrı açmadan önce
// - Uzaktan yapılandırma (Supabase app_remote_config) ile eşikler yeni APK çıkmadan yönetilebilir.
import { S, saveSettings } from './state.js';
import { isIOS, APP_META, fetchWithTimeout } from './net.js';
import { trackEvent } from './telemetry.js';
import {
  isNativeAndroid,
  showNativeInterstitialAd,
  showNativeRewardedAd,
  purchaseNativeSubscription,
  restoreNativePurchases,
} from './nativeBridge.js';

export const SUBSCRIPTION_PLANS = {
  premium_monthly: {
    sku: 'pakhet_premium_monthly',
    tier: 'premium',
    period: 'monthly',
    title: 'Tam Sürüm · Aylık',
    fallbackPrice: '49,99 ₺ / ay',
    badge: '',
  },
  premium_yearly: {
    sku: 'pakhet_premium_yearly',
    tier: 'premium',
    period: 'yearly',
    title: 'Tam Sürüm · Yıllık',
    fallbackPrice: '389,99 ₺ / yıl',
    badge: '%35 Tasarruf',
  },
  merchant_monthly: {
    sku: 'pakhet_merchant_monthly',
    tier: 'merchant',
    period: 'monthly',
    title: 'Esnaf Pro · Aylık',
    fallbackPrice: '199,99 ₺ / ay',
    badge: 'Reklamsız',
  },
  merchant_yearly: {
    sku: 'pakhet_merchant_yearly',
    tier: 'merchant',
    period: 'yearly',
    title: 'Esnaf Pro · Yıllık',
    fallbackPrice: '1.499,99 ₺ / yıl',
    badge: '%37 Tasarruf',
  },
};

export const MONETIZE_CONFIG = {
  adGateActive: true,
  adCooldownMs: 60 * 1000, // 1 dakika reklamsız pencere
  freeCallsPerDay: 1,
  // Uzaktan Supabase app_remote_config ile de değiştirilebilir (100K kullanıcı / 5K DAU eşiği)
  premiumGateActive: false,
  scaleThresholdUsers: 100000,
  scaleThresholdDau: 5000,
};

const VALID_PROMO_CODES = new Set(['BATMAZ26', 'PAKHET26', 'LIONESS26']);

function todayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Apple Guideline 3.1.1: Harici promo kod alanı iOS'ta kesinlikle gizlenir. */
export function canShowPromoInput() {
  return !isIOS();
}

export function isMerchantPro() {
  return Boolean(S.settings?.merchantPro || S.settings?.isAdmin);
}

/** Tam Sürüm veya Esnaf Pro veya Promo veya Admin -> %100 reklamsız */
export function isPremium() {
  return Boolean(S.settings?.premium || S.settings?.merchantPro || S.settings?.promoCode || S.settings?.isAdmin);
}

export async function redeemPromoCode(rawCode) {
  if (isIOS()) return { ok: false, reason: 'ios_blocked' };
  const code = String(rawCode || '').trim().toUpperCase();
  if (!VALID_PROMO_CODES.has(code)) return { ok: false, reason: 'invalid' };
  await saveSettings({ premium: true, promoCode: code });
  trackEvent('promo_redeemed', { code_len: code.length }).catch(() => {});
  return { ok: true, code };
}

export function adCooldownRemainingMs(now = Date.now()) {
  if (isPremium()) return 0;
  const last = Number(S.settings?.lastAdAt || 0);
  if (!last) return 0;
  return Math.max(0, MONETIZE_CONFIG.adCooldownMs - (now - last));
}

export function needsInterstitialAd(now = Date.now()) {
  if (!MONETIZE_CONFIG.adGateActive) return false;
  if (isPremium()) return false;
  return adCooldownRemainingMs(now) <= 0;
}
export const needsSearchAd = needsInterstitialAd;

export async function markAdWatched(now = Date.now()) {
  await saveSettings({ lastAdAt: now });
}

export function dailyCallStatus(now = Date.now()) {
  const today = todayKey(now);
  const dc = S.settings?.dailyCalls || { date: '', count: 0 };
  const used = dc.date === today ? dc.count : 0;
  const limited = MONETIZE_CONFIG.premiumGateActive && !isPremium();
  const remaining = limited ? Math.max(0, MONETIZE_CONFIG.freeCallsPerDay - used) : Infinity;
  return {
    today,
    used,
    limit: MONETIZE_CONFIG.freeCallsPerDay,
    limited,
    allowed: !limited || used < MONETIZE_CONFIG.freeCallsPerDay,
    remaining,
    premiumGateActive: MONETIZE_CONFIG.premiumGateActive,
  };
}

export async function recordHelpCallCreated(now = Date.now()) {
  const today = todayKey(now);
  const dc = S.settings?.dailyCalls || { date: '', count: 0 };
  const count = dc.date === today ? dc.count + 1 : 1;
  await saveSettings({ dailyCalls: { date: today, count } });
}

/**
 * Ortak gerçek Google AdMob geçiş reklamı kapısı (1 dakika soğuma süresi).
 * - Yerel Android AdMob SDK varsa gerçek Interstitial gösterir.
 * - Reklam yüklü değilse veya web/masaüstündeyse kullanıcıyı asla kilitlemeden devam ettirir.
 */
export async function ensureAdGate(placement = 'search') {
  if (!needsInterstitialAd()) return true;
  if (!isNativeAndroid()) return true;
  try {
    const res = await showNativeInterstitialAd(placement);
    if (res?.shown) {
      await markAdWatched();
      trackEvent('ad_impression', { placement }).catch(() => {});
    }
  } catch { /* reklam yüklenemediyse kullanıcı deneyimini bozma */ }
  return true;
}

/** 1) Ürün araması öncesi reklam kapısı (1 dk soğuma) */
export function ensureSearchAdGate() {
  return ensureAdGate('search');
}

/** 2) AR kamerası açılmadan önce reklam kapısı (1 dk soğuma) */
export function ensureArAdGate() {
  return ensureAdGate('ar');
}

/** 3) Yeni çağrı açmadan önce reklam kapısı (1 dk soğuma) */
export function ensureHelpCallAdGate() {
  return ensureAdGate('help_call');
}

/** Günlük ücretsiz çağrı hakkı dolduğunda ödüllü reklam ile +1 çağrı açar */
export async function watchRewardedForExtraCall() {
  if (!isNativeAndroid()) return false;
  const r = await showNativeRewardedAd('extra_call');
  if (r?.rewarded) {
    const today = todayKey();
    const dc = S.settings?.dailyCalls || { date: today, count: 1 };
    await saveSettings({ dailyCalls: { date: today, count: Math.max(0, (dc.count || 1) - 1) } });
    await markAdWatched();
    trackEvent('rewarded_extra_call').catch(() => {});
    return true;
  }
  return false;
}

/** Google Play Billing üzerinden gerçek Aylık/Yıllık abonelik satın alma */
export async function purchaseSubscriptionPlan(sku) {
  if (!isNativeAndroid()) {
    return { ok: false, reason: 'store_only', message: 'Abonelik satın alma yalnızca Google Play / App Store sürümünde çalışır.' };
  }
  const res = await purchaseNativeSubscription(sku);
  if (res?.ok) {
    const isMerch = String(sku).includes('merchant');
    await saveSettings({
      premium: true,
      merchantPro: isMerch ? true : Boolean(S.settings?.merchantPro),
      activeSku: sku,
      subscribedAt: Date.now(),
    });
    trackEvent('subscription_purchased', { sku }).catch(() => {});
  }
  return res || { ok: false, reason: 'cancelled' };
}

/** Aktif Google Play aboneliklerini geri yükler ve cihaz durumunu günceller */
export async function syncPlaySubscriptions() {
  if (!isNativeAndroid()) return { ok: false, skus: [] };
  const res = await restoreNativePurchases();
  const skus = Array.isArray(res?.skus) ? res.skus : [];
  if (skus.length) {
    const hasMerch = skus.some((s) => String(s).includes('merchant'));
    const hasPrem = skus.some((s) => String(s).includes('premium')) || hasMerch;
    await saveSettings({
      premium: hasPrem || Boolean(S.settings?.promoCode),
      merchantPro: hasMerch,
      activeSku: skus[0],
    });
  }
  return { ok: true, skus };
}

/** Supabase app_remote_config üzerinden reklam/kota eşiklerini uzaktan senkronize eder (5 sn timeout). */
export async function syncRemoteMonetizeConfig() {
  if (typeof window === 'undefined') return false;
  const url = (window.PAKHET_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = window.PAKHET_SUPABASE_ANON_KEY || '';
  if (!url || !key) return false;
  try {
    const res = await fetchWithTimeout(`${url}/rest/v1/app_remote_config?select=key,value&limit=20`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    }, 5000);
    if (!res.ok) return false;
    const rows = await res.json();
    for (const r of rows || []) {
      if (r.key === 'ad_gate_active') MONETIZE_CONFIG.adGateActive = r.value === 'true' || r.value === true;
      if (r.key === 'ad_cooldown_sec' && Number(r.value) >= 15) MONETIZE_CONFIG.adCooldownMs = Number(r.value) * 1000;
      if (r.key === 'premium_gate_active') MONETIZE_CONFIG.premiumGateActive = r.value === 'true' || r.value === true;
      if (r.key === 'free_calls_per_day' && Number(r.value) >= 1) MONETIZE_CONFIG.freeCallsPerDay = Number(r.value);
    }
    return true;
  } catch {
    return false;
  }
}

export function showPremiumGateModal(onOpenPaywall = null) {
  if (typeof onOpenPaywall === 'function') {
    onOpenPaywall('premium');
    return;
  }
  if (typeof window !== 'undefined' && typeof window.__pakhetOpenPaywall === 'function') {
    window.__pakhetOpenPaywall('premium');
  }
}
