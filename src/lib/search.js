// Pakhet Hata Toleranslı, Fonetik & Çok Katmanlı Akıllı Arama ve Tahmin Motoru
// 1) Zararlı / yasa dışı aramaları güvenlik filtresinden geçirir (0-PII inceleme kaydı).
// 2) Yazarken "Bunu mu demek istediniz?" (sandavic / sandiviçç -> Sandviç) fonetik öneri sunar.
// 3) Kullanıcı onayı azken bile:
//    - Topluluk teyitli ürünler
//    - Marka / zincir / dükkan adı / OSM menü & mutfak etiketi çıkarımları (brandRules)
//    - Kategori ve taksonomi çıkarımları
//    ile sıfır boş ekran garantisi + otomatik ölçek genişletme (auto-zoom-out) sağlar.
import { CATEGORIES, inSeason, isFoodProduct } from '../data/catalog.js';
import { inferBrandProfile } from '../data/brandRules.js';
import { parseStructuredQuery } from './queryParser.js';
import { S, offerInfo, storeScore, productOf, allProducts } from './state.js';
import { analyzeItem } from './taxonomy.js';
import { checkQuerySafety, logFlaggedQuery } from './safetyFilter.js';
import { norm, squashRepeats, matchScore, wordFuzzySim, isOpenNow } from './text.js';
import { distance } from './geo.js';

const syn = (p) => [p.name, ...(p.syn || [])].map(norm);

/**
 * Yazarken "Bunu mu demek istediniz?" destekli hassas + fonetik ürün eşleştirici:
 * - Birebir isim eşleşmesi (ör. "lahmacun" -> "Lahmacun") daima 1. sırada.
 * - Tekrarlı harfler, sesli düşmesi ve telaffuz farkları ("sandavic", "sandiviçç", "poaca", "smas burgr")
 *   otomatik yakalanır ve `didYouMean: true` etiketiyle öne çıkarılır.
 */
export function matchProducts(q, limit = 8) {
  const qn = norm(q);
  const qs = squashRepeats(qn);
  if (qs.length < 2) return [];
  const all = allProducts();
  const scored = [];
  const qWords = qs.split(' ').filter(Boolean);

  for (const p of all) {
    const nm = norm(p.name);
    const nms = squashRepeats(nm);
    const nmWords = nms.split(' ').filter(Boolean);
    let best = 0;
    let fuzzyOnly = false;

    if (nm === qn || nms === qs) {
      best = 1.08;
    } else if (nms.startsWith(qs)) {
      best = nmWords.length === 1 ? 1.0 : 0.96 - Math.min(0.04, (nms.length - qs.length) * 0.002);
    } else if (qWords.length === 1 && nmWords.some((w) => w.startsWith(qs))) {
      const exactW = nmWords.some((w) => w === qs);
      best = exactW ? 0.94 : 0.9;
    } else if (qWords.length > 1 && qWords.every((qw) => nmWords.some((nw) => nw.startsWith(qw)))) {
      best = 0.95;
    } else {
      for (const t of syn(p)) {
        const ts = squashRepeats(t);
        if (ts === qs) {
          best = Math.max(best, 1.02);
          fuzzyOnly = false;
          continue;
        }
        if (ts.startsWith(qs) && qs.length >= 3) {
          best = Math.max(best, 0.92);
          continue;
        }
        const s = matchScore(qs, ts);
        if (s > best) {
          best = s;
          fuzzyOnly = !ts.includes(qs) && !qs.includes(ts);
        }
      }
      // Ek tek-kelime fonetik kontrol ("sandavic" -> "sandvic", "piza" -> "pizza")
      if (best < 0.72 && qWords.length === 1 && qs.length >= 3) {
        for (const w of nmWords) {
          const fs = wordFuzzySim(qs, w);
          if (fs >= 0.72) {
            const adj = fs * (nmWords.length === 1 ? 0.95 : 0.89);
            if (adj > best) {
              best = adj;
              fuzzyOnly = true;
            }
          }
        }
      }
    }

    if (best >= 0.62) {
      const canonicalPrefix = nms === qs || nms.startsWith(qs) || (qWords.length === 1 && nmWords.some((w) => w.startsWith(qs))) || (qWords.length > 1 && qWords.every((qw) => nmWords.some((nw) => nw.startsWith(qw))));
      scored.push({
        p,
        s: best,
        didYouMean: !canonicalPrefix,
        words: nmWords.length,
        len: nm.length,
      });
    }
  }

  scored.sort((a, b) => b.s - a.s || a.words - b.words || a.len - b.len);
  if (!scored.length) return [];
  const top = scored[0].s;
  const floor = Math.max(0.62, top - 0.24);
  return scored.filter((x) => x.s >= floor).slice(0, limit);
}

/** Yazarken canlı öneri & "Bunu mu demek istediniz?" listesi döndürür */
export function suggestProducts(q, limit = 6) {
  const safety = checkQuerySafety(q);
  if (safety.blocked) return { blocked: true, safety, items: [], didYouMean: null, parsed: null };
  const parsed = parseStructuredQuery(q);
  let hits = matchProducts(q, limit);
  if (!hits.length && parsed.brand && parsed.coreQuery && parsed.coreQuery !== norm(q)) {
    hits = matchProducts(parsed.coreQuery, limit);
  }
  const topDidYouMean = hits.length && hits[0].didYouMean ? hits[0].p : null;
  return {
    blocked: false,
    safety: null,
    parsed,
    didYouMean: topDidYouMean,
    items: hits.map((x) => ({
      product: x.p,
      score: x.s,
      didYouMean: x.didYouMean,
    })),
  };
}

export function matchCategories(q) {
  const qs = squashRepeats(norm(q));
  if (qs.length < 2) return [];
  const out = [];
  for (const [k, c] of Object.entries(CATEGORIES)) {
    const cn = norm(c.name);
    const s = Math.max(matchScore(qs, cn), matchScore(qs, cn.split(' ')[0]));
    if (s >= 0.72) out.push({ k, s });
  }
  return out.sort((a, b) => b.s - a.s).slice(0, 3);
}

function variantTokens(qn, prods) {
  const words = new Set(prods.flatMap((x) => syn(x.p).flatMap((t) => t.split(' '))));
  return qn.split(' ').filter((w) => w.length >= 2 && !words.has(w));
}

function inBounds(pl, bounds) {
  if (!bounds) return true;
  const [south, west, north, east] = bounds;
  return pl.lat >= south && pl.lat <= north && pl.lon >= west && pl.lon <= east;
}

/**
 * Bir dükkanın adı, markası veya OSM mutfak/etiket bilgisi aranan ürünlerle ne kadar örtüşüyor?
 * (Soğuk başlangıçta kullanıcı puanı olmasa bile yüksek kaliteli tahmin üretir.)
 */
function placeBrandOrTagBoost(pl, prods, qn, tax) {
  const prof = inferBrandProfile(pl);
  if (prof) {
    for (const { p } of prods) {
      if (prof.products.has(p.id)) {
        return { hit: true, boost: 0.75, reason: 'Marka & menü tahmini' };
      }
    }
    if (qn.length >= 3 && prof.tags.some((tg) => matchScore(qn, tg) >= 0.76)) {
      return { hit: true, boost: 0.65, reason: 'Mağaza ürün gamı tahmini' };
    }
  }
  // Doğrudan dükkan adında veya OSM cuisine/brand etiketinde ürün kelimesi geçiyorsa (ör. "Ali Usta Lahmacun", "Sandviç Evi")
  const pHay = norm(`${pl.name || ''} ${pl.cuisine || ''} ${pl.brand || ''}`);
  if (pHay && qn.length >= 3) {
    for (const { p } of prods.slice(0, 2)) {
      const pName = norm(p.name);
      const firstWord = pName.split(' ')[0];
      if ((firstWord.length >= 4 && pHay.includes(firstWord)) || matchScore(pName, pHay) >= 0.8) {
        return { hit: true, boost: 0.9, reason: 'Dükkan adı & menü eşleşmesi' };
      }
    }
    if (!prods.length && matchScore(qn, pHay) >= 0.78) {
      return { hit: true, boost: 0.8, reason: 'Dükkan adı eşleşmesi' };
    }
  }
  if (tax?.cats?.includes(pl.cat)) {
    return { hit: false, boost: 0, reason: 'Kategori tahmini' };
  }
  return { hit: false, boost: 0, reason: 'Kategori tahmini' };
}

function runCoreSearch(q, from, { sort = 'puan', openNow = false, track = 'all', bounds = null, maxResults = 120, radiusLimitM = null } = {}) {
  const qn = norm(q);
  const parsed = parseStructuredQuery(q);
  let prods = matchProducts(q, 8);
  if (!prods.length && parsed.brand && parsed.coreQuery && parsed.coreQuery !== qn) {
    prods = matchProducts(parsed.coreQuery, 6);
  }
  const cats = prods.length ? [] : matchCategories(parsed.coreQuery || q);
  const tax = analyzeItem(parsed.coreQuery || q, { productId: prods[0]?.p.id || null });
  if (parsed.brand?.cats?.length) {
    tax.cats = [...new Set([...parsed.brand.cats, ...(tax.cats || [])])].slice(0, 6);
  }
  const [lat, lon] = from;
  const vt = variantTokens(qn, prods);
  const month = new Date().getMonth() + 1;

  const placeOk = (pl) => pl && !S.closedPlaces.has(pl.id) && inBounds(pl, bounds);
  const openState = (pl) => isOpenNow(pl.hours);

  const byPlace = new Map();
  const putResult = (r) => {
    const prev = byPlace.get(r.place.id);
    if (!prev) {
      byPlace.set(r.place.id, r);
      return;
    }
    const prevPri = prev.kind === 'offer' ? 3 : prev.kind === 'place' ? 2 : prev.brandMatch ? 1 : 0;
    const curPri = r.kind === 'offer' ? 3 : r.kind === 'place' ? 2 : r.brandMatch ? 1 : 0;
    if (curPri > prevPri || (curPri === prevPri && (r.score ?? r.rank ?? 0) > (prev.score ?? prev.rank ?? 0))) {
      byPlace.set(r.place.id, r);
    }
  };

  const offerMaxD = bounds ? Infinity : (radiusLimitM ?? 50000);
  const inferMaxD = bounds ? Infinity : (radiusLimitM ?? 15000);

  // 0. Marka + Model sorgusuysa (ör. "Merrel Moab 3 kadın ayakkabı") yetkili/zincir perakendecileri önceliklendir!
  if (parsed.brand) {
    const targetCats = new Set([...parsed.cats, ...(prods[0]?.p?.cats || [])]);
    const retList = parsed.retailers || [];
    const inferredProd = {
      id: prods[0]?.p?.id || null,
      name: cleanBrandQueryTitle(q, parsed),
      cats: [...targetCats],
      track: 'product',
    };
    let brandAdded = 0;
    for (const pl of S.places) {
      if (brandAdded >= 60 && bounds) break;
      if (!placeOk(pl)) continue;
      const pnm = norm(`${pl.name || ''} ${pl.brand || ''}`);
      const isRetailerHit = retList.some((rt) => pnm.includes(norm(rt))) || pnm.includes(norm(parsed.brand.name));
      const catHit = targetCats.has(pl.cat);
      if (!isRetailerHit && !catHit) continue;
      const d = distance(lat, lon, pl.lat, pl.lon);
      if (d > inferMaxD) continue;
      const ss = storeScore(pl.id)?.score ?? null;
      const rank = (isRetailerHit ? 1.45 : 0.45) + (ss ? (ss - 3.6) * 0.4 : 0) - (bounds ? 0.2 : 1.25) * Math.log(1 + d / 1000);
      putResult({
        kind: 'infer',
        place: pl,
        product: inferredProd,
        score: null,
        storeScore: ss,
        d,
        rank,
        season: true,
        brandMatch: true,
        inferReason: isRetailerHit ? `${parsed.brand.name} yetkili/zincir mağaza tahmini` : `${parsed.brand.name} · ${CATEGORIES[pl.cat]?.name || 'Mağaza'} tahmini`,
        open: openState(pl),
      });
      brandAdded++;
    }
  }

  for (const { p, s: ms } of prods) {
    const rel = (ms - prods[0].s) * 8;
    if (track === 'food' && !isFoodProduct(p)) continue;
    if (track === 'product' && isFoodProduct(p)) continue;
    const have = new Set();

    // 1. Topluluk teyitli kayıtlar (O(1) indeks)
    const prodOffers = S.offersByProduct?.get(p.id) || [];
    for (const o of prodOffers) {
      if (o.closed) continue;
      const pl = S.placeById.get(o.placeId);
      if (!placeOk(pl)) continue;
      const d = distance(lat, lon, pl.lat, pl.lon);
      if (d > offerMaxD) continue;
      have.add(pl.id);
      const ci = p.cats.indexOf(pl.cat);
      const catFit = ci < 0 ? -0.6 : -ci * 0.25;
      const inf = offerInfo(o);
      const fresh = { fresh: 1, aging: 0.6, stale: 0.2, none: 0.5 }[inf.fresh.cls];
      const sc = inf.score?.score ?? null;
      const notes = o.confirms.map((c) => c.note).filter(Boolean);
      const vHit = vt.length ? notes.find((n) => vt.every((w) => norm(n).includes(w))) : null;
      const stockBoost = inf.stock?.count > 0 ? 0.55 : inf.stock?.count === 0 ? -0.9 : 0;
      const rank = inf.level.lv * 1.1 * fresh + (sc ? (sc - 3.4) * 1.35 : 0) + 1.6 + stockBoost + (vHit ? 1 : 0) + rel + catFit - (bounds ? 0.25 : 1.3) * Math.log(1 + d / 1000);
      putResult({ kind: 'offer', place: pl, product: p, offer: o, inf, score: sc, d, rank, note: vHit || notes[notes.length - 1] || '', open: openState(pl) });
    }

    // 2. Marka / Dükkan Adı / OSM Menü + Kategori Tahmini (sıfır boş ekran için)
    if (p === prods[0].p || ms >= 0.9) {
      const season = inSeason(p, month);
      let inferAdded = 0;
      for (const pl of S.places) {
        if (inferAdded >= 90 && bounds) break;
        if (!placeOk(pl) || have.has(pl.id)) continue;
        const bm = placeBrandOrTagBoost(pl, [prods[0], { p, s: ms }], qn, tax);
        const catOk = p.cats.includes(pl.cat);
        if (!catOk && !bm.hit) continue;
        const d = distance(lat, lon, pl.lat, pl.lon);
        if (d > inferMaxD) continue;
        const ss = storeScore(pl.id)?.score ?? null;
        const catPen = catOk ? p.cats.indexOf(pl.cat) * 0.14 : 0.25;
        const rank = 0.3 + bm.boost + (ss ? (ss - 3.6) * 0.4 : 0) - (bounds ? 0.25 : 1.35) * Math.log(1 + d / 1000) - (season ? 0 : 1.2) - catPen + rel;
        putResult({
          kind: 'infer',
          place: pl,
          product: p,
          score: null,
          storeScore: ss,
          d,
          rank,
          season,
          brandMatch: bm.hit,
          inferReason: bm.reason,
          open: openState(pl),
        });
        inferAdded++;
      }
    }
  }

  // 3. Kütüphanede birebir ürün yoksa taksonomi + marka etiketi çıkarımı
  if (!prods.length && !cats.length && qn.length >= 2) {
    const fallbackCats = tax.cats?.length ? tax.cats : ['market', 'avm', 'restoran', 'kafe'];
    const inferredProd = { id: null, name: q.trim(), cats: fallbackCats, track: tax.track };
    let inferAdded = 0;
    for (const pl of S.places) {
      if (inferAdded >= 80) break;
      if (!placeOk(pl)) continue;
      if (track === 'food' && !CATEGORIES[pl.cat]?.food) continue;
      if (track === 'product' && CATEGORIES[pl.cat]?.food) continue;
      const bm = placeBrandOrTagBoost(pl, [], qn, tax);
      const catOk = fallbackCats.includes(pl.cat);
      if (!catOk && !bm.hit) continue;
      const d = distance(lat, lon, pl.lat, pl.lon);
      if (d > inferMaxD) continue;
      const ss = storeScore(pl.id)?.score ?? null;
      const rank = 0.2 + bm.boost - (bounds ? 0.2 : 1.3) * Math.log(1 + d / 1000) - (catOk ? fallbackCats.indexOf(pl.cat) * 0.14 : 0.2);
      putResult({
        kind: 'infer',
        place: pl,
        product: inferredProd,
        score: null,
        storeScore: ss,
        d,
        rank,
        season: true,
        brandMatch: bm.hit,
        inferReason: bm.reason,
        open: openState(pl),
      });
      inferAdded++;
    }
  }

  for (const { k } of cats) {
    for (const pl of S.places) {
      if (!placeOk(pl) || pl.cat !== k) continue;
      const d = distance(lat, lon, pl.lat, pl.lon);
      if (!bounds && d > (radiusLimitM ?? 25000)) continue;
      const ss = storeScore(pl.id)?.score ?? null;
      putResult({ kind: 'place', place: pl, d, score: ss, rank: (ss ? (ss - 3.6) * 0.6 : 0) - (bounds ? 0.2 : 0.8) * Math.log(1 + d / 1000), open: openState(pl) });
    }
  }

  if (qn.length >= 3) {
    const minS = prods.length || cats.length ? 0.86 : 0.72;
    for (const pl of S.places) {
      if (!placeOk(pl) || !pl.name || byPlace.has(pl.id)) continue;
      const s = matchScore(qn, norm(pl.name));
      if (s < minS) continue;
      const d = distance(lat, lon, pl.lat, pl.lon);
      putResult({ kind: 'place', place: pl, d, score: storeScore(pl.id)?.score ?? null, rank: s * 2 - (bounds ? 0.1 : 0.8) * Math.log(1 + d / 1000), open: openState(pl) });
    }
  }

  let list = [...byPlace.values()];
  if (openNow) list = list.filter((r) => r.open !== false);

  if (sort === 'yakin') {
    list.sort((a, b) => a.d - b.d);
  } else if (sort === 'puan') {
    list.sort((a, b) => {
      const aHas = a.kind === 'offer' && a.score != null ? 4 : a.kind === 'offer' ? 3 : a.brandMatch ? 2 : a.storeScore != null ? 1 : 0;
      const bHas = b.kind === 'offer' && b.score != null ? 4 : b.kind === 'offer' ? 3 : b.brandMatch ? 2 : b.storeScore != null ? 1 : 0;
      if (bHas !== aHas) return bHas - aHas;
      const sa = a.score ?? a.storeScore ?? 0;
      const sb = b.score ?? b.storeScore ?? 0;
      if (sb !== sa) return sb - sa;
      const ca = a.inf?.count || 0;
      const cb = b.inf?.count || 0;
      if (cb !== ca) return cb - ca;
      return a.d - b.d;
    });
  } else {
    list.sort((a, b) => b.rank - a.rank);
  }

  let inferN = 0;
  list = list.filter((r) => r.kind !== 'infer' || inferN++ < 35).slice(0, maxResults);
  const didYouMean = prods.length && prods[0].didYouMean ? prods[0].p : null;
  return {
    blocked: false,
    safety: null,
    didYouMean,
    parsed,
    products: prods.map((x) => x.p),
    cats: cats.map((c) => c.k),
    taxonomy: tax,
    results: list,
    variant: vt,
    inViewport: Boolean(bounds),
    autoExpanded: false,
    expandedRadiusKm: null,
  };
}

/**
 * Ana arama girişi:
 * - Güvenlik filtresi uygular.
 * - Görünür harita alanında (bounds) veya yakında sonuç çıkmazsa, sonuç bulana kadar
 *   ölçeği otomatik genişleterek (6 km -> 25 km -> 80 km -> tüm kayıtlı dükkanlar) öneri sunar.
 */
export function search(q, from, opts = {}) {
  const safety = checkQuerySafety(q);
  if (safety.blocked) {
    logFlaggedQuery(safety, 'search');
    return {
      blocked: true,
      safety,
      didYouMean: null,
      products: [],
      cats: [],
      taxonomy: null,
      results: [],
      variant: [],
      inViewport: Boolean(opts.bounds),
      autoExpanded: false,
      expandedRadiusKm: null,
    };
  }

  const first = runCoreSearch(q, from, opts);
  if (first.results.length > 0 || opts.noAutoExpand) return first;

  // Boş ekran kalmasın: kademeli ölçek genişletme (6 km -> 25 km -> 80 km -> sınırsız)
  for (const rKm of [6, 25, 80, Infinity]) {
    const wider = runCoreSearch(q, from, {
      ...opts,
      bounds: null,
      radiusLimitM: rKm === Infinity ? Infinity : rKm * 1000,
    });
    if (wider.results.length > 0) {
      const farthest = Math.max(...wider.results.slice(0, 12).map((r) => r.d));
      return {
        ...wider,
        inViewport: false,
        autoExpanded: true,
        expandedRadiusKm: Math.max(1, Math.round(farthest / 1000)),
      };
    }
  }
  return first;
}

function cleanBrandQueryTitle(raw, parsed) {
  if (!parsed?.brand) return raw.trim();
  const parts = [parsed.brand.name, ...parsed.modelTokens.map((m) => m.toUpperCase())];
  if (parsed.gender) parts.push(parsed.gender);
  if (parsed.coreQuery && norm(parsed.coreQuery) !== norm(raw)) parts.push(parsed.coreQuery);
  return parts.join(' ').trim() || raw.trim();
}

export function productName(id) {
  return productOf(id).name;
}
