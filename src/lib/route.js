// Yol tarifi hesapları (arayüzden bağımsız, test edilebilir). Rota: OSRM / OpenStreetMap.
import { distance, nearestOnLine, lineLength, bearing } from './geo.js';

const SERVERS = {
  foot: ['https://routing.openstreetmap.de/routed-foot/route/v1/driving/'],
  car: ['https://routing.openstreetmap.de/routed-car/route/v1/driving/', 'https://router.project-osrm.org/route/v1/driving/'],
};

const MOD = { left: 'sola', right: 'sağa', 'slight left': 'hafif sola', 'slight right': 'hafif sağa', 'sharp left': 'keskin sola', 'sharp right': 'keskin sağa' };
const ICON = { left: 'corner-up-left', right: 'corner-up-right', 'slight left': 'arrow-up-left', 'slight right': 'arrow-up-right', 'sharp left': 'corner-up-left', 'sharp right': 'corner-up-right', uturn: 'rotate-ccw' };
const cap = (s) => s[0].toLocaleUpperCase('tr-TR') + s.slice(1);

/** OSRM adımını Türkçe yönlendirmeye çevirir. */
export function instruction(step) {
  const m = step?.maneuver || {};
  const mod = m.modifier;
  const street = step?.name || '';
  const turn = MOD[mod] ? `${cap(MOD[mod])} dön` : mod === 'uturn' ? 'Geri dön' : 'Düz devam et';
  let text = turn;
  let icon = ICON[mod] || 'arrow-up';
  switch (m.type) {
    case 'depart': text = 'Yola çık'; icon = 'arrow-up'; break;
    case 'arrive': text = mod?.includes('left') ? 'Hedef solunda' : mod?.includes('right') ? 'Hedef sağında' : 'Hedefe varış'; icon = 'flag'; break;
    case 'roundabout': case 'rotary': case 'roundabout turn': text = m.exit ? `Dönel kavşakta ${m.exit}. çıkış` : 'Dönel kavşağa gir'; icon = 'rotate-cw'; break;
    case 'exit roundabout': case 'exit rotary': text = 'Kavşaktan çık'; break;
    case 'end of road': text = MOD[mod] ? `Yolun sonunda ${MOD[mod]} dön` : turn; break;
    case 'fork': text = `Çatalda ${mod?.includes('left') ? 'soldan' : 'sağdan'} devam et`; break;
    case 'merge': text = 'Yola katıl'; break;
    case 'on ramp': text = 'Bağlantı yoluna gir'; break;
    case 'off ramp': text = 'Çıkıştan ayrıl'; break;
    default:
  }
  return { text, street, icon, mod: mod || 'straight', type: m.type || '' };
}

export async function fetchRoute(from, to, mode) {
  let lastErr;
  for (const base of SERVERS[mode]) {
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), 10000);
    try {
      const r = await fetch(`${base}${from[1].toFixed(6)},${from[0].toFixed(6)};${to[1].toFixed(6)},${to[0].toFixed(6)}?overview=full&geometries=geojson&steps=true&alternatives=false`, { signal: ctl.signal });
      const js = await r.json();
      if (js.code !== 'Ok' || !js.routes?.length) throw new Error(js.message || js.code);
      return prepareRoute(js.routes[0]);
    } catch (e) {
      lastErr = e;
    } finally {
      clearTimeout(tm);
    }
  }
  throw lastErr || new Error('Rota alınamadı');
}

/** Ham OSRM rotasını çizgi + çizgi üzerindeki adım konumlarına çevirir. */
export function prepareRoute(route) {
  const coords = route.geometry.coordinates;
  let from = 0;
  const steps = route.legs[0].steps.map((s) => {
    const [lon, lat] = s.maneuver.location;
    // adımlar sıralıdır: aynı noktadan iki kez geçen yollarda geriye eşleme yapma
    let best = from;
    let bd = Infinity;
    for (let i = from; i < coords.length; i++) {
      const d = distance(lat, lon, coords[i][1], coords[i][0]);
      if (d < bd) { bd = d; best = i; }
      if (bd < 1) break;
    }
    from = best;
    return { name: s.name || '', maneuver: s.maneuver, idx: best };
  });
  return { coords, steps, distance: route.distance, duration: route.duration };
}

/** Konumun rota üzerindeki durumu: kalan yol, sıradaki dönüş, rotadan uzaklık. */
export function progress(route, lat, lon) {
  const { coords, steps } = route;
  const near = nearestOnLine(lat, lon, coords);
  const a = coords[near.i];
  const b = coords[near.i + 1] || a;
  const partial = distance(a[1], a[0], b[1], b[0]) * (1 - near.t);
  const remaining = lineLength(coords, near.i + 1) + partial;
  const real = (s) => s.maneuver.type !== 'depart' && !(['new name', 'continue'].includes(s.maneuver.type) && (!s.maneuver.modifier || s.maneuver.modifier === 'straight'));
  const next = steps.find((s) => s.idx > near.i && real(s)) || steps[steps.length - 1];
  const toNext = next.idx > near.i ? lineLength(coords.slice(near.i + 1, next.idx + 1)) + partial : remaining;
  const snap = [a[1] + (b[1] - a[1]) * near.t, a[0] + (b[0] - a[0]) * near.t];
  return { off: near.d, i: near.i, snap, remaining, next, toNext, after: steps[steps.indexOf(next) + 1] || null };
}

/** Bulunulan noktadan ileriye, `len` metrelik rotayı `step` metrede bir noktalara böler (AR zemin okları için). */
export function pathAhead(route, prog, len = 90, step = 4) {
  const pts = [];
  let [lat, lon] = prog.snap;
  let left = step;
  let done = 0;
  for (let i = prog.i + 1; i < route.coords.length && done < len; i++) {
    const [lon2, lat2] = route.coords[i];
    let seg = distance(lat, lon, lat2, lon2);
    const brg = bearing(lat, lon, lat2, lon2);
    while (seg >= left && done < len) {
      const f = left / seg;
      lat += (lat2 - lat) * f;
      lon += (lon2 - lon) * f;
      seg -= left;
      done += left;
      left = step;
      pts.push({ lat, lon, brg, along: done });
    }
    left -= seg;
    done += seg;
    lat = lat2;
    lon = lon2;
  }
  return pts;
}

const SPEED = { foot: 1.25, car: 8 }; // m/sn, şehir içi temkinli (trafik verisi kullanılmaz)
export function etaMin(remaining, mode, route) {
  if (route?.duration && route.distance > 50 && mode === 'car') return Math.max(1, Math.round(((remaining / route.distance) * route.duration * 1.25) / 60));
  return Math.max(1, Math.round(remaining / SPEED[mode] / 60));
}

/** Okunacak cümle: "50 metre sonra Atatürk Caddesi'ne doğru sağa dön" yerine kısa ve net. */
export function spoken(ins, m) {
  const d = m < 20 ? 'Şimdi' : `${Math.round(m / 10) * 10} metre sonra`;
  const t = ins.text.toLocaleLowerCase('tr-TR');
  return `${d} ${t}${ins.street && ins.type !== 'arrive' ? `, ${ins.street}` : ''}`;
}
