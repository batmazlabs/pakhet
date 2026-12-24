// Hangi dükkanda genelde ne bulunur? (TAHMİN katmanı)
//
// 1) Zincirler: reyon listesi zincirin kendi internet sitesindeki kategori menüsünden alınır (kaynak: 'site').
//    Siteye bakılamayanlarda dükkan türünün genel listesi kullanılır (kaynak: 'tur').
// 2) Diğer dükkanlar: dükkan türünün çekirdek ürün listesi + dükkan adındaki açık ipuçları.
//
// Rastgelelik yoktur. Listede olmayan ürün tahmin edilmez (ör. A101'de N95 maske).
// Kullanıcı "Var" ya da "Yok" dediği anda tahmin biter, gerçek kayıt başlar.
import { CATEGORIES, PRODUCT_BY_ID } from './catalog.js';
import { norm } from '../lib/text.js';

export const SOURCE_CHECKED = '2026-12-24';

// ---- Reyonlar (zincir sitelerindeki kategori adlarının ürün karşılığı) ----
export const DEPT = {
  meyve_sebze: ['domates', 'patates_sogan', 'muz_elma', 'mandalina', 'mantar'],
  egzotik_meyve: ['avokado'],
  et_sarkuteri: ['sucuk', 'salam_sosis', 'tavuk_eti', 'kiyma_kusbasi'],
  balik: ['levrek', 'hamsi'],
  sut_kahvalti: ['sut', 'yogurt', 'beyaz_peynir', 'kasar', 'yumurta', 'tereyagi', 'zeytin', 'bal_recel', 'fistik_ezmesi'],
  gurme_peynir: ['peynir_cesit'],
  firin: ['ekmek', 'tam_bugday_ekmek', 'bazlama', 'yufka'],
  firin_taze: ['simit', 'pogaca', 'borek'],
  temel_gida: ['bakliyat', 'sivi_yag', 'zeytinyagi', 'seker_un', 'salca', 'cay_paket', 'baharat_set', 'konserve_ton', 'tursu'],
  atistirmalik: ['cips_cikolata', 'kuruyemis_karisik'],
  icecek: ['su', 'kola_gazoz', 'maden_suyu', 'meyve_suyu', 'ayran', 'hazir_kahve', 'bitki_cayi'],
  donuk: ['donmus_gida'],
  hazir_yemek: ['meze', 'salata'],
  dondurma: ['dondurma_paket'],
  temizlik: ['temizlik', 'yuzey_temizleyici', 'cop_poseti', 'bulasik_sungeri', 'oda_spreyi'],
  kisisel_bakim: ['sampuan', 'dus_jeli', 'dis_macunu', 'deodorant', 'tiras_bicagi', 'hijyenik_ped', 'nemlendirici', 'islak_mendil', 'kolonya'],
  kagit: ['tuvalet_kagidi', 'islak_mendil'],
  bebek: ['bebek_bezi', 'islak_mendil', 'devam_sutu'],
  evcil: ['kedi_mamasi', 'kopek_mamasi', 'kedi_kumu'],
  elektronik_kucuk: ['pil', 'sarj_kablosu'],
  ev_yasam: ['saklama_kabi', 'bardak_fincan', 'cakmak', 'mum_koku'],
  oyuncak: ['oyuncak'],
  giyim_kucuk: ['corap'],
  kirtasiye: ['defter', 'kalem', 'boya_kalemi', 'kitap'],
  cicek: ['gul_buketi', 'orkide'],
  // kozmetik marketleri
  makyaj: ['ruj', 'maskara', 'fondoten', 'kapatıcı', 'oje', 'makyaj_sungeri', 'makyaj_temizleyici'],
  cilt: ['nemlendirici', 'yuz_temizleme', 'cilt_serumu', 'yuz_maskesi', 'dudak_balmi', 'agda_epilasyon'],
  sac: ['sampuan', 'sac_kremi', 'kuru_sampuan', 'sac_boyasi', 'sac_sekillendirici', 'sac_fircasi', 'toka'],
  parfum_deo: ['deodorant', 'sprey_deodorant', 'roll_on', 'stick_deodorant', 'parfum', 'kolonya'],
  erkek: ['tiras_bicagi', 'sakal_bakim', 'prezervatif'],
  hijyen: ['hijyenik_ped', 'dis_macunu', 'dis_fircasi_arayuz', 'dus_jeli', 'tirnak_bakim'],
  gunes: ['gunes_kremi'],
  kozmetik_bebek: ['islak_mendil', 'bebek_bezi', 'pisik_kremi', 'bebek_kolonyasi'],
  kozmetik_ev: ['temizlik', 'tuvalet_kagidi', 'mum_koku', 'oda_spreyi'],
  kozmetik_aksesuar: ['corap', 'semsiye', 'sac_duzlestirici', 'tiras_makinesi'],
};

const depts = (...names) => {
  const lists = names.map((n) => DEPT[n]);
  const out = [];
  // reyonlardan sırayla al: ilk görünen ürünler tek reyona yığılmasın
  for (let i = 0; i < 12; i++) for (const l of lists) if (l[i] && !out.includes(l[i])) out.push(l[i]);
  return out;
};

const KOZMETIK_MARKET = depts('parfum_deo', 'cilt', 'sac', 'makyaj', 'hijyen', 'gunes', 'erkek', 'kozmetik_bebek', 'kozmetik_ev', 'kozmetik_aksesuar');
const SUPERMARKET = depts('sut_kahvalti', 'firin', 'meyve_sebze', 'temel_gida', 'icecek', 'atistirmalik', 'temizlik', 'et_sarkuteri', 'kisisel_bakim', 'kagit', 'donuk', 'dondurma', 'bebek', 'evcil');

// ---- Dükkan türünün çekirdek ürünleri (sıra = ne kadar tipik) ----
export const CORE = {
  // yeme-içme
  kebapci: ['adana', 'urfa_kebap', 'lahmacun', 'ciğer_sote', 'beyti', 'iskender', 'kunefe', 'ayran', 'ali_nazik', 'salgam_suyu'],
  donerci: ['doner', 'et_doner', 'tavuk_doner', 'tavuk_doner_durum', 'iskender', 'ayran'],
  pizzaci: ['pizza', 'pizza_margarita', 'havai_pizza', 'patates_kizartmasi', 'kola_gazoz'],
  pideci: ['pide', 'kiymali_pide', 'kusbasili_pide', 'kasarli_pide', 'lahmacun', 'citir_lahmacun', 'ayran'],
  cigkofte: ['cig_kofte', 'icli_kofte', 'ayran', 'salgam_suyu'],
  corbaci: ['mercimek_corbasi', 'iskembe', 'kelle_paca', 'corba_yayla', 'kelle_corba'],
  lokanta: ['kuru_fasulye', 'mercimek_corbasi', 'kofte', 'taze_fasulye', 'izmir_kofte', 'corba_yayla', 'salata', 'sutlac', 'nohut_pilav'],
  restoran: ['salata', 'mercimek_corbasi', 'kofte', 'tavuk_kanat', 'ayran', 'kola_gazoz', 'cay'],
  balikci_rest: ['levrek', 'hamsi', 'kalamar', 'meze', 'somon', 'midye_tava', 'balik_ekmek', 'karides'],
  fastfood: ['burger', 'patates_kizartmasi', 'tavuk_kanat', 'burger_tavuk', 'tost', 'sosisli', 'kola_gazoz'],
  kafe: ['kahve', 'turk_kahvesi', 'filtre_kahve', 'cay', 'san_sebastian', 'cold_brew', 'tost', 'brownie', 'sandvic', 'kruvasan', 'sahlep', 'smoothie'],
  tatlici: ['baklava', 'kunefe', 'kadayif', 'sutlac', 'kazandibi', 'dondurma', 'trilece', 'soguk_baklava', 'lokma', 'profiterol'],
  pastane: ['yas_pasta', 'ekler', 'pogaca', 'peynirli_pogaca', 'kasarli_pogaca', 'zeytinli_pogaca', 'kuru_pasta', 'borek', 'acma', 'simit', 'profiterol', 'sutlac', 'trilece', 'su_boregi'],
  firin: ['ekmek', 'simit', 'pogaca', 'kasarli_pogaca', 'peynirli_pogaca', 'zeytinli_pogaca', 'patatesli_pogaca', 'acma', 'borek', 'eksi_mayali', 'tam_bugday_ekmek', 'su_boregi', 'bazlama', 'kuru_pasta', 'tereyagli_simit', 'susamli_simit'],
  kasap: ['kiyma_kusbasi', 'kuzu_pirzola', 'tavuk_eti', 'sucuk', 'pastirma', 'mangal_komuru'],
  manav: ['domates', 'patates_sogan', 'muz_elma', 'mandalina', 'mantar', 'avokado', 'erik', 'cilek', 'incir'],
  sarkuteri: ['beyaz_peynir', 'kasar', 'zeytin', 'sucuk', 'tereyagi', 'pastirma', 'yumurta', 'bal_recel', 'peynir_cesit', 'hakiki_bal', 'yogurt', 'tursu', 'meze', 'zeytinyagi'],
  kuruyemis: ['kuruyemis_karisik', 'antep_fistigi', 'corum_leblebi', 'malatya_kayisi', 'lokum', 'baharat_set', 'baharat_aktar', 'bitki_cayi', 'cips_cikolata', 'turk_kahvesi'],
  balikci: ['hamsi', 'levrek', 'karides', 'somon'],
  cay_kahve: ['cay', 'turk_kahvesi', 'kahve_cekirdek', 'bitki_cayi', 'kahve'],
  pazar: ['domates', 'patates_sogan', 'muz_elma', 'mandalina', 'zeytin', 'beyaz_peynir', 'yumurta', 'tursu', 'erik', 'cilek'],
  // perakende
  market: ['ekmek', 'sut', 'yumurta', 'su', 'kola_gazoz', 'cips_cikolata', 'yogurt', 'beyaz_peynir', 'kasar', 'zeytin', 'bakliyat', 'sivi_yag', 'seker_un', 'cay_paket', 'salca', 'ayran', 'maden_suyu', 'meyve_suyu', 'dondurma_paket', 'temizlik', 'tuvalet_kagidi', 'cop_poseti', 'islak_mendil', 'sampuan', 'dis_macunu', 'domates', 'patates_sogan', 'sucuk', 'konserve_ton', 'pil', 'cakmak', 'kuruyemis_karisik', 'bebek_bezi', 'hijyenik_ped', 'tiras_bicagi', 'deodorant', 'hazir_kahve'],
  bufe: ['su', 'kola_gazoz', 'cips_cikolata', 'cakmak', 'gazete', 'dondurma_paket', 'tost', 'ayran', 'maden_suyu', 'dergi', 'pil', 'sandvic'],
  kozmetik: KOZMETIK_MARKET,
  kuafor: ['sac_boyasi', 'sac_sekillendirici', 'sac_kremi', 'kuru_sampuan'],
  eczane: ['ates_dusurucu', 'vitamin', 'yara_bandi', 'bogaz_pastili', 'maske', 'serum_fizyolojik', 'pisik_kremi', 'gunes_kremi', 'nemlendirici', 'alkol_antiseptik', 'tansiyon_aleti', 'ates_olcer', 'gebelik_testi', 'prezervatif', 'devam_sutu', 'biberon', 'lens_solusyonu', 'dizilik_bileklik', 'yuz_temizleme', 'dudak_balmi', 'takviye_spor', 'sicak_su_torbasi', 'soguk_kompres', 'kulak_tikaci', 'sinek_kovucu'],
  hirdavat: ['civata', 'vida', 'priz_anahtar', 'conta', 'dubel', 'silikon', 'matkap_ucu', 'pense_tornavida', 'cekic_testere', 'izole_bant', 'wd40', 'japon_yapistirici', 'metre_terazi', 'kilit', 'kapi_kolu', 'musluk', 'sifon', 'teflon_bant', 'klima_gider', 'halat_ip', 'zımpara', 'firca', 'koli_ip', 'kapi_fitili', 'led_ampul', 'maket_bicagi', 'sprey_boya', 'bahce_hortumu'],
  yapi_market: ['civata', 'vida', 'priz_anahtar', 'dubel', 'silikon', 'plastik_boya', 'firca', 'matkap_sarjli', 'matkap_ucu', 'musluk', 'led_ampul', 'priz_cogaltici', 'kilit', 'kapi_kolu', 'kornis', 'alci_derz', 'banyo_dus', 'pvc_boru', 'klima_gider', 'kablo', 'bahce_hortumu', 'merdiven', 'metre_terazi', 'pense_tornavida', 'duvar_kagidi', 'kapi_fitili', 'sineklik'],
  boya: ['plastik_boya', 'firca', 'sprey_boya', 'zımpara', 'alci_derz', 'duvar_kagidi'],
  elektrik: ['led_ampul', 'priz_anahtar', 'kablo', 'sigorta', 'priz_cogaltici', 'izole_bant', 'kablo_kanali', 'kablo_baglayici', 'led_serit', 'avometre'],
  tesisat: ['musluk', 'conta', 'sifon', 'pvc_boru', 'teflon_bant', 'klima_gider', 'banyo_dus', 'kombi_termostat', 'camasir_makinesi_hortum', 'kombi_bakim'],
  oto_parca: ['motor_yagi', 'yag_filtresi', 'fren_balatasi', 'silecek', 'far_ampulu', 'aku', 'antifriz', 'buji', 'cam_suyu', 'oto_sigorta', 'triger', 'trafik_seti', 'oto_paspas', 'oto_koku', 'oto_sampuan', 'oto_ampul_ic', 'bijon_anahtari', 'aku_takviye'],
  oto_servis: ['oto_lastik', 'motor_yagi', 'yag_filtresi', 'fren_balatasi', 'aku', 'silecek'],
  akaryakit: ['cam_suyu', 'motor_yagi', 'adblue', 'antifriz', 'silecek', 'oto_koku', 'su', 'kola_gazoz', 'cips_cikolata', 'kahve', 'sandvic', 'trafik_seti'],
  kirtasiye: ['defter', 'dolma_kalem', 'a4_kagit', 'boya_kalemi', 'renkli_a4', 'fotokopi', 'yapiskan_not', 'zimba', 'koli_bandi', 'test_kitabi', 'maket_bicagi', 'akrilik_boya', 'hobi_malzeme', 'hediye_paketi', 'boyama_kitabi', 'sirt_cantasi', 'usb_bellek'],
  kitapci: ['kitap', 'test_kitabi', 'cocuk_kitabi', 'dergi', 'cizgi_roman', 'boyama_kitabi', 'ingilizce_kitap', 'yacht_turkiye', 'defter', 'bulmaca_dergi', 'gazete', 'harita_atlas'],
  giyim: ['gomlek', 'mont_ceket', 'elbise_takim', 'ic_camasiri', 'corap', 'semsiye', 'mayo_bikini', 'kis_ekipman'],
  ayakkabi: ['spor_ayakkabi', 'klasik_ayakkabi', 'terlik_sandalet', 'ayakkabi_boyasi', 'ortopedik_urun', 'ayakkabi_cekecegi'],
  canta: ['canta', 'sirt_cantasi', 'cuzdan', 'semsiye', 'valiz_kilidi'],
  tuhafiye: ['iplik', 'dugme', 'fermuar', 'orgu_yunu', 'corap', 'toka', 'ic_camasiri'],
  terzi: ['paca_kisaltma', 'fermuar', 'dugme'],
  perde: ['perde', 'kornis', 'nevresim', 'yastik_yorgan', 'hali_kilim'],
  cicekci: ['gul_buketi', 'orkide'],
  elektronik: ['sarj_kablosu', 'sarj_adaptoru', 'kulaklik', 'powerbank', 'mouse', 'usb_bellek', 'hdmi_kablo', 'ethernet_kablo', 'laptop_sarj', 'ssd_ram', 'router_modem', 'bluetooth_hoparlor', 'pil', 'dugme_pil', 'otg_donusturucu', 'kartus_toner', 'oyun_kolu', 'webcam_mikrofon', 'lightning_kablo', 'sd_kart', 'power_kablosu', 'tv_kumanda', 'aux_kablo'],
  telefoncu: ['cep_telefonu', 'telefon_kilifi', 'ekran_koruyucu', 'sarj_kablosu', 'lightning_kablo', 'sarj_adaptoru', 'kulaklik', 'powerbank', 'telefon_tamir', 'telefon_tutucu', 'akilli_saat_kordon', 'bluetooth_hoparlor', 'sd_kart'],
  beyaz_esya: ['buzdolabi', 'televizyon', 'klima', 'supurge', 'utu', 'kettle', 'tost_makinesi', 'vantilator', 'su_aritma'],
  mobilya: ['koltuk', 'masa_sandalye', 'yatak', 'cerceve_ayna', 'yastik_yorgan'],
  zuccaciye: ['bardak_fincan', 'tabak_catal', 'tencere', 'saklama_kabi', 'kek_kalibi', 'cezve_caydanlik', 'termos', 'french_press', 'hurc_organizer', 'bulasik_sungeri', 'mum_koku'],
  hediyelik: ['hediye_paketi', 'parti_balon', 'parti_sus', 'taki_kutu', 'mum_koku', 'hediye_karti', 'cerceve_ayna', 'cuzdan'],
  oyuncak: ['oyuncak', 'kutu_oyunu', 'boyama_kitabi', 'futbol_topu', 'parti_balon'],
  bebek: ['bebek_bezi', 'biberon', 'islak_mendil', 'devam_sutu', 'bebek_puset', 'oto_cocuk_koltugu', 'pisik_kremi', 'ates_olcer'],
  petshop: ['kedi_mamasi', 'kopek_mamasi', 'kedi_kumu', 'tasma', 'kedi_oyuncak', 'kopek_bakim', 'kus_yemi', 'akvaryum_malzeme'],
  kuyumcu: ['altin_gumus', 'kol_saati', 'pil_saat'],
  optik: ['gunes_gozlugu', 'lens_solusyonu', 'gozluk_vidasi'],
  spor: ['spor_ayakkabi', 'futbol_topu', 'yoga_mati', 'yuzucu_gozlugu', 'kamp_cadiri', 'termos', 'raket_tenis', 'kis_ekipman', 'sirt_cantasi', 'kamp_ekipman', 'takviye_spor'],
  bisiklet: ['bisiklet', 'bisiklet_lastigi', 'bisiklet_aksesuar', 'zincir_yagi', 'kask_vizoru', 'motosiklet_kilidi'],
  anahtarci: ['anahtar_kopyala', 'kilit', 'dugme_pil'],
  muzik: ['gitar_teli', 'muzikalet', 'mikrofon_stand', 'plak_pikap'],
  fotograf: ['vesikalik', 'fotokopi', 'cerceve_ayna', 'polaroid_film', 'sd_kart'],
  avm: ['gomlek', 'spor_ayakkabi', 'parfum', 'mont_ceket', 'sirt_cantasi', 'oyuncak'],
};

// ---- Zincirler ----
// ad: normalleştirilmiş dükkan adının başı. tur: zincirin gerçek türü. kati: ad tek başına belirsizse (Mavi, Mango…)
// yalnızca kaynak tür listedeyse eşleşir. aktuel: haftalık değişen ürünleri olan zincir (bunlar tahmine girmez).
const C = (id, ad, ozellik) => ({ id, ad, ...ozellik });
const SITE = (url) => ({ kaynak: 'site', url });

export const CHAINS = [
  // Marketler: reyonlar kendi sitelerinden (24.12.2026)
  C('A101', ['a101', 'a 101'], { tur: 'market', aktuel: true, ...SITE('a101.com.tr/kapida'),
    urun: depts('meyve_sebze', 'et_sarkuteri', 'sut_kahvalti', 'firin', 'temel_gida', 'atistirmalik', 'icecek', 'donuk', 'dondurma', 'temizlik', 'kisisel_bakim', 'kagit', 'elektronik_kucuk', 'bebek', 'evcil', 'ev_yasam') }),
  C('Şok', ['sok market', 'sok mini', 'sok'], { tur: 'market', kati: ['market', 'bufe', 'avm'], aktuel: true, ...SITE('sokmarket.com.tr'),
    urun: depts('temel_gida', 'et_sarkuteri', 'meyve_sebze', 'sut_kahvalti', 'atistirmalik', 'icecek', 'firin', 'donuk', 'dondurma', 'temizlik', 'kagit', 'kisisel_bakim', 'bebek', 'oyuncak', 'ev_yasam', 'evcil', 'giyim_kucuk', 'elektronik_kucuk') }),
  C('BİM', ['bim'], { tur: 'market', kati: ['market', 'bufe', 'avm'], aktuel: true, ...SITE('bim.com.tr'),
    urun: depts('sut_kahvalti', 'et_sarkuteri', 'icecek', 'temel_gida', 'firin', 'atistirmalik', 'meyve_sebze', 'donuk', 'temizlik', 'kagit') }),
  C('Migros', ['migros', 'm migros', 'mm migros', 'mmm migros', 'migros jet', 'macrocenter', 'macro center'], { tur: 'market', ...SITE('migros.com.tr'),
    urun: depts('meyve_sebze', 'et_sarkuteri', 'sut_kahvalti', 'temel_gida', 'icecek', 'atistirmalik', 'dondurma', 'firin', 'firin_taze', 'hazir_yemek', 'donuk', 'temizlik', 'kisisel_bakim', 'kagit', 'bebek', 'ev_yasam', 'kirtasiye', 'oyuncak', 'evcil', 'elektronik_kucuk', 'balik', 'gurme_peynir', 'egzotik_meyve', 'cicek') }),
  C('Süpermarket', ['carrefoursa', 'carrefour', 'file market', 'hakmar', 'happy center', 'kim market', 'cagdas market', 'altunbilekler', 'mopas', 'onur market', 'bicen', 'tarim kredi', 'sec market', 'seyhanlar', 'cagri market', 'cagri hipermarket', 'metro market', 'metro grossmarket', 'gurmar', 'pehlivanoglu', 'yunus market'], { tur: 'market', adiyla: true, urun: SUPERMARKET }),

  // Kozmetik marketleri
  C('Gratis', ['gratis'], { tur: 'kozmetik', ...SITE('gratis.com'), urun: KOZMETIK_MARKET }),
  C('Kozmetik marketi', ['rossmann', 'watsons', 'eve shop', 'eveshop', 'eve', 'cosmetica'], { tur: 'kozmetik', kati: ['kozmetik', 'market', 'avm', 'eczane', 'kuafor'], adiyla: true, urun: ['advent_calendar', ...KOZMETIK_MARKET] }),
  C('Parfümeri', ['sephora', 'flormar', 'golden rose', 'mac cosmetics', 'kiko', 'yves rocher', 'the body shop', 'douglas', 'beaulis'], { tur: 'kozmetik', adiyla: true,
    urun: ['ruj', 'maskara', 'fondoten', 'kapatıcı', 'oje', 'parfum', 'nemlendirici', 'cilt_serumu', 'makyaj_sungeri', 'makyaj_temizleyici', 'yuz_maskesi', 'dudak_balmi'] }),

  // Spor & ayakkabı
  C('Barçın', ['barcin', 'barcin spor'], { tur: 'spor', kati: ['spor', 'ayakkabi', 'giyim', 'avm'], ...SITE('barcin.com'), urun: ['spor_ayakkabi', 'esofman', 'gomlek', 'mont_ceket', 'corap', 'sirt_cantasi', 'futbol_topu', 'terlik_sandalet'] }),
  C('Spor ayakkabı mağazası', ['sneaks up', 'superstep', 'sportive', 'intersport', 'nike', 'adidas', 'puma', 'skechers', 'new balance', 'under armour', 'lescon', 'kinetix', 'korayspor', 'spx'], { tur: 'spor', adiyla: true, urun: ['spor_ayakkabi', 'esofman', 'mont_ceket', 'corap', 'sirt_cantasi', 'terlik_sandalet', 'futbol_topu'] }),
  C('Decathlon', ['decathlon'], { tur: 'spor', ...SITE('decathlon.com.tr'),
    urun: ['spor_ayakkabi', 'esofman', 'mont_ceket', 'kamp_cadiri', 'kamp_ekipman', 'yoga_mati', 'yuzucu_gozlugu', 'mayo_bikini', 'futbol_topu', 'raket_tenis', 'bisiklet_lastigi', 'bisiklet_aksesuar', 'termos', 'sirt_cantasi', 'kis_ekipman', 'takviye_spor', 'protein_bar', 'corap', 'olta_misina'] }),
  C('Ayakkabı mağazası', ['flo', 'instreet', 'ayakkabi dunyasi', 'deichmann', 'derimod', 'hotic', 'kemal tanca', 'greyder', 'polaris', 'bambi ayakkabi', 'desa', 'elle ayakkabi', 'ziylan'], { tur: 'ayakkabi', kati: ['ayakkabi', 'giyim', 'canta', 'spor', 'avm'], adiyla: true, urun: ['spor_ayakkabi', 'klasik_ayakkabi', 'terlik_sandalet', 'sirt_cantasi', 'corap', 'ayakkabi_boyasi', 'cuzdan'] }),

  // Giyim
  C('Giyim mağazası', ['lc waikiki', 'lcw', 'lcwaikiki', 'defacto', 'koton', 'zara', 'h m', 'hm', 'mango', 'bershka', 'pull bear', 'stradivarius', 'mavi', 'mavi jeans', 'boyner', 'vakko', 'beymen', 'network', 'ipekyol', 'twist', 'colins', 'colin s', 'loft', 'us polo', 'u s polo', 'kigili', 'altinyildiz', 'altinyildiz classics', 'sarar', 'damat', 'damat tween', 'ramsey', 'collezione', 'ltb', 'jack jones', 'levis', 'pierre cardin', 'cacharel', 'addax', 'seven hill', 'dagi', 'penti', 'suwen', 'oysho', 'jimmy key', 'massimo dutti'], { tur: 'giyim', kati: ['giyim', 'avm', 'ayakkabi', 'canta', 'tuhafiye'], adiyla: true, urun: ['gomlek', 'mont_ceket', 'elbise_takim', 'ic_camasiri', 'corap', 'esofman', 'mayo_bikini'] }),

  // Yapı & ev
  C('Yapı marketi', ['koctas', 'bauhaus', 'tekzen', 'praktiker'], { tur: 'yapi_market', adiyla: true, urun: [...CORE.yapi_market, 'wd40', 'izole_bant', 'sigorta', 'japon_yapistirici', 'kablo_baglayici', 'halat_ip', 'maske', 'hurc_organizer', 'kombi_termostat', 'camasir_makinesi_hortum'] }),
  C('Ev & mutfak mağazası', ['english home', 'madame coco', 'karaca', 'karaca home', 'emsan', 'korkmaz', 'pasabahce', 'bernardo', 'porland', 'jumbo', 'schafer', 'tefal', 'kutahya porselen', 'gural porselen', 'evidea', 'bella maison', 'linens', 'tac', 'chakra'], { tur: 'zuccaciye', kati: ['zuccaciye', 'mobilya', 'perde', 'avm', 'hediyelik', 'beyaz_esya'], adiyla: true, urun: ['bardak_fincan', 'tabak_catal', 'tencere', 'nevresim', 'yastik_yorgan', 'saklama_kabi', 'kek_kalibi', 'cezve_caydanlik', 'mum_koku', 'french_press', 'cerceve_ayna'] }),
  C('IKEA', ['ikea'], { tur: 'mobilya', adiyla: true, urun: ['masa_sandalye', 'koltuk', 'yatak', 'bardak_fincan', 'tabak_catal', 'tencere', 'nevresim', 'yastik_yorgan', 'saklama_kabi', 'hurc_organizer', 'cerceve_ayna', 'hali_kilim', 'perde', 'led_ampul', 'mum_koku'] }),

  // Elektronik
  C('Teknoloji marketi', ['mediamarkt', 'media markt', 'teknosa', 'vatan bilgisayar', 'vatan', 'itopya', 'incehesap', 'gurgencler', 'troy'], { tur: 'elektronik', kati: ['elektronik', 'telefoncu', 'beyaz_esya', 'avm'], adiyla: true, urun: ['laptop', 'cep_telefonu', 'televizyon', ...CORE.elektronik, 'klima', 'supurge', 'utu', 'kettle', 'tost_makinesi', 'sac_duzlestirici', 'tiras_makinesi', 'telefon_kilifi', 'ekran_koruyucu', 'akilli_saat_kordon'] }),
  C('Telefon mağazası', ['turkcell', 'vodafone', 'turk telekom', 'mi store', 'xiaomi', 'samsung'], { tur: 'telefoncu', kati: ['telefoncu', 'elektronik', 'avm'], adiyla: true, urun: ['cep_telefonu', 'telefon_kilifi', 'ekran_koruyucu', 'sarj_kablosu', 'sarj_adaptoru', 'kulaklik', 'powerbank', 'akilli_saat_kordon'] }),
  C('Beyaz eşya bayisi', ['arcelik', 'beko', 'vestel', 'bosch', 'siemens', 'profilo', 'regal', 'altus', 'grundig', 'arzum', 'fakir'], { tur: 'beyaz_esya', kati: ['beyaz_esya', 'elektronik', 'mobilya', 'avm'], adiyla: true, urun: CORE.beyaz_esya }),

  // Kitap, oyuncak, bebek, pet, optik
  C('Kitap & kültür mağazası', ['d r', 'dr kultur', 'remzi kitabevi', 'penguen kitabevi', 'inkilap', 'bkm kitap', 'nezih'], { tur: 'kitapci', kati: ['kitapci', 'kirtasiye', 'avm', 'oyuncak'], adiyla: true, urun: ['kitap', 'test_kitabi', 'cocuk_kitabi', 'dergi', 'yacht_turkiye', 'cizgi_roman', 'defter', 'dolma_kalem', 'kutu_oyunu', 'oyuncak', 'plak_pikap', 'ingilizce_kitap'] }),
  C('Oyuncak mağazası', ['toyzz shop', 'armagan oyuncak', 'lego store', 'lego'], { tur: 'oyuncak', adiyla: true, urun: ['oyuncak', 'kutu_oyunu', 'boyama_kitabi', 'futbol_topu', 'parti_balon'] }),
  C('Hediyelik mağazası', ['miniso', 'mumuso', 'flying tiger'], { tur: 'hediyelik', adiyla: true, urun: ['taki_kutu', 'termos', 'mum_koku', 'defter', 'oyuncak', 'kulaklik', 'sirt_cantasi', 'semsiye'] }),
  C('Anne-bebek mağazası', ['ebebek', 'e bebek', 'joker', 'joker baby', 'civil', 'panco', 'mothercare', 'chicco'], { tur: 'bebek', kati: ['bebek', 'giyim', 'oyuncak', 'avm', 'market'], adiyla: true, urun: CORE.bebek }),
  C('Optik zinciri', ['atasun optik', 'atasun', 'opmar', 'opmar optik'], { tur: 'optik', adiyla: true, urun: CORE.optik }),

  // Kahve
  C('Kahve zinciri', ['starbucks', 'espressolab', 'espresso lab', 'kahve dunyasi', 'caribou', 'gloria jeans', 'tchibo', 'nero', 'caffe nero', 'arabica', 'mackbear', 'mack bear', 'coffeemania', 'coffy', 'gonul kahvesi', 'viyana kahvesi', 'kronotrop', 'big chefs'], { tur: 'kafe', kati: ['kafe', 'cay_kahve', 'restoran', 'pastane', 'tatlici'], adiyla: true, urun: ['kahve', 'filtre_kahve', 'cold_brew', 'turk_kahvesi', 'taze_kahve', 'san_sebastian', 'kruvasan', 'brownie', 'sandvic', 'kahve_cekirdek', 'sahlep', 'termos'] }),

  // Tatlı, simit, börek
  C('Simit zinciri', ['simit sarayi', 'simit dunyasi', 'simitci dunyasi'], { tur: 'firin', adiyla: true, urun: ['simit', 'pogaca', 'kasarli_pogaca', 'peynirli_pogaca', 'zeytinli_pogaca', 'acma', 'borek', 'tost', 'cay', 'sandvic'] }),
  C('Börekçi', ['sariyer borek', 'levent borek', 'cesme sarayli borek'], { tur: 'firin', adiyla: true, urun: ['borek', 'su_boregi', 'kurt_boregi', 'pogaca', 'cay', 'ayran'] }),
  C('Baklavacı', ['karakoy gulluoglu', 'gulluoglu', 'hafiz mustafa', 'koskeroglu', 'imam cagdas', 'faruk gullu', 'haci bozan'], { tur: 'tatlici', adiyla: true, urun: ['baklava', 'kadayif', 'soguk_baklava', 'kunefe', 'sutlac', 'lokum'] }),
  C('Tatlı & dondurma zinciri', ['mado', 'ozsut', 'bolulu hasan', 'saray muhallebicisi', 'pelit', 'divan pastanesi', 'baylan', 'hacioglu'], { tur: 'pastane', kati: ['pastane', 'tatlici', 'kafe', 'restoran'], adiyla: true, urun: ['yas_pasta', 'dondurma', 'sutlac', 'profiterol', 'baklava', 'ekler', 'kazandibi', 'san_sebastian', 'turk_kahvesi', 'cay'] }),

  // Fast food
  C('Burger zinciri', ['burger king', 'mcdonald s', 'mcdonalds', 'mc donalds', 'arby s', 'arbys', 'carls jr', 'carl s jr', 'shake shack', 'burger yiyelim'], { tur: 'fastfood', adiyla: true, urun: ['burger', 'burger_tavuk', 'patates_kizartmasi', 'tavuk_kanat', 'kola_gazoz', 'wrap'] }),
  C('Tavuk zinciri', ['popeyes', 'kfc', 'tavuk dunyasi'], { tur: 'fastfood', adiyla: true, urun: ['tavuk_kanat', 'burger_tavuk', 'hot_wings', 'patates_kizartmasi', 'wrap', 'salata', 'kola_gazoz'] }),
  C('Pizza zinciri', ['dominos', 'domino s', 'little caesars', 'pizza hut', 'papa johns', 'papa john s', 'terra pizza', 'pasaport pizza', 'sbarro', 'pizza bulls', 'pizza lazza', 'pizzalazza', 'pizza pizza'], { tur: 'pizzaci', adiyla: true, urun: ['pizza', 'havai_pizza', 'pizza_margarita', 'patates_kizartmasi', 'tavuk_kanat', 'kola_gazoz'] }),
  C('Subway', ['subway'], { tur: 'fastfood', adiyla: true, urun: ['sandvic', 'soguk_sandvic', 'salata', 'brownie', 'kola_gazoz'] }),
  C('Köfte zinciri', ['kofteci yusuf', 'kofteci ramiz', 'sultanahmet koftecisi'], { tur: 'lokanta', adiyla: true, urun: ['kofte', 'inegol_kofte', 'sucuk', 'salata', 'ayran', 'kunefe', 'mercimek_corbasi'] }),
  C('Döner zinciri', ['hd iskender', 'baydoner', 'bereket doner', 'kasap doner', 'maydonoz doner', 'oncu doner', 'pilavcı', 'usta donerci'], { tur: 'donerci', adiyla: true, urun: ['doner', 'et_doner', 'tavuk_doner', 'iskender', 'tavuk_doner_durum', 'ayran'] }),
  C('Çiğköfte zinciri', ['komagene', 'oses', 'battalbey', 'cigkoftem', 'cig koftem', 'lagash', 'adiyaman cigkofte'], { tur: 'cigkofte', adiyla: true, urun: ['cig_kofte', 'icli_kofte', 'ayran', 'salgam_suyu'] }),
  C('Kokoreç & midye', ['sampiyon kokorec', 'midyeci ahmet', 'kizilkayalar'], { tur: 'fastfood', adiyla: true, urun: ['kokorec', 'midye', 'midye_tava', 'islak_hamburger', 'ayran'] }),

  // Akaryakıt
  C('Akaryakıt istasyonu', ['opet', 'shell', 'petrol ofisi', 'po petrol ofisi', 'bp', 'total', 'totalenergies', 'aytemiz', 'lukoil', 'tp', 'turkiye petrolleri', 'go', 'alpet', 'sunpet', 'moil'], { tur: 'akaryakit', kati: ['akaryakit'], adiyla: true, urun: CORE.akaryakit }),
];

// ---- Dükkan adındaki açık ipuçları: [kalıp, eklenen ürünler] (yalnızca uyumlu türlerde) ----
const FOOD = Object.keys(CATEGORIES).filter((k) => CATEGORIES[k].food).concat(['bufe']);
const NAME_HINTS = [
  [/\bkokorec/, ['kokorec', 'istanbul_kokorec']], [/\btantuni/, ['tantuni']], [/\bkumpir/, ['kumpir']], [/\bwaffle/, ['waffle']],
  [/\bmanti(ci)?\b/, ['manti']], [/\bcig ?kofte/, ['cig_kofte']], [/\bbeyran/, ['beyran']], [/\biskembe/, ['iskembe', 'kelle_paca']],
  [/\bcorba/, ['mercimek_corbasi', 'iskembe', 'kelle_paca']], [/\blahmacun/, ['lahmacun', 'citir_lahmacun']], [/\bpide/, ['pide', 'kiymali_pide', 'kusbasili_pide', 'kasarli_pide']],
  [/\betli ?ekmek/, ['etli_ekmek']], [/\bkunefe/, ['kunefe']], [/\bbaklava/, ['baklava']], [/\bkatmer/, ['katmer']], [/\bdondurma/, ['dondurma']],
  [/\bsimit/, ['simit']], [/\bborek/, ['borek', 'su_boregi']], [/\bpogaca/, ['pogaca', 'peynirli_pogaca', 'kasarli_pogaca']], [/\bdoner/, ['doner', 'et_doner', 'tavuk_doner']],
  [/\bkebap|\bocakbasi/, ['adana', 'urfa_kebap']], [/\biskender/, ['iskender']], [/\bkofte(ci|si)?\b/, ['kofte']], [/\bpizza/, ['pizza', 'havai_pizza', 'pizza_margarita']],
  [/\bburger/, ['burger', 'smash_burger', 'patates_kizartmasi']], [/\bsushi/, ['sushi']], [/\bramen|\bnoodle/, ['ramen']], [/\bbalik|\bhamsi/, ['levrek', 'hamsi']], [/\bmidye/, ['midye']],
  [/\bciger/, ['ciger']], [/\btost/, ['tost']], [/\bgozleme/, ['gozleme']], [/\bcib?orek|\bciborek/, ['ciborek']], [/\bkahvalti/, ['serpme_kahvalti', 'kahvalti_tabagi']],
  [/\bfirin|\bunlu mamul|\bekmek(ci|leri)?\b/, ['ekmek', 'simit', 'pogaca']], [/\bpasta/, ['yas_pasta']], [/\bcoffee|\bkahve/, ['kahve', 'turk_kahvesi']], [/\btavuk|\bpilic/, ['tavuk_kanat']],
  [/\bpilav/, ['nohut_pilav']], [/\bsteak/, ['steak']], [/\bturşu|\btursu/, ['tursu']], [/\bkumru/, ['kumru']], [/\bboyoz/, ['boyoz']], [/\bwrap|\bdurum/, ['tavuk_doner_durum']],
];

// Adından ne sattığı belli olan ya da perakende satmayan yerler: [kalıp, türler (boş = hepsi), ürünler]
const ONLY = [
  [/\bmudurlu|genel merkez|\bdepo(su)?$|\bfabrika|\btoplanti|\blojistik/, null, []],
  [/\b(ikinci el|2 ?el|spotcu)\b/, null, []],
  [/\bhali (yikama|saha)|\b(kuru temizleme|camasirhane|oto yikama|dugun salonu|klinik|dernegi|okulu|koleji)\b/, null, []],
  [/\b(teknik servis|yetkili servis|servisi)\b/, ['elektronik', 'beyaz_esya', 'telefoncu', 'elektrik'], []],
  [/\bolta|\bbalik av|\bav (malzeme|bayi|market)|\bavcilik/, null, ['olta_misina', 'kamp_ekipman', 'termos', 'kamp_cadiri']],
  [/\b(fitness|gym|pilates|spor salonu|spor kulubu|yuzme|jimnastik)\b/, ['spor'], []],
  [/\bbisiklet/, ['spor'], CORE.bisiklet],
  [/\bgelinlik|\babiye|\bdamatlik/, ['giyim', 'terzi'], ['elbise_takim']],
  [/\bayakkabi tamir|\blostra/, null, ['ayakkabi_boyasi']],
  [/\blastik/, ['oto_servis', 'oto_parca'], ['oto_lastik']],
  [/\bparke|\bbeton\b|\bprefabrik/, null, []],
  [/\b(yatak|baza)/, ['mobilya', 'perde'], ['yatak', 'yastik_yorgan', 'nevresim']],
  [/\bhali/, ['mobilya', 'perde'], ['hali_kilim']],
  [/\b(bilgisayar|computer|bilisim)/, ['elektronik'], ['laptop', ...CORE.elektronik]],
  [/\b(telefon|gsm|iletisim)/, ['elektronik'], CORE.telefoncu],
  [/\b(playstation|internet cafe|oyun salonu|okey|kiraathane|kahvehane)/, ['kafe', 'cay_kahve', 'lokanta', 'restoran'], ['cay', 'turk_kahvesi', 'kola_gazoz', 'su']],
  [/\b(balik|hamsi)/, ['restoran', 'lokanta'], CORE.balikci_rest],
  [/\bayakkabi/, ['giyim', 'oto_servis'], CORE.ayakkabi],
];

const chainIndex = [];
for (const c of CHAINS) for (const a of c.ad) chainIndex.push({ a, c });
chainIndex.sort((x, y) => y.a.length - x.a.length);

/** Dükkan bir zincirin şubesi mi? Belirsiz adlarda (Mavi, Mango…) tür de tutmalı. */
export function chainOf(place) {
  if (!place) return null;
  for (const src of [place.brand, place.name]) {
    const n = norm(src || '');
    if (!n) continue;
    for (const { a, c } of chainIndex) {
      if (n !== a && !n.startsWith(`${a} `)) continue;
      if (c.kati && !c.kati.includes(place.cat)) continue;
      // Tek kelimelik kısa adlarda devamı başka bir iş adıysa zincir sayma ("Nero Kuaför", "Karaca Oto")
      if (n !== a && /\b(kuafor|berber|oto|otomotiv|emlak|insaat|restoran|restaurant|cafe|kafe|lokanta\w*|kebap|kofte|kunefe|et mangal|mobilya|servis|service|teknik|yikama|dugun|cicek|optik)\b/.test(n.slice(a.length)) && !/optik|kofte|cafe|kafe|cicek/.test(a) && !['kafe', 'fastfood'].includes(c.tur)) continue;
      return c;
    }
  }
  return null;
}

const profileCache = new WeakMap();
const sharedSets = new Map();

/**
 * Dükkanın tahmini ürün profili.
 * @returns {{ chain, order: string[], tier: Map<string, number>, label: string, note: string }}
 * tier: 3 = zincirin kendi reyonu / dükkan adında yazıyor, 2 = bu tür dükkanda genelde bulunur
 */
export function profileOf(place) {
  const hit = profileCache.get(place);
  if (hit) return hit;
  const nm = norm(place.name || '');
  const only = ONLY.find(([re, cats]) => (!cats || cats.includes(place.cat)) && re.test(nm));
  const chain = only && !only[2].length ? null : chainOf(place);
  let prof;
  if (only && !chain) {
    const order = only[2].filter((id) => PRODUCT_BY_ID[id]);
    prof = { chain: null, order, tier: new Map(order.map((id) => [id, 2])) };
  } else if (chain) {
    const key = `z:${chain.id}`;
    prof = sharedSets.get(key);
    if (!prof) {
      const order = [...new Set(chain.urun)].filter((id) => PRODUCT_BY_ID[id]);
      prof = { chain, order, tier: new Map(order.map((id) => [id, chain.kaynak === 'site' ? 3 : 2.5])) };
      sharedSets.set(key, prof);
    }
    if (chain.adiyla) prof = { ...prof };
  } else {
    const base = CORE[place.cat] || [];
    const n = FOOD.includes(place.cat) ? nm : '';
    const extra = [];
    if (n) for (const [re, ids] of NAME_HINTS) if (re.test(n)) extra.push(...ids);
    if (extra.length) {
      const order = [...new Set([...extra, ...base])].filter((id) => PRODUCT_BY_ID[id]);
      const ex = new Set(extra);
      prof = { chain: null, order, tier: new Map(order.map((id) => [id, ex.has(id) ? 3 : 2])), named: ex };
    } else {
      const key = `t:${place.cat}`;
      prof = sharedSets.get(key);
      if (!prof) {
        const order = base.filter((id) => PRODUCT_BY_ID[id]);
        prof = { chain: null, order, tier: new Map(order.map((id) => [id, 2])) };
        sharedSets.set(key, prof);
      }
    }
  }
  profileCache.set(place, prof);
  return prof;
}

/** Bu ürün bu dükkanda beklenir mi? 0 = beklenmez. */
export function expectTier(place, productId) {
  return profileOf(place).tier.get(productId) || 0;
}

/** Tahminin nereden geldiğini tek cümleyle söyler. */
export function expectReason(place, productId = null) {
  const p = profileOf(place);
  if (p.chain) {
    if (p.chain.kaynak === 'site') return `${p.chain.id} internet sitesindeki reyonlara göre`;
    return `${place.name || p.chain.id} gibi mağazalarda genelde bulunur`;
  }
  if (productId && p.named?.has(productId)) return 'Dükkanın adında geçiyor';
  return `${CATEGORIES[place.cat]?.name || 'Bu tür dükkan'} türünde genelde bulunur`;
}

export const hasWeekly = (place) => Boolean(profileOf(place).chain?.aktuel);
