// Pakhet Model Kodu, Seri Ailesi & Yetkili Bayi Önceliklendirme Motoru
// Örnekler:
// - "BEKO BM 4144 bulaşık makinesi" -> brand: Beko, modelCode: "BM 4144", seriesKey: "beko|bm", dealer: ["beko"], chains: ["mediamarkt","teknosa","vatan","evkur"], cats: ["beyaz_esya","elektronik"]
// - "Rossmann Advent Calendar" -> brand: Rossmann/Isana, exclusive: true, dealer: ["rossmann"], cats: ["kozmetik"]
// - "Dyson V15 HEPA filtre" -> brand: Dyson, modelCode: "V15", seriesKey: "dyson|v", dealer: ["dyson"], chains: ["mediamarkt","teknosa"], cats: ["beyaz_esya","elektronik"]
// - "HP 652 siyah kartuş" -> brand: HP, modelCode: "652", seriesKey: "hp|652", cats: ["elektronik","kirtasiye"]
// - "CR2032 saat pili" -> modelCode: "CR2032", seriesKey: "pil|cr2032", cats: ["elektronik","elektrik","kuyumcu","market"]
import { CATEGORIES } from '../data/catalog.js';
import { norm, squashRepeats } from './text.js';

const sq = (s) => squashRepeats(norm(s || ''));

// Marka -> Yetkili Bayi & Çok Markalı Zincir & Varsayılan Kategoriler
const DEALER_MATRIX = [
  {
    brand: 'Beko',
    syn: ['beko'],
    dealers: ['beko'],
    chains: ['mediamarkt', 'teknosa', 'vatan', 'evkur', 'koctas'],
    cats: ['beyaz_esya', 'elektronik', 'avm'],
    exclusive: false,
  },
  {
    brand: 'Arçelik',
    syn: ['arcelik'],
    dealers: ['arcelik'],
    chains: ['mediamarkt', 'teknosa', 'vatan', 'evkur'],
    cats: ['beyaz_esya', 'elektronik', 'avm'],
    exclusive: false,
  },
  {
    brand: 'Vestel',
    syn: ['vestel', 'regal'],
    dealers: ['vestel', 'regal'],
    chains: ['mediamarkt', 'teknosa', 'vatan', 'evkur'],
    cats: ['beyaz_esya', 'elektronik', 'avm'],
    exclusive: false,
  },
  {
    brand: 'Bosch',
    syn: ['bosch', 'siemens', 'profilo'],
    dealers: ['bosch', 'siemens', 'profilo'],
    chains: ['mediamarkt', 'teknosa', 'vatan', 'koctas', 'bauhaus', 'evkur'],
    cats: ['beyaz_esya', 'yapi_market', 'hirdavat', 'elektronik'],
    exclusive: false,
  },
  {
    brand: 'Samsung',
    syn: ['samsung', 'galaxy'],
    dealers: ['samsung'],
    chains: ['mediamarkt', 'teknosa', 'vatan', 'evkur'],
    cats: ['elektronik', 'telefoncu', 'beyaz_esya', 'avm'],
    exclusive: false,
  },
  {
    brand: 'LG',
    syn: ['lg'],
    dealers: ['lg'],
    chains: ['mediamarkt', 'teknosa', 'vatan', 'evkur'],
    cats: ['beyaz_esya', 'elektronik', 'avm'],
    exclusive: false,
  },
  {
    brand: 'Apple',
    syn: ['apple', 'iphone', 'ipad', 'macbook', 'airpods', 'airtag'],
    dealers: ['troy', 'gurgenc', 'apple'],
    chains: ['mediamarkt', 'teknosa', 'vatan'],
    cats: ['telefoncu', 'elektronik', 'avm'],
    exclusive: false,
  },
  {
    brand: 'Dyson',
    syn: ['dyson', 'airwrap', 'supersonic'],
    dealers: ['dyson'],
    chains: ['mediamarkt', 'teknosa', 'boyner'],
    cats: ['beyaz_esya', 'elektronik', 'avm'],
    exclusive: false,
  },
  {
    brand: 'Shark',
    syn: ['shark', 'ninja'],
    dealers: ['shark'],
    chains: ['mediamarkt', 'teknosa', 'boyner'],
    cats: ['beyaz_esya', 'elektronik', 'avm'],
    exclusive: false,
  },
  {
    brand: 'Philips',
    syn: ['philips', 'rowenta', 'tefal', 'braun', 'fakir', 'arzum', 'karaca', 'grundig'],
    dealers: ['philips', 'tefal', 'karaca', 'fakir', 'arzum'],
    chains: ['mediamarkt', 'teknosa', 'vatan', 'evkur', 'boyner'],
    cats: ['beyaz_esya', 'elektronik', 'zuccaciye'],
    exclusive: false,
  },
  {
    brand: 'Daikin',
    syn: ['daikin', 'mitsubishi', 'baymak', 'demirdokum', 'vaillant', 'eca', 'buderus', 'viessmann'],
    dealers: ['daikin', 'mitsubishi', 'baymak', 'demirdokum', 'vaillant', 'eca', 'buderus'],
    chains: ['koctas', 'bauhaus', 'mediamarkt', 'teknosa'],
    cats: ['tesisat', 'beyaz_esya', 'yapi_market', 'hirdavat'],
    exclusive: false,
  },
  {
    brand: 'HP',
    syn: ['hp', 'canon', 'epson', 'brother', 'xerox'],
    dealers: ['hp', 'canon', 'epson'],
    chains: ['mediamarkt', 'teknosa', 'vatan', 'd&r'],
    cats: ['elektronik', 'kirtasiye'],
    exclusive: false,
  },
  {
    brand: 'Rossmann',
    syn: ['rossmann', 'rossman', 'isana', 'domol', 'alterra', 'advent calendar', 'advent calender'],
    dealers: ['rossmann'],
    chains: [],
    cats: ['kozmetik'],
    exclusive: true,
  },
  {
    brand: 'Gratis',
    syn: ['gratis', 'beaulis', 'benri', 'bee beauty', 'eklips'],
    dealers: ['gratis'],
    chains: [],
    cats: ['kozmetik'],
    exclusive: true,
  },
  {
    brand: 'Watsons',
    syn: ['watsons', 'watson'],
    dealers: ['watsons'],
    chains: [],
    cats: ['kozmetik'],
    exclusive: true,
  },
  {
    brand: 'Decathlon',
    syn: ['decathlon', 'quechua', 'forclaz', 'kalenji', 'kipsta', 'btwin', 'domyos'],
    dealers: ['decathlon'],
    chains: [],
    cats: ['spor'],
    exclusive: true,
  },
  {
    brand: 'IKEA',
    syn: ['ikea', 'billy', 'kallax', 'malm', 'markus', 'frakta', 'istad', 'blahaj'],
    dealers: ['ikea'],
    chains: [],
    cats: ['mobilya', 'zuccaciye'],
    exclusive: true,
  },
  {
    brand: 'LEGO',
    syn: ['lego', 'technic'],
    dealers: ['lego'],
    chains: ['toyzz shop', 'armagan', 'd&r', 'nezih', 'migros'],
    cats: ['oyuncak', 'kitapci', 'avm'],
    exclusive: false,
  },
];

// Alfanümerik model kodu kalıpları: "BM 4144", "GSR 120-LI", "V15", "CR2032", "HP 652", "18 Pro Max", "6144 I", "42172"
const TWO_PART_MODEL_RE = /\b([a-z]{1,4})[\s\-]?(\d{2,5}[a-z]{0,3})\b/i;
const PURE_NUM_MODEL_RE = /\b(\d{3,6})\b/;

/**
 * Serbest metin sorgudan spesifik model kodu, seri ailesi ve 3 katmanlı bayi/zincir rotasını çıkarır.
 */
export function resolveModelQuery(rawQuery) {
  const qNorm = norm(rawQuery || '');
  const q = sq(rawQuery);
  if (!q || q.length < 3) return null;
  const words = q.split(' ').filter(Boolean);

  let dealer = null;
  for (const d of DEALER_MATRIX) {
    if (d.syn.some((s) => (s.includes(' ') ? q.includes(s) : words.includes(s)))) {
      dealer = d;
      break;
    }
  }

  let modelCode = '';
  let seriesPrefix = '';
  // Rakam tekrarlarını (4144, 6144, 2032) bozmamak için model kodunu squashRepeats UYGULAMADAN qNorm üzerinden çıkar!
  const m2 = qNorm.match(TWO_PART_MODEL_RE);
  if (m2) {
    const p1 = m2[1].toLowerCase();
    const p2 = m2[2].toLowerCase();
    // Ölçü birimlerini (500ml, 250g, 2lt, 3m) model kodu sanma!
    if (!/^(ml|gr|kg|lt|cm|mm|mt|gb|tb|tl|dk|saat)$/.test(p1) && !/^(ml|gr|kg|lt|cm|mm)$/.test(p2)) {
      modelCode = `${m2[1].toUpperCase()} ${m2[2].toUpperCase()}`.trim();
      seriesPrefix = p1;
    }
  }
  if (!modelCode && dealer) {
    const mNum = qNorm.match(PURE_NUM_MODEL_RE);
    if (mNum) {
      modelCode = mNum[1];
      seriesPrefix = mNum[1].slice(0, 2);
    }
  }

  // Pil / teknik parça standart kodları (CR2032, SR626SW, H7, E27, 5W30 vb.)
  const isBatteryCode = /\b(cr\d{4}|sr\d{3,4}\w*|lr\d{2,3}|ag\d{1,2})\b/i.test(qNorm);
  if (isBatteryCode && !dealer) {
    const bc = qNorm.match(/\b(cr\d{4}|sr\d{3,4}\w*|lr\d{2,3}|ag\d{1,2})\b/i)[1].toUpperCase();
    return {
      brand: '',
      modelCode: bc,
      seriesKey: `pil|${bc.toLowerCase()}`,
      seriesPrefix: bc.toLowerCase(),
      dealers: [],
      chains: ['mediamarkt', 'teknosa', 'koctas', 'migros'],
      cats: ['elektronik', 'elektrik', 'kuyumcu', 'market'],
      exclusive: false,
      isSpecificModel: true,
      topicKey: `pil:${bc.toLowerCase()}`,
    };
  }

  if (!dealer && !modelCode) return null;

  const brandKey = dealer ? sq(dealer.brand) : '';
  const seriesKey = brandKey && seriesPrefix
    ? `${brandKey}|${seriesPrefix}`
    : brandKey
      ? `${brandKey}|genel`
      : modelCode
        ? `model|${sq(modelCode)}`
        : '';

  return {
    brand: dealer?.brand || '',
    modelCode,
    seriesKey,
    seriesPrefix,
    dealers: dealer?.dealers || [],
    chains: dealer?.chains || [],
    cats: dealer?.cats || [],
    exclusive: Boolean(dealer?.exclusive),
    isSpecificModel: Boolean(modelCode || dealer?.exclusive),
    topicKey: seriesKey || brandKey || sq(modelCode),
  };
}

/**
 * Bir dükkanı 3 kademeli bayi/zincir/esnaf önceliğine göre skorlar.
 * Dönüş: { tier, prob, badge, reason } veya null.
 */
export function evaluateStoreForModel(pl, modelInfo, { learnedBoost = 1, seriesConfirmed = false } = {}) {
  if (!pl || !modelInfo) return null;
  const n = sq(pl.name || '');
  const br = sq(pl.brand || '');
  const matchesAny = (arr) => arr.some((k) => {
    const kk = sq(k);
    return kk && (n === kk || n.startsWith(`${kk} `) || n.includes(` ${kk}`) || br === kk || br.startsWith(`${kk} `));
  });

  const isDealer = matchesAny(modelInfo.dealers);
  const isChain = !isDealer && matchesAny(modelInfo.chains);
  const catIdx = modelInfo.cats.indexOf(pl.cat);

  if (modelInfo.exclusive && !isDealer) return null;

  let tier = 0;
  let baseProb = 0;
  let badge = '';
  let reason = '';

  if (seriesConfirmed) {
    tier = 2.95;
    baseProb = 91;
    badge = 'Kardeş seri teyitli';
    reason = `${modelInfo.brand || 'Bu seri'} ürünleri burada daha önce doğrulandı`;
  } else if (isDealer) {
    tier = 2.9;
    baseProb = 86;
    badge = modelInfo.exclusive ? 'Özel zincir şubesi' : 'Yetkili bayi';
    reason = modelInfo.modelCode
      ? `${modelInfo.brand} yetkili satış noktası · ${modelInfo.modelCode} teşhir/depo stoğu olabilir`
      : `${modelInfo.brand} şubesi · mağaza içi stok kontrolüne değer`;
  } else if (isChain) {
    tier = 2.55;
    baseProb = 70;
    badge = 'Zincir mağaza';
    reason = `${modelInfo.brand} satan zincir şubesi · online bitse de şube stoğu çıkabilir`;
  } else if (catIdx >= 0) {
    tier = catIdx === 0 ? 2.0 : 1.6;
    baseProb = catIdx === 0 ? 58 : 48;
    badge = 'Bölge esnafı';
    const catName = CATEGORIES[pl.cat]?.name || 'Dükkan';
    reason = `${catName} · ${modelInfo.brand || modelInfo.modelCode} veya muadili sorulabilir`;
  }

  if (!tier) return null;
  const adjustedTier = Math.min(3.1, Math.max(1.0, tier * learnedBoost));
  const prob = Math.min(95, Math.max(25, Math.round(baseProb * Math.pow(learnedBoost, 0.7))));
  return { tier: adjustedTier, prob, badge, reason };
}
