import '@fontsource/onest/latin-400.css';
import '@fontsource/onest/latin-ext-400.css';
import '@fontsource/onest/latin-500.css';
import '@fontsource/onest/latin-ext-500.css';
import '@fontsource/onest/latin-600.css';
import '@fontsource/onest/latin-ext-600.css';
import '@fontsource/unbounded/latin-500.css';
import '@fontsource/unbounded/latin-ext-500.css';
import './styles.css';
import { App } from './app.js';
import { S, loadData, init, onChange, myProgress, saveMe, saveSettings, syncLiveAround, refreshCommunity, learnProduct } from './lib/state.js';
import { search, suggestProducts } from './lib/search.js';
import { searchOpenFoodFacts } from './lib/cloudSync.js';
import { analyzeItem } from './lib/taxonomy.js';
import { ensureSearchAdGate, ensureArAdGate, syncRemoteMonetizeConfig, syncPlaySubscriptions } from './lib/monetize.js';
import { syncMerchantApplicationStatus } from './lib/merchantAuth.js';
import { installCrashShield } from './lib/crashShield.js';
import { setLang, getLang, t } from './lib/i18n.js';
import { checkAppUpdate } from './lib/updateCheck.js';
import { APP_META } from './lib/net.js';
import { loadRecentVisits, processDwellFix } from './lib/dwellDetector.js';
import { getNearbyHuntTargets } from './lib/huntPlanner.js';
import { bountyInfo } from './lib/game.js';
import { appendVaultInsight } from './lib/vault.js';
import { syncBackgroundNearbyCalls, syncBackgroundNearbyShops, syncBackgroundCloudWatch, checkWebNearbyCalls, requestAppPermission, sendWebNotification } from './lib/nativeBridge.js';
import { esc, norm } from './lib/text.js';
import { $, $$, html, icons, ic, toast, avatar, openPage, closeAllPages, syncPages, pageCount, goBack, consumePop } from './ui/dom.js';
import { initMap, updateMe, flyTo, clearResultMarkers, setHelpMarkers, setExtraMarkers, fitTo, refreshPlaces, toggleMapStyleMode, getMapBoundsArray, zoomIn, zoomOut, fitToResults, renderAmbientDiscovery } from './ui/map.js';
import { initSheet, setSheet, syncReopenPill } from './ui/sheet.js';
import { renderHome } from './ui/home.js';
import { renderResults, renderPlace, renderOffer, verdict } from './ui/views.js';
import { openConfirm, openRate, openVisitReview, reportOffer, reportPlace, markEntrance, addPlace } from './ui/forms.js';
import { openHelpTab, openHelpDetail, askHelp, visibleHelp, refreshHelpUi } from './ui/help.js';
import { openProfile } from './ui/profile.js';
import { openBoard } from './ui/board.js';
import { openHowToGuide } from './ui/guide.js';
import { openKvkkModal } from './ui/settings.js';
import { openPaywall } from './ui/paywall.js';
import { openMerchantPortal } from './ui/merchantPortal.js';
import { startNav, navOnPos, stopNav, triggerArrivalForPlace } from './ui/nav.js';
import { openAR, closeAR } from './ui/ar.js';
import { startCompass, onOrient, filterGpsFix } from './ui/sensors.js';

function clearSearchState() {
  const q = $('#q');
  const sug = $('#suggest');
  const clr = $('#qClear');
  if (q) q.value = '';
  if (clr) clr.hidden = true;
  if (sug) {
    sug.innerHTML = '';
    sug.hidden = true;
  }
  App.query = '';
  App.lastResults = null;
  App.selectedPlace = null;
  App.focusProduct = null;
  App.sheetView = null;
  const sb = $('#sheetBody');
  if (sb) sb.innerHTML = '';
  clearResultMarkers();
  setSheet('hidden');
  syncReopenPill();
  renderAmbientDiscovery();
}

function executeSearch(q, { keepView = false, bounds = null } = {}) {
  App.query = q;
  App.sheetView = 'results';
  $('#q').value = q;
  $('#qClear').hidden = false;
  $('#suggest').innerHTML = '';
  $('#suggest').hidden = true;
  const from = S.pos ? [S.pos.lat, S.pos.lon] : mapCenter();
  const track = S.settings.trackFilter || 'all';
  const useBounds = bounds || (keepView ? getMapBoundsArray() : null);
  const res = search(q, from, { sort: App.sort, openNow: App.openNow, track, bounds: useBounds });
  App.focusProduct = res.products[0]?.id || null;
  if (!res.blocked) {
    saveSettings({ lastSearch: { q, t: Date.now(), count: res.results.length } }).catch(() => {});
    appendVaultInsight(
      { kind: 'search', domainId: res.taxonomy?.domainId || '', productId: App.focusProduct || '' },
      { consent: Boolean(S.settings.habitVaultConsent) },
    );
    // Yerel katalogda birebir ürün yoksa küresel OpenFoodFacts (3.5M+ paketli ürün) kütüphanesinden arka planda öğren
    if (!res.products.length && !res.parsed?.brand && q.length >= 3) {
      searchOpenFoodFacts(q, getLang()).then((offItems) => {
        for (const it of offItems.slice(0, 3)) {
          learnProduct(it.name, { productId: it.id, placeCat: it.cats[0] || 'market', persist: true });
        }
        if (offItems.length && !res.results.length && App.query === q && App.sheetView === 'results') executeSearch(q, { keepView: true });
      }).catch(() => {});
    }
  }
  if (App.tab !== 'explore') setTab('explore', true);
  setHelpMarkers([], () => {});
  setExtraMarkers([]);
  renderResults(q, res);
  if (!res.blocked && ((!keepView && !bounds) || res.autoExpanded)) {
    const pts = res.results.slice(0, 12).map((r) => [r.place.lat, r.place.lon]);
    if (S.pos && !res.autoExpanded) pts.push([S.pos.lat, S.pos.lon]);
    if (pts.length) fitTo(pts);
  }
}

// ---- App fonksiyonları ----
App.runSearch = async (q, { keepView = false, skipAd = false } = {}) => {
  q = q.trim();
  if (!q) return;
  if (!skipAd && !keepView) {
    const ok = await ensureSearchAdGate(q);
    if (!ok) return;
  }
  executeSearch(q, { keepView });
};

// Harita kaydırılıp uzaklaştırıldığında / yakınlaştırıldığında ekranda görünen alandaki sonuçları canlı güncelle
App.onViewportSearch = (bounds) => {
  if (!App.query || App.sheetView !== 'results') return;
  executeSearch(App.query, { keepView: true, bounds });
};

App.openPlace = (id, opts = {}) => {
  App.sheetView = 'place';
  App.focusProduct = opts.product || null; // önceki aramanın ürünü başka dükkana taşınmasın
  if (App.tab !== 'explore') setTab('explore', true);
  renderPlace(id, opts);
};
App.openOffer = (key) => {
  App.sheetView = 'offer';
  const o = S.offers.get(key);
  if (o) App.focusProduct = o.productId;
  if (App.tab !== 'explore') setTab('explore', true);
  renderOffer(key);
};
App.openHelpDetail = openHelpDetail;
App.startNav = (p) => {
  if (App.tab !== 'explore') setTab('explore', true);
  return startNav(p, { productId: App.focusProduct });
};
App.openAR = async (place) => {
  await ensureArAdGate();
  return openAR(place);
};
App.openPaywall = openPaywall;
App.openMerchantPortal = openMerchantPortal;
window.__pakhetOpenPaywall = openPaywall;
App.verdict = verdict;
App.openConfirm = openConfirm;
App.openRate = openRate;
App.reportOffer = reportOffer;
App.reportPlace = reportPlace;
App.markEntrance = markEntrance;
App.addPlace = addPlace;
App.askHelp = (t) => askHelp(t);
App.setTab = (t, silent = false) => setTab(t, silent);
App.syncTab = () => {
  if (switchingTab || pageCount()) return;
  if (App.tab === 'help' || App.tab === 'board' || App.tab === 'profile') {
    App.tab = 'home';
    applyTabVisual('home');
    renderHome();
  }
};
App.refreshTab = () => {
  updateHelpDot();
  refreshHelpUi();
  syncBackgroundNearbyCalls();
  if (App.tab === 'home') renderHome();
};
App.updateMeBtn = updateMeBtn;
App.applyI18nChrome = applyI18nChrome;

function applyI18nChrome() {
  const tabKeys = {
    home: 'tab_home',
    explore: 'tab_map',
    help: 'tab_calls',
    board: 'tab_board',
    profile: 'tab_profile',
  };
  $$('#tabbar button').forEach((b) => {
    const sp = $('span', b);
    const k = tabKeys[b.dataset.tab];
    if (sp && k) sp.textContent = t(k);
  });
  const cityBtn = $('[data-mapstyle="city"]');
  const satBtn = $('[data-mapstyle="satellite"]');
  if (cityBtn) cityBtn.textContent = t('city_view');
  if (satBtn) satBtn.textContent = t('sat_view');
  const qInp = $('#q');
  if (qInp) qInp.placeholder = t('search_ph');
  syncReopenPill();
}

function mapCenter() {
  const c = App.map?.getCenter();
  return c ? [c.lat, c.lng] : S.center;
}

function applyTabVisual(t) {
  $('#app').dataset.tab = t;
  $$('#tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  const hv = $('#homeView');
  if (hv) hv.hidden = t !== 'home';
  syncReopenPill();
  if (t === 'explore') {
    setTimeout(() => App.map?.resize(), 30);
  }
}

let switchingTab = false;
function setTab(t, silent = false) {
  App.tab = t;
  applyTabVisual(t);
  switchingTab = true;
  try {
    closeAllPages();
  } finally {
    switchingTab = false;
  }
  if (silent) return;
  if (t === 'home') {
    setSheet('hidden');
    renderHome();
  } else if (t === 'explore') {
    setHelpMarkers([], () => {});
    setExtraMarkers([]);
    if (App.query) executeSearch(App.query, { keepView: true });
    else setSheet('hidden');
  } else if (t === 'help') openHelpTab();
  else if (t === 'board') openBoard();
  else if (t === 'profile') openProfile();
}

function updateMeBtn() {
  html($('#meBtn'), avatar('me', 'md'));
}

function updateHelpDot() {
  const open = visibleHelp().filter((h) => h.u !== 'me' && h.status === 'open' && !h.answers.some((a) => a.u === 'me'));
  const mineNew = visibleHelp().some((h) => (h.u === 'me' || (h.waiterIds || []).includes('me')) && h.answers.some((a) => a.status === 'pending'));
  $('#helpDot').hidden = !(open.length || mineNew);
}

// Kopyalama/yapıştırma koruması: yalnızca arama alanları (#q, #homeQ) ve çağrı sorma (#ht) alanında izin ver
function installCopyGuard() {
  const allowed = (el) => Boolean(el && el.closest && el.closest('#q, #homeQ, #ht, .allow-copy'));
  document.addEventListener('contextmenu', (e) => {
    if (!allowed(e.target)) e.preventDefault();
  });
  document.addEventListener('copy', (e) => {
    if (!allowed(e.target) && !allowed(document.activeElement)) e.preventDefault();
  });
}

// ---- harita arama kutusu ----
function initSearch() {
  const q = $('#q');
  const sug = $('#suggest');
  $('#searchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    q.blur();
    App.runSearch(q.value);
  });
  q.addEventListener('input', () => {
    const raw = q.value;
    $('#qClear').hidden = !raw;
    if (!raw.trim()) {
      // Arama silindiğinde eski öneri ve eski sonuçlar tamamen temizlenir!
      clearSearchState();
      return;
    }
    const qn = norm(raw);
    if (qn.length < 2) {
      sug.innerHTML = '';
      sug.hidden = true;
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
        `<button data-s="${esc(product.name)}">${ic('search')}<span>${esc(product.name)}</span><small class="${didYouMean ? 'dym-tag' : ''}">${didYouMean ? 'Bunu mu demek istediniz?' : (product.learned ? 'topluluk' : 'ürün')}</small></button>`).join('');
    } else {
      const tax = analyzeItem(raw);
      sug.innerHTML = `<button data-s="${esc(raw.trim())}">${ic('search')}<span>${esc(raw.trim())}</span><small>${esc(tax.domainName)}</small></button>`;
    }
    icons(sug);
    sug.hidden = false;
    $$('[data-s]', sug).forEach((b) => (b.onclick = () => {
      q.blur();
      sug.innerHTML = '';
      sug.hidden = true;
      App.runSearch(b.dataset.s);
    }));
  });
  q.addEventListener('blur', () => setTimeout(() => { sug.hidden = true; }, 200));
  $('#qClear').onclick = () => clearSearchState();
}

const alertedHuntTargets = new Set();
// ---- yüksek doğruluklu GPS, canlı dükkan ve yakın çağrı takibi ----
function initGeo() {
  if (!('geolocation' in navigator)) return toast('Bu cihazda konum servisi yok');
  let first = true;
  navigator.geolocation.watchPosition((p) => {
    S.pos = filterGpsFix(p.coords, Date.now());
    if (App.heading == null && S.pos.heading != null) App.heading = S.pos.heading;
    updateMe();
    if (first) {
      first = false;
      saveSettings({ lastPos: [+S.pos.lat.toFixed(4), +S.pos.lon.toFixed(4)] }).catch(() => {});
      flyTo(S.pos.lat, S.pos.lon, 14.5);
      updateHelpDot();
      syncBackgroundNearbyCalls();
      syncBackgroundNearbyShops();
      syncLiveAround(S.pos.lat, S.pos.lon, { updateArea: true, lang: getLang() }).then((r) => {
        if (r.added > 0) refreshPlaces();
        syncBackgroundNearbyShops();
        if (App.tab === 'home') renderHome();
      });
    }
    navOnPos();
    const visitHit = processDwellFix(S.pos, S.places, {
      enabled: S.settings.bgNotify !== false,
      vaultConsent: Boolean(S.settings.habitVaultConsent),
    });
    if (visitHit) {
      sendWebNotification('Yakınlarda alışveriş yaptın mı?', `${visitHit.place.name} yakınındaydın — ürünü yorumla, puan kazan!`);
      toast(`🛍️ ${visitHit.place.name} yakınındaydın · Yorumla +XP!`, 'xp', 4200);
      if (App.tab === 'home') renderHome();
    }
    checkWebNearbyCalls(S.pos, (h, d, xp) => {
      toast(`🎯 Yakında açık çağrı: ${h.text} (${d} m · +${xp} XP)`, 'xp', 4200);
    });
    // Proaktif Avcı Yönlendirmesi: açık çağrının önerilen aday dükkanlarından birinin 300 m yakınından geçerken bildir
    if (S.settings.nearbyNotify !== false) {
      for (const { help: hh, candidate: cand } of getNearbyHuntTargets(S.pos.lat, S.pos.lon, 300)) {
        const key = `${hh.id}|${cand.place.id}`;
        if (alertedHuntTargets.has(key)) continue;
        alertedHuntTargets.add(key);
        const bi = bountyInfo(hh);
        const distM = Math.round(cand.dHunter);
        const msg = `${distM} m ilerideki ${cand.place.name} dükkanında ${bi.waiters} kişinin aradığı "${hh.text}" olabilir (+${bi.xp} XP)`;
        sendWebNotification('🎯 Av Hedefi Çok Yakınında!', msg);
        toast(`🎯 ${msg}`, 'xp', 5200);
        break;
      }
    }
  }, (err) => {
    if (first) toast(err.code === 1 ? 'Konum izni verilmedi. Ayarlardan dilediğin zaman açabilirsin.' : 'Konum bekleniyor…', '', 3800);
  }, { enableHighAccuracy: true, maximumAge: 1500, timeout: 20000 });
}

// ---- karşılama & KVKK onayı ----
function onboarding() {
  if (S.settings.onboarded) return;
  const pg = openPage('Hoş geldin', `<div class="onb">
    <img class="onb-masc" src="./icons/mascot-pakhet.png" alt="Pakhet" />
    <h2>Pakhet</h2>
    <p>Keskin gözlü şehir avcısı! Dükkanı değil, <b>ürünü</b> ara; çevrende nerede olduğunu gör.</p></div>
    <div class="onb-step"><span class="n">1</span><div><b>Ürünü ara, haritada süz</b><span>Lahmacun, cıvata, deodorant… Kullanıcıların gördüğü yerler önce gelir, altında tahminler yer alır.</span></div></div>
    <div class="onb-step"><span class="n">2</span><div><b>Var mı, yok mu? Tek dokunuş</b><span>Gittiğin dükkanda “Var” ya da “Yok” de; tahmin gerçek bilgiye dönüşsün, sen XP kazan.</span></div></div>
    <div class="onb-step"><span class="n">3</span><div><b>Bulamadığını sor, av başlat</b><span>Aynı ürünü arayanlar birikir, bulan avcının ödülü katlanır.</span></div></div>
    <div class="field" style="margin-top:14px">
      <label>Pakhet’i nasıl kullanacaksın?</label>
      <div class="role-grid">
        <button type="button" class="role-card on" data-rolepick="explorer">
          <span class="rc-ico">🧭</span>
          <b>Kaşif (Bireysel)</b>
          <small>Ürün & lezzet bul, çağrı aç, puanla</small>
        </button>
        <button type="button" class="role-card" data-rolepick="merchant">
          <span class="rc-ico">🏪</span>
          <b>Esnaf / İşletme</b>
          <small>Dükkanını kaydettir, canlı stok yönet, reklamsız kullan</small>
        </button>
      </div>
    </div>
    <div class="field" style="margin-top:12px"><label>Sana ne diyelim?</label><input id="onbNick" maxlength="24" placeholder="İsim, mahlas veya işletme adı"></div>
    <label class="kvkk-check">
      <input type="checkbox" id="kvkkOk" />
      <span><button type="button" class="link-btn" id="onbKvkkRead" style="padding:0;font-size:13.5px">KVKK Aydınlatma Metni</button>’ni okudum; <a class="link-btn" href="${APP_META.privacyUrl}" target="_blank" rel="noopener" style="padding:0;font-size:13.5px">${esc(t('privacy_policy'))}</a> ve <a class="link-btn" href="${APP_META.eulaUrl}" target="_blank" rel="noopener" style="padding:0;font-size:13.5px">EULA</a> koşullarını kabul ediyorum.</span>
    </label>
    <label class="kvkk-check" style="margin-top:8px">
      <input type="checkbox" id="vaultOptIn" />
      <span><b>(İsteğe bağlı Açık Rıza)</b> Alışveriş hatırlatmalarını kişiselleştirmek için ziyaret özetlerimin cihazımda AES-256-GCM şifreli saklanmasını onaylıyorum.</span>
    </label>
    <div class="err" id="onbErr" hidden></div>
    <button class="btn primary block" id="onbGo" style="margin-top:14px">İzinleri Aç ve Ava Başla</button>`);
  let chosenRole = 'explorer';
  $$('[data-rolepick]', pg).forEach((b) => (b.onclick = () => {
    chosenRole = b.dataset.rolepick;
    $$('[data-rolepick]', pg).forEach((x) => x.classList.toggle('on', x === b));
    $('#onbGo', pg).textContent = chosenRole === 'merchant' ? 'İzinleri Aç ve İşletmeni Kaydettir' : 'İzinleri Aç ve Ava Başla';
  }));
  $('#onbKvkkRead', pg).onclick = (e) => { e.preventDefault(); openKvkkModal(); };
  $('#onbGo', pg).onclick = async () => {
    if (!$('#kvkkOk', pg).checked) {
      $('#onbErr', pg).hidden = false;
      $('#onbErr', pg).textContent = 'Devam etmek için metinleri okuduğunu ve koşulları kabul ettiğini işaretle.';
      $('#onbErr', pg).scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    await saveMe({ nick: $('#onbNick', pg).value.trim() || (chosenRole === 'merchant' ? 'Esnaf' : 'Kaşif') });
    await saveSettings({
      onboarded: true,
      kvkkAccepted: true,
      kvkkAt: Date.now(),
      accountRole: chosenRole,
      habitVaultConsent: Boolean($('#vaultOptIn', pg)?.checked),
    });
    updateMeBtn();
    requestAppPermission('all').catch(() => {});
    startCompass(true);
    goBack();
    renderHome();
    if (chosenRole === 'merchant') {
      setTimeout(() => openMerchantPortal(), 260);
    }
  };
}

// Android bildirimlerinden geri dönüş kancaları
window.__pakhetOnArrive = (placeId) => {
  triggerArrivalForPlace(placeId);
};
window.__pakhetOnOpenHelp = (helpId) => {
  if (!S.help.has(helpId)) return;
  setTab('help', true);
  openHelpDetail(helpId);
};
window.__pakhetOnVisitReview = (placeId) => {
  openVisitReview(placeId, { fromNotification: true });
};
window.__lazimOnArrive = window.__pakhetOnArrive;
window.__lazimOnOpenHelp = window.__pakhetOnOpenHelp;

// ---- açılış ----
async function boot() {
  installCrashShield(() => App.tab);
  installCopyGuard();
  try {
    await loadData();
  } catch (e) {
    console.warn('Türkiye veri dizini alınamadı, canlı harita kullanılacak', e);
  }
  await init();
  await loadRecentVisits();
  setLang(S.settings.lang || 'auto');
  applyI18nChrome();
  const start = S.settings.lastPos || S.center;
  S.center = start;
  try {
    await Promise.race([syncLiveAround(start[0], start[1], { radiusM: 2500, lang: getLang() }), new Promise((r) => setTimeout(r, 3500))]);
  } catch { /* ağ yoksa harita yine açılır */ }
  initMap();
  initSheet();
  initSearch();
  icons();
  updateMeBtn();
  applyTabVisual('home');
  renderHome();
  initGeo();
  startCompass(false);
  onOrient(() => {
    if (!App.navActive) updateMe();
  });
  $$('#tabbar button').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
  const mapStyleBtn = $('#fabMapStyle');
  if (mapStyleBtn) mapStyleBtn.onclick = () => toggleMapStyleMode();
  $('#mapGuideBtn').onclick = () => openHowToGuide();
  $('#meBtn').onclick = () => setTab('profile');
  const zIn = $('#fabZoomIn');
  const zOut = $('#fabZoomOut');
  const fitBtn = $('#fabFit');
  if (zIn) zIn.onclick = () => zoomIn();
  if (zOut) zOut.onclick = () => zoomOut();
  if (fitBtn) fitBtn.onclick = () => fitToResults();
  $('#fabLocate').onclick = () => {
    startCompass(true);
    if (S.pos) {
      flyTo(S.pos.lat, S.pos.lon, 15.5);
      syncLiveAround(S.pos.lat, S.pos.lon, { updateArea: true, lang: getLang() }).then((r) => {
        if (r.added > 0) refreshPlaces();
        syncBackgroundNearbyShops();
      });
    } else toast('Konum bekleniyor…');
  };
  $('#fabHelp').onclick = () => askHelp(App.query || '');
  window.addEventListener('popstate', (e) => {
    if (consumePop()) return;
    const st = e.state || {};
    if (App.arOpen && !st.ar) closeAR(true);
    else if (App.navActive && !st.nav && !st.ar) stopNav(false, true);
    syncPages(st.page || 0);
    if (!pageCount() && (App.tab === 'help' || App.tab === 'board' || App.tab === 'profile')) {
      App.tab = 'home';
      applyTabVisual('home');
      renderHome();
    }
  });
  let placesTimer = null;
  onChange(() => {
    updateMeBtn();
    updateHelpDot();
    syncBackgroundNearbyCalls();
    syncBackgroundNearbyShops();
    syncBackgroundCloudWatch();
    if (App.tab === 'home') renderHome();
    clearTimeout(placesTimer);
    placesTimer = setTimeout(refreshPlaces, 400);
  });
  // Uygulama açıkken çevredeki yeni katkı ve çağrılar dakikada bir alınır
  const pull = () => {
    if (document.hidden) return;
    const [la, lo] = S.pos ? [S.pos.lat, S.pos.lon] : S.center;
    refreshCommunity(la, lo, {
      onCallUpdate: ({ help: hh, ev }) => {
        if (ev.type === 'answer') {
          const pl = S.placeById.get(ev.placeId);
          const msg = `${pl ? pl.name : 'Bir dükkanda'} "${hh.text}" için yeni öneri geldi!`;
          sendWebNotification('🎉 Aradığın ürün bulundu!', msg);
          toast(`🎉 ${msg}`, 'xp', 5500);
          refreshHelpUi();
        } else if (ev.type === 'resolve' && ev.ok) {
          sendWebNotification('✅ Çağrı çözüldü!', `"${hh.text}" doğrulandı!`);
          refreshHelpUi();
        }
      },
    }).catch(() => {});
  };
  setInterval(pull, 60000);
  window.addEventListener('online', pull);
  updateHelpDot();
  syncBackgroundNearbyCalls();
  syncBackgroundNearbyShops();
  setTimeout(() => {
    const b = $('#boot');
    if (b) {
      b.classList.add('out');
      setTimeout(() => b.remove(), 550);
    }
  }, 450);
  onboarding();
  syncRemoteMonetizeConfig().catch(() => {});
  syncPlaySubscriptions().catch(() => {});
  syncMerchantApplicationStatus().catch(() => {});
  setTimeout(() => checkAppUpdate(App, pageCount), 3500);
  if ('serviceWorker' in navigator) {
    if (location.hostname === 'appassets.pakhet.local') {
      // APK içindeki yerel dosyalarda Service Worker gerekmez; eski (v3.4.x lazim-v2) önbelleği temizle
      navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {});
      if (typeof caches !== 'undefined') caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {});
    } else if (location.protocol === 'https:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }
  window.__pakhet = { S, App };
}

boot();

export { myProgress, refreshPlaces, openHelpDetail, stopNav };
