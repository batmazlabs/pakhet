"""Pakhet Master Data — Open*Facts (Food / Beauty / Products / PetFood) Extractor.

Streams the 4 official ODbL open barcode databases (~4M+ global real consumer SKUs)
in constant RAM and produces TWO clean outputs:
  1. tr_openfacts_skus.csv.gz       -> Turkey-customized real consumer SKUs:
       - Tier 1 (TR_BARKOD): GS1 Turkey 868*/869*, countries_tags contains turkey/turkiye,
         or stores mentions Turkish chains (Migros, BIM, A101, Sok, Gratis, Watsons, Rossmann...).
       - Tier 2 (TR_RAF_MARKA): Global real barcoded SKUs of 450+ brands actively sold on
         Turkish shelves, cleanly deduplicated by (brand, name, quantity) with zero B2B trash.
  2. global_openfacts_archive.csv.gz -> Preserved global consumer barcode archive for
     future international expansion ("diğer dataları da yok etme, ileride kullanırız").

Usage:
  python pipeline/extract_openfacts_tr.py --in-dir data_openfacts --out-dir out_openfacts
"""
import argparse
import csv
import gzip
import json
import os
import re
import sys
from pathlib import Path

csv.field_size_limit(20 * 1024 * 1024)

# Safety filter (illegal, weapons, adult, tobacco)
BLOCK_RE = re.compile(
    r"\b(cannabis|marijuana|weed|cocaine|heroin|methamphetamine|escort|erotic|porn|"
    r"dildo|vibrator|sex toy|adult toy|firearm|ammunition|rifle|handgun|pistol|shotgun|"
    r"cigarette|cigarettes|tobacco|vape|e-cigarette|iqos|marlboro|camel|parliament|winston|"
    r"sigara|tütün|nargile tütünü)\b",
    re.I,
)

# Turkish retail store tags in Open*Facts
TR_STORE_RE = re.compile(
    r"\b(migros|macrocenter|carrefoursa|a101|bim|sok|şok|file market|tarim kredi|tarım kredi|"
    r"hakmar|onur market|kim market|cagri|çağrı|metro turkiye|metro türkiye|gratis|watsons|"
    r"rossmann|eve shop|sephora turkiye|getir|yemeksepeti|trendyol|hepsiburada|koctas|koçtaş|"
    r"decathlon turkiye|ebek|ebebek|civil|petlebi)\b",
    re.I,
)

# 450+ Global & Turkish Consumer Brands actively sold on Turkish shelves
TR_SHELF_BRANDS = {
    # Turkish Food & Beverage Giants
    "ulker", "ülker", "eti", "torku", "sutas", "sütaş", "pinar", "pınar", "icim", "içim",
    "sek", "dost", "eker", "danone", "activia", "danino", "yorsan", "yörsan", "tahsildaroglu",
    "muratbey", "bahcivan", "bahçıvan", "kiri", "la vache qui rit", "president", "philadelphia",
    "caykur", "çaykur", "dogus", "doğuş", "dogadan", "doğadan", "lipton", "ahmad tea", "beta tea",
    "kurukahveci mehmet efendi", "mehmet efendi", "kahve dunyasi", "kahve dünyası", "shazel",
    "nescafe", "nescafé", "jacobs", "tchibo", "starbucks", "lavazza", "illy", "davidoff",
    "tukas", "tukaş", "tat", "oncu", "öncü", "burcu", "penguen", "tamek", "dimes", "cappy",
    "juss", "meysu", "uludag", "uludağ", "beypazari", "beypazarı", "kizilay", "kızılay",
    "sirma", "sırma", "erikli", "saka", "hayat", "damla", "abant", "hamidiye", "fuska",
    "filiz", "pastavilla", "nuhun ankarasi", "nuh'un ankara", "barilla", "arbella", "ankara makarna",
    "indomie", "nooddle", "knorr", "bizim mutfak", "dr oetker", "dr. oetker", "kenton", "pakmaya",
    "yuva", "calve", "heinz", "hellmanns", "hellmann's", "kikkoman", "tabasco", "sriracha",
    "yayla", "duru", "reis", "yayla bakliyat", "komili", "yudum", "taris", "tariş", "kristal",
    "orkide", "biryag", "biryağ", "kirlangic", "kırlangıç", "sana", "teremyağ", "teremyag", "becel",
    "bizim yag", "bizim yağ", "uno", "untad", "sinangil", "söke", "soke", "tellioğlu",
    "banvit", "erpilic", "erpiliç", "senpilic", "şenpiliç", "beypilic", "beypiliç", "gedik",
    "namet", "polonez", "maret", "apikoglu", "apikoğlu", "cumhuriyet sucuklari", "sahin", "şahin",
    "beşler", "besler", "aytac", "aytaç", "superfresh", "feast", "kerevitas", "dardanel",
    "tadim", "tadım", "peyman", "papağan", "papagan", "master potato", "patos", "cipso",
    "lays", "lay's", "doritos", "ruffles", "cheetos", "pringles", "cerezza", "çerezza",
    "zuber", "züber", "fellas", "patiswiss", "tadım", "koska", "balparmak", "anavarza",
    "fiskobirlik", "sarelle", "torku banada", "nutella", "fındık ezmesi", "seymen", "lokman",
    "algida", "magnum", "cornetto", "carte dor", "carte d'or", "golf", "mado",
    # Global Food & Beverage on TR Shelves
    "coca-cola", "coca cola", "pepsi", "fanta", "sprite", "schweppes", "7up", "mirinda",
    "fruko", "yedigun", "yedigün", "didı", "didi", "fuse tea", "fuzetea", "ice tea",
    "red bull", "redbull", "monster", "burn", "black bruin", "powerade", "gatorade",
    "nestle", "nestlé", "damak", "kitkat", "kit kat", "crunch", "nesquik", "corn flakes",
    "kelloggs", "kellogg's", "fitness", "milo", "ferrero", "ferrero rocher", "kinder",
    "raffaello", "tic tac", "milka", "toblerone", "oreo", "belvita", "barni", "tuc",
    "lindt", "ritter sport", "godiva", "haribo", "jelibon", "olips", "falim", "falım",
    "first", "vivident", "mentos", "chupa chups", "skittles", "m&m", "m&m's", "snickers",
    "mars", "twix", "bounty", "maltesers", "merci", "toffifee", "werthers", "werther's",
    "alpro", "oatly", "san pellegrino", "perrier", "evian", "schweppes", "heinz",
    "de cecco", "mutti", "buitoni", "maille", "colmans", "mccormick", "kikkoman",
    "quaker", "weetabix", "nature valley", "clif", "quest", "grenade", "barebells",
    "migrös", "migros", "m life", "bim", "a101", "sok", "piyale", "mis", "lale",
    "lezzet", "pervin", "kerem", "simbat", "keyifçe", "casey", "centro", "buono", "fıstık",
    # Baby & Nutrition
    "aptamil", "bebelac", "sma", "hipp", "hero baby", "milupa", "evolvia", "similac", "humana",
    "prima", "pampers", "sleepy", "molfix", "goon", "huggies", "canbebe", "babyturco",
    "uni baby", "dalin", "mustela", "sebamed", "chicco", "philips avent", "avent", "lansinoh",
    # Cosmetics, Personal Care & Dermocosmetics (Gratis / Watsons / Rossmann / Pharmacy)
    "nivea", "rexona", "dove", "axe", "fa", "old spice", "deotak", "8x4", "isana", "rossmann",
    "garnier", "loreal", "l'oreal", "l'oréal", "maybelline", "nyx", "essences", "essence",
    "catrice", "rival de loop", "alterra", "flormar", "golden rose", "pastel", "note",
    "beaulis", "lykd", "wet n wild", "revolution", "makeup revolution", "rimmel", "max factor",
    "bourjois", "revlon", "mac", "m.a.c", "clinique", "estee lauder", "lancome", "lancôme",
    "yves rocher", "the body shop", "sephora", "benefit", "nars", "fenty", "charlotte tilbury",
    "rare beauty", "kiko", "kiko milano", "dior", "chanel", "ysl", "armani", "calvin klein",
    "hugo boss", "versace", "burberry", "prada", "gucci", "victoria's secret", "bath & body works",
    "la roche-posay", "la roche posay", "cerave", "bioderma", "vichy", "avene", "avène",
    "eucerin", "uriage", "ducray", "dermoskin", "bepanthol", "bepanthen", "neutrogena",
    "blistex", "vaseline", "carmex", "the ordinary", "the purester", "the purest solutions",
    "cosmed", "sinoz", "maruderm", "cream co", "ziaja", "weleda", "nuxe", "caudalie",
    "kiehls", "kiehl's", "simple", "clean & clear", "st. ives", "cetaphil", "sudocrem",
    "pantene", "head & shoulders", "head and shoulders", "elidor", "sunsilk", "clear",
    "gliss", "syoss", "elseve", "schwarzkopf", "palette", "koleston", "bioblas", "bioxcin",
    "restorex", "urban care", "ogx", "john frieda", "kerastase", "kérastase", "moroccanoil",
    "olaplex", "tresemme", "herbal essences", "garnier fructis", "hask", "morfose", "avon",
    "oriflame", "farmasi", "eyup sabri tuncer", "eyüp sabri tuncer", "rebul", "selin", "duru",
    "haci sakir", "hacı şakir", "palmolive", "lux", "le petit marseillais", "johnson's", "johnsons",
    "colgate", "signal", "sensodyne", "oral-b", "oral b", "ipana", "crest", "parodontax",
    "listerine", "marvis", "curaprox", "splat", "rocs", "r.o.c.s", "biomed", "eyüp sabri",
    "gillette", "venus", "wilkinson", "bic", "arko", "derby", "veet", "sesu", "vi-vet",
    "orkid", "always", "kotex", "molped", "sleepy", "tampax", "o.b.", "carefree",
    "durex", "okey", "fiesta",
    # Household, Cleaning & Laundry
    "fairy", "finish", "pril", "calgon", "ariel", "persil", "omo", "perwoll", "bingo", "rinso",
    "tursil", "alo", "abc", "domestos", "cif", "ace", "porcoz", "porçöz", "mr muscle",
    "mr. muscle", "asperox", "marc", "bref", "harpic", "vanish", "kosla", "vernel", "yumos",
    "yumoş", "lenor", "febreze", "air wick", "glade", "raid", "off!", "detan", "frosch",
    "green clean", "siveno", "scotch-brite", "vileda", "parex", "koroplast", "sera",
    "selpak", "solo", "papia", "familia", "sofia", "maylo", "teno", "komili konfor",
    # Pet Food & Care
    "royal canin", "pro plan", "proplan", "purina", "purina one", "felix", "whiskas", "friskies",
    "gourmet", "gourmet gold", "pedigree", "hills", "hill's", "farmina", "n&d", "acana", "orijen",
    "brit", "brit care", "reflex", "reflex plus", "pro choice", "sheba", "dreamies", "gimcat",
    "wanpy", "jungle", "mito", "bonacibo", "lavital", "monge", "advance", "ever clean", "sanicat",
    # Electronics, Stationery, Toys, Sports, DIY (in OpenProductsFacts)
    "duracell", "energizer", "varta", "panasonic", "philips", "osram", "sony", "jbl", "samsung",
    "apple", "xiaomi", "anker", "baseus", "logitech", "bosch", "makita", "dyson", "tefal",
    "braun", "karaca", "korkmaz", "pasabahce", "paşabahçe", "stanley", "thermos",
    "faber-castell", "faber castell", "rotring", "stabilo", "pilot", "uni-ball", "staedtler",
    "bic", "adel", "moleskine", "casio", "lego", "hot wheels", "barbie", "mattel", "hasbro",
    "ravensburger", "decathlon", "quechua", "kalenji", "domyos", "kipsta", "btwin", "nabaiji",
    "nike", "adidas", "puma", "new balance", "skechers", "salomon", "merrell", "vans", "converse",
    "wd-40", "wd40", "pattex", "bison", "loctite", "3m", "castrol", "mobil", "motul", "shell",
    "solgar", "orzax", "ocean", "venatura", "supradyn", "pharmaton", "redoxon", "berocca",
    "sambucol", "optimum nutrition", "hardline", "bigjoy", "myprotein",
}

TR_BRAND_SET = {b.lower().strip() for b in TR_SHELF_BRANDS}


def clean_text(s: str, max_len: int = 180) -> str:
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


def match_tr_brand(brand_raw: str, brand_tags: str) -> bool:
    for tok in extract_brand_tokens(brand_raw, brand_tags):
        if tok in TR_BRAND_SET:
            return True
    return False


def classify_domain(source_name: str, cats_en: str, name: str, brand: str):
    txt = f"{cats_en} {name} {brand}".lower()
    if source_name == "OpenPetFoodFacts":
        return "D11_EVCIL_HAYVAN", "Evcil Hayvan (Petshop)", "petshop,market"
    if source_name == "OpenBeautyFacts":
        if any(k in txt for k in ("sunscreen", "spf", "dermo", "bepanth", "cicaplast", "effaclar", "cerave", "bioderma", "la roche", "eczema", "baby", "mustela", "diaper")):
            return "D03_KOZMETIK", "Kişisel Bakım, Kozmetik & Dermokozmetik", "kozmetik,eczane"
        return "D03_KOZMETIK", "Kişisel Bakım, Kozmetik & Dermokozmetik", "kozmetik,market"
    if source_name == "OpenProductsFacts":
        if any(k in txt for k in ("detergent", "dish", "laundry", "bleach", "cleaner", "soap", "fabric softener", "paper towel", "toilet paper", "garbage bag", "sponge", "deterjan", "çamaşır", "bulaşık", "temizl")):
            return "D04_EV_TEMIZLIK", "Ev Temizlik, Mutfak & Züccaciye", "market,temizlik"
        if any(k in txt for k in ("diaper", "baby", "bez", "biberon", "emzik", "wipes", "ıslak mendil", "mama")):
            return "D10_ANNE_BEBEK", "Anne, Bebek & Oyuncak", "bebek,market,eczane"
        if any(k in txt for k in ("battery", "usb", "cable", "headphone", "earbud", "charger", "mouse", "keyboard", "speaker", "pil", "şarj", "kulaklık", "kablo", "lamp", "bulb", "led")):
            return "D06_ELEKTRONIK", "Elektronik, Telefon & Aksesuar", "elektronik,telefoncu,yapi_market"
        if any(k in txt for k in ("pen", "pencil", "notebook", "marker", "eraser", "glue", "paper", "book", "lego", "toy", "puzzle", "kalem", "defter", "kırtasiye", "oyuncak")):
            return "D09_KITAP_KIRTASIYE", "Kitap, Dergi, Kırtasiye & Hobi", "kirtasiye,kitapci,oyuncak"
        if any(k in txt for k in ("vitamin", "supplement", "magnesium", "omega", "bandage", "thermometer", "lens", "medicine", "eczane", "takviye")):
            return "D07_ECZANE_SAGLIK", "Eczane (OTC) & Takviye", "eczane"
        if any(k in txt for k in ("oil", "wd-40", "drill", "paint", "silicone", "screw", "lock", "tape", "tool", "motor", "wiper")):
            return "D08_YAPI_OTO", "Yapı Market, Hırdavat & Oto Bakım", "yapi_market,hirdavat,oto_parca"
        if any(k in txt for k in ("shampoo", "deodorant", "toothpaste", "toothbrush", "razor", "cream", "perfume", "pad", "tampon", "cosmetic")):
            return "D03_KOZMETIK", "Kişisel Bakım, Kozmetik & Dermokozmetik", "kozmetik,market"
        if any(k in txt for k in ("cat", "dog", "pet", "litter", "kedi", "köpek")):
            return "D11_EVCIL_HAYVAN", "Evcil Hayvan (Petshop)", "petshop,market"
        if any(k in txt for k in ("tent", "camp", "bike", "football", "yoga", "protein", "bottle", "thermos", "flask", "shoe", "sneaker", "sock", "shirt")):
            return "D12_SPOR_OUTDOOR", "Spor, Outdoor & Kamp", "spor,giyim"
        return "D04_EV_TEMIZLIK", "Ev Temizlik, Mutfak & Züccaciye", "market,zuccaciye,yapi_market"
    # OpenFoodFacts
    if any(k in txt for k in ("baby food", "infant formula", "bebek mama", "devam sütü", "aptamil", "bebelac", "hipp")):
        return "D10_ANNE_BEBEK", "Anne, Bebek & Oyuncak", "market,eczane,bebek"
    if any(k in txt for k in ("protein", "creatine", "bcaa", "supplement", "vitamin", "whey")):
        return "D12_SPOR_OUTDOOR", "Spor, Outdoor & Kamp", "spor,eczane,market"
    if any(k in txt for k in ("coffee", "tea", "kahve", "çay", "water", "juice", "soda", "cola", "energy drink", "beverage", "drink", "içecek", "gazoz", "ayran", "su")):
        return "D01_SUPERMARKET", "Süpermarket & Hızlı Tüketim (FMCG)", "market,bakkal,tekel_bufe"
    return "D01_SUPERMARKET", "Süpermarket & Hızlı Tüketim (FMCG)", "market,bakkal"


def is_clean_name(name: str) -> bool:
    if not name or len(name) < 2:
        return False
    # Reject pure numeric/barcode names or weird spam
    if re.fullmatch(r"[\d\s\-\._/]+", name):
        return False
    # Must contain at least 2 Latin/Turkish letters
    letters = re.findall(r"[A-Za-zÇĞİÖŞÜçğıöşü]", name)
    return len(letters) >= 2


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
            if not code or not is_clean_name(name):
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

            dom_id, dom_name, shop_types = classify_domain(source_name, cats_en, name, brand)

            # Always preserve compact global archive record for future international rollout
            gl_writer.writerow([code, source_name, dom_id, brand, name, qty, ctry_en[:32]])
            stats["global_kept"] += 1

            # Decide if Turkey-active
            is_tr_barcode = code.startswith(("868", "869"))
            is_tr_country = ("turkey" in ctry_tags) or ("turkiye" in ctry_tags) or ("türkiye" in ctry_en.lower())
            is_tr_store = bool(stores and TR_STORE_RE.search(stores))
            is_tr_brand = bool(brand and match_tr_brand(brand, brand_tags))

            tier = None
            if is_tr_barcode or is_tr_country or is_tr_store:
                tier = "TR_BARKOD"
            elif is_tr_brand:
                # Keep clean Latin/Turkish/English-readable shelf products of global brands sold in Turkey,
                # deduplicated by (brand, name, qty) so we don't keep 20 country clones of the same Coke can.
                tier = "TR_RAF_MARKA"
            else:
                continue

            if code in seen_tr_barcodes:
                continue

            dedup_key = (norm_key(brand)[:24], norm_key(name)[:48], norm_key(qty)[:12])
            if tier == "TR_RAF_MARKA":
                if dedup_key in seen_brand_dedup:
                    continue
                # Limit per-brand explosion in Tier 2 (max 600 distinct SKUs per global brand)
                bk = dedup_key[0]
                bcnt = stats["brand_counts"].get(bk, 0)
                if bcnt >= 600:
                    continue
                stats["brand_counts"][bk] = bcnt + 1

            seen_tr_barcodes.add(code)
            seen_brand_dedup.add(dedup_key)

            sku_code = f"PKH-EAN-{code}"
            tr_writer.writerow([
                sku_code, code, source_name, tier, dom_id, dom_name,
                cats_en or "Genel Tüketim", brand, name, qty,
                shop_types, stores, ctry_en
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
            "sku_code", "barcode", "source", "match_tier", "domain_id", "domain_name",
            "sub_category", "brand", "product_name", "quantity",
            "store_types", "stores_tag", "countries"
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
