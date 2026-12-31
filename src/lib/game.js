// Lazım: Tek 100 seviyeli ilerleme, tek kelimelik seviye rütbeleri + baskın alan ön eki
// (ör. "Otomotiv Dedektifi", "Çorba Kaşifi"), 56 gizli/ilerlemeli rozet, güvenilirlik skoru ve esnaf bonusu.

export const MAX_LEVEL = 100;
export const ADD_PLACE_LEVEL = 5;
export const ADD_PLACE_TRUST = 60;
export const PLACE_CLOSE_REPORTS = 5;
export const PLACE_AUTOCLOSE_REPORTS = 6;
export const MERCHANT_PRODUCT_THRESHOLD = 5;
// Dükkan sahibi/çalışanı stokları doğru tuttuğu sürece +%10 XP alır; "yok" bildirimiyle durur,
// 3 doğru güncelleme veya olumlu teyitle geri gelir.
export const MERCHANT_BONUS = 0.1;
export const MERCHANT_RECOVER = 3;

// Tek kelimelik seviye rütbeleri (her 10 seviyede bir açılır; ürün ve lezzet için ortaktır)
// poss: başına ürün/yemek grubu geldiğinde kullanılan Türkçe tamlama biçimi
export const RANK_TIERS = [
  { lv: 1, name: 'Çırak', poss: 'Çırağı', badge: '🌱' },
  { lv: 10, name: 'İzci', poss: 'İzcisi', badge: '🧭', unlock: 'Bronz çerçeve' },
  { lv: 20, name: 'Avcı', poss: 'Avcısı', badge: '🎯' },
  { lv: 30, name: 'Dedektif', poss: 'Dedektifi', badge: '🔍', unlock: 'Gümüş çerçeve' },
  { lv: 40, name: 'Kaşif', poss: 'Kaşifi', badge: '🗺️' },
  { lv: 50, name: 'Muhtar', poss: 'Muhtarı', badge: '🏛️', unlock: 'Altın çerçeve' },
  { lv: 60, name: 'Rehber', poss: 'Rehberi', badge: '🔦' },
  { lv: 70, name: 'Usta', poss: 'Ustası', badge: '⚒️', unlock: 'Zümrüt çerçeve' },
  { lv: 80, name: 'Bilge', poss: 'Bilgesi', badge: '🦉' },
  { lv: 90, name: 'Pir', poss: 'Piri', badge: '💠', unlock: 'Efsane çerçeve' },
  { lv: 100, name: 'Efsane', poss: 'Efsanesi', badge: '👑', unlock: 'Taçlı Efsane çerçevesi' },
];

// Geriye dönük uyumluluk için alias
export const PRODUCT_TIERS = RANK_TIERS;
export const FOOD_TIERS = RANK_TIERS;

export function xpForLevel(n) {
  if (n <= 1) return 0;
  const k = Math.min(MAX_LEVEL, n) - 1;
  return Math.round(35 * Math.pow(k, 2.08) + 25 * k);
}

export function tierOf(level) {
  let cur = RANK_TIERS[0];
  for (const t of RANK_TIERS) if (level >= t.lv) cur = t;
  return cur;
}

export function tierTitle(level) {
  return tierOf(level).name;
}

/**
 * Baskın ürün/yemek grubu ön ekini seviye rütbesiyle doğal Türkçeyle birleştirir:
 * Ör: ("Otomotiv", 32) -> "Otomotiv Dedektifi"
 *     ("Çorba", 45) -> "Çorba Kaşifi"
 *     ("", 45) -> "Kaşif"
 */
export function combineTitle(prefix, level) {
  const t = tierOf(level);
  const p = String(prefix || '').trim();
  if (!p) return t.name;
  return `${p} ${t.poss}`;
}

export const LEVELS = Array.from({ length: MAX_LEVEL }, (_, i) => {
  const n = i + 1;
  const pt = RANK_TIERS.find((t) => t.lv === n);
  const unlock = n === ADD_PLACE_LEVEL
    ? `Dükkan ekleme (Güven ≥ ${ADD_PLACE_TRUST} ile)`
    : pt?.unlock || (n % 10 === 0 ? `Yeni rütbe: ${pt?.name}` : '');
  return { n, xp: xpForLevel(n), name: tierTitle(n), unlock };
});

export const XP = {
  confirm: 8,
  stockUpdate: 6,
  photo: 8,
  newPin: 18,
  newBarcode: 25,
  rate: 10,
  longText: 6,
  report: 3,
  help: 4,
  waitHelp: 2,
  helpCheckMiss: 5,
  answer: 8,
  answerAccepted: 50,
  addPlace: 30,
  entrance: 8,
};

export function levelOf(xp) {
  let n = 1;
  while (n < MAX_LEVEL && xp >= xpForLevel(n + 1)) n++;
  const curXp = xpForLevel(n);
  const nextLv = n < MAX_LEVEL ? n + 1 : null;
  const nextXp = nextLv ? xpForLevel(nextLv) : curXp;
  const prog = nextLv ? Math.max(0, Math.min(1, (xp - curXp) / Math.max(1, nextXp - curXp))) : 1;
  const tier = tierOf(n);
  const unlock = LEVELS[n - 1]?.unlock || '';
  return {
    n,
    xp: curXp,
    name: tier.name,
    poss: tier.poss,
    badge: tier.badge,
    unlock,
    prog,
    remaining: nextLv ? Math.max(0, nextXp - xp) : 0,
    next: nextLv ? { n: nextLv, xp: nextXp, name: tierTitle(nextLv), unlock: LEVELS[nextLv - 1]?.unlock || '' } : null,
  };
}

export function frameOf(level) {
  if (level >= 90) return 'efsane';
  if (level >= 70) return 'zumrut';
  if (level >= 50) return 'altin';
  if (level >= 30) return 'gumus';
  if (level >= 10) return 'bronz';
  return '';
}

// Çarpanlı çağrı ödülü (bekleyen kişi sayısı + bekleme süresi bonusu)
export function bountyInfo(help, now = Date.now()) {
  const waiters = Math.max(1, Number(help?.waiters) || (help?.waiterIds?.length || 1));
  const ageDays = help?.t ? (now - help.t) / 86400000 : 0;
  const mult = waiters >= 100 ? 1.2 : waiters >= 25 ? 1.15 : waiters >= 5 ? 1.1 : 1.0;
  const baseXp = waiters <= 1 ? XP.answerAccepted : Math.max(XP.answerAccepted, Math.round(2 * waiters * mult));
  let ageBonus = 0;
  const tags = [];
  if (ageDays >= 30) {
    ageBonus = 45;
    tags.push({ cls: 'legend', text: '💎 1 aydır bulunamadı · İlk bulan sen ol!' });
  } else if (ageDays >= 7) {
    ageBonus = 20;
    tags.push({ cls: 'hot', text: '🔥 1 haftadır bekliyor' });
  } else if (ageDays >= 2) {
    ageBonus = 8;
    tags.push({ cls: 'warm', text: '⏳ Günlerdir aranıyor' });
  }
  if (waiters >= 100) {
    tags.unshift({ cls: 'savior', text: `🦸 ${waiters} kişi bekliyor · Kurtarıcı Görevi!` });
  } else if (waiters >= 10) {
    tags.unshift({ cls: 'crowd', text: `👥 ${waiters} kişi cevap bekliyor` });
  }
  const xp = baseXp + ageBonus;
  const summary = waiters >= 100
    ? `${waiters} kişi bekliyor · Kurtarıcı çarpanı aktif`
    : waiters > 1
      ? `${waiters} kişi bekliyor · ödül büyüdü${ageBonus ? ' + nadir bonusu' : ''}`
      : ageBonus ? 'Uzun süredir bekleyen özel görev' : 'İlk çözen ödülü alır';
  return { waiters, mult, baseXp, ageBonus, xp, ageDays, tags, summary, isSavior: waiters >= 100 };
}

// Güvenilirlik Skoru (0-100 · yeni kullanıcı tam 50 nötr tabandan başlar)
export function computeTrust(st, { trustedRatings = false, isMerchant = false } = {}) {
  let score = 50;
  score += Math.min(25, (st.accepted || 0) * 5);
  score -= Math.min(35, (st.rejected || 0) * 8);
  score += Math.min(12, Math.round((st.photos || 0) * 2));
  score += Math.min(10, (st.stockUpdates || 0) * 2);
  score += Math.min(8, Math.floor((st.confirms || 0) / 2));
  if (trustedRatings) score += 10;
  if (isMerchant) score += 15;
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function pinLevel(confirmCount) {
  if (!confirmCount) return { lv: 0, name: 'Tahmini', cls: 'lv0' };
  if (confirmCount < 5) return { lv: 1, name: 'Az teyitli', cls: 'lv1' };
  if (confirmCount <= 50) return { lv: 2, name: 'Teyitli', cls: 'lv2' };
  return { lv: 3, name: 'Güvenilir', cls: 'lv3' };
}

export const FRESH_DAYS = 30;
export const STALE_DAYS = 90;
export function freshness(lastSeen, now = Date.now()) {
  if (!lastSeen) return { cls: 'none', label: '' };
  const days = (now - lastSeen) / 86400000;
  if (days <= FRESH_DAYS) return { cls: 'fresh', label: 'Güncel' };
  if (days <= STALE_DAYS) return { cls: 'aging', label: 'Bir süredir teyit edilmedi' };
  return { cls: 'stale', label: 'Güncel değil' };
}

// ---- 56 Gizli / İlerlemeli Rozet ----
// Kural: cur === 0 ise gizli; 0 < cur < target ise ilerleme sayacıyla (ör. 2/5) görünür; cur >= target ise kazanılmış!
const maxSamePlace = (st) => {
  let mx = 0;
  for (const set of st.perPlaceProducts.values()) if (set.size > mx) mx = set.size;
  return mx;
};
const totalContrib = (st) => st.confirms + st.rates + st.reports + st.helpsAsked + st.answers + st.addedPlaces + (st.stockUpdates || 0);
const domCount = (st, id) => st.domains.get(id) || 0;

const B = (id, name, icon, desc, target, fn) => ({ id, name, icon, desc, target, progress: fn });

export const BADGES = [
  // 1. Genel Katkı Zinciri (6)
  B('ilk_adim', 'İlk İz', '👣', 'İlk katkını yap', 1, (st) => totalContrib(st)),
  B('hizlanan', 'Hızlanan', '⚡', '5 toplam katkı yap', 5, (st) => totalContrib(st)),
  B('aktif_kasif', 'Aktif Kaşif', '🧭', '20 toplam katkı yap', 20, (st) => totalContrib(st)),
  B('mahalle_nabzi', 'Mahalle Nabzı', '💓', '50 toplam katkı yap', 50, (st) => totalContrib(st)),
  B('sehir_motoru', 'Şehir Motoru', '🚀', '150 toplam katkı yap', 150, (st) => totalContrib(st)),
  B('efsane_katkici', 'Yaşayan Harita', '🌟', '500 toplam katkı yap', 500, (st) => totalContrib(st)),

  // 2. Aynı Dükkan / Esnaf Zinciri (4) — örn. aynı dükkana 5 ürün = Esnaf!
  B('dukkan_dostu', 'Dükkan Dostu', '🤝', 'Aynı dükkanda 3 farklı ürün gir', 3, (st) => maxSamePlace(st)),
  B('esnaf', 'Esnaf', '🏪', 'Aynı dükkanda 5 farklı ürün stok gir', MERCHANT_PRODUCT_THRESHOLD, (st, ctx) => (ctx.isMerchant ? Math.max(MERCHANT_PRODUCT_THRESHOLD, maxSamePlace(st)) : maxSamePlace(st))),
  B('carsi_ustasi', 'Çarşı Ustası', '🏬', 'Aynı dükkanda 10 farklı ürün gir', 10, (st) => maxSamePlace(st)),
  B('raf_lideri', 'Raf Lideri', '📋', 'Aynı dükkanda 20 farklı ürün gir', 20, (st) => maxSamePlace(st)),

  // 3. Canlı Stok Zinciri (5)
  B('ilk_stok', 'İlk Sayım', '🔢', 'İlk canlı stok adedini gir', 1, (st) => st.stockUpdates || 0),
  B('stok_bekcisi', 'Stok Bekçisi', '📦', '5 kez güncel stok sayısı gir', 5, (st) => st.stockUpdates || 0),
  B('canli_raf', 'Canlı Raf', '🛒', '15 kez güncel stok sayısı gir', 15, (st) => st.stockUpdates || 0),
  B('depo_gozu', 'Depo Gözü', '🔭', '40 kez güncel stok sayısı gir', 40, (st) => st.stockUpdates || 0),
  B('stok_kahini', 'Stok Kahini', '🔮', '100 kez güncel stok sayısı gir', 100, (st) => st.stockUpdates || 0),

  // 4. Fotoğraf Zinciri (4)
  B('ilk_kare', 'İlk Kare', '📷', 'İlk ürün fotoğrafını paylaş', 1, (st) => st.photos),
  B('fotografci', 'Fotoğrafçı', '📸', '10 fotoğraflı teyit ekle', 10, (st) => st.photos),
  B('vitrin_gozu', 'Vitrin Gözü', '🖼️', '25 fotoğraflı teyit ekle', 25, (st) => st.photos),
  B('belgeselci', 'Belgeselci', '🎬', '60 fotoğraflı teyit ekle', 60, (st) => st.photos),

  // 5. İlk Bulan / Yeni Pin Zinciri (5)
  B('ilk_kivilcim', 'İlk Kıvılcım', '✨', 'İlk kez bir ürünü haritaya ekle', 1, (st) => st.newPins),
  B('dedektif', 'İlk Bulan', '🕵️', 'Kimsenin bilmediği 5 ürünü ilk sen işaretle', 5, (st) => st.newPins),
  B('oncu_birlik', 'Öncü Birlik', '🚩', '15 ürünü ilk kez keşfet', 15, (st) => st.newPins),
  B('harita_cizen', 'Harita Çizen', '🗺️', '40 ürünü ilk kez keşfet', 40, (st) => st.newPins),
  B('kesif_efsanesi', 'Keşif Efsanesi', '💎', '100 ürünü ilk kez keşfet', 100, (st) => st.newPins),

  // 6. Çağrı Çözme & Kurtarıcı Zinciri (6)
  B('yardimsever', 'Hızır Gibi', '🫶', 'İlk yardım çağrısını çöz', 1, (st) => st.accepted),
  B('semt_yardimcisi', 'Semt Yardımcısı', '🔔', '5 yardım çağrısını çöz', 5, (st) => st.accepted),
  B('benden_sorulur', 'Buralar Benden Sorulur', '🏅', '10 yardım çağrısını çöz', 10, (st) => st.accepted),
  B('cagri_ustasi', 'Çağrı Ustası', '🎖️', '25 yardım çağrısını çöz', 25, (st) => st.accepted),
  B('sehir_kahramani', 'Şehir Kahramanı', '🏆', '60 yardım çağrısını çöz', 60, (st) => st.accepted),
  B('kurtarici', 'Kurtarıcı', '🦸', '100+ kişinin beklediği çağrıyı çöz', 1, (st) => st.saviorSolved),

  // 7. Çağrı Açma, Cevaplama & Birlikte Bekleme (4)
  B('ilk_cagri', 'İlk Çağrı', '📣', 'İlk ürün çağrını aç', 1, (st) => st.helpsAsked),
  B('merakli_avci', 'Meraklı Avcı', '❓', '5 kez çağrı aç', 5, (st) => st.helpsAsked),
  B('ilk_oneri', 'Yol Gösteren', '📍', '3 çağrıya dükkan öner', 3, (st) => st.answers),
  B('birlikte_guclu', 'Birlikte Güçlü', '👥', '3 mevcut çağrıda bekleyenlere katıl', 3, (st) => st.waitsJoined || 0),

  // 8. Farklı Dükkan Keşfi (5)
  B('ilk_durak', 'İlk Durak', '🚶', '3 farklı dükkana katkı yap', 3, (st) => st.places.size),
  B('kasif', 'Şehir Kaşifi', '🌆', '10 farklı dükkana katkı yap', 10, (st) => st.places.size),
  B('ilce_gezgini', 'İlçe Gezgini', '🚲', '25 farklı dükkana katkı yap', 25, (st) => st.places.size),
  B('bolge_seyyahi', 'Bölge Seyyahı', '🚂', '60 farklı dükkana katkı yap', 60, (st) => st.places.size),
  B('turkiye_yolcusu', 'Türkiye Yolcusu', '🌍', '150 farklı dükkana katkı yap', 150, (st) => st.places.size),

  // 9. Puanlama & Yorum Zinciri (5)
  B('ilk_puan', 'İlk Yıldız', '⭐', 'İlk ürün puanını ver', 1, (st) => st.rates),
  B('tadim_meraklisi', 'Tadım Meraklısı', '🍴', '5 farklı lezzeti puanla', 5, (st) => st.foodRates),
  B('gurme', 'Gurme', '🍽️', '10 farklı lezzeti puanla', 10, (st) => st.foodRates),
  B('damak_ustasi', 'Damak Ustası', '👨‍🍳', '30 farklı lezzeti puanla', 30, (st) => st.foodRates),
  B('elestirmen', 'Detaylı Yorumcu', '✍️', '10 detaylı yorum yaz', 10, (st) => st.longReviews || 0),

  // 10. Mahalle & Bölge Hakimiyeti (3)
  B('komsu_mahalle', 'Komşu Mahalle', '🏘️', '3 farklı mahallede katkı yap', 3, (st) => st.perMah.size),
  B('semt_hakimi', 'Semt Hakimi', '🏙️', '8 farklı mahallede katkı yap', 8, (st) => st.perMah.size),
  B('sehir_agi', 'Şehir Ağı', '🕸️', '20 farklı mahallede katkı yap', 20, (st) => st.perMah.size),

  // 11. Zaman, Güven & Harita Katkısı (7)
  B('gece_kusu', 'Gece Kuşu', '🦉', 'Gece 00:00–05:00 arası katkı yap', 1, (st) => (st.nightOwl ? 1 : 0)),
  B('erkenci_kus', 'Erkenci Kuş', '🌅', 'Sabah 05:00–08:30 arası katkı yap', 1, (st) => (st.earlyBird ? 1 : 0)),
  B('hafta_sonu', 'Hafta Sonu Avcısı', '🎒', 'Hafta sonu 3 katkı yap', 3, (st) => st.weekendContribs || 0),
  B('guvenilir', 'Güvenilir Kaynak', '🛡️', 'Güven skorun 75 üzerine çıksın', 75, (st, ctx) => (totalContrib(st) > 0 ? ctx.trust : 0)),
  B('altin_guven', 'Altın Güven', '⚜️', 'Güven skorun 90 üzerine çıksın', 90, (st, ctx) => (ctx.trust >= 70 ? ctx.trust : 0)),
  B('dukkan_ekleyici', 'Yeni Mekan', '🏗️', 'Haritaya yeni dükkan ekle', 1, (st) => st.addedPlaces),
  B('kapi_isaretci', 'Kapı İşaretçi', '🚪', 'AR için bir dükkanın giriş kapısını işaretle', 1, (st) => st.entrances || 0),

  // 12. Ürün & Lezzet Alan Uzmanlığı Rozetleri (10 -> toplam 64 rozet!)
  B('oto_uzmani', 'Otomotiv Gözü', '⚙️', 'Otomotiv alanında 5 katkı yap', 5, (st) => domCount(st, 'otomotiv')),
  B('hirdavat_ustasi', 'Hırdavat Eli', '🔩', 'Hırdavat alanında 5 katkı yap', 5, (st) => domCount(st, 'hirdavat')),
  B('kozmetik_gozu', 'Kozmetik İzi', '💄', 'Kozmetik alanında 5 katkı yap', 5, (st) => domCount(st, 'kozmetik')),
  B('yayin_takipci', 'Yayın Takipçisi', '📚', 'Yayın ve kitap alanında 5 katkı yap', 5, (st) => domCount(st, 'yayin')),
  B('elektronik_kurdu', 'Teknoloji İzci', '📱', 'Elektronik alanında 5 katkı yap', 5, (st) => domCount(st, 'elektronik')),
  B('firin_dostu', 'Fırın Dostu', '🥖', 'Fırın ve unlu mamulde 5 katkı yap', 5, (st) => domCount(st, 'firin')),
  B('tatli_tutkunu', 'Tatlı Tutkunu', '🍮', 'Tatlı alanında 5 katkı yap', 5, (st) => domCount(st, 'tatli')),
  B('corba_avcisi', 'Çorba Avcısı', '🥣', 'Çorba ve sıcak yemekte 5 katkı yap', 5, (st) => domCount(st, 'corba')),
  B('et_ustasi', 'Ocakbaşı Gözü', '🥙', 'Et, kebap ve pidede 5 katkı yap', 5, (st) => domCount(st, 'et')),
  B('kahve_sever', 'Kahve Sever', '☕', 'Kahve ve çay alanında 5 katkı yap', 5, (st) => domCount(st, 'kahve')),
];

export const BADGE_BY_ID = Object.fromEntries(BADGES.map((b) => [b.id, b]));

/**
 * Her rozet için mevcut ilerlemeyi ve görünürlüğü hesaplar.
 * - cur === 0 -> visible: false (ekranda gizli)
 * - 0 < cur < target -> visible: true, earned: false (ör. "2/5" olarak görünür)
 * - cur >= target -> visible: true, earned: true
 */
export function badgeProgressFrom(st, ctx = { trust: 50, isMerchant: false }) {
  return BADGES.map((b) => {
    const raw = Math.max(0, Math.floor(Number(b.progress(st, ctx)) || 0));
    const cur = Math.min(b.target, raw);
    const earned = raw >= b.target;
    const visible = raw > 0;
    return { id: b.id, name: b.name, icon: b.icon, desc: b.desc, cur, target: b.target, earned, visible };
  });
}

export function badgesFrom(st, ctx = { trust: 50, isMerchant: false }) {
  const got = new Set();
  for (const item of badgeProgressFrom(st, ctx)) if (item.earned) got.add(item.id);
  return got;
}

export function emptyStats() {
  return {
    confirms: 0,
    rates: 0,
    foodRates: 0,
    longReviews: 0,
    photos: 0,
    newPins: 0,
    reports: 0,
    helpsAsked: 0,
    waitsJoined: 0,
    answers: 0,
    accepted: 0,
    rejected: 0,
    saviorSolved: 0,
    stockUpdates: 0,
    addedPlaces: 0,
    entrances: 0,
    weekendContribs: 0,
    xp: 0,
    productXp: 0,
    foodXp: 0,
    helped: 0,
    places: new Set(),
    perPlace: new Map(),
    perPlaceProducts: new Map(),
    perMah: new Map(),
    domains: new Map(),
    nightOwl: false,
    earlyBird: false,
  };
}

export function noteActivity(st, place, t, productId = null) {
  if (place) {
    st.places.add(place.id);
    st.perPlace.set(place.id, (st.perPlace.get(place.id) || 0) + 1);
    if (place.mah >= 0) st.perMah.set(place.mah, (st.perMah.get(place.mah) || 0) + 1);
    if (productId) {
      const set = st.perPlaceProducts.get(place.id) || st.perPlaceProducts.set(place.id, new Set()).get(place.id);
      set.add(productId);
    }
  }
  const dt = new Date(t);
  const h = dt.getHours();
  if (h < 5) st.nightOwl = true;
  if (h >= 5 && h < 9) st.earlyBird = true;
  const day = dt.getDay();
  if (day === 0 || day === 6) st.weekendContribs++;
}

export const TITLE_RULES = {
  place: (name) => `${name} esnafı`,
  mah: (name) => `${name} öncüsü`,
  district: (name) => `${name} lideri`,
};
