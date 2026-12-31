// Pakhet Esnaf / İşletme Başvuru (Vergi Levhası Kontrolü) & Canlı Stok / Salt-Okunur Puan Paneli
import { App } from '../app.js';
import { S, addEvent, saveSettings, offersAt, offerInfo, storeScore, productOf, newId, nearestMah, mahName, districtOfMah } from '../lib/state.js';
import {
  validateTaxNumber,
  merchantApplication,
  submitMerchantApplication,
  syncMerchantApplicationStatus,
  accountRole,
} from '../lib/merchantAuth.js';
import { isMerchantPro } from '../lib/monetize.js';
import { CATEGORIES, catInfo } from '../data/catalog.js';
import { distance } from '../lib/geo.js';
import { pickPhoto } from '../lib/photo.js';
import { esc, norm, fmtNum, timeAgo } from '../lib/text.js';
import { $, $$, ic, icons, openPage, toast, goBack } from './dom.js';
import { openPaywall } from './paywall.js';
import { openBarcodeScanner } from './barcodeScanner.js';
import { openConfirm, celebrate } from './forms.js';
import { placeLabel } from './views.js';

/**
 * Esnaf / Kurumsal akışının ana giriş noktası:
 * - Onaylı esnafsa doğrudan Esnaf Yönetim Panelini açar.
 * - Başvurusu incelemedeyse durum ekranını gösterir.
 * - Henüz başvurmadıysa Dükkan Kaydı + Vergi Levhası Doğrulama formunu açar.
 */
export function openMerchantPortal() {
  const m = merchantApplication();
  if (m?.status === 'approved') return openMerchantDashboard();
  if (m?.status === 'pending') return openMerchantPendingPage();
  return openMerchantApplyPage();
}

function openMerchantPendingPage() {
  const render = () => {
    const m = merchantApplication();
    const pro = isMerchantPro();
    return `<div class="card" style="text-align:center;padding:18px 14px">
      <div style="font-size:40px;margin-bottom:6px">⏳</div>
      <h2 style="margin:0 0 6px">Vergi Levhası İncelemede</h2>
      <p class="muted" style="font-size:13.5px;line-height:1.5;margin:0">
        <b>${esc(m?.companyTitle || m?.placeName || 'İşletmen')}</b> için kurumsal doğrulama başvurunu aldık.
        Kontrol tamamlandığında canlı stok yönetimi ve puan analiz panelin otomatik açılır.
      </p>
      <div class="kv" style="text-align:left;margin-top:14px">
        <span>İşletme</span><b>${esc(m?.placeName || '')}</b>
        <span>Unvan</span><b>${esc(m?.companyTitle || '')}</b>
        <span>${esc(m?.taxKind || 'VKN')}</span><b>${esc(m?.taxMasked || '')}</b>
        <span>Vergi Dairesi</span><b>${esc(m?.taxOffice || '')}</b>
        <span>Durum</span><b><span class="pill lv1">Onay Bekliyor</span></b>
      </div>
      <div style="display:grid;gap:8px;margin-top:14px">
        <button class="btn primary block" id="mpCheckBtn">${ic('refresh-cw')} Onay Durumunu Kontrol Et</button>
        ${pro ? '' : '<button class="btn block" id="mpProBtn">👑 Esnaf Pro (Reklamsız · Aylık/Yıllık)</button>'}
        <button class="btn ghost block" id="mpSwitchExplorer">🧭 Kaşif Modunda Aramaya Devam Et</button>
        <button class="btn ghost block" id="mpReapply">Bilgileri Güncelle / Yeniden Başvur</button>
      </div>
    </div>`;
  };
  const pg = openPage('Esnaf Başvuru Durumu', render(), { cls: 'over-tabs' });
  const wire = () => {
    $('#mpCheckBtn', pg).onclick = async () => {
      const updated = await syncMerchantApplicationStatus();
      if (updated?.status === 'approved') {
        toast('🎉 Tebrikler! Esnaf hesabın onaylandı, stok panelin açılıyor!', 'xp', 4200);
        goBack();
        setTimeout(() => openMerchantDashboard(), 180);
      } else if (updated?.status === 'rejected') {
        toast(`Başvuru reddedildi: ${updated.reviewedNote || 'Vergi bilgilerini kontrol edip tekrar başvur.'}`, '', 4500);
        goBack();
        setTimeout(() => openMerchantApplyPage(), 180);
      } else {
        toast('Başvurun hâlâ incelemede. Onaylanınca otomatik açılacak.');
      }
    };
    const proBtn = $('#mpProBtn', pg);
    if (proBtn) proBtn.onclick = () => openPaywall('merchant');
    $('#mpSwitchExplorer', pg).onclick = async () => {
      await saveSettings({ accountRole: 'explorer' });
      toast('Kaşif moduna geçildi — dilediğin gibi arama yapabilirsin');
      goBack();
    };
    $('#mpReapply', pg).onclick = () => {
      goBack();
      setTimeout(() => openMerchantApplyPage(), 150);
    };
  };
  wire();
  return pg;
}

export function openMerchantApplyPage() {
  let chosenPlace = null;
  let docPhoto = '';
  let createNewMode = false;

  const pg = openPage('Esnaf / İşletme Başvurusu', `
    <div class="card" style="background:linear-gradient(135deg,rgba(163,22,33,.07),rgba(180,123,9,.08));border:1px solid rgba(163,22,33,.18);margin-bottom:12px">
      <b>🏪 İşletmeni Pakhet’e Doğrulat</b>
      <p class="muted" style="font-size:13px;line-height:1.5;margin:6px 0 0">
        Onaylandığında dükkanındaki stokları anlık güncelleyebilir, ürün puanlarını şeffafça takip edebilir ve <b>Esnaf Pro</b> ile tamamen reklamsız kullanabilirsin.
        <br><small>Not: Tarafsızlık kuralı gereği kendi dükkanına ve ürünlerine puan veremez veya yorum yapamazsın.</small>
      </p>
    </div>

    <div class="sec-title">1. Dükkanını Seç veya Kaydet</div>
    <div class="seg" style="margin-bottom:8px">
      <button type="button" id="tabExisting" class="on">Kayıtlı dükkanımı bul</button>
      <button type="button" id="tabNew">Yeni dükkan kaydet</button>
    </div>

    <div id="existingWrap">
      <div class="field">
        <input id="mpShopSearch" class="allow-copy" placeholder="Dükkan adını yaz (ör. Güneş Fırını, Beko Tuzla)">
        <div id="mpShopHits" style="margin-top:6px"></div>
      </div>
      <div id="mpChosenCard"></div>
    </div>

    <div id="newShopWrap" hidden>
      <div class="field"><label>Dükkan adı</label><input id="mpNewName" class="allow-copy" placeholder="ör. Yıldız Hırdavat"></div>
      <div class="field"><label>Dükkan türü</label>
        <select id="mpNewCat">${Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}">${c.icon} ${esc(c.name)}</option>`).join('')}</select>
      </div>
      <div class="field"><label>Açık adres</label><input id="mpNewAddr" class="allow-copy" placeholder="Mahalle, cadde, no"></div>
    </div>

    <div class="sec-title">2. Vergi Levhası & İşletme Bilgileri</div>
    <div class="field">
      <label>Ticari Unvan / İşletme Adı</label>
      <input id="mpTitle" class="allow-copy" placeholder="ör. Yıldız Beyaz Eşya Tic. Ltd. Şti.">
    </div>
    <div class="field">
      <label>Vergi Kimlik No (10 hane VKN) veya Şahıs TCKN (11 hane)</label>
      <input id="mpTaxNo" class="allow-copy" inputmode="numeric" maxlength="11" placeholder="10 haneli VKN veya 11 haneli TCKN">
      <div class="hint" id="mpTaxCheck">Numara GİB doğrulama algoritmasıyla anlık kontrol edilir; açık numara herkese gösterilmez.</div>
    </div>
    <div class="field">
      <label>Bağlı Olduğu Vergi Dairesi</label>
      <input id="mpTaxOffice" class="allow-copy" placeholder="ör. Tuzla Vergi Dairesi">
    </div>
    <div class="field">
      <label>Vergi Levhası Fotoğrafı <span class="muted" style="font-weight:400">(doğrulama için önerilir)</span></label>
      <button type="button" class="photo-drop" id="mpDocBtn">${ic('camera')}<b>Vergi levhası fotoğrafı yükle</b><span class="muted" style="font-size:12px">Yalnızca doğrulama için kullanılır, kamuya açılmaz</span></button>
    </div>

    <div class="err" id="mpErr" hidden></div>
    <button class="btn primary block" id="mpSubmit" style="margin-top:10px">${ic('shield-check')} Esnaf Başvurusunu Gönder</button>
  `, { cls: 'over-tabs' });
  icons(pg);

  const renderShopHits = () => {
    const q = norm($('#mpShopSearch', pg).value);
    const box = $('#mpShopHits', pg);
    if (q.length < 2) {
      box.innerHTML = '';
      return;
    }
    const [la, lo] = S.pos ? [S.pos.lat, S.pos.lon] : S.center;
    const hits = S.places
      .filter((p) => p.name && !S.closedPlaces.has(p.id) && norm(p.name).includes(q))
      .map((p) => ({ p, d: distance(la, lo, p.lat, p.lon) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 8);
    box.innerHTML = hits.length
      ? `<div class="ac-list">${hits.map(({ p }) => `<button type="button" data-pickshop="${esc(p.id)}"><span>${catInfo(p.cat).icon} ${esc(placeLabel(p))}</span><small class="muted" style="margin-left:auto">${esc(districtOfMah(p.mah) || catInfo(p.cat).name)}</small></button>`).join('')}</div>`
      : '<div class="muted" style="font-size:12.5px">Bulunamadı — üstten "Yeni dükkan kaydet" sekmesini kullanabilirsin.</div>';
    $$('[data-pickshop]', box).forEach((b) => (b.onclick = () => {
      chosenPlace = S.placeById.get(b.dataset.pickshop);
      box.innerHTML = '';
      $('#mpShopSearch', pg).value = chosenPlace ? placeLabel(chosenPlace) : '';
      $('#mpChosenCard', pg).innerHTML = chosenPlace
        ? `<div class="card" style="padding:10px 12px;border:1.5px solid var(--ok)"><b>✅ Seçili Dükkan: ${esc(placeLabel(chosenPlace))}</b><div class="muted" style="font-size:12px">${esc(catInfo(chosenPlace.cat).name)} · ${esc(mahName(chosenPlace.mah) || chosenPlace.addr || '')}</div></div>`
        : '';
    }));
  };

  $('#mpShopSearch', pg).addEventListener('input', renderShopHits);
  $('#tabExisting', pg).onclick = () => {
    createNewMode = false;
    $('#tabExisting', pg).classList.add('on');
    $('#tabNew', pg).classList.remove('on');
    $('#existingWrap', pg).hidden = false;
    $('#newShopWrap', pg).hidden = true;
  };
  $('#tabNew', pg).onclick = () => {
    createNewMode = true;
    $('#tabNew', pg).classList.add('on');
    $('#tabExisting', pg).classList.remove('on');
    $('#existingWrap', pg).hidden = true;
    $('#newShopWrap', pg).hidden = false;
  };

  $('#mpTaxNo', pg).addEventListener('input', () => {
    const val = $('#mpTaxNo', pg).value.trim();
    const h = $('#mpTaxCheck', pg);
    if (!val) {
      h.textContent = '10 haneli VKN veya 11 haneli Şahıs TCKN gir.';
      h.style.color = '';
      return;
    }
    const v = validateTaxNumber(val);
    h.textContent = v.ok ? `✅ ${v.reason}` : `⚠️ ${v.reason}`;
    h.style.color = v.ok ? 'var(--ok)' : 'var(--danger)';
  });

  $('#mpDocBtn', pg).onclick = async () => {
    const d = await pickPhoto();
    if (!d) return;
    docPhoto = d;
    $('#mpDocBtn', pg).innerHTML = `<img src="${d}" alt=""><span>Vergi levhası eklendi · Değiştirmek için dokun</span>`;
  };

  $('#mpSubmit', pg).onclick = async () => {
    const err = $('#mpErr', pg);
    err.hidden = true;
    let place = chosenPlace;
    if (createNewMode) {
      const nm = $('#mpNewName', pg).value.trim();
      const cat = $('#mpNewCat', pg).value;
      const addr = $('#mpNewAddr', pg).value.trim();
      if (nm.length < 2) {
        err.hidden = false;
        err.textContent = 'Yeni dükkan adını gir.';
        return;
      }
      const [la, lo] = S.pos ? [S.pos.lat, S.pos.lon] : S.center;
      const newPlace = { id: newId('u'), name: nm, cat, lat: la, lon: lo, mah: nearestMah(la, lo), addr, hours: '', src: 4, user: true };
      await addEvent({ type: 'addPlace', place: newPlace });
      place = S.placeById.get(newPlace.id) || newPlace;
    }
    if (!place) {
      err.hidden = false;
      err.textContent = 'Lütfen önce işletmene ait dükkanı seç veya yeni dükkan kaydet.';
      return;
    }

    const r = await submitMerchantApplication({
      placeId: place.id,
      placeName: placeLabel(place),
      placeCat: place.cat,
      companyTitle: $('#mpTitle', pg).value,
      taxNumber: $('#mpTaxNo', pg).value,
      taxOffice: $('#mpTaxOffice', pg).value,
      docPhotoDataUrl: docPhoto,
    });
    if (!r.ok) {
      err.hidden = false;
      err.textContent = r.reason;
      return;
    }
    toast('✅ Esnaf başvurun alındı! Vergi levhası incelemesine gönderildi.', 'xp', 4200);
    goBack();
    setTimeout(() => openMerchantPendingPage(), 180);
  };

  return pg;
}

/** Onaylı Esnaf Canlı Stok & Salt-Okunur Puan Analiz Paneli */
export function openMerchantDashboard() {
  const render = () => {
    const m = merchantApplication();
    const place = m?.placeId ? S.placeById.get(m.placeId) : null;
    const pro = isMerchantPro();
    const offers = m?.placeId ? offersAt(m.placeId) : [];
    const sc = m?.placeId ? storeScore(m.placeId) : null;

    return `<div class="card" style="background:linear-gradient(135deg,#2A0D12,#56131C);color:#FCF7F8;border:0">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <span class="pill gold-pill">🏪 Onaylı Esnaf</span>
        <span class="pill ${pro ? 'lv3' : 'lv1'}">${pro ? 'Esnaf Pro · Reklamsız' : 'Esnaf Pro’ya Geç'}</span>
      </div>
      <h2 style="margin:8px 0 2px;color:#FCF7F8">${esc(place ? placeLabel(place) : (m?.placeName || 'İşletmem'))}</h2>
      <div style="font-size:12.5px;opacity:.85">${esc(m?.companyTitle || '')} · ${esc(m?.taxKind || 'VKN')} ${esc(m?.taxMasked || '')}</div>
      <div style="display:flex;gap:14px;margin-top:12px">
        <div><b style="font-size:20px">${sc?.score ? `${fmtNum(sc.score)}★` : '—'}</b><div style="font-size:11.5px;opacity:.8">Genel Puan</div></div>
        <div><b style="font-size:20px">${offers.length}</b><div style="font-size:11.5px;opacity:.8">Kayıtlı Ürün</div></div>
        <div><b style="font-size:20px">${offers.reduce((s, o) => s + o.ratings.length, 0)}</b><div style="font-size:11.5px;opacity:.8">Müşteri Yorumu</div></div>
      </div>
    </div>

    <div style="display:flex;gap:8px;margin-top:10px">
      <button class="btn small primary" style="flex:1" id="mdAddProd">${ic('plus')} Ürün / Stok Ekle</button>
      <button class="btn small" style="flex:1" id="mdBarcode">📷 Barkod Okut</button>
    </div>
    ${pro ? '' : `<button class="btn small block" id="mdUpgrade" style="margin-top:8px;background:rgba(180,123,9,.14);color:#6B4803;border:1px solid rgba(180,123,9,.35)">👑 Esnaf Pro — Aylık/Yıllık Reklamsız Üyelik</button>`}

    <div class="sec-title">📦 Canlı Stok Yönetimi (${offers.length})</div>
    ${offers.length ? offers.map((o) => {
      const pr = productOf(o.productId);
      const inf = offerInfo(o);
      const cnt = inf.stock?.count ?? null;
      return `<div class="card" style="margin-bottom:8px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
          <div style="min-width:0">
            <b>${esc(pr.name)}</b>
            <div class="muted" style="font-size:12px">
              ${cnt != null ? `Stok: <b>${cnt} adet</b>` : 'Stok adedi girilmedi'}
              ${inf.score?.score ? ` · ⭐ <b>${fmtNum(inf.score.score)}</b> (${inf.ratings})` : ' · Henüz puan yok'}
            </div>
          </div>
          <div style="display:flex;gap:5px;flex:none">
            <button class="btn small ghost" data-md-stk="${esc(o.productId)}" data-delta="-1" data-cur="${cnt ?? 1}">−1</button>
            <button class="btn small primary" data-md-stk="${esc(o.productId)}" data-delta="1" data-cur="${cnt ?? 0}">+1</button>
            <button class="btn small ghost" data-md-stk="${esc(o.productId)}" data-delta="0" data-cur="0">0</button>
          </div>
        </div>
      </div>`;
    }).join('') : `<div class="card muted" style="text-align:center">Henüz ürün eklemedin. Yukarıdan <b>Ürün / Stok Ekle</b> veya <b>Barkod Okut</b> ile vitrinini hemen doldur!</div>`}

    <div class="sec-title">⭐ Müşteri Puanları & Yorumları (Salt-Okunur)</div>
    <div class="card" style="background:var(--surface-2,#faf5f6);font-size:12.5px;color:var(--muted);margin-bottom:8px">
      🔒 <b>Tarafsızlık Kuralı:</b> Kendi dükkanının ve ürünlerinin puanlarını şeffafça görebilirsin; ancak kendi dükkanına puan veremez, müşteri yorumlarını değiştiremez veya silemezsin.
    </div>
    ${offers.flatMap((o) => o.ratings.map((r) => ({ o, r }))).sort((a, b) => b.r.t - a.r.t).slice(0, 15).map(({ o, r }) => `
      <div class="card" style="margin-bottom:6px;padding:10px 12px">
        <div style="display:flex;justify-content:space-between;font-size:13px">
          <b>${esc(productOf(o.productId).name)}</b>
          <span class="pill lv3">${fmtNum(r.r)}★</span>
        </div>
        ${r.text ? `<div style="font-size:13px;margin-top:4px">“${esc(r.text)}”</div>` : ''}
        <div class="muted" style="font-size:11.5px;margin-top:4px">${timeAgo(r.t)}</div>
      </div>
    `).join('') || '<div class="card muted" style="text-align:center;font-size:13px">Henüz müşteri yorumu gelmedi.</div>'}

    <button class="btn ghost block" id="mdExploreBtn" style="margin-top:12px">🧭 Normal Kaşif Gibi Arama Yap</button>
  `;
  };

  const pg = openPage('Esnaf Yönetim Paneli', render(), { cls: 'over-tabs' });
  const rerender = () => {
    if (!document.body.contains(pg)) return;
    $('.page-body', pg).innerHTML = render();
    icons(pg);
    wire();
  };
  const wire = () => {
    const m = merchantApplication();
    $('#mdAddProd', pg).onclick = () => {
      if (m?.placeId) openConfirm(m.placeId, null);
    };
    $('#mdBarcode', pg).onclick = () => openBarcodeScanner(m?.placeId || null);
    const up = $('#mdUpgrade', pg);
    if (up) up.onclick = () => openPaywall('merchant', { onSuccess: rerender });
    $('#mdExploreBtn', pg).onclick = () => {
      goBack();
      App.setTab('home');
    };
    $$('[data-md-stk]', pg).forEach((b) => (b.onclick = async () => {
      if (!m?.placeId) return;
      const pid = b.dataset.mdStk;
      const delta = Number(b.dataset.delta);
      const cur = Number(b.dataset.cur);
      const next = delta === 0 ? 0 : Math.max(0, cur + delta);
      const pr = productOf(pid);
      const res = await addEvent({
        type: 'stock',
        placeId: m.placeId,
        productId: pid,
        name: pr.name,
        count: next,
        delta: delta === 0 ? -cur : delta,
        note: next === 0 ? 'Esnaf tarafından tükendi işaretlendi' : `Esnaf canlı stok: ${next} adet`,
      });
      celebrate(res);
      toast(`${pr.name}: ${next === 0 ? 'Tükendi (0)' : `${next} adet`}`);
      rerender();
    }));
  };
  wire();
  return pg;
}

export function roleBadgeHtml() {
  const m = merchantApplication();
  if (m?.status === 'approved') return '<span class="pill gold-pill">🏪 Onaylı Esnaf</span>';
  if (m?.status === 'pending') return '<span class="pill lv1">⏳ Esnaf Onayı Bekliyor</span>';
  return `<span class="pill lv2">${accountRole() === 'merchant' ? '🏪 Esnaf' : '🧭 Kaşif'}</span>`;
}
