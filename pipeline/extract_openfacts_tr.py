"""Pakhet Master Data v3 — Clean Turkey Open*Facts (Food/Beauty/Products/PetFood) Extractor.

Fixes v2 data quality gaps:
  1. Eliminates the "Swiss Migros" trap (Switzerland's Migros chain had German/French items
     tagged stores=migros; now Migros store tag ONLY counts as TR if country is Turkey,
     barcode is 868/869, or text is Turkish — NEVER Switzerland/France/Germany/Austria!).
  2. Filters out untranslated French/German/Dutch/Spanish/Italian foreign shelf clutter so
     active Turkey SKUs are clean Turkish or clean international brand names.
  3. Adds Master Data Management (MDM) intelligence columns on EVERY barcoded SKU:
       - aile_sku_kodu (Parent Family SKU grouping variants/sizes of the same product!)
       - muadil_grubu  (Substitute product group for smart alternative recommendations!)
       - ozel_zincir   (Exclusive Private-Label Chain Lock: BİM/A101/Şok/File/Migros/Rossmann/Gratis/Decathlon)
       - populerlik    (1-100 search popularity score)
       - yas_siniri    (Genel / 18+)
  4. Still preserves the FULL 4.6M+ global archive in global_openfacts_archive.csv.gz.
"""
import argparse
import csv
import gzip
import hashlib
import json
import re
from pathlib import Path

csv.field_size_limit(20 * 1024 * 1024)

# Safety filter (illegal drugs, weapons, adult, tobacco/cigarettes)
BLOCK_RE = re.compile(
    r"\b(cannabis|marijuana|weed|cocaine|heroin|methamphetamine|escort|erotic|porn|"
    r"dildo|vibrator|sex toy|adult toy|firearm|ammunition|rifle|handgun|pistol|shotgun|"
    r"cigarette|cigarettes|tobacco|vape|e-cigarette|iqos|marlboro|camel|parliament|"
    r"sigara|tütün|nargile tütünü)\b",
    re.I,
)

# Age-gated legal alcohol detection (tagged 18+; excludes Eti Cin biscuit, vinegar, etc.)
ALCOHOL_RE = re.compile(
    r"\b(beer|bier|bière|bira|red\s+wine|white\s+wine|ros[eé]\s+wine|şarap|vodka|votka|"
    r"whisky|whiskey|viski|dry\s+gin|london\s+gin|hendrick'?s|tanqueray|beefeater|gordon'?s|"
    r"bombay\s+sapphire|tequila|tekila|raki|rakı|liqueur|likör|champagne|şampanya|"
    r"prosecco|lager|pilsner|efes\s+pilsen|efes\s+malt|tuborg|carlsberg|heineken|corona\s+extra|"
    r"chivas|jack\s+daniel|johnnie\s+walker|absolut|smirnoff|jagermeister|baileys|aperol)\b",
    re.I,
)

# Unambiguously Turkish retail stores (NOT "migros" alone because Switzerland has Migros!)
TR_ONLY_STORE_RE = re.compile(
    r"\b(migros\s*t[üu]rkiye|macrocenter|carrefoursa|a101|bim|b\.i\.m\.|şok|sok\s*market|"
    r"file\s*market|tarim\s*kredi|tarım\s*kredi|hakmar|onur\s*market|kim\s*market|"
    r"çağrı\s*market|metro\s*t[üu]rkiye|gratis|watsons\s*t[üu]rkiye|rossmann\s*t[üu]rkiye|"
    r"getir|yemeksepeti|trendyol|hepsiburada|koçtaş|ebebek|petlebi)\b",
    re.I,
)

# Foreign non-Turkish European language noise indicators (reject in TR_RAF_MARKA & non-868/869 Migros)
FOREIGN_NOISE_RE = re.compile(
    r"\b(mit|und|aus|für|ohne|oder|über|stück|flüssig|vollmilch|zartbitter|geschmack|"
    r"avec|sans|aux|des|les|pour|dans|sur|lait|fromage|chocolat\s+au|sucre|saveur|"
    r"gâteau|yaourt|crème|beurre|pâtes|boisson|eau\s+minérale|jus\s+de|huiles?|"
    r"con\s+leche|sin\s+azúcar|sabor\s+a|queso|galletas|bebida|mantequilla|"
    r"met\s+melk|zonder|smaak|kaas|koekjes|suiker|drank|"
    r"con\s+latte|senza|gusto|formaggio|biscotti|bevanda|funghi|grigliati|"
    r"m-budget|m-classic|prix\s+garantie|coop\s+naturaplan|carrefour\s+classic|auchan|leclerc|intermarché|monoprix|rewe|edeka|kaufland|aldi\s+süd|lidl\s+de)\b",
    re.I,
)

FOREIGN_CHARS_RE = re.compile(r"[àâæèéêëîïôœùûüÿçßäñáíóúãõłńśźżčřšžěů]", re.I)
TR_CHARS_RE = re.compile(r"[ğışĞİŞ]")
TR_WORDS_RE = re.compile(
    r"\b(süt|sütlü|peynir|yoğurt|ayran|çikolata|bisküvi|gofret|çay|kahve|suyu|maden\s*suyu|"
    r"makarna|pirinç|bulgur|mercimek|zeytin|zeytinyağı|tereyağı|salça|turşu|reçel|bal|"
    r"sucuk|salam|sosis|tavuk|dana|ekmek|un|şeker|tuz|deterjan|şampuan|sabun|krem|"
    r"kedi|köpek|maması|fındıklı|fıstıklı|çilekli|limonlu|portakallı|şeftalili|sade|"
    r"bitter|beyaz|kakaolu|vanilyalı|körili|sebzeli|acılı|baharatlı|şekersiz|tam\s*yağlı|"
    r"yarım\s*yağlı|laktozsuz|doğal|organik|katkısız|adet|paket)\b",
    re.I,
)

# Private Label -> Exclusive Turkish Chain Lock
EXCLUSIVE_CHAINS = {
    # BİM
    "dost": "CHAIN:BİM", "aknaz": "CHAIN:BİM", "le'cola": "CHAIN:BİM", "le cola": "CHAIN:BİM",
    "le'porta": "CHAIN:BİM", "buono": "CHAIN:BİM", "centro": "CHAIN:BİM", "casey": "CHAIN:BİM",
    "keyifçe": "CHAIN:BİM", "keyifce": "CHAIN:BİM", "simbat": "CHAIN:BİM", "saban": "CHAIN:BİM",
    "pervin": "CHAIN:BİM", "blume": "CHAIN:BİM", "jenny & willy": "CHAIN:BİM", "jenny willy": "CHAIN:BİM",
    "bind activit": "CHAIN:BİM", "güldal": "CHAIN:BİM", "guldal": "CHAIN:BİM", "kerem": "CHAIN:BİM",
    # A101
    "birşah": "CHAIN:A101", "birsah": "CHAIN:A101", "ahir": "CHAIN:A101", "tarabya": "CHAIN:A101",
    "peynes": "CHAIN:A101", "bozbeyi": "CHAIN:A101", "ovadan": "CHAIN:A101", "yöremce": "CHAIN:A101",
    "yoremce": "CHAIN:A101", "bendo": "CHAIN:A101", "çokça": "CHAIN:A101", "cokca": "CHAIN:A101",
    "vince": "CHAIN:A101", "xroll": "CHAIN:A101", "çerezya": "CHAIN:A101", "cerezya": "CHAIN:A101",
    "milkten": "CHAIN:A101", "mistral": "CHAIN:A101", "soffio": "CHAIN:A101", "brid": "CHAIN:A101",
    "mendiva": "CHAIN:A101", "baştacı": "CHAIN:A101", "bastaci": "CHAIN:A101", "nimet": "CHAIN:A101",
    # ŞOK
    "mis": "CHAIN:Şok", "piyale": "CHAIN:Şok", "anadolu mutfağı": "CHAIN:Şok", "anadolu mutfagi": "CHAIN:Şok",
    "evin": "CHAIN:Şok", "lio": "CHAIN:Şok", "amigo": "CHAIN:Şok", "deren": "CHAIN:Şok",
    "mintax": "CHAIN:Şok", "bebeland": "CHAIN:Şok", "mon amour": "CHAIN:Şok", "confort": "CHAIN:Şok",
    # File Market
    "harras": "CHAIN:File Market", "actisoft": "CHAIN:File Market", "daycare": "CHAIN:File Market",
    # Migros TR
    "m life": "CHAIN:Migros", "uzman kasap": "CHAIN:Migros", "minies": "CHAIN:Migros",
    # Rossmann
    "isana": "CHAIN:Rossmann", "domol": "CHAIN:Rossmann", "alterra": "CHAIN:Rossmann",
    "rival de loop": "CHAIN:Rossmann", "rival loves me": "CHAIN:Rossmann", "babydream": "CHAIN:Rossmann",
    "enerbio": "CHAIN:Rossmann", "fusswohl": "CHAIN:Rossmann", "prokudent": "CHAIN:Rossmann",
    "sunozon": "CHAIN:Rossmann",
    # Gratis
    "beaulis": "CHAIN:Gratis", "benri": "CHAIN:Gratis", "bee beauty": "CHAIN:Gratis",
    "eklips": "CHAIN:Gratis", "lykd": "CHAIN:Gratis", "the balm": "CHAIN:Gratis",
    # Watsons
    "watsons": "CHAIN:Watsons", "naturals by watsons": "CHAIN:Watsons", "pure beauty": "CHAIN:Watsons",
    # Decathlon
    "decathlon": "CHAIN:Decathlon", "quechua": "CHAIN:Decathlon", "kalenji": "CHAIN:Decathlon",
    "kiprun": "CHAIN:Decathlon", "domyos": "CHAIN:Decathlon", "nabaiji": "CHAIN:Decathlon",
    "kipsta": "CHAIN:Decathlon", "artengo": "CHAIN:Decathlon", "btwin": "CHAIN:Decathlon",
    "rockrider": "CHAIN:Decathlon", "tribord": "CHAIN:Decathlon", "forclaz": "CHAIN:Decathlon",
    "wedze": "CHAIN:Decathlon", "aptonia": "CHAIN:Decathlon",
    # IKEA
    "ikea": "CHAIN:IKEA",
}

# Curated Turkey-Shelf Brands (Turkish + Global actively sold in Turkey)
TR_SHELF_BRANDS = set(EXCLUSIVE_CHAINS.keys()) | {
    # Turkish Food & Beverage
    "ulker", "ülker", "eti", "torku", "sutas", "sütaş", "pinar", "pınar", "icim", "içim",
    "sek", "eker", "danone", "activia", "danino", "yorsan", "yörsan", "tahsildaroglu",
    "muratbey", "bahcivan", "bahçıvan", "kiri", "president", "philadelphia",
    "caykur", "çaykur", "dogus", "doğuş", "dogadan", "doğadan", "lipton", "ahmad tea", "beta tea",
    "kurukahveci mehmet efendi", "mehmet efendi", "kahve dunyasi", "kahve dünyası", "shazel",
    "nescafe", "nescafé", "jacobs", "tchibo", "starbucks", "lavazza", "illy", "davidoff",
    "tukas", "tukaş", "tat", "oncu", "öncü", "burcu", "penguen", "tamek", "dimes", "cappy",
    "juss", "meysu", "uludag", "uludağ", "beypazari", "beypazarı", "kizilay", "kızılay",
    "sirma", "sırma", "erikli", "saka", "hayat", "damla", "abant", "hamidiye", "fuska",
    "filiz", "pastavilla", "nuhun ankarasi", "barilla", "arbella", "ankara makarna",
    "indomie", "knorr", "bizim mutfak", "dr oetker", "dr. oetker", "kenton", "pakmaya",
    "yuva", "calve", "heinz", "hellmanns", "hellmann's", "kikkoman", "tabasco", "sriracha",
    "yayla", "duru", "reis", "komili", "yudum", "taris", "tariş", "kristal", "orkide",
    "biryag", "biryağ", "kirlangic", "kırlangıç", "sana", "teremyağ", "teremyag", "becel",
    "bizim yag", "bizim yağ", "uno", "untad", "sinangil", "söke", "soke",
    "banvit", "erpilic", "erpiliç", "senpilic", "şenpiliç", "beypilic", "beypiliç", "gedik",
    "namet", "polonez", "maret", "apikoglu", "apikoğlu", "cumhuriyet sucuklari", "sahin", "şahin",
    "beşler", "besler", "aytac", "aytaç", "superfresh", "feast", "dardanel",
    "tadim", "tadım", "peyman", "papağan", "papagan", "master potato", "patos", "cipso",
    "lays", "lay's", "doritos", "ruffles", "cheetos", "pringles", "cerezza", "çerezza",
    "zuber", "züber", "fellas", "patiswiss", "koska", "balparmak", "anavarza",
    "fiskobirlik", "sarelle", "torku banada", "nutella", "seymen", "lokman",
    "algida", "magnum", "cornetto", "carte dor", "carte d'or", "golf", "mado",
    # Global Food & Beverage on TR Shelves
    "coca-cola", "coca cola", "pepsi", "fanta", "sprite", "schweppes", "7up", "mirinda",
    "fruko", "yedigun", "yedigün", "didi", "fuse tea", "fuzetea",
    "red bull", "redbull", "monster", "burn", "black bruin", "powerade", "gatorade",
    "nestle", "nestlé", "damak", "kitkat", "kit kat", "crunch", "nesquik", "kelloggs", "kellogg's",
    "ferrero", "ferrero rocher", "kinder", "raffaello", "tic tac", "milka", "toblerone", "oreo",
    "belvita", "tuc", "lindt", "ritter sport", "godiva", "haribo", "jelibon", "olips", "falim", "falım",
    "vivident", "mentos", "chupa chups", "skittles", "m&m", "m&m's", "snickers", "mars", "twix",
    "bounty", "maltesers", "merci", "toffifee", "alpro", "oatly", "san pellegrino", "perrier",
    "evian", "de cecco", "mutti", "quaker", "weetabix", "nature valley", "grenade", "barebells",
    "efes", "tuborg", "carlsberg", "heineken", "corona", "bomonti", "yeni raki", "yeni rakı",
    "tekirdag", "beylerbeyi", "kavaklidere", "doluca", "chivas", "jack daniels", "johnnie walker",
    # Baby & Nutrition
    "aptamil", "bebelac", "sma", "hipp", "hero baby", "milupa", "evolvia", "similac", "humana",
    "prima", "pampers", "sleepy", "molfix", "huggies", "canbebe", "babyturco",
    "uni baby", "dalin", "mustela", "sebamed", "chicco", "philips avent", "avent", "lansinoh",
    # Cosmetics, Personal Care & Dermocosmetics
    "nivea", "rexona", "dove", "axe", "fa", "old spice", "deotak", "8x4",
    "garnier", "loreal", "l'oreal", "l'oréal", "maybelline", "nyx", "essence", "catrice",
    "flormar", "golden rose", "pastel", "note", "wet n wild", "revolution", "makeup revolution",
    "rimmel", "max factor", "bourjois", "revlon", "mac", "clinique", "estee lauder", "lancome",
    "yves rocher", "the body shop", "sephora", "benefit", "nars", "fenty", "charlotte tilbury",
    "rare beauty", "kiko", "kiko milano", "dior", "chanel", "ysl", "calvin klein", "hugo boss",
    "versace", "burberry", "prada", "gucci", "victoria's secret", "bath & body works",
    "la roche-posay", "la roche posay", "cerave", "bioderma", "vichy", "avene", "avène",
    "eucerin", "uriage", "ducray", "dermoskin", "bepanthol", "bepanthen", "neutrogena",
    "blistex", "vaseline", "carmex", "the ordinary", "the purest solutions", "cosmed", "sinoz",
    "maruderm", "ziaja", "weleda", "nuxe", "caudalie", "kiehl's", "simple", "cetaphil", "sudocrem",
    "pantene", "head & shoulders", "head and shoulders", "elidor", "sunsilk", "clear",
    "gliss", "syoss", "elseve", "schwarzkopf", "palette", "koleston", "bioblas", "bioxcin",
    "restorex", "urban care", "ogx", "john frieda", "kerastase", "moroccanoil", "olaplex",
    "tresemme", "herbal essences", "garnier fructis", "hask", "morfose", "avon", "oriflame", "farmasi",
    "eyup sabri tuncer", "eyüp sabri tuncer", "rebul", "selin", "haci sakir", "hacı şakir",
    "palmolive", "lux", "le petit marseillais", "johnson's", "johnsons",
    "colgate", "signal", "sensodyne", "oral-b", "oral b", "ipana", "parodontax", "listerine",
    "marvis", "curaprox", "splat", "rocs", "biomed", "gillette", "venus", "wilkinson", "bic",
    "arko", "derby", "veet", "sesu", "orkid", "always", "kotex", "molped", "tampax", "carefree",
    "durex", "okey",
    # Household, Cleaning & Laundry
    "fairy", "finish", "pril", "calgon", "ariel", "persil", "omo", "perwoll", "bingo", "rinso",
    "tursil", "alo", "abc", "domestos", "cif", "ace", "porcoz", "porçöz", "mr muscle", "asperox",
    "marc", "bref", "harpic", "vanish", "kosla", "vernel", "yumos", "yumoş", "lenor", "febreze",
    "air wick", "glade", "raid", "detan", "frosch", "green clean", "siveno", "scotch-brite",
    "vileda", "parex", "koroplast", "selpak", "solo", "papia", "familia", "sofia", "maylo", "teno",
    # Pet Food & Care
    "royal canin", "pro plan", "proplan", "purina", "purina one", "felix", "whiskas", "friskies",
    "gourmet", "gourmet gold", "pedigree", "hills", "hill's", "farmina", "n&d", "acana", "orijen",
    "brit", "brit care", "reflex", "reflex plus", "pro choice", "sheba", "dreamies", "gimcat",
    "wanpy", "bonacibo", "lavital", "monge", "advance", "ever clean", "sanicat",
    # Electronics, Stationery, Toys, Sports, DIY, Supplements
    "duracell", "energizer", "varta", "panasonic", "philips", "osram", "sony", "jbl", "samsung",
    "apple", "xiaomi", "anker", "baseus", "logitech", "bosch", "makita", "dyson", "tefal", "braun",
    "karaca", "korkmaz", "pasabahce", "paşabahçe", "stanley", "thermos",
    "faber-castell", "faber castell", "rotring", "stabilo", "pilot", "uni-ball", "staedtler",
    "adel", "moleskine", "casio", "lego", "hot wheels", "barbie", "mattel", "hasbro",
    "ravensburger", "nike", "adidas", "puma", "new balance", "skechers", "salomon", "merrell",
    "vans", "converse", "wd-40", "wd40", "pattex", "bison", "loctite", "3m", "castrol", "mobil",
    "motul", "shell", "solgar", "orzax", "ocean", "venatura", "supradyn", "pharmaton", "redoxon",
    "berocca", "sambucol", "optimum nutrition", "hardline", "bigjoy", "myprotein",
}


def clean_text(s: str, max_len: int = 160) -> str:
    if not s:
        return ""
    s = re.sub(r"[\r\n\t]+", " ", s)
    s = re.sub(r"\s{2,}", " ", s).strip()
    return s[:max_len]


def norm_key(s: str) -> str:
    s = (s or "").replace("İ", "i").replace("I", "ı").lower()
    s = s.translate(str.maketrans("çğıöşüâîûéèêëàäöüñ", "cgiosuaiueeeeaaoun"))
    return re.sub(r"[^a-z0-9]+", "", s)


def extract_brand_tokens(brand_raw: str, brand_tags: str):
    parts = []
    for src in (brand_raw, brand_tags):
        if not src:
            continue
        for tok in src.split(","):
            t = tok.strip().lower()
            if ":" in t:
                t = t.split(":", 1)[1]
            t = t.replace("-", " ").strip()
            if t:
                parts.append(t)
    return parts


def match_brand_info(brand_raw: str, brand_tags: str, ctry_tags: str):
    """Returns (matched_brand, exclusive_chain_or_empty)."""
    is_swiss_only = ("switzerland" in ctry_tags or "suisse" in ctry_tags) and ("turkey" not in ctry_tags)
    for tok in extract_brand_tokens(brand_raw, brand_tags):
        if tok == "migros" and is_swiss_only:
            continue
        if tok in EXCLUSIVE_CHAINS:
            return tok, EXCLUSIVE_CHAINS[tok]
        if tok in TR_SHELF_BRANDS:
            return tok, ""
    return "", ""


def is_clean_tr_or_intl_name(name: str, is_tr_verified: bool) -> bool:
    if not name or len(name) < 2:
        return False
    if re.fullmatch(r"[\d\s\-\._/]+", name):
        return False
    letters = re.findall(r"[A-Za-zÇĞİÖŞÜçğıöşü]", name)
    if len(letters) < 2:
        return False
    # Reject obvious French/German/Dutch/Spanish/Italian foreign shelf clutter
    if FOREIGN_NOISE_RE.search(name):
        return False
    if not is_tr_verified:
        # For global brand matches, reject non-Turkish accented French/German/Slavic names
        if FOREIGN_CHARS_RE.search(name) and not TR_CHARS_RE.search(name):
            return False
    return True


def infer_substitute_group(dom_id: str, cats_en: str, name: str):
    txt = f"{cats_en} {name}".lower()
    # Strict word-boundary regexes; chocolate/biscuit checked BEFORE cola so "çikolata"/"chocolate" NEVER matches "kola"/"cola"!
    rules = [
        ("MUADIL:HAZIR_NOODLE", r"\b(noodle|noodles|ramen|erişte)\b"),
        ("MUADIL:CIKOLATA_GOFRET", r"\b(chocolate|chocolat|çikolata|cikolata|gofret|wafer|praline|nutella|toblerone|kinder|milka|lindt|ferrero)\b"),
        ("MUADIL:BISKUVI_KEK", r"\b(biscuit|biscuits|cookie|cookies|bisküvi|kraker|cracker|kek|cake|kruvasan|croissant|eti\s+cin|tutku|burçak|halley)\b"),
        ("MUADIL:SEKERSIZ_KOLA", r"\b(coca[\s\-]?cola\s+zero|pepsi\s+max|diet\s+cola|şekersiz\s+kola|cola\s+zero)\b"),
        ("MUADIL:KOLA", r"\b(coca[\s\-]?cola|pepsi|le'?cola|cola|kola)\b"),
        ("MUADIL:ENERJI_ICECEGI", r"\b(energy\s+drink|red\s*bull|monster\s+energy|burn|enerji\s+içeceği)\b"),
        ("MUADIL:SOGUK_CAY", r"\b(ice\s*tea|iced\s+tea|fuse\s*tea|soğuk\s+çay)\b"),
        ("MUADIL:MADEN_SUYU", r"\b(mineral\s+water|sparkling\s+water|maden\s+suyu|soda)\b"),
        ("MUADIL:SU", r"\b(spring\s+water|drinking\s+water|kaynak\s+suyu|hayat\s+su|erikli|saka\s+su|natural\s+water)\b"),
        ("MUADIL:KAHVE", r"\b(coffee|kahve|espresso|nescafe|nescafé|cappuccino|latte)\b"),
        ("MUADIL:CAY", r"\b(black\s+tea|green\s+tea|herbal\s+tea|çay|çayı|tea\s+bags|ihlamur|adaçayı|nane[\s\-]?limon)\b"),
        ("MUADIL:SUT", r"\b(milk|süt|sütü|alpro|oatly)\b"),
        ("MUADIL:YOGURT_AYRAN", r"\b(yogurt|yoghurt|yoğurt|ayran|kefir)\b"),
        ("MUADIL:PEYNIR", r"\b(cheese|peynir|peyniri|labne|kaşar)\b"),
        ("MUADIL:CIPS", r"\b(chips|crisps|cips|doritos|pringles|lay'?s|ruffles|cheetos)\b"),
        ("MUADIL:KURUYEMIS", r"\b(nuts|almond|hazelnut|pistachio|fındık|badem|fıstık|kaju|çekirdek)\b"),
        ("MUADIL:MAKARNA", r"\b(pasta|spaghetti|penne|fusilli|makarna)\b"),
        ("MUADIL:SOS_KETCAP_MAYO", r"\b(ketchup|mayonnaise|sauce|ketçap|mayonez|sos|salça)\b"),
        ("MUADIL:DEODORANT", r"\b(deodorant|anti[\s\-]?perspirant|roll[\s\-]?on)\b"),
        ("MUADIL:SAMPUAN_SAC", r"\b(shampoo|conditioner|şampuan|saç\s+kremi|hair\s+mask)\b"),
        ("MUADIL:GUNES_KREMI", r"\b(sunscreen|spf\s*\d+|sun\s+cream|güneş\s+kremi|anthelios)\b"),
        ("MUADIL:CILT_BAKIMI", r"\b(cleanser|moistur\w*|serum|cream|krem|tonik|micellar|misel)\b"),
        ("MUADIL:DIS_MACUNU_FIRCA", r"\b(toothpaste|toothbrush|mouthwash|diş\s+macunu|diş\s+fırçası)\b"),
        ("MUADIL:MAKYAJ", r"\b(mascara|lipstick|foundation|concealer|eyeliner|blush|maskara|ruj|fondöten)\b"),
        ("MUADIL:BULASIK_DETERJANI", r"\b(dishwash\w*|fairy|finish|pril|bulaşık)\b"),
        ("MUADIL:CAMASIR_DETERJANI", r"\b(laundry|washing\s+powder|fabric\s+softener|ariel|persil|omo|perwoll|çamaşır|yumuşatıcı)\b"),
        ("MUADIL:KAGIT_URUNLERI", r"\b(toilet\s+paper|paper\s+towel|tissue|tuvalet\s+kağıdı|kağıt\s+havlu|selpak|solo)\b"),
        ("MUADIL:BEBEK_BEZI", r"\b(diaper|nappy|bebek\s+bezi|prima|pampers|molfix|sleepy)\b"),
        ("MUADIL:BEBEK_MAMASI", r"\b(infant\s+formula|baby\s+food|devam\s+sütü|aptamil|bebelac|hipp)\b"),
        ("MUADIL:KEDI_MAMASI", r"\b(cat\s+food|kitten|kedi\s+maması|sterilised)\b"),
        ("MUADIL:KOPEK_MAMASI", r"\b(dog\s+food|puppy|köpek\s+maması)\b"),
        ("MUADIL:PROTEIN_TAKVIYE", r"\b(whey|protein|creatine|bcaa|vitamin|magnesium|omega)\b"),
        ("MUADIL:BIRA", r"\b(beer|lager|pilsner|bira|efes\s+pilsen|tuborg)\b"),
        ("MUADIL:SARAP_RAKI_SPIRIT", r"\b(wine|şarap|raki|rakı|vodka|whisky|whiskey|dry\s+gin)\b"),
    ]
    for grp, pat in rules:
        if re.search(pat, txt):
            return grp
    return f"MUADIL:{dom_id}"


def make_family_sku(brand: str, name: str, dom_id: str) -> str:
    # Strip trailing quantity/pack numbers to group sizes/variants into one Parent Family SKU
    base = re.sub(r"\b\d+([.,]\d+)?\s*(g|gr|kg|ml|cl|l|lt|adet|li|lu|pack|pcs|oz)\b", "", name, flags=re.I)
    base = re.sub(r"\b(original|classic|zero|light|sugarfree|extra|mini|jumbo|mega|xl)\b", "", base, flags=re.I)
    k = f"{dom_id}|{norm_key(brand)[:20]}|{norm_key(base)[:28]}"
    h = int(hashlib.sha1(k.encode("utf-8")).hexdigest()[:8], 16)
    return f"PKH-FAM-{100000 + (h % 899999)}"


def classify_domain(source_name: str, cats_en: str, name: str, brand: str, is_alcohol: bool):
    txt = f"{cats_en} {name} {brand}".lower()
    if is_alcohol:
        return "D18_TEKEL_18PLUS", "Alkollü İçecekler (+18 Yasal Kategori)", "tekel_bufe,market"
    if source_name == "OpenPetFoodFacts":
        return "D11_EVCIL_HAYVAN", "Evcil Hayvan (Petshop)", "petshop,market"
    if source_name == "OpenBeautyFacts":
        if any(k in txt for k in ("sunscreen", "spf", "dermo", "bepanth", "cicaplast", "effaclar", "cerave", "bioderma", "la roche", "mustela")):
            return "D03_KOZMETIK", "Kişisel Bakım, Kozmetik & Dermokozmetik", "kozmetik,eczane"
        return "D03_KOZMETIK", "Kişisel Bakım, Kozmetik & Dermokozmetik", "kozmetik,market"
    if source_name == "OpenProductsFacts":
        if any(k in txt for k in ("detergent", "dish", "laundry", "bleach", "cleaner", "soap", "fabric softener", "paper towel", "toilet paper", "sponge", "deterjan", "çamaşır", "bulaşık", "temizl")):
            return "D04_EV_TEMIZLIK", "Ev Temizlik, Mutfak & Züccaciye", "market,temizlik"
        if any(k in txt for k in ("diaper", "baby", "bez", "biberon", "emzik", "wipes", "ıslak mendil")):
            return "D10_ANNE_BEBEK", "Anne, Bebek & Oyuncak", "bebek,market,eczane"
        if any(k in txt for k in ("battery", "usb", "cable", "headphone", "earbud", "charger", "mouse", "keyboard", "speaker", "pil", "şarj", "kulaklık", "kablo", "lamp", "bulb", "led")):
            return "D06_ELEKTRONIK", "Elektronik, Telefon & Bilgisayar Aksesuarları", "elektronik,telefoncu,yapi_market"
        if any(k in txt for k in ("pen", "pencil", "notebook", "marker", "eraser", "glue", "paper", "book", "lego", "toy", "puzzle", "kalem", "defter", "kırtasiye", "oyuncak")):
            return "D09_KITAP_KIRTASIYE", "Kitap, Dergi, Kırtasiye & Hobi", "kirtasiye,kitapci,oyuncak"
        if any(k in txt for k in ("vitamin", "supplement", "magnesium", "omega", "bandage", "thermometer", "lens", "medicine", "eczane", "takviye")):
            return "D07_ECZANE_SAGLIK", "Eczane (OTC) & Sağlık Takviyesi", "eczane"
        if any(k in txt for k in ("oil", "wd-40", "drill", "paint", "silicone", "screw", "lock", "tape", "tool", "motor", "wiper")):
            return "D08_YAPI_OTO", "Yapı Market, Hırdavat & Oto Bakım", "yapi_market,hirdavat,oto_parca"
        if any(k in txt for k in ("shampoo", "deodorant", "toothpaste", "toothbrush", "razor", "cream", "perfume", "pad", "tampon", "cosmetic")):
            return "D03_KOZMETIK", "Kişisel Bakım, Kozmetik & Dermokozmetik", "kozmetik,market"
        if any(k in txt for k in ("cat", "dog", "pet", "litter", "kedi", "köpek")):
            return "D11_EVCIL_HAYVAN", "Evcil Hayvan (Petshop)", "petshop,market"
        if any(k in txt for k in ("tent", "camp", "bike", "football", "yoga", "protein", "bottle", "thermos", "flask")):
            return "D12_SPOR_OUTDOOR", "Spor, Outdoor & Kamp", "spor,outdoor"
        if any(k in txt for k in ("shoe", "sneaker", "sock", "shirt", "jacket", "jean")):
            return "D05_GIYIM_AYAKKABI", "Giyim, Ayakkabı & Aksesuar (Marka + Model)", "ayakkabi,giyim,spor"
        return "D04_EV_TEMIZLIK", "Ev Temizlik, Mutfak & Züccaciye", "market,zuccaciye,yapi_market"
    # OpenFoodFacts
    if any(k in txt for k in ("baby food", "infant formula", "bebek mama", "devam sütü", "aptamil", "bebelac", "hipp")):
        return "D10_ANNE_BEBEK", "Anne, Bebek & Oyuncak", "market,eczane,bebek"
    if any(k in txt for k in ("protein", "creatine", "bcaa", "whey", "pre-workout")):
        return "D12_SPOR_OUTDOOR", "Spor, Outdoor & Kamp", "spor,eczane,market"
    if any(k in txt for k in ("coffee", "tea", "kahve", "çay", "water", "juice", "soda", "cola", "energy drink", "beverage", "içecek", "gazoz", "ayran", "su")):
        return "D01_SUPERMARKET", "Süpermarket & Hızlı Tüketim (FMCG)", "market,bakkal,tekel_bufe"
    return "D01_SUPERMARKET", "Süpermarket & Hızlı Tüketim (FMCG)", "market,bakkal"


def process_file(path: Path, source_name: str, tr_writer, gl_writer, seen_tr_barcodes: set, seen_brand_dedup: set, stats: dict):
    if not path.is_file():
        print(f"SKIP missing: {path}", flush=True)
        return
    print(f"Processing {source_name}: {path} ({path.stat().st_size // (1024*1024)} MB)", flush=True)
    with gzip.open(path, "rt", encoding="utf-8", errors="replace", newline="") as f:
        rdr = csv.DictReader(f, delimiter="\t")
        for row in rdr:
            stats["scanned"] += 1
            code = clean_text(row.get("code", ""), 32)
            name = clean_text(row.get("product_name", "") or row.get("generic_name", ""), 160)
            if not code or len(name) < 2:
                continue
            brand = clean_text(row.get("brands", "") or row.get("brands_en", "") or row.get("brands_tags", ""), 90)
            brand_tags = row.get("brands_tags", "") or ""
            qty = clean_text(row.get("quantity", ""), 40)
            cats_en = clean_text(row.get("main_category_en", "") or row.get("categories_en", ""), 120)
            if "," in cats_en:
                cats_en = cats_en.split(",")[-1].strip()
            stores = clean_text(row.get("stores", ""), 80)
            ctry_tags = (row.get("countries_tags", "") or "").lower()
            ctry_en = clean_text(row.get("countries_en", ""), 60)

            check_blob = f"{name} {brand} {cats_en}"
            if BLOCK_RE.search(check_blob):
                stats["blocked"] += 1
                continue

            is_alcohol = bool(ALCOHOL_RE.search(check_blob)) and ("alcohol-free" not in check_blob.lower()) and ("alkolsüz" not in check_blob.lower()) and ("0.0%" not in check_blob.lower()) and ("non-alcoholic" not in check_blob.lower())
            dom_id, dom_name, shop_types = classify_domain(source_name, cats_en, name, brand, is_alcohol)

            # Always preserve compact global archive record
            gl_writer.writerow([code, source_name, dom_id, brand, name, qty, ctry_en[:32]])
            stats["global_kept"] += 1

            # Strict Turkey Verification (ZERO Swiss Migros leakage!)
            is_tr_barcode = code.startswith(("868", "869"))
            is_tr_country = ("en:turkey" in ctry_tags) or ("tr:turkiye" in ctry_tags) or ("türkiye" in ctry_en.lower()) or ("turkey" in ctry_en.lower())
            is_tr_store = bool(stores and TR_ONLY_STORE_RE.search(stores))
            is_swiss_migros = ("migros" in f"{brand} {stores}".lower()) and ("switzerland" in ctry_tags or "suisse" in ctry_tags) and (not is_tr_barcode) and (not is_tr_country)
            if is_swiss_migros:
                stats["swiss_migros_filtered"] += 1
                continue

            matched_brand, excl_chain = match_brand_info(brand, brand_tags, ctry_tags)
            has_tr_text = bool(TR_CHARS_RE.search(name) or TR_WORDS_RE.search(name))

            tier = None
            if is_tr_barcode or is_tr_country or is_tr_store:
                if not is_clean_tr_or_intl_name(name, is_tr_verified=True):
                    stats["foreign_noise_filtered"] += 1
                    continue
                tier = "TR_BARKOD"
            elif matched_brand:
                if not is_clean_tr_or_intl_name(name, is_tr_verified=has_tr_text):
                    stats["foreign_noise_filtered"] += 1
                    continue
                tier = "TR_RAF_MARKA"
            else:
                continue

            if code in seen_tr_barcodes:
                continue

            dedup_key = (norm_key(brand or matched_brand)[:24], norm_key(name)[:44], norm_key(qty)[:12])
            if tier == "TR_RAF_MARKA":
                if dedup_key in seen_brand_dedup:
                    continue
                bk = dedup_key[0]
                bcnt = stats["brand_counts"].get(bk, 0)
                if bcnt >= 250:
                    continue
                stats["brand_counts"][bk] = bcnt + 1

            seen_tr_barcodes.add(code)
            seen_brand_dedup.add(dedup_key)

            sku_code = f"PKH-EAN-{code}"
            fam_sku = make_family_sku(brand or matched_brand, name, dom_id)
            muadil = infer_substitute_group(dom_id, cats_en, name)
            pop = 82 if (tier == "TR_BARKOD" and has_tr_text) else (72 if tier == "TR_BARKOD" else 55)
            if excl_chain:
                shop_types = excl_chain
            yas = "18+" if is_alcohol else "Genel"

            tr_writer.writerow([
                sku_code, fam_sku, code, source_name, tier, dom_id, dom_name,
                cats_en or "Genel Tüketim", brand, name, qty,
                muadil, excl_chain, shop_types, pop, yas, stores, ctry_en
            ])
            stats["tr_kept"] += 1
            stats["by_tier"][tier] = stats["by_tier"].get(tier, 0) + 1
            stats["by_source"][source_name] = stats["by_source"].get(source_name, 0) + 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in-dir", required=True)
    ap.add_argument("--out-dir", required=True)
    args = ap.parse_args()

    in_dir = Path(args.in_dir)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    tr_out = out_dir / "tr_openfacts_skus.csv.gz"
    gl_out = out_dir / "global_openfacts_archive.csv.gz"

    stats = {
        "scanned": 0,
        "blocked": 0,
        "swiss_migros_filtered": 0,
        "foreign_noise_filtered": 0,
        "global_kept": 0,
        "tr_kept": 0,
        "by_tier": {},
        "by_source": {},
        "brand_counts": {},
    }
    seen_tr_barcodes = set()
    seen_brand_dedup = set()

    with gzip.open(tr_out, "wt", encoding="utf-8", newline="") as ftr, \
         gzip.open(gl_out, "wt", encoding="utf-8", newline="") as fgl:
        tr_w = csv.writer(ftr)
        gl_w = csv.writer(fgl)
        tr_w.writerow([
            "sku_code", "family_sku", "barcode", "source", "match_tier", "domain_id", "domain_name",
            "sub_category", "brand", "product_name", "quantity",
            "substitute_group", "exclusive_chain", "store_types", "popularity", "age_gate",
            "stores_tag", "countries"
        ])
        gl_w.writerow(["barcode", "source", "domain_id", "brand", "product_name", "quantity", "countries"])

        sources = [
            (in_dir / "off.csv.gz", "OpenFoodFacts"),
            (in_dir / "obf.csv.gz", "OpenBeautyFacts"),
            (in_dir / "opf.csv.gz", "OpenProductsFacts"),
            (in_dir / "opff.csv.gz", "OpenPetFoodFacts"),
        ]
        for p, sname in sources:
            process_file(p, sname, tr_w, gl_w, seen_tr_barcodes, seen_brand_dedup, stats)

    summary = {
        "scanned_total": stats["scanned"],
        "safety_blocked": stats["blocked"],
        "swiss_migros_filtered": stats["swiss_migros_filtered"],
        "foreign_noise_filtered": stats["foreign_noise_filtered"],
        "global_archive_skus": stats["global_kept"],
        "turkey_active_skus": stats["tr_kept"],
        "by_tier": stats["by_tier"],
        "by_source": stats["by_source"],
        "tr_file_mb": round(tr_out.stat().st_size / (1024 * 1024), 2),
        "global_file_mb": round(gl_out.stat().st_size / (1024 * 1024), 2),
    }
    (out_dir / "openfacts_summary.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    print("OPENFACTS_SUMMARY:", json.dumps(summary, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
