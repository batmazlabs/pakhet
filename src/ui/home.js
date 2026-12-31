// Pakhet — Sade, Net Ana Sayfa: Hata Toleranslı "Bunu mu demek istediniz?" Arama, Ziyaret Yorumu & Hazine Avı
import { App } from '../app.js';
import { S, myProgress, nearestMah, mahName, districtOfMah, productOf } from '../lib/state.js';
import { suggestProducts } from '../lib/search.js';
import { bountyInfo } from '../lib/game.js';
import { analyzeItem } from '../lib/taxonomy.js';
import { getLatestRecentVisit } from '../lib/dwellDetector.js';
import { distance } from '../lib/geo.js';
import { t } from '../lib/i18n.js';
import { esc, norm, fmtDist } from '../lib/text.js';
import { $, $$, ic, icons, avatar } from './dom.js';
import { openHelpDetail, askHelp } from './help.js';
import { openVisitReview } from './forms.js';
import { openBarcodeScanner } from './barcodeScanner.js';
import { openHowToGuide } from './guide.js';
import { isFoodProduct } from '../data/catalog.js';
import { placeLabel } from './views.js';
import { fmtNum } from '../lib/text.js';

const DEFAULT_CHIPS = ['Kaşarlı poğaça', 'Lahmacun', 'Spor ayakkabı', 'Cıvata', 'Deodorant', 'Şarj kablosu'];
const QUICK_FOOD_PICKS = ['Kaşarlı Köfte', 'Lahmacun', 'İskender', 'Beyran', 'Mantı', 'Künefe'];

function topDishesNearby(limit = 5) {
  const [lat, lon] = here();
  const list = [];
  for (const o of S.offers.values()) {
    if (o.closed || !o.ratings.length) continue;
    const pl = S.placeById.get(o.placeId);
    if (!pl) continue;
    const pr = productOf(o.productId);
    if (!isFoodProduct(pr)) continue;
    const d = distance(lat, lon, pl.lat, pl.lon);
    if (d > 15000) continue;
    const sc = S.scores?.offer.get(o.key)?.score || 0;
    if (sc <= 0) continue;
    list.push({ o, pl, pr, sc, d, ratings: o.ratings.length });
  }
  return list.sort((a, b) => b.sc - a.sc || b.ratings - a.ratings || a.d - b.d).slice(0, limit);
}

function here() {
  return S.pos ? [S.pos.lat, S.pos.lon] : S.center;
}

function areaLabel() {
  const [lat, lon] = here();
  const m = nearestMah(lat, lon);
  if (m >= 0) return [mahName(m), districtOfMah(m)].filter(Boolean).join(', ');
  if (S.liveArea?.mah || S.liveArea?.district) return [S.liveArea.mah, S.liveArea.district || S.liveArea.province].filter(Boolean).join(', ');
  return S.pos ? 'Konumun' : 'Konum bekleniyor';
}

function popularChips(limit = 6) {
  const [lat, lon] = here();
  const count = new Map();
  for (const o of S.offers.values()) {
    if (o.closed || o.confirms.length < 2) continue;
    const p = S.placeById.get(o.placeId);
    if (!p || Math.abs(p.lat - lat) > 0.03 || Math.abs(p.lon - lon) > 0.04) continue;
    count.set(o.productId, (count.get(o.productId) || 0) + o.confirms.length);
  }
  const ids = [...count].sort((a, b) => b[1] - a[1]).slice(0, limit * 2).map(([id]) => id);
  const out = [];
  const seen = new Set();
  for (const n of [...ids.map((id) => productOf(id).name), ...DEFAULT_CHIPS]) {
    const k = norm(n);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(n);
    if (out.length >= limit) break;
  }
  return out;
}

function featuredTasks(limit = 3) {
  const [lat, lon] = here();
  return [...S.help.values()]
    .filter((h) => h.status === 'open' && !h.answers.some((a) => a.u === 'me'))
    .map((h) => {
      const b = bountyInfo(h);
      const d = distance(lat, lon, h.lat, h.lon);
      const priority = b.xp * 1.2 + (b.ageDays >= 30 ? 160 : b.ageDays >= 7 ? 70 : 0) - d / 120;
      return { h, b, d, priority };
    })
    .filter((x) => x.d < 25000)
    .sort((a, b) => b.priority - a.priority)
    .filter((x, i, arr) => arr.findIndex((y) => norm(y.h.text) === norm(x.h.text)) === i)
    .slice(0, limit);
}

function taskTag(b) {
  if (b.waiters >= 100) return { text: `Kurtarıcı Görevi · ${b.waiters} kişi bekliyor!`, hot: true };
  if (b.ageDays >= 30) return { text: '1 aydır bulunamadı · İlk bulan sen ol!', hot: true };
  if (b.ageDays >= 7) return { text: '1 haftadır aranıyor · Büyük ödül', hot: true };
  if (b.waiters >= 10) return { text: `${b.waiters} kişi arıyor · Ödül katlandı`, hot: true };
  return { text: b.waiters > 1 ? `${b.waiters} kişi arıyor` : 'Sıcak çağrı · Hızlı ödül', hot: false };
}

export function renderHome() {
  const el = $('#homeView');
  if (!el) return;
  const p = myProgress();
  const tasks = featuredTasks(3);
  const last = S.settings.lastSearch;
  const chips = popularChips(6);
  const nick = (S.me?.nick || '').split(' ')[0];
  const [hLat, hLon] = here();
  const openCount = [...S.help.values()].filter((h) => h.status === 'open' && distance(hLat, hLon, h.lat, h.lon) < 25000).length;
  let nearShops = 0;
  for (const p of S.places) if (p.name && Math.abs(p.lat - hLat) < 0.028 && Math.abs(p.lon - hLon) < 0.036 && distance(hLat, hLon, p.lat, p.lon) <= 2000) nearShops++;
  const recentVisit = getLatestRecentVisit();
  const topDishes = topDishesNearby(5);

  el.innerHTML = `<div class="home-scroll">
    <div class="hm-top">
      <span class="hm-loc"><i></i><span>${esc(areaLabel())}</span></span>
      <div class="hm-top-right">
        <button class="guide-fab" id="homeGuideBtn" aria-label="Nasıl kullanılır?">${ic('circle-help')}</button>
        <button class="hm-me" id="homeProfileBtn" aria-label="Profil"><small>Sv.${p.level.n}</small>${avatar('me')}</button>
      </div>
    </div>

    <div class="hm-hero clean">
      <div class="hm-hero-row">
        <div class="hm-hero-txt">
          <span class="hm-brand-tag">PAKHET</span>
          <h1>${nick ? `${esc(nick)}, ` : ''}${esc(t('home_title_pre'))}<br><em>${esc(t('home_title_em'))}</em></h1>
        </div>
        <img class="hm-mascot" src="./icons/mascot-pakhet.png" alt="Pakhet" />
      </div>
      <form class="hm-search" id="homeSearchForm" autocomplete="off">
        ${ic('search')}
        <input id="homeQ" class="allow-copy" type="search" enterkeyhint="search" placeholder="${esc(t('search_ph'))}" />
        <button type="button" class="icon-btn" id="homeQClear" aria-label="Temizle" hidden>${ic('x')}</button>
        <button type="submit" class="go">${esc(t('search_btn'))}</button>
      </form>
      <div class="home-suggest" id="homeSuggest" hidden></div>
      <div class="hm-chips">
        ${last?.q ? `<button class="chip" data-hs="${esc(last.q)}">${ic('history')} ${esc(last.q)}</button>` : ''}
        ${chips.map((c) => `<button class="chip" data-hs="${esc(c)}">${esc(c)}</button>`).join('')}
      </div>
    </div>

    ${recentVisit ? `
      <button class="visit-prompt-card" id="homeVisitReview">
        <span class="vp-ico">🛍️</span>
        <span class="vp-body">
          <b>Yakınlarda alışveriş yaptın mı?</b>
          <small>${esc(recentVisit.name)} yakınındaydın · Ürünü yorumla, +XP kazan!</small>
        </span>
        <span class="vp-go">Yorumla</span>
      </button>
    ` : ''}

    <div class="hm-stats">
      <button class="hm-stat" id="hmStatCalls">
        <b>${openCount}</b>
        <span>${esc(t('active_hunts'))}</span>
      </button>
      <button class="hm-stat" id="hmStatMap">
        <b>${nearShops ? nearShops.toLocaleString('tr-TR') : '—'}</b>
        <span>${esc(t('shops_within_2km'))}</span>
      </button>
    </div>

    <div class="hm-sec" style="margin-top:14px">
      <div>
        <h2>🍽️ Yakında Ne Yesek?</h2>
        <p>${topDishes.length ? 'Dükkan değil, en yüksek puanlı yemekler — tek bakışta karar ver.' : 'Yemek seç, çevrende en iyi yapan yerleri gör.'}</p>
      </div>
    </div>
    <div class="food-picks-scroll">
      ${topDishes.length
        ? topDishes.map(({ o, pl, pr, sc, d }) => `<button class="food-pick-card" data-open-offer="${esc(o.key)}">
            <div class="fp-top"><b>${esc(pr.name)}</b><span class="pill lv3">${fmtNum(sc)}★</span></div>
            <div class="fp-sub">${esc(placeLabel(pl))} · ${fmtDist(d)}</div>
          </button>`).join('')
        : QUICK_FOOD_PICKS.map((f) => `<button class="chip" data-hs="${esc(f)}">🍽️ ${esc(f)}</button>`).join('')}
    </div>

    <div class="hm-sec">
      <div>
        <h2>${esc(t('featured_title'))}</h2>
        <p>${tasks.length ? esc(t('featured_sub')) : 'Birisi aradığını bulamayınca açtığı çağrı burada görünür.'}</p>
      </div>
      <button class="link-btn" id="homeAllTasks">${esc(t('see_all'))}</button>
    </div>
    <div class="task-list">
      ${tasks.map(({ h, b, d }) => {
        const tag = taskTag(b);
        const tax = h.taxonomy || analyzeItem(h.text, { productId: h.productId });
        return `<button class="task-card ${tag.hot ? 'hot' : ''}" data-task="${esc(h.id)}">
          <div class="tc-row">
            <span class="tc-tag ${tag.hot ? 'hot' : ''}">${tag.hot ? ic('flame') : ic('sparkles')} ${esc(tag.text)}</span>
            <span class="tc-xp">+${b.xp} XP</span>
          </div>
          <div class="tc-title">${esc(h.text)}</div>
          <div class="tc-meta">
            <span>${ic('map-pin')} ${fmtDist(d)}</span>
            <span>${ic('users')} ${b.waiters} kişi bekliyor</span>
            <span>${tax.icon || ''} ${esc(tax.domainName || '')}</span>
          </div>
        </button>`;
      }).join('') || `<div class="card muted">${esc(t('no_open_calls'))}</div>`}
    </div>
    <div class="hm-bottom-acts">
      <button class="btn ghost block" id="homeBarcodeBtn">📷 Barkod Okut · Hızlı Stok Ekle (+XP)</button>
      <button class="btn ghost block" id="homeQuickReview">${ic('star')} ${esc(t('quick_review_cta'))}</button>
      <button class="btn ghost block hm-ask" id="homeAskBtn">${ic('hand-helping')} ${esc(t('ask_cta'))}</button>
    </div>
  </div>`;

  icons(el);
  $('#homeGuideBtn', el).onclick = () => openHowToGuide();
  $('#homeProfileBtn', el).onclick = () => App.setTab('profile');
  $('#hmStatCalls', el).onclick = () => App.setTab('help');
  $('#hmStatMap', el).onclick = () => App.setTab('explore');
  $('#homeAllTasks', el).onclick = () => App.setTab('help');
  $('#homeAskBtn', el).onclick = () => askHelp('');
  $('#homeBarcodeBtn', el).onclick = () => openBarcodeScanner(recentVisit?.placeId || null);
  $('#homeQuickReview', el).onclick = () => openVisitReview(recentVisit?.placeId || null);
  $$('[data-open-offer]', el).forEach((b) => (b.onclick = () => App.openOffer(b.dataset.openOffer)));
  const vrBtn = $('#homeVisitReview', el);
  if (vrBtn) vrBtn.onclick = () => openVisitReview(recentVisit.placeId);

  $$('[data-task]', el).forEach((b) => (b.onclick = () => {
    App.setTab('help', true);
    openHelpDetail(b.dataset.task);
  }));
  $$('[data-hs]', el).forEach((b) => (b.onclick = () => App.runSearch(b.dataset.hs)));

  const form = $('#homeSearchForm', el);
  const inp = $('#homeQ', el);
  const clr = $('#homeQClear', el);
  const sug = $('#homeSuggest', el);

  const hideSug = () => {
    sug.innerHTML = '';
    sug.hidden = true;
  };

  if (clr) {
    clr.onclick = () => {
      inp.value = '';
      clr.hidden = true;
      hideSug();
      inp.focus();
    };
  }

  form.onsubmit = (e) => {
    e.preventDefault();
    const v = inp.value.trim();
    if (!v) return inp.focus();
    hideSug();
    inp.blur();
    App.runSearch(v);
  };

  inp.addEventListener('input', () => {
    const raw = inp.value;
    if (clr) clr.hidden = !raw;
    if (norm(raw).length < 2) {
      hideSug();
      return;
    }
    const s = suggestProducts(raw, 6);
    if (s.blocked) {
      sug.innerHTML = `<div class="sug-blocked">🛡️ ${esc(s.safety.message)}</div>`;
      sug.hidden = false;
      return;
    }
    if (s.items.length) {
      sug.innerHTML = s.items.map(({ product, didYouMean }) =>
        `<button type="button" data-sg="${esc(product.name)}">${ic('search')}<span>${esc(product.name)}</span>${didYouMean ? `<small class="dym-tag">${esc(t('did_you_mean'))}</small>` : product.brandHint ? `<small>${esc(product.brandHint)}</small>` : ''}</button>`).join('');
    } else {
      const tax = analyzeItem(raw);
      sug.innerHTML = `<button type="button" data-sg="${esc(raw.trim())}">${ic('search')}<span>${esc(raw.trim())}</span><small>${esc(tax.domainName)}</small></button>`;
    }
    icons(sug);
    sug.hidden = false;
    $$('[data-sg]', sug).forEach((b) => (b.onclick = () => {
      hideSug();
      App.runSearch(b.dataset.sg);
    }));
  });
  inp.addEventListener('blur', () => setTimeout(() => { sug.hidden = true; }, 180));
}
