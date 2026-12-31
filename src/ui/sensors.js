// Yüksek doğruluklu GPS filtresi, titreşimsiz pusula ve eğim sensör füzyonu.
// Android: deviceorientationabsolute (kuzeye göre), iOS: webkitCompassHeading.
import { App } from '../app.js';
import { compassHeading, distance, angleDiff } from '../lib/geo.js';

let started = false;
let hx = 0;
let hy = 0;
let betaSmooth = 90;
let hasAbs = false;
let lastFix = null;
let jitterEma = 0;
let lastEventAt = 0;
const subs = new Set();

export function onOrient(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

function screenAngle() {
  return (screen.orientation && screen.orientation.angle) || window.orientation || 0;
}

/**
 * GPS zıplamalarını ve zayıf sinyalleri filtreleyen ters-varyans ağırlıklı konum düzeltici.
 */
export function filterGpsFix(coords, timestamp = Date.now()) {
  const lat = coords.latitude;
  const lon = coords.longitude;
  const acc = Math.max(3, coords.accuracy || 25);
  const speed = coords.speed != null && !Number.isNaN(coords.speed) ? coords.speed : 0;
  const course = coords.heading != null && !Number.isNaN(coords.heading) ? coords.heading : null;

  if (!lastFix) {
    lastFix = { lat, lon, acc, t: timestamp, speed, heading: course, quality: gpsQuality(acc) };
    return lastFix;
  }

  const dt = Math.max(0.2, (timestamp - lastFix.t) / 1000);
  const jump = distance(lastFix.lat, lastFix.lon, lat, lon);

  // Yakın zamanda yüksek doğruluklu bir konum varsa (>65m) kaba sıçramayı reddet
  if (acc > 65 && lastFix.acc <= 25 && dt < 15) {
    return { ...lastFix, t: timestamp };
  }
  // Gerçekçi olmayan ani ışınlanma (ör. >120 m/s ve zayıf sinyal) ise süz
  if (jump / dt > 120 && acc > 30 && dt < 10) {
    return { ...lastFix, t: timestamp };
  }

  // Çok hassas sinyal veya gerçek hareket varsa hızlı yakınsa, dururken yumuşat
  const wNew = acc <= 12 || jump > acc * 1.4 || dt > 12
    ? 0.85
    : Math.max(0.25, Math.min(0.8, (lastFix.acc * lastFix.acc) / (lastFix.acc * lastFix.acc + acc * acc)));

  const fLat = lastFix.lat * (1 - wNew) + lat * wNew;
  const fLon = lastFix.lon * (1 - wNew) + lon * wNew;
  const fAcc = Math.round(lastFix.acc * (1 - wNew) + acc * wNew);

  // Yürürken veya araçtayken pusula yoksa / çok gürültülüyse GPS hareket yönünü yumuşakça füzyonla
  if (speed > 1.15 && course != null) {
    if (!App.compassOk) {
      App.heading = course;
    } else if (jitterEma > 14 && App.heading != null) {
      const dCourse = angleDiff(course, App.heading);
      App.heading = (App.heading + dCourse * 0.12 + 360) % 360;
    }
  }

  lastFix = { lat: fLat, lon: fLon, acc: fAcc, t: timestamp, speed, heading: course, quality: gpsQuality(fAcc) };
  return lastFix;
}

export function gpsQuality(acc) {
  if (acc <= 15) return { id: 'good', label: 'Yüksek doğruluk', color: '#22c55e' };
  if (acc <= 35) return { id: 'mid', label: 'Orta doğruluk', color: '#f59e0b' };
  return { id: 'weak', label: 'Zayıf GPS', color: '#ef4444' };
}

export function compassQuality() {
  if (!App.compassOk) return { id: 'none', label: 'Pusula yok', color: '#f59e0b' };
  if (typeof App.compassAcc === 'number' && App.compassAcc > 25) return { id: 'weak', label: 'Kalibrasyon önerilir', color: '#f59e0b' };
  if (jitterEma > 10) return { id: 'mid', label: 'Manyetik parazit', color: '#f59e0b' };
  return { id: 'good', label: 'Pusula kararlı', color: '#22c55e' };
}

function handle(e, absolute) {
  let h = null;
  if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) {
    h = e.webkitCompassHeading;
    App.compassAcc = typeof e.webkitCompassAccuracy === 'number' ? e.webkitCompassAccuracy : null;
  } else if ((absolute || e.absolute) && e.alpha != null) {
    h = compassHeading(e.alpha, e.beta, e.gamma);
  }
  if (absolute) hasAbs = true;
  if (!absolute && hasAbs && e.webkitCompassHeading == null) return;

  // Eğim (beta): adım titreşimini ve mikro sallanmayı süz
  if (typeof e.beta === 'number' && !Number.isNaN(e.beta)) {
    const bDiff = Math.abs(e.beta - betaSmooth);
    if (bDiff > 0.45) {
      const bAlpha = bDiff > 12 ? 0.32 : 0.16;
      betaSmooth = betaSmooth * (1 - bAlpha) + e.beta * bAlpha;
    }
    App.beta = betaSmooth;
  }
  App.gamma = e.gamma;
  if (h == null || Number.isNaN(h)) return;

  const now = performance.now();
  const dt = lastEventAt ? Math.max(8, Math.min(200, now - lastEventAt)) : 16;
  lastEventAt = now;

  h = (h + screenAngle() + 360) % 360;
  const prev = App.heading;
  const diff = prev == null ? 180 : Math.abs(angleDiff(h, prev));

  // Parazit göstergesi (ani yüksek frekanslı sapmaları ölç)
  if (prev != null && dt < 120) {
    jitterEma = jitterEma * 0.9 + Math.min(30, diff) * 0.1;
  }

  // Mikro ölü bölge (0.7°): sabit dururken AR ok ve pin titremesini tamamen keser
  if (prev != null && diff < 0.7) {
    App.headingRaw = h;
    return;
  }

  // Adaptif hız duyarlı dairesel filtre (One-Euro yaklaşımı):
  // Hızlı dönerken anında takip eder, yavaş bakarken ipek gibi kayar
  const alpha = prev == null ? 1 : diff > 30 ? 0.45 : diff > 12 ? 0.28 : diff > 4 ? 0.16 : 0.09;
  const r = (h * Math.PI) / 180;
  hx = prev == null ? Math.cos(r) : hx * (1 - alpha) + Math.cos(r) * alpha;
  hy = prev == null ? Math.sin(r) : hy * (1 - alpha) + Math.sin(r) * alpha;
  // Birim vektörü normalize et (yüksek hızda vektör küçülmesini önler)
  const len = Math.hypot(hx, hy) || 1;
  hx /= len;
  hy /= len;

  App.heading = ((Math.atan2(hy, hx) * 180) / Math.PI + 360) % 360;
  App.headingRaw = h;
  App.compassOk = true;
  for (const fn of subs) fn();
}

export async function startCompass(fromGesture = false) {
  if (started) return true;
  try {
    if (fromGesture && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const st = await DeviceOrientationEvent.requestPermission();
      if (st !== 'granted') return false;
    }
  } catch {
    return false;
  }
  started = true;
  window.addEventListener('deviceorientationabsolute', (e) => handle(e, true), true);
  window.addEventListener('deviceorientation', (e) => handle(e, false), true);
  return true;
}
