// Pakhet Tam Sürüm (Bireysel) & Esnaf Pro (Kurumsal) Abonelik Ekranı (Aylık / Yıllık)
// Apple Guideline 3.1.2 (EULA + Gizlilik bağlantıları) ve 3.1.1 (iOS'ta promo kodu gizli) tam uyumlu.
import {
  SUBSCRIPTION_PLANS,
  isPremium,
  isMerchantPro,
  canShowPromoInput,
  redeemPromoCode,
  purchaseSubscriptionPlan,
  syncPlaySubscriptions,
  watchRewardedForExtraCall,
} from '../lib/monetize.js';
import { getNativePricesMap, isNativeAndroid } from '../lib/nativeBridge.js';
import { APP_META } from '../lib/net.js';
import { esc } from '../lib/text.js';
import { $, $$, ic, icons, openPage, toast } from './dom.js';

export function openPaywall(initialTab = 'premium', { onSuccess = null, showRewardedCall = false } = {}) {
  let tab = initialTab === 'merchant' ? 'merchant' : 'premium';
  let period = 'yearly';

  const render = () => {
    const prices = getNativePricesMap();
    const prem = isPremium();
    const merchPro = isMerchantPro();
    const isMerchTab = tab === 'merchant';
    const planKey = isMerchTab
      ? (period === 'yearly' ? 'merchant_yearly' : 'merchant_monthly')
      : (period === 'yearly' ? 'premium_yearly' : 'premium_monthly');
    const plan = SUBSCRIPTION_PLANS[planKey];
    const monthlyPlan = SUBSCRIPTION_PLANS[isMerchTab ? 'merchant_monthly' : 'premium_monthly'];
    const yearlyPlan = SUBSCRIPTION_PLANS[isMerchTab ? 'merchant_yearly' : 'premium_yearly'];
    const mPrice = prices[monthlyPlan.sku] || monthlyPlan.fallbackPrice;
    const yPrice = prices[yearlyPlan.sku] || yearlyPlan.fallbackPrice;
    const activePrice = prices[plan.sku] || plan.fallbackPrice;

    return `<div class="pw-wrap">
      <div class="pw-hero">
        <span class="pill gold-pill">${isMerchTab ? '🏪 Esnaf / Kurumsal' : '👑 Pakhet Tam Sürüm'}</span>
        <h2>${isMerchTab ? 'Dükkanını Canlı Vitrine Taşı' : 'Reklamsız, Sınırsız Keşif'}</h2>
        <p>${isMerchTab
          ? 'Reklamsız deneyim + onaylı dükkanında canlı stok yönetimi ve müşteri puan analizi.'
          : 'Arama, AR yürüyüş ve çağrı açarken sıfır reklam — sınırsız çağrı hakkı.'}</p>
      </div>

      <div class="seg" style="margin:12px 0">
        <button type="button" data-pwtab="premium" class="${tab === 'premium' ? 'on' : ''}">👑 Bireysel Tam Sürüm</button>
        <button type="button" data-pwtab="merchant" class="${tab === 'merchant' ? 'on' : ''}">🏪 Esnaf Pro</button>
      </div>

      <div class="card pw-perks">
        ${isMerchTab ? `
          <div class="pw-perk">✅ <b>%100 Reklamsız</b> — arama, AR ve tüm özelliklerde sıfır reklam</div>
          <div class="pw-perk">📦 <b>Canlı Stok Yönetim Paneli</b> — dükkanındaki ürün ve stokları anlık güncelle</div>
          <div class="pw-perk">📊 <b>Ürün & Dükkan Puan Analizi</b> — müşterilerin hangi ürünü beğendiğini gör</div>
          <div class="pw-perk">🛡️ <b>Doğrulanmış Esnaf Rozeti</b> — vergi levhası onaylı güven rozeti (+%10 XP)</div>
          <div class="pw-perk">🧭 <b>Kaşif Gibi Kullan</b> — esnaf hesabınla normal kullanıcı gibi arama & keşif yap</div>
        ` : `
          <div class="pw-perk">🚫 <b>Sıfır Reklam</b> — ürün aramada, AR kamerada ve çağrı açarken bekleme yok</div>
          <div class="pw-perk">📣 <b>Sınırsız Çağrı Hakkı</b> — bulamadığın her ürün için dilediğin kadar av başlat</div>
          <div class="pw-perk">⚡ <b>Öncelikli Av Bildirimi</b> — aradığın ürün bulunduğunda anında haberdar ol</div>
          <div class="pw-perk">🦁 <b>Batmaz Labs Desteği</b> — Pakhet’in bağımsız büyümesine katkı sağla</div>
        `}
      </div>

      <div class="pw-plans">
        <button type="button" class="pw-plan ${period === 'yearly' ? 'on' : ''}" data-pwper="yearly">
          <div class="pw-plan-top"><b>Yıllık Plan</b><span class="pill lv3">${esc(yearlyPlan.badge)}</span></div>
          <div class="pw-price">${esc(yPrice)}</div>
          <small class="muted">En avantajlı · dilediğin zaman iptal</small>
        </button>
        <button type="button" class="pw-plan ${period === 'monthly' ? 'on' : ''}" data-pwper="monthly">
          <div class="pw-plan-top"><b>Aylık Plan</b></div>
          <div class="pw-price">${esc(mPrice)}</div>
          <small class="muted">Esnek · her ay yenilenir</small>
        </button>
      </div>

      ${(isMerchTab ? merchPro : prem) ? `
        <div class="card" style="text-align:center;border:1.5px solid var(--ok);margin-top:10px">
          <b>✅ ${isMerchTab ? 'Esnaf Pro Üyeliğin Aktif' : 'Tam Sürüm Üyeliğin Aktif'}</b>
        </div>
      ` : `
        <button class="btn primary block" id="pwBuyBtn" style="margin-top:12px">
          ${ic('crown')} ${esc(plan.title)} · ${esc(activePrice)}
        </button>
      `}

      ${showRewardedCall && isNativeAndroid() && !prem ? `
        <button class="btn ghost block" id="pwRewardBtn" style="margin-top:8px">
          🎬 Kısa reklam izle · +1 ek çağrı hakkı aç
        </button>
      ` : ''}

      <button class="btn ghost block" id="pwRestoreBtn" style="margin-top:8px">
        ${ic('rotate-ccw')} Satın Alımları Geri Yükle
      </button>

      ${canShowPromoInput() && !prem ? `
        <div class="promo-row" style="margin-top:12px">
          <input id="pwPromoInp" class="allow-copy" maxlength="24" placeholder="Promo kodu (Android)" />
          <button type="button" class="btn small primary" id="pwPromoBtn">Uygula</button>
        </div>
      ` : ''}

      <div class="legal-links" style="margin-top:14px">
        <a href="${APP_META.privacyUrl}" target="_blank" rel="noopener">Gizlilik Politikası</a>
        <a href="${APP_META.eulaUrl}" target="_blank" rel="noopener">Kullanım Koşulları (EULA)</a>
      </div>
      <p class="muted" style="font-size:11.5px;text-align:center;margin-top:6px;line-height:1.45">
        Ödeme Google Play / App Store hesabınızdan tahsil edilir; abonelik yenileme döneminden 24 saat önce iptal edilmediği sürece otomatik yenilenir.
      </p>
    </div>`;
  };

  const pg = openPage('Pakhet Tam Sürüm', render(), { cls: 'over-tabs' });

  const wire = () => {
    $$('[data-pwtab]', pg).forEach((b) => (b.onclick = () => {
      tab = b.dataset.pwtab;
      rerender();
    }));
    $$('[data-pwper]', pg).forEach((b) => (b.onclick = () => {
      period = b.dataset.pwper;
      rerender();
    }));
    const buy = $('#pwBuyBtn', pg);
    if (buy) {
      buy.onclick = async () => {
        const isMerchTab = tab === 'merchant';
        const sku = isMerchTab
          ? (period === 'yearly' ? SUBSCRIPTION_PLANS.merchant_yearly.sku : SUBSCRIPTION_PLANS.merchant_monthly.sku)
          : (period === 'yearly' ? SUBSCRIPTION_PLANS.premium_yearly.sku : SUBSCRIPTION_PLANS.premium_monthly.sku);
        buy.disabled = true;
        const r = await purchaseSubscriptionPlan(sku);
        buy.disabled = false;
        if (r.ok) {
          toast('🎉 Üyeliğin aktif edildi! Reklamsız Pakhet’e hoş geldin.', 'xp', 4000);
          rerender();
          onSuccess?.();
        } else {
          toast(r.message || 'Satın alma tamamlanmadı', '', 3500);
        }
      };
    }
    const rew = $('#pwRewardBtn', pg);
    if (rew) {
      rew.onclick = async () => {
        const ok = await watchRewardedForExtraCall();
        if (ok) {
          toast('🎉 +1 ek çağrı hakkı açıldı!', 'xp');
          onSuccess?.();
        } else {
          toast('Ödüllü reklam şu an hazır değil, birazdan tekrar dene.');
        }
      };
    }
    $('#pwRestoreBtn', pg).onclick = async () => {
      const r = await syncPlaySubscriptions();
      if (r.skus.length) {
        toast(`✅ ${r.skus.length} aktif abonelik geri yüklendi!`, 'xp');
        rerender();
        onSuccess?.();
      } else {
        toast('Aktif mağaza aboneliği bulunamadı.');
      }
    };
    const pBtn = $('#pwPromoBtn', pg);
    if (pBtn) {
      pBtn.onclick = async () => {
        const r = await redeemPromoCode($('#pwPromoInp', pg)?.value || '');
        if (r.ok) {
          toast('🎉 Promo kodu uygulandı! Reklamsız Tam Sürüm aktif.', 'xp', 3600);
          rerender();
          onSuccess?.();
        } else {
          toast('Geçersiz promo kodu.');
        }
      };
    }
  };

  const rerender = () => {
    if (!document.body.contains(pg)) return;
    $('.page-body', pg).innerHTML = render();
    icons(pg);
    wire();
  };

  wire();
  return pg;
}
