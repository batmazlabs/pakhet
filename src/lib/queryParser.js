// Evrensel Marka + Model + Cinsiyet + Nitelik + Ürün Ayrıştırıcısı (Query Parser)
// Örnekler:
// - "Merrel Moab 3 kadın ayakkabı" -> brand: Merrell, gender: kadın, model: "Moab 3", cats: ['spor','ayakkabi','avm']
// - "Bosch GSR 120 şarjlı matkap" -> brand: Bosch, model: "GSR 120", cats: ['hirdavat','yapi_market']
// - "kaşarlı poğaça" -> brand: null, coreQuery: "kaşarlı poğaça"
import { GLOBAL_BRANDS, GENDER_ATTRS, COLOR_SIZE_ATTRS } from '../data/globalBrands.js';
import { norm, squashRepeats, wordFuzzySim } from './text.js';

/**
 * Serbest metin sorgusunu marka, model kodu, cinsiyet, renk/özellik ve temel ürün çekirdeğine ayırır.
 */
export function parseStructuredQuery(rawQuery) {
  const clean = String(rawQuery || '').trim();
  const qn = norm(clean);
  const qs = squashRepeats(qn);
  if (!qs || qs.length < 2) {
    return { raw: clean, brand: null, modelTokens: [], gender: null, attrs: [], coreQuery: qn, cats: [], retailers: [] };
  }

  const words = qs.split(' ').filter(Boolean);
  let matchedBrand = null;
  let matchedBrandTokens = new Set();
  let bestBrandScore = 0;

  for (const br of GLOBAL_BRANDS) {
    const candidates = [br.name, ...(br.syn || [])].map((x) => squashRepeats(norm(x))).filter(Boolean);
    for (const c of candidates) {
      const cWords = c.split(' ');
      if (cWords.length > 1) {
        if (qs.includes(c)) {
          const score = 1.05 + cWords.length * 0.05;
          if (score > bestBrandScore) {
            bestBrandScore = score;
            matchedBrand = br;
            matchedBrandTokens = new Set(cWords);
          }
        }
      } else {
        for (const w of words) {
          if (w.length < 3 || c.length < 3) continue;
          const sim = w === c ? 1.0 : (Math.abs(w.length - c.length) <= 2 ? wordFuzzySim(w, c) : 0);
          // Kısa kelimelerde (3-4 harf) yanlış marka eşleşmesini engelle (ör. "cat" vs "cay")
          const minReq = c.length <= 4 ? 0.99 : c.length <= 6 ? 0.84 : 0.78;
          if (sim >= minReq && sim > bestBrandScore) {
            bestBrandScore = sim;
            matchedBrand = br;
            matchedBrandTokens = new Set([w]);
          }
        }
      }
    }
  }

  let gender = null;
  const attrs = [];
  const modelTokens = [];
  const remaining = [];

  for (const w of words) {
    if (matchedBrandTokens.has(w)) continue;
    if (!gender && GENDER_ATTRS.has(w)) {
      gender = w;
      continue;
    }
    if (COLOR_SIZE_ATTRS.has(w)) {
      attrs.push(w);
      continue;
    }
    // Model kodları (ör. "3", "530", "16", "gsr", "5w30", "moab", "v15", "pro", "max")
    if (/^[a-z]*\d+[a-z0-9]*$/.test(w) || /^(pro|max|ultra|lite|plus|mini|air|gt|gtx|se)$/.test(w)) {
      modelTokens.push(w);
      continue;
    }
    remaining.push(w);
  }

  return {
    raw: clean,
    brand: matchedBrand,
    brandExact: bestBrandScore >= 0.99,
    gender,
    attrs,
    modelTokens,
    coreQuery: remaining.join(' ') || qn,
    cats: matchedBrand?.cats || [],
    retailers: matchedBrand?.retailers || [],
    domain: matchedBrand?.domain || '',
  };
}
