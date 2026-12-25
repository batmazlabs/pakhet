// Zincir mağazaların sitelerindeki reyonlarda olup katalogda ayrı karşılığı olmayan ürünler (25.12.2026)
const P = (id, name, cats, syn = [], extra = {}) => ({ id, name, cats, syn, ...extra });

export const STORE_PRODUCTS = [
  // Giyim, ayakkabı, çanta
  P('tisort', 'Tişört', ['giyim', 'spor'], ['tshirt', 't-shirt', 'polo tişört']),
  P('pantolon', 'Pantolon, kot & şort', ['giyim'], ['pantolon', 'kot', 'kot pantolon', 'jean', 'jeans', 'kumaş pantolon', 'şort', 'tayt']),
  P('kazak_hirka', 'Kazak, hırka & sweatshirt', ['giyim'], ['kazak', 'hırka', 'triko', 'süveter', 'sweatshirt', 'hoodie', 'yelek']),
  P('elbise_etek', 'Elbise & etek', ['giyim'], ['elbise', 'etek', 'bluz', 'tulum', 'tunik']),
  P('pijama', 'Pijama & ev giyim', ['giyim', 'tuhafiye'], ['pijama takımı', 'gecelik', 'sabahlık', 'ev giyimi']),
  P('cocuk_giyim', 'Çocuk giyim', ['giyim', 'bebek'], ['çocuk kıyafeti', 'çocuk tişörtü', 'çocuk montu', 'okul kıyafeti']),
  P('bebek_giyim', 'Bebek giyim', ['bebek', 'giyim'], ['zıbın', 'bebek tulumu', 'bebek kıyafeti', 'bebek çorabı', 'salopet']),
  P('kemer_kravat', 'Kemer & kravat', ['giyim', 'canta'], ['kemer', 'kravat', 'papyon', 'kol düğmesi']),
  P('sapka_atki', 'Şapka, bere, atkı & eldiven', ['giyim', 'spor'], ['şapka', 'bere', 'atkı', 'eldiven', 'kaşkol', 'şal', 'eşarp']),
  P('bot_cizme', 'Bot & çizme', ['ayakkabi', 'giyim'], ['bot', 'çizme', 'outdoor bot', 'kar botu']),
  P('topuklu_ayakkabi', 'Topuklu ayakkabı & babet', ['ayakkabi'], ['topuklu', 'babet', 'stiletto', 'gelin ayakkabısı']),
  P('cocuk_ayakkabi', 'Çocuk ayakkabısı', ['ayakkabi', 'bebek'], ['ışıklı ayakkabı', 'bebek ayakkabısı', 'okul ayakkabısı']),
  P('valiz', 'Valiz', ['canta'], ['bavul', 'kabin boy valiz', 'çekçekli çanta', 'bagaj']),

  // Elektronik & ev aletleri
  P('tablet', 'Tablet', ['elektronik', 'telefoncu'], ['ipad', 'tablet bilgisayar']),
  P('monitor', 'Monitör', ['elektronik'], ['bilgisayar ekranı', 'oyuncu monitörü']),
  P('akilli_saat', 'Akıllı saat & bileklik', ['elektronik', 'telefoncu'], ['apple watch', 'smart watch', 'akıllı bileklik', 'çocuk saati']),
  P('oyun_konsolu', 'Oyun konsolu & oyunları', ['elektronik'], ['playstation', 'ps5', 'xbox', 'nintendo', 'konsol oyunu']),
  P('yazici', 'Yazıcı', ['elektronik'], ['printer', 'lazer yazıcı', 'tarayıcı']),
  P('kamera_drone', 'Fotoğraf makinesi, kamera & drone', ['elektronik', 'fotograf'], ['fotoğraf makinesi', 'aksiyon kamerası', 'gopro', 'drone', 'lens']),
  P('camasir_makinesi', 'Çamaşır makinesi', ['beyaz_esya'], []),
  P('kurutma_makinesi', 'Çamaşır kurutma makinesi', ['beyaz_esya'], ['kurutma makinesi']),
  P('bulasik_makinesi', 'Bulaşık makinesi', ['beyaz_esya'], []),
  P('firin_ocak', 'Fırın, ocak & aspiratör', ['beyaz_esya'], ['ankastre', 'ankastre fırın', 'davlumbaz', 'set üstü ocak']),
  P('mikrodalga', 'Mikrodalga fırın', ['beyaz_esya'], ['mikro dalga']),
  P('derin_dondurucu', 'Derin dondurucu', ['beyaz_esya'], ['dondurucu', 'mini buzdolabı']),
  P('kahve_makinesi', 'Kahve makinesi', ['beyaz_esya', 'zuccaciye', 'elektronik'], ['türk kahvesi makinesi', 'filtre kahve makinesi', 'espresso makinesi', 'kapsüllü kahve makinesi']),
  P('blender', 'Blender, mikser & doğrayıcı', ['beyaz_esya', 'zuccaciye', 'elektronik'], ['el blenderı', 'mikser', 'rondo', 'doğrayıcı', 'mutfak robotu', 'katı meyve sıkacağı']),
  P('airfryer', 'Airfryer (yağsız fritöz)', ['beyaz_esya', 'zuccaciye', 'elektronik'], ['air fryer', 'fritöz', 'yağsız fritöz']),
  P('robot_supurge', 'Robot süpürge', ['beyaz_esya', 'elektronik'], ['roborock', 'akıllı süpürge']),
  P('isitici', 'Elektrikli ısıtıcı', ['beyaz_esya', 'yapi_market', 'elektronik'], ['ısıtıcı', 'infrared ısıtıcı', 'yağlı radyatör', 'elektrikli soba', 'ufo']),
  P('termosifon_kombi', 'Kombi, termosifon & şofben', ['beyaz_esya', 'yapi_market'], ['kombi', 'termosifon', 'şofben', 'ani su ısıtıcı']),
  P('hava_temizleyici', 'Hava temizleyici & nemlendirici cihaz', ['beyaz_esya', 'elektronik'], ['hava temizleme cihazı', 'hava nemlendirme cihazı', 'nem alma cihazı']),
  P('epilator', 'Epilatör', ['beyaz_esya', 'elektronik', 'kozmetik'], ['ipl', 'lazer epilasyon cihazı']),

  // Ev, bahçe, mobilya
  P('havlu_bornoz', 'Havlu & bornoz', ['perde', 'zuccaciye'], ['havlu', 'bornoz', 'el havlusu', 'banyo havlusu']),
  P('battaniye', 'Battaniye & pike', ['perde', 'zuccaciye', 'mobilya'], ['pike', 'yatak örtüsü', 'koltuk şalı']),
  P('kirlent', 'Kırlent & minder', ['perde', 'mobilya'], ['minder', 'dekoratif yastık', 'puf']),
  P('avize_lamba', 'Avize, lambader & abajur', ['yapi_market', 'elektrik', 'mobilya'], ['avize', 'lamba', 'lambader', 'abajur', 'masa lambası', 'sarkıt']),
  P('gardirop', 'Gardırop, dolap & şifonyer', ['mobilya', 'yapi_market'], ['gardrop', 'elbise dolabı', 'şifonyer', 'komodin', 'ayakkabılık']),
  P('tv_unitesi', 'TV ünitesi & sehpa', ['mobilya', 'yapi_market'], ['televizyon ünitesi', 'orta sehpa', 'zigon sehpa']),
  P('kitaplik', 'Kitaplık & çalışma masası', ['mobilya', 'yapi_market'], ['çalışma masası', 'raf', 'bilgisayar masası']),
  P('genc_odasi', 'Çocuk & genç odası', ['mobilya'], ['genç odası takımı', 'çocuk karyolası', 'ranza', 'bebek odası', 'beşik']),
  P('bahce_mobilya', 'Bahçe & balkon mobilyası', ['mobilya', 'yapi_market'], ['bahçe takımı', 'balkon takımı', 'şezlong', 'salıncak', 'bahçe masası']),
  P('mangal', 'Mangal & barbekü', ['yapi_market', 'hirdavat'], ['barbekü', 'elektrikli mangal']),
  P('saksi', 'Saksı & bahçe malzemesi', ['yapi_market', 'cicekci', 'hirdavat'], ['saksı', 'gübre', 'toprak', 'çapa', 'budama makası']),
  P('bahce_makinesi', 'Çim biçme & bahçe makinesi', ['yapi_market', 'hirdavat'], ['çim biçme makinesi', 'ağaç kesme makinesi', 'motorlu testere', 'tırpan']),
  P('klozet_lavabo', 'Klozet, lavabo & banyo dolabı', ['yapi_market', 'tesisat'], ['klozet', 'lavabo', 'banyo dolabı', 'duşakabin', 'gömme rezervuar']),
  P('seramik_parke', 'Seramik, fayans & parke', ['yapi_market'], ['seramik', 'fayans', 'parke', 'laminat', 'yer döşemesi']),
  P('ic_kapi', 'İç kapı & çelik kapı', ['yapi_market'], ['amerikan kapı', 'çelik kapı', 'oda kapısı']),

  // Optik, takı, oyuncak, gıda
  P('numarali_gozluk', 'Numaralı gözlük & çerçeve', ['optik'], ['gözlük çerçevesi', 'numaralı gözlük', 'reçeteli gözlük']),
  P('kontakt_lens', 'Kontakt lens', ['optik'], ['lens', 'renkli lens', 'numaralı lens']),
  P('altin_taki', 'Altın bilezik, kolye & küpe', ['kuyumcu'], ['bilezik', 'altın kolye', 'altın küpe', 'çeyrek altın', 'gram altın', 'alyans']),
  P('pirlanta', 'Pırlanta & tektaş yüzük', ['kuyumcu'], ['tektaş', 'pırlanta yüzük', 'elmas']),
  P('akulu_araba', 'Akülü araba & scooter', ['oyuncak', 'bebek'], ['akülü araç', 'çocuk scooterı', 'elektrikli scooter']),
  P('mama_sandalyesi', 'Mama sandalyesi & park yatak', ['bebek'], ['park yatak', 'park beşik', 'yürüteç', 'ana kucağı']),
  P('bebek_arabasi', 'Bebek arabası', ['bebek'], ['puset', 'baston puset', 'travel sistem']),
  P('tavuk_tava', 'Tavada tavuk', ['restoran'], ['ızgara tavuk', 'tavuk ızgara', 'soslu tavuk', 'tavuk tabağı']),
  P('kutu_cikolata', 'Kutu çikolata', ['kafe', 'tatlici', 'hediyelik', 'pastane'], ['hediyelik çikolata', 'dolgulu çikolata', 'madlen çikolata']),
];

// Ayrı ürünü olan sözler eski genel ürünlerden çıkarılır ("tablet" laptopa, "kemer" cüzdana gitmesin)
export const SYN_MOVED = {
  gomlek: ['jean', 'eşofman'], elbise_takim: ['kravat', 'papyon', 'kol düğmesi', 'kemer', 'eşarp', 'şal', 'bere', 'atkı', 'eldiven'],
  ic_camasiri: ['pijama takımı'], mont_ceket: ['hırka', 'kazak', 'sweatshirt', 'hoodie'], klasik_ayakkabi: ['topuklu ayakkabı', 'babet', 'çizme', 'bot'],
  terlik_sandalet: ['bot', 'çizme', 'loafer', 'topuklu ayakkabı'], laptop: ['tablet'], cuzdan: ['kemer'], sirt_cantasi: ['kabin valiz', 'valiz kilidi'],
  buzdolabi: ['çamaşır makinesi', 'bulaşık makinesi', 'kurutma makinesi', 'fırın ocak', 'ankastre'], tost_makinesi: ['airfryer', 'el blenderı', 'mikser', 'doğrayıcı', 'rondo', 'katı meyve sıkacağı'],
  kettle: ['türk kahvesi makinesi', 'filtre kahve makinesi', 'espresso makinesi'], nevresim: ['bornoz'], yastik_yorgan: ['battaniye', 'pike', 'kırlent'],
  masa_sandalye: ['çalışma masası', 'sehpa'], vantilator: ['ufo ısıtıcı', 'fanlı ısıtıcı', 'yağlı radyatör', 'hava nemlendirici'], agda_epilasyon: ['epilatör'],
  altin_gumus: ['çeyrek altın', 'gram altın', 'alyans'], bebek_puset: ['mama sandalyesi'],
};
// Artık daha dar olan ürünlerin adı
export const RENAMED = {
  gomlek: 'Gömlek', elbise_takim: 'Takım elbise & abiye', ic_camasiri: 'İç çamaşırı & atlet', klasik_ayakkabi: 'Klasik ayakkabı & loafer', buzdolabi: 'Buzdolabı',
  tost_makinesi: 'Tost makinesi', kettle: 'Su ısıtıcı (kettle) & çay makinesi', nevresim: 'Nevresim takımı & çarşaf', sirt_cantasi: 'Sırt çantası', vantilator: 'Vantilatör',
};
export const SYN_ADDED = {
  tabak_catal: ['yemek takımı', 'kahvaltı takımı', 'çatal bıçak', 'bıçak seti'], bardak_fincan: ['kahve fincanı', 'çay bardağı', 'kupa'], kutu_oyunu: ['puzzle', 'zeka oyunu'],
  kahve_cekirdek: ['kapsül kahve', 'öğütülmüş kahve'], sirt_cantasi: ['okul çantası'], elbise_takim: ['takım elbise', 'smokin', 'damatlık', 'abiye'],
};
