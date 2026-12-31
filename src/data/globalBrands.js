// Küresel & Türkiye Marka Dizini (220+ ürün markası -> kategori, perakendeci ipucu ve yazım varyantları)
// "Merrel Moab 3 kadın ayakkabı", "Bosch GSR 120 matkap", "La Roche Posay SPF 50" gibi marka+model aramalarını çözer.

const B = (name, cats, syn = [], domain = '', retailers = [], exclusive = false) => ({ name, cats, syn, domain, retailers, exclusive });

export const GLOBAL_BRANDS = [
  // ---- OUTDOOR, AYAKKABI & SPOR MARKALARI ----
  B('Merrell', ['spor', 'ayakkabi', 'avm'], ['merrel', 'merel', 'moab'], 'spor_pet', ['decathlon', 'spx', 'intersport', 'boyner', 'flo', 'kutupayisi']),
  B('Salomon', ['spor', 'ayakkabi', 'avm'], ['saloman', 'speedcross', 'xa pro'], 'spor_pet', ['spx', 'intersport', 'decathlon', 'boyner']),
  B('Columbia', ['spor', 'giyim', 'ayakkabi', 'avm'], ['kolumbia', 'colombia'], 'spor_pet', ['columbia', 'spx', 'boyner', 'intersport']),
  B('The North Face', ['spor', 'giyim', 'ayakkabi', 'avm'], ['north face', 'tnf'], 'spor_pet', ['north face', 'spx', 'boyner']),
  B('Jack Wolfskin', ['spor', 'giyim', 'ayakkabi'], ['wolfskin'], 'spor_pet', ['spx', 'kutupayisi']),
  B('Nike', ['spor', 'ayakkabi', 'giyim', 'avm'], ['nayk', 'air force', 'air max', 'jordan', 'dunk', 'pegasus'], 'spor_pet', ['nike', 'sneaks up', 'superstep', 'barcin', 'intersport', 'boyner']),
  B('Adidas', ['spor', 'ayakkabi', 'giyim', 'avm'], ['adidass', 'stan smith', 'samba', 'gazelle', 'ultraboost', 'superstar'], 'spor_pet', ['adidas', 'sneaks up', 'superstep', 'barcin', 'flo', 'boyner']),
  B('Puma', ['spor', 'ayakkabi', 'giyim', 'avm'], ['pumaa', 'suede', 'palermo'], 'spor_pet', ['puma', 'flo', 'sneaks up', 'boyner']),
  B('New Balance', ['spor', 'ayakkabi', 'avm'], ['newbalance', 'nb 530', 'nb 574', '530', '574', '9060'], 'spor_pet', ['superstep', 'sneaks up', 'boyner']),
  B('Skechers', ['ayakkabi', 'spor', 'avm'], ['skecers', 'skeçırs', 'arch fit'], 'tekstil', ['skechers', 'flo', 'boyner']),
  B('Asics', ['spor', 'ayakkabi'], ['asiks', 'gel kayano', 'nimbus'], 'spor_pet', ['intersport', 'barcin', 'superstep']),
  B('Under Armour', ['spor', 'giyim', 'ayakkabi'], ['underarmour', 'ua'], 'spor_pet', ['under armour', 'boyner', 'intersport']),
  B('Reebok', ['spor', 'ayakkabi'], ['ribok', 'club c'], 'spor_pet', ['flo', 'instreet', 'boyner']),
  B('Converse', ['ayakkabi', 'giyim'], ['konvers', 'chuck taylor', 'all star'], 'tekstil', ['superstep', 'sneaks up', 'boyner']),
  B('Vans', ['ayakkabi', 'spor'], ['old skool', 'sk8 hi'], 'tekstil', ['superstep', 'sneaks up', 'boyner']),
  B('Timberland', ['ayakkabi', 'giyim'], ['tımberland', 'timber'], 'tekstil', ['superstep', 'boyner', 'derimod']),
  B('Crocs', ['ayakkabi', 'giyim'], ['kroks'], 'tekstil', ['superstep', 'boyner', 'flo']),
  B('Birkenstock', ['ayakkabi'], ['birkenstok', 'arizona', 'boston'], 'tekstil', ['superstep', 'boyner']),
  B('Hoka', ['spor', 'ayakkabi'], ['clifton', 'bondi'], 'spor_pet', ['spx', 'intersport']),
  B('Lumberjack', ['ayakkabi', 'spor'], ['lambercek'], 'tekstil', ['flo', 'instreet']),
  B('Kinetix', ['ayakkabi', 'spor'], ['kinetiks'], 'tekstil', ['flo', 'instreet']),
  B('Harley Davidson', ['ayakkabi', 'giyim'], ['harley bot'], 'tekstil', ['flo', 'derimod', 'boyner']),
  B('CAT', ['ayakkabi', 'hirdavat'], ['caterpillar', 'cat bot'], 'tekstil', ['flo', 'boyner']),
  B('Quechua', ['spor'], ['kecua', 'keçua', 'forclaz', 'kalenji', 'kipsta', 'btwin', 'domyos'], 'spor_pet', ['decathlon']),
  B('Stanley', ['spor', 'zuccaciye', 'hediyelik'], ['stenli', 'quencher', 'stanley termos'], 'spor_pet', ['decathlon', 'spx', 'boyner', 'd&r']),
  B('Thermos', ['spor', 'zuccaciye'], ['contigo', 'hydro flask', 'yeti'], 'spor_pet', ['decathlon', 'karaca', 'boyner']),
  B('Shimano', ['bisiklet', 'spor'], ['salcano', 'kron', 'carraro', 'bianchi', 'trek', 'specialized'], 'spor_pet', ['bisiklet', 'decathlon']),

  // ---- ELEKTRONİK, TELEFON & BİLGİSAYAR ----
  B('Apple', ['elektronik', 'telefoncu', 'avm'], ['iphone', 'ipad', 'macbook', 'airpods', 'airtag', 'magsafe', 'apple watch'], 'elektronik', ['troy', 'gurgenc', 'mediamarkt', 'teknosa', 'vatan']),
  B('Samsung', ['elektronik', 'telefoncu', 'beyaz_esya', 'avm'], ['samsng', 'galaxy', 's24', 's25', 'buds', 'smarttag'], 'elektronik', ['samsung', 'mediamarkt', 'teknosa', 'vatan']),
  B('Xiaomi', ['elektronik', 'telefoncu', 'beyaz_esya'], ['redmi', 'poco', 'mi band', 'şayomi', 'sayomi'], 'elektronik', ['mi store', 'mediamarkt', 'teknosa', 'vatan']),
  B('Huawei', ['elektronik', 'telefoncu'], ['huavei', 'freebuds'], 'elektronik', ['mediamarkt', 'teknosa', 'vatan']),
  B('Sony', ['elektronik', 'oyuncak'], ['playstation', 'ps5', 'dualsense', 'wh-1000xm5'], 'elektronik', ['mediamarkt', 'teknosa', 'vatan', 'd&r']),
  B('JBL', ['elektronik', 'telefoncu'], ['jbl flip', 'jbl charge', 'jbl tune', 'jbl go'], 'elektronik', ['mediamarkt', 'teknosa', 'vatan', 'd&r']),
  B('Anker', ['elektronik', 'telefoncu'], ['soundcore', 'spigen', 'ugreen', 'baseus', 'belkin'], 'elektronik', ['mediamarkt', 'teknosa', 'vatan', 'telefoncu']),
  B('Logitech', ['elektronik'], ['loji', 'razer', 'steelseries', 'hyperx', 'corsair', 'asus', 'msi', 'lenovo', 'hp', 'dell', 'acer'], 'elektronik', ['vatan', 'mediamarkt', 'teknosa', 'itopya']),
  B('Nintendo', ['elektronik', 'oyuncak'], ['switch', 'switch 2'], 'elektronik', ['mediamarkt', 'teknosa', 'd&r']),
  B('Xbox', ['elektronik', 'oyuncak'], ['xbox series', 'xbox one', 'gamepass'], 'elektronik', ['mediamarkt', 'teknosa', 'vatan', 'd&r']),
  B('Canon', ['fotograf', 'elektronik'], ['nikon', 'fujifilm', 'instax', 'gopro', 'dji', 'epson'], 'elektronik', ['mediamarkt', 'teknosa', 'vatan', 'fotograf']),
  B('Duracell', ['market', 'elektronik', 'bufe'], ['durasel', 'varta', 'energizer', 'gp pil'], 'elektronik', ['migros', 'bim', 'a101', 'koctas']),

  // ---- BEYAZ EŞYA, KÜÇÜK EV ALETLERİ & MUTFAK ----
  B('Dyson', ['beyaz_esya', 'elektronik', 'avm'], ['dison', 'dayson', 'airwrap', 'v15', 'supersonic'], 'elektronik', ['mediamarkt', 'teknosa', 'boyner']),
  B('Shark', ['beyaz_esya', 'elektronik', 'avm'], ['shark supurge', 'stratos', 'detect pro', 'flexstyle', 'ninja'], 'elektronik', ['mediamarkt', 'teknosa', 'boyner']),
  B('Philips', ['beyaz_esya', 'elektronik', 'kozmetik'], ['filips', 'oneblade', 'sonicare', 'avent', 'airfryer'], 'elektronik', ['mediamarkt', 'teknosa', 'vatan']),
  B('Bosch', ['yapi_market', 'hirdavat', 'beyaz_esya', 'oto_parca'], ['boş', 'gsr', 'gsb', 'bosch silecek', 'bosch matkap'], 'hirdavat', ['koctas', 'bauhaus', 'bosch', 'mediamarkt']),
  B('Arçelik', ['beyaz_esya', 'elektronik'], ['arcelik', 'beko', 'vestel', 'siemens', 'profilo', 'grundig', 'altus'], 'elektronik', ['arcelik', 'beko', 'vestel']),
  B('Tefal', ['zuccaciye', 'beyaz_esya', 'avm'], ['karaca', 'korkmaz', 'emsan', 'schafer', 'zwilling', 'wmf', 'le creuset', 'lava', 'brita', 'fakir', 'arzum', 'braun', 'delonghi', 'nespresso', 'smeg', 'kitchenaid'], 'ev_hediye', ['karaca', 'mediamarkt', 'boyner', 'koctas']),

  // ---- HIRDAVAT, EL ALETLERİ & BOYA ----
  B('Makita', ['hirdavat', 'yapi_market'], ['dewalt', 'milwaukee', 'black decker', 'einhell', 'stanley el aleti', 'izeltas', 'izeltaş', 'knipex', 'wera', 'dremel', 'karcher'], 'hirdavat', ['koctas', 'bauhaus', 'hirdavat']),
  B('WD-40', ['hirdavat', 'yapi_market', 'oto_parca'], ['wd40', 'pattex', 'loctite', 'sista', 'soudal', 'henkel', 'tesa', '3m'], 'hirdavat', ['koctas', 'bauhaus', 'hirdavat']),
  B('Marshall', ['boya', 'yapi_market'], ['filli boya', 'dyo', 'polisan', 'jotun', 'permokit', 'rich akrilik', 'cadence'], 'hirdavat', ['koctas', 'bauhaus', 'boya']),
  B('Kale Kilit', ['anahtarci', 'hirdavat', 'yapi_market'], ['yale', 'mul-t-lock', 'viko', 'schneider', 'legrand', 'osram', 'cata'], 'hirdavat', ['koctas', 'bauhaus', 'elektrik', 'anahtarci']),

  // ---- OTOMOTİV MARKALARI ----
  B('Castrol', ['oto_parca', 'akaryakit', 'oto_servis'], ['kastrol', 'edge', 'magnatec', 'motul', 'mobil 1', 'shell helix', 'liqui moly', 'total quartz', 'elf'], 'otomotiv', ['oto_parca', 'akaryakit']),
  B('Michelin', ['oto_servis', 'oto_parca'], ['mişlen', 'bridgestone', 'goodyear', 'continental', 'pirelli', 'lassa', 'petlas', 'hankook', 'nokian'], 'otomotiv', ['oto_servis', 'oto_parca']),
  B('Mutlu Akü', ['oto_parca', 'oto_servis'], ['varta aku', 'inci aku', 'yigit aku', 'brembo', 'trw', 'valeo', 'mann filter', 'ngk', 'osram h7'], 'otomotiv', ['oto_parca', 'oto_servis']),

  // ---- KOZMETİK, CİLT BAKIMI & ECZANE MARKALARI ----
  B('La Roche-Posay', ['eczane', 'kozmetik'], ['la roche', 'laroche', 'anthelios', 'cicaplast', 'effaclar'], 'kozmetik', ['eczane', 'rossmann', 'watsons']),
  B('CeraVe', ['eczane', 'kozmetik'], ['serave', 'cerave'], 'kozmetik', ['eczane', 'rossmann', 'watsons', 'gratis']),
  B('Bioderma', ['eczane', 'kozmetik'], ['sensibio', 'avene', 'vichy', 'eucerin', 'uriage', 'mustela', 'bepanthol', 'sudocrem', 'solgar', 'ocean', 'venatura', 'pharmaton', 'supradyn'], 'kozmetik', ['eczane']),
  B('Nivea', ['kozmetik', 'market', 'eczane'], ['niveya', 'rexona', 'dove', 'axe', 'old spice', 'garnier', 'loreal', 'l oreal', 'maybelline', 'flormar', 'golden rose', 'pastel', 'nyx', 'mac', 'sephora', 'the ordinary', 'cosrx', 'beauty of joseon', 'batiste', 'pantene', 'head shoulders', 'elidor', 'elseve', 'gliss', 'gillette', 'colgate', 'sensodyne', 'oral-b'], 'kozmetik', ['rossmann', 'gratis', 'watsons', 'migros']),

  // ---- ANNE-BEBEK, PET, OYUNCAK, KIRTASİYE & GİYİM ----
  B('Prima', ['market', 'eczane', 'bebek'], ['pampers', 'sleepy', 'molfix', 'aptamil', 'sma', 'hipp', 'hero baby', 'chicco', 'lansinoh', 'wee baby'], 'saglik_bebek', ['ebebek', 'migros', 'eczane', 'rossmann']),
  B('Royal Canin', ['petshop', 'market'], ['proplan', 'pro plan', 'hills', 'acana', 'orijen', 'whiskas', 'felix', 'purina', 'nd mama', 'reflex', 'ever clean'], 'spor_pet', ['petshop', 'migros']),
  B('Lego', ['oyuncak', 'kitapci', 'hediyelik'], ['technic', 'barbie', 'hot wheels', 'hotwheels', 'play-doh', 'playdoh', 'nerf', 'fisher price', 'funko pop', 'hasbro', 'mattel', 'ravensburger'], 'ev_hediye', ['toyzz shop', 'armagan', 'd&r']),
  B('Faber-Castell', ['kirtasiye', 'kitapci'], ['faber', 'rotring', 'stabilo', 'bic', 'parker', 'lamy', 'moleskine', 'leuchtturm', 'sharpie', 'posca', 'winsor newton', 'canson', 'tombow'], 'kirtasiye', ['kirtasiye', 'd&r', 'nezih']),
  B('Ray-Ban', ['optik', 'hediyelik'], ['rayban', 'oakley', 'persol', 'vogue gozluk', 'acuvue', 'air optix', 'renu', 'opti-free'], 'saglik_bebek', ['optik', 'atasun']),
  B('Casio', ['kuyumcu', 'elektronik'], ['g-shock', 'casioak', 'edifice', 'swatch', 'fossil', 'pandora', 'swarovski'], 'ev_hediye', ['saat&saat', 'kuyumcu', 'boyner']),
  B('Seiko', ['kuyumcu', 'avm'], ['seiko 5', 'presage', 'prospex'], 'ev_hediye', ['saat&saat', 'kuyumcu', 'boyner']),
  B('Citizen', ['kuyumcu', 'avm'], ['tsuyosa', 'promaster', 'eco-drive'], 'ev_hediye', ['saat&saat', 'kuyumcu', 'boyner']),
  B('Tissot', ['kuyumcu', 'avm'], ['tissot prx', 'orient', 'bambino', 'kamasu', 'hamilton', 'longines'], 'ev_hediye', ['saat&saat', 'kuyumcu', 'boyner']),
  B('Garmin', ['kuyumcu', 'elektronik', 'spor'], ['forerunner', 'fenix'], 'spor_pet', ['mediamarkt', 'teknosa', 'kuyumcu']),
  B('Dost', ['market'], ['aknaz', 'lecola', 'buono', 'jenny willy'], 'gida', ['bim'], true),
  B('Birşah', ['market'], ['birsah', 'ahir', 'tarabya', 'cokca', 'soffio'], 'gida', ['a101'], true),
  B('Mis', ['market'], ['piyale', 'anadolu mutfagi', 'mintax'], 'gida', ['sok'], true),
  B('Harras', ['market'], ['actisoft'], 'gida', ['file'], true),
  B('Isana', ['kozmetik'], ['domol', 'alterra', 'rival de loop', 'advent calendar'], 'kozmetik', ['rossmann'], true),
  B('Beaulis', ['kozmetik'], ['benri', 'bee beauty', 'eklips'], 'kozmetik', ['gratis'], true),
  B('IKEA', ['mobilya'], ['billy', 'kallax', 'malm', 'markus', 'frakta', 'istad', 'blahaj'], 'ev_hediye', ['ikea'], true),
  B('Aygaz', ['akaryakit', 'hirdavat'], ['ipragaz', 'milangaz', 'mutfak tupu', 'piknik tupu'], 'otomotiv', ['akaryakit', 'aygaz']),
  B('Erikli', ['market', 'bufe'], ['saka su', 'hamidiye su', 'damacana'], 'gida', ['migros', 'market', 'bufe']),
  B('Fender', ['muzik'], ['yamaha', 'gibson', 'ibanez', 'ernie ball', 'daddario', 'elixir', 'roland', 'korg', 'shure'], 'spor_pet', ['muzik']),
  B('Zara', ['giyim', 'avm'], ['mango', 'h&m', 'bershka', 'pull bear', 'stradivarius', 'massimo dutti', 'levis', 'levi s', 'mavi', 'lc waikiki', 'defacto', 'koton', 'calvin klein', 'tommy hilfiger', 'lacoste', 'ralph lauren', 'uniqlo', 'penti'], 'tekstil', ['giyim', 'avm', 'boyner']),
];

export const GENDER_ATTRS = new Set([
  'kadin', 'bayan', 'women', 'woman', 'female', 'ladies',
  'erkek', 'bay', 'men', 'man', 'male',
  'cocuk', 'kids', 'kid', 'bebek', 'baby', 'unisex', 'genc', 'junior',
]);

export const COLOR_SIZE_ATTRS = new Set([
  'siyah', 'beyaz', 'kirmizi', 'mavi', 'yesil', 'sari', 'gri', 'lacivert', 'pembe', 'mor', 'kahverengi', 'bej', 'haki', 'turuncu',
  'black', 'white', 'red', 'blue', 'green', 'grey', 'gray', 'navy', 'pink', 'brown', 'beige',
  'xs', 'xl', 'xxl', 'mini', 'midi', 'maxi', 'buyuk', 'kucuk', 'orta', 'ince', 'kalin', 'su gecirmez', 'waterproof', 'goretex',
]);
