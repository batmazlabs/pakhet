// Pakhet AR Yürüyüş & Hedef Bulucu (Live View):
// - Işıltılı 3B perspektifli zemin koridoru, akan oklar ve yaklaşma hedef halkası (ground beacon)
// - Üst canlı pusula şeridi (K/KD/D/GD/G/GB/B/KB + altın hedef elması)
// - Sağ alt canlı cam efektli Mini-Radar (bakış açısı konisi + yürüyüş rotası + hedef noktası)
// - Ürün odaklı kayan cam pin (dükkan + aranan ürün + mesafe)
// - Eğim güvenlik uyarısı, görsel hizalama nişangâhı, ekran uyanık tutma, ses & titreşim kontrolü
import { App } from '../app.js';
import { S, productOf, saveSettings } from '../lib/state.js';
import { catInfo } from '../data/catalog.js';
import { distance, bearing, angleDiff, projectGround } from '../lib/geo.js';
export { projectGround };
import { pathAhead } from '../lib/route.js';
import { keepScreenOn, speakTr, stopSpeaking } from '../lib/nativeBridge.js';
import { esc, fmtDist } from '../lib/text.js';
import { $, ic, icons, toast, expectPop } from './dom.js';
import { startCompass, gpsQuality, compassQuality } from './sensors.js';
import { navState, startNav, AR_WALK_M } from './nav.js';
import { placeLabel } from './views.js';

let stream = null;
let raf = 0;
let offset = 0;
let aligning = false;
let arAbort = null;
const D2R = Math.PI / 180;
const CAM_H = 1.48; // telefonun yerden yüksekliği (m)

const DIRS = ['Kuzey', 'Kuzeydoğu', 'Doğu', 'Güneydoğu', 'Güney', 'Güneybatı', 'Batı', 'Kuzeybatı'];
const COMPASS_LABELS = { 0: 'K', 45: 'KD', 90: 'D', 135: 'GD', 180: 'G', 225: 'GB', 270: 'B', 315: 'KB' };
const cardinal = (deg) => DIRS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

function vibe(pattern) {
  try {
    if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(pattern);
  } catch { /* ignore */ }
}

/** Kamera izni yoksa şık taktiksel ufuk ızgarası çizer (boş kahverengi ekran yerine). */
function drawNoCamBackdrop(ctx, cam, t) {
  const { W, H, horizonY, heading } = cam;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#160B10');
  sky.addColorStop(Math.max(0.15, Math.min(0.75, horizonY / H)), '#2D141C');
  sky.addColorStop(1, '#120A0E');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Ufuk parıltısı
  ctx.save();
  const hg = ctx.createLinearGradient(0, horizonY - 24, 0, horizonY + 24);
  hg.addColorStop(0, 'rgba(212,155,34,0)');
  hg.addColorStop(0.5, 'rgba(212,155,34,0.28)');
  hg.addColorStop(1, 'rgba(212,155,34,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, horizonY - 24, W, 48);

  // Perspektif yer ızgarası
  ctx.strokeStyle = 'rgba(252,247,248,0.08)';
  ctx.lineWidth = 1;
  const drift = ((t / 40) % 10);
  for (let d = 4; d <= 60; d += 5) {
    const q = projectGround(0, d - drift * 0.4 + 2, cam);
    if (!q || q.y < horizonY || q.y > H) continue;
    ctx.beginPath();
    ctx.moveTo(0, q.y);
    ctx.lineTo(W, q.y);
    ctx.stroke();
  }
  const shift = ((heading % 15) / 15) * 6;
  for (let a = -60; a <= 60; a += 12) {
    const q1 = projectGround(a - shift, 3, cam);
    const q2 = projectGround(a - shift, 55, cam);
    if (!q1 || !q2) continue;
    ctx.beginPath();
    ctx.moveTo(q1.x, q1.y);
    ctx.lineTo(q2.x, q2.y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Üstte ince, cam efektli canlı pusula şeridi + altın hedef elması */
function drawCompassTape(ctx, cam, targetBrg, topOffset) {
  const { W, heading } = cam;
  const tapeW = Math.min(340, W - 40);
  const x0 = (W - tapeW) / 2;
  const y = topOffset;
  const h = 30;
  const spanDeg = 110; // şeritte görünen toplam açı
  const pxPerDeg = tapeW / spanDeg;

  ctx.save();
  // Cam arka plan kapsülü
  ctx.beginPath();
  ctx.roundRect(x0, y, tapeW, h, 15);
  ctx.fillStyle = 'rgba(24, 10, 14, 0.56)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(252, 247, 248, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.clip();

  // Derece çizgileri ve ana yönler
  const startDeg = Math.floor((heading - spanDeg / 2) / 5) * 5;
  const endDeg = Math.ceil((heading + spanDeg / 2) / 5) * 5;
  ctx.font = '600 10.5px Onest, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let deg = startDeg; deg <= endDeg; deg += 5) {
    const normDeg = ((deg % 360) + 360) % 360;
    const dx = angleDiff(deg, heading) * pxPerDeg;
    const px = W / 2 + dx;
    const edgeFade = Math.max(0, 1 - Math.abs(dx) / (tapeW * 0.48));
    const lbl = COMPASS_LABELS[normDeg];
    if (lbl) {
      ctx.fillStyle = normDeg === 0 ? `rgba(245, 184, 46, ${0.95 * edgeFade})` : `rgba(252, 247, 248, ${0.88 * edgeFade})`;
      ctx.fillText(lbl, px, y + h * 0.54);
    } else {
      const major = normDeg % 15 === 0;
      ctx.strokeStyle = `rgba(252, 247, 248, ${(major ? 0.35 : 0.18) * edgeFade})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, y + (major ? 7 : 10));
      ctx.lineTo(px, y + (major ? 22 : 19));
      ctx.stroke();
    }
  }

  // Hedef yönü elması (sarı/altın parıltılı işaretçi)
  if (targetBrg != null) {
    const rel = angleDiff(targetBrg, heading);
    const clamped = Math.max(-spanDeg * 0.46, Math.min(spanDeg * 0.46, rel));
    const tx = W / 2 + clamped * pxPerDeg;
    ctx.fillStyle = Math.abs(rel) < 12 ? '#22C55E' : '#F5B82E';
    ctx.beginPath();
    ctx.moveTo(tx, y + 3);
    ctx.lineTo(tx + 5.5, y + 9.5);
    ctx.lineTo(tx, y + 15);
    ctx.lineTo(tx - 5.5, y + 9.5);
    ctx.closePath();
    ctx.fill();
  }

  // Merkez bakış çizgisi
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(W / 2 - 1, y + h - 5, 2, 5);
  ctx.restore();
}

/** 3B perspektifli parlayan yürüyüş koridoru + akan akıllı ok dalgaları */
function drawPath(ctx, nav, cam, t, alphaMul = 1) {
  const pts = pathAhead(nav.route, nav.prog, 72, 2.8);
  const [olat, olon] = nav.prog.snap;
  const P = [];
  for (const p of pts) {
    const d = distance(olat, olon, p.lat, p.lon);
    const q = projectGround(angleDiff(bearing(olat, olon, p.lat, p.lon), cam.heading), d, cam);
    if (q && Math.abs(q.x - cam.W / 2) < cam.W * 2.2) {
      P.push({ ...q, d, along: p.along });
    } else if (P.length) break;
  }
  if (P.length < 2) return 0;

  ctx.save();
  ctx.globalAlpha = alphaMul;

  // 1) Yumuşak zemin gölgesi (okların her zeminde okunması için)
  ctx.beginPath();
  P.forEach((q, i) => {
    const w = q.s * 0.56;
    if (i) ctx.lineTo(q.x - w, q.y);
    else ctx.moveTo(q.x - w, q.y);
  });
  for (let i = P.length - 1; i >= 0; i--) ctx.lineTo(P[i].x + P[i].s * 0.56, P[i].y);
  ctx.closePath();
  const shadowGrad = ctx.createLinearGradient(0, P[0].y, 0, P[P.length - 1].y);
  shadowGrad.addColorStop(0, 'rgba(20, 8, 12, 0.42)');
  shadowGrad.addColorStop(1, 'rgba(20, 8, 12, 0.02)');
  ctx.fillStyle = shadowGrad;
  ctx.fill();

  // 2) Altın-Bordo parlayan yürüyüş koridoru
  ctx.beginPath();
  P.forEach((q, i) => {
    const w = q.s * 0.42;
    if (i) ctx.lineTo(q.x - w, q.y);
    else ctx.moveTo(q.x - w, q.y);
  });
  for (let i = P.length - 1; i >= 0; i--) ctx.lineTo(P[i].x + P[i].s * 0.42, P[i].y);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, P[0].y, 0, P[P.length - 1].y);
  g.addColorStop(0, 'rgba(245, 184, 46, 0.52)');
  g.addColorStop(0.55, 'rgba(163, 22, 33, 0.34)');
  g.addColorStop(1, 'rgba(245, 184, 46, 0.04)');
  ctx.fillStyle = g;
  ctx.fill();

  // 3) İnce parlak kenar rayları
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(255, 228, 158, 0.55)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    P.forEach((q, i) => {
      const x = q.x + side * q.s * 0.42;
      if (i) ctx.lineTo(x, q.y);
      else ctx.moveTo(x, q.y);
    });
    ctx.stroke();
  }

  // 4) İleri doğru akan 3B perspektifli ok dalgaları
  const phase = (t / 780) % 1;
  const nearTurn = nav.view && nav.view.toNext <= 32;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i];
    const b = P[i + 1];
    const x = a.x + (b.x - a.x) * phase;
    const y = a.y + (b.y - a.y) * phase;
    const s = Math.min(130, (a.s + (b.s - a.s) * phase) * 0.34);
    if (s < 3.5 || y > cam.H + 50) continue;
    const ang = Math.atan2(b.x - a.x, a.y - b.y);
    const wave = 0.55 + 0.45 * Math.sin((t / 280) - i * 0.65);
    const distFade = Math.max(0.14, 1 - a.along / 72);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.scale(1, 0.56);
    ctx.globalAlpha = alphaMul * distFade * wave;

    // Alt gölge
    ctx.beginPath();
    ctx.moveTo(-s, s * 0.52);
    ctx.lineTo(0, -s * 0.52);
    ctx.lineTo(s, s * 0.52);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, s * 0.46);
    ctx.strokeStyle = 'rgba(20, 8, 12, 0.55)';
    ctx.stroke();

    // Ana ok gövdesi (dönüş yaklaşınca parlak altın, normalde Pakhet Madder)
    ctx.lineWidth = Math.max(2.4, s * 0.38);
    ctx.strokeStyle = nearTurn && i < 5 ? '#F5B82E' : '#C81D2B';
    ctx.stroke();

    // Parlak iç çekirdek
    ctx.lineWidth = Math.max(1.2, s * 0.16);
    ctx.strokeStyle = '#FFFDF9';
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  return P.length;
}

/** Hedef < 90m iken dükkan girişinde nefes alan 3B zemin halkası & ışık sütunu */
function drawTargetBeacon(ctx, relT, d, cam, t, alphaMul = 1) {
  if (d > 90) return;
  const q = projectGround(relT, Math.max(2.5, d), cam);
  if (!q || q.x < -80 || q.x > cam.W + 80 || q.y > cam.H + 40) return;
  const baseR = Math.max(12, Math.min(72, q.s * 0.95));
  const pulse = (t % 1600) / 1600;

  ctx.save();
  ctx.globalAlpha = alphaMul;

  // Dikey yumuşak ışık sütunu
  const beamH = Math.min(180, baseR * 3.1);
  const bg = ctx.createLinearGradient(q.x, q.y - beamH, q.x, q.y);
  bg.addColorStop(0, 'rgba(245, 184, 46, 0)');
  bg.addColorStop(0.65, 'rgba(163, 22, 33, 0.24)');
  bg.addColorStop(1, 'rgba(245, 184, 46, 0.42)');
  ctx.fillStyle = bg;
  ctx.fillRect(q.x - baseR * 0.28, q.y - beamH, baseR * 0.56, beamH);

  // Genişleyen zemin halkası (elips perspektif)
  ctx.beginPath();
  ctx.ellipse(q.x, q.y, baseR * (0.65 + pulse * 0.95), baseR * (0.65 + pulse * 0.95) * 0.34, 0, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(245, 184, 46, ${(1 - pulse) * 0.85})`;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Sabit iç halka
  ctx.beginPath();
  ctx.ellipse(q.x, q.y, baseR * 0.55, baseR * 0.55 * 0.34, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(163, 22, 33, 0.36)';
  ctx.fill();
  ctx.strokeStyle = '#FFF7F8';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/** Sağ alt köşede bakış yönüne dönen cam efektli canlı Mini-Radar */
function drawMiniRadar(ctx, cam, targetBrg, dTarget, nav, t) {
  const r = 42;
  const cx = cam.W - r - 14;
  const cy = cam.H - 168 - r;
  if (cy < 140) return;

  const scaleM = Math.max(40, Math.min(250, dTarget * 1.25));

  ctx.save();
  // Disk arka plan
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(22, 9, 13, 0.68)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(252, 247, 248, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.clip();

  // İç mesafe halkaları
  ctx.strokeStyle = 'rgba(252, 247, 248, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  // Bakış açısı konisi (yukarı dönük — heading-up radar)
  const fovHalf = 28 * D2R;
  const cone = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
  cone.addColorStop(0, 'rgba(245, 184, 46, 0.38)');
  cone.addColorStop(1, 'rgba(245, 184, 46, 0.02)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, -Math.PI / 2 - fovHalf, -Math.PI / 2 + fovHalf);
  ctx.closePath();
  ctx.fill();

  // Yürüyüş rotası eğrisi (varsa)
  if (nav?.route && nav.prog) {
    const pts = pathAhead(nav.route, nav.prog, scaleM, 5);
    const [olat, olon] = nav.prog.snap;
    if (pts.length > 1) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (const p of pts) {
        const pd = distance(olat, olon, p.lat, p.lon);
        const rel = angleDiff(bearing(olat, olon, p.lat, p.lon), cam.heading) * D2R;
        const rr = Math.min(r - 4, (pd / scaleM) * (r - 6));
        ctx.lineTo(cx + Math.sin(rel) * rr, cy - Math.cos(rel) * rr);
      }
      ctx.strokeStyle = 'rgba(245, 184, 46, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
  }

  // Hedef noktası (nefes alan kırmızı/altın nokta)
  const relT = angleDiff(targetBrg, cam.heading) * D2R;
  const distPx = Math.min(r - 7, (dTarget / scaleM) * (r - 7));
  const tx = cx + Math.sin(relT) * distPx;
  const ty = cy - Math.cos(relT) * distPx;
  const pr = 5 + Math.sin(t / 240) * 1.5;

  ctx.beginPath();
  ctx.arc(tx, ty, pr + 2.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(245, 184, 46, 0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(tx, ty, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#E11D48';
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Merkez kullanıcı noktası
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#3B82F6';
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

export async function openAR(place) {
  if (!place) return;
  const cur = navState();
  const air = S.pos ? distance(S.pos.lat, S.pos.lon, place.lat, place.lon) : null;
  if (air != null && air > 35 && air <= AR_WALK_M && !(cur?.place.id === place.id && cur.mode === 'foot')) {
    if (App.tab !== 'explore') App.setTab('explore', true);
    startNav(place, { productId: App.focusProduct, mode: 'foot' });
  }

  keepScreenOn(true);
  arAbort?.abort();
  arAbort = new AbortController();
  const sig = arAbort.signal;
  const ui = $('#arui');
  ui.hidden = false;
  ui.classList.remove('nocam', 'aligning');

  const c = catInfo(place.cat);
  const ent = S.entrances.get(place.id);
  const target = ent ? [ent.lat, ent.lon] : [place.lat, place.lon];
  const pid = navState()?.productId || App.focusProduct || null;
  const searchedProd = pid ? productOf(pid) : null;
  const prodBadge = searchedProd?.name
    ? `<div class="ar-pin-prod">🎯 ${esc(searchedProd.name)}</div>`
    : (App.query ? `<div class="ar-pin-prod">🎯 ${esc(App.query)}</div>` : '');

  ui.innerHTML = `<video playsinline muted autoplay></video>
    <canvas class="ar-canvas" id="arCv"></canvas>
    <div class="ar-layer">
      <div class="ar-pin" id="arPin" style="opacity:0">
        <div class="card">
          ${prodBadge}
          <b>${c.icon} ${esc(placeLabel(place))}</b>
          <span id="arDist"></span>
        </div>
        <div class="head"><i>${c.icon}</i></div>
        <div class="stem"></div>
      </div>
      <div class="ar-edge" id="arEdge" hidden></div>
      <div class="ar-reticle" id="arReticle" hidden>
        <div class="ar-ret-ring"></div>
        <span>Hedef sokağa veya tabelaya dokun</span>
      </div>
    </div>
    <div class="ar-top">
      <div class="ar-turn" id="arTurn" hidden>
        <div class="nt-arr" id="arArr"></div>
        <div style="min-width:0"><b id="arTd"></b><span id="arTi"></span></div>
      </div>
      <div class="ar-info" id="arInfo">
        <b>${esc(placeLabel(place))}</b>
        <div class="ar-stat-line" id="arStat">Kamera ve sensörler hazırlanıyor…</div>
      </div>
      <div class="ar-top-btns">
        <button class="ar-btn" id="arVoice" aria-label="Sesli yönlendirme">${ic(S.settings.voice ? 'volume-2' : 'volume-x')}</button>
        <button class="ar-btn" id="arClose" aria-label="Kapat">${ic('x')}</button>
      </div>
    </div>
    <div class="ar-bottom">
      <div class="ar-tilt-pill" id="arTilt" hidden>📱 Telefonu hafifçe yukarı kaldır · Yürürken yola bak</div>
      <div class="ar-hint" id="arHint">Telefonu dik tut. Yürürken ekrana değil, yola bak.</div>
      <div style="display:flex;gap:8px" id="arActs">
        <button class="btn block ar-ghost" id="arAlign">${ic('crosshair')} Hizala</button>
        <button class="btn block ar-ghost" id="arReset" hidden>Sıfırla</button>
        <button class="btn primary block" id="arFound">${ic('check')} Vardım / Buldum</button>
      </div>
    </div>`;
  icons(ui);

  const video = ui.querySelector('video');
  const cv = $('#arCv');
  const ctx = cv.getContext('2d');
  const reticle = $('#arReticle');
  const tiltPill = $('#arTilt');
  const resetBtn = $('#arReset');

  const syncAlignUi = () => {
    ui.classList.toggle('aligning', aligning);
    reticle.hidden = !aligning;
    resetBtn.hidden = Math.abs(offset) < 1;
  };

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
    vibe([40, 60, 80]);
    $('#arHint').textContent = `🎯 Vardın! ${placeLabel(place)} hemen önünde.`;
    setActs();
  };

  $('#arClose').onclick = () => closeAR();
  $('#arFound').onclick = () => {
    vibe(20);
    setActs();
  };
  $('#arVoice').onclick = async () => {
    await saveSettings({ voice: !S.settings.voice });
    $('#arVoice').innerHTML = ic(S.settings.voice ? 'volume-2' : 'volume-x');
    icons($('#arVoice'));
    if (!S.settings.voice) stopSpeaking();
    else speakTr('Sesli yönlendirme açık');
  };
  $('#arAlign').onclick = () => {
    aligning = !aligning;
    syncAlignUi();
    $('#arHint').textContent = aligning
      ? (navState()?.route ? 'Ekranda yürüyeceğin sokağın ilerisine dokun; oklar anında hizalanır.' : 'Ekranda dükkanın tabelasına dokun; pin oraya kilitlenir.')
      : 'Yürürken ekrana değil, yola bak.';
  };
  resetBtn.onclick = () => {
    offset = 0;
    aligning = false;
    syncAlignUi();
    vibe(15);
    toast('Pusula hizası sıfırlandı');
  };

  let manual = null;
  let dragX = null;
  let noCam = false;
  const opt = { signal: sig };
  ui.addEventListener('click', (e) => {
    if (aligning && !e.target.closest('button')) {
      alignAt(e.clientX);
      syncAlignUi();
    }
  }, opt);
  ui.addEventListener('pointerdown', (e) => {
    if (!aligning && !e.target.closest('button') && App.heading == null && manual != null) dragX = e.clientX;
  }, opt);
  ui.addEventListener('pointermove', (e) => {
    if (dragX == null) return;
    manual = (manual - (e.clientX - dragX) * 0.35 + 360) % 360;
    dragX = e.clientX;
  }, opt);
  for (const ev of ['pointerup', 'pointercancel']) ui.addEventListener(ev, () => (dragX = null), opt);

  history.pushState({ ar: 1, nav: App.navEntry ? 1 : 0, page: history.state?.page || 0 }, '');
  App.arOpen = true;
  syncAlignUi();

  const okCompass = await startCompass(true);
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    if (!App.arOpen) return stream.getTracks().forEach((x) => x.stop());
    video.srcObject = stream;
    await video.play().catch(() => {});
  } catch {
    if (!App.arOpen) return;
    noCam = true;
    ui.classList.add('nocam');
    toast('Kamera açılamadı; AR pusula & radar modu çalışıyor', '', 3200);
  }
  if (!okCompass) toast('Pusula izni yok — ekranı sürükleyerek yön çevirebilirsin');

  const pin = $('#arPin');
  const edge = $('#arEdge');
  const openedAt = performance.now();
  let lastTxt = 0;
  let sm = null;
  let turnIcon = '';
  let smoothHeading = null;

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
      if (noCam) drawNoCamBackdrop(ctx, { W, H, f: W * 0.9, heading: 0, horizonY: H * 0.48 }, now);
      $('#arStat').textContent = 'GPS sinyali bekleniyor…';
      pin.style.opacity = '0';
      return;
    }

    const nav = navState();
    const walking = Boolean(nav?.route && nav.prog && nav.mode === 'foot' && nav.place.id === place.id && !arrived);
    const d = distance(S.pos.lat, S.pos.lon, target[0], target[1]);
    const brgT = bearing(S.pos.lat, S.pos.lon, target[0], target[1]);

    if (App.heading != null) manual = null;
    else if (manual == null) {
      if (now - openedAt < 1800) {
        pin.style.opacity = '0';
        $('#arStat').textContent = `${fmtDist(d)} · pusula hazırlanıyor…`;
        return;
      }
      const ahead0 = walking ? pathAhead(nav.route, nav.prog, 12, 6)[0] : null;
      manual = ahead0 ? ahead0.brg : brgT;
    }

    const isManual = App.heading == null;
    const rawHeading = ((isManual ? manual : App.heading) + offset + 360) % 360;
    // Render-hızı interpolasyonu (60 fps ipek geçiş)
    if (smoothHeading == null) smoothHeading = rawHeading;
    else {
      const dh = angleDiff(rawHeading, smoothHeading);
      smoothHeading = (smoothHeading + dh * (Math.abs(dh) > 20 ? 0.35 : 0.22) + 360) % 360;
    }
    const heading = smoothHeading;

    const land = W > H;
    const hfov = land ? 64 : 52;
    const f = W / 2 / Math.tan((hfov / 2) * D2R);
    const rawBeta = App.beta ?? 84;
    const flatTilt = !land && !isManual && rawBeta < 26;
    tiltPill.hidden = !flatTilt || aligning;
    const tilt = land || isManual ? 0 : Math.max(-35, Math.min(35, rawBeta - 88));
    const horizonY = H / 2 + Math.tan(tilt * D2R) * f - (isManual ? H * 0.05 : 0);
    const cam = { W, H, f, heading, horizonY };

    if (noCam) drawNoCamBackdrop(ctx, cam, now);

    const groundAlpha = flatTilt ? 0.22 : 1;
    let guideBrg = brgT;
    let guide = angleDiff(brgT, heading);
    if (walking) {
      drawPath(ctx, nav, cam, now, groundAlpha);
      const far = pathAhead(nav.route, nav.prog, 16, 7).pop();
      if (far) {
        guideBrg = bearing(nav.prog.snap[0], nav.prog.snap[1], far.lat, far.lon);
        guide = angleDiff(guideBrg, heading);
      }
    }

    const relT = angleDiff(brgT, heading);
    if (!walking || d < 85) drawTargetBeacon(ctx, relT, d, cam, now, groundAlpha);

    // Üst canlı pusula şeridi (turn kartı varsa biraz altına, yoksa info kartının altına yerleşir)
    const topEl = $('#arTop') || $('.ar-top', ui);
    const tapeY = topEl ? Math.min(180, topEl.getBoundingClientRect().bottom + 8) : 92;
    drawCompassTape(ctx, cam, guideBrg, tapeY);

    // Canlı Mini-Radar
    drawMiniRadar(ctx, cam, brgT, d, walking ? nav : null, now);

    App._arRel = guide;
    App._arF = f;

    // Hedef cam pini: yürürken son 80m'de, diğer durumda her zaman (sıfır sıçrama)
    const showPin = (!walking || d < 80) && Math.abs(relT) < hfov / 2 + 12 && !flatTilt;
    const scale = Math.max(0.58, Math.min(1.18, 1.48 - Math.log10(Math.max(4, d)) * 0.38));
    const tx = W / 2 + Math.tan(Math.max(-75, Math.min(75, relT)) * D2R) * f;
    const ty = Math.max(tapeY + 96, Math.min(H * 0.72, horizonY + (CAM_H / Math.max(5, d)) * f));
    sm = sm ? { x: sm.x + (tx - sm.x) * 0.24, y: sm.y + (ty - sm.y) * 0.22 } : { x: tx, y: ty };

    pin.style.opacity = showPin ? '1' : '0';
    const pw = pin.offsetWidth || 160;
    const ph = pin.offsetHeight || 150;
    pin.style.transform = `translate3d(${(sm.x - pw / 2).toFixed(1)}px, ${(sm.y - ph).toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;

    // Ekran dışı yön göstergesi (açı derecesi dahil)
    const absG = Math.abs(guide);
    const side = absG > hfov / 2 - 3 && !(arrived && d < 15);
    edge.hidden = !side;
    if (side) {
      edge.className = `ar-edge ${guide > 0 ? 'r' : 'l'}`;
      const degTxt = `${Math.round(absG)}°`;
      edge.innerHTML = absG > 135
        ? `<span>↻ Arkana dön</span>`
        : guide > 0
          ? `<span>Sağa dön <small>${degTxt}</small></span><b>→</b>`
          : `<b>←</b><span>Sola dön <small>${degTxt}</small></span>`;
    }

    if (now - lastTxt < 280) return;
    lastTxt = now;
    $('#arDist').textContent = `${fmtDist(d)} · ${cardinal(brgT)}`;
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
    const cq = compassQuality();
    $('#arStat').innerHTML = `${v ? `${fmtDist(v.remaining)} · ${v.eta} dk` : `${fmtDist(d)} · ${cardinal(brgT)}`} · <span style="color:${gpsQuality(acc).color}">●</span> ±${acc}m · <span style="color:${cq.color}">●</span> ${cq.label}`;

    if (!aligning && !arrived) {
      $('#arHint').textContent = isManual
        ? 'Pusula yok: ekranı sağa-sola sürükleyerek yönü çevir.'
        : !v && d > AR_WALK_M
          ? 'Dükkan yürüme mesafesinin dışında. Yaklaşınca 3B zemin okları açılır.'
          : acc > 35
            ? 'GPS zayıf, oklar birkaç metre kayabilir. Yola bakarak ilerle.'
            : 'Yürürken yola bak. Oklar hafif kayıksa “Hizala” ile tek dokunuşta düzelt.';
    }
  };
  raf = requestAnimationFrame(loop);
}

function alignAt(x) {
  if (!aligning || App._arRel == null) return;
  const tapRel = Math.atan((x - window.innerWidth / 2) / App._arF) / D2R;
  offset += App._arRel - tapRel;
  aligning = false;
  vibe(18);
  toast('🎯 AR yönü hizalandı');
}

export function closeAR(fromPop = false) {
  if (!App.arOpen) return;
  App.arOpen = false;
  App.onArArrive = null;
  if (!App.navActive) keepScreenOn(false);
  cancelAnimationFrame(raf);
  arAbort?.abort();
  arAbort = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  const ui = $('#arui');
  ui.hidden = true;
  ui.innerHTML = '';
  ui.classList.remove('nocam', 'aligning');
  aligning = false;
  const stale = App.navEntry && !App.navActive;
  if (stale) App.navEntry = false;
  const steps = (fromPop ? 0 : 1) + (stale ? 1 : 0);
  if (steps) {
    expectPop();
    history.go(-steps);
  }
}
