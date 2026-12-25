// Ürün sözlüğü: 550+ ürünün adları ve eş anlamlıları bir kez normalleştirilir, sorgu yalnızca bu sözlükle
// karşılaştırılır (dükkanlarla değil). Bu yüzden arama, bölgede kaç dükkan olursa olsun anında döner.
import { CATEGORIES } from '../data/catalog.js';
import { norm, squashRepeats, phoneticKey, consonantSkeleton, lev } from './text.js';

const sq = (s) => squashRepeats(norm(s));
const STOP = new Set(['ve', 'ile', 'icin', 'en', 'yakin', 'nerede', 'nerde', 'var', 'mi', 'bir', 'acik', 'ucuz', 'iyi', 'taze', 'fiyat', 'fiyati', 'satan', 'yer', 'bulunur', 'lazim', 'ariyorum']);
const EK = new Set(['i', 'u', 'si', 'su', 'ler', 'lar', 'leri', 'lari', 'in', 'un', 'nin', 'nun', 'im', 'um', 'yi', 'yu', 'e', 'a', 'cik']);

/** İki kelime aynı kökün çekimi mi? (cıvata–cıvatası, kilit–kilidi, ayakkabı–ayakkabısı) */
export function sameStem(a, b) {
  if (a === b) return true;
  const [k, u] = a.length <= b.length ? [a, b] : [b, a];
  if (k.length < 3) return false;
  const soft = { k: 'g', p: 'b', t: 'd', c: 'c' }[k[k.length - 1]];
  if (k.length >= 6 && u === `${k}s`) return true; // sneaker / sneakers
  return (u.startsWith(k) && EK.has(u.slice(k.length))) || (k.length >= 4 && soft && u.startsWith(k.slice(0, -1) + soft) && EK.has(u.slice(k.length)));
}

const memo = new Map();
function shape(w) {
  let v = memo.get(w);
  if (!v) memo.set(w, (v = { ph: phoneticKey(w), sk: consonantSkeleton(w) }));
  return v;
}

/** Yazım hatası benzerliği (0–1). Kısa kelimelerde sıkıdır: "çay" asla "cat" olmaz. */
export function typoSim(a, b) {
  if (a === b) return 1;
  const n = Math.min(a.length, b.length);
  const m = Math.max(a.length, b.length);
  if (n < 4 || m - n > 3) return 0;
  const A = shape(a);
  const B = shape(b);
  if (A.ph === B.ph) return 0.93;
  if (A.ph[0] !== B.ph[0]) return 0;
  if (n >= 5 && m - n <= 2 && A.sk === B.sk) return 0.87;
  const d = Math.min(lev(a, b), lev(A.ph, B.ph));
  const max = m <= 5 ? 1 : m <= 8 ? 2 : 3;
  if (d > max) return 0;
  const s = 1 - d / m;
  return s >= 0.72 ? s * 0.95 : 0;
}

let idx = null;
function termsOf(p) {
  const out = [];
  const add = (txt, w) => {
    const t = sq(txt);
    if (t.length < 2 || out.some((x) => x.t === t)) return;
    out.push({ t, words: t.split(' '), w });
  };
  const bare = String(p.name).replace(/\([^)]*\)/g, ' ');
  add(bare, 1);
  if (out[0]) out[0].main = true;
  // "Cips, çikolata & bisküvi" → üç ayrı ürün adı gibi de aranabilir; parantez içi yalnızca zayıf ipucudur
  const alts = (t) => t.split(/[&,/()]| ve /).map((x) => x.trim()).filter((x) => x.length > 2);
  if (alts(bare).length > 1) for (const x of alts(bare)) add(x, 0.9);
  for (const m of String(p.name).match(/\([^)]*\)/g) || []) for (const x of alts(m)) add(x, 0.7);
  for (const s of p.syn || []) add(s, 0.95);
  return out;
}

export function buildIndex(products) {
  const words = new Set();
  const items = products.map((p) => {
    const terms = termsOf(p);
    for (const t of terms) for (const w of t.words) words.add(w);
    return { p, terms };
  });
  idx = { n: products.length, items, words: [...words] };
  return idx;
}

/** Sorgu kelimesinin sözlükteki karşılıkları: kelime -> benzerlik. Birebir/çekim varsa yazım hatası aranmaz. */
function wordHits(tok, typing) {
  const exact = new Map();
  for (const w of idx.words) if (w === tok) exact.set(w, 1); else if (sameStem(tok, w)) exact.set(w, 0.97);
  if (typing && tok.length >= 3) for (const w of idx.words) if (!exact.has(w) && w.startsWith(tok)) exact.set(w, 0.9);
  if (exact.size && !(typing && [...exact.values()].every((v) => v === 0.9))) return { hits: exact, typo: false };
  const near = new Map(exact);
  for (const w of idx.words) {
    if (near.has(w)) continue;
    const s = typoSim(tok, w);
    if (s) near.set(w, s * 0.92);
  }
  return { hits: near, typo: !exact.size };
}

/**
 * Sorguyu ürünlerle eşler. Türkçede asıl isim sondadır ("kaşarlı poğaça" bir poğaçadır):
 * son kelime üründe karşılık bulmalı, öndekiler çeşit bilgisidir.
 * @returns {{ p, s, didYouMean, missing: string[] }[]}
 */
export function matchProductsIn(products, q, limit = 8, { typing = false } = {}) {
  if (!idx || idx.n !== products.length) buildIndex(products);
  const qs = sq(q);
  if (qs.length < 2) return [];
  let toks = qs.split(' ').filter((w) => !STOP.has(w));
  // sondaki ölçü / model numarası asıl isim olamaz ("vida 5", "moab 3")
  while (toks.length > 1 && /^\d+$|^.$/.test(toks[toks.length - 1])) toks.pop();
  if (!toks.length) toks = qs.split(' ');
  const joined = toks.join(' ');
  const compact = toks.join('');
  const H = toks.map((t, i) => wordHits(t, typing && i === toks.length - 1));
  const last = toks.length - 1;
  const out = [];

  for (const { p, terms } of idx.items) {
    let best = 0;
    let typo = false;
    // öndeki kelimeler (çeşit, renk, ölçü) ürünün herhangi bir adında geçebilir
    const known = toks.map((_, i) => {
      let m = 0;
      for (const t of terms) for (const w of t.words) m = Math.max(m, H[i].hits.get(w) || 0);
      return m;
    });
    for (const t of terms) {
      let s = 0;
      let tp = false;
      if (t.t === joined) s = 1.1;
      else if (t.words.length > 1 && t.words.join('') === compact) s = 1.08;
      else if (typing && t.t.startsWith(joined)) s = 1.02 - Math.min(0.06, (t.t.length - joined.length) * 0.003);
      else {
        const headW = t.words[t.words.length - 1];
        const h = H[last].hits.get(headW) || 0;
        if (h) {
          const others = toks.length > 1 ? known.slice(0, last).reduce((a, b) => a + (b >= 0.7 ? 1 : 0), 0) / last : 1;
          const inTerm = t.words.slice(0, -1).filter((w) => !toks.some((_, i) => i < last && H[i].hits.has(w))).length;
          s = h * (0.7 + 0.28 * others) - Math.min(0.16, inTerm * (toks.length > 1 ? 0.05 : 0.07));
          tp = H[last].typo || (others > 0 && H.slice(0, last).some((x) => x.typo && x.hits.size));
          if (t.words.length === toks.length && t.words.every((w, i) => H[i].hits.get(w) >= 0.97)) s = Math.max(s, 1.05);
        } else if (toks.length > 1 && t.words.length < toks.length && t.words.every((w) => toks.some((_, i) => (H[i].hits.get(w) || 0) >= 0.97))) {
          s = 0.74; // ürün adı sorgunun içinde geçiyor ("beyran çorbası", "matkap kiralama")
        } else if (t.main && toks.length === 1 && t.words.length > 1 && H[0].hits.get(t.words[0]) >= 0.97 && t.words[0] === toks[0]) {
          s = 0.76; // ilk kelime ("usb" → USB bellek)
        }
      }
      s *= t.w;
      if (s > best) {
        best = s;
        typo = tp;
      }
    }
    if (best >= 0.6) out.push({ p, s: best, didYouMean: typo, missing: toks.filter((_, i) => known[i] < 0.7) });
  }
  out.sort((a, b) => b.s - a.s || a.p.name.length - b.p.name.length);
  if (!out.length) return out;
  const floor = Math.max(0.6, out[0].s - 0.4);
  return out.filter((x) => x.s >= floor).slice(0, limit);
}

const CAT_SYN = {
  market: ['bakkal', 'süpermarket', 'market'], kuafor: ['berber', 'kuaför', 'güzellik salonu'], akaryakit: ['benzinlik', 'benzin istasyonu', 'petrol', 'akaryakıt'],
  restoran: ['restoran', 'restaurant', 'lokanta'], kafe: ['kafe', 'cafe', 'kahveci'], eczane: ['eczane', 'nöbetçi eczane'], hirdavat: ['hırdavatçı', 'nalbur'],
  firin: ['fırın', 'ekmekçi', 'ekmek fırını'], pastane: ['pastane', 'pastahane'], ayakkabi: ['ayakkabıcı', 'ayakkabı mağazası'], telefoncu: ['telefoncu', 'cep telefoncu'],
  kitapci: ['kitapçı', 'kitabevi'], cicekci: ['çiçekçi'], kebapci: ['kebapçı', 'ocakbaşı'], donerci: ['dönerci'], pideci: ['pideci', 'lahmacuncu'], pizzaci: ['pizzacı'],
  balikci: ['balıkçı'], anahtarci: ['anahtarcı', 'çilingir'], terzi: ['terzi'], optik: ['gözlükçü', 'optik'], kuyumcu: ['kuyumcu'], petshop: ['petshop', 'pet shop'], oto_servis: ['oto servis', 'lastikçi', 'oto tamir'],
  kirtasiye: ['kırtasiye', 'fotokopici'], avm: ['avm', 'alışveriş merkezi'], bufe: ['büfe', 'tekel'], kasap: ['kasap'], manav: ['manav'], kuruyemis: ['kuruyemişçi', 'aktar', 'baharatçı'], spor: ['spor mağazası'],
};
let catIdx = null;
/** Sorgu bir dükkan türü mü? ("eczane", "hırdavatçı", "berber") */
export function matchCategoryKeys(q) {
  const qs = sq(q);
  if (qs.length < 3) return [];
  catIdx ||= Object.entries(CATEGORIES).map(([k, c]) => ({ k, names: [...new Set([c.name, ...String(c.name).split(/[&,/()]/), ...(CAT_SYN[k] || [])].map(sq).filter((x) => x.length > 2))] }));
  const exact = catIdx.filter((c) => c.names.some((n) => n === qs || sameStem(n, qs))).map((c) => c.k);
  if (exact.length) return exact.map((k) => ({ k, s: 1 }));
  return catIdx.map((c) => ({ k: c.k, s: Math.max(...c.names.map((n) => (n.includes(' ') ? 0 : typoSim(qs, n)))) })).filter((x) => x.s >= 0.84).sort((a, b) => b.s - a.s).slice(0, 2);
}
