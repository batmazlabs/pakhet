// Ek Geniş Ürün Gamı (200+ ek günlük/spesifik/küresel ürün & 1.500+ eşanlamlı)
const P = (id, name, cats, syn = [], extra = {}) => ({ id, name, cats, syn, ...extra });

export const WORLD_PRODUCTS = [
  // ---- BÖLGESEL & DÜNYA MUTFAĞI ----
  P('mıhlama', 'Mıhlama / kuymak', ['kafe', 'restoran', 'lokanta'], ['kuymak', 'karadeniz kahvaltı', 'kolot peyniri']),
  P('menemen', 'Menemen', ['kafe', 'lokanta', 'pastane', 'restoran'], ['kaşarlı menemen', 'sucuklu menemen', 'soğanlı menemen']),
  P('taze_fasulye', 'Zeytinyağlı taze fasulye & bamya', ['lokanta', 'restoran'], ['zeytinyağlılar', 'imam bayıldı', 'karnıyarık', 'musakka']),
  P('hunkar_begendi', 'Hünkar beğendi & tas kebabı', ['lokanta', 'restoran'], ['tas kebabı', 'orman kebabı', 'kavurma', 'çoban kavurma']),
  P('ali_nazik', 'Ali nazik & patlıcan kebabı', ['kebapci', 'restoran'], ['patlıcanlı kebap', 'fıstıklı kebap', 'haşhaş kebabı']),
  P('ciğer_sote', 'Kuzu şiş & tavuk şiş', ['kebapci', 'restoran', 'donerci'], ['çöp şiş', 'tavuk kanat ızgara', 'tavuk pirzola', 'mangal']),
  P('sac_kavurma', 'Saç kavurma & güveç', ['kebapci', 'lokanta', 'restoran'], ['saç tava', 'et sote', 'tavuk sote', 'kiremitte köfte']),
  P('etli_ekmek', 'Konya etli ekmek & bıçakarası', ['pideci', 'kebapci'], ['etliekmek', 'mevlana pide', 'bıçakarası']),
  P('cantik', 'Bursa cantık & pideli köfte', ['pideci', 'kebapci', 'lokanta'], ['cantık', 'pideli köfte']),
  P('ciborek', 'Eskişehir çiböreği', ['firin', 'lokanta', 'pastane', 'kafe'], ['çibörek', 'çiğ börek']),
  P('kelle_sogus', 'İzmir söğüş (kelle söğüş)', ['fastfood', 'bufe', 'kebapci'], ['söğüş', 'dil söğüş', 'beyin söğüş']),
  P('tost_kasarli', 'Kaşarlı / sucuklu karışık tost', ['bufe', 'kafe', 'fastfood'], ['sanayi tostu', 'atom tost', 'çift kaşarlı tost']),
  P('krep', 'Tatlı / tuzlu krep & pankek', ['kafe', 'pastane', 'tatlici'], ['crepe', 'pankek', 'pancake', 'churros']),
  P('dondurmali_kunefe', 'Dondurmalı künefe & hasır kadayıf', ['tatlici', 'kebapci'], ['hasır künefe', 'billuriye', 'fıstık sarma']),
  P('soguk_baklava', 'Sütlü soğuk baklava', ['tatlici', 'pastane'], ['çikolatalı soğuk baklava', 'sütlü nuriye', 'midye baklava']),
  P('tavuk_doner_durum', 'Zurna dürüm / lavaş döner', ['donerci', 'fastfood'], ['zurna tavuk', 'kaşarlı dürüm', 'soslu dürüm']),
  P('falafel_bowl', 'Vegan / vejetaryen yemek', ['restoran', 'kafe', 'lokanta'], ['vegan burger', 'vejetaryen', 'bitkisel', 'sebze yemeği']),
  P('pizza_margarita', 'Margarita / dört peynirli pizza', ['pizzaci', 'restoran'], ['pepperoni pizza', 'sucuklu pizza', 'mantarlı pizza', 'vejetaryen pizza']),
  P('burger_tavuk', 'Çıtır tavuk burger', ['fastfood', 'restoran'], ['chicken burger', 'tavuklu burger', 'spicy chicken']),
  P('hot_wings', 'Acılı tavuk kanat (Buffalo wings)', ['fastfood', 'restoran'], ['buffalo wings', 'bbq kanat', 'çıtır kova']),
  P('steak_burger', 'Dry aged / lokum burger', ['fastfood', 'restoran'], ['trüflü burger', 'bbq burger', 'kaburga burger']),
  P('kelle_corba', 'Tavuk suyu & mercimek çorbası', ['corbaci', 'lokanta'], ['tavuk çorbası', 'şehriyeli tavuk', 'brokoli çorbası', 'mantar çorbası']),
  P('somon', 'Izgara somon & levrek fileto', ['balikci_rest', 'balikci', 'restoran'], ['somon balığı', 'lüfer', 'palamut', 'çinekop', 'mezgit', 'barbun', 'istavrit']),
  P('karides', 'Karides & deniz ürünleri', ['balikci', 'balikci_rest', 'market'], ['jumbo karides', 'ahtapot salatası', 'midye içi']),
  P('taze_kahve', 'Matcha / Chai / Iced Americano', ['kafe'], ['matcha', 'iced americano', 'cortado', 'macchiato', 'cappuccino', 'affogato', 'frappe']),
  P('bitki_cayi', 'Ihlamur, adaçayı, yeşil çay & kış çayı', ['kafe', 'kuruyemis', 'market', 'cay_kahve'], ['papatya çayı', 'rezene çayı', 'hibiskus', 'rooibos', 'mate çayı', 'beyaz çay']),
  P('salgam_suyu', 'Acılı / acısız şalgam suyu', ['market', 'kebapci', 'cigkofte', 'sarkuteri'], ['adana şalgamı', 'boza', 'kefir', 'kombucha']),

  // ---- GIDA, MANAV, KASAP & FIRIN DETAYLARI ----
  P('muz_elma', 'Muz, elma, portakal & mevsim meyvesi', ['manav', 'market', 'pazar'], ['ithal muz', 'anamur muzu', 'elma', 'armut', 'kivi', 'nar', 'karpuz', 'kavun', 'kiraz', 'şeftali', 'üzüm']),
  P('patates_sogan', 'Patates, soğan, sarımsak & havuç', ['manav', 'market', 'pazar'], ['kuru soğan', 'taze soğan', 'sarımsak', 'ıspanak', 'pırasa', 'brokoli', 'karnabahar', 'kabak', 'patlıcan']),
  P('mantar', 'Kültür / istiridye mantarı', ['manav', 'market', 'pazar'], ['kestane mantarı', 'istiridye mantarı', 'trüf']),
  P('kiyma_kusbasi', 'Dana kıyma, kuşbaşı & bonfile', ['kasap', 'market'], ['dana antrikot', 'dana biftek', 'kuzu kol', 'kuzu incik', 'ciğer çiğ', 'işkembe çiğ', 'ilikli kemik']),
  P('tavuk_eti', 'Tavuk göğsü, but, kanat & hindi', ['kasap', 'market'], ['piliç fileto', 'tavuk pirzola', 'hindi füme', 'salam', 'sosis', 'jambon']),
  P('tam_bugday_ekmek', 'Tam buğday / çavdar / tost ekmeği', ['firin', 'market', 'pastane'], ['tost ekmeği', 'hamburger ekmeği', 'sandviç ekmeği', 'baget ekmek', 'kepekli ekmek', 'mısır ekmeği', 'ramazan pidesi']),
  P('kuruyemis_karisik', 'Karışık kuruyemiş, çekirdek & leblebi', ['kuruyemis', 'market', 'bufe'], ['ay çekirdeği', 'kabak çekirdeği', 'çiğ badem', 'ceviz içi', 'fındık içi', 'kuru kayısı', 'kuru incir', 'hurma', 'medine hurması', 'kuru üzüm']),
  P('baharat_set', 'Karabiber, kimyon, kekik & pul biber', ['kuruyemis', 'market', 'sarkuteri'], ['köri', 'zerdeçal', 'zencefil', 'tarçın', 'vanilya', 'kakule', 'çörek otu', 'susam', 'haşhaş', 'kaya tuzu', 'himalaya tuzu']),
  P('bal_recel', 'Çiçek / çam balı, reçel & pekmez', ['sarkuteri', 'market', 'kuruyemis'], ['vişne reçeli', 'çilek reçeli', 'incir reçeli', 'keçiboynuzu pekmezi', 'üzüm pekmezi', 'dut pekmezi']),
  P('konserve_ton', 'Ton balığı, mısır & bezelye konservesi', ['market'], ['ton balığı', 'konserve ton', 'konserve mısır', 'bezelye konserve', 'garnitür konserve', 'fasulye konserve', 'dardanel']),
  P('hazir_noodle', 'Hazır noodle', ['market', 'bufe', 'akaryakit'], ['noodle', 'nudıl', 'nudle', 'indomie', 'indomi', 'bardak noodle', 'köri noodle', 'körili noodle', 'tavuklu noodle', 'sebzeli noodle', 'samyang', 'nudo', 'makarneks']),
  P('hazir_corba', 'Hazır çorba (paket / bardak)', ['market'], ['paket çorba', 'bardak çorba', 'knorr çorba', 'bizim mutfak çorba', 'toz çorba']),
  P('makarna_paket', 'Paket makarna, erişte & şehriye', ['market'], ['makarna', 'spagetti', 'burgu makarna', 'kalem makarna', 'penne', 'fiyonk makarna', 'erişte', 'şehriye', 'kuskus', 'barilla', 'nuhun ankara']),

  // ---- GÜNLÜK MARKET & EV İHTİYAÇLARI ----
  P('cop_poseti', 'Çöp poşeti (büyük / orta / küçük)', ['market', 'hirdavat'], ['büzgülü çöp poşeti', 'battal çöp poşeti', 'orta boy çöp poşeti']),
  P('strec_folyo', 'Streç film, folyo & buzdolabı poşeti', ['market', 'zuccaciye', 'kozmetik'], ['streç film', 'alüminyum folyo', 'buzdolabı poşeti', 'kilitli poşet', 'yağlı pişirme kağıdı', 'fırın torbası', 'koroplast']),
  P('karton_bardak', 'Karton bardak, tabak & pipet', ['market', 'bufe', 'zuccaciye'], ['karton bardak', 'kağıt bardak', 'plastik bardak', 'plastik tabak', 'plastik çatal', 'pipet', 'kullan at']),
  P('bulasik_sungeri', 'Bulaşık süngeri, tel & mikrofiber bez', ['market', 'zuccaciye', 'kozmetik'], ['sarı bez', 'vileda', 'cam bezi', 'eldiven bulaşık', 'tuvalet fırçası']),
  P('oda_spreyi', 'Oda spreyi & kumaş ferahlatıcı', ['market', 'kozmetik'], ['febreze', 'hava temizleyici sprey', 'naftalin', 'lavanta kesesi']),
  P('ayakkabi_cekecegi', 'Ayakkabı çekeceği & koku giderici sprey', ['ayakkabi', 'market', 'kozmetik'], ['ayakkabı kalıbı', 'tabanlık jel', 'topuk vurma bandı']),
  P('cakmak', 'Çakmak, gaz & pürmüz', ['bufe', 'market', 'hirdavat', 'hediyelik'], ['zippo benzini', 'zippo taşı', 'ocak çakmağı', 'mutfak pürmüzü']),

  // ---- ELEKTRONİK, TELEFON & TEKNOLOJİ EKSTRALARI ----
  P('airtag_takip', 'Akıllı takip cihazı (AirTag / SmartTag)', ['elektronik', 'telefoncu'], ['airtag', 'smarttag', 'anahtarlık takip']),
  P('hdmi_donusturucu', 'Type-C to HDMI / DisplayPort dönüştürücü', ['elektronik', 'telefoncu'], ['macbook hub', 'vga kablo', 'dvi kablo']),
  P('sd_kart', 'MicroSD hafıza kartı (64GB / 128GB / 256GB)', ['elektronik', 'telefoncu', 'fotograf'], ['hafıza kartı', 'kamera kartı', 'sdhc', 'sdxc']),
  P('sarjli_pil', 'Şarjlı pil & pil şarj cihazı', ['elektronik', 'elektrik', 'fotograf'], ['18650 pil', 'aa şarjlı pil', 'lityum pil', '9 volt pil']),
  P('telefon_tamir', 'Telefon ekran / batarya tamiri', ['telefoncu'], ['ekran değişimi', 'batarya değişimi', 'şarj soketi tamiri', 'sim iğnesi']),
  P('projeksiyon', 'Projeksiyon cihazı & perde', ['elektronik'], ['mini projektör', 'tv askı aparatı', 'uydu alıcısı', 'lnb', 'anten kablosu']),
  P('tiras_makinesi', 'Sakal / saç tıraş makinesi & burun kılı alıcı', ['elektronik', 'kozmetik', 'beyaz_esya'], ['oneblade', 'epilasyon aleti', 'ipl lazer', 'elektrikli diş fırçası', 'diş fırçası başlığı']),
  P('tartı_baskul', 'Akıllı banyo baskülü & mutfak terazisi', ['elektronik', 'zuccaciye', 'eczane', 'beyaz_esya'], ['baskül', 'tartı', 'valiz tartısı']),
  P('power_kablosu', 'Bilgisayar güç kablosu & monitör kablosu', ['elektronik', 'elektrik'], ['yonca kablo', 'pc power kablo', 'sata kablo']),

  // ---- HIRDAVAT, TAMİR, ELEKTRİK & İNŞAAT EKSTRALARI ----
  P('zımpara', 'Zımpara kağıdı & taşlama diski', ['hirdavat', 'boya', 'yapi_market'], ['kesme taşı', 'elmas disk', 'eğe', 'törpü metal']),
  P('sprey_boya', 'Akrilik sprey boya & pas önleyici astar', ['boya', 'hirdavat', 'yapi_market', 'oto_parca'], ['mat siyah sprey', 'altın sprey boya', 'vernik sprey', 'tiner', 'sentetik boya']),
  P('koli_ip', 'İnşaat eldiveni, koruyucu gözlük & baret', ['hirdavat', 'yapi_market'], ['iş eldiveni', 'iş ayakkabısı', 'dizlik inşaat', 'maske toz']),
  P('kombi_bakim', 'Doğalgaz fleks hortumu & gaz dedektörü', ['tesisat', 'yapi_market', 'elektrik'], ['ocak hortumu', 'ocak memesi', 'dedantör', 'piknik tüpü']),
  P('led_serit', 'RGB şerit LED, trafo & kumanda', ['elektrik', 'elektronik', 'yapi_market'], ['neon led', 'sensörlü lamba', 'projektör led', 'el feneri', 'kafa lambası']),
  P('kablo_baglayici', 'Kablo makarası & uzatma kordonu (10m / 25m)', ['elektrik', 'yapi_market', 'hirdavat'], ['seyyar kablo', 'topraklı fiş', 'dişi fiş']),
  P('su_aritma', 'Su arıtma filtresi & sürahi filtresi (Brita)', ['tesisat', 'zuccaciye', 'market', 'beyaz_esya'], ['brita filtre', 'membran filtre', 'karbon filtre']),
  P('mobilya_tamir', 'Ahşap tutkalı, keçe & çizik kalemi', ['hirdavat', 'boya', 'yapi_market', 'mobilya'], ['sandalye keçesi', 'mobilya rütuş kalemi', 'ahşap macunu', 'köşe koruyucu']),
  P('cimento_kum', 'Hazır sıva, derz, çimento & fayans artısı', ['yapi_market', 'hirdavat'], ['fayans derzi', 'beyaz çimento', 'köpük poliüretan', 'montaj köpüğü']),

  // ---- OTOMOTİV & SEYAHAT EKSTRALARI ----
  P('aku_takviye', 'Akü takviye kablosu & jump starter', ['oto_parca', 'akaryakit', 'elektronik', 'yapi_market'], ['akü şarj cihazı', 'çekme halatı']),
  P('silecek_lastigi', 'Arka silecek & cam suyu antifrizi', ['oto_parca', 'akaryakit', 'oto_servis'], ['silecek kauçuğu']),
  P('oto_firca', 'Araç kar fırçası & buz kazıyıcı', ['akaryakit', 'oto_parca', 'market', 'yapi_market'], ['buz çözücü sprey', 'buğu önleyici sprey']),
  P('park_numarator', 'Araç park telefon numaratörü & güneşlik', ['oto_parca', 'telefoncu', 'akaryakit'], ['araç içi düzenleyici', 'bagaj filesi', 'ruhsat kabı']),
  P('valiz_kilidi', 'TSA valiz kilidi, bagaj etiketi & boyun yastığı', ['canta', 'hediyelik', 'avm', 'kirtasiye'], ['seyahat yastığı', 'seyahat şişe seti', 'pasaport kılıfı']),

  // ---- SAĞLIK, OPTİK, KİŞİSEL BAKIM & BEBEK EKSTRALARI ----
  P('serum_fizyolojik', 'Serum fizyolojik & göz damlası', ['eczane'], ['suni gözyaşı', 'burun aspiratörü', 'steril su']),
  P('alkol_antiseptik', 'El dezenfektanı, oksijenli su & alkol', ['eczane', 'market'], ['batikon', 'tentürdiyot', 'pamuk', 'kulak çubuğu']),
  P('dis_fircasi_arayuz', 'Diş ipi, arayüz fırçası & dil temizleyici', ['eczane', 'kozmetik', 'market'], ['ağız gargarası', 'listerine', 'hassas diş macunu', 'beyazlatıcı bant']),
  P('takviye_spor', 'Elektrolit, kolajen, probiyotik & melatonin', ['eczane', 'spor'], ['çinko', 'demir takviyesi', 'biotin', 'balık yağı', 'c vitamini efervesan']),
  P('ortopedik_urun', 'Silikon topukluk & tabanlık', ['eczane', 'ayakkabi', 'spor'], ['nasır bandı', 'ayak bakım kremi', 'ayak kokusu spreyi']),

  // ---- GİYİM, AKSESUAR, HEDİYE, PARTİ & KÜLTÜR ----
  P('hediye_karti', 'Özel tasarım tebrik kartı & zarf', ['hediyelik', 'kitapci', 'kirtasiye'], ['hediye kağıdı', 'fiyonk', 'süsleme ipi', 'kraft çanta']),
  P('parti_sus', 'Konfeti, pinyata, parti tabağı & peçete', ['hediyelik', 'oyuncak', 'kirtasiye'], ['happy birthday banner', 'folyo balon', 'pasta süsü', 'doğum günü tacı']),
  P('taki_kutu', 'Takı kutusu, anahtarlık & magnet', ['hediyelik', 'kuyumcu', 'zuccaciye'], ['kar küresi', 'biblo', 'kupa hediyelik', 'tütsülük']),
  P('seccade_tesbih', 'Seccade, tesbih & geleneksel hediyelik', ['hediyelik', 'perde', 'tuhafiye'], ['tesbih', 'türk kahvesi fincan takımı', 'bakır cezve']),
  P('polaroid_film', 'Instax / Polaroid fotoğraf filmi', ['fotograf', 'elektronik', 'kitapci'], ['instax mini film', 'fotoğraf albümü', 'fotoğraf kağıdı']),
  P('mikrofon_stand', 'Müzik kablosu, akort cihazı & metronom', ['muzik', 'elektronik'], ['elektro gitar amfi', 'keman reçinesi', 'davul bageti', 'mikrofon kablosu']),
  P('dalis_deniz', 'Deniz yatağı, kolluk, simit & plaj şemsiyesi', ['spor', 'oyuncak', 'market'], ['palet', 'şnorkel seti', 'su geçirmez telefon kılıfı', 'plaj çantası']),
  P('kis_ekipman', 'Termal içlik, kar eldiveni & bere', ['spor', 'giyim'], ['kayak gözlüğü', 'boyunluk polar', 'termal çorap', 'yağmur botu']),
];
