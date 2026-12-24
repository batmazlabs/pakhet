// Türkçe & Küresel Metin Normalleştirme, Fonetik İskelet ve Hata Toleranslı Bulanık Eşleme
const TR = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

export function norm(s) {
  return (s || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıiöşüâîû]/g, (c) => TR[c] || c)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Uzatılmış tekrarlı harfleri indirger: "sandiviççç" -> "sandivic", "lahmacuuun" -> "lahmacun" */
export function squashRepeats(s) {
  return (s || '').replace(/(.)\1+/g, '$1');
}

/**
 * Türkçe + İngilizce fonetik iskelet:
 * Yazım/telaffuz farklarını (sandavic / sandiviçç / sandwich, poaca / poğaça,
 * kruvasan / croissant, şampuan / shampoo, smas / smash, v/w, f/ph, k/q/c) yakalar.
 */
export function phoneticKey(s) {
  let x = squashRepeats(norm(s));
  if (!x) return '';
  x = x
    .replace(/sch/g, 's')
    .replace(/sh|ch/g, 's')
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/qu|q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/w/g, 'v')
    .replace(/y(?=[aeiou])/g, 'i')
    .replace(/g(?=[aeiou])/g, 'g')
    .replace(/gh/g, '');
  return x;
}

/** Ünsüz iskeleti: "sandavic" -> "sndvc", "sandvic" -> "sndvc", "pogaca" -> "pgc" */
export function consonantSkeleton(s) {
  const p = phoneticKey(s);
  if (!p) return '';
  return p
    .split(' ')
    .map((w) => (w.length <= 3 ? w : w[0] + w.slice(1).replace(/[aeiou]/g, '')))
    .join(' ');
}

/** Damerau-Levenshtein mesafesi (bitişik harf yer değiştirmesini tek hata sayar: "lahamcun" <-> "lahmacun" = 1) */
export function lev(a, b) {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (!la) return lb;
  if (!lb) return la;
  const dp = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;
  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[la][lb];
}

/** 2-gram (bigram) Dice katsayısı: harf ekleme/çıkarma ve yazım kaymalarında yüksek tolerans */
export function diceSim(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bg = new Map();
  for (let i = 0; i < a.length - 1; i++) {
    const k = a.slice(i, i + 2);
    bg.set(k, (bg.get(k) || 0) + 1);
  }
  let inter = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const k = b.slice(i, i + 2);
    const n = bg.get(k) || 0;
    if (n > 0) {
      inter++;
      bg.set(k, n - 1);
    }
  }
  return (2 * inter) / (a.length - 1 + (b.length - 1));
}

// 0..1 arası benzerlik. q: arama metni, t: hedef (ikisi de normalize)
const EKLER = new Set(['', 'i', 'u', 'si', 'su', 'ler', 'lar', 'leri', 'lari', 'in', 'un', 'nin', 'nun', 'im', 'um', 'ci', 'cu', 'li', 'lu']);
function kelimeBiçimi(q, w) {
  const kokler = [q];
  const yumusak = { k: 'g', p: 'b', t: 'd', c: 'c' }[q[q.length - 1]];
  if (yumusak && q.length >= 4) kokler.push(q.slice(0, -1) + yumusak);
  return kokler.some((k) => w.startsWith(k) && EKLER.has(w.slice(k.length)));
}

export function wordFuzzySim(rawA, rawB) {
  const a = squashRepeats(rawA);
  const b = squashRepeats(rawB);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxL = Math.max(a.length, b.length);
  const d = lev(a, b);
  let sim = 1 - d / maxL;

  // Fonetik eşleşme ("sandavic" <-> "sandvic", "poaca" <-> "pogaca", "piza" <-> "pizza")
  const pa = phoneticKey(a);
  const pb = phoneticKey(b);
  if (pa && pb) {
    if (pa === pb) sim = Math.max(sim, 0.96);
    else {
      const pd = lev(pa, pb);
      sim = Math.max(sim, (1 - pd / Math.max(pa.length, pb.length)) * 0.96);
    }
  }

  // Ünsüz iskeleti eşleşmesi ("sandavic" -> "sndvc" === "sandvic" -> "sndvc")
  const ca = consonantSkeleton(a);
  const cb = consonantSkeleton(b);
  if (ca.length >= 3 && cb.length >= 3) {
    if (ca === cb) {
      // İlk harf de aynıysa çok güçlü fonetik eşleşme
      sim = Math.max(sim, a[0] === b[0] ? 0.93 : 0.84);
    } else if (ca.length >= 4 && cb.length >= 4 && lev(ca, cb) <= 1 && a[0] === b[0]) {
      sim = Math.max(sim, 0.85);
    }
  }

  // Bigram desteği
  if (maxL >= 4) {
    const ds = diceSim(pa || a, pb || b);
    if (ds >= 0.6) sim = Math.max(sim, ds * 0.92);
  }
  return sim;
}

export function matchScore(q, t) {
  if (!q || !t) return 0;
  const qs = squashRepeats(q);
  const ts = squashRepeats(t);
  if (q === t || qs === ts) return 1;

  if (qs.length >= 3 && !qs.includes(' ')) {
    const tt = ts.split(' ').filter((w) => w && !/\d/.test(w));
    const i = tt.findIndex((w) => kelimeBiçimi(qs, w));
    if (i >= 0) return i === tt.length - 1 ? 0.95 : 0.87;
  }
  if (ts.startsWith(qs) && qs.length >= 3) return ts.length - qs.length >= 4 && !ts.includes(' ') ? 0.82 : 0.93;
  if (qs.startsWith(ts) && ts.length >= 4) return 0.9;

  // Bütün metin fonetik / ünsüz iskeleti kontrolü (tek veya birleşik yazılmış kelimeler: "cigkofte" <-> "cig kofte")
  const qCompact = qs.replace(/ /g, '');
  const tCompact = ts.replace(/ /g, '');
  if (qCompact.length >= 4 && tCompact.length >= 4) {
    if (qCompact === tCompact) return 0.97;
    const cs = wordFuzzySim(qCompact, tCompact);
    if (cs >= 0.82) return cs * 0.95;
  }

  const qt = qs.split(' ').filter(Boolean);
  const tt = ts.split(' ').filter(Boolean);

  // Hedefin tüm kelimeleri sorguda bulanık olarak varsa (sıra fark etmez)
  if (tt.length > 0 && tt.every((w) => qt.some((x) => x === w || (Math.min(x.length, w.length) >= 3 && wordFuzzySim(x, w) >= 0.78)))) {
    return 0.9;
  }
  // Sorgunun tüm kelimeleri hedefte bulanık olarak varsa ("smas burgr" -> "smash burger")
  if (qt.length > 1 && qt.every((x) => tt.some((w) => w.startsWith(x) || (Math.min(x.length, w.length) >= 3 && wordFuzzySim(x, w) >= 0.76)))) {
    return 0.92;
  }
  if (ts.includes(qs) && qs.length >= 4) return 0.82;

  // Kelime bazlı fonetik + Damerau-Levenshtein eşleşmesi
  let best = 0;
  for (const a of qt) {
    if (a.length < 3) continue;
    for (const b of tt) {
      if (b.length < 3) continue;
      let s = wordFuzzySim(a, b);
      // Yazarken öneki tutuyorsa ("sandav" -> "sandvic") kısmi önek toleransı
      if (a.length >= 4 && b.length > a.length) {
        const prefSim = wordFuzzySim(a, b.slice(0, Math.min(b.length, a.length + 1)));
        if (prefSim >= 0.78) s = Math.max(s, prefSim * 0.9);
      }
      if (s > best) best = s;
    }
  }
  if (tt.length > 1 && qt.length === 1) best *= 0.94;
  return best >= 0.66 ? best * 0.9 : 0;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function daDe(word) {
  const s = String(word || '').trim().toLocaleLowerCase('tr-TR');
  const numMatch = s.match(/(\d+)$/);
  if (numMatch) {
    const n = parseInt(numMatch[1], 10);
    const last = n % 10;
    const tens = n % 100;
    if (last === 0) return [10, 30, 40, 60, 90].includes(tens) ? 'da' : 'de';
    return [1, 6, 9].includes(last) ? 'da' : 'de';
  }
  const vowels = s.match(/[aıoueiöüâîû]/g);
  const lastV = vowels ? vowels[vowels.length - 1] : 'e';
  return 'aıouâû'.includes(lastV) ? 'da' : 'de';
}

export function timeAgo(ts, now = Date.now()) {
  const d = Math.max(0, now - ts) / 1000;
  if (d < 60) return 'az önce';
  if (d < 3600) return `${Math.floor(d / 60)} dk önce`;
  if (d < 86400) return `${Math.floor(d / 3600)} saat önce`;
  const days = Math.floor(d / 86400);
  if (days < 30) return `${days} gün önce`;
  if (days < 365) return `${Math.floor(days / 30)} ay önce`;
  return `${Math.floor(days / 365)} yıl önce`;
}

export function fmtDist(m) {
  if (m == null || !isFinite(m)) return '';
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',')} km`;
}

export function fmtNum(x, d = 1) {
  return x.toFixed(d).replace('.', ',');
}

export function fmtCompactCount(n) {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}M+`;
  if (n >= 10000) return `${Math.round(n / 1000)}k+`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k+`;
  if (n >= 100) return `${Math.floor(n / 10) * 10}+`;
  return String(n);
}

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
export function isOpenNow(oh, date = new Date()) {
  if (!oh) return null;
  const s = oh.trim();
  if (s === '24/7') return true;
  const day = date.getDay();
  const mins = date.getHours() * 60 + date.getMinutes();
  let result = null;
  try {
    for (const rule of s.split(';').map((r) => r.trim()).filter(Boolean)) {
      const m = rule.match(/^((?:[A-Z][a-z](?:-[A-Z][a-z])?)(?:,[A-Z][a-z](?:-[A-Z][a-z])?)*)?\s*(.*)$/);
      if (!m) return null;
      const dayPart = m[1];
      const timePart = (m[2] || '').trim();
      let applies = !dayPart;
      if (dayPart) {
        for (const seg of dayPart.split(',')) {
          const [a, b] = seg.split('-');
          const ia = DAYS.indexOf(a);
          const ib = b ? DAYS.indexOf(b) : ia;
          if (ia < 0 || ib < 0) return null;
          if (ia <= ib ? day >= ia && day <= ib : day >= ia || day <= ib) applies = true;
        }
      }
      if (!applies) continue;
      if (/^off$|^closed$/i.test(timePart)) {
        result = false;
        continue;
      }
      if (!timePart) {
        result = true;
        continue;
      }
      let open = false;
      for (const rng of timePart.split(',')) {
        const t = rng.trim().match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
        if (!t) return null;
        const a = +t[1] * 60 + +t[2];
        let b = +t[3] * 60 + +t[4];
        if (b <= a) b += 1440;
        if ((mins >= a && mins < b) || (mins + 1440 >= a && mins + 1440 < b)) open = true;
      }
      result = open;
    }
  } catch {
    return null;
  }
  return result;
}
