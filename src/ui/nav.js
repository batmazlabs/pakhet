// Harici Harita Yol Tarifi + Arka Plan Varış Algılama & AR Dönüş Akışı
// Kullanıcının tercih ettiği harita uygulamasını (Google Haritalar, Yandex vb.) açar;
// arka planda konumu izleyip varınca bildirimle Pakhet'e ve AR ekranına geri döndürür.
import { App } from '../app.js';
import { S, productOf } from '../lib/state.js';
import { catInfo } from '../data/catalog.js';
import { distance } from '../lib/geo.js';
import { shouldTriggerArrival } from '../lib/contextGuard.js';
import { esc, fmtDist } from '../lib/text.js';
import { $, ic, toast, icons } from './dom.js';
import { showSheet } from './sheet.js';
import { placeLabel } from './views.js';
import {
  launchExternalNav,
  stopNativeNavTracking,
  sendWebNotification,
  getPermissionsStatus,
  requestBatteryUnrestricted,
} from '../lib/nativeBridge.js';

const ARRIVE_RADIUS_M = 65;
let N = null; // aktif yolculuk takibi

export async function startNav(place, { productId = null } = {}) {
  if (!place) return;
  const ent = S.entrances.get(place.id);
  const target = ent ? [ent.lat, ent.lon] : [place.lat, place.lon];
  const label = placeLabel(place);

  N = {
    place,
    target,
    startPos: S.pos ? { lat: S.pos.lat, lon: S.pos.lon } : null,
    productId: productId || App.focusProduct || null,
    startedAt: Date.now(),
    arrived: false,
  };
  App.navActive = true;

  // Kullanıcının harita uygulamasını aç + Android arka plan varış takibini başlat
  launchExternalNav(target[0], target[1], label, place.id);
  toast('Harita uygulaman açılıyor · Varınca bildirimle Pakhet’e döneceksin', '', 3400);
  renderTrackingBar();
}

function renderTrackingBar() {
  const ui = $('#navui');
  if (!N || !ui) return;
  ui.hidden = false;
  const c = catInfo(N.place.cat);
  const d = S.pos ? distance(S.pos.lat, S.pos.lon, N.target[0], N.target[1]) : null;
  const perms = getPermissionsStatus();
  const needBattery = perms.native && perms.batteryUnrestricted === false;
  ui.innerHTML = `<div class="nav-track-card">
    <div class="nt-top">
      <span class="nt-ico">${c.icon}</span>
      <div class="nt-info">
        <small>Yolculuk takibi aktif · Varınca bildirim gelir</small>
        <b>${esc(placeLabel(N.place))}</b>
        <span>${d != null ? `Hedefe ${fmtDist(d)}` : 'Konum izleniyor'}${N.productId ? ` · ${esc(productOf(N.productId).name)}` : ''}</span>
      </div>
      <button class="icon-btn" id="ntClose" aria-label="Kapat">${ic('x')}</button>
    </div>
    ${needBattery ? `<button type="button" class="nt-bat-warn" id="ntBatBtn">${ic('battery-charging')} Arka plan bildirimi kesilmesin diye pil kısıtlamasını kaldır</button>` : ''}
    <div class="nt-acts">
      <button class="btn small primary" id="ntReopen">${ic('external-link')} Haritaya dön</button>
      <button class="btn small" id="ntAr">${ic('scan-eye')} AR ile bul</button>
      <button class="btn small ghost" id="ntArrived">${ic('check')} Vardım</button>
    </div>
  </div>`;
  icons(ui);
  $('#ntClose', ui).onclick = () => stopNav(true);
  $('#ntReopen', ui).onclick = () => launchExternalNav(N.target[0], N.target[1], placeLabel(N.place), N.place.id);
  $('#ntAr', ui).onclick = () => App.openAR(N.place);
  $('#ntArrived', ui).onclick = () => arrive();
  const batBtn = $('#ntBatBtn', ui);
  if (batBtn) batBtn.onclick = () => {
    requestBatteryUnrestricted();
    batBtn.remove();
  };
}

export function navOnPos() {
  if (!N || !S.pos || N.arrived) return;
  const d = distance(S.pos.lat, S.pos.lon, N.target[0], N.target[1]);
  const span = $('#navui .nt-info span');
  if (span) {
    span.textContent = `Hedefe ${fmtDist(d)}${N.productId ? ` · ${productOf(N.productId).name}` : ''}`;
  }
  if (shouldTriggerArrival({ startPos: N.startPos, curPos: S.pos, target: N.target, radiusM: ARRIVE_RADIUS_M })) {
    N.arrived = true;
    sendWebNotification('Gideceğin yere yakınsın!', `${placeLabel(N.place)} hemen yakınında. AR kullanmak için Pakhet'e gir.`);
    arrive();
  }
}

/** Android bildirimine tıklanınca doğrudan hedef için varış/AR ekranını açar */
export function triggerArrivalForPlace(placeId) {
  const place = (N && N.place?.id === placeId ? N.place : null) || S.placeById.get(placeId);
  if (!place) return;
  const pid = N?.productId || App.focusProduct || null;
  N = { place, target: [place.lat, place.lon], productId: pid, arrived: true };
  arrive();
}

function arrive() {
  if (!N) return;
  const place = N.place;
  const pid = N.productId;
  const pr = pid ? productOf(pid) : null;
  stopNav(true);
  App.setTab?.('explore', true);
  const body = showSheet(`<div class="empty" style="padding-top:6px"><div class="big">🎯</div><h2 style="margin:6px 0">Gideceğin yere yakınsın!</h2>
    <div>${catInfo(place.cat).icon} <b>${esc(placeLabel(place))}</b></div>
    <div class="muted" style="margin-top:6px">Kapıyı göremiyor musun? Hemen AR ile dükkanı bul.</div></div>
    <div style="display:grid;gap:10px">
      <button class="btn primary block" data-ar>${ic('scan-eye')} AR ile dükkanı göster</button>
      <button class="btn block" style="background:var(--ok);color:#fff;border:0" data-found>${ic('check')} ${pr ? `${esc(pr.name)} burada var · Stok gir` : 'Ürünü gördüm · Stok gir'}</button>
      <button class="btn block" data-rate>${ic('star')} Puan ver</button>
      <button class="btn ghost block" data-nf>Bulamadım</button></div>`, 'half');
  $('[data-ar]', body).onclick = () => App.openAR(place);
  $('[data-found]', body).onclick = () => App.openConfirm(place.id, pid);
  $('[data-rate]', body).onclick = () => App.openRate(place.id, pid);
  $('[data-nf]', body).onclick = () => {
    if (pid && S.offers.has(`${place.id}|${pid}`)) App.reportOffer(`${place.id}|${pid}`);
    else App.askHelp(pr ? pr.name : '');
  };
}

export function stopNav(silent = false) {
  stopNativeNavTracking();
  N = null;
  App.navActive = false;
  const ui = $('#navui');
  if (ui) {
    ui.hidden = true;
    ui.innerHTML = '';
  }
  if (!silent && App.selectedPlace) App.openPlace(App.selectedPlace.id);
}

export const navState = () => N;
