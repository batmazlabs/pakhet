// Arama sonuçları, dükkan kartı ve ürün kartı. Puanlanan şey ürün; dükkan kartı ürünleri ve stokları listeler.
import { App } from '../app.js';
import { t } from '../lib/i18n.js';
import { S, offerInfo, offersAt, productOf, mahName, districtOfMah, userOf, findMatchingHelp, addEvent, merchantStatus, absentInfo, ABSENT_DAYS } from '../lib/state.js';
import { catInfo, PRODUCT_BY_ID, inSeason } from '../data/catalog.js';
import { profileOf, expectReason, hasWeekly, chainOf, SOURCE_CHECKED } from '../data/assortment.js';
import { TIER_LABEL } from '../lib/search.js';
import { bountyInfo } from '../lib/game.js';
import { distance } from '../lib/geo.js';
import { esc, norm, fmtDist, fmtNum, timeAgo, isOpenNow } from '../lib/text.js';
import { $, $$, ic, avatar, userLine, stars, toast } from './dom.js';
import { showSheet, setSheet } from './sheet.js';
import { setResultMarkers, highlightPlace, fitTo, flyTo } from './map.js';
import { openStockUpdate, celebrate, nearEnough } from './forms.js';

export function placeLabel(p) {
  if (!p) return 'İsimsiz dükkan';
  const rawName = String(p.name || '').trim();
  const chain = chainOf(p);
  const brandName = String(p.brand || (chain && !chain.adiyla ? chain.id : '') || '').trim();
  if (brandName) {
    if (!rawName) return brandName;
    const nn = norm(rawName);
    const nb = norm(brandName);
    if (nb.length >= 2 && !nn.includes(nb)) return `${brandName} — ${rawName}`;
  }
  return rawName || `İsimsiz ${catInfo(p.cat).name.toLocaleLowerCase('tr-TR')}`;
}
export const distTo = (p) => (S.pos ? distance(S.pos.lat, S.pos.lon, p.lat, p.lon) : null);

function openPill(p) {
  const o = isOpenNow(p.hours);
  if (o === true) return '<span class="pill open">Şu an açık</span>';
  if (o === false) return '<span class="pill closed">Şu an kapalı</span>';
  return '';
}
export function levelPill(inf) {
  return `<span class="pill ${inf.level.cls}">${inf.level.name}${inf.count ? ` · ${inf.count}` : ''}</span>`;
}

/** Stok durumu: tek satırlık, renkli ve okunaklı */
export function stockState(inf) {
  if (!inf) return { cls: 'maybe', text: 'Tahmini · kimse teyit etmedi' };
  if (inf.reportsOpen > 0) return { cls: 'out', text: `“Yok” bildirildi · ${timeAgo(inf.reportsLast || inf.last)}` };
  if (inf.stock && inf.stock.t >= inf.last - 1000) {
    const c = inf.stock.count;
    if (c === 0) return { cls: 'out', text: `Tükendi · ${timeAgo(inf.stock.t)}` };
    if (c <= 2) return { cls: 'low', text: `Son ${c} adet · ${timeAgo(inf.stock.t)}` };
    return { cls: 'in', text: `Stokta ${c} adet · ${timeAgo(inf.stock.t)}` };
  }
  if (!inf.last) return { cls: 'maybe', text: 'Tahmini' };
  if (inf.fresh.cls === 'fresh') return { cls: 'in', text: `Var · ${timeAgo(inf.last)} görüldü` };
  if (inf.fresh.cls === 'aging') return { cls: 'low', text: `Muhtemelen var · ${timeAgo(inf.last)}` };
  return { cls: 'maybe', text: `Eski bilgi · ${timeAgo(inf.last)}` };
}
const stockLine = (inf) => {
  const s = stockState(inf);
  return `<span class="stock-line ${s.cls}">${esc(s.text)}</span>`;
};

// ---------------- Sonuç listesi ----------------
export function renderResults(q, res) {
  if (res.blocked) {
    App.lastResults = null;
    setResultMarkers([], () => {});
    const body = showSheet(`<div class="empty" style="padding:20px 10px">
      <div class="big">🛡️</div>
      <h2 style="margin:6px 0;color:var(--danger)">Arama Engellendi</h2>
      <p style="font-size:14.5px;line-height:1.55">${esc(res.safety?.message || 'Bu arama topluluk güvenliği kurallarına aykırı olduğu için engellendi.')}</p>
      <div class="pill closed" style="margin-top:6px">Kategori: ${esc(res.safety?.label || 'Riskli içerik')} · İncelemeye alındı</div>
    </div>`, 'half');
    return body;
  }

  App.lastResults = { q, res };
  const offers = res.results.filter((r) => r.kind === 'offer');
  const infers = res.results.filter((r) => r.kind === 'infer');
  const places = res.results.filter((r) => r.kind === 'place');
  const prodNames = res.products.map((p) => p.name);
  const sku = res.sku || null;
  const title = sku?.displayTitle || (prodNames.length ? prodNames[0] : res.cats.length ? res.cats.map((c) => catInfo(c).name).join(', ') : (res.intent?.title || q));
  const from = S.pos ? [S.pos.lat, S.pos.lon] : S.center;
  const existingCall = findMatchingHelp(q, from[0], from[1], res.products[0]?.id || null);
  const nearest = res.results.length ? Math.min(...res.results.map((r) => r.d)) : null;

  const scopeNote = res.autoExpanded
    ? `Ölçek otomatik genişletildi (~${res.expandedRadiusKm} km)`
    : res.inViewport
      ? 'Haritada görünen alanda'
      : 'Bu bölgede';
  const skuMeta = sku?.family ? `<div class="muted" style="font-size:12px;margin:2px 0 4px">${esc(sku.category)} · Kod #${esc(sku.skuCode)}</div>` : '';
  let variantBar = '';
  if (sku?.family?.variants?.length) {
    const baseQ = sku.brand && !norm(sku.family.name).includes(norm(sku.brand))
      ? `${sku.brand} ${sku.family.name}`
      : sku.family.name;
    variantBar = `<div class="hm-chips" style="margin:6px 0 10px">
      <button type="button" class="chip ${!sku.variant ? 'on' : ''}" data-varq="${esc(baseQ)}">Tümü</button>
      ${sku.family.variants.map((v) => {
        const active = sku.variant?.suffix === v.suffix;
        return `<button type="button" class="chip ${active ? 'on' : ''}" data-varq="${esc(`${baseQ} ${v.label}`)}">${esc(v.label)}</button>`;
      }).join('')}
    </div>`;
  }
  let h = `<div class="res-head"><h2>${esc(title)}</h2>${skuMeta}
    <small>${scopeNote}: ${offers.length ? `${offers.length} yerde görüldü` : ''}${offers.length && infers.length ? ' · ' : ''}${infers.length ? `${infers.length} tahmini yer` : (!offers.length && places.length ? `${places.length} dükkan` : (!offers.length ? 'kayıt yok' : ''))}${nearest != null ? ` · en yakını ${fmtDist(nearest)}` : ''}</small></div>${variantBar}`;

  if (res.didYouMean) {
    h += `<div class="dym-bar">
      <span>${esc(t('did_you_mean'))}</span>
      <button type="button" class="chip on" data-dym="${esc(res.didYouMean.name)}">${esc(res.didYouMean.name)}</button>
    </div>`;
  }
  if (res.autoExpanded) {
    h += `<div class="banner-demo ok">Yakında yok; arama <b>~${res.expandedRadiusKm} km</b> çevreye genişletildi.</div>`;
  }
  h += `<div class="seg" id="sortSeg">
    ${[['puan', t('sort_rating')], ['onerilen', t('sort_recommended')], ['yakin', t('sort_nearest')]].map(([k, n]) => `<button data-sort="${k}" class="${App.sort === k ? 'on' : ''}">${esc(n)}</button>`).join('')}
    <button data-open class="${App.openNow ? 'on' : ''}">${esc(t('open_now'))}</button></div>`;

  if (existingCall) {
    const b = bountyInfo(existingCall.help);
    h += `<div class="stack-match-card">
      <div class="smc-top">Bu ürün için açık çağrı var</div>
      <div class="smc-title">${esc(existingCall.help.text)}</div>
      <div class="smc-meta">${b.waiters} kişi bekliyor · bulana +${b.xp} XP</div>
      <div style="display:flex;gap:10px;margin-top:12px">
        <button class="btn small primary" style="flex:1" data-join-res="${esc(existingCall.help.id)}">Ben de arıyorum</button>
        <button class="btn small ghost" data-open-call="${esc(existingCall.help.id)}">İncele</button>
      </div>
    </div>`;
  }

  if (!res.results.length) {
    h += `<div class="empty"><div class="big">🧭</div>Bu çevrede “${esc(q)}” için henüz kayıt yok.<br>Bilenlere soralım mı?
      <div style="margin-top:16px"><button class="btn primary" data-askhelp>${ic('hand-helping')} ${esc(t('start_hunt_btn'))}</button></div></div>`;
  }
  if (offers.length) {
    h += `<div class="sec-title">${esc(t('confirmed_by_users'))}</div>`;
    h += offers.map(rowOffer).join('');
  }
  if (infers.length) {
    h += `<div class="sec-title">${esc(t('estimated_places'))}</div>
      <div class="est-note">${offers.length ? 'Bu yerlerde henüz kimse bakmadı.' : `<b>${esc(title)}</b> için bu çevrede henüz kullanıcı kaydı yok.`} Liste, dükkanın türüne ve zincirin reyonlarına göre hazırlandı. Gidince <b>${esc(t('in_stock_yes'))}</b> ya da <b>${esc(t('out_of_stock_no'))}</b> demen yeterli.</div>`;
    h += infers.map(rowInfer).join('');
  }
  if (places.length) {
    h += `<div class="sec-title">${esc(t('shops_title'))}</div>`;
    h += places.map(rowPlace).join('');
  }
  if (res.results.length) h += `<div style="margin-top:18px"><button class="btn ghost block" data-askhelp>${ic('hand-helping')} ${esc(t('ask_if_missing'))}</button></div>`;
  const body = showSheet(h, res.inViewport && App.sheetState && App.sheetState !== 'hidden' ? App.sheetState : 'half');
  const dymBtn = $('[data-dym]', body);
  if (dymBtn) dymBtn.onclick = () => App.runSearch(dymBtn.dataset.dym, { skipAd: true });
  $$('[data-varq]', body).forEach((b) => (b.onclick = () => App.runSearch(b.dataset.varq, { keepView: true, skipAd: true })));
  $$('[data-sort]', body).forEach((b) => (b.onclick = () => { App.sort = b.dataset.sort; App.runSearch(q, { keepView: true, skipAd: true }); }));
  $('[data-open]', body).onclick = () => { App.openNow = !App.openNow; App.runSearch(q, { keepView: true, skipAd: true }); };
  $$('[data-askhelp]', body).forEach((b) => (b.onclick = () => App.askHelp(q)));
  const jr = $('[data-join-res]', body);
  if (jr) jr.onclick = async () => {
    const cid = jr.dataset.joinRes;
    celebrate(await addEvent({ type: 'waitHelp', helpId: cid }));
    toast('Bekleyenlere katıldın');
    App.setTab('help', true);
    App.openHelpDetail?.(cid);
  };
  const oc = $('[data-open-call]', body);
  if (oc) oc.onclick = () => {
    App.setTab('help', true);
    App.openHelpDetail?.(oc.dataset.openCall);
  };
  $$('[data-r]', body).forEach((el) => (el.onclick = () => onResultClick(res.results[+el.dataset.r])));
  setResultMarkers(res.results, onResultClick);
  return body;
}

function onResultClick(r) {
  if (r.kind === 'offer') App.openOffer(r.offer.key);
  else App.openPlace(r.place.id, { product: r.product?.id });
}

const idxOf = (r) => App.lastResults.res.results.indexOf(r);

function rowOffer(r) {
  const c = catInfo(r.place.cat);
  return `<button class="res-card ${r.inf.fresh.cls === 'stale' ? 'dim' : ''}" data-r="${idxOf(r)}">
    <span class="ico">${c.icon}</span>
    <span class="main">
      <div class="t1">${esc(placeLabel(r.place))}</div>
      <div class="t2">${esc(r.product.name)}${r.place.mah >= 0 ? ` · ${esc(mahName(r.place.mah))}` : ''}</div>
      <div class="t3">${stockLine(r.inf)}</div>
      <div class="t3">${levelPill(r.inf)}${openPill(r.place)}</div>
      ${r.note ? `<div class="note">“${esc(r.note)}”</div>` : ''}
    </span>
    <span class="side">${r.score ? `<div class="score">${fmtNum(r.score)}★</div><div class="dist">${r.inf.ratings} puan</div>` : ''}<div class="dist">${fmtDist(r.d)}</div></span>
  </button>`;
}
function rowInfer(r) {
  const c = catInfo(r.place.cat);
  return `<button class="res-card" data-r="${idxOf(r)}">
    <span class="ico">${c.icon}</span>
    <span class="main">
      <div class="t1">${esc(placeLabel(r.place))}</div>
      <div class="t2">${esc(c.name)}${r.place.mah >= 0 ? ` · ${esc(mahName(r.place.mah))}` : ''}</div>
      <div class="t3"><span class="pill ${r.tier >= 2.8 ? 'lv3' : r.tier >= 2.5 ? 'lv2' : 'lv0'}">${r.siblingMatch ? 'Kardeş çeşit teyitli · Yüksek olasılık' : `Tahmin · ${TIER_LABEL(r.tier)}`}</span></div>
      <div class="est-why">${esc(r.inferReason || '')}</div>
      <div class="t3">${r.season ? '' : '<span class="pill season">Mevsimi değil</span>'}${openPill(r.place)}</div>
    </span>
    <span class="side"><div class="dist">${fmtDist(r.d)}</div></span>
  </button>`;
}
function rowPlace(r) {
  const c = catInfo(r.place.cat);
  const n = offersAt(r.place.id).length;
  return `<button class="res-card" data-r="${idxOf(r)}">
    <span class="ico">${c.icon}</span>
    <span class="main">
      <div class="t1">${esc(placeLabel(r.place))}</div>
      <div class="t2">${esc(c.name)}${r.place.mah >= 0 ? ` · ${esc(mahName(r.place.mah))}` : ''}</div>
      <div class="t3">${n ? `<span class="pill">${n} ürün kayıtlı</span>` : ''}${openPill(r.place)}</div>
    </span>
    <span class="side"><div class="dist">${fmtDist(r.d)}</div></span>
  </button>`;
}

function merchantBanner(pid) {
  const m = S.merchants.get(pid);
  const st = merchantStatus(pid);
  if (!m || !st) return '';
  const who = m.role === 'owner' ? 'sahibisin' : 'çalışanısın';
  if (st.active) {
    return `<div class="merch-banner"><span class="e">🏪</span><span>Bu dükkanın <b>${who}</b>. Stoklar doğru oldukça burada kazandığın XP <b>%${Math.round(st.bonus * 100)} fazla</b>.</span></div>`;
  }
  const pn = st.lostProduct ? productOf(st.lostProduct).name : 'bir ürün';
  return `<div class="merch-banner off"><span class="e">⏸️</span><span><b>Esnaf bonusu durdu.</b> “${esc(pn)}” için müşteri “yok” dedi. ${st.need} doğru stok güncellemesiyle geri gelir (<b>${st.streak}/${st.need}</b>).</span></div>`;
}

// ---------------- Tek dokunuşla Var / Yok ----------------
/** Tahmini gerçek veriye çevirir. Yalnızca dükkanın yanındayken (ya da az önce oradayken) yapılabilir. */
export async function verdict(pid, productId, yes) {
  const p = S.placeById.get(pid);
  if (!p || !nearEnough(p)) return;
  const pr = productOf(productId);
  const sku = App.lastResults?.res?.sku;
  const vCode = sku && sku.productId === productId && sku.variantCode ? sku.variantCode : undefined;
  const vNote = sku && sku.productId === productId && sku.variant ? sku.variant.label : '';
  const res = await addEvent({ type: yes ? 'confirm' : 'absent', placeId: pid, productId, name: pr.name, variantCode: vCode, note: yes ? vNote : '' });
  celebrate({ ...res, xp: 0 });
  toast(`${pr.name}${vNote ? ` (${vNote})` : ''}: ${yes ? 'var' : 'yok'} olarak kaydedildi${res.xp > 0 ? ` · +${res.xp} XP` : ''}`);
  const top = $('#sheetBody')?.scrollTop || 0;
  App.openPlace(pid, { product: !yes && App.focusProduct === productId ? productId : null });
  const sb = $('#sheetBody');
  if (sb) sb.scrollTop = top;
}

// ---------------- Dükkan ----------------
export function renderPlace(pid, { product } = {}) {
  const p = S.placeById.get(pid);
  if (!p) return;
  const c = catInfo(p.cat);
  const d = distTo(p);
  const offers = offersAt(pid).map((o) => ({ o, inf: offerInfo(o) })).sort((a, b) => (b.inf.score?.score || 0) - (a.inf.score?.score || 0) || b.inf.count - a.inf.count);
  const have = new Set(offers.map((x) => x.o.productId));
  const month = new Date().getMonth() + 1;
  const prof = profileOf(p);
  const focus = product && !have.has(product) ? productOf(product) : null;
  const open = (id) => !have.has(id) && !absentInfo(pid, id);
  const guesses = p.name ? prof.order.filter((id) => open(id) && id !== focus?.id).map((id) => PRODUCT_BY_ID[id]).filter((g) => g && inSeason(g, month)) : [];
  const absents = [...S.absents.keys()].filter((k) => k.startsWith(`${pid}|`)).map((k) => k.slice(pid.length + 1)).filter((id) => absentInfo(pid, id)).map((id) => ({ pr: productOf(id), a: absentInfo(pid, id) }));
  const closedReq = (S.placeReports.get(pid) || []).length;
  const src = [p.src & 1 ? 'OpenStreetMap' : '', p.src & 2 ? 'Overture/Foursquare' : '', p.user ? 'Pakhet topluluğu' : ''].filter(Boolean).join(' + ');

  let h = `<div class="ph"><span class="ico">${c.icon}</span><div style="flex:1;min-width:0">
    <h2>${esc(placeLabel(p))}</h2><div class="sub">${esc(c.name)}${p.mah >= 0 ? ` · ${esc(mahName(p.mah))}` : ''}${d != null ? ` · ${fmtDist(d)}` : ''}</div>
    <div class="meta">${openPill(p)}${p.addr ? `<span class="pill">${esc(p.addr)}</span>` : ''}</div></div></div>
    <div class="place-acts">
      <button class="btn primary" data-nav>${ic('navigation')} ${esc(t('directions_btn'))}</button>
      <button class="btn" data-ar>${ic('scan-eye')} ${esc(t('ar_view_btn'))}</button>
    </div>
    <button class="btn ghost block" data-quicklog style="margin-top:10px">${ic('plus')} ${esc(t('add_stock_cta'))}</button>`;
  h += merchantBanner(pid);
  if (focus) {
    const ab = absentInfo(pid, focus.id);
    const tier = prof.tier.get(focus.id) || 0;
    h += `<div class="ask-card">
      <small>Aradığın ürün</small><b>${esc(focus.name)}</b>
      <span>${ab ? `${ab.mine ? 'Sen' : `${ab.n} kişi`} “yok” dedi · ${timeAgo(ab.t)}` : tier ? `Tahmin: ${TIER_LABEL(tier).toLocaleLowerCase('tr-TR')}. ${esc(expectReason(p, focus.id))}.` : 'Bu dükkanda olup olmadığını henüz bilmiyoruz.'}</span>
      <div class="vy-pair"><button class="btn vy yes" data-yes="${esc(focus.id)}">${ic('check')} Var</button><button class="btn vy no" data-no="${esc(focus.id)}">${ic('x')} Yok</button></div>
    </div>`;
  }
  h += `<div class="sec-title">${esc(t('seen_here'))}${offers.length ? ` (${offers.length})` : ''}</div>`;
  if (!offers.length) h += `<div class="muted" style="padding:2px 0 6px">${esc(t('no_reports_yet'))}</div>`;
  h += `<div class="stock-list">${offers.map(({ o, inf }) => {
    const pr = productOf(o.productId);
    const sc = inf.score?.score;
    return `<button class="res-card prod-row ${inf.fresh.cls === 'stale' ? 'dim' : ''}" data-offer="${esc(o.key)}">
      <span class="main"><div class="t1">${esc(pr.name)}</div>
        <div class="t3">${stockLine(inf)}</div>
        <div class="t3">${levelPill(inf)}</div></span>
      <span class="side">${sc ? `<div class="score">${fmtNum(sc)}★</div><div class="dist">${inf.ratings} puan</div>` : '<div class="dist">puan yok</div>'}</span></button>`;
  }).join('')}</div>`;
  if (guesses.length) {
    const row = (g) => `<div class="est-row"><button class="est-name" data-guess="${esc(g.id)}">${esc(g.name)}</button>
      <button class="vy-s yes" data-yes="${esc(g.id)}" aria-label="${esc(g.name)} var">Var</button><button class="vy-s no" data-no="${esc(g.id)}" aria-label="${esc(g.name)} yok">Yok</button></div>`;
    const site = prof.chain?.kaynak === 'site';
    h += `<div class="sec-title">${esc(t('usually_here'))} <span class="est-tag">${esc(t('estimate_tag'))}</span></div>
      <div class="est-note">${site ? `${esc(prof.chain.id)} internet sitesindeki reyonlara göre (${(prof.chain.tarih || SOURCE_CHECKED).split('-').reverse().join('.')}).` : `${esc(expectReason(p))}.`}${hasWeekly(p) ? ' Haftalık aktüel ürünler listede yoktur.' : ''} Gördüysen <b>Var</b>, bulamadıysan <b>Yok</b> de; tahmin gerçek bilgiye dönüşsün.</div>
      <div class="est-list">${guesses.slice(0, 6).map(row).join('')}<div data-morebox hidden>${guesses.slice(6, 40).map(row).join('')}</div></div>
      ${guesses.length > 6 ? `<button class="link-btn" data-more>${Math.min(34, guesses.length - 6)} ürün daha</button>` : ''}`;
  }
  if (absents.length) {
    h += `<div class="sec-title">Yok denenler</div><div class="est-list">${absents.map(({ pr, a }) => `<div class="est-row off"><span class="est-name">${esc(pr.name)}<small>${a.mine ? 'sen bildirdin' : `${a.n} kişi`} · ${timeAgo(a.t)}</small></span>
      <button class="vy-s yes" data-yes="${esc(pr.id)}">Artık var</button></div>`).join('')}</div><div class="hint">“Yok” bilgisi ${ABSENT_DAYS} gün geçerlidir.</div>`;
  }
  h += `<div class="foot-links">
    <button data-addprod>${ic('plus')} Burada başka bir ürün gördüm</button>
    <button data-entrance>${ic('door-open')} ${S.entrances.has(pid) ? 'Giriş kapısı işaretli · değiştir' : 'Giriş kapısını işaretle'}</button>
    <button data-preport>${ic('flag')} Kapandı / burada yok${closedReq ? ` (${closedReq} bildirim)` : ''}</button>
    <span class="hint" style="padding-top:6px">Kaynak: ${esc(src || '—')}</span></div>`;
  const body = showSheet(h, 'half');
  $('[data-nav]', body).onclick = () => App.startNav(p);
  $('[data-ar]', body).onclick = () => App.openAR(p);
  $('[data-quicklog]', body).onclick = () => App.openConfirm(pid, null);
  $('[data-addprod]', body).onclick = () => App.openConfirm(pid, null);
  $$('[data-offer]', body).forEach((b) => (b.onclick = () => App.openOffer(b.dataset.offer)));
  $$('[data-guess]', body).forEach((b) => (b.onclick = () => App.openConfirm(pid, b.dataset.guess)));
  $$('[data-yes]', body).forEach((b) => (b.onclick = () => verdict(pid, b.dataset.yes, true)));
  $$('[data-no]', body).forEach((b) => (b.onclick = () => verdict(pid, b.dataset.no, false)));
  const more = $('[data-more]', body);
  if (more) more.onclick = () => { $('[data-morebox]', body).hidden = false; more.remove(); };
  $('[data-entrance]', body).onclick = () => App.markEntrance(pid);
  $('[data-preport]', body).onclick = () => App.reportPlace(pid);
  highlightPlace(pid);
  App.selectedPlace = p;
  if (App.navActive) return;
  if (!App.lastResults) flyTo(p.lat, p.lon, 16.5);
  else fitTo([[p.lat, p.lon]]);
}

// ---------------- Ürün @ dükkan ----------------
export function renderOffer(key) {
  const o = S.offers.get(key);
  if (!o) return;
  const p = S.placeById.get(o.placeId);
  const pr = productOf(o.productId);
  const inf = offerInfo(o);
  const sc = inf.score;
  const d = distTo(p);
  const myRating = o.ratings.find((r) => r.u === 'me');
  const comments = [...o.ratings].sort((a, b) => b.t - a.t);
  const confirms = [...o.confirms].sort((a, b) => b.t - a.t);
  const stkCount = inf.stock?.count;
  const ss = stockState(inf);

  let h = `<button class="btn small ghost" data-back style="margin-bottom:14px">${ic('chevron-left')} ${esc(placeLabel(p))}</button>
    <div class="ph"><span class="ico">${catInfo(p.cat).icon}</span><div style="flex:1;min-width:0"><h2>${esc(pr.name)}</h2>
    <div class="sub">${esc(placeLabel(p))}${d != null ? ` · ${fmtDist(d)}` : ''}</div>
    <div class="meta">${levelPill(inf)}${openPill(p)}</div></div></div>`;
  if (o.closed) h += '<div class="banner-demo bad" style="margin-top:14px">Bu ürün bildirimler sonrası kapatıldı.</div>';
  h += sc
    ? `<div class="big-score"><span class="n">${fmtNum(sc.score)}</span><div>${stars(sc.score)}<div class="muted" style="font-size:14px;margin-top:2px">${inf.ratings} değerlendirme${myRating ? ` · senin puanın ${fmtNum(myRating.r)}` : ''}</div></div></div>`
    : `<div class="big-score"><div><b>Henüz puan yok</b><div class="muted" style="font-size:14px;margin-top:2px">İlk puanı sen ver.</div></div></div>`;
  h += `<div class="stock-card ${ss.cls === 'out' ? 'out' : ss.cls === 'low' ? 'low' : ''}">
    <small>Stok durumu</small>
    <b><span class="stock-line ${ss.cls}">${esc(ss.text)}</span></b>
    ${inf.stock ? `<div class="hint" style="margin-top:6px">${esc(userOf(inf.stock.u).nick)} girdi${inf.stock.note ? ` · “${esc(inf.stock.note)}”` : ''}</div>` : ''}
    <div class="sc-btns">
      ${stkCount != null && stkCount > 0 ? `<button class="btn small" id="takeOne">−1 Aldım</button>` : ''}
      <button class="btn small" id="editStock">${ic('package')} Stok güncelle</button>
    </div>
  </div>`;
  h += `<div class="offer-acts">
    <button class="btn primary" data-rate>${ic('star')} ${myRating ? 'Puanını değiştir' : 'Puan ver'}</button>
    <button class="btn" data-confirm>${ic('check')} Hâlâ var</button></div>
    <div class="nav-mini"><button class="btn ghost small" data-nav>${ic('navigation')} Yol tarifi</button><button class="btn ghost small" data-ar>${ic('scan-eye')} AR'da gör</button></div>`;
  if (inf.photos.length) h += `<div class="sec-title">Fotoğraflar</div><div class="photos">${inf.photos.map((id) => (S.photos.get(id) ? `<img src="${S.photos.get(id)}" alt="">` : '')).join('')}</div>`;
  if (comments.length) {
    h += '<div class="sec-title">Değerlendirmeler</div>';
    h += comments.slice(0, 30).map((r) => `<div class="comment"><div class="who">${userLine(r.u)}<span style="margin-left:auto" class="muted">${timeAgo(r.t)}</span></div>
      <div class="txt">${stars(r.r)} <b>${fmtNum(r.r)}</b>${r.text ? `<br>${esc(r.text)}` : ''}</div>${r.photo && S.photos.get(r.photo) ? `<img src="${S.photos.get(r.photo)}">` : ''}</div>`).join('');
  }
  h += `<div class="sec-title">Son görenler (${inf.count})</div>`;
  h += confirms.slice(0, 6).map((cf) => `<div class="comment"><div class="who">${userLine(cf.u)}<span style="margin-left:auto" class="muted">${timeAgo(cf.t)}</span></div>
    ${cf.stock != null ? `<div class="txt">${cf.stock} adet gördü</div>` : ''}${cf.note ? `<div class="txt">“${esc(cf.note)}”</div>` : ''}${cf.photo && S.photos.get(cf.photo) ? `<img src="${S.photos.get(cf.photo)}">` : ''}</div>`).join('');
  h += `<div class="foot-links"><button data-report>${ic('flag')} Bu ürün artık burada yok${inf.reportsOpen ? ` (${inf.reportsOpen} bildirim)` : ''}</button></div>`;
  const body = showSheet(h, 'full');
  $('[data-back]', body).onclick = () => App.openPlace(p.id);
  $('[data-confirm]', body).onclick = () => App.openConfirm(p.id, o.productId);
  $('[data-rate]', body).onclick = () => App.openRate(p.id, o.productId);
  $('[data-nav]', body).onclick = () => App.startNav(p);
  $('[data-ar]', body).onclick = () => App.openAR(p);
  $('[data-report]', body).onclick = () => App.reportOffer(key);
  $('#editStock', body).onclick = () => openStockUpdate(p.id, o.productId, stkCount ?? null);
  const t1 = $('#takeOne', body);
  if (t1) t1.onclick = async () => {
    const nextCnt = Math.max(0, stkCount - 1);
    celebrate(await addEvent({ type: 'stock', placeId: p.id, productId: o.productId, name: pr.name, count: nextCnt, delta: -1, note: `${stkCount} kalmıştı, 1 tane aldım` }));
    toast(`Stok güncellendi: ${nextCnt} adet kaldı`);
    renderOffer(key);
  };
  highlightPlace(p.id);
  App.selectedPlace = p;
}

export { setSheet, avatar, userOf };
