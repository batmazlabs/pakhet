"""Pakhet Master Data v6 — 20-Category Mega Consumer Product Catalog Extractor.

Streams 20 real-world consumer categories from the public UC San Diego / HuggingFace
Amazon-Reviews-2023 product metadata archive (millions of real consumer SKUs) using
zero-disk streaming (`curl | gzip -dc`), filters to ONLY high-demand real products
(high review count, real brand, clean title, safety-filtered), enriches EVERY row
with Turkish search tags (süpürge, kablo, tv, saat, kulaklık, ayakkabı, matkap...),
maps each item to Pakhet's 23 domains + 60 real store types, and outputs:
  - mega_consumer_skus.csv.gz  (~350,000 - 450,000 real consumer products)
  - mega_summary.json
"""
import argparse
import csv
import gzip
import hashlib
import heapq
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

BASE_URL = "https://mcauleylab.ucsd.edu/public_datasets/data/amazon_2023/raw/meta_categories"

# (category_file, default_domain, default_stores, min_ratings, max_keep)
CATEGORIES = [
    ("Electronics",                 "D06_ELEKTRONIK",       "elektronik,telefoncu",        150, 45000),
    ("Video_Games",                 "D06_ELEKTRONIK",       "elektronik,oyuncak",           80, 20000),
    ("Cell_Phones_and_Accessories", "D06_ELEKTRONIK",       "telefoncu,elektronik",        200, 30000),
    ("Home_and_Kitchen",            "D04_EV_TEMIZLIK",      "zuccaciye,mobilya,elektronik",250, 45000),
    ("Appliances",                  "D16_BEYAZ_ESYA",       "beyaz_esya,elektronik",        40, 15000),
    ("Clothing_Shoes_and_Jewelry",  "D05_GIYIM_AYAKKABI",   "giyim,ayakkabi,kuyumcu",      250, 40000),
    ("Beauty_and_Personal_Care",    "D03_KOZMETIK",         "kozmetik,eczane",             200, 30000),
    ("Tools_and_Home_Improvement",  "D08_YAPI_OTO",         "yapi_market,hirdavat,elektrik",150,30000),
    ("Automotive",                  "D08_YAPI_OTO",         "oto_parca,oto_servis",        120, 25000),
    ("Sports_and_Outdoors",         "D12_SPOR_OUTDOOR",     "spor,bisiklet",               150, 25000),
    ("Toys_and_Games",              "D09_KITAP_KIRTASIYE",  "oyuncak,kitapci",             150, 20000),
    ("Health_and_Household",        "D07_ECZANE_SAGLIK",    "eczane,market",               200, 25000),
    ("Pet_Supplies",                "D11_EVCIL_HAYVAN",     "petshop,market",              150, 15000),
    ("Baby_Products",               "D10_ANNE_BEBEK",       "bebek,market,eczane",         120, 12000),
    ("Office_Products",             "D22_OFIS_AMBALAJ_KART","kirtasiye,elektronik",        150, 15000),
    ("Musical_Instruments",         "D21_MUZIK_FOTOGRAF",   "muzik,elektronik",             60, 12000),
    ("Arts_Crafts_and_Sewing",      "D20_TUHAFIYE_SANAT",   "tuhafiye,kirtasiye",          120, 12000),
    ("Patio_Lawn_and_Garden",       "D13_HEDIYE_CICEK",     "yapi_market,cicekci",         150, 12000),
    ("Grocery_and_Gourmet_Food",    "D01_SUPERMARKET",      "market",                      200, 15000),
    ("Gift_Cards",                  "D22_OFIS_AMBALAJ_KART","market,elektronik",            10,  1500),
]

BLOCK_RE = re.compile(
    r"\b(dildo|vibrator|sex\s+toy|adult\s+toy|butt\s+plug|fleshlight|bdsm|bondage|"
    r"porn|erotic|cannabis|marijuana|weed\s+grinder|bong|firearm|ammunition|"
    r"ar-15|glock\s+mag|rifle\s+scope|gun\s+holster|taser|brass\s+knuckles)\b",
    re.I,
)

# Automatic English -> Turkish Search Keyword Enrichment (so Turkish Ctrl+F / search finds EVERYTHING!)
TR_TAG_RULES = [
    (re.compile(r"\b(vacuum|hoover|carpet cleaner|sweeper|shark\s+(?:navigator|stratos|rotator|rocket|vertex|detect|matrix|wandvac|ion))\b", re.I), "süpürge, elektrikli süpürge, dikey süpürge, robot süpürge", "D04_EV_TEMIZLIK", "elektronik,beyaz_esya,zuccaciye"),
    (re.compile(r"\b(television|smart tv|oled tv|qled tv|4k tv|uhd tv|led tv|\btv\b)\b", re.I), "tv, televizyon, akıllı tv, 4k tv", "D16_BEYAZ_ESYA", "elektronik,beyaz_esya,avm"),
    (re.compile(r"\b(cable|cord|wire|hdmi|usb-c|type-c|lightning cable|displayport|ethernet|aux cable|extension cord|power strip)\b", re.I), "kablo, şarj kablosu, hdmi kablo, uzatma kablosu", "D06_ELEKTRONIK", "elektronik,telefoncu,elektrik"),
    (re.compile(r"\b(xbox|playstation|ps5|ps4|nintendo switch|steam deck|gamepad|joystick)\b", re.I), "oyun konsolu, xbox, playstation, oyun kolu", "D06_ELEKTRONIK", "elektronik,oyuncak"),
    (re.compile(r"\b(watch|wristwatch|smartwatch|chronograph|seiko|citizen|tissot|orient|casio|g-shock|rolex|omega|garmin)\b", re.I), "saat, kol saati, otomatik saat, akıllı saat", "D18_SAAT_KUYUM_OPTIK", "kuyumcu,avm,elektronik"),
    (re.compile(r"\b(headphone|earbud|airpods|earphone|headset|speaker|soundbar)\b", re.I), "kulaklık, bluetooth kulaklık, hoparlör", "D06_ELEKTRONIK", "elektronik,telefoncu"),
    (re.compile(r"\b(charger|power bank|powerbank|adapter|magsafe)\b", re.I), "şarj aleti, adaptör, powerbank, hızlı şarj", "D06_ELEKTRONIK", "telefoncu,elektronik"),
    (re.compile(r"\b(laptop|notebook|macbook|chromebook|tablet|ipad|monitor|keyboard|mouse|ssd|flash drive|router|modem)\b", re.I), "bilgisayar, laptop, tablet, monitör, klavye, mouse, ssd", "D06_ELEKTRONIK", "elektronik"),
    (re.compile(r"\b(iphone|smartphone|galaxy s\d|pixel \d|xiaomi|phone case|screen protector)\b", re.I), "telefon, akıllı telefon, telefon kılıfı, ekran koruyucu", "D06_ELEKTRONIK", "telefoncu,elektronik"),
    (re.compile(r"\b(camera|lens|tripod|drone|gopro|instax|microphone|webcam)\b", re.I), "kamera, fotoğraf makinesi, lens, drone, tripod, mikrofon", "D21_MUZIK_FOTOGRAF", "fotograf,elektronik"),
    (re.compile(r"\b(guitar|piano|keyboard piano|violin|drum|ukulele|amplifier)\b", re.I), "gitar, piyano, müzik aleti, keman, bateri", "D21_MUZIK_FOTOGRAF", "muzik"),
    (re.compile(r"\b(sneaker|running shoe|boot|sandal|slipper|clog|loafer|heel|shoe)\b", re.I), "ayakkabı, spor ayakkabı, sneaker, bot, terlik", "D05_GIYIM_AYAKKABI", "ayakkabi,spor"),
    (re.compile(r"\b(jacket|coat|shirt|t-shirt|sweater|hoodie|jeans|pants|dress|skirt|suit|sock|underwear|pajama|sunglass|wallet|belt|backpack|luggage)\b", re.I), "giyim, kıyafet, mont, gömlek, kazak, pantolon, elbise, çanta, valiz", "D05_GIYIM_AYAKKABI", "giyim,avm,canta"),
    (re.compile(r"\b(ring|necklace|bracelet|earring|diamond|gold|silver|jewelry)\b", re.I), "takı, yüzük, kolye, bileklik, küpe, altın, gümüş, pırlanta", "D18_SAAT_KUYUM_OPTIK", "kuyumcu"),
    (re.compile(r"\b(refrigerator|washer|washing machine|dryer|dishwasher|microwave|air conditioner|oven|freezer|air fryer|espresso|coffee maker|blender|toaster|kettle|iron)\b", re.I), "beyaz eşya, buzdolabı, çamaşır makinesi, bulaşık makinesi, airfryer, kahve makinesi, ütü", "D16_BEYAZ_ESYA", "beyaz_esya,elektronik,zuccaciye"),
    (re.compile(r"\b(mattress|pillow|bedding|sheet|comforter|curtain|rug|carpet|sofa|chair|desk|table|shelf|lamp|chandelier|towel)\b", re.I), "mobilya, yatak, yastık, nevresim, perde, halı, koltuk, masa, sandalye, lamba, avize, havlu", "D17_MOBILYA_TEKSTIL", "mobilya,perde"),
    (re.compile(r"\b(drill|screwdriver|wrench|hammer|saw|pliers|tape|glue|silicone|bulb|led light|lock|faucet|shower head|paint|screw|bolt|nail)\b", re.I), "hırdavat, matkap, el aleti, yapıştırıcı, silikon, ampul, kilit, musluk, boya, vida, cıvata", "D08_YAPI_OTO", "yapi_market,hirdavat,tesisat,elektrik,boya"),
    (re.compile(r"\b(motor oil|wiper|tire|brake|car battery|dash cam|helmet|motorcycle|antifreeze|car wash)\b", re.I), "oto yedek parça, motor yağı, silecek, lastik, balata, akü, motosiklet kaskı", "D08_YAPI_OTO", "oto_parca,oto_servis,bisiklet"),
    (re.compile(r"\b(shampoo|conditioner|deodorant|perfume|cologne|sunscreen|serum|moisturizer|cleanser|mascara|lipstick|foundation|toothpaste|toothbrush|razor|hair dryer)\b", re.I), "kozmetik, şampuan, deodorant, parfüm, güneş kremi, cilt bakımı, makyaj, diş macunu, tıraş", "D03_KOZMETIK", "kozmetik,eczane"),
    (re.compile(r"\b(vitamin|magnesium|omega|collagen|probiotic|bandage|thermometer|blood pressure|glucose|incontinence|supplement)\b", re.I), "eczane, vitamin, takviye, medikal, tansiyon, ateş ölçer, yara bandı", "D07_ECZANE_SAGLIK", "eczane"),
    (re.compile(r"\b(detergent|dish soap|laundry|trash bag|foil|parchment|water filter|brita|mop|sponge|thermos|tumbler|cookware|pan|pot)\b", re.I), "temizlik, deterjan, çöp poşeti, su filtresi, mop, termos, tava, tencere, mutfak", "D04_EV_TEMIZLIK", "market,zuccaciye"),
    (re.compile(r"\b(cat food|dog food|cat litter|bird food|aquarium|fish food|leash|pet bed)\b", re.I), "evcil hayvan, kedi maması, köpek maması, kedi kumu, kuş yemi, akvaryum", "D11_EVCIL_HAYVAN", "petshop,market"),
    (re.compile(r"\b(diaper|stroller|crib|baby bottle|pacifier|baby monitor|car seat|wipes)\b", re.I), "bebek, bebek bezi, bebek arabası, puset, beşik, biberon, emzik", "D10_ANNE_BEBEK", "bebek,market"),
    (re.compile(r"\b(tent|sleeping bag|camping|yoga mat|dumbbell|bicycle|bike|scooter|goggles|tennis|football|protein|creatine)\b", re.I), "spor, kamp, çadır, yoga matı, dambıl, bisiklet, scooter, protein", "D12_SPOR_OUTDOOR", "spor,bisiklet"),
    (re.compile(r"\b(lego|puzzle|board game|doll|action figure|hot wheels|pen|pencil|notebook|printer ink|toner|moving box|gift card)\b", re.I), "oyuncak, lego, kutu oyunu, kırtasiye, kalem, defter, kartuş, koli, hediye kartı", "D09_KITAP_KIRTASIYE", "oyuncak,kirtasiye,kitapci"),
    (re.compile(r"\b(yarn|sewing|needle|button|zipper|acrylic paint|canvas|glue gun|clay|crochet)\b", re.I), "tuhafiye, örgü ipi, dikiş, boya, tuval, silikon tabancası, sanat", "D20_TUHAFIYE_SANAT", "tuhafiye,kirtasiye"),
]


def clean_title(s: str) -> str:
    s = re.sub(r"[\r\n\t]+", " ", s or "")
    s = re.sub(r"\s{2,}", " ", s).strip()
    # Trim ultra-long SEO stuffing titles cleanly at comma/dash/pipe around ~110 chars
    if len(s) > 115:
        cut = re.split(r"\s+[|\-–—]\s+|,\s+(?:for|with|compatible|ideal|perfect)\b", s, maxsplit=1, flags=re.I)[0].strip()
        s = cut if len(cut) >= 18 else s[:115].rsplit(" ", 1)[0]
    return s[:120]


def norm_key(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", (s or "").lower())


def process_category(cat_tuple):
    cat_name, def_dom, def_stores, min_ratings, max_keep = cat_tuple
    url = f"{BASE_URL}/meta_{cat_name}.jsonl.gz"
    cmd = f'curl -fsSL --retry 3 "{url}" | gzip -dc'
    proc = subprocess.Popen(cmd, shell=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace")

    # Min-heap of size max_keep ordered by (rating_number, avg_rating, tie_breaker, record)
    heap = []
    seen_dedup = set()
    scanned = kept_candidates = blocked = 0

    for line in proc.stdout:
        scanned += 1
        try:
            obj = json.loads(line)
        except Exception:
            continue
        rnum = int(obj.get("rating_number") or 0)
        if rnum < min_ratings:
            continue
        title_raw = obj.get("title") or ""
        if not title_raw or len(title_raw) < 4:
            continue
        if BLOCK_RE.search(title_raw):
            blocked += 1
            continue
        title = clean_title(title_raw)
        details = obj.get("details") or {}
        brand = (details.get("Brand") or details.get("Manufacturer") or obj.get("store") or "").strip()
        brand = re.sub(r"^(Visit the |Brand:\s*)", "", brand, flags=re.I)
        brand = re.sub(r"\s+Store$", "", brand, flags=re.I).strip()[:50]

        dk = (norm_key(brand)[:18], norm_key(title)[:36])
        if dk in seen_dedup:
            continue
        seen_dedup.add(dk)

        asin = (obj.get("parent_asin") or "").strip()
        avg_r = float(obj.get("average_rating") or 0.0)
        price = obj.get("price")
        price_str = f"{price:.2f}" if isinstance(price, (int, float)) else ""
        cats = obj.get("categories") or []
        subcat = (cats[-1] if cats else obj.get("main_category") or cat_name)[:60]
        imgs = obj.get("images") or []
        img_url = ""
        if imgs and isinstance(imgs[0], dict):
            img_url = (imgs[0].get("large") or imgs[0].get("hi_res") or imgs[0].get("thumb") or "")[:200]

        # Turkish search tag & domain refinement
        dom_id = def_dom
        stores = def_stores
        tr_tags = []
        blob = f"{title} {subcat}"
        for rx, tags, ov_dom, ov_stores in TR_TAG_RULES:
            if rx.search(blob):
                tr_tags.append(tags)
                if len(tr_tags) == 1:
                    dom_id = ov_dom
                    stores = ov_stores
                if len(tr_tags) >= 2:
                    break
        tr_tag_str = ", ".join(dict.fromkeys(t.strip() for grp in tr_tags for t in grp.split(",")))[:120]

        sku = f"PKH-MG-{asin}" if asin else f"PKH-MG-{hashlib.sha1(f'{brand}|{title}'.encode()).hexdigest()[:10].upper()}"
        fam_k = f"{dom_id}|{dk[0]}|{dk[1][:22]}"
        fam = f"PKH-MGF-{100000 + (int(hashlib.sha1(fam_k.encode()).hexdigest()[:8], 16) % 899999)}"
        pop = min(99, 55 + int(min(44, (rnum ** 0.35) * 2.2)))

        rec = (sku, fam, asin, f"MegaCatalog ({cat_name})", dom_id, subcat, brand, title, tr_tag_str, stores, rnum, round(avg_r, 1), price_str, pop, img_url)
        kept_candidates += 1
        item = (rnum, avg_r, kept_candidates, rec)
        if len(heap) < max_keep:
            heapq.heappush(heap, item)
        elif item > heap[0]:
            heapq.heapreplace(heap, item)

    proc.wait()
    top_rows = [x[3] for x in sorted(heap, reverse=True)]
    print(f"CAT_DONE {cat_name:28s}: scanned={scanned:8d} eligible={kept_candidates:7d} kept={len(top_rows):6d} blocked={blocked}", flush=True)
    return cat_name, scanned, blocked, top_rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--workers", type=int, default=4)
    args = ap.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    out_gz = out_dir / "mega_consumer_skus.csv.gz"

    summary = {"total_scanned": 0, "total_blocked": 0, "total_kept": 0, "by_category": {}}
    seen_skus = set()

    with gzip.open(out_gz, "wt", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow([
            "sku_code", "family_sku", "asin", "source", "domain_id", "sub_category",
            "brand", "display_name", "tr_search_tags", "store_types",
            "review_count", "avg_rating", "ref_price_usd", "popularity", "image_url"
        ])
        with ThreadPoolExecutor(max_workers=args.workers) as ex:
            futs = [ex.submit(process_category, c) for c in CATEGORIES]
            for fut in as_completed(futs):
                cname, sc, bl, rows = fut.result()
                summary["total_scanned"] += sc
                summary["total_blocked"] += bl
                written = 0
                for row in rows:
                    if row[0] in seen_skus:
                        continue
                    seen_skus.add(row[0])
                    w.writerow(row)
                    written += 1
                summary["total_kept"] += written
                summary["by_category"][cname] = {"scanned": sc, "kept": written}

    summary["file_mb"] = round(out_gz.stat().st_size / (1024 * 1024), 2)
    (out_dir / "mega_summary.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    print("MEGA_SUMMARY:", json.dumps({k: v for k, v in summary.items() if k != "by_category"}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
