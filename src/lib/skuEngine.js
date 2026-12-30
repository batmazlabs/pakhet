// Pakhet SKU Aile / Varyant & Fonetik Çözümleyici
//
// Kullanıcının yanlış yazsa bile ne demek istediğini anlar ("indomi nudıl", "körili indomi nudle", "knor mercimek"),
// benzersiz ürün aile koduna (ör. 843532) ve varyant koduna (ör. 843532c = Körili) eşler.
// Ayrıca bir dükkanda aynı ailenin başka bir varyantı (843532b Sebzeli) teyitliyse,
// istenen varyant (843532c Körili) için "burada Sebzeli teyitli, Körili olasılığı yüksek" sinyali üretir.
import { SKU_FAMILIES, SKU_BY_PRODUCT_ID } from '../data/skuFamilies.js';
import { norm, squashRepeats } from './text.js';
import { typoSim, sameStem } from './productIndex.js';

const sq = (s) => squashRepeats(norm(s));

/** Herhangi bir ürün kimliği için kararlı 6 haneli benzersiz SKU aile kodu üretir. */
export function stableSkuCode(productId, variantSuffix = '') {
  if (!productId) return '';
  const fam = SKU_BY_PRODUCT_ID[productId];
  if (fam) return `${fam.code}${variantSuffix || ''}`;
  // Kararlı FNV-1a tabanlı 6 haneli kod (100000..799999 aralığında, elle verilen 8xxxxx aileleriyle çakışmaz)
  let h = 2166136261;
  const s = String(productId);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const num = 100000 + (Math.abs(h >>> 0) % 700000);
  return `${num}${variantSuffix || ''}`;
}

export function familyOfProduct(productId) {
  return SKU_BY_PRODUCT_ID[productId] || null;
}

function tokenMatchScore(qWords, phrase) {
  const pw = sq(phrase).split(' ').filter(Boolean);
  if (!pw.length) return 0;
  let sum = 0;
  for (const target of pw) {
    let best = 0;
    for (const qw of qWords) {
      if (qw === target || sameStem(qw, target)) {
        best = 1;
        break;
      }
      if (target.length >= 4 && qw.length >= 4) {
        const ts = typoSim(qw, target);
        if (ts > best) best = ts;
      }
    }
    if (best < 0.76) return 0;
    sum += best;
  }
  return sum / pw.length;
}

function matchBrandInFamily(qWords, qFull, fam) {
  let best = null;
  let bestScore = 0;
  for (const b of fam.brands || []) {
    for (const al of [b.name, ...(b.aliases || [])]) {
      const aNorm = sq(al);
      if (!aNorm) continue;
      let sc = 0;
      if (qFull === aNorm || qFull.includes(` ${aNorm} `) || qFull.startsWith(`${aNorm} `) || qFull.endsWith(` ${aNorm}`)) {
        sc = 1.0;
      } else {
        sc = tokenMatchScore(qWords, aNorm);
      }
      if (sc > bestScore) {
        bestScore = sc;
        best = b.name;
      }
    }
  }
  return bestScore >= 0.8 ? { name: best, score: bestScore } : null;
}

function matchVariantInFamily(qWords, qFull, fam) {
  let best = null;
  let bestScore = 0;
  for (const v of fam.variants || []) {
    for (const term of [v.label, ...(v.terms || [])]) {
      const tNorm = sq(term);
      if (!tNorm) continue;
      let sc = 0;
      if (qFull === tNorm || qFull.includes(` ${tNorm} `) || qFull.startsWith(`${tNorm} `) || qFull.endsWith(` ${tNorm}`)) {
        sc = 1.0;
      } else {
        sc = tokenMatchScore(qWords, tNorm);
      }
      if (sc > bestScore) {
        bestScore = sc;
        best = v;
      }
    }
  }
  return bestScore >= 0.8 ? { variant: best, score: bestScore } : null;
}

/**
 * Kullanıcı sorgusunu (yazım hatalı olsa bile) SKU ailesine, markaya ve alt varyanta çözer.
 * Örnekler:
 *   "indomi nudıl"       -> { family: 843532 Hazır Noodle, brand: "Indomie", variant: null, skuCode: "843532" }
 *   "körili indomi nudle"-> { family: 843532 Hazır Noodle, brand: "Indomie", variant: 843532c Körili, skuCode: "843532c" }
 */
export function resolveSkuQuery(rawQuery) {
  const qFull = sq(rawQuery || '');
  if (qFull.length < 2) return null;
  const qWords = qFull.split(' ').filter(Boolean);

  let bestFam = null;
  let bestScore = 0;
  let bestBrand = null;
  let bestVar = null;

  for (const fam of SKU_FAMILIES) {
    let termScore = 0;
    for (const term of [fam.name, ...(fam.terms || [])]) {
      const sc = tokenMatchScore(qWords, term);
      if (sc > termScore) termScore = sc;
    }
    const brandHit = matchBrandInFamily(qWords, qFull, fam);
    const varHit = matchVariantInFamily(qWords, qFull, fam);

    // Aile eşleşmesi için ya ürün terimi güçlü eşleşmeli ya da aileye özgü marka + bağlam eşleşmeli
    const combined = termScore > 0
      ? termScore + (brandHit ? 0.25 : 0) + (varHit ? 0.18 : 0)
      : (brandHit && brandHit.score >= 0.88 && (fam.brands.some((b) => b.name === brandHit.name && fam.terms.some((t) => sq(t) === sq(brandHit.name))) || varHit))
        ? brandHit.score * 0.9 + (varHit ? 0.22 : 0)
        : 0;

    if (combined > bestScore && combined >= 0.8) {
      bestScore = combined;
      bestFam = fam;
      bestBrand = brandHit?.name || null;
      bestVar = varHit?.variant || null;
    }
  }

  if (!bestFam) return null;
  const skuCode = `${bestFam.code}${bestVar ? bestVar.suffix : ''}`;
  const baseName = bestBrand && !norm(bestFam.name).includes(norm(bestBrand))
    ? `${bestBrand} ${bestFam.name}`
    : bestFam.name;
  const displayTitle = bestVar ? `${baseName} · ${bestVar.label}` : baseName;

  return {
    family: bestFam,
    productId: bestFam.productId,
    familyCode: bestFam.code,
    variant: bestVar,
    variantCode: bestVar ? `${bestFam.code}${bestVar.suffix}` : null,
    skuCode,
    brand: bestBrand,
    category: bestFam.category,
    displayTitle,
    score: bestScore,
  };
}

/**
 * Bir dükkandaki teyitli ürün kaydının (offer) aranan spesifik varyantla ilişkisini inceler:
 *  - 'exact'   : Aranan varyant (ör. 843532c Körili) bu dükkanda doğrudan teyitli!
 *  - 'sibling' : Aynı ailenin başka bir varyantı (ör. 843532b Sebzeli) teyitli -> aranan varyant için yüksek olasılık!
 *  - 'family'  : Aile teyitli ama varyant belirtilmemiş -> aranan varyant sorulabilir (yüksek olasılık).
 */
export function evaluateOfferVariant(offer, skuInfo) {
  if (!offer || !skuInfo?.family) return null;
  if (!skuInfo.variant) {
    return { match: 'exact', code: skuInfo.skuCode, label: skuInfo.family.name, reason: '' };
  }
  const reqCode = skuInfo.variantCode;
  const reqVar = skuInfo.variant;
  const confirms = offer.confirms || [];
  const stockLog = offer.stockLog || [];
  const allNotes = [
    ...confirms.map((c) => ({ v: c.variantCode || '', note: c.note || '' })),
    ...stockLog.map((s) => ({ v: s.variantCode || '', note: s.note || '' })),
  ];

  // 1) Doğrudan istenen varyant (843532c) teyitli mi?
  for (const x of allNotes) {
    if (x.v && x.v === reqCode) {
      return { match: 'exact', code: reqCode, label: reqVar.label, reason: `${reqVar.label} (${reqCode}) teyitli` };
    }
    if (x.note) {
      const nw = sq(x.note).split(' ').filter(Boolean);
      if (tokenMatchScore(nw, reqVar.label) >= 0.8 || (reqVar.terms || []).some((t) => tokenMatchScore(nw, t) >= 0.82)) {
        return { match: 'exact', code: reqCode, label: reqVar.label, reason: `${reqVar.label} (${reqCode}) teyitli` };
      }
    }
  }

  // 2) Kardeş varyant (ör. 843532b Sebzeli) teyitli mi?
  for (const x of allNotes) {
    if (x.v && x.v.startsWith(skuInfo.familyCode) && x.v !== reqCode) {
      const suf = x.v.slice(skuInfo.familyCode.length);
      const sib = (skuInfo.family.variants || []).find((v) => v.suffix === suf);
      if (sib) {
        return {
          match: 'sibling',
          confirmedCode: x.v,
          confirmedLabel: sib.label,
          requestedCode: reqCode,
          requestedLabel: reqVar.label,
          reason: `Burada ${sib.label} (${x.v}) teyitli · ${reqVar.label} olma olasılığı yüksek`,
        };
      }
    }
    if (x.note) {
      const nw = sq(x.note).split(' ').filter(Boolean);
      for (const sib of skuInfo.family.variants || []) {
        if (sib.suffix === reqVar.suffix) continue;
        if (tokenMatchScore(nw, sib.label) >= 0.8 || (sib.terms || []).some((t) => tokenMatchScore(nw, t) >= 0.82)) {
          const sibCode = `${skuInfo.familyCode}${sib.suffix}`;
          return {
            match: 'sibling',
            confirmedCode: sibCode,
            confirmedLabel: sib.label,
            requestedCode: reqCode,
            requestedLabel: reqVar.label,
            reason: `Burada ${sib.label} (${sibCode}) teyitli · ${reqVar.label} olma olasılığı yüksek`,
          };
        }
      }
    }
  }

  // 3) Aile teyitli ama çeşit belirtilmemiş
  return {
    match: 'family',
    confirmedCode: skuInfo.familyCode,
    confirmedLabel: skuInfo.family.name,
    requestedCode: reqCode,
    requestedLabel: reqVar.label,
    reason: `Bu dükkanda ${skuInfo.family.name} teyitli · ${reqVar.label} çeşidi yüksek olasılıkla var`,
  };
}
