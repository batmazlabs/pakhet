// Pakhet arama motoru
// 1) Zararlı / yasa dışı aramalar güvenlik filtresinden geçmez.
// 2) Sorgu, ürün sözlüğüyle eşlenir (yazım hatası toleranslı, bkz. productIndex.js).
// 3) Sonuçlar iki açık gruba ayrılır:
//    - GERÇEK: bir kullanıcının o dükkanda gördüğünü bildirdiği ürünler
//    - TAHMİN: dükkanın türüne / zincirine göre orada genelde bulunan ürünler (bkz. data/assortment.js)
//    "Burada yok" denmiş ürün o dükkan için tahmin edilmez.
import { CATEGORIES, PRODUCT_BY_ID, inSeason, isFoodProduct } from '../data/catalog.js';
import { expectTier, expectReason } from '../data/assortment.js';
import { parseStructuredQuery } from './queryParser.js';
import { resolveCompositionalIntent, toTitleTr } from './intentRouter.js';
import { resolveModelQuery, evaluateStoreForModel } from './modelResolver.js';
import { getLearnedWeightBoost, findSeriesConfirmedPlaces, topicKeyFor } from './learningEngine.js';
import { resolveSkuQuery, evaluateOfferVariant, stableSkuCode } from './skuEngine.js';
import { S, offerInfo, storeScore, productOf, allProducts, absentInfo, customProductId } from './state.js';
import { analyzeItem } from './taxonomy.js';
import { matchProductsIn, matchCategoryKeys, sameStem } from './productIndex.js';
import { checkQuerySafety, logFlaggedQuery } from './safetyFilter.js';
import { norm, squashRepeats, isOpenNow } from './text.js';
import { distance } from './geo.js';

export function matchProducts(q, limit = 8, opts) {
  return matchProductsIn(allProducts(), q, limit, opts);
}
export const matchCategories = matchCategoryKeys;

/** Yazarken canlı öneri & "Bunu mu demek istediniz?" listesi döndürür */
export function suggestProducts(q, limit = 6) {
  const safety = checkQuerySafety(q);
  if (safety.blocked) return { blocked: true, safety, items: [], didYouMean: null, parsed: null, sku: null };
  const parsed = parseStructuredQuery(q);
  const sku = resolveSkuQuery(q);
  let hits = matchProducts(q, limit, { typing: true });
  if (!hits.length && parsed.brand && parsed.coreQuery && parsed.coreQuery !== norm(q)) {
    hits = matchProducts(parsed.coreQuery, limit, { typing: true });
  }
  const items = hits.map((x) => ({ product: x.p, score: x.s, didYouMean: x.didYouMean }));

  // SKU aile/varyant eşleşmesi ("indomi nudıl", "körili indomi nudle") -> en üste net başlık + varyant seçenekleri
  if (sku) {
    const famProd = PRODUCT_BY_ID[sku.productId];
    const topSug = {
      product: {
        ...(famProd || { id: sku.productId, cats: ['market'] }),
        name: sku.displayTitle,
        brandHint: `${sku.category} · #${sku.skuCode}`,
      },
      score: 1.12,
      didYouMean: norm(q) !== norm(sku.displayTitle) && !norm(q).includes(norm(sku.family.name)),
      sku,
    };
    const filtered = items.filter((it) => it.product.id !== sku.productId && norm(it.product.name) !== norm(sku.displayTitle));
    items.length = 0;
    items.push(topSug);
    // Spesifik çeşit yazılmadıysa kardeş çeşitleri hızlı seçim olarak ekle
    if (!sku.variant && sku.family.variants?.length) {
      const base = sku.brand && !norm(sku.family.name).includes(norm(sku.brand))
        ? `${sku.brand} ${sku.family.name}`
        : sku.family.name;
      for (const v of sku.family.variants.slice(0, 3)) {
        const vCode = `${sku.familyCode}${v.suffix}`;
        items.push({
          product: {
            ...(famProd || { id: sku.productId, cats: ['market'] }),
            name: `${base} ${v.label}`,
            brandHint: `${v.label} · #${vCode}`,
          },
          score: 0.96,
          didYouMean: false,
        });
      }
    }
    for (const it of filtered) if (items.length < limit) items.push(it);
  }

  // Marka + model sorgularında ("Merrell Moab 3", "Bosch GSR 12V", "iPhone 18 Pro Max") yazarken boş kalma: markayı ve kategorisini hemen öner
  if (!sku && parsed.brand && (!items.length || parsed.modelTokens?.length)) {
    const title = cleanBrandQueryTitle(q, parsed);
    const brandCats = parsed.brand.cats || [];
    const primaryCatName = CATEGORIES[brandCats[0]]?.name || parsed.brand.name;
    const synthetic = {
      product: { id: null, name: title, cats: brandCats, brandHint: `${parsed.brand.name} · ${primaryCatName}` },
      score: 1.05,
      didYouMean: false,
      isBrandModel: true,
    };
    if (!items.some((it) => norm(it.product.name) === norm(title))) {
      items.unshift(synthetic);
    }
    if (items.length < limit && brandCats.length) {
      const catSet = new Set(brandCats.slice(0, 2));
      for (const p of allProducts()) {
        if (items.length >= limit) break;
        if (p.learned || !p.cats?.some((c) => catSet.has(c))) continue;
        if (items.some((it) => it.product.id === p.id)) continue;
        items.push({ product: p, score: 0.72, didYouMean: false });
      }
    }
  }

  // Bileşimsel Türkçe niyet yönlendiricisi ("Kaşarlı Köfte", "Sabah Gazetesi", "Çelik Bilek çizgi romanı", "iPhone 21 Ultra")
  const intent = !sku ? resolveCompositionalIntent(q) : null;
  if (intent && !(items[0]?.score >= 1.0 && !items[0]?.didYouMean)) {
    if (!items.some((it) => norm(it.product.name) === norm(intent.title))) {
      items.unshift({
        product: { id: null, name: intent.title, cats: intent.cats, brandHint: intent.label },
        score: 1.06,
        didYouMean: false,
        isIntent: true,
      });
    }
  }
  return {
    blocked: false,
    safety: null,
    parsed,
    sku,
    intent,
    didYouMean: hits[0]?.didYouMean ? hits[0].p : null,
    items: items.slice(0, limit),
  };
}

function inBounds(pl, bounds) {
  if (!bounds) return true;
  const [south, west, north, east] = bounds;
  return pl.lat >= south && pl.lat <= north && pl.lon >= west && pl.lon <= east;
}

const nameWords = (pl) => (pl._n ??= squashRepeats(norm(`${pl.name || ''}`))).split(' ');

export const TIER_LABEL = (t) => (t >= 2.8 ? 'Yüksek olasılık' : t >= 2.5 ? 'Büyük ihtimalle var' : t >= 2 ? 'Genelde bulunur' : 'Sormaya değer');

function runCoreSearch(q, from, { sort = 'puan', openNow = false, track = 'all', bounds = null, maxResults = 120, radiusLimitM = null } = {}) {
  const qn = norm(q);
  const qs = squashRepeats(qn);
  const parsed = parseStructuredQuery(q);
  const sku = resolveSkuQuery(q);
  const modelInfo = !sku ? resolveModelQuery(q) : null;
  const intent = !sku ? resolveCompositionalIntent(q) : null;
  const topicKey = topicKeyFor(q, sku?.productId || null);
  const seriesPlaces = modelInfo?.seriesKey ? findSeriesConfirmedPlaces(modelInfo.seriesKey) : new Set();
  const queryCustomId = customProductId(q);
  const catHits = matchCategoryKeys(q);
  let prods = matchProducts(q, 8);
  // SKU ailesi net eşleştiyse ("indomi nudıl", "körili indomi nudle", "knorr çorba") ana ürünü öne al;
  // ancak katalogda zaten birebir özel alt ürün ("kasarli_pogaca", "citir_lahmacun") tam eşleştiyse onu koru!
  if (sku && PRODUCT_BY_ID[sku.productId]) {
    const exactChild = prods[0] && prods[0].s >= 1.0 && !prods[0].didYouMean && !sku.brand && prods[0].p.id !== sku.productId
      && prods[0].p.cats?.some((c) => PRODUCT_BY_ID[sku.productId].cats?.includes(c));
    if (!exactChild) {
      const famP = PRODUCT_BY_ID[sku.productId];
      prods = [{ p: famP, s: 1.08, didYouMean: false, missing: [] }, ...prods.filter((x) => x.p.id !== famP.id)];
    }
  }
  // "eczane", "fırın" gibi dükkan türleri ürün aramasından önce gelir (ürünün tam adı değilse)
  const cats = catHits.length && !sku && !(prods[0]?.s >= 1.04) && (catHits[0].s === 1 || !prods.length) ? catHits : [];
  if (cats.length) prods = [];
  // Marka yalnızca birebir yazıldıysa dikkate alınır ("sneakers" Skechers, "eczane" Eczacıbaşı değildir)
  if (parsed.brand && (cats.length || (!parsed.brandExact && prods.length))) parsed.brand = null;
  if (parsed.brand && !sku && !(prods[0]?.s >= 0.95)) {
    prods = parsed.coreQuery && parsed.coreQuery !== qn ? matchProducts(parsed.coreQuery, 6) : [];
  }
  // Bileşimsel niyet net eşleştiğinde (ör. "Kaşarlı Köfte" yanlışlıkla "Kaşarlı Poğaça"ya kayarsa) kategori dışı zayıf eşleşmeleri ayıkla
  if (intent && !cats.length && !sku && prods.length && !(prods[0].s >= 0.95 && !prods[0].didYouMean)) {
    const intentCatSet = new Set(intent.cats);
    const compatible = prods.filter((x) => x.p.cats?.some((c) => intentCatSet.has(c)));
    if (compatible.length) prods = compatible;
    else prods = [];
  }
  // Dükkan adıyla başlayan arama ("mado", "a101"): yazım hatası tahmini ya da genel öneri üretilmez
  const isNamed = (pl) => { const f = nameWords(pl).join(' '); return f === qs || f.startsWith(`${qs} `); };
  if (qs.length >= 3 && !cats.length && !sku && !(prods[0] && !prods[0].didYouMean) && S.places.some((pl) => pl.name && isNamed(pl))) prods = [];
  const top = prods[0] || null;
  const tax = analyzeItem(parsed.coreQuery || q, { productId: top?.p.id || null });
  const [lat, lon] = from;
  const month = new Date().getMonth() + 1;
  const variant = top ? top.missing : [];
  const maxD = bounds ? Infinity : (radiusLimitM ?? 15000);
  // Mesafe optimizasyonu: yakındaki market/dükkanlar (tahmini bile olsa) uzaktakilerin önüne geçer
  const far = (d) => (bounds ? 0.35 : 1.75) * Math.log(1 + d / 500);

  const near = [];
  for (const pl of S.places) {
    if (S.closedPlaces.has(pl.id) || !inBounds(pl, bounds)) continue;
    const d = distance(lat, lon, pl.lat, pl.lon);
    if (d <= maxD || (radiusLimitM == null && d <= 50000)) near.push({ pl, d });
  }

  const byPlace = new Map();
  const PRI = { offer: 3, infer: 2, place: 1 };
  const put = (r) => {
    const prev = byPlace.get(r.place.id);
    if (!prev || PRI[r.kind] > PRI[prev.kind] || (r.kind === prev.kind && r.rank > prev.rank)) byPlace.set(r.place.id, r);
  };
  const trackOk = (p) => track === 'all' || (track === 'food') === isFoodProduct(p);
  const distOf = new Map(near.map((x) => [x.pl.id, x.d]));

  // 1) GERÇEK kayıtlar (spesifik varyant arandıysa: tam eşleşen teyitli, kardeş varyant teyitliyse yüksek olasılıklı tahmin!)
  for (const { p, s } of prods) {
    if (!trackOk(p)) continue;
    for (const o of S.offersByProduct?.get(p.id) || []) {
      if (o.closed || !distOf.has(o.placeId) || absentInfo(o.placeId, p.id)) continue;
      const pl = S.placeById.get(o.placeId);
      const d = distOf.get(o.placeId);
      const inf = offerInfo(o);
      const sc = inf.score?.score ?? null;
      const notes = o.confirms.map((c) => c.note).filter(Boolean);
      const vEval = sku && sku.productId === p.id ? evaluateOfferVariant(o, sku) : null;
      // Kardeş varyant (ör. Sebzeli 843532b teyitli, kullanıcı Körili 843532c arıyor) -> yüksek olasılıklı tahmin!
      if (vEval && (vEval.match === 'sibling' || vEval.match === 'family')) {
        put({
          kind: 'infer',
          place: pl,
          product: p,
          offer: o,
          inf,
          score: null,
          storeScore: storeScore(pl.id)?.score ?? null,
          d,
          tier: 2.9,
          season: true,
          brandMatch: true,
          siblingMatch: vEval,
          inferReason: vEval.reason,
          rank: 3.35 - far(d),
          open: isOpenNow(pl.hours),
        });
        continue;
      }
      const vHit = variant.length ? notes.find((n) => variant.every((w) => squashRepeats(norm(n)).includes(w))) : null;
      const fresh = { fresh: 1, aging: 0.6, stale: 0.2, none: 0.5 }[inf.fresh.cls];
      const stock = inf.stock?.count > 0 ? 0.5 : inf.stock?.count === 0 ? -0.9 : 0;
      put({ kind: 'offer', place: pl, product: p, offer: o, inf, score: sc, d, tier: 4, variantMatch: vEval, note: vEval?.reason || vHit || notes[notes.length - 1] || '',
        rank: 4 + inf.level.lv * fresh + (sc ? (sc - 3.4) * 1.3 : 0) + stock + (vHit ? 1 : 0) + (s - top.s) * 6 - far(d), open: isOpenNow(pl.hours) });
    }
  }

  // 2) TAHMİN: yalnızca en iyi eşleşen ürün(ler) ve yalnızca o ürünün beklendiği dükkanlar
  const guess = prods.filter((x) => x.s >= top.s - 0.04 && trackOk(x.p)).slice(0, 3);
  const retail = parsed.brand ? [parsed.brand.name, ...(parsed.retailers || [])].map((r) => squashRepeats(norm(r))) : [];
  const exclusiveBrand = Boolean(parsed.brand?.exclusive || modelInfo?.exclusive);
  const brandCats = new Set((parsed.brand?.cats || modelInfo?.cats || []).slice(0, 2));
  const useModel = Boolean(modelInfo && !cats.length && (modelInfo.isSpecificModel || !guess.length));
  const weakPartialGuess = Boolean(top && top.s < 0.9 && (top.missing?.length || 0) >= 1);
  const useIntent = Boolean(intent && !cats.length && (!guess.length || weakPartialGuess) && (track === 'all' || (track === 'food') === intent.isFood));
  const intentRetail = useIntent ? (intent.retailers || []).map((r) => squashRepeats(norm(r))) : [];
  const intentCats = useIntent ? new Set(intent.cats) : null;
  // Paketli gıda sözlüğünden (OpenFoodFacts) öğrenilen ürünler marketlerde sorulabilir; diğer bilinmeyenlerde tahmin yapılmaz
  const packaged = guess.find((x) => String(x.p.id).startsWith('off_'))?.p || null;
  let retailHit = false;
  if (guess.length || retail.length || useIntent || useModel) {
    for (const { pl, d } of near) {
      if (d > maxD || !pl.name) continue;
      // Kullanıcı bu dükkan için tam bu aramayı/ürünü "Burada yok" diye elediyse tekrar önerme!
      if (absentInfo(pl.id, queryCustomId)) continue;
      const learnedBoost = getLearnedWeightBoost(topicKey, pl);
      let tier = 0;
      let prod = null;
      let reason = '';
      for (const { p } of guess) {
        const t = p.learned ? 0 : expectTier(pl, p.id);
        if (t > tier && !absentInfo(pl.id, p.id)) {
          tier = t * learnedBoost;
          prod = p;
          reason = expectReason(pl, p.id);
        }
      }
      if (useModel) {
        const mEval = evaluateStoreForModel(pl, modelInfo, { learnedBoost, seriesConfirmed: seriesPlaces.has(pl.id) });
        if (mEval && mEval.tier > tier) {
          tier = mEval.tier;
          if (mEval.tier >= 2.5) retailHit = true;
          prod = { id: top?.p.id || null, name: toTitleTr(q), cats: modelInfo.cats, track: 'product' };
          reason = mEval.reason;
        } else if (modelInfo.exclusive && !mEval) {
          tier = 0;
          prod = null;
        }
      }
      if (retail.length) {
        const n = nameWords(pl).join(' ');
        const brTag = pl.brand ? squashRepeats(norm(pl.brand)) : '';
        const hit = retail.some((r) => n === r || n.startsWith(`${r} `) || (brTag && (brTag === r || brTag.startsWith(`${r} `))));
        if (hit && tier < 2.5) {
          tier = 2.5 * learnedBoost;
          retailHit = true;
          reason = `${parsed.brand.name} satan mağaza`;
        } else if (exclusiveBrand && !hit) {
          // Özel marka kilidi (Dost -> yalnızca BİM, Birşah -> yalnızca A101, Mis -> yalnızca Şok, Rossmann -> yalnızca Rossmann)
          tier = 0;
          prod = null;
        } else if (!tier && (guess.length ? false : brandCats.has(pl.cat))) {
          tier = 1 * learnedBoost;
          reason = `${CATEGORIES[pl.cat]?.name} · ${parsed.brand.name} sorulabilir`;
        }
        if (tier && !prod) prod = { id: top?.p.id || null, name: cleanBrandQueryTitle(q, parsed), cats: [...brandCats], track: 'product' };
      }
      if (useIntent && (!tier || tier < 2) && !exclusiveBrand) {
        const n = nameWords(pl).join(' ');
        const iHit = intentRetail.some((r) => n === r || n.startsWith(`${r} `));
        if (iHit && tier < 2.5) {
          tier = 2.5 * learnedBoost;
          prod = { id: null, name: intent.title, cats: intent.cats, track: intent.isFood ? 'food' : 'product' };
          reason = `${intent.label} · zincir mağaza`;
        } else if (intentCats.has(pl.cat)) {
          const iTier = (pl.cat === intent.cats[0] ? 2 : 1.5) * learnedBoost;
          if (iTier > tier) {
            tier = iTier;
            prod = { id: null, name: intent.title, cats: intent.cats, track: intent.isFood ? 'food' : 'product' };
            reason = intent.reason;
          }
        }
      }
      if (!tier && packaged && pl.cat === 'market') {
        tier = 1;
        prod = packaged;
        reason = 'Paketli ürün · marketlerde sorulabilir';
      }
      if (!tier) continue;
      const season = !prod.id || inSeason(prod, month);
      put({ kind: 'infer', place: pl, product: prod, score: null, storeScore: storeScore(pl.id)?.score ?? null, d, tier, season, brandMatch: tier >= 2.5, inferReason: reason,
        rank: tier * 0.9 - far(d) - (season ? 0 : 1.2), open: isOpenNow(pl.hours) });
    }
  }

  // 3) Dükkan türü ve dükkan adı
  const catSet = new Set(cats.map((c) => c.k));
  const qw = qs.split(' ').filter(Boolean);
  const strongProduct = top?.s >= 0.9;
  for (const { pl, d } of near) {
    if (!pl.name && !catSet.has(pl.cat)) continue;
    const ss = storeScore(pl.id)?.score ?? null;
    if (catSet.has(pl.cat)) {
      put({ kind: 'place', place: pl, d, score: ss, tier: 0, rank: (ss ? (ss - 3.6) * 0.6 : 0) + (pl.name ? 0.5 : 0) - far(d), open: isOpenNow(pl.hours) });
      continue;
    }
    if (qs.length < 3) continue;
    const w = nameWords(pl);
    const full = w.join(' ');
    const starts = full === qs || full.startsWith(`${qs} `);
    const hit = strongProduct ? starts : starts || qw.every((x) => w.some((y) => (x.length >= 3 ? y.startsWith(x) || sameStem(x, y) : x === y)));
    if (hit) put({ kind: 'place', place: pl, d, score: ss, tier: 0, rank: (starts ? 1.5 : 0.6) - far(d), open: isOpenNow(pl.hours) });
  }

  let list = [...byPlace.values()];
  if (retailHit) list = list.filter((r) => r.tier !== 1); // markayı satan mağaza varken belirsiz öneri gösterme
  if (openNow) list = list.filter((r) => r.open !== false);
  if (sort === 'yakin') list.sort((a, b) => a.d - b.d);
  else if (sort === 'puan') {
    const g = (r) => (r.kind === 'offer' ? (r.score != null ? 2 : 1) : 0);
    list.sort((a, b) => g(b) - g(a) || (b.score ?? 0) - (a.score ?? 0) || b.rank - a.rank);
  } else list.sort((a, b) => b.rank - a.rank);

  let inferN = 0;
  let placeN = 0;
  list = list.filter((r) => (r.kind === 'infer' ? inferN++ < 40 : r.kind === 'place' ? placeN++ < 40 : true)).slice(0, maxResults);
  return {
    blocked: false,
    safety: null,
    didYouMean: top?.didYouMean ? top.p : null,
    parsed,
    intent,
    modelInfo,
    sku: sku || (top ? { skuCode: stableSkuCode(top.p.id), productId: top.p.id, familyCode: stableSkuCode(top.p.id), variant: null, displayTitle: top.p.name, category: tax?.domainName || '' } : null),
    products: prods.filter((x) => x.s >= top.s - 0.25).map((x) => x.p),
    cats: cats.map((c) => c.k),
    taxonomy: tax,
    results: list,
    variant,
    canExpand: Boolean(prods.length || cats.length || parsed.brand || intent || modelInfo || qs.length >= 3),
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
  if (!first.canExpand) return first;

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
  if (!parsed?.brand) return toTitleTr(raw);
  // Kullanıcı alt ürün hattı yazdıysa ("iPhone 18 Pro Max", "Galaxy S26 Ultra", "Tsuyosa") kendi adını koru
  if (!norm(raw).includes(norm(parsed.brand.name))) return toTitleTr(raw);
  const parts = [parsed.brand.name, ...parsed.modelTokens.map((m) => (/^(pro|max|ultra|mini)$/i.test(m) ? m[0].toUpperCase() + m.slice(1).toLowerCase() : m.toUpperCase()))];
  if (parsed.gender) parts.push(parsed.gender);
  if (parsed.coreQuery && norm(parsed.coreQuery) !== norm(raw)) parts.push(parsed.coreQuery);
  return parts.join(' ').trim() || toTitleTr(raw);
}

export function productName(id) {
  return productOf(id).name;
}
