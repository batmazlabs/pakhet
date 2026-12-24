// Lazım Gelir & Reklam / Premium Altyapısı
// - Başlangıç aşaması (aktif): Her arama öncesi kısa bir sponsorlu reklam gösterilir;
//   izleyen kullanıcı 3 dakika boyunca (180 sn) başka reklam görmez.
// - Ölçek aşaması (100.000+ toplam kullanıcı & bölgede 5.000+ günlük aktif kullanıcıya ulaşınca
//   premiumGateActive = true yapılarak açılır):
//   Ücretsiz planda günde 1 çağrı + reklam, Premium planda reklamsız & sınırsız çağrı hakkı.
import { S, saveSettings } from './state.js';
import { isIOS, APP_META } from './net.js';
import { trackEvent } from './telemetry.js';
import { modal } from '../ui/dom.js';

export const MONETIZE_CONFIG = {
  // Arama öncesi bekleme ekranında gerçek reklam yoktu, yalnızca "Sponsorlu" yazan bir yer tutucuydu.
  // Gerçek reklam ağı bağlanınca true yapılır.
  adGateActive: false,
  adCooldownMs: 3 * 60 * 1000, // 3 dakika reklamsız pencere
  adDurationSec: 3, // kısa, kullanıcıyı bunaltmayan sponsorlu gösterim süresi
  freeCallsPerDay: 1,
  // 100.000 toplam kullanıcı & 5.000+ günlük çevrimiçi eşiğine ulaşıldığında true yapılır:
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

export function isPremium() {
  return Boolean(S.settings?.premium || S.settings?.promoCode || S.settings?.isAdmin);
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

export function needsSearchAd(now = Date.now()) {
  if (!MONETIZE_CONFIG.adGateActive) return false;
  if (isPremium()) return false;
  return adCooldownRemainingMs(now) <= 0;
}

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
 * Arama öncesi 3 dakikalık soğuma süreli reklam kapısı.
 * 3 dk içinde reklam izlendiyse anında true döner.
 */
export function ensureSearchAdGate(queryLabel = '') {
  if (!needsSearchAd()) return Promise.resolve(true);

  return new Promise((resolve) => {
    let sec = MONETIZE_CONFIG.adDurationSec;
    let done = false;
    const finish = async (ok) => {
      if (done) return;
      done = true;
      clearInterval(timer);
      if (ok) await markAdWatched();
      resolve(ok);
    };

    const m = modal(`<div class="ad-box">
      <div class="ad-top">
        <span class="pill lv1">Sponsorlu</span>
        <span class="ad-timer" id="adTimer">${sec} sn</span>
      </div>
      <div class="ad-visual">
        <img src="./icons/mascot-pakhet.png" alt="Pakhet" class="ad-mascot" />
        <h3>Pakhet ile Çevreni Keşfet</h3>
        <p>${queryLabel ? `<b>“${queryLabel.replace(/[<>&"]/g, '')}”</b> avın hazırlanıyor.` : 'Arama sonuçların hazırlanıyor.'}<br>Bu kısa gösterimden sonra <b>3 dakika boyunca</b> reklamsız arama yapabilirsin.</p>
      </div>
      <button class="btn primary block" id="adContinue" disabled>Aramaya geç (${sec} sn)</button>
      <div class="ad-foot muted">Pakhet’in ücretsiz kalması için kısa sponsorlu içerik gösterilir.</div>
    </div>`, {
      onClose: () => {
        if (!done) finish(sec <= 0);
      },
    });

    const btn = m.el.querySelector('#adContinue');
    const tmEl = m.el.querySelector('#adTimer');
    const timer = setInterval(() => {
      sec--;
      if (sec <= 0) {
        clearInterval(timer);
        if (tmEl) tmEl.textContent = 'Hazır';
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Aramaya geç · 3 dk reklamsız';
        }
      } else {
        if (tmEl) tmEl.textContent = `${sec} sn`;
        if (btn) btn.textContent = `Aramaya geç (${sec} sn)`;
      }
    }, 1000);

    if (btn) {
      btn.onclick = async () => {
        if (btn.disabled) return;
        m.close();
        await finish(true);
      };
    }
  });
}

export function showPremiumGateModal() {
  modal(`<div class="big">👑</div>
    <h3>Günlük Ücretsiz Çağrı Hakkın Doldu</h3>
    <p>Ücretsiz planda günde <b>${MONETIZE_CONFIG.freeCallsPerDay} çağrı</b> açabilirsin. <b>Pakhet Premium</b> ile reklamsız arama ve sınırsız çağrı hakkına geçebilirsin.</p>
    <div style="display:flex;justify-content:center;gap:14px;font-size:12.5px;margin:8px 0">
      <a class="link-btn" href="${APP_META.privacyUrl}" target="_blank" rel="noopener">Gizlilik Politikası</a>
      <a class="link-btn" href="${APP_META.eulaUrl}" target="_blank" rel="noopener">Kullanım Koşulları (EULA)</a>
    </div>
    <button class="btn primary block" data-close>Tamam</button>`);
}
