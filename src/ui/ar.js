// AR ekranı: kamera + GPS + pusula.
// - Yürüme mesafesinde: zeminde rota okları, sıradaki dönüş, mesafe ve ses (yürüyüş yönlendirmesi)
// - Hedefe yaklaşınca veya rota yokken: dükkanın üstünde pin
// Pusula sapması "Hizala" ile düzeltilir; pusulasız cihazda ekran sürüklenerek yön çevrilir.
import { App } from '../app.js';
import { S, productOf } from '../lib/state.js';
import { catInfo } from '../data/catalog.js';
import { distance, bearing, angleDiff } from '../lib/geo.js';
import { pathAhead } from '../lib/route.js';
import { esc, fmtDist } from '../lib/text.js';
import { $, ic, icons, toast, expectPop } from './dom.js';
import { startCompass, gpsQuality } from './sensors.js';
import { navState, startNav, AR_WALK_M } from './nav.js';
import { placeLabel } from './views.js';

let stream = null;
let raf = 0;
let offset = 0;
let aligning = false;
let arAbort = null;
const D2R = Math.PI / 180;
const CAM_H = 1.45; // telefonun yerden yüksekliği (m)

const DIRS = ['kuzey', 'kuzeydoğu', 'doğu', 'güneydoğu', 'güney', 'güneybatı', 'batı', 'kuzeybatı'];
const cardinal = (deg) => DIRS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/** Zemindeki bir noktanın ekran konumu. rel: bakış yönünden açı farkı, d: metre */
export function projectGround(rel, d, cam) {
  const fwd = d * Math.cos(rel * D2R);
  if (fwd < 0.8) return null;
  const side = d * Math.sin(rel * D2R);
  return { x: cam.W / 2 + (side / fwd) * cam.f, y: cam.horizonY + (CAM_H / fwd) * cam.f, s: cam.f / fwd };
}

function drawPath(ctx, nav, cam, t) {
  const pts = pathAhead(nav.route, nav.prog, 70, 3.2);
  const [olat, olon] = nav.prog.snap; // GPS yan kayması okları yoldan çıkarmasın diye rota üstündeki nokta
  const P = [];
  for (const p of pts) {
    const d = distance(olat, olon, p.lat, p.lon);
    const q = projectGround(angleDiff(bearing(olat, olon, p.lat, p.lon), cam.heading), d, cam);
    if (q && Math.abs(q.x - cam.W / 2) < cam.W * 2) P.push({ ...q, d, turn: angleDiff(p.brg, cam.heading), along: p.along });
    else if (P.length) break;
  }
  if (!P.length) return 0;
  // şerit
  ctx.beginPath();
  P.forEach((q, i) => { const w = q.s * 0.42; if (i) ctx.lineTo(q.x - w, q.y); else ctx.moveTo(q.x - w, q.y); });
  for (let i = P.length - 1; i >= 0; i--) ctx.lineTo(P[i].x + P[i].s * 0.42, P[i].y);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, P[0].y, 0, P[P.length - 1].y);
  g.addColorStop(0, 'rgba(213,159,15,.62)');
  g.addColorStop(1, 'rgba(213,159,15,.08)');
  ctx.fillStyle = g;
  ctx.fill();
  // oklar (yürüyüş yönüne akar)
  const phase = (t / 900) % 1;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i];
    const b = P[i + 1];
    const x = a.x + (b.x - a.x) * phase;
    const y = a.y + (b.y - a.y) * phase;
    const s = Math.min(150, (a.s + (b.s - a.s) * phase) * 0.36);
    if (s < 3 || y > cam.H + 60) continue;
    const ang = Math.atan2(b.x - a.x, a.y - b.y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.scale(1, 0.62);
    ctx.globalAlpha = Math.max(0.15, 1 - a.along / 70);
    ctx.beginPath();
    ctx.moveTo(-s, s * 0.5);
    ctx.lineTo(0, -s * 0.5);
    ctx.lineTo(s, s * 0.5);
    ctx.lineWidth = Math.max(2, s * 0.42);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#A31621';
    ctx.stroke();
    ctx.lineWidth = Math.max(1, s * 0.2);
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.restore();
  }
  return P.length;
}

export async function openAR(place) {
  if (!place) return;
  // Yürüme mesafesindeyse ve rota yoksa önce yürüyüş rotası kurulur
  const cur = navState();
  const air = S.pos ? distance(S.pos.lat, S.pos.lon, place.lat, place.lon) : null;
  if (air != null && air > 35 && air <= AR_WALK_M && !(cur?.place.id === place.id && cur.mode === 'foot')) {
    if (App.tab !== 'explore') App.setTab('explore', true);
    startNav(place, { productId: App.focusProduct, mode: 'foot' });
  }

  arAbort?.abort();
  arAbort = new AbortController();
  const sig = arAbort.signal;
  const ui = $('#arui');
  ui.hidden = false;
  const c = catInfo(place.cat);
  const ent = S.entrances.get(place.id);
  const target = ent ? [ent.lat, ent.lon] : [place.lat, place.lon];
  const pid = navState()?.productId || App.focusProduct || null;
  ui.innerHTML = `<video playsinline muted autoplay></video>
    <canvas class="ar-canvas" id="arCv"></canvas>
    <div class="ar-layer">
      <div class="ar-pin" id="arPin"><div class="card"><b>${c.icon} ${esc(placeLabel(place))}</b><span id="arDist"></span></div><div class="head"><i>${c.icon}</i></div><div class="stem"></div></div>
      <div class="ar-edge" id="arEdge" hidden></div>
    </div>
    <div class="ar-top">
      <div class="ar-turn" id="arTurn" hidden><div class="nt-arr" id="arArr"></div><div style="min-width:0"><b id="arTd"></b><span id="arTi"></span></div></div>
      <div class="ar-info" id="arInfo"><b>${esc(placeLabel(place))}</b><br><span id="arStat">Kamera ve GPS hazırlanıyor…</span></div>
      <button class="ar-btn" id="arClose" aria-label="Kapat">${ic('x')}</button>
    </div>
    <div class="ar-bottom">
      <div class="ar-hint" id="arHint">Telefonu dik tut. Yürürken ekrana değil, yola bak.</div>
      <div style="display:flex;gap:8px" id="arActs">
        <button class="btn block ar-ghost" id="arAlign">${ic('crosshair')} Hizala</button>
        <button class="btn primary block" id="arFound">${ic('check')} Buldum</button>
      </div>
    </div>`;
  icons(ui);
  const video = ui.querySelector('video');
  const cv = $('#arCv');
  const ctx = cv.getContext('2d');
  const setActs = () => {
    const pr = pid ? productOf(pid) : null;
    $('#arActs').innerHTML = pr
      ? `<button class="btn vy yes" data-y>${ic('check')} ${esc(pr.name)} var</button><button class="btn vy no" data-n>${ic('x')} Yok</button>`
      : `<button class="btn primary block" data-add>${ic('plus')} Gördüğüm ürünü ekle</button>`;
    icons($('#arActs'));
    const on = (s, f) => { const b = $(s, ui); if (b) b.onclick = () => { closeAR(); setTimeout(f, 120); }; };
    on('[data-y]', () => App.verdict(place.id, pid, true));
    on('[data-n]', () => App.verdict(place.id, pid, false));
    on('[data-add]', () => App.openConfirm(place.id, null));
  };
  let arrived = false;
  App.onArArrive = () => {
    arrived = true;
    $('#arHint').textContent = `Vardın! ${placeLabel(place)} hemen önünde.`;
    setActs();
  };
  $('#arClose').onclick = () => closeAR();
  $('#arFound').onclick = () => setActs();
  $('#arAlign').onclick = () => {
    aligning = true;
    $('#arHint').textContent = navState()?.route ? 'Ekranda yürüyeceğin sokağın ilerisine dokun; oklar oraya döner.' : 'Ekranda dükkanın tabelasına dokun; pin oraya kilitlenir.';
  };

  let manual = null; // pusulasız cihazda elle yön
  let dragX = null;
  const opt = { signal: sig };
  ui.addEventListener('click', (e) => { if (aligning && !e.target.closest('button')) alignAt(e.clientX); }, opt);
  ui.addEventListener('pointerdown', (e) => { if (!aligning && !e.target.closest('button') && App.heading == null && manual != null) dragX = e.clientX; }, opt);
  ui.addEventListener('pointermove', (e) => {
    if (dragX == null) return;
    manual = (manual - (e.clientX - dragX) * 0.35 + 360) % 360;
    dragX = e.clientX;
  }, opt);
  for (const ev of ['pointerup', 'pointercancel']) ui.addEventListener(ev, () => (dragX = null), opt);

  history.pushState({ ar: 1, nav: App.navEntry ? 1 : 0, page: history.state?.page || 0 }, '');
  App.arOpen = true;

  const okCompass = await startCompass(true);
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    if (!App.arOpen) return stream.getTracks().forEach((x) => x.stop());
    video.srcObject = stream;
    await video.play().catch(() => {});
  } catch {
    if (!App.arOpen) return;
    ui.classList.add('nocam');
    toast('Kamera açılamadı; yönlendirme yine de çalışır', '', 3200);
  }
  if (!okCompass) toast('Pusula izni verilmedi');

  const pin = $('#arPin');
  const edge = $('#arEdge');
  const openedAt = performance.now();
  let lastTxt = 0;
  let sm = null;
  let turnIcon = '';

  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const W = window.innerWidth;
    const H = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!S.pos) {
      $('#arStat').textContent = 'GPS sinyali bekleniyor…';
      pin.style.opacity = '0';
      return;
    }
    const nav = navState();
    const walking = nav?.route && nav.prog && nav.mode === 'foot' && nav.place.id === place.id && !arrived;
    const d = distance(S.pos.lat, S.pos.lon, target[0], target[1]);
    const brgT = bearing(S.pos.lat, S.pos.lon, target[0], target[1]);
    if (App.heading != null) manual = null;
    else if (manual == null) {
      if (now - openedAt < 2500) {
        pin.style.opacity = '0';
        $('#arStat').textContent = `${fmtDist(d)} · pusula hazırlanıyor…`;
        return;
      }
      const ahead0 = walking ? pathAhead(nav.route, nav.prog, 12, 6)[0] : null;
      manual = ahead0 ? ahead0.brg : brgT;
    }
    const isManual = App.heading == null;
    const heading = ((isManual ? manual : App.heading) + offset + 360) % 360;
    const land = W > H;
    const hfov = land ? 64 : 50;
    const f = W / 2 / Math.tan((hfov / 2) * D2R);
    const tilt = land || isManual ? 0 : Math.max(-40, Math.min(40, (App.beta ?? 90) - 90));
    // Telefon öne eğilince (yere bakınca) ufuk yukarı kayar
    const horizonY = H / 2 + Math.tan(tilt * D2R) * f - (isManual ? H * 0.06 : 0);
    const cam = { W, H, f, heading, horizonY };

    let guide = angleDiff(brgT, heading);
    if (walking) {
      drawPath(ctx, nav, cam, now);
      const far = pathAhead(nav.route, nav.prog, 14, 7).pop();
      if (far) guide = angleDiff(bearing(nav.prog.snap[0], nav.prog.snap[1], far.lat, far.lon), heading);
    }
    App._arRel = guide;
    App._arF = f;

    // Hedef pini: yürürken son 60 m'de, diğer durumda her zaman
    const relT = angleDiff(brgT, heading);
    const showPin = (!walking || d < 60) && Math.abs(relT) < hfov / 2 + 12;
    const scale = Math.max(0.5, Math.min(1.25, 1.55 - Math.log10(Math.max(4, d)) * 0.42));
    const tx = W / 2 + Math.tan(Math.max(-80, Math.min(80, relT)) * D2R) * f;
    const ty = Math.min(H * 0.74, horizonY + (CAM_H / Math.max(6, d)) * f);
    sm = sm ? { x: sm.x + (tx - sm.x) * 0.3, y: sm.y + (ty - sm.y) * 0.25 } : { x: tx, y: ty };
    pin.style.opacity = showPin ? '1' : '0';
    pin.style.transform = `translate(${sm.x - pin.offsetWidth / 2}px, ${sm.y - pin.offsetHeight}px) scale(${scale})`;

    const side = Math.abs(guide) > hfov / 2 - 4 && !(arrived && d < 15);
    edge.hidden = !side;
    if (side) {
      edge.className = `ar-edge ${guide > 0 ? 'r' : 'l'}`;
      edge.textContent = Math.abs(guide) > 140 ? 'Arkana dön' : guide > 0 ? 'Sağa dön →' : '← Sola dön';
    }

    if (now - lastTxt < 300) return;
    lastTxt = now;
    $('#arDist').textContent = fmtDist(d);
    const v = walking ? nav.view : null;
    $('#arTurn').hidden = !v;
    $('#arInfo').classList.toggle('mini', Boolean(v));
    if (v) {
      if (turnIcon !== v.ins.icon) {
        turnIcon = v.ins.icon;
        $('#arArr').innerHTML = ic(turnIcon);
        icons($('#arArr'));
      }
      $('#arTd').textContent = fmtDist(v.toNext);
      $('#arTi').textContent = v.ins.street && v.ins.type !== 'arrive' ? `${v.ins.text} · ${v.ins.street}` : v.ins.text;
    }
    const acc = Math.round(S.pos.acc || 0);
    $('#arStat').innerHTML = `${v ? `${fmtDist(v.remaining)} · ${v.eta} dk` : `${fmtDist(d)} · ${cardinal(brgT)}`} · <span style="color:${gpsQuality(acc).color}">●</span> GPS ±${acc} m`;
    if (!aligning && !arrived) {
      $('#arHint').textContent = isManual ? 'Pusula yok: ekranı sürükleyerek yönü çevir.'
        : !v && d > AR_WALK_M ? 'Dükkan yürüme mesafesinin dışında. Yaklaşınca zemin okları açılır.'
          : acc > 35 ? 'GPS zayıf, oklar birkaç metre kayabilir. Yola bakarak ilerle.'
            : 'Yürürken ekrana değil, yola bak. Kayma varsa “Hizala”.';
    }
  };
  raf = requestAnimationFrame(loop);
}

function alignAt(x) {
  if (!aligning || App._arRel == null) return;
  const tapRel = Math.atan((x - window.innerWidth / 2) / App._arF) / D2R;
  offset += App._arRel - tapRel;
  aligning = false;
  toast('Yön hizalandı');
}

export function closeAR(fromPop = false) {
  if (!App.arOpen) return;
  App.arOpen = false;
  App.onArArrive = null;
  cancelAnimationFrame(raf);
  arAbort?.abort();
  arAbort = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  const ui = $('#arui');
  ui.hidden = true;
  ui.innerHTML = '';
  ui.classList.remove('nocam');
  aligning = false;
  // Yönlendirme AR açıkken bittiyse altta kalan geçmiş kaydı da kapatılır
  const stale = App.navEntry && !App.navActive;
  if (stale) App.navEntry = false;
  const steps = (fromPop ? 0 : 1) + (stale ? 1 : 0);
  if (steps) {
    expectPop();
    history.go(-steps);
  }
}
