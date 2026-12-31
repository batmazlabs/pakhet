// Lazım — Profil: Tek seviye (1-100), dinamik birleşik ünvan ("Otomotiv Dedektifi"),
// Avatar Stüdyosu, XP sayısız okunaklı rütbe tablosu, 64 gizli/ilerlemeli rozet ve Ayarlar & KVKK.
import { App } from '../app.js';
import { S, myProgress, saveMe, saveSettings, mahName, offerInfo } from '../lib/state.js';
import { RANK_TIERS, ADD_PLACE_LEVEL, ADD_PLACE_TRUST, MAX_LEVEL } from '../lib/game.js';
import { esc } from '../lib/text.js';
import { $, $$, ic, icons, openPage, toast, avatar, modal, goBack } from './dom.js';
import { openAvatarStudio } from './avatar.js';
import { openSettingsPage } from './settings.js';
import { openHowToGuide } from './guide.js';
import { openPaywall } from './paywall.js';
import { openMerchantPortal, roleBadgeHtml } from './merchantPortal.js';
import { merchantApplication } from '../lib/merchantAuth.js';
import { isPremium } from '../lib/monetize.js';

export function profileHtml() {
  const p = myProgress();
  const st = p.stats;
  const me = S.me;
  const shown = p.combinedTitle || p.level.name;
  const next = p.level.next;
  const merchants = [...S.merchants.entries()];

  // Gizli/ilerlemeli rozet sistemi: yalnızca başlanmış (cur > 0) veya kazanılmış rozetler görünür!
  const visibleBadges = (p.badgeProgress || []).filter((b) => b.visible);
  const earnedBadges = visibleBadges.filter((b) => b.earned);
  const inProgressBadges = visibleBadges.filter((b) => !b.earned).sort((a, b) => (b.cur / b.target) - (a.cur / a.target));

  return `<div class="prof">
      <button class="prof-av-btn" id="openAvatarBtn" aria-label="Avatar Stüdyosu">
        ${avatar('me', 'lg')}
        <span class="prof-av-edit">${ic('palette')}</span>
      </button>
      <h2>${esc(me.nick || 'Yeni Kaşif')}</h2>
      <div style="margin:4px 0 6px">${roleBadgeHtml()} ${isPremium() ? '<span class="pill lv3">👑 Reklamsız</span>' : ''}</div>
      <div class="title">${esc(shown)}</div>
      <div class="prof-lv-pill">Seviye <b>${p.level.n}</b> / ${MAX_LEVEL} · ${esc(p.level.name)}</div>
    </div>

    <div class="lvbar"><i style="width:${Math.round(p.level.prog * 100)}%"></i></div>
    <div class="muted" style="font-size:13px;text-align:center">
      ${next ? `Seviye ${next.n} yolunda %${Math.round(p.level.prog * 100)} tamamlandı` : 'Zirvedesin: Efsane!'}
    </div>

    ${p.dominantDomain ? `<div class="domain-chip-bar">
      <span class="pill lv2">${p.dominantDomain.icon} Baskın alanın: <b>${esc(p.dominantDomain.prefix)}</b></span>
      <span class="muted" style="font-size:12px">Katkıların değiştikçe ön ekin ve avatar kıyafetin güncellenir</span>
    </div>` : `<div class="domain-chip-bar">
      <span class="muted" style="font-size:12.5px">Bir alanda (Fırın, Çorba, Otomotiv, Hırdavat…) öne çıktığında ünvanın ve avatar kıyafetin ona göre şekillenir.</span>
    </div>`}

    <div class="prof-quick-acts">
      <button class="btn small primary" id="studioBtn">${ic('wand-2')} Avatar Stüdyosu</button>
      <button class="btn small ghost" id="editMe">${ic('pencil')} İsmi düzenle</button>
    </div>

    <div class="trust-card">
      <div class="tc-top">
        <span>${ic('shield-check')} <b>Güvenilirlik Skoru</b></span>
        <b class="tc-val">${p.trust} / 100</b>
      </div>
      <div class="lvbar" style="height:8px;margin:7px 0 4px"><i style="width:${p.trust}%;background:linear-gradient(90deg,var(--gold),var(--ok))"></i></div>
      <small class="muted">Başlangıç puanı 50’dir; doğru katkılar ve fotoğraflı teyitlerle yükselir. Yeni dükkan eklemek için Seviye ${ADD_PLACE_LEVEL} ve ${ADD_PLACE_TRUST}+ Güven gerekir.</small>
    </div>

    ${merchants.length ? `<div class="card" style="margin-top:12px">
      <b>🏪 Esnaf / Çalışan Kaydın</b>
      <div class="muted" style="font-size:13px;margin:4px 0 8px">${merchants.map(([, m]) => `${esc(m.placeName)} (${m.role === 'owner' ? 'Sahibi' : 'Çalışanı'})`).join(' · ')}</div>
      <label class="switch" style="border:0;padding:4px 0">
        <span>Profilimde göster<small>Başkaları hangi dükkanda çalıştığını görsün mü?</small></span>
        <input type="checkbox" id="showWork" ${S.settings.showWorkOnProfile ? 'checked' : ''}>
      </label>
    </div>` : ''}

    <div class="stats">
      <div class="stat"><b>${st.helped || 0}</b><span>çözülen av</span></div>
      <div class="stat"><b>${st.confirms}</b><span>ürün teyidi</span></div>
      <div class="stat"><b>${st.stockUpdates || 0}</b><span>stok girişi</span></div>
      <div class="stat"><b>${st.rates}</b><span>puanlama</span></div>
      <div class="stat"><b>${st.places.size}</b><span>dükkan</span></div>
      <div class="stat"><b>${st.newPins}</b><span>ilk bulan</span></div>
    </div>

    <div class="sec-title">Rozetler · ${earnedBadges.length} kazanıldı${inProgressBadges.length ? ` · ${inProgressBadges.length} yolda` : ''}</div>
    ${visibleBadges.length ? `
      <div class="badges">
        ${earnedBadges.map((b) => `<div class="badge earned">
          <span class="e">${b.icon}</span>
          <b>${esc(b.name)}</b>
          <span>${esc(b.desc)}</span>
          <div class="badge-prog ok">Tamamlandı ✓</div>
        </div>`).join('')}
        ${inProgressBadges.map((b) => {
          const pct = Math.max(8, Math.round((b.cur / b.target) * 100));
          return `<div class="badge progress">
            <span class="e">${b.icon}</span>
            <b>${esc(b.name)}</b>
            <span>${esc(b.desc)}</span>
            <div class="b-bar"><i style="width:${pct}%"></i></div>
            <div class="badge-prog">${b.cur}/${b.target}</div>
          </div>`;
        }).join('')}
      </div>
      <div class="hint" style="text-align:center;margin-top:8px">Keşfettikçe yeni gizli rozetler açılır ve ilerlemen burada görünür.</div>
    ` : `<div class="card muted" style="text-align:center;font-size:14px">
      İlk stok girişini, puanlamanı veya çağrı çözümünü yaptığında gizli rozetlerin burada ilerleme sayaçlarıyla birlikte açılacak!
    </div>`}

    <div class="sec-title">Rütbe Basamakları (Sv. 1–100)</div>
    <div class="rank-grid">
      ${RANK_TIERS.map((rt, idx) => {
        const cur = p.level.n >= rt.lv && (idx === RANK_TIERS.length - 1 || p.level.n < RANK_TIERS[idx + 1].lv);
        const passed = p.level.n >= rt.lv;
        return `<div class="rank-tile ${cur ? 'cur' : passed ? 'done' : 'lock'}">
          <span class="rt-ico">${rt.badge}</span>
          <div class="rt-main">
            <div class="rt-name">${esc(rt.name)}</div>
            <div class="rt-lv">Seviye ${rt.lv}${rt.unlock ? ` · ${esc(rt.unlock)}` : ''}</div>
          </div>
          ${cur ? '<span class="pill lv3">Şu an</span>' : passed ? '<span class="rt-chk">✓</span>' : '<span class="rt-lock">🔒</span>'}
        </div>`;
      }).join('')}
    </div>

    <div style="margin-top:20px;display:grid;gap:10px">
      <button class="btn primary block" id="profMerchantBtn">🏪 ${merchantApplication()?.status === 'approved' ? 'Esnaf Yönetim Paneli (Canlı Stok & Puanlar)' : merchantApplication()?.status === 'pending' ? '⏳ Esnaf Başvuru Durumum' : 'Esnaf / İşletme Hesabına Geç (Kurumsal)'}</button>
      <button class="btn block" id="profPaywallBtn" style="background:rgba(180,123,9,.12);color:#6B4803;border:1px solid rgba(180,123,9,.32)">👑 ${isPremium() ? 'Üyeliğimi Yönet (Tam Sürüm)' : 'Pakhet Tam Sürüm · Reklamsız (Aylık/Yıllık)'}</button>
      <button class="btn block" id="addPlace">${ic('plus')} Yeni dükkan ekle ${p.level.n < ADD_PLACE_LEVEL || p.trust < ADD_PLACE_TRUST ? `(Sv.${ADD_PLACE_LEVEL} · Güven ${ADD_PLACE_TRUST}+)` : ''}</button>
      <button class="btn block ghost" id="howToBtn">${ic('circle-help')} Uygulama nasıl kullanılır?</button>
      <button class="btn block" id="settingsBtn">${ic('settings')} Ayarlar, İzinler & KVKK</button>
    </div>`;
}

export function openProfile() {
  const pg = openPage('Profil', profileHtml(), {
    cls: 'over-tabs',
    actions: `<button class="icon-btn" id="profSettingsTop" aria-label="Ayarlar">${ic('settings')}</button>`,
    onClose: () => App.syncTab?.(),
  });
  $('#profSettingsTop', pg).onclick = () => openSettingsPage();
  wireProfile(pg);
  return pg;
}

function wireProfile(pg) {
  const rerender = () => {
    if (!document.body.contains(pg)) return;
    $('.page-body', pg).innerHTML = profileHtml();
    icons(pg);
    wireProfile(pg);
    App.updateMeBtn?.();
  };
  const sw = $('#showWork', pg);
  if (sw) sw.onchange = async (e) => {
    await saveSettings({ showWorkOnProfile: e.target.checked });
    toast(e.target.checked ? 'İş yeri bilgisi profilinde görünür' : 'İş yeri bilgisi profilinden gizlendi');
  };
  const openStudio = () => openAvatarStudio(openPage, icons, toast, goBack, rerender);
  $('#openAvatarBtn', pg).onclick = openStudio;
  $('#studioBtn', pg).onclick = openStudio;
  $('#editMe', pg).onclick = () => editMe(rerender);
  $('#profMerchantBtn', pg).onclick = () => openMerchantPortal();
  $('#profPaywallBtn', pg).onclick = () => openPaywall(merchantApplication()?.status === 'approved' ? 'merchant' : 'premium', { onSuccess: rerender });
  $('#addPlace', pg).onclick = () => App.addPlace();
  $('#howToBtn', pg).onclick = () => openHowToGuide();
  $('#settingsBtn', pg).onclick = () => openSettingsPage();
}

export function editMe(done) {
  const p = myProgress();
  const pg = openPage('İsim ve Bilgiler', `<div class="prof">${avatar('me', 'lg')}
      <div class="title" style="margin-top:10px">${esc(p.combinedTitle)}</div>
      <div class="muted" style="font-size:13px;margin-top:4px">Ünvanın seviyene ve en aktif olduğun ürün grubuna göre otomatik güncellenir.</div>
    </div>
    <div class="field"><label>İsim ya da mahlas</label><input id="nick" maxlength="24" value="${esc(S.me.nick || '')}" placeholder="ör. Şehir Kaşifi"></div>
    <button class="btn primary block" id="save">Kaydet</button>`);
  $('#save', pg).onclick = async () => {
    await saveMe({ nick: $('#nick', pg).value.trim() || 'Kaşif' });
    goBack();
    toast('Profil kaydedildi');
    App.updateMeBtn?.();
    done?.();
  };
}

export { modal, mahName, offerInfo };
