// Uygulama içi yol tarifi: rota, dönüşler, Türkçe sesli yönlendirme, rotadan çıkınca yeniden hesaplama.
// Başka harita uygulamasına gidilmez. Toplu taşıma gerekiyorsa hedef Vibilia'ya gönderilir.
import { App } from '../app.js';
import { S, saveSettings, productOf } from '../lib/state.js';
import { catInfo } from '../data/catalog.js';
import { distance } from '../lib/geo.js';
import { fetchRoute, progress, instruction, etaMin, spoken } from '../lib/route.js';
import { esc, fmtDist } from '../lib/text.js';
import { $, ic, toast, icons, expectPop } from './dom.js';
import { setRoute, fitTo } from './map.js';
import { showSheet, setSheet } from './sheet.js';
import { placeLabel } from './views.js';
import { startNativeNavTracking, stopNativeNavTracking, speakTr, stopSpeaking, keepScreenOn, openVibilia } from '../lib/nativeBridge.js';

export const AR_WALK_M = 1500; // bu mesafeye kadar AR ile yürüyüş yönlendirmesi
let N = null;
let mapOff = null;

export const navState = () => N;

function say(text) {
  if (S.settings.voice) speakTr(text);
}

export async function startNav(place, { productId = null, mode = null } = {}) {
  if (!place) return false;
  if (!S.pos) {
    toast('Konumun alınamadı. Konum iznini açıp tekrar dene.', '', 3600);
    return false;
  }
  if (N) stopNav(true);
  const ent = S.entrances.get(place.id);
  const target = ent ? [ent.lat, ent.lon] : [place.lat, place.lon];
  const d = distance(S.pos.lat, S.pos.lon, target[0], target[1]);
  N = {
    place, target, productId: productId || App.focusProduct || null,
    mode: mode || (d <= 1800 ? 'foot' : S.settings.mode === 'foot' && d <= 4000 ? 'foot' : 'car'),
    off: 0, lastRoute: 0, said: new Set(), following: true, view: null,
  };
  App.navActive = true;
  if (!App.navEntry) {
    history.pushState({ nav: 1, page: history.state?.page || 0 }, '');
    App.navEntry = true;
  }
  $('#app').classList.add('navigating');
  setSheet('hidden');
  bindMap();
  keepScreenOn(true);
  startNativeNavTracking(target[0], target[1], placeLabel(place), place.id);
  setTimeout(() => App.map?.resize(), 40);
  draw({ loading: true });
  return computeRoute(true);
}

async function computeRoute(first = false) {
  const me = N;
  if (!me) return false;
  me.lastRoute = Date.now();
  try {
    const route = await fetchRoute([S.pos.lat, S.pos.lon], me.target, me.mode);
    if (N !== me) return false;
    me.route = route;
    me.said.clear();
    setRoute(route.coords);
    if (me.following) follow(true);
    if (first) say(`${placeLabel(me.place)} için yol tarifi başladı`);
    update();
    return true;
  } catch (e) {
    if (N !== me) return false;
    console.warn('Rota alınamadı', e?.message || e);
    if (me.route) toast('Rota yenilenemedi, eski rotayla devam ediliyor');
    else draw({ error: true });
    return Boolean(me.route);
  }
}

function bindMap() {
  mapOff?.();
  const map = App.map;
  if (!map) return;
  const onUser = (e) => {
    if (!e?.originalEvent || !N?.following) return;
    N.following = false;
    map.stop();
    $('#navRecenter')?.removeAttribute('hidden');
  };
  const evs = ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'];
  for (const ev of evs) map.on(ev, onUser);
  mapOff = () => {
    for (const ev of evs) map.off(ev, onUser);
    mapOff = null;
  };
}

function follow(first) {
  if (!N?.following || !S.pos || !App.map) return;
  const o = { center: [S.pos.lon, S.pos.lat], duration: first ? 800 : 500, padding: { top: 150, bottom: 200, left: 0, right: 0 } };
  if (first) Object.assign(o, { zoom: N.mode === 'car' ? 16.4 : 17.4, pitch: 48 });
  const h = N.mode === 'car' && S.pos.speed > 2 && S.pos.heading != null ? S.pos.heading : App.heading;
  if (h != null) o.bearing = h;
  App.map.easeTo(o);
}

export function navOnPos() {
  if (!N?.route) return;
  update();
  if (N) follow(false);
}

function update() {
  const p = S.pos;
  const pr = progress(N.route, p.lat, p.lon);
  N.prog = pr;
  // Rotadan çıkış: üst üste iki ölçümde uzaksa yeniden hesapla
  const lim = (N.mode === 'car' ? 55 : 30) + Math.min(35, p.acc || 0);
  if (pr.off > lim) {
    N.off++;
    if (N.off >= 2 && Date.now() - N.lastRoute > 10000) {
      N.off = 0;
      toast('Rota yeniden hesaplanıyor…');
      say('Rota yeniden hesaplanıyor');
      computeRoute();
      return;
    }
  } else N.off = 0;

  const air = distance(p.lat, p.lon, N.target[0], N.target[1]);
  if (air < 22 || (pr.remaining < 15 && air < 60)) return arrive();

  const ins = instruction(pr.next);
  for (const th of N.mode === 'car' ? [300, 70] : [50, 14]) {
    const k = `${pr.next.idx}_${th}`;
    if (pr.toNext <= th && !N.said.has(k)) {
      const old = (N.mode === 'car' ? [300, 70] : [50, 14]).filter((x) => x > th).map((x) => `${pr.next.idx}_${x}`);
      N.said.add(k);
      for (const o of old) N.said.add(o);
      say(spoken(ins, pr.toNext));
      break;
    }
  }
  N.view = { ins, toNext: pr.toNext, remaining: pr.remaining, eta: etaMin(pr.remaining, N.mode, N.route) };
  draw(N.view);
}

const clock = (min) => new Date(Date.now() + min * 60000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

/** İlk çizimden sonra yalnızca metinler güncellenir; düğmeler titremez, dokunma kaybolmaz. */
function draw({ loading, error, ins, toNext, remaining, eta } = {}) {
  const ui = $('#navui');
  if (!ui || !N) return;
  const key = `${N.place.id}|${N.mode}|${S.settings.voice}|${loading ? 'l' : error ? 'e' : 'ok'}`;
  if (ui.dataset.key !== key || ui.hidden) {
    ui.dataset.key = key;
    ui.hidden = false;
    const air = distance(S.pos.lat, S.pos.lon, N.target[0], N.target[1]);
    const top = loading ? `<div class="nav-top"><div class="nt-arr">${ic('route')}</div><div><div class="d">Rota hesaplanıyor…</div></div></div>`
      : error ? `<div class="nav-top err"><div class="nt-arr">${ic('info')}</div><div style="flex:1"><div class="d sm">Rota alınamadı</div><div class="i">İnternet bağlantını kontrol et.</div></div><button class="btn small" data-retry>Tekrar dene</button></div>`
        : '<div class="nav-top"><div class="nt-arr" id="nvArr"></div><div style="min-width:0"><div class="d" id="nvD"></div><div class="i" id="nvI"></div></div></div>';
    ui.innerHTML = `${top}
      <div class="nav-float">
        <button class="nav-pill need" id="navRecenter" ${N.following ? 'hidden' : ''}>${ic('locate-fixed')} Ortala</button>
        <button class="nav-pill" id="navOverview">${ic('route')} Tüm rota</button>
      </div>
      <div class="nav-bottom">
        <div class="nb-line"><b id="nvE">${loading ? '…' : ''}</b><span id="nvR"></span>
          <div class="modes"><button data-m="foot" class="${N.mode === 'foot' ? 'on' : ''}">${ic('footprints')} Yürü</button><button data-m="car" class="${N.mode === 'car' ? 'on' : ''}">${ic('car')} Araç</button></div></div>
        <div class="nb-dest">${catInfo(N.place.cat).icon} <b>${esc(placeLabel(N.place))}</b>${N.productId ? ` · ${esc(productOf(N.productId).name)}` : ''}</div>
        <div class="nb-acts">
          ${air <= AR_WALK_M && N.mode === 'foot' ? `<button class="btn primary" data-ar>${ic('scan-eye')} AR ile yürü</button>` : `<button class="btn" data-vib>${ic('bus')} Toplu taşıma (Vibilia)</button>`}
          <button class="btn icon" data-voice aria-label="Sesli yönlendirme">${ic(S.settings.voice ? 'volume-2' : 'volume-x')}</button>
          <button class="btn dark" data-stop>Bitir</button></div>
      </div>`;
    icons(ui);
    $('#navRecenter', ui).onclick = () => { N.following = true; $('#navRecenter').hidden = true; follow(true); };
    $('#navOverview', ui).onclick = overview;
    ui.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => {
      if (N.mode === b.dataset.m) return;
      N.mode = b.dataset.m;
      N.route = null;
      N.following = true;
      saveSettings({ mode: N.mode });
      draw({ loading: true });
      computeRoute();
    }));
    const on = (s, f) => { const b = ui.querySelector(s); if (b) b.onclick = f; };
    on('[data-ar]', () => App.openAR(N.place));
    on('[data-vib]', () => { openVibilia(N.target[0], N.target[1], placeLabel(N.place)); });
    on('[data-retry]', () => { draw({ loading: true }); computeRoute(true); });
    on('[data-stop]', () => stopNav());
    on('[data-voice]', async () => {
      await saveSettings({ voice: !S.settings.voice });
      if (!S.settings.voice) stopSpeaking();
      else say('Sesli yönlendirme açık');
      draw(N?.view || { loading, error });
    });
  }
  if (ins) {
    const arr = $('#nvArr', ui);
    if (arr.dataset.i !== ins.icon) {
      arr.dataset.i = ins.icon;
      arr.innerHTML = ic(ins.icon);
      icons(arr);
    }
    $('#nvD', ui).textContent = fmtDist(toNext);
    $('#nvI', ui).textContent = ins.street && ins.type !== 'arrive' ? `${ins.text} · ${ins.street}` : ins.text;
    $('#nvE', ui).textContent = `${eta} dk`;
    $('#nvR', ui).textContent = `${fmtDist(remaining)} · ${clock(eta)} varış`;
  }
}

function overview() {
  if (!N?.route) return;
  N.following = false;
  $('#navRecenter').hidden = false;
  App.map?.easeTo({ pitch: 0, bearing: 0, duration: 200 });
  setTimeout(() => fitTo([...N.route.coords.map((c) => [c[1], c[0]]), [S.pos.lat, S.pos.lon]], { top: 140, bottom: 220, left: 40, right: 40 }), 220);
}

/** Android bildirimine dokununca hedef için varış ekranını açar */
export function triggerArrivalForPlace(placeId) {
  const place = (N?.place?.id === placeId ? N.place : null) || S.placeById.get(placeId);
  if (!place) return;
  if (!N) N = { place, target: [place.lat, place.lon], productId: App.focusProduct || null };
  arrive();
}

function arrive() {
  const { place, productId: pid } = N;
  const pr = pid ? productOf(pid) : null;
  say(`${placeLabel(place)} hedefine vardın`);
  const inAR = App.arOpen;
  stopNav(true);
  if (inAR) {
    App.onArArrive?.();
    return;
  }
  App.setTab?.('explore', true);
  const body = showSheet(`<div class="empty" style="padding-top:6px"><div class="big">🎯</div><h2 style="margin:6px 0">Vardın!</h2>
    <div>${catInfo(place.cat).icon} <b>${esc(placeLabel(place))}</b></div>
    <div class="muted" style="margin-top:6px">${pr ? `${esc(pr.name)} orada mıydı? Tek dokunuşla bildir.` : 'Aradığını buldun mu?'}</div></div>
    <div style="display:grid;gap:10px">
      ${pr ? `<div class="vy-pair"><button class="btn vy yes" data-yes>${ic('check')} Var</button><button class="btn vy no" data-no>${ic('x')} Yok</button></div>` : `<button class="btn primary block" data-found>${ic('plus')} Gördüğüm ürünü ekle</button>`}
      <button class="btn block" data-ar>${ic('scan-eye')} Dükkanı göremiyorum, AR'da göster</button>
      <button class="btn ghost block" data-open>Dükkan kartını aç</button></div>`, 'half');
  const on = (s, f) => { const b = $(s, body); if (b) b.onclick = f; };
  on('[data-yes]', () => App.verdict(place.id, pid, true));
  on('[data-no]', () => App.verdict(place.id, pid, false));
  on('[data-found]', () => App.openConfirm(place.id, null));
  on('[data-ar]', () => App.openAR(place));
  on('[data-open]', () => App.openPlace(place.id, { product: pid }));
}

/** @param fromPop geri tuşuyla geldiyse geçmiş kaydı zaten düşmüştür */
export function stopNav(silent = false, fromPop = false) {
  stopNativeNavTracking();
  if (!silent) stopSpeaking();
  keepScreenOn(false);
  mapOff?.();
  const place = N?.place;
  const product = N?.productId || null;
  N = null;
  App.navActive = false;
  setRoute(null);
  const ui = $('#navui');
  ui.hidden = true;
  ui.innerHTML = '';
  ui.dataset.key = '';
  $('#app').classList.remove('navigating');
  setTimeout(() => App.map?.resize(), 40);
  App.map?.easeTo({ pitch: 0, bearing: 0, duration: 400, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
  if (fromPop) App.navEntry = false;
  else if (App.navEntry && !App.arOpen) {
    App.navEntry = false;
    expectPop();
    history.back();
  }
  if (!silent && place) App.openPlace(place.id, { product });
}
