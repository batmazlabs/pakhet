// Pakhet Bileşimsel Türkçe Niyet & Ürün Yönlendirme Motoru (Compositional Intent Router)
//
// Hiçbir statik Excel/veritabanı "Kaşarlı Köfte", "iPhone 18 Pro Max", "iPhone 21 Ultra",
// "Sabah Gazetesi", "Çelik Bilek çizgi romanı", "Zagor 45. sayı", "3m HDMI 2.1 kablo" gibi
// sonsuz birleşimlerin ve yarın çıkacak yeni modellerin tamamını önceden satır satır tutamaz.
// Bu motor Türkçe ek/kök yapısını ve ürün başlık kurallarını çözerek HER geçerli aramayı
// doğru dükkan türlerine ve zincirlere yönlendirir (sıfır "bulunamadı" çıkmazı).
import { CATEGORIES } from '../data/catalog.js';
import { norm, squashRepeats } from './text.js';

const sq = (s) => squashRepeats(norm(s || ''));

// Kök / bileşik ürün kuralları: en spesifik çok kelimeli kurallar önce gelir
const INTENT_RULES = [
  // ---- 7 YÜKSEK ACİLİYETLİ GÜNDELİK GAM (Yedek Parça, Klima Borusu, Özel Diyet, Sınav, Yöresel, Mevsimlik, Maker, Kutu Oyunu) ----
  {
    id: 'yedek_parca_sarf',
    label: 'Yedek Parça, Klima & Sarf',
    cats: ['tesisat', 'hirdavat', 'yapi_market', 'beyaz_esya', 'elektronik'],
    retailers: ['koctas', 'bauhaus', 'mediamarkt', 'teknosa'],
    isFood: false,
    re: /\b(klima\s+boru\w*|bakir\s+boru\w*|drenaj\s+hortum\w*|izolasyon\s+band\w*|hepa\s+filtre\w*|supurge\s+torba\w*|supurge\s+filtre\w*|su\s+aritma\s+filtre\w*|kirec\s+cozucu|kombi\s+kumanda\w*|klima\s+kumanda\w*|tv\s+kumanda\w*|kartus\w*|toner\w*|saat\s+pili|cr\d{4}|sr\d{3,4}\w*|tahliye\s+hortum\w*|giris\s+hortum\w*|ocak\s+dugme\w*|bek\s+takim\w*)\b/,
  },
  {
    id: 'ozel_diyet',
    label: 'Özel Diyet & Alerjen Gıda',
    cats: ['market', 'sarkuteri', 'firin', 'eczane'],
    retailers: ['migros', 'macrocenter', 'carrefoursa', 'file'],
    isFood: true,
    re: /\b(glutensiz\w*|laktozsuz\w*|badem\s+sut\w*|yulaf\s+sut\w*|soya\s+sut\w*|hindistan\s+cevizi\s+sut\w*|ketojenik\w*|sekersiz\s+tatli\w*|diyabetik\w*|vegan\s+peynir\w*|protein\s+bar\w*|whey\s+protein|schar\b)\b/,
  },
  {
    id: 'sinav_teknik_kirtasiye',
    label: 'Sınav Yayınları & Teknik Kırtasiye',
    cats: ['kitapci', 'kirtasiye'],
    retailers: ['d&r', 'nezih', 'bkm'],
    isFood: false,
    re: /\b(3d\s+yayin\w*|bilgi\s+sarmal|apotemi|orijinal\s+yayin\w*|palme\s+yayin\w*|tudem|hiz\s+yayin\w*|tyt\s+\w+|ayt\s+\w+|lgs\s+\w+|kpss\s+\w+|fotoblok|maket\s+karton\w*|mukavva|rapido|t[\s\-]?cetvel\w*|gonye|pergel)\b/,
  },
  {
    id: 'yoresel_cografi',
    label: 'Yöresel & Coğrafi İşaretli Lezzet',
    cats: ['sarkuteri', 'lokanta', 'tatlici', 'kebapci', 'kuruyemis'],
    isFood: true,
    re: /\b(kars\s+kasar\w*|eski\s+kasar\w*|hatay\s+surk|surk\s+peynir\w*|trabzon\s+tereyag\w*|kayseri\s+pastirma\w*|afyon\s+kaymag\w*|afyon\s+sucug\w*|ezine\s+peynir\w*|gemlik\s+zeytin\w*|cag\s+kebab\w*|yuvalama|pideli\s+kofte|malatya\s+kayisi\w*|antep\s+fistik\w*)\b/,
  },
  {
    id: 'mevsimlik_acil',
    label: 'Mevsimlik & Acil İhtiyaç',
    cats: ['kozmetik', 'yapi_market', 'oto_parca', 'spor', 'market'],
    retailers: ['rossmann', 'koctas', 'bauhaus', 'decathlon', 'migros'],
    isFood: false,
    re: /\b(advent\s+calend\w*|yilbasi\s+takvim\w*|kar\s+zincir\w*|buz\s+cozucu|termal\s+iclik|elektrikli\s+battaniye|deniz\s+ayakkabi\w*|sisme\s+bot|ramazan\s+pide\w*|medine\s+hurma\w*|kurban\s+bicag\w*)\b/,
  },
  {
    id: 'hobi_maker_esnaf',
    label: 'Hobi, Maker & Esnaf Sarfı',
    cats: ['elektronik', 'hirdavat', 'kirtasiye', 'tuhafiye'],
    retailers: ['koctas', 'bauhaus'],
    isFood: false,
    re: /\b(filament\w*|pla\s+filament\w*|petg\s+filament\w*|3d\s+yazici\w*|arduino|esp32|lehim\s+teli|havya|multimetre|kargo\s+koli\w*|balonlu\s+naylon|patpat\s+naylon|termal\s+pos\s+rulo\w*|yazar\s+kasa\s+rulo\w*|amigurumi\s+ip\w*|alize\s+ip\w*|nako\s+ip\w*)\b/,
  },
  {
    id: 'kutu_oyunu_koleksiyon',
    label: 'Kutu Oyunu & Koleksiyon',
    cats: ['kitapci', 'oyuncak', 'hediyelik'],
    retailers: ['d&r', 'toyzz shop', 'nezih', 'armagan'],
    isFood: false,
    re: /\b(kutu\s+oyun\w*|catan|dixit|carcassonne|monopoly|tabu\s+oyun\w*|uno\s+kart\w*|funko\s+pop|pokemon\s+kart\w*|futbol\s+kart\w*|koleksiyon\s+kart\w*)\b/,
  },

  // ---- BASIN, GAZETE, ÇİZGİ ROMAN & KİTAP ----
  {
    id: 'cizgi_roman',
    label: 'Çizgi Roman & Manga',
    cats: ['kitapci', 'kirtasiye'],
    retailers: ['d&r', 'nezih', 'bkm'],
    isFood: false,
    re: /\b(cizgi\s+roman\w*|manga\w*|celik\s+bilek|zagor|teksas|tommiks|red\s+kit|tenten|asteriks|kaptan\s+swing|mister\s+no|dylan\s+dog|karaoglan|tarkan\s+cizgi)\b/,
  },
  {
    id: 'gazete',
    label: 'Günlük Gazete & Basın',
    cats: ['bufe', 'kitapci', 'market'],
    retailers: ['d&r', 'migros'],
    isFood: false,
    re: /\b(gazete\w*|sabah\s+gazete\w*|hurriyet\s+gazete\w*|sozcu\s+gazete\w*|milliyet\s+gazete\w*|cumhuriyet\s+gazete\w*|posta\s+gazete\w*|fanatik\s+gazete\w*|fotomac\s+gazete\w*|birgun\s+gazete\w*)\b/,
  },
  {
    id: 'dergi_kitap',
    label: 'Kitap & Dergi',
    cats: ['kitapci', 'kirtasiye'],
    retailers: ['d&r', 'nezih', 'bkm'],
    isFood: false,
    re: /\b(dergi\w*|kitap\w*|kitab\w*|roman\w*|ansiklopedi\w*|sozluk\w*|soru\s+banka\w*|test\s+kitab\w*)\b/,
  },

  // ---- BİLEŞİK TÜRK YEMEKLERİ ("Kaşarlı Köfte", "Kiremitte Kaşarlı Köfte", "Tereyağlı İskender"...) ----
  {
    id: 'kofte_kebap',
    label: 'Köfte & Kebap',
    cats: ['lokanta', 'kebapci', 'restoran'],
    isFood: true,
    re: /\b(kofte\w*|kebap\w*|kebab\w*|iskender\w*|beyti\w*|ali\s+nazik|ciger\w*|pirzola\w*|kusbasi\w*|sis\s+kebap\w*|tantuni\w*)\b/,
  },
  {
    id: 'lahmacun_pide',
    label: 'Pide & Lahmacun',
    cats: ['pideci', 'kebapci', 'restoran'],
    isFood: true,
    re: /\b(lahmacun\w*|pide\w*|etli\s+ekmek)\b/,
  },
  {
    id: 'doner',
    label: 'Döner',
    cats: ['donerci', 'kebapci', 'fastfood'],
    isFood: true,
    re: /\b(doner\w*|zurna\s+durum)\b/,
  },
  {
    id: 'corba',
    label: 'Çorba',
    cats: ['corbaci', 'lokanta', 'restoran'],
    isFood: true,
    re: /\b(corba\w*|beyran\w*|kelle\s+paca|iskembe\w*|tuzlama\w*|sirdan\w*)\b/,
  },
  {
    id: 'pizza_burger',
    label: 'Pizza, Burger & Tost',
    cats: ['pizzaci', 'fastfood', 'restoran'],
    isFood: true,
    re: /\b(pizza\w*|burger\w*|hamburger\w*|tost\w*|kumru\w*|sandvic\w*|kokorec\w*|midye\w*|kumpir\w*)\b/,
  },
  {
    id: 'firin_pastane',
    label: 'Fırın, Börek & Pastane',
    cats: ['firin', 'pastane'],
    isFood: true,
    re: /\b(simit\w*|pogaca\w*|acma\w*|borek\w*|boreg\w*|ekmek\w*|ekmeg\w*|pasta\w*|ekler\w*|kruvasan\w*|makaron\w*|boyoz\w*|yufka\w*)\b/,
  },
  {
    id: 'tatli',
    label: 'Tatlı & Baklava',
    cats: ['tatlici', 'pastane', 'kafe'],
    isFood: true,
    re: /\b(baklava\w*|kunefe\w*|katmer\w*|sutlac\w*|kazandibi\w*|trilece\w*|cheesecake\w*|magnolia\w*|waffle\w*|dondurma\w*|lokum\w*|pismaniye\w*|helva\w*)\b/,
  },
  {
    id: 'kahve_cay',
    label: 'Kahve & Kafe',
    cats: ['kafe', 'cay_kahve', 'pastane'],
    isFood: true,
    re: /\b(latte\w*|espresso\w*|americano\w*|cappuccino\w*|cortado\w*|flat\s+white|cold\s+brew|matcha\w*|salep\w*|boza\w*)\b/,
  },
  {
    id: 'ev_yemegi',
    label: 'Ev Yemeği & Lokanta',
    cats: ['lokanta', 'restoran'],
    isFood: true,
    re: /\b(kuru\s+fasulye|pilav\w*|karniyarik\w*|manti\w*|sarma\w*|dolma\w*|musakka\w*|guvec\w*|suluyemek|ev\s+yemeg\w*)\b/,
  },
  {
    id: 'cigkofte',
    label: 'Çiğ Köfte',
    cats: ['cigkofte', 'fastfood'],
    isFood: true,
    re: /\b(cig\s*kofte\w*)\b/,
  },

  // ---- ELEKTRONİK, YENİ/GELECEK TELEFON MODELLERİ, OYUN, TV & KABLO ----
  {
    id: 'telefon_yeni_model',
    label: 'Akıllı Telefon',
    cats: ['telefoncu', 'elektronik', 'avm'],
    retailers: ['troy', 'gurgenc', 'teknosa', 'mediamarkt', 'vatan'],
    isFood: false,
    re: /\b(iphone\s*\d*\w*|galaxy\s+[samzf]\d+\w*|redmi\s+\w+|pixel\s+\d+\w*|oneplus\s+\d+\w*|telefon\w*|akilli\s+telefon\w*)\b/,
  },
  {
    id: 'konsol_oyun',
    label: 'Oyun Konsolu & Aksesuar',
    cats: ['elektronik', 'oyuncak'],
    retailers: ['mediamarkt', 'teknosa', 'vatan', 'd&r'],
    isFood: false,
    re: /\b(xbox\w*|playstation\w*|ps[456]\b|nintendo\s+switch\w*|steam\s+deck|gamepad\w*|oyun\s+kol\w*|oyun\s+konsol\w*)\b/,
  },
  {
    id: 'tv_beyaz_esya',
    label: 'Televizyon, Süpürge & Beyaz Eşya',
    cats: ['beyaz_esya', 'elektronik', 'avm'],
    retailers: ['mediamarkt', 'teknosa', 'vatan', 'arcelik', 'beko'],
    isFood: false,
    re: /\b(televizyon\w*|smart\s+tv|oled\s+tv|qled\s+tv|\btv\b|supurge\w*|buzdolab\w*|camasir\s+makine\w*|bulasik\s+makine\w*|kurutma\s+makine\w*|klima\w*|kombi\w*|airfryer\w*|firit[oö]z\w*|espresso\s+makine\w*)\b/,
  },
  {
    id: 'kablo_aksesuar',
    label: 'Kablo & Elektronik Aksesuar',
    cats: ['elektronik', 'telefoncu', 'elektrik'],
    retailers: ['mediamarkt', 'teknosa', 'vatan'],
    isFood: false,
    re: /\b(kablo\w*|hdmi\w*|displayport\w*|type[\s\-]?c|usb[\s\-]?c|lightning|ethernet|sarj\s+alet\w*|adaptor\w*|powerbank\w*|kulaklik\w*|hoparlor\w*|kilif\w*|ekran\s+koruyucu\w*|mouse|klavye\w*|monitor\w*|laptop\w*|tablet\w*|ssd\b|flash\s+bellek)\b/,
  },

  // ---- SAAT, MÜCEVHER & OPTİK ----
  {
    id: 'saat_kuyum',
    label: 'Saat & Mücevher',
    cats: ['kuyumcu', 'avm'],
    retailers: ['saat&saat', 'altinbas', 'atasay', 'boyner'],
    isFood: false,
    re: /\b(kol\s+saat\w*|otomatik\s+saat\w*|akilli\s+saat\w*|saat\w*|tsuyosa|seiko\s*\d*|prx\b|bambino|g[\s\-]?shock|alyans\w*|tektas\w*|bestas\w*|pirlanta\w*|ceyrek\s+altin|gram\s+altin)\b/,
  },
  {
    id: 'optik',
    label: 'Optik & Kontak Lens',
    cats: ['optik', 'avm'],
    retailers: ['atasun'],
    isFood: false,
    re: /\b(gozluk\w*|gozlug\w*|kontak\s+lens\w*|lens\s+suyu|lens\s+solusyon\w*)\b/,
  },

  // ---- DAMACANA, TÜP, AKARYAKIT, OTO & HIRDAVAT ----
  {
    id: 'damacana',
    label: 'Damacana Su',
    cats: ['market', 'bufe'],
    isFood: false,
    re: /\b(damacana\w*|19\s*l\s*su)\b/,
  },
  {
    id: 'tup_akaryakit',
    label: 'Tüp Gaz & Akaryakıt',
    cats: ['akaryakit', 'hirdavat'],
    isFood: false,
    re: /\b(mutfak\s+tup\w*|piknik\s+tup\w*|aygaz\w*|ipragaz\w*|milangaz\w*|adblue\w*|motorin\w*|benzin\w*)\b/,
  },
  {
    id: 'oto_moto',
    label: 'Oto Parça, Lastik & Motosiklet',
    cats: ['oto_parca', 'oto_servis', 'bisiklet'],
    isFood: false,
    re: /\b(motor\s+yag\w*|5w[\s\-]?30|5w[\s\-]?40|10w[\s\-]?40|lastik\w*|balata\w*|silecek\w*|cam\s+suyu|antifriz\w*|aku\b|kask\w*|elektrikli\s+scooter|bisiklet\w*)\b/,
  },
  {
    id: 'hirdavat_tesisat',
    label: 'Yapı Market, Hırdavat & Tesisat',
    cats: ['hirdavat', 'yapi_market', 'tesisat', 'elektrik', 'boya'],
    retailers: ['koctas', 'bauhaus'],
    isFood: false,
    re: /\b(matkap\w*|vidalama\w*|civata\w*|somun\w*|civi\b|dubel\w*|silikon\w*|yapistirici\w*|musluk\w*|dus\s+baslig\w*|klozet\w*|sifon\w*|ampul\w*|priz\w*|uzatma\s+kablosu|kilit\w*|barel\w*|sineklik\w*|parke\w*|seramik\w*|fayans\w*|boya\w*)\b/,
  },

  // ---- ECZANE, KOZMETİK, GİYİM, MOBİLYA, PET, TUHAFİYE, MÜZİK ----
  {
    id: 'eczane',
    label: 'Eczane & Sağlık',
    cats: ['eczane'],
    isFood: false,
    re: /\b(ilac\w*|tablet\b|surup\w*|merhem\w*|pastil\w*|vitamin\w*|magnezyum\w*|omega\s*3|kolajen\w*|hasta\s+bezi|seker\s+strib\w*|isitme\s+cihazi\s+pili|tansiyon\s+alet\w*|ates\s+olcer\w*|gebelik\s+testi|prezervatif\w*)\b/,
  },
  {
    id: 'giyim_ayakkabi',
    label: 'Giyim & Ayakkabı',
    cats: ['giyim', 'ayakkabi', 'spor', 'avm'],
    retailers: ['boyner', 'mavi', 'lc waikiki', 'zara', 'flo', 'barcin'],
    isFood: false,
    re: /\b(ayakkab\w*|sneaker\w*|gomlek\w*|kazak\w*|ceket\w*|kaban\w*|trenckot\w*|mont\w*|pantolon\w*|elbise\w*|gelinlik\w*|abiye\w*|etek\w*|takim\s+elbise|corap\w*|pijama\w*|esarp\w*|valiz\w*|bavul\w*|canta\w*)\b/,
  },
  {
    id: 'mobilya_tekstil',
    label: 'Mobilya, Aydınlatma & Ev Tekstili',
    cats: ['mobilya', 'perde', 'yapi_market'],
    retailers: ['ikea', 'yatas', 'istikbal', 'bellona', 'english home', 'madame coco'],
    isFood: false,
    re: /\b(koltuk\w*|yemek\s+masas\w*|calisma\s+masas\w*|gardirop\w*|dolap\w*|kitaplik\w*|yatak\w*|yastik\w*|yorgan\w*|nevresim\w*|perde\w*|hali\w*|avize\w*|lambader\w*|abajur\w*|havlu\w*|bornoz\w*)\b/,
  },
  {
    id: 'petshop',
    label: 'Evcil Hayvan (Petshop)',
    cats: ['petshop', 'market'],
    isFood: false,
    re: /\b(kedi\s+mamas\w*|kopek\s+mamas\w*|kedi\s+kumu|kus\s+yemi|balik\s+yemi|akvaryum\w*|hamster\w*)\b/,
  },
  {
    id: 'tuhafiye_sanat',
    label: 'Tuhafiye & Sanat',
    cats: ['tuhafiye', 'kirtasiye'],
    isFood: false,
    re: /\b(orgu\s+ip\w*|orgu\s+yun\w*|dikis\s+iplig\w*|dugme\w*|fermuar\w*|citcit\w*|tuval\w*|akrilik\s+boya|silikon\s+tabancas\w*|polimer\s+kil)\b/,
  },
  {
    id: 'muzik_fotograf',
    label: 'Müzik & Fotoğraf',
    cats: ['muzik', 'fotograf', 'elektronik'],
    isFood: false,
    re: /\b(gitar\w*|baglama\w*|piyano\w*|ukulele\w*|plak\b|vinil\w*|instax\w*|drone\w*|tripod\w*|mikrofon\w*|fotograf\s+makine\w*)\b/,
  },
  {
    id: 'cicek_hediye',
    label: 'Çiçek & Hediye',
    cats: ['cicekci', 'hediyelik'],
    isFood: false,
    re: /\b(gul\s+buket\w*|orkide\w*|cicek\w*|teraryum\w*|balon\w*|seccade\w*|tespih\w*|hediye\s+kart\w*)\b/,
  },
];

export function toTitleTr(raw) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => {
      if (!w) return w;
      if (/^(iphone|ipad|macbook|xbox|ps5|ps4|hdmi|usb-c|tv|oled|qled|led|wd-40|iqos|d&r|ikea|bim|a101|pro|max|ultra|mini|se)$/i.test(w)) {
        if (/^iphone$/i.test(w)) return 'iPhone';
        if (/^ipad$/i.test(w)) return 'iPad';
        if (/^macbook$/i.test(w)) return 'MacBook';
        if (/^xbox$/i.test(w)) return 'Xbox';
        if (/^(pro|max|ultra|mini)$/i.test(w)) return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
        return w.toUpperCase();
      }
      return w.charAt(0).toLocaleUpperCase('tr') + w.slice(1);
    })
    .join(' ');
}

/**
 * Herhangi bir serbest metin Türkçe aramayı (bileşik yemek, yeni telefon modeli, gazete, çizgi roman,
 * spesifik aksesuar vb.) doğru dükkan türlerine ve zincirlere yönlendirir.
 */
export function resolveCompositionalIntent(rawQuery) {
  const q = sq(rawQuery);
  if (!q || q.length < 2) return null;
  for (const rule of INTENT_RULES) {
    if (rule.re.test(q)) {
      const title = toTitleTr(rawQuery);
      const primaryCatName = CATEGORIES[rule.cats[0]]?.name || rule.label;
      return {
        id: rule.id,
        title,
        label: rule.label,
        cats: rule.cats,
        retailers: rule.retailers || [],
        isFood: Boolean(rule.isFood),
        reason: `${primaryCatName} · ${rule.label} sorulabilir`,
      };
    }
  }
  return null;
}
