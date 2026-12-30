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

export const SOURCE_CHECKED = '2026-12-25';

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
  temel_gida: ['bakliyat', 'makarna_paket', 'hazir_noodle', 'hazir_corba', 'sivi_yag', 'zeytinyagi', 'seker_un', 'salca', 'ketcap_mayonez', 'cay_paket', 'baharat_set', 'konserve_ton', 'tursu'],
  atistirmalik: ['cips_cikolata', 'kuruyemis_karisik'],
  icecek: ['su', 'kola_gazoz', 'enerji_soguk_cay', 'maden_suyu', 'meyve_suyu', 'ayran', 'hazir_kahve', 'bitki_cayi'],
  donuk: ['donmus_gida'],
  hazir_yemek: ['meze', 'salata'],
  dondurma: ['dondurma_paket'],
  temizlik: ['temizlik', 'yuzey_temizleyici', 'cop_poseti', 'strec_folyo', 'karton_bardak', 'bulasik_sungeri', 'oda_spreyi'],
  kisisel_bakim: ['sampuan', 'dus_jeli', 'dis_macunu', 'deodorant', 'tiras_bicagi', 'hijyenik_ped', 'nemlendirici', 'islak_mendil', 'kolonya'],
  kagit: ['tuvalet_kagidi', 'islak_mendil', 'strec_folyo', 'karton_bardak'],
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
  kozmetik_saglik: ['vitamin', 'yara_bandi'],
  kozmetik_ayak: ['ortopedik_urun'],
  kirtasiye_kucuk: ['defter', 'kalem', 'boya_kalemi'],
  ofis: ['a4_kagit', 'kalem', 'zimba'],
  kozmetik_aksesuar: ['corap', 'semsiye', 'sac_duzlestirici', 'tiras_makinesi'],
};

const depts = (...names) => {
  const lists = names.map((n) => DEPT[n]);
  const out = [];
  const maxLen = Math.max(0, ...lists.map((l) => l.length));
  // reyonlardan sırayla al: ilk görünen ürünler tek reyona yığılmasın ve hiçbir ürün atlanmasın
  for (let i = 0; i < maxLen; i++) for (const l of lists) if (l[i] && !out.includes(l[i])) out.push(l[i]);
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
  market: ['ekmek', 'sut', 'yumurta', 'su', 'kola_gazoz', 'enerji_soguk_cay', 'cips_cikolata', 'yogurt', 'beyaz_peynir', 'kasar', 'zeytin', 'bakliyat', 'makarna_paket', 'hazir_noodle', 'hazir_corba', 'sivi_yag', 'seker_un', 'cay_paket', 'salca', 'ketcap_mayonez', 'ayran', 'maden_suyu', 'meyve_suyu', 'dondurma_paket', 'temizlik', 'tuvalet_kagidi', 'cop_poseti', 'strec_folyo', 'karton_bardak', 'islak_mendil', 'sampuan', 'dis_macunu', 'domates', 'patates_sogan', 'sucuk', 'konserve_ton', 'pil', 'cakmak', 'kuruyemis_karisik', 'bebek_bezi', 'hijyenik_ped', 'tiras_bicagi', 'deodorant', 'hazir_kahve'],
  bufe: ['su', 'kola_gazoz', 'enerji_soguk_cay', 'cips_cikolata', 'hazir_noodle', 'cakmak', 'gazete', 'dondurma_paket', 'tost', 'ayran', 'maden_suyu', 'dergi', 'pil', 'sandvic'],
  kozmetik: KOZMETIK_MARKET,
  kuafor: ['sac_boyasi', 'sac_sekillendirici', 'sac_kremi', 'kuru_sampuan'],
  eczane: ['ates_dusurucu', 'vitamin', 'yara_bandi', 'bogaz_pastili', 'maske', 'serum_fizyolojik', 'pisik_kremi', 'gunes_kremi', 'nemlendirici', 'alkol_antiseptik', 'tansiyon_aleti', 'ates_olcer', 'gebelik_testi', 'prezervatif', 'devam_sutu', 'biberon', 'lens_solusyonu', 'dizilik_bileklik', 'yuz_temizleme', 'dudak_balmi', 'takviye_spor', 'sicak_su_torbasi', 'soguk_kompres', 'kulak_tikaci', 'sinek_kovucu'],
  hirdavat: ['civata', 'vida', 'priz_anahtar', 'conta', 'dubel', 'silikon', 'matkap_ucu', 'pense_tornavida', 'cekic_testere', 'izole_bant', 'wd40', 'japon_yapistirici', 'metre_terazi', 'kilit', 'kapi_kolu', 'musluk', 'sifon', 'teflon_bant', 'klima_gider', 'halat_ip', 'zımpara', 'firca', 'koli_ip', 'kapi_fitili', 'led_ampul', 'maket_bicagi', 'sprey_boya', 'bahce_hortumu'],
  yapi_market: ['civata', 'vida', 'priz_anahtar', 'dubel', 'silikon', 'plastik_boya', 'firca', 'matkap_sarjli', 'matkap_ucu', 'musluk', 'led_ampul', 'priz_cogaltici', 'kilit', 'kapi_kolu', 'kornis', 'alci_derz', 'banyo_dus', 'pvc_boru', 'klima_gider', 'kablo', 'bahce_hortumu', 'merdiven', 'metre_terazi', 'pense_tornavida', 'duvar_kagidi', 'kapi_fitili', 'sineklik', 'klozet_lavabo', 'avize_lamba', 'seramik_parke'],
  boya: ['plastik_boya', 'firca', 'sprey_boya', 'zımpara', 'alci_derz', 'duvar_kagidi'],
  elektrik: ['led_ampul', 'avize_lamba', 'priz_anahtar', 'kablo', 'sigorta', 'priz_cogaltici', 'izole_bant', 'kablo_kanali', 'kablo_baglayici', 'led_serit', 'avometre'],
  tesisat: ['musluk', 'klozet_lavabo', 'termosifon_kombi', 'conta', 'sifon', 'pvc_boru', 'teflon_bant', 'klima_gider', 'banyo_dus', 'kombi_termostat', 'camasir_makinesi_hortum', 'kombi_bakim'],
  oto_parca: ['motor_yagi', 'yag_filtresi', 'fren_balatasi', 'silecek', 'far_ampulu', 'aku', 'antifriz', 'buji', 'cam_suyu', 'oto_sigorta', 'triger', 'trafik_seti', 'oto_paspas', 'oto_koku', 'oto_sampuan', 'oto_ampul_ic', 'bijon_anahtari', 'aku_takviye'],
  oto_servis: ['oto_lastik', 'motor_yagi', 'yag_filtresi', 'fren_balatasi', 'aku', 'silecek'],
  akaryakit: ['cam_suyu', 'motor_yagi', 'adblue', 'antifriz', 'silecek', 'oto_koku', 'su', 'kola_gazoz', 'cips_cikolata', 'kahve', 'sandvic', 'trafik_seti'],
  kirtasiye: ['defter', 'dolma_kalem', 'a4_kagit', 'boya_kalemi', 'renkli_a4', 'fotokopi', 'yapiskan_not', 'zimba', 'koli_bandi', 'test_kitabi', 'maket_bicagi', 'akrilik_boya', 'hobi_malzeme', 'hediye_paketi', 'boyama_kitabi', 'sirt_cantasi', 'usb_bellek'],
  kitapci: ['kitap', 'test_kitabi', 'cocuk_kitabi', 'dergi', 'cizgi_roman', 'boyama_kitabi', 'ingilizce_kitap', 'yacht_turkiye', 'defter', 'bulmaca_dergi', 'gazete', 'harita_atlas'],
  giyim: ['tisort', 'pantolon', 'gomlek', 'kazak_hirka', 'mont_ceket', 'elbise_etek', 'elbise_takim', 'ic_camasiri', 'corap', 'pijama', 'kemer_kravat', 'sapka_atki', 'mayo_bikini'],
  ayakkabi: ['spor_ayakkabi', 'klasik_ayakkabi', 'bot_cizme', 'terlik_sandalet', 'topuklu_ayakkabi', 'cocuk_ayakkabi', 'ayakkabi_boyasi', 'ayakkabi_cekecegi', 'ortopedik_urun'],
  canta: ['canta', 'sirt_cantasi', 'cuzdan', 'valiz', 'kemer_kravat', 'semsiye'],
  tuhafiye: ['iplik', 'dugme', 'fermuar', 'orgu_yunu', 'corap', 'toka', 'ic_camasiri'],
  terzi: ['paca_kisaltma', 'fermuar', 'dugme'],
  perde: ['perde', 'kornis', 'nevresim', 'yastik_yorgan', 'havlu_bornoz', 'battaniye', 'kirlent', 'hali_kilim'],
  cicekci: ['gul_buketi', 'orkide'],
  elektronik: ['sarj_kablosu', 'sarj_adaptoru', 'kulaklik', 'powerbank', 'mouse', 'usb_bellek', 'hdmi_kablo', 'ethernet_kablo', 'laptop_sarj', 'ssd_ram', 'router_modem', 'bluetooth_hoparlor', 'pil', 'dugme_pil', 'otg_donusturucu', 'kartus_toner', 'oyun_kolu', 'webcam_mikrofon', 'lightning_kablo', 'sd_kart', 'power_kablosu', 'tv_kumanda', 'aux_kablo'],
  telefoncu: ['cep_telefonu', 'telefon_kilifi', 'ekran_koruyucu', 'sarj_kablosu', 'lightning_kablo', 'sarj_adaptoru', 'kulaklik', 'powerbank', 'telefon_tamir', 'telefon_tutucu', 'akilli_saat_kordon', 'bluetooth_hoparlor', 'sd_kart'],
  beyaz_esya: ['buzdolabi', 'camasir_makinesi', 'bulasik_makinesi', 'firin_ocak', 'televizyon', 'klima', 'supurge', 'kurutma_makinesi', 'derin_dondurucu', 'utu', 'kettle', 'tost_makinesi', 'vantilator', 'su_aritma'],
  mobilya: ['koltuk', 'masa_sandalye', 'yatak', 'gardirop', 'tv_unitesi', 'genc_odasi', 'kitaplik', 'cerceve_ayna'],
  zuccaciye: ['bardak_fincan', 'tabak_catal', 'tencere', 'saklama_kabi', 'kek_kalibi', 'cezve_caydanlik', 'termos', 'french_press', 'hurc_organizer', 'bulasik_sungeri', 'mum_koku'],
  hediyelik: ['hediye_paketi', 'parti_balon', 'parti_sus', 'taki_kutu', 'mum_koku', 'hediye_karti', 'cerceve_ayna', 'cuzdan'],
  oyuncak: ['oyuncak', 'kutu_oyunu', 'boyama_kitabi', 'futbol_topu', 'parti_balon'],
  bebek: ['bebek_bezi', 'bebek_giyim', 'biberon', 'islak_mendil', 'devam_sutu', 'bebek_arabasi', 'mama_sandalyesi', 'oto_cocuk_koltugu', 'bebek_puset', 'pisik_kremi', 'ates_olcer'],
  petshop: ['kedi_mamasi', 'kopek_mamasi', 'kedi_kumu', 'tasma', 'kedi_oyuncak', 'kopek_bakim', 'kus_yemi', 'akvaryum_malzeme'],
  kuyumcu: ['altin_taki', 'altin_gumus', 'pirlanta', 'kol_saati', 'pil_saat'],
  optik: ['numarali_gozluk', 'gunes_gozlugu', 'kontakt_lens', 'lens_solusyonu', 'gozluk_vidasi'],
  spor: ['spor_ayakkabi', 'futbol_topu', 'yoga_mati', 'yuzucu_gozlugu', 'kamp_cadiri', 'termos', 'raket_tenis', 'kis_ekipman', 'sirt_cantasi', 'kamp_ekipman', 'takviye_spor'],
  bisiklet: ['bisiklet', 'bisiklet_lastigi', 'bisiklet_aksesuar', 'zincir_yagi', 'kask_vizoru', 'motosiklet_kilidi'],
  anahtarci: ['anahtar_kopyala', 'kilit', 'dugme_pil'],
  muzik: ['gitar_teli', 'muzikalet', 'mikrofon_stand', 'plak_pikap'],
  fotograf: ['vesikalik', 'fotokopi', 'cerceve_ayna', 'polaroid_film', 'sd_kart'],
  avm: ['tisort', 'spor_ayakkabi', 'parfum', 'mont_ceket', 'canta', 'oyuncak'],
};

// ---- Zincirler ----
// ad: normalleştirilmiş dükkan adının başı. tur: zincirin gerçek türü. kati: ad tek başına belirsizse (Mavi, Mango…)
// yalnızca kaynak tür listedeyse eşleşir. aktuel: haftalık değişen ürünleri olan zincir (bunlar tahmine girmez).
// Adın sonundaki ~: gündelik bir kelime ya da soyadı; devamında iş adı geçerse (Mavi Butik, Vatan Elektrik) zincir sayılmaz.
// SITE(...) olanların listesi o markanın kendi sitesindeki reyonlardan çıkarıldı; diğerleri (adiyla) türünün genel listesidir.
const C = (id, ad, ozellik) => ({ id, ad, ...ozellik });
const SITE = (url, tarih = SOURCE_CHECKED) => ({ kaynak: 'site', url, tarih });
const GEN = { adiyla: true };

// Kaynak haritadaki tür bazen yanlıştır (Madame Coco "hırdavat" görünür); bu türlerde de eşleşsin.
const K_GIYIM = ['giyim', 'avm', 'ayakkabi', 'canta', 'tuhafiye', 'spor', 'terzi'];
const K_AYAK = ['ayakkabi', 'giyim', 'canta', 'spor', 'avm'];
const K_EV = ['zuccaciye', 'mobilya', 'perde', 'avm', 'hediyelik', 'beyaz_esya', 'hirdavat', 'yapi_market'];
const K_MOB = ['mobilya', 'perde', 'hirdavat', 'yapi_market', 'zuccaciye', 'avm'];
const K_MARKET = ['market', 'bufe', 'avm', 'manav', 'sarkuteri'];
const K_ELEK = ['elektronik', 'telefoncu', 'beyaz_esya', 'avm', 'elektrik'];
const K_TAKI = ['kuyumcu', 'giyim', 'hediyelik', 'avm'];
const K_KAFE = ['kafe', 'cay_kahve', 'restoran', 'pastane', 'tatlici', 'firin'];

const GIYIM_AILE = ['tisort', 'pantolon', 'gomlek', 'kazak_hirka', 'elbise_etek', 'mont_ceket', 'cocuk_giyim', 'ic_camasiri', 'pijama', 'corap', 'esofman', 'spor_ayakkabi', 'canta', 'sapka_atki', 'mayo_bikini'];
const GIYIM_ERKEK = ['elbise_takim', 'gomlek', 'pantolon', 'mont_ceket', 'kazak_hirka', 'tisort', 'klasik_ayakkabi', 'kemer_kravat', 'corap', 'ic_camasiri', 'sapka_atki', 'cuzdan'];
const GIYIM_KADIN = ['elbise_etek', 'gomlek', 'pantolon', 'mont_ceket', 'kazak_hirka', 'tisort', 'canta', 'topuklu_ayakkabi', 'bot_cizme', 'altin_gumus', 'sapka_atki'];
const IC_GIYIM = ['ic_camasiri', 'corap', 'pijama', 'mayo_bikini'];
const SPOR_GIYIM = ['spor_ayakkabi', 'esofman', 'tisort', 'mont_ceket', 'corap', 'sirt_cantasi', 'sapka_atki', 'cocuk_ayakkabi', 'terlik_sandalet'];
const MOBILYA = ['koltuk', 'yatak', 'gardirop', 'masa_sandalye', 'tv_unitesi', 'genc_odasi'];
const BEYAZ = ['buzdolabi', 'camasir_makinesi', 'bulasik_makinesi', 'kurutma_makinesi', 'firin_ocak', 'televizyon', 'klima', 'supurge', 'derin_dondurucu', 'mikrodalga'];
const MINI_MARKET = depts('icecek', 'atistirmalik', 'sut_kahvalti', 'firin', 'temel_gida', 'dondurma', 'temizlik', 'kagit', 'kisisel_bakim').slice(0, 34);
const BURGER = ['burger', 'burger_tavuk', 'patates_kizartmasi', 'tavuk_kanat', 'kola_gazoz', 'dondurma'];
const KAHVECI = ['kahve', 'filtre_kahve', 'turk_kahvesi', 'cold_brew', 'cay', 'san_sebastian', 'kruvasan', 'brownie', 'sandvic', 'sahlep', 'kahve_cekirdek'];
const ESKI = '2026-12-24';

export const CHAINS = [
  // ---- Marketler ----
  C('A101', ['a101', 'a 101'], { tur: 'market', aktuel: true, ...SITE('a101.com.tr/kapida', ESKI),
    urun: depts('meyve_sebze', 'et_sarkuteri', 'sut_kahvalti', 'firin', 'temel_gida', 'atistirmalik', 'icecek', 'donuk', 'dondurma', 'temizlik', 'kisisel_bakim', 'kagit', 'elektronik_kucuk', 'bebek', 'evcil', 'ev_yasam') }),
  C('Şok', ['sok market', 'sok mini', 'sok'], { tur: 'market', kati: K_MARKET, aktuel: true, ...SITE('sokmarket.com.tr', ESKI),
    urun: depts('temel_gida', 'et_sarkuteri', 'meyve_sebze', 'sut_kahvalti', 'atistirmalik', 'icecek', 'firin', 'donuk', 'dondurma', 'temizlik', 'kagit', 'kisisel_bakim', 'bebek', 'oyuncak', 'ev_yasam', 'evcil', 'giyim_kucuk', 'elektronik_kucuk') }),
  C('BİM', ['bim'], { tur: 'market', kati: K_MARKET, aktuel: true, ...SITE('bim.com.tr', ESKI),
    urun: depts('sut_kahvalti', 'et_sarkuteri', 'icecek', 'temel_gida', 'firin', 'atistirmalik', 'meyve_sebze', 'donuk', 'temizlik', 'kagit') }),
  C('File Market', ['file market', 'file~'], { tur: 'market', kati: K_MARKET, ...SITE('file.com.tr'),
    urun: depts('et_sarkuteri', 'meyve_sebze', 'sut_kahvalti', 'firin', 'firin_taze', 'temel_gida', 'atistirmalik', 'icecek', 'donuk', 'dondurma', 'temizlik', 'kagit', 'kisisel_bakim', 'bebek') }),
  // Migros Jet ve büfe boyu mağazalar: tam süpermarket reyonu beklenmez
  C('Migros Jet', ['migros jet', 'carrefoursa mini', 'shell select'], { tur: 'market', ...GEN, urun: MINI_MARKET }),
  C('Migros', ['migros', 'm migros', 'mm migros', 'mmm migros', 'macrocenter', 'macro center'], { tur: 'market', ...SITE('migros.com.tr', ESKI),
    urun: depts('meyve_sebze', 'et_sarkuteri', 'sut_kahvalti', 'temel_gida', 'icecek', 'atistirmalik', 'dondurma', 'firin', 'firin_taze', 'hazir_yemek', 'donuk', 'temizlik', 'kisisel_bakim', 'kagit', 'bebek', 'ev_yasam', 'kirtasiye', 'oyuncak', 'evcil', 'elektronik_kucuk', 'balik', 'gurme_peynir', 'egzotik_meyve', 'cicek') }),
  C('CarrefourSA', ['carrefoursa', 'carrefour'], { tur: 'market', ...SITE('carrefoursa.com'),
    urun: depts('meyve_sebze', 'et_sarkuteri', 'sut_kahvalti', 'firin', 'temel_gida', 'atistirmalik', 'icecek', 'hazir_yemek', 'donuk', 'dondurma', 'temizlik', 'kagit', 'kisisel_bakim', 'bebek', 'evcil', 'ev_yasam', 'kirtasiye', 'oyuncak', 'balik', 'egzotik_meyve') }),
  C('Hakmar', ['hakmar', 'hakmar express'], { tur: 'market', aktuel: true, ...SITE('hakmarexpress.com.tr'),
    urun: depts('meyve_sebze', 'et_sarkuteri', 'sut_kahvalti', 'firin', 'temel_gida', 'icecek', 'atistirmalik', 'dondurma', 'kisisel_bakim', 'temizlik', 'kagit', 'bebek', 'evcil', 'ev_yasam', 'giyim_kucuk', 'oyuncak', 'kirtasiye_kucuk') }),
  C('Onur Market', ['onur market'], { tur: 'market', ...SITE('onurmarket.com'),
    urun: depts('meyve_sebze', 'et_sarkuteri', 'sut_kahvalti', 'firin', 'temel_gida', 'atistirmalik', 'icecek', 'dondurma', 'donuk', 'temizlik', 'kagit', 'kisisel_bakim', 'bebek', 'ev_yasam', 'evcil', 'egzotik_meyve') }),
  C('Happy Center', ['happy center'], { tur: 'market', ...SITE('happycenter.com.tr'),
    urun: depts('meyve_sebze', 'temel_gida', 'atistirmalik', 'sut_kahvalti', 'dondurma', 'icecek', 'et_sarkuteri', 'firin', 'temizlik', 'kagit', 'bebek', 'kisisel_bakim') }),
  C('Mopaş', ['mopas'], { tur: 'market', ...SITE('mopas.com.tr'),
    urun: depts('meyve_sebze', 'et_sarkuteri', 'sut_kahvalti', 'firin', 'temel_gida', 'atistirmalik', 'icecek', 'hazir_yemek', 'temizlik', 'kagit', 'kisisel_bakim', 'bebek', 'evcil', 'donuk') }),
  C('Tarım Kredi Koop Market', ['tarim kredi', 'turkiye tarim kredi', 'turkiye tarim'], { tur: 'market', kati: K_MARKET, ...SITE('tkkoop.com.tr'),
    urun: depts('temel_gida', 'sut_kahvalti', 'et_sarkuteri', 'meyve_sebze', 'icecek', 'atistirmalik', 'dondurma', 'firin', 'temizlik', 'kagit', 'kisisel_bakim', 'ev_yasam') }),
  C('Metro', ['metro market', 'metro grossmarket', 'metro toptanci', 'metro gross market'], { tur: 'market', ...SITE('metro-tr.com'),
    urun: depts('et_sarkuteri', 'balik', 'meyve_sebze', 'sut_kahvalti', 'temel_gida', 'icecek', 'atistirmalik', 'donuk', 'temizlik', 'kagit', 'kisisel_bakim', 'ofis', 'ev_yasam', 'gurme_peynir') }),
  C('Bizim Toptan', ['bizim toptan'], { tur: 'market', ...SITE('bizimtoptan.com.tr'),
    urun: depts('temel_gida', 'atistirmalik', 'icecek', 'sut_kahvalti', 'et_sarkuteri', 'donuk', 'temizlik', 'kagit', 'kisisel_bakim', 'bebek', 'evcil') }),
  C('Süpermarket', ['kim market', 'cagdas market', 'altunbilekler', 'bicen', 'seyhanlar', 'cagri market', 'cagri hipermarket', 'gurmar', 'pehlivanoglu', 'yunus market'], { tur: 'market', ...GEN, urun: SUPERMARKET }),
  C('Mahalle marketi zinciri', ['ekomini', 'sec market', 'sec~'], { tur: 'market', kati: K_MARKET, ...GEN, urun: CORE.market }),
  C('Peynirci', ['peynirci baba', 'kaya ciftligi'], { tur: 'sarkuteri', ...GEN, urun: CORE.sarkuteri }),

  // ---- Kozmetik ----
  C('Gratis', ['gratis'], { tur: 'kozmetik', ...SITE('gratis.com', ESKI), urun: KOZMETIK_MARKET }),
  C('Rossmann', ['rossmann'], { tur: 'kozmetik', ...SITE('rossmann.com.tr'),
    urun: ['advent_calendar', ...depts('parfum_deo', 'makyaj', 'cilt', 'sac', 'hijyen', 'kagit', 'gunes', 'erkek', 'kozmetik_ayak')] }),
  C('Watsons', ['watsons'], { tur: 'kozmetik', ...SITE('watsons.com.tr'),
    urun: depts('makyaj', 'cilt', 'sac', 'parfum_deo', 'hijyen', 'gunes', 'erkek', 'kozmetik_bebek', 'kozmetik_saglik', 'kozmetik_ev', 'kozmetik_aksesuar') }),
  C('Kozmetik marketi', ['eve shop', 'eveshop', 'eve~', 'cosmetica'], { tur: 'kozmetik', kati: ['kozmetik', 'market', 'avm', 'eczane', 'kuafor'], ...GEN, urun: KOZMETIK_MARKET }),
  C('Flormar', ['flormar'], { tur: 'kozmetik', ...SITE('flormar.com.tr'), urun: ['ruj', 'oje', 'maskara', 'fondoten', 'kapatıcı', 'dudak_balmi', 'makyaj_temizleyici', 'nemlendirici', 'makyaj_sungeri', 'tirnak_bakim'] }),
  C('Golden Rose', ['golden rose'], { tur: 'kozmetik', ...SITE('shop.goldenrose.com.tr'), urun: ['oje', 'ruj', 'fondoten', 'maskara', 'kapatıcı', 'dudak_balmi', 'parfum', 'makyaj_sungeri'] }),
  C('Sephora', ['sephora'], { tur: 'kozmetik', ...SITE('sephora.com.tr'), urun: ['parfum', 'ruj', 'fondoten', 'maskara', 'cilt_serumu', 'nemlendirici', 'yuz_maskesi', 'oje', 'sampuan', 'sac_kremi', 'sac_fircasi', 'gunes_kremi', 'dus_jeli', 'makyaj_sungeri'] }),
  C('Parfüm mağazası', ['bargello', 'd p'], { tur: 'kozmetik', kati: ['kozmetik', 'avm', 'hediyelik'], ...GEN, urun: ['parfum', 'kolonya', 'deodorant', 'mum_koku', 'oda_spreyi'] }),
  C('Parfümeri', ['mac cosmetics', 'kiko~', 'yves rocher', 'the body shop', 'douglas', 'beaulis'], { tur: 'kozmetik', ...GEN,
    urun: ['ruj', 'maskara', 'fondoten', 'kapatıcı', 'oje', 'parfum', 'nemlendirici', 'cilt_serumu', 'makyaj_sungeri', 'makyaj_temizleyici', 'yuz_maskesi', 'dudak_balmi'] }),

  // ---- Giyim ----
  C('LC Waikiki', ['lc waikiki', 'lcw', 'lcwaikiki'], { tur: 'giyim', ...SITE('lcw.com'),
    urun: ['tisort', 'pantolon', 'kazak_hirka', 'mont_ceket', 'cocuk_giyim', 'bebek_giyim', 'gomlek', 'ic_camasiri', 'pijama', 'corap', 'esofman', 'elbise_etek', 'spor_ayakkabi', 'cocuk_ayakkabi', 'sapka_atki', 'canta', 'nevresim', 'havlu_bornoz'] }),
  C('DeFacto', ['defacto'], { tur: 'giyim', ...SITE('defacto.com.tr'),
    urun: ['tisort', 'pantolon', 'kazak_hirka', 'mont_ceket', 'elbise_etek', 'cocuk_giyim', 'gomlek', 'ic_camasiri', 'pijama', 'corap', 'esofman', 'spor_ayakkabi', 'sapka_atki'] }),
  C('Koton', ['koton'], { tur: 'giyim', kati: K_GIYIM, ...SITE('koton.com'),
    urun: ['mont_ceket', 'kazak_hirka', 'elbise_etek', 'pantolon', 'tisort', 'gomlek', 'cocuk_giyim', 'bebek_giyim', 'elbise_takim', 'ic_camasiri', 'pijama', 'spor_ayakkabi', 'kemer_kravat', 'altin_gumus'] }),
  C('Mavi', ['mavi~', 'mavi jeans'], { tur: 'giyim', kati: ['giyim', 'avm', 'ayakkabi', 'canta'], ...SITE('mavi.com'),
    urun: ['pantolon', 'tisort', 'kazak_hirka', 'mont_ceket', 'gomlek', 'elbise_etek', 'cocuk_giyim', 'sapka_atki', 'canta', 'cuzdan', 'kemer_kravat', 'ic_camasiri'] }),
  C('Boyner', ['boyner'], { tur: 'giyim', ...SITE('boyner.com.tr'),
    urun: ['mont_ceket', 'pantolon', 'elbise_etek', 'spor_ayakkabi', 'gomlek', 'kazak_hirka', 'canta', 'parfum', 'kol_saati', 'cocuk_giyim', 'cocuk_ayakkabi', 'ic_camasiri', 'topuklu_ayakkabi', 'gunes_gozlugu', 'ruj', 'elbise_takim', 'mayo_bikini', 'tabak_catal', 'nevresim', 'altin_gumus'] }),
  C('Beymen', ['beymen', 'beymen club'], { tur: 'giyim', ...SITE('beymen.com'),
    urun: ['elbise_etek', 'elbise_takim', 'canta', 'gomlek', 'mont_ceket', 'pantolon', 'topuklu_ayakkabi', 'spor_ayakkabi', 'parfum', 'ruj', 'corap', 'cocuk_giyim'] }),
  C('Vakko', ['vakko'], { tur: 'giyim', kati: K_GIYIM, ...SITE('vakko.com'), urun: ['elbise_etek', 'elbise_takim', 'kazak_hirka', 'sapka_atki', 'canta', 'klasik_ayakkabi', 'topuklu_ayakkabi', 'altin_gumus', 'parfum', 'mayo_bikini'] }),
  C('İpekyol', ['ipekyol'], { tur: 'giyim', ...SITE('ipekyol.com.tr'), urun: ['elbise_etek', 'gomlek', 'mont_ceket', 'kazak_hirka', 'pantolon', 'canta', 'bot_cizme', 'topuklu_ayakkabi', 'terlik_sandalet', 'cuzdan', 'altin_gumus', 'esofman'] }),
  C('Kiğılı', ['kigili'], { tur: 'giyim', ...SITE('kigili.com'), urun: [...GIYIM_ERKEK, 'esofman', 'spor_ayakkabi', 'parfum'] }),
  C('Altınyıldız Classics', ['altinyildiz', 'altinyildiz classics'], { tur: 'giyim', kati: K_GIYIM, ...SITE('altinyildizclassics.com'), urun: [...GIYIM_ERKEK, 'bot_cizme', 'esofman', 'mayo_bikini'] }),
  C('Sarar', ['sarar'], { tur: 'giyim', kati: K_GIYIM, ...SITE('sarar.com'), urun: ['elbise_takim', 'gomlek', 'pantolon', 'mont_ceket', 'klasik_ayakkabi', 'tisort', 'kazak_hirka', 'elbise_etek', 'sapka_atki', 'ic_camasiri', 'nevresim', 'havlu_bornoz'] }),
  C('Ramsey', ['ramsey'], { tur: 'giyim', kati: K_GIYIM, ...SITE('ramsey.com.tr'), urun: ['elbise_takim', 'gomlek', 'pantolon', 'mont_ceket', 'kazak_hirka', 'tisort', 'klasik_ayakkabi', 'sapka_atki', 'parfum', 'kemer_kravat'] }),
  C('Damat Tween', ['damat tween', 'ds damat', 'd s damat', 'damat~'], { tur: 'giyim', kati: K_GIYIM, ...SITE('damattween.com'), urun: ['elbise_takim', 'gomlek', 'pantolon', 'kazak_hirka', 'tisort', 'klasik_ayakkabi', 'mayo_bikini', 'canta', 'parfum', 'semsiye', 'kemer_kravat'] }),
  C('Hatemoğlu', ['hatemoglu'], { tur: 'giyim', kati: K_GIYIM, ...SITE('hatemoglu.com'), urun: [...GIYIM_ERKEK, 'parfum'] }),
  C('Avva', ['avva'], { tur: 'giyim', kati: K_GIYIM, ...SITE('avva.com.tr'), urun: ['mont_ceket', 'gomlek', 'pantolon', 'elbise_takim', 'tisort', 'kazak_hirka', 'kol_saati', 'kemer_kravat'] }),
  C('Lufian', ['lufian'], { tur: 'giyim', kati: K_GIYIM, ...SITE('lufian.com'), urun: ['tisort', 'gomlek', 'pantolon', 'kazak_hirka', 'mont_ceket', 'ic_camasiri', 'gunes_gozlugu', 'bot_cizme', 'spor_ayakkabi'] }),
  C('Colin\'s', ['colins', 'colin s'], { tur: 'giyim', kati: K_GIYIM, ...SITE('colins.com.tr'), urun: ['pantolon', 'tisort', 'kazak_hirka', 'mont_ceket', 'gomlek', 'esofman', 'elbise_etek', 'sapka_atki', 'kemer_kravat', 'canta', 'terlik_sandalet'] }),
  C('LTB', ['ltb', 'ltb jeans'], { tur: 'giyim', kati: K_GIYIM, ...GEN, urun: ['pantolon', 'mont_ceket', 'tisort', 'gomlek', 'cocuk_giyim'] }),
  C('U.S. Polo Assn.', ['u s polo', 'us polo'], { tur: 'giyim', ...SITE('tr.uspoloassn.com'), urun: ['gomlek', 'tisort', 'kazak_hirka', 'mont_ceket', 'elbise_etek', 'cocuk_giyim', 'pantolon', 'canta', 'spor_ayakkabi'] }),
  C('Penti', ['penti'], { tur: 'giyim', ...SITE('penti.com'), urun: ['corap', 'ic_camasiri', 'pijama', 'mayo_bikini', 'esofman', 'tisort', 'cocuk_giyim', 'sapka_atki', 'toka'] }),
  C('Suwen', ['suwen'], { tur: 'giyim', ...SITE('suwen.com.tr'), urun: [...IC_GIYIM, 'esofman'] }),
  C('Dagi', ['dagi'], { tur: 'giyim', kati: K_GIYIM, ...SITE('dagi.com.tr'), urun: ['ic_camasiri', 'pijama', 'mayo_bikini', 'corap', 'tisort', 'esofman', 'havlu_bornoz'] }),
  C('İç giyim mağazası', ['oysho', 'calzedonia', 'intimissimi', 'yamamay'], { tur: 'giyim', ...GEN, urun: IC_GIYIM }),
  C('Erkek giyim mağazası', ['tudors', 'suvari~', 'pierre cardin', 'cacharel', 'jimmy key', 'seven hill'], { tur: 'giyim', kati: K_GIYIM, ...GEN, urun: GIYIM_ERKEK }),
  C('Kadın giyim mağazası', ['twist~', 'network~', 'stradivarius', 'addax', 'bershka'], { tur: 'giyim', kati: ['giyim', 'avm'], ...GEN, urun: GIYIM_KADIN }),
  C('Giyim mağazası', ['zara', 'h m', 'hm', 'mango', 'pull bear', 'loft~', 'collezione', 'jack jones', 'levis', 'massimo dutti', 'united colors', 'benetton', 'tommy hilfiger', 'marks and', 'marks spencer', 'mudo~', 'guess', 'lacoste', 'ozdilek'], { tur: 'giyim', kati: ['giyim', 'avm', 'ayakkabi', 'canta', 'tuhafiye'], ...GEN, urun: GIYIM_AILE.filter((x) => !['spor_ayakkabi', 'cocuk_giyim'].includes(x)) }),

  // ---- Spor & ayakkabı ----
  C('Barçın', ['barcin', 'barcin spor'], { tur: 'spor', kati: ['spor', 'ayakkabi', 'giyim', 'avm'], ...SITE('barcin.com', ESKI), urun: ['spor_ayakkabi', 'esofman', 'tisort', 'mont_ceket', 'corap', 'sirt_cantasi', 'futbol_topu', 'terlik_sandalet'] }),
  C('Decathlon', ['decathlon'], { tur: 'spor', ...SITE('decathlon.com.tr', ESKI),
    urun: ['spor_ayakkabi', 'esofman', 'mont_ceket', 'kamp_cadiri', 'kamp_ekipman', 'yoga_mati', 'yuzucu_gozlugu', 'mayo_bikini', 'futbol_topu', 'raket_tenis', 'bisiklet_lastigi', 'bisiklet_aksesuar', 'termos', 'sirt_cantasi', 'kis_ekipman', 'takviye_spor', 'protein_bar', 'corap', 'olta_misina', 'tisort'] }),
  C('SuperStep', ['superstep', 'super step'], { tur: 'ayakkabi', ...SITE('superstep.com.tr'), urun: ['spor_ayakkabi', 'esofman', 'tisort', 'mont_ceket', 'corap', 'sapka_atki', 'sirt_cantasi'] }),
  C('Sportive', ['sportive'], { tur: 'spor', kati: K_AYAK, ...SITE('sportive.com.tr'), urun: [...SPOR_GIYIM, 'bot_cizme', 'termos', 'cocuk_giyim'] }),
  C('Skechers', ['skechers'], { tur: 'ayakkabi', ...SITE('skechers.com.tr'), urun: ['spor_ayakkabi', 'cocuk_ayakkabi', 'bot_cizme', 'terlik_sandalet', 'tisort', 'mont_ceket', 'esofman', 'sapka_atki', 'corap'] }),
  C('Taraftar mağazası', ['fenerium', 'gs store', 'kartal yuvasi', 'ts club'], { tur: 'spor', kati: ['spor', 'giyim', 'avm', 'hediyelik'], ...GEN, urun: ['tisort', 'esofman', 'mont_ceket', 'sapka_atki', 'futbol_topu', 'corap', 'cocuk_giyim', 'bardak_fincan'] }),
  C('Spor ayakkabı mağazası', ['sneaks up', 'intersport', 'nike', 'adidas', 'puma', 'new balance', 'under armour', 'lescon', 'kinetix', 'korayspor', 'spx', 'sport in'], { tur: 'spor', kati: K_AYAK, ...GEN, urun: SPOR_GIYIM }),
  C('FLO', ['flo', 'flo ayakkabi'], { tur: 'ayakkabi', kati: K_AYAK, ...SITE('flo.com.tr'),
    urun: ['spor_ayakkabi', 'bot_cizme', 'klasik_ayakkabi', 'terlik_sandalet', 'topuklu_ayakkabi', 'cocuk_ayakkabi', 'canta', 'corap', 'tisort', 'esofman', 'mont_ceket', 'cuzdan', 'kemer_kravat', 'sirt_cantasi', 'sapka_atki'] }),
  C('Ayakkabı Dünyası', ['ayakkabi dunyasi'], { tur: 'ayakkabi', ...SITE('ayakkabidunyasi.com.tr'), urun: ['spor_ayakkabi', 'bot_cizme', 'klasik_ayakkabi', 'topuklu_ayakkabi', 'cocuk_ayakkabi', 'terlik_sandalet', 'cuzdan', 'canta', 'corap', 'sirt_cantasi', 'valiz'] }),
  C('Deichmann', ['deichmann'], { tur: 'ayakkabi', ...SITE('deichmann.com/tr-tr'), urun: ['bot_cizme', 'spor_ayakkabi', 'klasik_ayakkabi', 'terlik_sandalet', 'cocuk_ayakkabi', 'topuklu_ayakkabi', 'corap', 'sapka_atki', 'pijama'] }),
  C('Hotiç', ['hotic'], { tur: 'ayakkabi', kati: K_AYAK, ...SITE('hotic.com.tr'), urun: ['klasik_ayakkabi', 'topuklu_ayakkabi', 'spor_ayakkabi', 'terlik_sandalet', 'canta', 'cuzdan', 'sirt_cantasi'] }),
  C('Kemal Tanca', ['kemal tanca'], { tur: 'ayakkabi', ...SITE('kemaltancaonline.com'), urun: ['klasik_ayakkabi', 'bot_cizme', 'topuklu_ayakkabi', 'canta', 'sirt_cantasi', 'sapka_atki'] }),
  C('Derimod', ['derimod'], { tur: 'ayakkabi', kati: K_AYAK, ...GEN, urun: ['klasik_ayakkabi', 'mont_ceket', 'bot_cizme', 'topuklu_ayakkabi', 'canta', 'cuzdan'] }),
  C('Ayakkabı mağazası', ['instreet', 'greyder', 'polaris~', 'bambi ayakkabi', 'desa~', 'elle ayakkabi', 'ziylan'], { tur: 'ayakkabi', kati: K_AYAK, ...GEN, urun: ['spor_ayakkabi', 'klasik_ayakkabi', 'bot_cizme', 'terlik_sandalet', 'topuklu_ayakkabi', 'canta', 'corap', 'cuzdan'] }),

  // ---- Takı & saat ----
  C('Atasay', ['atasay'], { tur: 'kuyumcu', kati: K_TAKI, ...SITE('atasay.com'), urun: ['altin_taki', 'pirlanta', 'altin_gumus'] }),
  C('Altınbaş', ['altinbas'], { tur: 'kuyumcu', kati: K_TAKI, ...SITE('altinbas.com'), urun: ['altin_taki', 'pirlanta'] }),
  C('Saat&Saat', ['saat ve saat', 'saat saat'], { tur: 'kuyumcu', kati: K_TAKI, ...SITE('saatvesaat.com.tr'), urun: ['kol_saati', 'akilli_saat', 'altin_gumus', 'kalem'] }),
  C('Pırlanta mağazası', ['zen pirlanta', 'zen diamond', 'blue diamond'], { tur: 'kuyumcu', kati: K_TAKI, ...GEN, urun: ['pirlanta', 'altin_taki'] }),
  C('Takı mağazası', ['swarovski', 'pandora', 'so chic'], { tur: 'kuyumcu', kati: K_TAKI, ...GEN, urun: ['altin_gumus', 'taki_kutu'] }),

  // ---- Yapı & ev ----
  C('Koçtaş', ['koctas'], { tur: 'yapi_market', ...SITE('koctas.com.tr'),
    urun: ['plastik_boya', 'led_ampul', 'priz_anahtar', 'avize_lamba', 'musluk', 'vida', 'matkap_sarjli', 'gardirop', 'tv_unitesi', 'klozet_lavabo', 'seramik_parke', 'ic_kapi', 'bahce_mobilya', 'saksi', 'bahce_hortumu', 'silikon', 'teflon_bant', 'cekic_testere', 'metre_terazi', 'kombi_termostat', 'termosifon_kombi', 'isitici', 'kablo', 'perde', 'saklama_kabi', 'tabak_catal', 'hurc_organizer', 'kedi_mamasi', 'kamp_ekipman', 'mangal', 'motor_yagi', 'cam_suyu', 'aku', 'koli_bandi', 'bebek_arabasi', 'monitor', 'yatak'] }),
  C('Bauhaus', ['bauhaus'], { tur: 'yapi_market', ...SITE('bauhaus.com.tr'),
    urun: ['matkap_sarjli', 'pense_tornavida', 'vida', 'plastik_boya', 'firca', 'led_ampul', 'avize_lamba', 'priz_anahtar', 'klozet_lavabo', 'banyo_dus', 'musluk', 'seramik_parke', 'duvar_kagidi', 'bahce_mobilya', 'saksi', 'bahce_makinesi', 'bahce_hortumu', 'mangal', 'kamp_cadiri', 'kilit', 'merdiven', 'matkap_ucu', 'cekic_testere', 'klima', 'isitici', 'gardirop', 'tv_unitesi', 'cerceve_ayna', 'oda_spreyi', 'maske', 'yara_bandi', 'silecek', 'oto_paspas', 'japon_yapistirici', 'hurc_organizer', 'kedi_oyuncak'] }),
  C('Tekzen', ['tekzen'], { tur: 'yapi_market', ...SITE('tekzen.com.tr'),
    urun: ['musluk', 'klozet_lavabo', 'avize_lamba', 'priz_cogaltici', 'plastik_boya', 'ic_kapi', 'yatak', 'tv_unitesi', 'genc_odasi', 'bahce_mobilya', 'bahce_hortumu', 'saksi', 'isitici', 'kettle', 'blender', 'tost_makinesi', 'utu', 'camasir_makinesi', 'kurutma_makinesi', 'cimento_kum', 'oto_paspas', 'kamp_ekipman', 'sac_duzlestirici', 'saklama_kabi', 'matkap_ucu'] }),
  C('IKEA', ['ikea'], { tur: 'mobilya', ...SITE('ikea.com.tr'),
    urun: ['gardirop', 'kitaplik', 'koltuk', 'masa_sandalye', 'yatak', 'tv_unitesi', 'avize_lamba', 'cerceve_ayna', 'genc_odasi', 'nevresim', 'yastik_yorgan', 'bardak_fincan', 'tabak_catal', 'tencere', 'saklama_kabi', 'hurc_organizer', 'hali_kilim', 'perde', 'havlu_bornoz', 'saksi', 'mum_koku', 'led_ampul'] }),
  C('English Home', ['english home'], { tur: 'zuccaciye', ...SITE('englishhome.com'),
    urun: ['nevresim', 'yastik_yorgan', 'battaniye', 'havlu_bornoz', 'tabak_catal', 'bardak_fincan', 'tencere', 'saklama_kabi', 'kirlent', 'mum_koku', 'oda_spreyi', 'hali_kilim', 'kahve_makinesi', 'blender', 'supurge', 'cerceve_ayna', 'termos'] }),
  C('Madame Coco', ['madame coco'], { tur: 'zuccaciye', ...SITE('madamecoco.com'),
    urun: ['nevresim', 'havlu_bornoz', 'battaniye', 'yastik_yorgan', 'tabak_catal', 'bardak_fincan', 'cezve_caydanlik', 'saklama_kabi', 'kirlent', 'hali_kilim', 'avize_lamba', 'mum_koku', 'kolonya', 'pijama', 'cerceve_ayna', 'cuzdan'] }),
  C('Karaca', ['karaca~', 'karaca home'], { tur: 'zuccaciye', kati: K_EV, ...SITE('karaca.com'),
    urun: ['tabak_catal', 'tencere', 'bardak_fincan', 'kahve_makinesi', 'cezve_caydanlik', 'saklama_kabi', 'termos', 'blender', 'supurge', 'airfryer', 'nevresim', 'battaniye', 'havlu_bornoz', 'hali_kilim', 'kirlent', 'mum_koku', 'kolonya', 'sac_duzlestirici', 'avize_lamba'] }),
  C('Paşabahçe', ['pasabahce'], { tur: 'zuccaciye', kati: K_EV, ...GEN, urun: ['bardak_fincan', 'tabak_catal', 'saklama_kabi', 'cerceve_ayna', 'mum_koku', 'kek_kalibi'] }),
  C('Emsan', ['emsan'], { tur: 'zuccaciye', kati: K_EV, ...SITE('emsan.com.tr'), urun: ['tencere', 'cezve_caydanlik', 'tabak_catal', 'bardak_fincan', 'kettle', 'kahve_makinesi', 'blender', 'tost_makinesi', 'saklama_kabi'] }),
  C('Korkmaz', ['korkmaz~'], { tur: 'zuccaciye', kati: ['zuccaciye', 'avm', 'beyaz_esya'], ...SITE('korkmazstore.com.tr'), urun: ['tencere', 'cezve_caydanlik', 'kek_kalibi', 'blender', 'tost_makinesi', 'kahve_makinesi', 'supurge', 'tabak_catal', 'bardak_fincan', 'saklama_kabi', 'french_press'] }),
  C('Bernardo', ['bernardo~'], { tur: 'zuccaciye', kati: K_EV, ...SITE('bernardo.com.tr'), urun: ['tabak_catal', 'tencere', 'saklama_kabi', 'bardak_fincan'] }),
  C('Porland', ['porland'], { tur: 'zuccaciye', kati: K_EV, ...SITE('porland.com'), urun: ['tabak_catal', 'bardak_fincan', 'tencere', 'saksi', 'mum_koku', 'nevresim', 'kirlent'] }),
  C('Ev & mutfak mağazası', ['jumbo~', 'schafer', 'tefal', 'kutahya porselen', 'gural porselen', 'evidea', 'bella maison'], { tur: 'zuccaciye', kati: K_EV, ...GEN, urun: ['tabak_catal', 'bardak_fincan', 'tencere', 'saklama_kabi', 'cezve_caydanlik', 'kek_kalibi'] }),
  C('Ev tekstili mağazası', ['linens~', 'tac~', 'chakra~', 'ozdilek ev', 'ozdilek'], { tur: 'perde', kati: ['perde', 'zuccaciye', 'mobilya', 'hirdavat'], ...GEN, urun: ['nevresim', 'havlu_bornoz', 'yastik_yorgan', 'battaniye', 'kirlent', 'pijama'] }),

  // ---- Mobilya ----
  C('İstikbal', ['istikbal'], { tur: 'mobilya', kati: K_MOB, ...SITE('istikbal.com.tr'), urun: [...MOBILYA, 'bahce_mobilya', 'cerceve_ayna'] }),
  C('Bellona', ['bellona'], { tur: 'mobilya', kati: K_MOB, ...SITE('bellona.com.tr'), urun: [...MOBILYA, 'kitaplik', 'bahce_mobilya', 'cerceve_ayna'] }),
  C('Doğtaş', ['dogtas'], { tur: 'mobilya', kati: K_MOB, ...SITE('dogtas.com'), urun: [...MOBILYA, 'kitaplik', 'cerceve_ayna', 'yastik_yorgan'] }),
  C('Kelebek', ['kelebek mobilya', 'kelebek~'], { tur: 'mobilya', kati: ['mobilya'], ...SITE('kelebek.com'), urun: [...MOBILYA, 'kitaplik', 'cerceve_ayna'] }),
  C('Enza Home', ['enza home', 'enza~'], { tur: 'mobilya', kati: K_MOB, ...SITE('enzahome.com.tr'), urun: [...MOBILYA, 'avize_lamba', 'yastik_yorgan', 'nevresim', 'kirlent'] }),
  C('Yataş', ['yatas', 'yatas bedding'], { tur: 'mobilya', kati: K_MOB, ...SITE('yatasbedding.com.tr'), urun: ['yatak', 'yastik_yorgan', 'nevresim', 'battaniye', 'pijama'] }),
  C('Vivense', ['vivense'], { tur: 'mobilya', kati: K_MOB, ...SITE('vivense.com'), urun: [...MOBILYA, 'hali_kilim', 'kirlent', 'nevresim', 'bahce_mobilya', 'cerceve_ayna'] }),
  C('Genç odası mağazası', ['cilek odasi', 'cilek mobilya', 'almila'], { tur: 'mobilya', kati: ['mobilya'], ...GEN, urun: ['genc_odasi', 'yatak', 'gardirop', 'kitaplik'] }),
  C('Yatak mağazası', ['isbir yatak', 'isbir~', 'idas~', 'bambi yatak', 'bambi~'], { tur: 'mobilya', kati: K_MOB, ...GEN, urun: ['yatak', 'yastik_yorgan'] }),
  C('Mobilya mağazası', ['mondi~', 'alfemo', 'weltew', 'modalife', 'divanev', 'kilim mobilya', 'newjoy', 'gundogdu mobilya', 'ipek mobilya'], { tur: 'mobilya', kati: ['mobilya', 'hirdavat', 'perde'], ...GEN, urun: MOBILYA }),
  C('Boya bayisi', ['filli boya', 'marshall', 'dyo', 'jotun', 'polisan'], { tur: 'boya', kati: ['boya', 'hirdavat', 'yapi_market'], ...GEN, urun: CORE.boya }),
  C('Banyo & seramik bayisi', ['vitra', 'kale~', 'kalebodur', 'artema', 'creavit', 'seramiksan'], { tur: 'yapi_market', kati: ['yapi_market', 'tesisat'], ...GEN, urun: ['klozet_lavabo', 'seramik_parke', 'musluk', 'banyo_dus'] }),

  // ---- Elektronik & beyaz eşya ----
  C('Teknosa', ['teknosa'], { tur: 'elektronik', ...SITE('teknosa.com'),
    urun: ['cep_telefonu', 'laptop', 'televizyon', 'kulaklik', 'tablet', 'akilli_saat', 'robot_supurge', 'supurge', 'airfryer', 'oyun_konsolu', 'telefon_kilifi', 'ekran_koruyucu', 'sarj_adaptoru', 'powerbank', 'buzdolabi', 'derin_dondurucu', 'firin_ocak', 'blender', 'tost_makinesi', 'sac_duzlestirici', 'mouse', 'kamera_drone', 'guvenlik_kamerasi', 'akulu_araba', 'kamp_ekipman'] }),
  C('MediaMarkt', ['mediamarkt', 'media markt'], { tur: 'elektronik', ...SITE('mediamarkt.com.tr'),
    urun: ['cep_telefonu', 'laptop', 'televizyon', 'kulaklik', 'tablet', 'monitor', 'akilli_saat', 'telefon_kilifi', 'klima', 'camasir_makinesi', 'mikrodalga', 'kettle', 'tost_makinesi', 'supurge', 'robot_supurge', 'oyun_konsolu', 'kamera_drone', 'ssd_ram', 'kartus_toner', 'hava_temizleyici', 'termosifon_kombi', 'firin_ocak', 'derin_dondurucu', 'sac_duzlestirici', 'tiras_makinesi', 'akulu_araba', 'matkap_sarjli', 'bahce_makinesi', 'oyuncak', 'valiz', 'ekran_koruyucu', 'bluetooth_hoparlor'] }),
  C('Vatan Bilgisayar', ['vatan bilgisayar', 'vatan computer', 'vatan~'], { tur: 'elektronik', kati: K_ELEK, ...SITE('vatanbilgisayar.com'),
    urun: ['laptop', 'cep_telefonu', 'tablet', 'monitor', 'televizyon', 'akilli_saat', 'mouse', 'ssd_ram', 'oyun_konsolu', 'bluetooth_hoparlor', 'kulaklik', 'sarj_adaptoru', 'yazici', 'guvenlik_kamerasi', 'kamera_drone', 'supurge', 'utu', 'isitici', 'blender', 'tost_makinesi', 'vantilator', 'sac_duzlestirici', 'tartı_baskul', 'oyun_kolu'] }),
  C('Teknoloji marketi', ['itopya', 'incehesap', 'gurgencler', 'troy~'], { tur: 'elektronik', kati: K_ELEK, ...GEN, urun: ['laptop', 'cep_telefonu', 'tablet', ...CORE.elektronik] }),
  C('Turkcell', ['turkcell'], { tur: 'telefoncu', kati: K_ELEK, ...SITE('turkcell.com.tr/pasaj'), urun: ['cep_telefonu', 'telefon_kilifi', 'ekran_koruyucu', 'kulaklik', 'akilli_saat', 'tablet', 'sarj_adaptoru', 'router_modem', 'bluetooth_hoparlor'] }),
  C('Telefon mağazası', ['vodafone', 'turk telekom', 'mi store', 'xiaomi', 'samsung'], { tur: 'telefoncu', kati: K_ELEK, ...GEN, urun: ['cep_telefonu', 'telefon_kilifi', 'ekran_koruyucu', 'sarj_kablosu', 'sarj_adaptoru', 'kulaklik', 'powerbank', 'akilli_saat'] }),
  C('Arçelik', ['arcelik'], { tur: 'beyaz_esya', kati: [...K_ELEK, 'mobilya'], ...SITE('arcelik.com.tr'), urun: [...BEYAZ, 'kahve_makinesi', 'blender', 'utu', 'termosifon_kombi', 'isitici', 'vantilator', 'epilator', 'cep_telefonu', 'akilli_saat', 'oyun_konsolu', 'su_aritma'] }),
  C('Beko', ['beko'], { tur: 'beyaz_esya', kati: [...K_ELEK, 'mobilya'], ...SITE('beko.com.tr'), urun: [...BEYAZ, 'kahve_makinesi', 'isitici', 'vantilator', 'laptop', 'bisiklet'] }),
  C('Vestel', ['vestel'], { tur: 'beyaz_esya', kati: [...K_ELEK, 'mobilya'], ...SITE('vestel.com.tr'), urun: [...BEYAZ, 'robot_supurge', 'utu', 'blender', 'bluetooth_hoparlor', 'isitici', 'akilli_saat'] }),
  C('Bosch', ['bosch'], { tur: 'beyaz_esya', kati: [...K_ELEK, 'mobilya'], ...SITE('bosch-home.com.tr'), urun: ['buzdolabi', 'derin_dondurucu', 'camasir_makinesi', 'kurutma_makinesi', 'bulasik_makinesi', 'firin_ocak', 'supurge', 'kahve_makinesi'] }),
  C('Beyaz eşya bayisi', ['siemens', 'profilo', 'regal', 'altus', 'grundig', 'arzum', 'fakir'], { tur: 'beyaz_esya', kati: [...K_ELEK, 'mobilya'], ...GEN, urun: BEYAZ }),

  // ---- Kitap, oyuncak, bebek, hediyelik, optik ----
  C('D&R', ['d r', 'dr kultur'], { tur: 'kitapci', kati: ['kitapci', 'kirtasiye', 'avm', 'oyuncak'], ...SITE('dr.com.tr'), urun: ['kitap', 'cocuk_kitabi', 'boyama_kitabi', 'oyuncak', 'kutu_oyunu', 'ingilizce_kitap', 'kalem', 'dolma_kalem', 'sirt_cantasi', 'plak_pikap', 'oyun_konsolu', 'cizgi_roman', 'akulu_araba', 'dergi', 'yacht_turkiye', 'hediye_karti', 'kahve'] }),
  C('Nezih', ['nezih~'], { tur: 'kitapci', kati: ['kitapci', 'kirtasiye', 'avm', 'oyuncak'], ...SITE('nezih.com.tr'), urun: ['kitap', 'defter', 'cocuk_kitabi', 'boya_kalemi', 'kalem', 'dolma_kalem', 'oyuncak', 'kutu_oyunu', 'akrilik_boya', 'kulaklik', 'usb_bellek', 'futbol_topu', 'zimba'] }),
  C('Kitabevi', ['remzi kitabevi', 'penguen kitabevi', 'inkilap~', 'bkm kitap', 'isler kitabev', 'isler kitabevi', 'isler kitabevleri'], { tur: 'kitapci', kati: ['kitapci', 'kirtasiye', 'avm', 'oyuncak'], ...GEN, urun: ['kitap', 'test_kitabi', 'cocuk_kitabi', 'dergi', 'yacht_turkiye', 'cizgi_roman', 'defter', 'kalem'] }),
  C('Toyzz Shop', ['toyzz shop', 'toyzz'], { tur: 'oyuncak', ...SITE('toyzzshop.com'), urun: ['oyuncak', 'kutu_oyunu', 'akulu_araba', 'sirt_cantasi', 'boya_kalemi', 'cocuk_kitabi', 'bebek_arabasi'] }),
  C('Oyuncak mağazası', ['armagan oyuncak', 'lego store', 'lego~'], { tur: 'oyuncak', ...GEN, urun: ['oyuncak', 'kutu_oyunu', 'boyama_kitabi', 'futbol_topu'] }),
  C('Miniso', ['miniso'], { tur: 'hediyelik', ...SITE('miniso.com.tr'), urun: ['oyuncak', 'termos', 'mum_koku', 'kalem', 'canta', 'toka', 'dudak_balmi', 'yuz_maskesi', 'bluetooth_hoparlor', 'kulak_tikaci', 'telefon_kilifi', 'hurc_organizer'] }),
  C('Hediyelik mağazası', ['mumuso', 'flying tiger'], { tur: 'hediyelik', ...GEN, urun: ['oyuncak', 'termos', 'mum_koku', 'defter', 'canta'] }),
  C('ebebek', ['ebebek', 'e bebek'], { tur: 'bebek', ...SITE('e-bebek.com'),
    urun: ['bebek_bezi', 'bebek_giyim', 'biberon', 'islak_mendil', 'devam_sutu', 'bebek_arabasi', 'mama_sandalyesi', 'oto_cocuk_koltugu', 'bebek_puset', 'oyuncak', 'pisik_kremi', 'cocuk_kitabi', 'boya_kalemi', 'genc_odasi', 'cocuk_ayakkabi', 'yastik_yorgan'] }),
  C('Civil', ['civil~'], { tur: 'bebek', kati: ['bebek', 'giyim', 'oyuncak', 'avm'], ...SITE('civilim.com'),
    urun: ['bebek_giyim', 'cocuk_giyim', 'bebek_bezi', 'biberon', 'oyuncak', 'bebek_arabasi', 'devam_sutu', 'cocuk_ayakkabi', 'mama_sandalyesi', 'islak_mendil', 'genc_odasi'] }),
  C('Anne-bebek mağazası', ['joker~', 'joker baby', 'mothercare', 'chicco~'], { tur: 'bebek', kati: ['bebek', 'giyim', 'oyuncak', 'avm'], ...GEN, urun: ['bebek_arabasi', 'mama_sandalyesi', 'oto_cocuk_koltugu', 'biberon', 'oyuncak', 'bebek_giyim', 'bebek_bezi'] }),
  C('Çocuk giyim mağazası', ['panco', 'b g store'], { tur: 'giyim', kati: ['giyim', 'bebek', 'avm'], ...GEN, urun: ['cocuk_giyim', 'bebek_giyim', 'corap', 'sapka_atki'] }),
  C('Atasun Optik', ['atasun optik', 'atasun'], { tur: 'optik', ...SITE('atasunoptik.com.tr'), urun: ['gunes_gozlugu', 'numarali_gozluk', 'kontakt_lens', 'lens_solusyonu'] }),
  C('Optik zinciri', ['opmar', 'opmar optik'], { tur: 'optik', ...GEN, urun: ['numarali_gozluk', 'gunes_gozlugu', 'kontakt_lens', 'lens_solusyonu'] }),

  // ---- Kahve ----
  C('Kahve Dünyası', ['kahve dunyasi'], { tur: 'kafe', ...SITE('kahvedunyasi.com'), urun: ['turk_kahvesi', 'kahve', 'filtre_kahve', 'kutu_cikolata', 'kahve_cekirdek', 'cold_brew', 'sahlep', 'yas_pasta', 'bardak_fincan'] }),
  C('Espressolab', ['espressolab', 'espresso lab'], { tur: 'kafe', ...GEN, urun: ['kahve', 'filtre_kahve', 'kahve_cekirdek', 'turk_kahvesi', 'cold_brew', 'san_sebastian', 'kruvasan'] }),
  C('Kahve zinciri', ['starbucks', 'caribou', 'gloria jeans', 'tchibo', 'nero~', 'caffe nero', 'arabica', 'mackbear', 'mack bear', 'coffeemania', 'coffy', 'gonul kahvesi', 'viyana kahvesi', 'kronotrop', 'mikel coffee', 'nevada coffee', 'kahve diyari', 'roberts coffee', 'david people', 'soulmate coffee', 'gua coffee', 'laos coffee', 'luuq coffee', 'blak coffee', 'kahve duragi', 'kahve deryasi', 'yemen kahvesi'], { tur: 'kafe', kati: K_KAFE, ...GEN, urun: KAHVECI }),
  C('Kafe-restoran zinciri', ['big chefs', 'bigchefs', 'happy moons', 'happy moon s', 'midpoint', 'cookshop'], { tur: 'restoran', kati: ['restoran', 'kafe'], ...GEN, urun: ['salata', 'burger', 'mac_and_cheese', 'pizza', 'serpme_kahvalti', 'kahve', 'san_sebastian', 'cay'] }),

  // ---- Tatlı, simit, börek ----
  C('Simit Sarayı', ['simit sarayi'], { tur: 'firin', ...SITE('simitsarayi.com'), urun: ['simit', 'pogaca', 'acma', 'borek', 'sandvic', 'tost', 'cay', 'kahvalti_tabagi', 'yas_pasta', 'kasarli_pogaca', 'peynirli_pogaca', 'zeytinli_pogaca', 'burger', 'wrap', 'pizza', 'dondurma'] }),
  C('Simit zinciri', ['simit dunyasi', 'simitci dunyasi'], { tur: 'firin', ...GEN, urun: ['simit', 'pogaca', 'kasarli_pogaca', 'peynirli_pogaca', 'zeytinli_pogaca', 'acma', 'borek', 'tost', 'cay', 'sandvic'] }),
  C('Börekçi', ['sariyer borek', 'sariyer borekcisi', 'meshur sariyer', 'levent borek', 'cesme sarayli borek', 'bulent borekcilik', 'gocmen borekcisi', 'asli borek'], { tur: 'firin', kati: K_KAFE, ...GEN, urun: ['borek', 'su_boregi', 'kurt_boregi', 'pogaca', 'cay', 'ayran'] }),
  C('Faruk Güllü', ['faruk gullu'], { tur: 'tatlici', ...SITE('farukgullu.com.tr'), urun: ['baklava', 'soguk_baklava', 'kadayif', 'su_boregi', 'sutlac', 'yas_pasta', 'kutu_cikolata'] }),
  C('Baklavacı', ['karakoy gulluoglu', 'gulluoglu', 'faruk gulluoglu', 'hafiz mustafa', 'koskeroglu', 'imam cagdas', 'haci bozan'], { tur: 'tatlici', ...GEN, urun: ['baklava', 'kadayif', 'soguk_baklava', 'kunefe', 'sutlac', 'lokum'] }),
  C('Mado', ['mado'], { tur: 'pastane', kati: K_KAFE, ...GEN, urun: ['dondurma', 'sahlep', 'baklava', 'sutlac', 'kunefe', 'yas_pasta', 'turk_kahvesi', 'cay'] }),
  C('Özsüt', ['ozsut'], { tur: 'pastane', kati: K_KAFE, ...GEN, urun: ['yas_pasta', 'tiramisu', 'sutlac', 'profiterol', 'kazandibi', 'ekler', 'turk_kahvesi', 'cay'] }),
  C('Muhallebici & pastane zinciri', ['bolulu hasan', 'saray muhallebicisi', 'alacati muhallebicisi', 'pelit~', 'divan pastanesi', 'baylan', 'hacioglu'], { tur: 'pastane', kati: K_KAFE, ...GEN, urun: ['sutlac', 'kazandibi', 'profiterol', 'yas_pasta', 'ekler', 'baklava', 'dondurma', 'turk_kahvesi', 'cay'] }),
  C('Dondurmacı', ['toros dondurma', 'kervan dondurma', 'maras dondurma', 'ikram dondurma', 'tadim dondurma'], { tur: 'tatlici', ...GEN, urun: ['dondurma', 'dondurmali_kunefe', 'baklava'] }),
  C('Helvacı', ['helvaci ali'], { tur: 'tatlici', ...GEN, urun: ['helva', 'dondurma', 'kunefe', 'cay'] }),

  // ---- Fast food & restoran ----
  C('Burger King', ['burger king'], { tur: 'fastfood', ...SITE('burgerking.com.tr'), urun: ['burger', 'burger_tavuk', 'patates_kizartmasi', 'tavuk_kanat', 'kola_gazoz', 'dondurma', 'panini', 'kahve'] }),
  C('Burger zinciri', ['mcdonald s', 'mcdonalds', 'mc donalds', 'arby s', 'arbys', 'carls jr', 'carl s jr', 'shake shack', 'burger yiyelim', 'packet burger', 'ercan burger', 'saloon burger'], { tur: 'fastfood', ...GEN, urun: BURGER }),
  C('Popeyes', ['popeyes'], { tur: 'fastfood', ...SITE('popeyes.com.tr'), urun: ['tavuk_kanat', 'burger_tavuk', 'hot_wings', 'salata', 'patates_kizartmasi', 'wrap', 'kola_gazoz', 'brownie'] }),
  C('Tavuk Dünyası', ['tavuk dunyasi'], { tur: 'restoran', ...GEN, urun: ['tavuk_tava', 'salata', 'mac_and_cheese', 'patates_kizartmasi', 'ayran', 'kola_gazoz'] }),
  C('KFC', ['kfc', 'cajun corner'], { tur: 'fastfood', ...GEN, urun: ['tavuk_kanat', 'burger_tavuk', 'hot_wings', 'patates_kizartmasi', 'wrap', 'kola_gazoz'] }),
  C('Pizza zinciri', ['dominos', 'domino s', 'little caesars', 'pizza hut', 'papa johns', 'papa john s', 'terra pizza', 'pasaport pizza', 'sbarro', 'pizza bulls', 'pizza lazza', 'pizzalazza', 'pizza pizza', 'pizza tomato', 'pizza locale'], { tur: 'pizzaci', ...GEN, urun: ['pizza', 'havai_pizza', 'pizza_margarita', 'patates_kizartmasi', 'tavuk_kanat', 'kola_gazoz'] }),
  C('Pidem', ['pidem'], { tur: 'pideci', ...SITE('pidem.com.tr'), urun: ['pide', 'kiymali_pide', 'kasarli_pide', 'kusbasili_pide', 'ayran', 'kola_gazoz'] }),
  C('Subway', ['subway'], { tur: 'fastfood', ...GEN, urun: ['sandvic', 'soguk_sandvic', 'salata', 'brownie', 'kola_gazoz'] }),
  C('Köfteci Yusuf', ['kofteci yusuf'], { tur: 'lokanta', ...SITE('kofteciyusuf.com.tr'), urun: ['kofte', 'burger', 'mercimek_corbasi', 'sucuk', 'doner', 'inegol_kofte', 'ayran', 'kiyma_kusbasi', 'mangal_komuru', 'kunefe', 'salata'] }),
  C('Köfte zinciri', ['kofteci ramiz', 'sultanahmet koftecisi'], { tur: 'lokanta', ...GEN, urun: ['kofte', 'salata', 'ayran', 'mercimek_corbasi', 'kunefe'] }),
  C('Baydöner', ['baydoner'], { tur: 'donerci', ...GEN, urun: ['iskender', 'doner', 'et_doner', 'ayran', 'kola_gazoz'] }),
  C('HD İskender', ['hd iskender'], { tur: 'donerci', ...GEN, urun: ['iskender', 'doner', 'et_doner', 'ayran', 'kola_gazoz'] }),
  C('Döner zinciri', ['bereket doner', 'kasap doner', 'maydonoz doner', 'oncu doner', 'usta donerci', 'pasa doner', 'hot doner', 'dunya doner', 'katik doner', 'donerci ali usta'], { tur: 'donerci', ...GEN, urun: ['doner', 'et_doner', 'tavuk_doner', 'tavuk_doner_durum', 'iskender', 'ayran'] }),
  C('Komagene', ['komagene'], { tur: 'cigkofte', ...SITE('komagene.com.tr'), urun: ['cig_kofte', 'icli_kofte', 'ayran', 'meze', 'nohut_pilav', 'dondurma_paket', 'cips_cikolata', 'kola_gazoz', 'salgam_suyu'] }),
  C('Çiğköfte zinciri', ['oses', 'battalbey', 'cigkoftem', 'cig koftem', 'lagash', 'adiyaman cigkofte', 'meshur adiyaman', 'cigkofteci omer', 'cigkofteci sait', 'omer aybak', 'ziyafet cigkofte', 'tatlises cig', 'tatlises cigkofte', 'samsat cigkofte', 'adiyorem cigkofte', 'serince'], { tur: 'cigkofte', kati: ['cigkofte', 'fastfood', 'restoran', 'lokanta', 'kebapci'], ...GEN, urun: ['cig_kofte', 'ayran', 'salgam_suyu', 'icli_kofte'] }),
  C('Kokoreç & midye', ['sampiyon kokorec', 'midyeci ahmet'], { tur: 'fastfood', ...GEN, urun: ['kokorec', 'midye', 'midye_tava', 'ayran'] }),
  C('Büfe zinciri', ['kizilkayalar', 'marmaris bufe', 'etiler marmaris'], { tur: 'fastfood', ...GEN, urun: ['islak_hamburger', 'tost', 'sosisli', 'smoothie', 'ayran', 'patates_kizartmasi'] }),
  C('SushiCo', ['sushico'], { tur: 'restoran', ...GEN, urun: ['sushi', 'ramen', 'karides', 'salata'] }),

  // ---- Akaryakıt & lastik ----
  C('Opet', ['opet', 'sunpet'], { tur: 'akaryakit', kati: ['akaryakit'], ...GEN, urun: ['adblue', 'motor_yagi', 'cam_suyu', 'antifriz', 'su', 'kola_gazoz', 'cips_cikolata', 'kahve', 'silecek', 'oto_koku'] }),
  C('Petrol Ofisi', ['petrol ofisi', 'po petrol ofisi'], { tur: 'akaryakit', kati: ['akaryakit'], ...GEN, urun: ['motor_yagi', 'antifriz', 'adblue', 'cam_suyu', 'su', 'kola_gazoz', 'cips_cikolata', 'kahve', 'silecek', 'oto_koku'] }),
  C('Akaryakıt istasyonu', ['shell', 'bp', 'total~', 'totalenergies', 'aytemiz', 'lukoil', 'tp~', 'turkiye petrolleri', 'go~', 'alpet', 'moil', 'kadoil', 'soil~', 'bpet', 'teco~', 'termo~', '7 kita', 'petline'], { tur: 'akaryakit', kati: ['akaryakit'], ...GEN, urun: CORE.akaryakit }),
  C('Lastik bayisi', ['michelin', 'continental', 'pirelli', 'petlas', 'lassa', 'bridgestone', 'goodyear', 'lastikpark'], { tur: 'oto_servis', kati: ['oto_parca', 'oto_servis'], ...GEN, urun: ['oto_lastik'] }),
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
  [/\bgelinli|\babiye|\bdamatlik/, null, ['elbise_takim']],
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

// İlk kelimeye göre dizin: her dükkanda bütün zincir adları taranmaz
const chainIndex = new Map();
for (const c of CHAINS) {
  for (const raw of c.ad) {
    const soft = raw.endsWith('~');
    const a = soft ? raw.slice(0, -1) : raw;
    const k = a.split(' ')[0];
    if (!chainIndex.has(k)) chainIndex.set(k, []);
    chainIndex.get(k).push({ a, c, soft });
  }
}
for (const l of chainIndex.values()) l.sort((x, y) => y.a.length - x.a.length);
// Zincir adından sonra gelirse dükkan başka bir iştir ("Nero Kuaför", "Karaca Oto", "Migros Eczanesi")
const OTHER_JOB = /\b(kuafor|berber|oto|otomotiv|emlak|insaat|restoran|restaurant|cafe|kafe|lokanta\w*|kebap|kofte|kunefe|et mangal|mobilya|servis|service|teknik|yikama|dugun|cicek|optik|eczane\w*|sigorta|hotel|otel|tekel)\b/;
const SOFT_JOB = /\b(butik|giyim|moda|tekstil|elektrik|elektronik|iletisim|gsm|ticaret|hirdavat|yapi|hali|perde|mutfak|market|gida|tuhafiye|terzi|ayakkabi|kundura|triko|gelinlik|kirtasiye|kitap\w*|telefon|bilgisayar|cam|boya|kasap|manav|firin|pastane\w*|kuyumcu\w*|zuccaciye|oyuncak|spor|medikal|kozmetik|hediyelik|avm|alisveris merkezi)\b/;

/** Dükkan bir zincirin şubesi mi? Belirsiz adlarda (Mavi, Mango…) tür de tutmalı. */
export function chainOf(place) {
  if (!place) return null;
  for (const src of [place.brand, place.name]) {
    const n = norm(src || '');
    for (const { a, c, soft } of chainIndex.get(n.split(' ')[0]) || []) {
      if (n !== a && !n.startsWith(`${a} `)) continue;
      if (c.kati && !c.kati.includes(place.cat)) continue;
      const rest = n.slice(a.length);
      if (rest && OTHER_JOB.test(rest) && !/optik|kofte|cafe|kafe|cicek/.test(a) && !['kafe', 'fastfood'].includes(c.tur)) continue;
      if (rest && soft && SOFT_JOB.test(rest)) continue;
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
