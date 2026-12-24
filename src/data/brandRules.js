// Türkiye & Küresel Zincir Mağaza / Marka / Dükkan Adı -> Tahmini Ürün Gamı Eşleştirme Motoru
// Kullanıcı sayısı düşükken bile dükkan adından / markasından / OSM etiketlerinden yüksek doğruluklu tahmin üretir.
import { norm } from '../lib/text.js';

/**
 * Her kural:
 * - re: dükkan adı / brand / operator / cuisine içinde aranacak kalıp
 * - cat: öncelikli kategori ipucu
 * - products: bu markada / dükkan tipinde büyük olasılıkla bulunan ürün ID'leri
 * - tags: serbest ürün eşleştirmesi için ekstra anahtar kelimeler (menü/reyon terimleri)
 */
export const BRAND_RULES = [
  // ---- SÜPERMARKET & İNDİRİM MARKET ZİNCİRLERİ ----
  {
    re: /\b(migros|macrocenter|macro center|carrefour|carrefoursa|metro market|file market|happy center|kim market|cagdas|altunbilekler|mopas|onur market|ozdilek|biçen|bicen)\b/,
    cat: 'market',
    products: ['sut', 'yogurt', 'tereyagi', 'zeytinyagi', 'ekmek', 'yumurta', 'kasar', 'zeytin', 'peynir_cesit', 'bakliyat', 'salca', 'cips_cikolata', 'maden_suyu', 'donmus_gida', 'temizlik', 'tuvalet_kagidi', 'deodorant', 'sampuan', 'dis_macunu', 'bebek_bezi', 'islak_mendil', 'pil', 'kedi_mamasi', 'sandvic', 'soguk_sandvic', 'glutensiz', 'fistik_ezmesi', 'mangal_komuru'],
    tags: ['market', 'supermarket', 'gida', 'sarkuteri', 'manav', 'kasap', 'icecek', 'temizlik', 'kisisel bakim', 'kahvaltilik', 'atistirmalik', 'sandvic'],
  },
  {
    re: /\b(bim|a101|a 101|sok market|şok|hakmar|sec market|tarim kredi|ucuzluk)\b/,
    cat: 'market',
    products: ['sut', 'yogurt', 'ekmek', 'yumurta', 'kasar', 'zeytin', 'bakliyat', 'salca', 'cips_cikolata', 'maden_suyu', 'donmus_gida', 'temizlik', 'tuvalet_kagidi', 'deodorant', 'sampuan', 'bebek_bezi', 'islak_mendil', 'pil', 'kedi_mamasi', 'sandvic'],
    tags: ['indirim market', 'gida', 'sut', 'ekmek', 'deterjan', 'atistirmalik', 'kahvaltilik', 'cips'],
  },
  {
    re: /\b(walmart|target|tesco|lidl|aldi|rewe|edeka|kaufland|auchan|monoprix|spar|whole foods|trader joes|7 eleven|7-eleven|costco)\b/,
    cat: 'market',
    products: ['sut', 'ekmek', 'sandvic', 'soguk_sandvic', 'cips_cikolata', 'maden_suyu', 'deodorant', 'sampuan', 'pil', 'temizlik', 'tuvalet_kagidi'],
    tags: ['supermarket', 'grocery', 'convenience', 'sandwich', 'snacks', 'drinks', 'household'],
  },

  // ---- KOZMETİK & KİŞİSEL BAKIM ----
  {
    re: /\b(rossmann|gratis|watsons|eve shop|eveshop|t shop|cosmetica)\b/,
    cat: 'kozmetik',
    products: ['deodorant', 'sprey_deodorant', 'roll_on', 'stick_deodorant', 'advent_calendar', 'parfum', 'gunes_kremi', 'yuz_temizleme', 'nemlendirici', 'dudak_balmi', 'kuru_sampuan', 'sampuan', 'sac_kremi', 'sac_boyasi', 'tiras_bicagi', 'makyaj_temizleyici', 'maskara', 'ruj', 'fondoten', 'kapatıcı', 'oje', 'cilt_serumu', 'dus_jeli', 'yuz_maskesi', 'makyaj_sungeri', 'hijyenik_ped', 'tirnak_bakim', 'sac_fircasi', 'toka', 'bebek_bezi', 'islak_mendil'],
    tags: ['kozmetik', 'makyaj', 'cilt bakim', 'parfum', 'deodorant', 'advent calendar', 'nivea', 'rexona', 'loreal', 'maybelline', 'cerave', 'garnier', 'personal care'],
  },
  {
    re: /\b(sephora|mac cosmetics|flormar|golden rose|kiko|yves rocher|the body shop|bath body|lush|douglas|boots|dm drogerie|muller)\b/,
    cat: 'kozmetik',
    products: ['parfum', 'ruj', 'maskara', 'fondoten', 'kapatıcı', 'cilt_serumu', 'nemlendirici', 'gunes_kremi', 'advent_calendar', 'makyaj_sungeri', 'yuz_maskesi', 'oje', 'dudak_balmi'],
    tags: ['parfum', 'makyaj', 'luks kozmetik', 'cilt bakim', 'ruj', 'serum', 'beauty'],
  },

  // ---- YAPI MARKET & HIRDAVAT ----
  {
    re: /\b(koctas|koçtaş|bauhaus|tekzen|praktiker|leroy merlin|obi|home depot|lowes|b&q|hornbach)\b/,
    cat: 'yapi_market',
    products: ['civata', 'vida', 'dubel', 'silikon', 'japon_yapistirici', 'wd40', 'matkap_ucu', 'matkap_sarjli', 'pense_tornavida', 'cekic_testere', 'izole_bant', 'klima_gider', 'musluk', 'sifon', 'teflon_bant', 'pvc_boru', 'led_ampul', 'kablo', 'sigorta', 'priz_cogaltici', 'plastik_boya', 'firca', 'kornis', 'kilit', 'kapi_kolu', 'kapi_fitili', 'sineklik', 'banyo_dus', 'alci_derz', 'duvar_kagidi', 'bahce_hortumu', 'merdiven', 'halat_ip', 'kamp_kartusu'],
    tags: ['yapi market', 'hirdavat', 'nalbur', 'boya', 'elektrik', 'tesisat', 'bahce', 'dekorasyon', 'aydinlatma', 'hardware', 'diy'],
  },
  {
    re: /\b(ikea|english home|madame coco|karaca|emsan|korkmaz|pasabahce|paşabahçe|bernardo|porland|jumbo|chakra|lcw home|zarahome|zara home|linens|tac|taç|mudo concept)\b/,
    cat: 'zuccaciye',
    products: ['bardak_fincan', 'tabak_catal', 'tencere', 'saklama_kabi', 'kek_kalibi', 'cezve_caydanlik', 'french_press', 'termos', 'nevresim', 'yastik_yorgan', 'hali_kilim', 'perde', 'mum_koku', 'cerceve_ayna', 'hurc_organizer'],
    tags: ['ev tekstili', 'mutfak', 'zuccaciye', 'dekorasyon', 'bardak', 'tencere', 'havlu', 'nevresim', 'homeware'],
  },

  // ---- ELEKTRONİK, TELEFON & BEYAZ EŞYA ----
  {
    re: /\b(mediamarkt|media markt|teknosa|vatan bilgisayar|vatan|itopya|incehesap|apple|troy|gürgençler|gurgenc|samsung|mi store|xiaomi|turkcell|vodafone|turk telekom|best buy|currys|fnac)\b/,
    cat: 'elektronik',
    products: ['sarj_kablosu', 'lightning_kablo', 'sarj_adaptoru', 'powerbank', 'ekran_koruyucu', 'telefon_kilifi', 'kulaklik', 'hdmi_kablo', 'ethernet_kablo', 'usb_bellek', 'mouse', 'pil', 'dugme_pil', 'bluetooth_hoparlor', 'otg_donusturucu', 'laptop_sarj', 'ssd_ram', 'router_modem', 'webcam_mikrofon', 'oyun_kolu', 'akilli_saat_kordon', 'guvenlik_kamerasi', 'supurge', 'kettle', 'tost_makinesi', 'utu', 'sac_duzlestirici'],
    tags: ['elektronik', 'telefon', 'bilgisayar', 'tablet', 'kablo', 'sarj', 'kulaklik', 'oyun', 'airfryer', 'electronics'],
  },
  {
    re: /\b(arcelik|arçelik|beko|vestel|bosch|siemens|profilo|regal|altus|fakir|arzum|tefal|dyson|karaca home|philips)\b/,
    cat: 'beyaz_esya',
    products: ['utu', 'supurge', 'kettle', 'tost_makinesi', 'vantilator', 'sac_duzlestirici', 'camasir_makinesi_hortum'],
    tags: ['beyaz esya', 'kucuk ev aletleri', 'supurge', 'kahve makinesi', 'airfryer', 'utu', 'appliances'],
  },

  // ---- KİTAP, DERGİ, KIRTASİYE & OYUNCAK ----
  {
    re: /\b(d&r|dr |remzi kitabevi|penguen kitabevi|inkilap|bkm kitap|kirmizi kedi|mephisto|nezih|halk kitabevi|alkim|waterstones|barnes noble)\b/,
    cat: 'kitapci',
    products: ['kitap', 'dergi', 'yacht_turkiye', 'cizgi_roman', 'ingilizce_kitap', 'test_kitabi', 'boyama_kitabi', 'cocuk_kitabi', 'harita_atlas', 'defter', 'dolma_kalem', 'kutu_oyunu', 'plak_pikap', 'oyuncak'],
    tags: ['kitap', 'dergi', 'manga', 'cizgi roman', 'kirtasiye', 'plak', 'kutu oyunu', 'books', 'magazine'],
  },
  {
    re: /\b(toyzz shop|armagan oyuncak|armağan|lego store|locopoco|nezih kirtasiye|hs kirtasiye|panel kirtasiye|miniso|flying tiger|mumuso)\b/,
    cat: 'oyuncak',
    products: ['oyuncak', 'kutu_oyunu', 'parti_balon', 'hediye_paketi', 'boyama_kitabi', 'cocuk_kitabi', 'boya_kalemi', 'sirt_cantasi', 'termos'],
    tags: ['oyuncak', 'lego', 'hediyelik', 'parti', 'kutu oyunu', 'kirtasiye', 'toys', 'gifts'],
  },

  // ---- ANNE & BEBEK, SPOR & OUTDOOR, GİYİM ----
  {
    re: /\b(ebebek|e bebek|joker baby|civil|panço|panco|mothercare|chicco|carters)\b/,
    cat: 'bebek',
    products: ['bebek_bezi', 'islak_mendil', 'devam_sutu', 'biberon', 'pisik_kremi', 'ates_olcer', 'oto_cocuk_koltugu', 'bebek_puset', 'cocuk_kitabi', 'oyuncak'],
    tags: ['bebek', 'anne bebek', 'bebek bezi', 'puset', 'biberon', 'mama', 'baby'],
  },
  {
    re: /\b(decathlon|intersport|sportive|barcin|sneaks up|superstep|nike|adidas|puma|under armour|columbia|north face|salomon|jack wolfskin|kutupayisi)\b/,
    cat: 'spor',
    products: ['spor_ayakkabi', 'bisiklet_lastigi', 'bisiklet_aksesuar', 'kamp_kartusu', 'kamp_cadiri', 'kamp_ekipman', 'termos', 'yoga_mati', 'yuzucu_gozlugu', 'futbol_topu', 'olta_misina', 'raket_tenis', 'mayo_bikini', 'sirt_cantasi', 'mont_ceket', 'protein_bar'],
    tags: ['spor', 'kamp', 'outdoor', 'bisiklet', 'kosu', 'yuzme', 'fitness', 'camping', 'sports'],
  },
  {
    re: /\b(lc waikiki|lcw|defacto|koton|zara|h&m|hm |mango|bershka|pull bear|stradivarius|mavi|boyner|beymen|vakko|network|ipekyol|twist|colins|loft|polo|us polo|kiğılı|kigili|altinyildiz|sarar|damat|penti|suwen|dagi|oysho)\b/,
    cat: 'giyim',
    products: ['gomlek', 'mont_ceket', 'elbise_takim', 'corap', 'ic_camasiri', 'mayo_bikini', 'semsiye', 'cuzdan', 'sirt_cantasi'],
    tags: ['giyim', 'moda', 'pantolon', 'tisort', 'gomlek', 'mont', 'ic giyim', 'clothing', 'fashion'],
  },
  {
    re: /\b(flo|instreet|ayakkabi dunyasi|derimod|desa|hotic|hotiç|kemal tanca|bambi ayakkabi|deichmann|skechers|greyder|tergan)\b/,
    cat: 'ayakkabi',
    products: ['spor_ayakkabi', 'terlik_sandalet', 'ayakkabi_boyasi', 'sirt_cantasi', 'cuzdan'],
    tags: ['ayakkabi', 'bot', 'terlik', 'canta', 'deri', 'shoes'],
  },

  // ---- KAHVE, KAFE, SANDVİÇ & PASTANE ZİNCİRLERİ ----
  {
    re: /\b(starbucks|espressolab|kahve dunyasi|kahve dünyası|caribou|gloria jeans|tchibo|nero|caffe nero|arabica|mackbear|coffeemania|soulmate|kronotrop|petra|costa coffee|dunkin|pret a manger)\b/,
    cat: 'kafe',
    products: ['kahve', 'filtre_kahve', 'cold_brew', 'turk_kahvesi', 'kahve_cekirdek', 'sandvic', 'soguk_sandvic', 'panini', 'kruvasan', 'san_sebastian', 'tiramisu', 'brownie', 'donut', 'sahlep', 'smoothie', 'termos', 'french_press'],
    tags: ['kahve', 'latte', 'americano', 'espresso', 'sandvic', 'kruvasan', 'cheesecake', 'tatli', 'coffee', 'cafe', 'sandwich'],
  },
  {
    re: /\b(simit sarayi|simit sarayı|simit dunyasi|sariyer borek|sarıyer börek|levent borek|karakoy gulluoglu|gulluoglu|güllüoğlu|hafiz mustafa|mado|pelit|divan pastanesi|baylan|ozsut|özsüt|ekleristan|bolulu hasan|saray muhallebicisi|haci bekir|koska|tugba kuruyemis|malatya pazari)\b/,
    cat: 'pastane',
    products: ['simit', 'susamli_simit', 'borek', 'su_boregi', 'pogaca', 'zeytinli_pogaca', 'peynirli_pogaca', 'acma', 'sandvic', 'tost', 'baklava', 'kunefe', 'yas_pasta', 'ekler', 'profiterol', 'sutlac', 'kazandibi', 'trilece', 'dondurma', 'lokum', 'helva', 'kadayif', 'cay', 'turk_kahvesi'],
    tags: ['simit', 'borek', 'pogaca', 'pasta', 'baklava', 'tatli', 'dondurma', 'sandvic', 'kahvalti', 'bakery', 'pastry'],
  },

  // ---- BURGER, PİZZA, SANDVİÇ, DÖNER, KEBAP, PİDE & FAST FOOD ZİNCİRLERİ ----
  {
    re: /\b(subway|bambi cafe|marmaris bufe|marmaris büfe|kizilkayalar|kızılkayalar|sampiyon kokorec|şampiyon kokoreç|midyeci ahmet|tostcu|tostçu|sandvicci)\b/,
    cat: 'fastfood',
    products: ['sandvic', 'soguk_sandvic', 'kulup_sandvic', 'tost', 'ayvalik_tostu', 'islak_hamburger', 'kumru', 'patso', 'sosisli', 'patates_kizartmasi', 'kokorec', 'midye', 'smoothie'],
    tags: ['sandvic', 'tost', 'bufe', 'islak hamburger', 'kumru', 'patso', 'kokorec', 'midye', 'sandwich'],
  },
  {
    re: /\b(burger king|mcdonald|mc donald|popeyes|kfc|arbys|arby|carl s jr|shake shack|five guys|zula|akali|barto|smash|burger|burgr)\b/,
    cat: 'fastfood',
    products: ['burger', 'smash_burger', 'patates_kizartmasi', 'tavuk_kanat', 'sandvic', 'wrap', 'maden_suyu'],
    tags: ['burger', 'hamburger', 'smash burger', 'cheeseburger', 'patates', 'citir tavuk', 'fast food'],
  },
  {
    re: /\b(dominos|domino s|little caesars|pizza hut|papa johns|terra pizza|pasaport pizza|sbarro|pizza bulls|pizzeria|pizzaci)\b/,
    cat: 'pizzaci',
    products: ['pizza', 'havai_pizza', 'napoliten_pizza', 'patates_kizartmasi', 'maden_suyu', 'brownie'],
    tags: ['pizza', 'margarita', 'pepperoni', 'napoliten', 'italyan', 'sufle'],
  },
  {
    re: /\b(kofteci yusuf|köfteci yusuf|kofteci ramiz|sultanahmet koftecisi|hd iskender|baydoner|baydöner|bereket doner|kasap doner|maydonoz doner|oncu doner|öncü döner|tavuk dunyasi|tavuk dünyası|usta donerci|pide by pide|usta pideci|gunaydin|günaydın|nusret|develi|hamdi|kosebasi|köşebaşı|bedri usta)\b/,
    cat: 'kebapci',
    products: ['kofte', 'akcaabat_kofte', 'inegol_kofte', 'doner', 'et_doner', 'tavuk_doner', 'hatay_durum', 'iskender', 'adana', 'urfa_kebap', 'beyti', 'lahmacun', 'tas_firin_lahmacun', 'citir_lahmacun', 'findik_lahmacun', 'pide', 'kiymali_pide', 'kusbasili_pide', 'kasarli_pide', 'kunefe', 'ayran', 'mercimek_corbasi'],
    tags: ['kofte', 'doner', 'iskender', 'kebap', 'adana', 'lahmacun', 'pide', 'et', 'izgara', 'ayran'],
  },
  {
    re: /\b(komagene|oses|battalbey|adiyaman cigkofte|çiğköftem|cigkoftem|lagash|cig kofte|çiğ köfte)\b/,
    cat: 'cigkofte',
    products: ['cig_kofte', 'icli_kofte', 'ayran', 'zeytinyagli_sarma', 'falafel'],
    tags: ['cig kofte', 'cigkofte', 'durum', 'salgam', 'ayran', 'icli kofte'],
  },
  {
    re: /\b(sushi|sushico|inoki|maromi|wagamama|noodle|ramen|wok|thai|asian|uzakdogu)\b/,
    cat: 'restoran',
    products: ['sushi', 'ramen', 'salata'],
    tags: ['sushi', 'susi', 'ramen', 'noodle', 'asian', 'uzakdogu', 'roll'],
  },

  // ---- KATEGORİ / İSİM ANAHTAR KELİME KURALLARI (Her bağımsız mahalle dükkanı için) ----
  {
    re: /\b(firin|fırın|ekmek|unlu mamul|bakery|boulangerie|backerei|patisserie)\b/,
    cat: 'firin',
    products: ['ekmek', 'eksi_mayali', 'simit', 'susamli_simit', 'tereyagli_simit', 'pogaca', 'zeytinli_pogaca', 'peynirli_pogaca', 'patatesli_pogaca', 'acma', 'borek', 'su_boregi', 'boyoz', 'sandvic', 'kruvasan', 'bazlama', 'yufka'],
    tags: ['ekmek', 'simit', 'pogaca', 'acma', 'borek', 'sandvic', 'unlu mamul', 'bakery'],
  },
  {
    re: /\b(pide|lahmacun|karadeniz pide|bafra|trabzon pide|antep sofrasi|gaziantep)\b/,
    cat: 'pideci',
    products: ['lahmacun', 'findik_lahmacun', 'citir_lahmacun', 'sarimsakli_lahmacun', 'tas_firin_lahmacun', 'antep_lahmacun', 'urfa_lahmacun', 'pide', 'kiymali_pide', 'kusbasili_pide', 'kasarli_pide', 'ayran', 'kunefe', 'katmer'],
    tags: ['lahmacun', 'pide', 'tas firin', 'kiymali', 'kasarli', 'kusbasili'],
  },
  {
    re: /\b(corba|çorba|iskembe|işkembe|paca|paça|beyran)\b/,
    cat: 'corbaci',
    products: ['kelle_paca', 'iskembe', 'mercimek_corbasi', 'corba_yayla', 'beyran', 'sirdan'],
    tags: ['corba', 'kelle paca', 'iskembe', 'mercimek', 'beyran', 'tuzlama'],
  },
  {
    re: /\b(balik|balık|fish|seafood|midye|hamsi|meyhane)\b/,
    cat: 'balikci_rest',
    products: ['balik_ekmek', 'hamsi', 'levrek', 'kalamar', 'midye', 'midye_tava', 'meze'],
    tags: ['balik', 'hamsi', 'levrek', 'cipura', 'kalamar', 'karides', 'meze', 'midye', 'seafood'],
  },
  {
    re: /\b(eczane|pharmacy|apotheke|farmacia|medikal)\b/,
    cat: 'eczane',
    products: ['ates_dusurucu', 'yara_bandi', 'bogaz_pastili', 'vitamin', 'gunes_kremi', 'nemlendirici', 'yuz_temizleme', 'cilt_serumu', 'pisik_kremi', 'ates_olcer', 'tansiyon_aleti', 'dizilik_bileklik', 'gebelik_testi', 'prezervatif', 'maske', 'lens_solusyonu', 'bebek_bezi', 'devam_sutu', 'biberon', 'deodorant', 'sinek_kovucu', 'kulak_tikaci', 'soguk_kompres'],
    tags: ['eczane', 'ilac', 'vitamin', 'dermokozmetik', 'medikal', 'bebek', 'pharmacy'],
  },
  {
    re: /\b(nalbur|hirdavat|hırdavat|civata|cıvata|yapi malzeme|yapı malzeme|tesisat|sihhi tesisat|boya)\b/,
    cat: 'hirdavat',
    products: ['civata', 'vida', 'dubel', 'silikon', 'japon_yapistirici', 'wd40', 'matkap_ucu', 'pense_tornavida', 'cekic_testere', 'izole_bant', 'klima_gider', 'musluk', 'sifon', 'teflon_bant', 'pvc_boru', 'plastik_boya', 'firca', 'kilit', 'kapi_kolu', 'kapi_fitili', 'sineklik', 'banyo_dus', 'alci_derz', 'halat_ip'],
    tags: ['hirdavat', 'nalbur', 'civata', 'vida', 'silikon', 'boya', 'tesisat', 'tamir', 'hardware'],
  },
  {
    re: /\b(oto yedek|yedek parca|yedek parça|otomotiv|oto elektrik|lastik|oto servis|bosch car|euromaster|lassa|petlas|bridgestone|michelin)\b/,
    cat: 'oto_parca',
    products: ['far_ampulu', 'motor_yagi', 'antifriz', 'cam_suyu', 'silecek', 'fren_balatasi', 'yag_filtresi', 'aku', 'buji', 'triger', 'oto_sigorta', 'bijon_anahtari', 'trafik_seti', 'oto_koku', 'oto_lastik', 'oto_paspas', 'oto_sampuan', 'adblue', 'oto_ampul_ic', 'zincir_yagi'],
    tags: ['oto', 'araba', 'yedek parca', 'lastik', 'aku', 'yag', 'far', 'fren', 'silecek', 'auto parts'],
  },
  {
    re: /\b(opet|shell|petrol ofisi|bp |total|aytemiz|lukoil|tp |akaryakit|benzin)\b/,
    cat: 'akaryakit',
    products: ['cam_suyu', 'motor_yagi', 'antifriz', 'adblue', 'silecek', 'oto_koku', 'far_ampulu', 'sandvic', 'soguk_sandvic', 'kahve', 'maden_suyu', 'cips_cikolata', 'mangal_komuru', 'sarj_kablosu', 'telefon_tutucu'],
    tags: ['akaryakit', 'benzinlik', 'market', 'sandvic', 'kahve', 'cam suyu', 'motor yagi', '24 saat'],
  },
  {
    re: /\b(pet shop|petshop|pati|kedi kopek|veteriner|akvaryum)\b/,
    cat: 'petshop',
    products: ['kedi_mamasi', 'kopek_mamasi', 'kedi_kumu', 'tasma', 'kus_yemi', 'kedi_oyuncak', 'kopek_bakim', 'akvaryum_malzeme'],
    tags: ['petshop', 'kedi', 'kopek', 'mama', 'kum', 'kus', 'akvaryum', 'pet'],
  },
  {
    re: /\b(kirtasiye|kırtasiye|copy|fotokopi|ozalit|matbaa|ofis malzeme)\b/,
    cat: 'kirtasiye',
    products: ['a4_kagit', 'renkli_a4', 'fotokopi', 'dolma_kalem', 'defter', 'akrilik_boya', 'boya_kalemi', 'yapiskan_not', 'koli_bandi', 'zimba', 'maket_bicagi', 'kartus_toner', 'hobi_malzeme', 'hediye_paketi', 'test_kitabi'],
    tags: ['kirtasiye', 'fotokopi', 'cikti', 'kalem', 'defter', 'boya', 'ofis', 'stationery'],
  },
  {
    re: /\b(cicek|çiçek|florist|botanik|peyzaj|seracilik)\b/,
    cat: 'cicekci',
    products: ['gul_buketi', 'orkide', 'bahce_hortumu', 'hediye_paketi'],
    tags: ['cicek', 'gul', 'buket', 'orkide', 'saksi', 'sukulent', 'bitki', 'florist'],
  },
  {
    re: /\b(tuhafiye|yuncu|yüncü|terzi|modaevi|kumas|kumaş)\b/,
    cat: 'tuhafiye',
    products: ['fermuar', 'dugme', 'iplik', 'orgu_yunu', 'paca_kisaltma', 'hobi_malzeme', 'corap', 'toka'],
    tags: ['tuhafiye', 'fermuar', 'dugme', 'ip', 'yun', 'terzi', 'tadilat', 'dikiş'],
  },
  {
    re: /\b(optik|gozluk|gözlük|atasun|opmar)\b/,
    cat: 'optik',
    products: ['gunes_gozlugu', 'lens_solusyonu', 'gozluk_vidasi'],
    tags: ['optik', 'gozluk', 'lens', 'gunes gozlugu', 'optician'],
  },
  {
    re: /\b(cilingir|çilingir|anahtarci|anahtarcı|locksmith)\b/,
    cat: 'anahtarci',
    products: ['kilit', 'anahtar_kopyala', 'dugme_pil'],
    tags: ['cilingir', 'anahtar', 'kilit', 'barel', 'kumanda kopyalama'],
  },
];

/**
 * Bir dükkanın adı + OSM brand/cuisine etiketlerine göre tahmini ürün ID setini ve ek etiketlerini döndürür.
 */
export function inferBrandProfile(place) {
  if (!place) return null;
  const hay = norm(`${place.name || ''} ${place.brand || ''} ${place.cuisine || ''} ${place.tags || ''}`);
  if (!hay) return null;
  const prodSet = new Set();
  const tagSet = new Set();
  let matchedBrand = false;
  for (const rule of BRAND_RULES) {
    if (rule.re.test(hay)) {
      matchedBrand = true;
      for (const pid of rule.products) prodSet.add(pid);
      for (const tg of rule.tags) tagSet.add(tg);
    }
  }
  if (!matchedBrand) return null;
  return { products: prodSet, tags: [...tagSet] };
}
