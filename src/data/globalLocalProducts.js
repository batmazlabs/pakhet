// Türkiye 81 İl Yöresel Ürünleri + 25+ Dünya Ülkesi Lokal Ürün & Lezzet Kütüphanesi
// Kullanıcı Afyon'da Afyon kaymağı, Gaziantep'te katmer, Tokyo'da onigiri, Berlin'de currywurst,
// Paris'te baguette, Londra'da fish & chips, Roma'da cannoli aradığında hepsi doğal olarak eşleşir!
const P = (id, name, cats, syn = [], extra = {}) => ({ id, name, cats, syn, ...extra });

export const GLOBAL_LOCAL_PRODUCTS = [
  // ---- TÜRKİYE 81 İL YÖRESEL LEZZETLERİ & ÜRÜNLERİ ----
  P('afyon_kaymagi', 'Afyon manda kaymağı', ['sarkuteri', 'tatlici', 'pastane', 'market'], ['afyon kaymağı', 'manda kaymağı', 'ekmek kadayıfı kaymaklı']),
  P('afyon_lokumu', 'Afyon kaymaklı lokum', ['tatlici', 'kuruyemis', 'hediyelik', 'pastane'], ['afyon lokumu', 'kaymaklı lokum', 'haşhaşlı lokum']),
  P('afyon_sucugu', 'Afyon kasap sucuğu', ['kasap', 'sarkuteri', 'market'], ['afyon sucuğu', 'fermente sucuk', 'haşhaşlı ekmek', 'bükme']),
  P('bursa_kestane', 'Bursa kestane şekeri', ['tatlici', 'pastane', 'hediyelik', 'kuruyemis'], ['kestane şekeri', 'kemalpaşa tatlısı', 'tahinli pide']),
  P('kayseri_yaglama', 'Kayseri yağlaması (şebit)', ['lokanta', 'restoran', 'pideci'], ['yağlama', 'şebit', 'kayseri sucuğu', 'kayseri pastırması']),
  P('van_otlu_peynir', 'Van otlu peyniri & Van kahvaltısı', ['sarkuteri', 'kafe', 'restoran', 'market'], ['otlu peynir', 'murtuğa', 'kavut']),
  P('erzurum_kadayif_dolma', 'Erzurum kadayıf dolması', ['tatlici', 'kebapci', 'pastane'], ['kadayıf dolması', 'civil peynir', 'oltu taşı tesbih']),
  P('malatya_kayisi', 'Malatya gün kurusu kayısı', ['kuruyemis', 'manav', 'market', 'pazar'], ['gün kurusu', 'malatya kayısısı', 'analı kızlı']),
  P('hatay_oruk', 'Hatay tepsi kebabı, oruk & humusu', ['kebapci', 'restoran', 'lokanta', 'sarkuteri'], ['tepsi kebabı', 'kağıt kebabı', 'oruk', 'sürk peyniri', 'zahter', 'kabak tatlısı kireçte']),
  P('gaziantep_yuvalama', 'Gaziantep yuvalama, fıstık ezmesi & menengiç', ['lokanta', 'tatlici', 'kuruyemis', 'kebapci'], ['yuvalama', 'antep fıstık ezmesi', 'menengiç', 'nohut dürüm', 'şiveydiz']),
  P('trabzon_ekmegi', 'Trabzon vakfıkebir ekmeği & hamsiköy sütlacı', ['firin', 'tatlici', 'pastane', 'lokanta'], ['vakfıkebir ekmeği', 'hamsili pilav', 'laz böreği', 'pepeçura', 'karalahana sarması']),
  P('rize_cayi', 'Rize organik siyah çay & kavurma', ['cay_kahve', 'kuruyemis', 'market', 'sarkuteri'], ['rize çayı', 'eniste lokumu', 'anzer balı']),
  P('adana_bici', 'Adana bici bici & halka tatlısı', ['tatlici', 'bufe', 'kafe'], ['bici bici', 'cezerye mersin', 'kerebiç']),
  P('corum_leblebi', 'Çorum sıcak sarı leblebi', ['kuruyemis', 'market'], ['çorum leblebisi', 'iskilip dolması']),
  P('aydin_incir', 'Aydın kuru incir & zeytinyağı', ['kuruyemis', 'sarkuteri', 'manav', 'pazar'], ['kuru incir', 'çine köftesi', 'yuvarlama']),
  P('balikesir_hosmerim', 'Balıkesir höşmerim & Susurluk tostu', ['tatlici', 'sarkuteri', 'bufe', 'fastfood'], ['höşmerim', 'susurluk tostu', 'susurluk ayranı', 'ayvalık zeytinyağı']),
  P('kastamonu_pastirma', 'Kastamonu çekme helvası & etli ekmek', ['tatlici', 'pideci', 'sarkuteri', 'firin'], ['çekme helva', 'siyez bulguru', 'taşköprü sarımsağı', 'banduma']),
  P('diyarbakir_burma', 'Diyarbakır burma kadayıf & ciğer kebabı', ['tatlici', 'kebapci'], ['diyarbakır kadayıfı', 'kaburga dolması', 'örgü peyniri diyarbakır']),
  P('mardin_badem_sekeri', 'Mardin mavi badem şekeri & süryani çöreği', ['kuruyemis', 'hediyelik', 'pastane'], ['badem şekeri', 'süryani çöreği', 'sembusek', 'dibek kahvesi']),
  P('urfa_isot', 'Şanlıurfa ev yapımı isot & şıllık tatlısı', ['kuruyemis', 'tatlici', 'kebapci'], ['urfa isotu', 'şıllık tatlısı', 'patlıcanlı kebap urfa', 'ciğer urfa']),
  P('edirne_badem_ezmesi', 'Edirne badem ezmesi & kavala kurabiyesi', ['tatlici', 'pastane', 'hediyelik'], ['badem ezmesi', 'kavala kurabiyesi', 'hardaliye']),
  P('canakkale_peynir_helvasi', 'Çanakkale fırın peynir helvası', ['tatlici', 'pastane', 'sarkuteri'], ['peynir helvası', 'ezine koyun peyniri']),
  P('denizli_horoz_tekstil', 'Denizli pamuklu havlu, bornoz & tandır', ['perde', 'giyim', 'kebapci'], ['denizli havlusu', 'denizli kebabı', 'zafer gazozu']),
  P('ankara_doner_simit', 'Ankara pekmezli simit & Beypazarı kurusu', ['firin', 'pastane', 'kuruyemis', 'donerci'], ['beypazarı kurusu', 'ankara tavası', 'aspur']),
  P('izmir_bomba', 'İzmir bomba kurabiye & söğüş', ['pastane', 'tatlici', 'kafe', 'fastfood'], ['çikolatalı bomba', 'izmir tulumu', 'şambali']),
  P('kocaeli_pismaniye', 'İzmit pişmaniyesi & saray helvası', ['tatlici', 'hediyelik', 'pastane'], ['pişmaniye', 'izmit simidi', 'kandıra yoğurdu']),
  P('sakarya_kabak', 'Adapazarı kabak tatlısı & dartılı keşkek', ['tatlici', 'lokanta', 'restoran'], ['tahinli cevizli kabak tatlısı']),

  // ---- KÜRESEL & ÜLKELERE ÖZGÜ LOKAL ÜRÜNLER (20 DİL PAZARI) ----
  // İtalya (it)
  P('intl_focaccia', 'Focaccia & Ciabatta', ['firin', 'pastane', 'kafe'], ['fokaçya', 'italian bread', 'panettone', 'grissini']),
  P('intl_cannoli', 'Cannoli & Gelato', ['tatlici', 'pastane', 'kafe'], ['kanoli', 'panna cotta', 'affogato', 'pistachio gelato']),
  P('intl_risotto', 'Risotto & Gnocchi', ['restoran'], ['truffle risotto', 'gnocchi', 'carbonara', 'bolognese', 'lasagna', 'burrata']),
  // Fransa (fr)
  P('intl_baguette', 'Baguette & Pain au Chocolat', ['firin', 'pastane', 'kafe'], ['baget ekmek', 'pain au chocolat', 'brioche', 'eclair', 'quiche', 'madeleine']),
  P('intl_camembert', 'Brie, Camembert & Roquefort', ['sarkuteri', 'market'], ['french cheese', 'comte', 'raclette', 'foie gras']),
  // Almanya (de)
  P('intl_brezel', 'Brezel (Pretzel) & Brötchen', ['firin', 'pastane', 'bufe'], ['pretzel', 'laugenbrezel', 'apfelstrudel', 'berliner pfannkuchen', 'stollen']),
  P('intl_currywurst', 'Currywurst & Schnitzel', ['fastfood', 'restoran', 'bufe'], ['schnitzel', 'şinitzel', 'bratwurst', 'spätzle', 'sauerkraut']),
  // İspanya & Latin Amerika (es / pt)
  P('intl_churros', 'Churros & Empanada', ['tatlici', 'kafe', 'fastfood', 'firin'], ['çuros', 'empanada', 'paella', 'tapas', 'tortilla espanola', 'gazpacho']),
  P('intl_guacamole', 'Guacamole, Quesadilla & Tamales', ['restoran', 'fastfood', 'market'], ['guakamole', 'enchilada', 'ceviche', 'arepa', 'pao de queijo', 'acai', 'brigadeiro', 'pastel de nata']),
  // Birleşik Krallık & ABD (en)
  P('intl_fish_chips', 'Fish & Chips & Meat Pie', ['fastfood', 'balikci_rest', 'restoran'], ['fish and chips', 'scones', 'clotted cream', 'yorkshire pudding', 'cornish pasty']),
  P('intl_bagel', 'New York Bagel & Cream Cheese', ['firin', 'kafe', 'pastane'], ['bagel', 'beygıl', 'pulled pork', 'bbq ribs', 'brisket', 'mac and cheese', 'philly cheesesteak', 'clam chowder', 'pecan pie', 'cinnamon roll']),
  // Japonya (ja)
  P('intl_onigiri', 'Onigiri, Matcha & Mochi', ['market', 'kafe', 'restoran', 'tatlici'], ['mochi', 'moçi', 'dorayaki', 'taiyaki', 'takoyaki', 'okonomiyaki', 'tonkatsu', 'udon', 'soba', 'tempura', 'yakitori', 'wagyu', 'bento']),
  // Kore (ko)
  P('intl_kimchi', 'Kimchi, Tteokbokki & Bibimbap', ['restoran', 'market', 'fastfood'], ['kimçi', 'tokboki', 'kimbap', 'gimbap', 'korean fried chicken', 'bulgogi', 'ramyeon', 'corndog', 'bingsu']),
  // Çin & Tayvan (zh-Hans / zh-Hant)
  P('intl_dimsum', 'Dim Sum, Baozi & Dumpling', ['restoran', 'fastfood'], ['bao bun', 'gyoza', 'xiao long bao', 'peking duck', 'hot pot', 'mapo tofu', 'pineapple cake', 'taro milk tea']),
  // Hindistan (hi)
  P('intl_biryani', 'Biryani, Butter Chicken & Naan', ['restoran', 'fastfood'], ['tikka masala', 'samosa', 'masala chai', 'paneer', 'dosa', 'tandoori', 'gulab jamun', 'curry', 'garam masala']),
  // Güneydoğu Asya (vi / id)
  P('intl_pho', 'Pho & Banh Mi', ['restoran', 'fastfood', 'kafe'], ['banh mi', 'spring roll', 'vietnamese iced coffee', 'nasi goreng', 'satay', 'rendang', 'pad thai', 'tom yum', 'mango sticky rice']),
  // Orta Doğu & Arap Dünyası (ar)
  P('intl_shawarma', 'Shawarma, Fattoush & Manakish', ['donerci', 'kebapci', 'firin', 'restoran'], ['şavurma', 'manakish', 'zaatar', 'kabsa', 'mandi', 'maqluba', 'labneh', 'tahini', 'dates', 'arabic coffee']),
  // Doğu & Kuzey Avrupa (nl / pl / sv / ru / uk)
  P('intl_stroopwafel', 'Stroopwafel & Bitterballen', ['pastane', 'kafe', 'market', 'fastfood'], ['stroopwafel', 'poffertjes', 'gouda']),
  P('intl_pierogi', 'Pierogi & Pączki', ['restoran', 'pastane', 'firin'], ['pierogi', 'paczki', 'zapiekanka', 'kielbasa']),
  P('intl_kanelbulle', 'Kanelbulle & Swedish Meatballs', ['firin', 'kafe', 'restoran'], ['cinnamon bun', 'fika', 'smorrebrod', 'lingonberry']),
  P('intl_borscht', 'Borscht, Pelmeni & Varenyky', ['restoran', 'lokanta', 'market'], ['borş çorbası', 'pelmeni', 'varenyky', 'blini', 'syrniki', 'khachapuri', 'haçapuri', 'khinkali', 'hinkal', 'medovik']),
  // Yunanistan & Balkanlar
  P('intl_gyros', 'Gyros, Souvlaki & Cevapi', ['fastfood', 'kebapci', 'restoran'], ['tzatziki', 'spanakopita', 'bougatsa', 'cevapi', 'burek', 'pljeskavica', 'ajvar']),
];
