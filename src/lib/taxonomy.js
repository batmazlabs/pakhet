// Otomatik Ürün & Çağrı Taksonomi Motoru + Kendi Kendini Güncelleyen Kütüphane
// Her serbest metin girdisini çok katmanlı kategori ağacına ayırır,
// uygun dükkan kategorilerini çıkarır ve kullanıcının baskın uzmanlık ön ekini belirler.
import { norm } from './text.js';
import { CATEGORIES, PRODUCT_BY_ID } from '../data/catalog.js';

export const DOMAINS = {
  otomotiv: {
    id: 'otomotiv', name: 'Otomotiv & Motor', prefix: 'Otomotiv', costume: 'otomotiv', track: 'product', icon: '⚙️',
    cats: ['oto_parca', 'oto_servis', 'akaryakit', 'bisiklet'],
    rules: [
      { sub: 'Aydınlatma · Far Ampulü', kw: ['far', 'ampul', 'h7', 'h4', 'h1', 'xenon', 'stop lambasi'] },
      { sub: 'Bakım · Yağ & Sıvı', kw: ['motor yagi', '5w30', '5w 30', '10w40', 'antifriz', 'cam suyu', 'zincir yagi', 'castrol', 'motul'] },
      { sub: 'Yedek Parça', kw: ['balata', 'fren', 'filtre', 'polen', 'triger', 'buji', 'aku', 'silecek', 'bijon', 'kriko', 'egzoz', 'tampon', 'ayna', 'oto', 'araba', 'arac', 'golf', 'clio', 'corolla', 'bmw', 'mercedes', 'fiat', 'renault', 'ford', 'honda', 'motosiklet', 'kask', 'vizor'] },
    ],
  },
  hirdavat: {
    id: 'hirdavat', name: 'Hırdavat & Yapı', prefix: 'Hırdavat', costume: 'hirdavat', track: 'product', icon: '🔩',
    cats: ['hirdavat', 'yapi_market', 'tesisat', 'elektrik', 'boya', 'anahtarci'],
    rules: [
      { sub: 'Bağlantı Elemanı · Cıvata & Vida', kw: ['civata', 'somun', 'vida', 'dubel', 'bulon', 'pul', 'percin'] },
      { sub: 'Tesisat & İklimlendirme', kw: ['klima', 'gider borusu', 'drenaj', 'musluk', 'batarya', 'sifon', 'taharet', 'teflon', 'pvc', 'pimas', 'fleks', 'kombi', 'tesisat'] },
      { sub: 'Elektrik & Aydınlatma', kw: ['led ampul', 'priz', 'sigorta', 'kablo', 'nyaf', 'ttr', 'izole bant', 'uzatma'] },
      { sub: 'Boya, Kilit & El Aletleri', kw: ['silikon', 'mastik', 'wd40', 'wd 40', 'pas sokucu', 'matkap', 'boya', 'rulo', 'firca', 'zimpara', 'kilit', 'barel', 'anahtar', 'pense', 'tornavida', 'alyan', 'yapistirici', 'epoksi', 'fitil', 'nalbur', 'hirdavat'] },
    ],
  },
  kozmetik: {
    id: 'kozmetik', name: 'Kozmetik & Bakım', prefix: 'Kozmetik', costume: 'kozmetik', track: 'product', icon: '💄',
    cats: ['kozmetik', 'eczane', 'market', 'kuafor'],
    rules: [
      { sub: 'Sezonluk Set · Advent Calendar', kw: ['advent', 'calendar', 'yilbasi takvimi', 'hediye seti'] },
      { sub: 'Kişisel Bakım · Deodorant', kw: ['deodorant', 'roll on', 'rollon', 'rexona', 'nivea', 'dove', 'axe', 'ter onleyici'] },
      { sub: 'Cilt & Güneş Bakımı', kw: ['gunes kremi', 'spf', 'serum', 'retinol', 'nemlendirici', 'cleanser', 'cerave', 'la roche', 'misel', 'lip balm', 'dudak'] },
      { sub: 'Makyaj, Parfüm & Saç', kw: ['parfum', 'ruj', 'maskara', 'rimel', 'fondoten', 'oje', 'aseton', 'sampuan', 'kuru sampuan', 'sac boyasi', 'rossmann', 'gratis', 'watsons', 'sephora', 'flormar', 'maybelline', 'loreal', 'tiras', 'jilet', 'kolonya', 'dis macunu'] },
    ],
  },
  yayin: {
    id: 'yayin', name: 'Yayın & Kitap', prefix: 'Yayın', costume: 'yayin', track: 'product', icon: '📚',
    cats: ['kitapci', 'bufe', 'kirtasiye', 'kuafor'],
    rules: [
      { sub: 'Dergi · Yat & Denizcilik', kw: ['yacht', 'yat dergisi', 'motor boat', 'denizcilik'] },
      { sub: 'Dergi · Otomobil & Teknoloji', kw: ['autoshow', 'oto haber', 'otomobil dergisi', 'chip dergi', 'bilim teknik'] },
      { sub: 'Çizgi Roman & Manga', kw: ['manga', 'cizgi roman', 'one piece', 'marvel', 'dc comics'] },
      { sub: 'Dergi & Gazete', kw: ['dergi', 'dergisi', 'sayisi', 'gazete', 'bulmaca', 'sudoku', 'vogue', 'elle', 'national geographic', 'kafa', 'ot dergi'] },
      { sub: 'Kitap & Sınav Yayını', kw: ['kitap', 'roman', 'yks', 'lgs', 'kpss', 'ales', 'tyt', 'ayt', 'test kitabi', 'atlas', 'sozluk'] },
    ],
  },
  elektronik: {
    id: 'elektronik', name: 'Elektronik & Teknoloji', prefix: 'Elektronik', costume: 'elektronik', track: 'product', icon: '📱',
    cats: ['telefoncu', 'elektronik', 'elektrik'],
    rules: [
      { sub: 'Şarj & Kablo', kw: ['usb', 'type c', 'lightning', 'sarj', 'adaptor', 'powerbank', 'hdmi', 'ethernet', 'cat6', 'otg'] },
      { sub: 'Telefon Aksesuarı', kw: ['ekran koruyucu', 'kirilmaz cam', 'kilif', 'magsafe', 'iphone', 'samsung', 'xiaomi'] },
      { sub: 'Pil, Ses & Bilgisayar', kw: ['cr2032', 'lr44', 'dugme pil', 'kalem pil', 'pil', 'kulaklik', 'hoparlor', 'mouse', 'klavye', 'flash', 'sd kart', 'kumanda', 'saat pili'] },
    ],
  },
  kirtasiye: {
    id: 'kirtasiye', name: 'Kırtasiye & Sanat', prefix: 'Kırtasiye', costume: 'yayin', track: 'product', icon: '✏️',
    cats: ['kirtasiye', 'kitapci', 'fotograf'],
    rules: [
      { sub: 'Kağıt & Baskı', kw: ['a4', 'fotokopi', 'cikti', 'karton', 'vesikalik', 'biyometrik', 'laminasyon', 'cilt'] },
      { sub: 'Sanat & Ofis Malzemesi', kw: ['dolma kalem', 'kalem', 'defter', 'ajanda', 'akrilik', 'tuval', 'guaj', 'koli bandi', 'zimba', 'dosya', 'zarf', 'maket bicagi', 'falcata'] },
    ],
  },
  tekstil: {
    id: 'tekstil', name: 'Giyim & Tuhafiye', prefix: 'Tekstil', costume: 'tekstil', track: 'product', icon: '🧵',
    cats: ['tuhafiye', 'terzi', 'perde', 'giyim', 'ayakkabi', 'canta'],
    rules: [
      { sub: 'Tuhafiye & Dikiş', kw: ['fermuar', 'dugme', 'citcit', 'iplik', 'yun', 'orgu', 'tig', 'makara', 'tuhafiye', 'terzi', 'paca', 'tadilat'] },
      { sub: 'Perde & Ev Tekstili', kw: ['kornis', 'rustik', 'perde', 'tul', 'nevresim', 'carsaf', 'havlu', 'bornoz'] },
      { sub: 'Giyim, Ayakkabı & Çanta', kw: ['corap', 'semsiye', 'yagmurluk', 'bagcik', 'ayakkabi', 'valiz', 'canta', 'cuzdan', 'gomlek', 'pantolon', 'mont'] },
    ],
  },
  saglik_bebek: {
    id: 'saglik_bebek', name: 'Sağlık & Anne-Bebek', prefix: 'Sağlık', costume: 'saglik', track: 'product', icon: '💊',
    cats: ['eczane', 'bebek', 'optik', 'market'],
    rules: [
      { sub: 'Anne & Bebek', kw: ['bebek bezi', 'prima', 'sleepy', 'devam sutu', 'aptamil', 'biberon', 'emzik', 'pisik', 'islak mendil', 'bebek'] },
      { sub: 'Optik & Lens', kw: ['lens', 'gozluk', 'optik'] },
      { sub: 'Eczane & Takviye', kw: ['ates dusurucu', 'agri kesici', 'parol', 'yara bandi', 'pastil', 'vitamin', 'magnezyum', 'omega', 'ates olcer', 'maske', 'eczane', 'bandaj'] },
    ],
  },
  spor_pet: {
    id: 'spor_pet', name: 'Spor, Kamp & Pet', prefix: 'Spor', costume: 'spor', track: 'product', icon: '🏕️',
    cats: ['spor', 'bisiklet', 'petshop', 'muzik'],
    rules: [
      { sub: 'Pet Shop', kw: ['kedi', 'kopek', 'mama', 'kedi kumu', 'tasma', 'kus yemi', 'akvaryum', 'petshop', 'proplan', 'royal canin'] },
      { sub: 'Bisiklet, Kamp & Spor', kw: ['bisiklet', 'ic lastik', 'kamp', 'cadir', 'kartus', 'uyku tulumu', 'termos', 'stanley', 'yoga', 'dambil', 'yuzucu', 'top', 'olta', 'misina', 'capari', 'gitar', 'pena'] },
    ],
  },
  ev_hediye: {
    id: 'ev_hediye', name: 'Çiçek & Ev Yaşam', prefix: 'Ev', costume: 'ev', track: 'product', icon: '💐',
    cats: ['cicekci', 'hediyelik', 'zuccaciye', 'oyuncak', 'mobilya'],
    rules: [
      { sub: 'Çiçek & Bitki', kw: ['gul', 'buket', 'orkide', 'cicek', 'sukulent', 'saksi', 'teraryum'] },
      { sub: 'Hediye, Parti & Oyuncak', kw: ['hediye', 'balon', 'helyum', 'mum', 'parti', 'oyuncak', 'lego', 'kutu oyunu', 'pelus'] },
      { sub: 'Mutfak & Züccaciye', kw: ['french press', 'moka pot', 'tencere', 'tava', 'caydanlik', 'kavanoz', 'saklama kabi', 'zuccaciye'] },
    ],
  },
  // ---- LEZZET GRUPLARI (ince ayrımlı ön eklerle: Fırın, Tatlı, Çorba, Et, Kahve, Pazar) ----
  firin: {
    id: 'firin', name: 'Fırın & Unlu Mamul', prefix: 'Fırın', costume: 'firin', track: 'food', icon: '🥖',
    cats: ['firin', 'pastane'],
    rules: [
      { sub: 'Simit, Poğaça & Börek', kw: ['eksi maya', 'ekmek', 'simit', 'boyoz', 'borek', 'pogaca', 'acma', 'kruvasan', 'lavas', 'gevrek'] },
    ],
  },
  tatli: {
    id: 'tatli', name: 'Tatlı & Pastane', prefix: 'Tatlı', costume: 'tatli', track: 'food', icon: '🍮',
    cats: ['tatlici', 'pastane'],
    rules: [
      { sub: 'Şerbetli & Sütlü Tatlı', kw: ['kunefe', 'baklava', 'katmer', 'sobiyet', 'trilece', 'kazandibi', 'sutlac', 'lokma', 'tulumba', 'dondurma', 'gelato'] },
      { sub: 'Modern Tatlı & Pasta', kw: ['cheesecake', 'san sebastian', 'tiramisu', 'magnolia', 'profiterol', 'waffle', 'pasta'] },
    ],
  },
  corba: {
    id: 'corba', name: 'Çorba & Sıcak Yemek', prefix: 'Çorba', costume: 'corba', track: 'food', icon: '🥣',
    cats: ['corbaci', 'lokanta'],
    rules: [
      { sub: 'Çorba', kw: ['kelle paca', 'iskembe', 'mercimek', 'ezogelin', 'corba', 'beyran', 'tuzlama', 'damar'] },
      { sub: 'Ev Yemeği & Mantı', kw: ['manti', 'kuru fasulye', 'icli kofte', 'ev yemegi', 'tencere'] },
    ],
  },
  et: {
    id: 'et', name: 'Et, Kebap & Pide', prefix: 'Et', costume: 'et', track: 'food', icon: '🥙',
    cats: ['kebapci', 'donerci', 'pideci', 'kasap', 'pizzaci', 'fastfood', 'cigkofte', 'balikci_rest', 'restoran'],
    rules: [
      { sub: 'Lahmacun, Pide & Pizza', kw: ['lahmacun', 'pide', 'pizza', 'findik lahmacun', 'citir lahmacun'] },
      { sub: 'Kebap, Döner & Izgara', kw: ['doner', 'iskender', 'adana', 'urfa', 'cag', 'beyti', 'kebap', 'kofte', 'pirzola', 'antrikot', 'kiyma', 'sucuk', 'pastirma', 'kokorec', 'tantuni', 'burger', 'kumru', 'cig kofte', 'cigkofte', 'midye', 'balik', 'hamsi', 'levrek'] },
    ],
  },
  kahve: {
    id: 'kahve', name: 'Kahve & İçecek', prefix: 'Kahve', costume: 'kahve', track: 'food', icon: '☕',
    cats: ['kafe', 'cay_kahve'],
    rules: [
      { sub: 'Kahve & Çay', kw: ['kahve', 'v60', 'espresso', 'latte', 'cold brew', 'matcha', 'salep', 'boza', 'cay', 'kahvalti', 'menemen', 'kuymak', 'ayran', 'salgam'] },
    ],
  },
  pazar: {
    id: 'pazar', name: 'Şarküteri & Manav', prefix: 'Pazar', costume: 'pazar', track: 'food', icon: '🧀',
    cats: ['sarkuteri', 'manav', 'kuruyemis', 'pazar', 'balikci'],
    rules: [
      { sub: 'Şarküteri & Aktar', kw: ['peynir', 'kasar', 'zeytin', 'bal', 'kaymak', 'yumurta', 'fistik', 'kaju', 'baharat', 'aktar'] },
      { sub: 'Manav & Mevsim Meyvesi', kw: ['erik', 'cilek', 'incir', 'mandalina', 'avokado', 'domates', 'meyve', 'sebze', 'manav'] },
    ],
  },
};

const DOMAIN_LIST = Object.values(DOMAINS);

const NOISE_WORDS = new Set([
  'dergi', 'dergisi', 'sayisi', 'sayi', 'lazim', 'ariyorum', 'nerede', 'var', 'mi', 'bulabilirim',
  'bulan', 'yapan', 'satan', 'yer', 'acil', 'tane', 'adet', 'paket', 'icin', 'gibi', 'acik',
  'ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik',
]);

function extractLeafLabel(rawText) {
  const cleaned = String(rawText || '').replace(/[?!.,;()\[\]"'“”]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const words = cleaned.split(' ').filter((w) => w.length >= 2 && !NOISE_WORDS.has(norm(w)));
  const pick = words.slice(0, 3).join(' ');
  return pick || cleaned.slice(0, 28);
}

export function analyzeItem(text, { productId = null, placeCat = null } = {}) {
  const prod = productId ? PRODUCT_BY_ID[productId] : null;
  const hay = norm(`${text || ''} ${prod?.name || ''} ${(prod?.syn || []).join(' ')}`);

  let bestDomain = null;
  let bestSub = '';
  let bestScore = 0;

  for (const dom of DOMAIN_LIST) {
    for (const rule of dom.rules) {
      let score = 0;
      for (const kw of rule.kw) {
        if (hay.includes(kw)) score += kw.includes(' ') ? 3 : kw.length >= 5 ? 2 : 1.2;
      }
      if (score > bestScore) {
        bestScore = score;
        bestDomain = dom;
        bestSub = rule.sub;
      }
    }
  }

  if (!bestDomain && (placeCat || prod?.cats?.[0])) {
    const cat = placeCat || prod.cats[0];
    bestDomain = DOMAIN_LIST.find((d) => d.cats.includes(cat)) || null;
    if (bestDomain) bestSub = CATEGORIES[cat]?.name || bestDomain.name;
  }

  const isFood = bestDomain ? bestDomain.track === 'food' : !!(placeCat && CATEGORIES[placeCat]?.food);
  const track = isFood ? 'food' : 'product';
  const domain = bestDomain || (isFood
    ? { id: 'et', name: 'Yeme & İçme', prefix: 'Lezzet', costume: 'et', track: 'food', icon: '🍽️', cats: ['restoran', 'lokanta', 'kafe'] }
    : { id: 'genel_urun', name: 'Genel Ürün', prefix: '', costume: 'default', track: 'product', icon: '🔎', cats: ['market', 'avm', 'bufe'] });

  const subParts = bestSub ? bestSub.split(' · ').map((s) => s.trim()).filter(Boolean) : [];
  const leaf = prod?.name || extractLeafLabel(text);
  const path = [domain.name, ...subParts];
  if (leaf && !path.some((p) => norm(p) === norm(leaf))) path.push(leaf);

  const cats = prod?.cats?.length ? prod.cats : placeCat ? [placeCat, ...domain.cats.filter((c) => c !== placeCat)] : domain.cats;

  return {
    track,
    domainId: domain.id,
    domainName: domain.name,
    prefix: domain.prefix || '',
    costume: domain.costume || 'default',
    icon: domain.icon,
    path,
    cats: cats.slice(0, 5),
    canonicalName: leaf || (text || '').trim(),
  };
}

/**
 * Kullanıcının en hakim olduğu ürün/yemek grubunu döndürür (zaman içinde dinamik değişir).
 */
export function detectDominantDomain(domainCounts) {
  if (!domainCounts || !domainCounts.size) return null;
  let total = 0;
  let bestId = null;
  let bestCount = 0;
  for (const [domId, count] of domainCounts.entries()) {
    if (!DOMAINS[domId]) continue;
    total += count;
    if (count > bestCount) {
      bestCount = count;
      bestId = domId;
    }
  }
  if (!bestId || bestCount < 2) return null;
  const dom = DOMAINS[bestId];
  return {
    domainId: bestId,
    prefix: dom.prefix,
    costume: dom.costume,
    name: dom.name,
    icon: dom.icon,
    count: bestCount,
    share: Math.round((bestCount / Math.max(1, total)) * 100),
  };
}

// Eski çağrılarla uyumluluk için tüm anlamlı uzmanlık alanlarını sıralı döndürür
export function detectSpecialties(domainCounts) {
  if (!domainCounts || !domainCounts.size) return [];
  let total = 0;
  for (const [domId, v] of domainCounts.entries()) if (DOMAINS[domId]) total += v;
  if (total < 2) return [];
  const out = [];
  for (const [domId, count] of domainCounts.entries()) {
    const dom = DOMAINS[domId];
    if (!dom || count < 2) continue;
    const share = count / total;
    if (share >= 0.25 || count >= 4) {
      out.push({ domainId: domId, prefix: dom.prefix, costume: dom.costume, title: dom.prefix, icon: dom.icon, share: Math.round(share * 100), count });
    }
  }
  return out.sort((a, b) => b.count - a.count || b.share - a.share);
}
