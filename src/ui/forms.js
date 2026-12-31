import { App } from '../app.js';
import { S, addEvent, savePhoto, productOf, customProductId, myProgress, saveSettings, newId, nearestMah, allProducts } from '../lib/state.js';
import { isOwnShop } from '../lib/merchantAuth.js';
import { CATEGORIES, catInfo, PRODUCT_BY_ID } from '../data/catalog.js';
import { profileOf } from '../data/assortment.js';
import { analyzeItem } from '../lib/taxonomy.js';
import { suggestProducts } from '../lib/search.js';
import { hasRecentVisit, markVisitReviewed, recordRecentVisit } from '../lib/dwellDetector.js';
import { appendVaultInsight } from '../lib/vault.js';
import { BADGE_BY_ID, ADD_PLACE_LEVEL, ADD_PLACE_TRUST, PLACE_CLOSE_REPORTS, PLACE_AUTOCLOSE_REPORTS, LEVELS } from '../lib/game.js';
import { distance } from '../lib/geo.js';
import { canCelebrateMilestone, canPromptStoreReview, localPricePlaceholder } from '../lib/contextGuard.js';
import { openStoreReview } from '../lib/nativeBridge.js';
import { t } from '../lib/i18n.js';
import { trackEvent } from '../lib/telemetry.js';
import { esc, norm, matchScore, fmtDist, fmtNum } from '../lib/text.js';
import { pickPhoto } from '../lib/photo.js';
import { $, $$, ic, openPage, toast, modal, confirmBox, goBack } from './dom.js';
import { pickLocation, refreshPlaces, setHelpMarkers, setExtraMarkers } from './map.js';
import { setSheet } from './sheet.js';
import { placeLabel } from './views.js';

// ---- kutlama & esnaf tespiti kuyruğu ----
const cq = [];
let showing = false;
function nextCelebration() {
  const item = cq.shift();
  if (!item) { showing = false; return; }
  showing = true;
  if (typeof item === 'function') {
    item(() => setTimeout(nextCelebration, 150));
    return;
  }
  modal(`${item}<button class="btn primary block" data-close>Süper!</button>`, { onClose: () => setTimeout(nextCelebration, 150) });
}

let reviewQueuedThisSession = false;

function promptStoreReviewModal(onDone) {
  saveSettings({ lastReviewPromptAt: Date.now() }).catch(() => {});
  const m = modal(`<div class="big">⭐</div>
    <h3>${esc(t('review_title'))}</h3>
    <p>${esc(t('review_desc'))}</p>
    <button class="btn primary block" id="revGo">${esc(t('review_yes'))}</button>
    <button class="btn ghost block" data-close style="margin-top:8px">${esc(t('review_later'))}</button>`, { onClose: onDone });
  $('#revGo', m.el).onclick = () => {
    trackEvent('store_review_accepted').catch(() => {});
    openStoreReview();
    m.close();
  };
}

export function celebrate(res) {
  if (!res) return;
  if (res.xp > 0) toast(`+${res.xp} XP`, 'xp');
  const allowMilestone = canCelebrateMilestone({
    realEventsCount: S.events.length,
    installedAt: S.settings?.installedAt,
  });
  if (allowMilestone) {
    if (res.levelUp) {
      cq.push(`<div class="big">🎉</div><h3>Seviye ${res.levelUp.n}: ${esc(res.levelUp.name)}</h3><p>${res.levelUp.unlock ? esc(res.levelUp.unlock) : 'Keşif gücün artıyor!'}</p>`);
    }
    for (const b of res.newBadges || []) {
      const bd = BADGE_BY_ID[b];
      if (bd) cq.push(`<div class="big">${bd.icon}</div><h3>Yeni rozet: ${esc(bd.name)}</h3><p>${esc(bd.desc)}</p>`);
    }
    for (const tName of res.newTitles || []) {
      cq.push(`<div class="big">👑</div><h3>Yeni ünvan kazandın</h3><p><b>${esc(tName)}</b><br>Profilinden görünür ünvan olarak seçebilirsin.</p>`);
    }
    if (res.askMerchantPlaceId) {
      const pid = res.askMerchantPlaceId;
      const pl = S.placeById.get(pid);
      if (pl) {
        cq.push((done) => promptMerchantRole(pl, done));
      }
    }
    // Mutlu an mağaza puanlama istemi (en fazla 90 günde 1 kez, asla ilk kurulumda değil)
    if (!reviewQueuedThisSession) {
      const prog = myProgress();
      const canReview = canPromptStoreReview({
        installedAt: S.settings?.installedAt,
        realEventsCount: S.events.length,
        solvedCalls: prog.stats.accepted,
        lastReviewPromptAt: S.settings?.lastReviewPromptAt,
      });
      if (canReview) {
        reviewQueuedThisSession = true;
        cq.push((done) => promptStoreReviewModal(done));
      }
    }
  }
  if (!showing && cq.length) setTimeout(nextCelebration, 320);
}

function promptMerchantRole(place, onDone) {
  const pname = placeLabel(place);
  const m = modal(`<div class="big">🏪</div>
    <h3>Esnaf / Çalışan Tespiti</h3>
    <p><b>${esc(pname)}</b> için sık sık ürün ve stok güncelliyorsun. Buranın sahibi veya çalışanı mısın?</p>
    <p style="font-size:12.5px">Doğrulanırsan <b>+15 Güven Skoru</b> alırsın; stokları doğru tuttuğun sürece bu dükkandaki katkılarında <b>%10 fazla XP</b> kazanırsın. Bir müşteri “yok” derse bonus durur, 3 doğru güncellemeyle geri gelir. Profilinde gösterip göstermemek sana kalmış.</p>
    <button class="btn primary block" data-role="owner">🏪 Evet, dükkan sahibiyim</button>
    <button class="btn block" data-role="staff" style="margin-top:8px">🧑‍🔧 Evet, burada çalışıyorum</button>
    <button class="btn ghost block" data-role="none" style="margin-top:8px">🧭 Hayır, sadece kaşifim</button>`, { onClose: onDone });
  $$('[data-role]', m.el).forEach((b) => (b.onclick = async () => {
    const role = b.dataset.role;
    m.close();
    await addEvent({ type: 'merchantClaim', placeId: place.id, placeName: pname, role });
    if (role !== 'none') toast(`🎉 ${pname} ${role === 'owner' ? 'sahibi' : 'çalışanı'} olarak eklendin! +15 Güven`);
  }));
}

// ---- 50 m konum kontrolü + 30 dk içindeki 1+ dk ziyaret penceresi ----
export function nearEnough(place) {
  if (!S.settings.geofence) return true;
  // Son 30 dakika içinde bu dükkanın yakınında >= 1 dk durduysa ayrılmış olsa bile yorum yapabilir!
  if (place?.id && hasRecentVisit(place.id)) return true;
  if (!S.pos) {
    toast('Konumun alınamadı. Konum iznini açıp tekrar dene.');
    return false;
  }
  const d = distance(S.pos.lat, S.pos.lon, place.lat, place.lon);
  if (d <= S.settings.geofenceM + Math.min(30, S.pos.acc || 0)) return true;
  modal(`<div class="big">📍</div><h3>Dükkanın yakınında olmalısın</h3>
    <p>Sahte bilgiyi önlemek için ürün, stok ve puan girişi yalnızca dükkanın <b>${S.settings.geofenceM} m</b> yakınındayken veya son <b>30 dk</b> içinde orada 1 dakikadan fazla bulunduysan yapılabilir. Şu an <b>${fmtDist(d)}</b> uzaktasın.</p>
    <button class="btn primary block" data-close>Tamam</button>`);
  return false;
}

// ---- hata toleranslı, "Bunu mu demek istediniz?" destekli ürün seçici ----
function productPicker(container, place, initial) {
  const wrap = document.createElement('div');
  wrap.className = 'field';
  wrap.innerHTML = `<label>Ürün / yiyecek</label>
    <input id="pp" class="allow-copy" placeholder="ör. Sandviç, lahmacun, Nivea deodorant, cıvata" value="${esc(initial ? productOf(initial).name : '')}">
    <div class="hint" id="ppTax"></div>
    <div id="ppList"></div>`;
  container.prepend(wrap);
  const inp = $('#pp', wrap);
  const list = $('#ppList', wrap);
  const taxHint = $('#ppTax', wrap);
  let chosen = initial || null;

  const updateTax = (val) => {
    if (!val || val.trim().length < 2) { taxHint.textContent = ''; return; }
    const tax = analyzeItem(val, { productId: chosen, placeCat: place?.cat });
    taxHint.innerHTML = `Kategori: <b>${tax.icon} ${tax.path.map(esc).join(' › ')}</b>`;
  };

  const render = () => {
    const qn = norm(inp.value);
    chosen = null;
    updateTax(inp.value);
    if (!qn) return (list.innerHTML = '');
    const sug = suggestProducts(inp.value, 6);
    if (sug.blocked) {
      list.innerHTML = `<div class="banner-demo bad" style="margin-top:6px">${esc(sug.safety?.message || 'İzin verilmeyen arama')}</div>`;
      return;
    }
    const scored = sug.items.map((x) => ({ p: x.product, s: x.score, dym: x.didYouMean }));
    const exact = scored.find((x) => norm(x.p.name) === qn);
    if (exact) chosen = exact.p.id;
    list.innerHTML = `<div class="ac-list">${scored.map((x) => `<button type="button" data-p="${x.p.id}"><span>${esc(x.p.name)}</span>${x.dym ? '<small style="margin-left:auto;color:var(--accent)">Bunu mu demek istediniz?</small>' : ''}</button>`).join('')}
      ${exact ? '' : `<button type="button" data-new>${ic('plus')} “${esc(inp.value.trim())}” yeni ürün olarak kütüphaneye ekle</button>`}</div>`;
    $$('[data-p]', list).forEach((b) => (b.onclick = () => {
      chosen = b.dataset.p;
      inp.value = productOf(chosen).name;
      list.innerHTML = '';
      updateTax(inp.value);
    }));
    const nb = $('[data-new]', list);
    if (nb) nb.onclick = () => {
      chosen = customProductId(inp.value.trim());
      list.innerHTML = '';
      updateTax(inp.value);
    };
  };
  inp.addEventListener('input', render);
  if (initial) updateTax(productOf(initial).name);

  return {
    set: (pid, name) => {
      chosen = pid;
      inp.value = name || productOf(pid).name;
      list.innerHTML = '';
      updateTax(inp.value);
    },
    get: () => {
      if (chosen) return { id: chosen, name: chosen.startsWith('c_') ? inp.value.trim() : productOf(chosen).name };
      const v = inp.value.trim();
      if (!v) return null;
      const hit = allProducts().find((p) => norm(p.name) === norm(v));
      return hit ? { id: hit.id, name: hit.name } : { id: customProductId(v), name: v };
    },
  };
}

function photoField(el) {
  let data = null;
  const btn = $('[data-photo]', el);
  btn.onclick = async () => {
    const d = await pickPhoto();
    if (!d) return;
    data = d;
    btn.innerHTML = `<img src="${d}" alt=""><span>Değiştirmek için dokun</span>`;
  };
  return () => data;
}

const PHOTO_HTML = (txt) => `<div class="field"><label>Fotoğraf <span class="muted" style="font-weight:400">(+8 XP · Güven artışı)</span></label>
  <button type="button" class="photo-drop" data-photo>${ic('camera')}<b>${txt}</b><span class="muted" style="font-size:12.5px">Raftaki fotoğraf diğer kaşiflere tam güven verir</span></button></div>`;

// ---- Burada var + Canlı Stok & Hızlı Puan Girişi ----
export function openConfirm(placeId, productId) {
  const place = S.placeById.get(placeId);
  const own = isOwnShop(placeId);
  if (!place || (!own && !nearEnough(place))) return;
  const isMerch = S.merchants.has(placeId) || own;
  let rateVal = 0;
  const pg = openPage(isMerch ? 'Stok & Ürün Ekle (Esnaf)' : 'Ürün, Stok & Puan Ekle', `
    <div class="muted" style="margin-bottom:12px">${catInfo(place.cat).icon} ${esc(placeLabel(place))}${isMerch ? ' · <b style="color:var(--brand)">Esnaf Canlı Stok</b>' : ''}</div>
    <div id="pf"></div>
    <div class="field">
      <label>Güncel stok adedi <span class="muted" style="font-weight:400">(isteğe bağlı)</span></label>
      <input id="stock" type="number" min="0" inputmode="numeric" placeholder="Kaç tane gördün? ör. 3">
      <div class="seg" style="margin-top:8px">
        ${[[1, '1 adet'], [2, '2 adet'], [3, '3 adet'], [5, '5 adet'], [10, '10+'], [0, 'Tükendi (0)']].map(([n, t]) => `<button type="button" data-qstk="${n}">${t}</button>`).join('')}
      </div>
    </div>
    ${own ? `<div class="card" style="background:var(--surface-2,#faf5f6);font-size:12.5px;color:var(--muted);margin-bottom:10px">🔒 <b>Tarafsızlık kuralı:</b> Kendi dükkanında yalnızca ürün ve canlı stok güncelleyebilirsin; puan/yorum müşterilere aittir.</div>` : `<div class="field">
      <label>Hemen puanla <span class="muted" style="font-weight:400">(isteğe bağlı · +10 XP)</span></label>
      <div class="rate-stars" id="cRs">${[1, 2, 3, 4, 5].map(() => '<span>★<span class="f">★</span></span>').join('')}</div>
      <div class="rate-val" id="cRv" style="font-size:15px">İstersen yıldızlara dokunup hemen puanla</div>
    </div>`}
    <div class="field"><label>Not / çeşit / yorum <span class="muted" style="font-weight:400">(isteğe bağlı)</span></label><input id="note" placeholder="ör. Sıcak simit ve zeytinli poğaça tazeydi, 5 tane kaldı"></div>
    <div class="field"><label>Fiyat <span class="muted" style="font-weight:400">(isteğe bağlı)</span></label><input id="price" inputmode="decimal" placeholder="${esc(localPricePlaceholder(place.lat, place.lon))}"></div>
    ${PHOTO_HTML('Rafın / ürünün fotoğrafını çek')}
    <div class="err" id="err" hidden></div>
    <div style="display:grid;gap:8px">
      <button class="btn primary block" id="go">${ic('check')} Kaydet</button>
      <button class="btn ghost block" id="goAnother">${ic('plus')} Kaydet ve aynı dükkana başka ürün ekle</button>
    </div>`);
  const picker = productPicker($('#pf', pg), place, productId);
  const getPhoto = photoField(pg);
  $$('[data-qstk]', pg).forEach((b) => (b.onclick = () => ($('#stock', pg).value = b.dataset.qstk)));

  const rs = $('#cRs', pg);
  if (rs) {
    const paintRate = () => {
      $$('#cRs > span', pg).forEach((s, i) => {
        const f = Math.max(0, Math.min(1, rateVal - i));
        s.querySelector('.f').style.width = `${f * 100}%`;
      });
      $('#cRv', pg).textContent = rateVal ? `${fmtNum(rateVal)} / 5 puan verilecek` : 'İstersen yıldızlara dokunup hemen puanla';
    };
    const setFrom = (x) => {
      const r = rs.getBoundingClientRect();
      const v = Math.ceil(((x - r.left) / r.width) * 10) / 2;
      rateVal = Math.max(0.5, Math.min(5, v));
      paintRate();
    };
    rs.addEventListener('pointerdown', (e) => { setFrom(e.clientX); rs.setPointerCapture(e.pointerId); });
    rs.addEventListener('pointermove', (e) => e.buttons && setFrom(e.clientX));
  }
  paintRate();

  const submit = async (addAnother) => {
    const pr = picker.get();
    if (!pr) {
      $('#err', pg).hidden = false;
      $('#err', pg).textContent = 'Önce ürünü yaz.';
      return;
    }
    const ph = getPhoto();
    const photo = ph ? await savePhoto(ph) : null;
    const stkRaw = $('#stock', pg).value.trim();
    const stock = stkRaw === '' ? null : Math.max(0, Number(stkRaw));
    const noteText = $('#note', pg).value.trim();
    const res1 = await addEvent({ type: 'confirm', placeId, productId: pr.id, name: pr.name, stock, note: noteText, price: $('#price', pg).value.trim(), photo });
    let res2 = null;
    if (rateVal > 0) {
      res2 = await addEvent({ type: 'rate', placeId, productId: pr.id, name: pr.name, r: rateVal, text: noteText, photo });
    }
    markVisitReviewed(placeId);
    appendVaultInsight({ kind: 'purchase', placeCat: place.cat, productId: pr.id }, { consent: Boolean(S.settings.habitVaultConsent) });
    goBack();
    celebrate(res1);
    if (res2) celebrate(res2);
    if (addAnother) {
      toast(`${pr.name} kaydedildi! Sıradaki ürünü gir.`);
      setTimeout(() => openConfirm(placeId, null), 220);
    } else {
      setTimeout(() => App.openOffer(`${placeId}|${pr.id}`), 240);
    }
  };
  $('#go', pg).onclick = () => submit(false);
  $('#goAnother', pg).onclick = () => submit(true);
}

// ---- Hızlı Stok Güncelleme ("2 kalmıştı, 1 aldım -> 1 kaldı") ----
export function openStockUpdate(placeId, productId, currentStock = null) {
  const place = S.placeById.get(placeId);
  if (!place || !nearEnough(place)) return;
  const pr = productOf(productId);
  const suggested = currentStock != null && currentStock > 0 ? currentStock - 1 : 1;
  const m = modal(`<div class="big">📦</div>
    <h3>Stok Güncelle</h3>
    <p><b>${esc(pr.name)}</b> @ ${esc(placeLabel(place))}${currentStock != null ? `<br>Son kayıt: <b>${currentStock} adet</b>` : ''}</p>
    <div class="field" style="text-align:left">
      <label>Şu an kaç adet kaldı?</label>
      <input id="newStk" type="number" min="0" inputmode="numeric" value="${suggested}" />
      <div class="seg" style="margin-top:8px;justify-content:center">
        ${[0, 1, 2, 3, 5, 10].map((n) => `<button type="button" data-sn="${n}">${n === 0 ? 'Bitti (0)' : n === 10 ? '10+' : n}</button>`).join('')}
      </div>
    </div>
    <div class="field" style="text-align:left">
      <input id="stkNote" placeholder="ör. 2 kalmıştı 1 tanesini ben aldım" />
    </div>
    <button class="btn primary block" id="saveStk">Stoku Kaydet (+6 XP)</button>
    <button class="btn ghost block" data-close style="margin-top:8px">Vazgeç</button>`);
  $$('[data-sn]', m.el).forEach((b) => (b.onclick = () => ($('#newStk', m.el).value = b.dataset.sn)));
  $('#saveStk', m.el).onclick = async () => {
    const cnt = Math.max(0, Number($('#newStk', m.el).value || 0));
    const note = $('#stkNote', m.el).value.trim() || (currentStock != null && cnt < currentStock ? `${currentStock} kalmıştı, ${cnt} kaldı` : `${cnt} adet stokta`);
    m.close();
    const res = await addEvent({ type: 'stock', placeId, productId, name: pr.name, count: cnt, delta: currentStock != null ? cnt - currentStock : null, note });
    celebrate(res);
    toast(cnt === 0 ? 'Stok tükendi olarak güncellendi' : `Güncel stok: ${cnt} adet`);
    App.openOffer(`${placeId}|${productId}`);
  };
}

// ---- Puanla ----
export function openRate(placeId, productId) {
  if (isOwnShop(placeId)) {
    toast('🔒 Kendi dükkanına ve ürünlerine puan veremez veya yorum yapamazsın; ancak stok güncelleyebilirsin.', '', 4200);
    return;
  }
  const place = S.placeById.get(placeId);
  if (!place || !nearEnough(place)) return;
  const existing = productId ? S.offers.get(`${placeId}|${productId}`)?.ratings.find((r) => r.u === 'me') : null;
  let val = existing?.r || 0;
  const pg = openPage('Puanla', `<div class="muted" style="margin-bottom:12px">${catInfo(place.cat).icon} ${esc(placeLabel(place))}</div>
    <div id="pf"></div>
    <div class="field"><label>Puanın</label><div class="rate-stars" id="rs">${[1, 2, 3, 4, 5].map(() => '<span>★<span class="f">★</span></span>').join('')}</div>
      <div class="rate-val" id="rv"></div><div class="hint" style="text-align:center">Yarım puan için yıldızın soluna dokun</div></div>
    <div class="field"><label>Yorum</label><textarea id="txt" rows="3" placeholder="Nasıldı? Kalite, tazelik, stok çeşitliliği, fiyat…">${esc(existing?.text || '')}</textarea></div>
    ${PHOTO_HTML('Fotoğraf ekle')}
    <div class="err" id="err" hidden></div>
    <button class="btn primary block" id="go">${ic('star')} Puanı kaydet</button>`);
  const picker = productPicker($('#pf', pg), place, productId);
  const getPhoto = photoField(pg);
  const rs = $('#rs', pg);
  const paint = () => {
    $$('#rs > span', pg).forEach((s, i) => {
      const f = Math.max(0, Math.min(1, val - i));
      s.querySelector('.f').style.width = `${f * 100}%`;
    });
    $('#rv', pg).textContent = val ? `${fmtNum(val)} / 5` : 'Dokunarak puan ver';
  };
  const setFrom = (x) => {
    const r = rs.getBoundingClientRect();
    const v = Math.ceil(((x - r.left) / r.width) * 10) / 2;
    val = Math.max(0.5, Math.min(5, v));
    paint();
  };
  rs.addEventListener('pointerdown', (e) => { setFrom(e.clientX); rs.setPointerCapture(e.pointerId); });
  rs.addEventListener('pointermove', (e) => e.buttons && setFrom(e.clientX));
  paint();
  $('#go', pg).onclick = async () => {
    const pr = picker.get();
    const err = $('#err', pg);
    err.hidden = false;
    if (!pr) return (err.textContent = 'Önce ürünü yaz.');
    if (!val) return (err.textContent = 'Yıldızlara dokunarak puan ver.');
    const ph = getPhoto();
    const photo = ph ? await savePhoto(ph) : null;
    const res = await addEvent({ type: 'rate', placeId, productId: pr.id, name: pr.name, r: val, text: $('#txt', pg).value.trim(), photo });
    goBack();
    celebrate(res);
    setTimeout(() => App.openOffer(`${placeId}|${pr.id}`), 240);
  };
}

// ---- Bildirimler (5-6 şikayetle dükkan kapatma) ----
export async function reportOffer(key) {
  const o = S.offers.get(key);
  if (!o) return;
  if (o.reports.some((r) => r.u === 'me' && r.t > Date.now() - 86400000)) return toast('Bunu zaten bildirdin');
  if (!(await confirmBox(`${productOf(o.productId).name} artık burada yok mu? 3 kişi bildirince pin kapatılır.`, 'Evet, yok'))) return;
  const res = await addEvent({ type: 'reportOffer', key });
  celebrate(res);
  App.openOffer(key);
}

export function reportPlace(pid) {
  const m = modal(`<h3>Ne oldu?</h3>
    <p>${PLACE_CLOSE_REPORTS} farklı kullanıcı bildirince incelemeye düşer, ${PLACE_AUTOCLOSE_REPORTS} bildirimde dükkan otomatik kapanır.</p>
    ${[['kapandi', 'Dükkan kapandı'], ['tasindi', 'Başka yere taşındı'], ['yok', 'Burada böyle bir dükkan yok']].map(([k, t]) => `<button class="btn block" data-k="${k}" style="margin-top:8px">${t}</button>`).join('')}
    <button class="btn ghost block" data-close style="margin-top:8px">Vazgeç</button>`);
  $$('[data-k]', m.el).forEach((b) => (b.onclick = async () => {
    m.close();
    const res = await addEvent({ type: 'reportPlace', placeId: pid, kind: b.dataset.k });
    celebrate(res);
    refreshPlaces();
    toast(S.closedPlaces.has(pid) ? 'Yeterli bildirime ulaşıldı; dükkan kapatıldı.' : 'Bildirimin alındı, teşekkürler');
    if (!S.closedPlaces.has(pid)) App.openPlace(pid);
    else setSheet('hidden');
  }));
}

export async function markEntrance(pid) {
  const p = S.placeById.get(pid);
  App.setTab('explore', true);
  App.map.flyTo({ center: [p.lon, p.lat], zoom: 19 });
  const loc = await pickLocation('Haritayı kaydırıp 📍 işaretini dükkanın giriş kapısına getir', 'Giriş burası');
  if (!loc) return App.openPlace(pid);
  if (distance(loc.lat, loc.lon, p.lat, p.lon) > 120) {
    toast('Giriş noktası dükkana çok uzak');
    return App.openPlace(pid);
  }
  const res = await addEvent({ type: 'entrance', placeId: pid, lat: loc.lat, lon: loc.lon });
  celebrate(res);
  App.openPlace(pid);
}

// ---- Dükkan ekle (Seviye 5 + Güven Skoru >= 60 kilidi!) ----
export async function addPlace() {
  const p = myProgress();
  const lvOk = p.level.n >= ADD_PLACE_LEVEL;
  const trOk = p.trust >= ADD_PLACE_TRUST;
  if (!lvOk || !trOk) {
    const need = LEVELS.find((l) => l.n === ADD_PLACE_LEVEL);
    modal(`<div class="big">🔒</div><h3>Dükkan ekleme kilitli</h3>
      <p>Sahte mekanları önlemek için yeni dükkan eklerken <b>hem seviye hem güvenilirlik skoru</b> şartı aranır:</p>
      <div class="gate-list">
        <div class="${lvOk ? 'ok' : ''}">${lvOk ? '✅' : '⏳'} Seviye ${ADD_PLACE_LEVEL} (${need.xp} XP) — <b>Şu an Sv.${p.level.n}</b></div>
        <div class="${trOk ? 'ok' : ''}">${trOk ? '✅' : '⏳'} Güven Skoru ${ADD_PLACE_TRUST}+ — <b>Şu an ${p.trust}/100</b></div>
      </div>
      <p style="font-size:12.5px">Çağrı çözerek, fotoğraflı teyit ve doğru stok girerek güven skorunu yükseltebilirsin.</p>
      <button class="btn primary block" data-close>Tamam</button>`);
    return;
  }
  App.setTab('explore', true);
  setHelpMarkers([], () => {});
  setExtraMarkers([]);
  setSheet('hidden');
  const loc = await pickLocation('Haritayı kaydırıp 📍 işaretini yeni dükkanın üstüne getir', 'Konum bu');
  if (!loc) return;
  const opts = Object.entries(CATEGORIES).sort((a, b) => a[1].name.localeCompare(b[1].name, 'tr')).map(([k, c]) => `<option value="${k}">${c.icon} ${esc(c.name)}</option>`).join('');
  const pg = openPage('Yeni Dükkan Ekle', `<div class="field"><label>Dükkanın adı</label><input id="nm" placeholder="ör. Yıldız Kırtasiye"></div>
    <div class="field"><label>Türü</label><select id="cat">${opts}</select></div>
    <div class="err" id="err" hidden></div><button class="btn primary block" id="go">${ic('plus')} Dükkanı ekle (+30 XP)</button>
    <p class="muted" style="font-size:12.5px">Yeni dükkan eklendiğinde haritada canlı görünür; 5-6 olumsuz bildirim alırsa kapanır.</p>`);
  $('#go', pg).onclick = async () => {
    const name = $('#nm', pg).value.trim();
    if (name.length < 2) {
      $('#err', pg).hidden = false;
      $('#err', pg).textContent = 'Dükkanın adını yaz.';
      return;
    }
    const place = { id: newId('u'), name, cat: $('#cat', pg).value, lat: +loc.lat.toFixed(6), lon: +loc.lon.toFixed(6), mah: nearestMah(loc.lat, loc.lon), addr: '', hours: '', src: 4 };
    const res = await addEvent({ type: 'addPlace', place });
    goBack();
    refreshPlaces();
    celebrate(res);
    setTimeout(() => App.openPlace(place.id), 280);
  };
}

// ---- Akıllı Alışveriş / Ziyaret Sonrası Yorumlama Ekranı ----
// Bildirimden ("Yakınlarda alışveriş yaptın mı?") veya Ana Sayfadan açılır:
// Hangi dükkan (önerili arama) -> Ne satın aldın (hata toleranslı akıllı arama + hızlı çipler) -> Puan & Yorum!
export function openVisitReview(initialPlaceId = null, { fromNotification = false } = {}) {
  let selPlace = initialPlaceId ? S.placeById.get(initialPlaceId) : null;
  if (selPlace && fromNotification) {
    // Arka plan servisi bekleme eşiğini zaten doğruladı — 30 dk penceresini kesinleştir
    recordRecentVisit(selPlace, 90, Date.now());
  }
  const from = S.pos ? [S.pos.lat, S.pos.lon] : S.center;
  const nearbyShops = S.places
    .filter((p) => !S.closedPlaces.has(p.id) && Math.abs(p.lat - from[0]) < 0.008 && Math.abs(p.lon - from[1]) < 0.01)
    .map((p) => ({ p, d: distance(from[0], from[1], p.lat, p.lon) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 20);
  if (!selPlace && nearbyShops.length) selPlace = nearbyShops[0].p;

  let rateVal = 0;
  const pg = openPage('Alışverişini Yorumla (+XP)', `
    <div class="banner-demo ok" style="margin-top:0">Az önce bulunduğun dükkanda aldığın ürünü ekle; topluluğu güncelle ve anında XP kazan!</div>
    <div class="field">
      <label>Hangi dükkan?</label>
      <input id="vrShop" class="allow-copy" placeholder="Dükkan adı ara…" value="${esc(selPlace ? placeLabel(selPlace) : '')}">
      <div id="vrShopList"></div>
      <div class="hm-chips" id="vrNearChips" style="margin-top:8px">
        ${nearbyShops.slice(0, 5).map(({ p, d }) => `<button type="button" class="chip ${selPlace?.id === p.id ? 'on' : ''}" data-nshop="${esc(p.id)}">${catInfo(p.cat).icon} ${esc(placeLabel(p))} <small style="opacity:.7">(${fmtDist(d)})</small></button>`).join('')}
      </div>
    </div>
    <div id="vrProdWrap"></div>
    <div id="vrQuickProds" class="hm-chips" style="margin:-4px 0 12px"></div>
    <div class="field">
      <label>Puanın <span class="muted" style="font-weight:400">(isteğe bağlı · +10 XP)</span></label>
      <div class="rate-stars" id="vrRs">${[1, 2, 3, 4, 5].map(() => '<span>★<span class="f">★</span></span>').join('')}</div>
      <div class="rate-val" id="vrRv" style="font-size:14.5px">Yıldızlara dokunup puanla</div>
    </div>
    <div class="field">
      <label>Yorum / not <span class="muted" style="font-weight:400">(isteğe bağlı)</span></label>
      <textarea id="vrNote" class="allow-copy" rows="2" placeholder="Taze miydi, stokta kaç tane vardı, memnun kaldın mı?"></textarea>
    </div>
    ${PHOTO_HTML('Ürün / raf fotoğrafı ekle')}
    <div class="err" id="vrErr" hidden></div>
    <button class="btn primary block" id="vrSave">${ic('check')} Kaydet ve XP Kazan</button>
  `);

  const shopInp = $('#vrShop', pg);
  const shopList = $('#vrShopList', pg);
  const prodWrap = $('#vrProdWrap', pg);
  const quickProds = $('#vrQuickProds', pg);
  let picker = productPicker(prodWrap, selPlace, null);
  const getPhoto = photoField(pg);

  const paintQuickProds = () => {
    if (!selPlace) { quickProds.innerHTML = ''; return; }
    const ids = profileOf(selPlace).order.slice(0, 8);
    quickProds.innerHTML = ids
      .map((id) => PRODUCT_BY_ID[id])
      .filter(Boolean)
      .map((pr) => `<button type="button" class="chip dashed" data-qp="${pr.id}">${esc(pr.name)}</button>`)
      .join('');
    $$('[data-qp]', quickProds).forEach((b) => (b.onclick = () => picker.set(b.dataset.qp, PRODUCT_BY_ID[b.dataset.qp]?.name)));
  };
  paintQuickProds();

  const selectShop = (p) => {
    selPlace = p;
    shopInp.value = placeLabel(p);
    shopList.innerHTML = '';
    $$('[data-nshop]', pg).forEach((b) => b.classList.toggle('on', b.dataset.nshop === p.id));
    paintQuickProds();
  };

  $$('[data-nshop]', pg).forEach((b) => (b.onclick = () => {
    const p = S.placeById.get(b.dataset.nshop);
    if (p) selectShop(p);
  }));

  shopInp.addEventListener('input', () => {
    const qn = norm(shopInp.value);
    if (qn.length < 2) { shopList.innerHTML = ''; return; }
    const hits = S.places
      .filter((p) => !S.closedPlaces.has(p.id) && p.name)
      .map((p) => ({ p, s: matchScore(qn, norm(p.name)), d: distance(from[0], from[1], p.lat, p.lon) }))
      .filter((x) => x.s >= 0.65 && x.d < 15000)
      .sort((a, b) => b.s - a.s || a.d - b.d)
      .slice(0, 5);
    shopList.innerHTML = `<div class="ac-list">${hits.map((x) => `<button type="button" data-sp="${esc(x.p.id)}">${catInfo(x.p.cat).icon} ${esc(placeLabel(x.p))} <small style="margin-left:auto">${fmtDist(x.d)}</small></button>`).join('')}</div>`;
    $$('[data-sp]', shopList).forEach((b) => (b.onclick = () => {
      const p = S.placeById.get(b.dataset.sp);
      if (p) selectShop(p);
    }));
  });

  const rs = $('#vrRs', pg);
  const paintRate = () => {
    $$('#vrRs > span', pg).forEach((s, i) => {
      const f = Math.max(0, Math.min(1, rateVal - i));
      s.querySelector('.f').style.width = `${f * 100}%`;
    });
    $('#vrRv', pg).textContent = rateVal ? `${fmtNum(rateVal)} / 5 puan verilecek` : 'Yıldızlara dokunup puanla';
  };
  const setFrom = (x) => {
    const r = rs.getBoundingClientRect();
    const v = Math.ceil(((x - r.left) / r.width) * 10) / 2;
    rateVal = Math.max(0.5, Math.min(5, v));
    paintRate();
  };
  rs.addEventListener('pointerdown', (e) => { setFrom(e.clientX); rs.setPointerCapture(e.pointerId); });
  rs.addEventListener('pointermove', (e) => e.buttons && setFrom(e.clientX));
  paintRate();

  $('#vrSave', pg).onclick = async () => {
    const err = $('#vrErr', pg);
    if (!selPlace) {
      err.hidden = false;
      err.textContent = 'Önce dükkanı seç.';
      return;
    }
    if (!nearEnough(selPlace)) return;
    const pr = picker.get();
    if (!pr) {
      err.hidden = false;
      err.textContent = 'Ne satın aldığını veya yediğini yaz.';
      return;
    }
    const ph = getPhoto();
    const photo = ph ? await savePhoto(ph) : null;
    const noteText = $('#vrNote', pg).value.trim();
    const res1 = await addEvent({ type: 'confirm', placeId: selPlace.id, productId: pr.id, name: pr.name, note: noteText, photo });
    let res2 = null;
    if (rateVal > 0) {
      res2 = await addEvent({ type: 'rate', placeId: selPlace.id, productId: pr.id, name: pr.name, r: rateVal, text: noteText, photo });
    }
    markVisitReviewed(selPlace.id);
    appendVaultInsight({ kind: 'purchase', placeCat: selPlace.cat, productId: pr.id }, { consent: Boolean(S.settings.habitVaultConsent) });
    goBack();
    celebrate(res1);
    if (res2) celebrate(res2);
    toast(`${pr.name} kaydedildi! Teşekkürler`);
    setTimeout(() => App.openOffer(`${selPlace.id}|${pr.id}`), 260);
  };
}

export { PRODUCT_BY_ID };
