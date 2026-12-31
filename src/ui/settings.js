// Pakhet — Ayarlar, 20 Dil, İzin & Pil Kalkanı, Promo Kod (Android), Geri Bildirim, KVKK & Batmaz Labs Hukuk
import { App } from '../app.js';
import { S, saveSettings, clearMyActivity, deleteMyProfile, exportMyData, allProducts } from '../lib/state.js';
import {
  getPermissionsStatus,
  requestAppPermission,
  openOsAppSettings,
  requestBatteryUnrestricted,
  syncBackgroundNearbyCalls,
} from '../lib/nativeBridge.js';
import { MONETIZE_CONFIG, isPremium, isMerchantPro, adCooldownRemainingMs, canShowPromoInput, redeemPromoCode } from '../lib/monetize.js';
import { merchantApplication } from '../lib/merchantAuth.js';
import { openPaywall } from './paywall.js';
import { openMerchantPortal } from './merchantPortal.js';
import { APP_META, deviceSummary } from '../lib/net.js';
import { clearVault } from '../lib/vault.js';
import { SUPPORTED_LANGS, setLang, getLang, t } from '../lib/i18n.js';
import { getMapStyleMode, setMapStyleMode } from './map.js';
import { esc } from '../lib/text.js';
import { $, $$, ic, icons, openPage, toast, confirmBox, modal } from './dom.js';

function permBadge(ok) {
  return ok
    ? '<span class="pill lv3">İzin verildi ✓</span>'
    : '<span class="pill lv1">İzin gerekli</span>';
}

export function openKvkkModal() {
  modal(`<div style="text-align:left">
    <h3 style="text-align:center;margin-top:0">KVKK Aydınlatma Metni & Güvenlik</h3>
    <div style="max-height:54vh;overflow-y:auto;font-size:13.5px;line-height:1.6;color:var(--muted);padding-right:4px">
      <p><b>1. Veri Sorumlusu ve Amaç:</b> Batmaz Labs tarafından sunulan Pakhet uygulaması; çevrenizdeki ürün, stok ve mekan bilgilerini gösterebilmek, hedefe varışta AR kamerasını önermek ve yakınınızdaki açık avlardan haberdar etmek amacıyla yalnızca gerekli verileri işler.</p>
      <p><b>2. Telefonunuzda Kalanlar:</b> Mahlasınız, avatarınız, fotoğraflarınız, arama geçmişiniz ve anlık konumunuz yalnızca cihazınızda tutulur; sunucuya gönderilmez.</p>
      <p><b>3. Diğer Kullanıcılarla Paylaşılanlar:</b> “Var/Yok”, stok, fiyat, puan, yorum ve çağrılarınız Pakhet bulutuna kaydedilir ve çevredeki kullanıcılara gösterilir. Bu kayıtlarda adınız değil, kurulumda üretilen rastgele bir takma kimlik bulunur (ör. “Avcı 3F2A”). Çağrının yeri yaklaşık 100 metreye yuvarlanır. Yorumlarınıza kişisel bilgi yazmayın. Ad-soyad, TC kimlik numarası, e-posta, telefon veya rehber istenmez.</p>
      <p><b>3a. Hizmet Sağlayıcılar:</b> Yol tarifi istediğinizde bulunduğunuz nokta ve hedef, rota hesaplanması için OpenStreetMap topluluğunun rota sunucusuna; mahalle adınız için konumunuz OpenStreetMap Nominatim’e; harita kareleri için baktığınız bölge OpenFreeMap ve Esri’ye iletilir.</p>
      <p><b>4. İzinler ve Açık Rıza:</b> Konum, arka plan konum, pil optimizasyonu, kamera (AR) ve bildirim izinleri tamamen isteğe bağlıdır; dilediğiniz an bu ekrandan veya telefon ayarlarından geri alabilirsiniz.</p>
      <p><b>5. KVKK Madde 11 Haklarınız:</b> Verilerinizi JSON olarak dışa aktarabilir, etkinlik geçmişinizi temizleyebilir veya profilinizi, cihazdaki kayıtlarınızı ve buluttaki katkılarınızı tek dokunuşla kalıcı olarak silebilirsiniz. Destek: <b>${APP_META.supportEmail}</b></p>
    </div>
    <div class="legal-links" style="margin-top:10px">
      <a href="${APP_META.privacyUrl}" target="_blank" rel="noopener">${esc(t('privacy_policy'))}</a>
      <a href="${APP_META.eulaUrl}" target="_blank" rel="noopener">${esc(t('eula_link'))}</a>
    </div>
    <button class="btn primary block" data-close style="margin-top:12px">Anladım</button>
  </div>`);
}

function sendFeedback() {
  const dev = deviceSummary();
  const subject = `[Pakhet v${APP_META.version}] Geri Bildirim / Destek`;
  const body = `\n\n---\nUygulama: Pakhet v${APP_META.version} (${APP_META.versionCode})\nPlatform: ${dev.platform} ${dev.osVersion}\nCihaz: ${dev.deviceModel}\nDil: ${getLang()}\n`;
  const mailto = `mailto:${APP_META.supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  try {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(APP_META.supportEmail).catch(() => {});
    }
  } catch { /* ignore */ }
  try {
    window.location.href = mailto;
  } catch { /* ignore */ }
  toast(t('feedback_copied'), '', 3600);
}

export function openSettingsPage() {
  const render = () => {
    const perms = getPermissionsStatus();
    const mapMode = getMapStyleMode();
    const remMs = adCooldownRemainingMs();
    const remSec = Math.ceil(remMs / 1000);
    const prem = isPremium();
    const kvkkDate = S.settings.kvkkAt ? new Date(S.settings.kvkkAt).toLocaleDateString('tr-TR') : 'Onaylandı';
    const langPref = S.settings.lang || 'auto';
    const showPromo = canShowPromoInput();

    return `
      <div class="sec-title">${esc(t('lang_title'))} (20)</div>
      <div class="card">
        <div style="display:flex;align-items:center;gap:10px">
          <span style="color:var(--accent)">${ic('languages')}</span>
          <select id="langSel" style="flex:1;padding:10px 12px;border-radius:12px;border:1px solid var(--line-2);background:var(--surface-2);font-weight:600">
            <option value="auto" ${langPref === 'auto' ? 'selected' : ''}>${esc(t('lang_auto'))}</option>
            ${SUPPORTED_LANGS.map((l) => `<option value="${l.code}" ${langPref === l.code ? 'selected' : ''}>${esc(l.name)} (${l.code})</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="sec-title">Uygulama İzinleri & Pil Kalkanı</div>
      <div class="card perm-list">
        <div class="perm-row">
          <div class="main">
            <b>Konum İzni</b>
            <small class="muted">Çevrendeki dükkanları, en yakın ürünleri ve 50 m doğrulamayı açar.</small>
          </div>
          <div class="perm-act">
            ${permBadge(perms.location)}
            ${perms.location ? '' : '<button class="btn small primary" data-req="location">İzin ver</button>'}
          </div>
        </div>
        <div class="perm-row">
          <div class="main">
            <b>Arka Plan Konumu</b>
            <small class="muted">Hedefe varınca AR bildirimi ve gezinirken yakındaki çağrılar için.</small>
          </div>
          <div class="perm-act">
            ${permBadge(perms.backgroundLocation)}
            ${perms.backgroundLocation ? '' : '<button class="btn small" data-req="backgroundLocation">Aç</button>'}
          </div>
        </div>
        <div class="perm-row">
          <div class="main">
            <b>${esc(t('battery_title'))}</b>
            <small class="muted">${esc(t('battery_desc'))}</small>
          </div>
          <div class="perm-act">
            ${perms.batteryUnrestricted !== false
              ? `<span class="pill lv3">${esc(t('battery_ok'))}</span>`
              : `<span class="pill lv1">Kısıtlı</span><button class="btn small" id="btnBatOpt">${ic('battery-charging')} Aç</button>`}
          </div>
        </div>
        <div class="perm-row">
          <div class="main">
            <b>Kamera (AR & Fotoğraf)</b>
            <small class="muted">Dükkan kapısını AR kamerayla bulmak ve raf fotoğrafı eklemek için.</small>
          </div>
          <div class="perm-act">
            ${permBadge(perms.camera)}
            ${perms.camera ? '' : '<button class="btn small" data-req="camera">İzin ver</button>'}
          </div>
        </div>
        <div class="perm-row">
          <div class="main">
            <b>Bildirimler</b>
            <small class="muted">Hedefe yaklaşınca AR hatırlatması ve yakındaki açık çağrılar.</small>
          </div>
          <div class="perm-act">
            ${permBadge(perms.notifications)}
            ${perms.notifications ? '' : '<button class="btn small" data-req="notifications">Aç</button>'}
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
          <button class="btn small primary" style="flex:1" id="reqAllPerms">${ic('shield-check')} Gerekli İzinleri İste</button>
          ${perms.native ? `<button class="btn small ghost" id="osSettings">${ic('settings')} Cihaz Ayarları</button>` : ''}
        </div>
      </div>

      <div class="sec-title">Harita & Bildirim Tercihleri</div>
      <div class="card">
        <div style="font-weight:600;margin-bottom:8px">Harita Görünümü</div>
        <div class="seg" style="margin-bottom:8px">
          <button type="button" data-ms="city" class="${mapMode === 'city' ? 'on' : ''}">${esc(t('city_view'))}</button>
          <button type="button" data-ms="satellite" class="${mapMode === 'satellite' ? 'on' : ''}">${esc(t('sat_view'))}</button>
        </div>
        <label class="switch">
          <span>Yakındaki açık çağrı bildirimleri<small>Hareket halindeyken yakında çağrı varsa haber ver</small></span>
          <input type="checkbox" id="swNearby" ${S.settings.nearbyNotify !== false ? 'checked' : ''}>
        </label>
        <label class="switch" style="border-bottom:0;padding-bottom:4px">
          <span>Varış & AR bildirimleri<small>Ekran kapalıyken hedefe yaklaşınca haber verir</small></span>
          <input type="checkbox" id="swBg" ${S.settings.bgNotify !== false ? 'checked' : ''}>
        </label>
      </div>

      <div class="sec-title">Üyelik, Reklam & Esnaf Hesabı</div>
      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
          <b>${isMerchantPro() ? '🏪 Esnaf Pro Aktif' : prem ? '👑 Tam Sürüm Aktif' : '✨ Ücretsiz Sürüm'}</b>
          <span class="pill ${prem ? 'gold-pill' : 'lv2'}">${prem ? (S.settings.promoCode ? `Promo: ${esc(S.settings.promoCode)}` : 'Reklamsız') : remSec > 0 ? `${remSec} sn reklamsız` : '1 dk kuralı'}</span>
        </div>
        <p class="muted" style="font-size:13px;line-height:1.5;margin:8px 0 10px">
          Ücretsiz sürümde ürün arama, AR ve çağrı açma öncesi kısa reklam (1 dakikada en fazla 1 kez) gösterilir. <b>Tam Sürüm (Aylık / Yıllık)</b> veya <b>Esnaf Pro</b> ile tamamen reklamsız kullanabilirsin.
        </p>
        <div style="display:grid;gap:8px">
          <button class="btn small primary block" id="btnOpenPaywall">👑 ${prem ? 'Aboneliği Yönet' : 'Tam Sürüm / Esnaf Pro (Aylık & Yıllık)'}</button>
          <button class="btn small ghost block" id="btnOpenMerchant">🏪 ${merchantApplication()?.status === 'approved' ? 'Esnaf Yönetim Paneli' : merchantApplication()?.status === 'pending' ? '⏳ Esnaf Başvuru Durumum' : 'Esnaf / İşletme Hesabına Geç'}</button>
        </div>
        ${showPromo && !prem ? `
          <div class="promo-row" style="margin-top:10px">
            <input id="promoInp" class="allow-copy" maxlength="24" placeholder="${esc(t('promo_ph'))}" />
            <button type="button" class="btn small primary" id="promoBtn">${ic('ticket')} ${esc(t('promo_apply'))}</button>
          </div>
        ` : ''}
      </div>

      <div class="sec-title">Destek & Geri Bildirim</div>
      <div class="card">
        <p class="muted" style="font-size:13.5px;margin:0 0 10px;line-height:1.5">Hata bildirimi veya önerin mi var? Cihaz ve sürüm bilgileri otomatik eklenir (kişisel veri içermez).</p>
        <button class="btn small primary block" id="btnFeedback">${ic('mail')} ${esc(t('feedback_btn'))} (${APP_META.supportEmail})</button>
      </div>

      <div class="sec-title">KVKK, Gizlilik & Veri Yönetimi</div>
      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px">
          <span>${ic('shield')} <b>6698 Sayılı KVKK Uyumu</b></span>
          <span class="pill lv3">${esc(kvkkDate)}</span>
        </div>
        <label class="switch" style="margin-bottom:10px">
          <span>Şifreli Yerel Alışveriş Kasası (Açık Rıza)<small>Ziyaret & kategori özetlerini yalnızca cihazda AES-256-GCM şifreli saklar; kapattığında silinir</small></span>
          <input type="checkbox" id="swVault" ${S.settings.habitVaultConsent ? 'checked' : ''}>
        </label>
        <div style="display:grid;gap:8px">
          <button class="btn small ghost block" id="btnKvkk">${ic('book-open')} KVKK Aydınlatma Metnini Oku</button>
          <button class="btn small block" id="btnExport">${ic('download')} ${esc(t('export_data'))}</button>
          <button class="btn small block" id="btnClearData">${ic('rotate-ccw')} ${esc(t('delete_data'))}</button>
          <button class="btn small danger block" id="btnDeleteProfile">${ic('user-x')} ${esc(t('delete_profile'))}</button>
        </div>
        <div class="legal-links">
          <a href="${APP_META.privacyUrl}" target="_blank" rel="noopener">${esc(t('privacy_policy'))}</a>
          <a href="${APP_META.deleteAccountUrl}" target="_blank" rel="noopener">Veri Silme</a>
          <a href="${APP_META.eulaUrl}" target="_blank" rel="noopener">${esc(t('eula_link'))}</a>
        </div>
      </div>

      <div class="sec-title">Uygulama Özeti</div>
      <div class="card">
        <div class="kv">
          <span>${esc(t('version_label'))}</span><b>${APP_META.appName} ${APP_META.version}</b>
          <span>Yayıncı</span><b><a href="${APP_META.website}" target="_blank" rel="noopener" style="color:var(--accent)">${APP_META.company}</a></b>
          <span>Yüklü dükkan</span><b>${S.places.length.toLocaleString('tr-TR')}</b>
          <span>Ürün kütüphanesi</span><b>${allProducts().length} ürün</b>
        </div>
      </div>`;
  };

  const pg = openPage(t('settings_title'), render());
  const rerender = () => {
    if (!document.body.contains(pg)) return;
    const h1 = $('.page-head h1', pg);
    if (h1) h1.textContent = t('settings_title');
    $('.page-body', pg).innerHTML = render();
    icons(pg);
    wire();
  };

  window.__pakhetPermsChanged = () => rerender();
  window.__lazimPermsChanged = window.__pakhetPermsChanged;

  const wire = () => {
    const langSel = $('#langSel', pg);
    if (langSel) {
      langSel.onchange = async () => {
        const val = langSel.value;
        await saveSettings({ lang: val });
        setLang(val);
        App.applyI18nChrome?.();
        App.refreshTab?.();
        rerender();
      };
    }

    $$('[data-req]', pg).forEach((b) => (b.onclick = async () => {
      await requestAppPermission(b.dataset.req);
      setTimeout(rerender, 400);
    }));
    const batBtn = $('#btnBatOpt', pg);
    if (batBtn) batBtn.onclick = () => {
      requestBatteryUnrestricted();
      setTimeout(rerender, 600);
    };
    $('#reqAllPerms', pg).onclick = async () => {
      await requestAppPermission('all');
      toast('İzin isteği gönderildi');
      setTimeout(rerender, 500);
    };
    const osBtn = $('#osSettings', pg);
    if (osBtn) osBtn.onclick = () => openOsAppSettings();

    $$('[data-ms]', pg).forEach((b) => (b.onclick = () => {
      setMapStyleMode(b.dataset.ms);
      toast(b.dataset.ms === 'satellite' ? 'Uydu görünümüne geçildi' : 'Şehir görünümüne geçildi');
      rerender();
    }));

    $('#swNearby', pg).onchange = async (e) => {
      await saveSettings({ nearbyNotify: e.target.checked });
      syncBackgroundNearbyCalls();
      toast(e.target.checked ? 'Yakındaki çağrı bildirimleri açıldı' : 'Yakındaki çağrı bildirimleri kapatıldı');
    };
    $('#swBg', pg).onchange = async (e) => {
      await saveSettings({ bgNotify: e.target.checked });
      syncBackgroundNearbyCalls();
      toast(e.target.checked ? 'Varış & AR bildirimleri açıldı' : 'Varış bildirimleri kapatıldı');
    };

    $('#btnOpenPaywall', pg).onclick = () => openPaywall(merchantApplication()?.status === 'approved' ? 'merchant' : 'premium', { onSuccess: rerender });
    $('#btnOpenMerchant', pg).onclick = () => openMerchantPortal();
    const promoBtn = $('#promoBtn', pg);
    if (promoBtn) {
      promoBtn.onclick = async () => {
        const inp = $('#promoInp', pg);
        const r = await redeemPromoCode(inp?.value || '');
        if (r.ok) {
          toast(t('promo_ok'), 'xp', 3200);
          rerender();
        } else {
          toast(t('promo_invalid'));
        }
      };
    }

    $('#btnFeedback', pg).onclick = () => sendFeedback();
    const swVault = $('#swVault', pg);
    if (swVault) {
      swVault.onchange = async (e) => {
        const on = e.target.checked;
        await saveSettings({ habitVaultConsent: on });
        if (!on) await clearVault();
        toast(on ? 'Şifreli yerel kasa açık rızayla etkinleştirildi' : 'Açık rıza geri alındı · Şifreli kasa silindi');
      };
    }
    $('#btnKvkk', pg).onclick = () => openKvkkModal();
    $('#btnExport', pg).onclick = () => {
      const data = JSON.stringify(exportMyData(), null, 2);
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pakhet-verilerim-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast('Verilerin JSON olarak indirildi');
    };
    $('#btnClearData', pg).onclick = async () => {
      if (!(await confirmBox('Tüm ürün/stok katkıların, fotoğrafların ve arama geçmişin silinecek; profilin korunacak. Devam edilsin mi?', 'Bilgileri sil'))) return;
      const cloudOk = await clearMyActivity();
      toast(cloudOk ? 'Tüm katkı ve arama bilgilerin temizlendi' : 'Telefondaki veriler temizlendi. Buluttakiler için internete bağlanıp yeniden dene.', '', 4200);
      rerender();
    };
    $('#btnDeleteProfile', pg).onclick = async () => {
      if (!(await confirmBox('Profilin, avatarın, seviyen ve cihazdaki tüm verilerin kalıcı olarak silinecek. Bu işlem geri alınamaz!', 'Kalıcı olarak sil'))) return;
      if (!(await deleteMyProfile())) return toast('Buluttaki katkıların silinemedi. İnternete bağlanıp yeniden dene.', '', 4200);
      toast('Profilin ve tüm verilerin silindi');
      setTimeout(() => location.reload(), 400);
    };
  };

  wire();
  return pg;
}
