"""Pakhet Master Database v2 Builder — Turkey-Customized Consumer Master DB + Global Archive.

Combines ALL 4 real data layers into ONE unified relational SQLite Master DB +
3 Microsoft Excel-verified workbooks (Zero B2B/industrial garbage in active TR tables;
global datasets safely preserved in archive tables & data_master/archive_global/):

  1. 14 Real Human Spending Domains (TÜİK COICOP-2018 + ETBİS + Street Reality)
  2. Pakhet Core (624) + Multi-Variant Families (79) + 14-Domain Curated Brand/Model/Dish SKUs (~1,700+)
  3. Real EAN-13 Barcoded Consumer SKUs from OpenFoodFacts (3.8M) + OpenBeautyFacts (86K) +
     OpenProductsFacts (52K) + OpenPetFoodFacts (16K) filtered to Turkey + TR-Shelf Brands (~100K+)
  4. ALL 520,733 Real 81-Province Turkey Shops (OSM + Overture/Foursquare), each matched to its
     normalized Stok_Profil_ID (CHAIN:* / TYPE:*) + Brand-prefixed Display Name
  5. Live Supabase cloud_events snapshot
  6. Preserved Global Archive table (arsiv_global_taksonomi = 5,162 Google Taxonomy TR+EN rows)
     + GitHub Release global_openfacts_archive.csv.gz reference (NOTHING deleted!)

Usage:
  python pipeline/build_master_db_v2.py \
    --openfacts-csv data_master/tr_openfacts_skus.csv.gz \
    --places-csv data_master/turkey_all_places.csv.gz
"""
import argparse
import csv
import gzip
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, r"C:\Users\bbatmaz\.cache\pakhet-tools\pydeps")
sys.path.insert(0, str(ROOT / "pipeline"))

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from tr_consumer_catalog import DOMAINS, generate_curated_rows

DATA_DIR = ROOT / "data_master"
ARCHIVE_DIR = DATA_DIR / "archive_global"
DESK = Path(r"C:\Users\bbatmaz\Desktop")


XL_BAD_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


def clean_xl(v):
    if isinstance(v, str):
        s = XL_BAD_RE.sub("", v)
        if s.startswith(("=", "+", "-", "@")):
            s = "'" + s  # prevent accidental Excel formula parse error on weird product names
        return s[:30000]
    return v


def tr_norm(s: str) -> str:
    return (s or "").replace("İ", "i").replace("I", "ı").lower().translate(
        str.maketrans("çğıöşü", "cgiosu")
    )


def extract_pakhet_js_data():
    script = r"""
import { PRODUCTS, CATEGORIES } from './src/data/catalog.js';
import { SKU_BY_PRODUCT_ID } from './src/data/skuFamilies.js';
import { stableSkuCode } from './src/lib/skuEngine.js';
import { CHAINS, CORE, SOURCE_CHECKED } from './src/data/assortment.js';

const out = {
  checked: SOURCE_CHECKED,
  categories: Object.entries(CATEGORIES).map(([id, c]) => ({ id, name: c.name, food: Boolean(c.food) })),
  products: PRODUCTS.map(p => {
    const fam = SKU_BY_PRODUCT_ID[p.id];
    const baseSku = stableSkuCode(p.id);
    return {
      sku: `PKH-TR-${baseSku}`,
      legacy_code: baseSku,
      id: p.id,
      name: p.name,
      cats: p.cats || [],
      syn: p.syn || [],
      has_variants: Boolean(fam),
      family_category: fam?.category || '',
      brands: fam ? (fam.brands || []).map(b => b.name) : [],
      variants: fam ? (fam.variants || []).map(v => ({
        sku: `PKH-TR-${fam.code}${v.suffix.toUpperCase()}`,
        legacy_code: `${fam.code}${v.suffix}`,
        label: v.label,
        terms: v.terms || [],
      })) : [],
    };
  }),
  chains: CHAINS.map(ch => ({
    profile_id: `CHAIN:${ch.id}`,
    name: ch.id,
    aliases: ch.ad || [],
    cat: ch.tur,
    source: ch.kaynak === 'site' ? 'Web Sitesi' : 'Dükkan Türü',
    url: ch.url || '',
    checked: ch.tarih || SOURCE_CHECKED,
    weekly: Boolean(ch.aktuel),
    products: ch.urun || [],
  })),
  core: CORE,
};
process.stdout.write(JSON.stringify(out));
"""
    r = subprocess.run(["node", "--input-type=module", "-e", script], cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8", check=True)
    return json.loads(r.stdout)


def fetch_supabase_live():
    props = {}
    lp = ROOT / "local.properties"
    if lp.is_file():
        for line in lp.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.strip().split("=", 1)
                props[k.strip()] = v.strip()
    url, key = props.get("PAKHET_SUPABASE_URL"), props.get("PAKHET_SUPABASE_ANON_KEY")
    if not url or not key:
        return []
    hdrs = {"apikey": key, "Authorization": f"Bearer {key}"}
    try:
        req = urllib.request.Request(
            f"{url}/rest/v1/cloud_events?select=id,type,tile_key,place_id,product_id,help_id,body,created_at&order=created_at.desc&limit=500",
            headers=hdrs,
        )
        with urllib.request.urlopen(req, timeout=8) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception:
        return []


def map_pakhet_cat_to_domain(cats):
    cset = set(cats or [])
    if cset & {"kebapci", "donerci", "corbaci", "firin", "pastane", "kafe", "tatlici", "restoran", "pideci", "borekci", "burgerci", "sokak_lezzeti", "balikci", "kasap", "manav", "kuruyemis", "aktar", "meze"}:
        return "D02_YEME_ICME"
    if cset & {"kozmetik"}:
        return "D03_KOZMETIK"
    if cset & {"eczane", "medikal"}:
        return "D07_ECZANE_SAGLIK"
    if cset & {"ayakkabi", "giyim", "canta", "optik"}:
        return "D05_GIYIM_AYAKKABI"
    if cset & {"elektronik", "telefoncu", "bilgisayar"}:
        return "D06_ELEKTRONIK"
    if cset & {"yapi_market", "hirdavat", "oto_parca", "oto_bakim", "elektrikci"}:
        return "D08_YAPI_OTO"
    if cset & {"kirtasiye", "kitapci", "oyuncak", "muzik", "gazete_bayi"}:
        return "D09_KITAP_KIRTASIYE"
    if cset & {"bebek"}:
        return "D10_ANNE_BEBEK"
    if cset & {"petshop"}:
        return "D11_EVCIL_HAYVAN"
    if cset & {"spor", "outdoor"}:
        return "D12_SPOR_OUTDOOR"
    if cset & {"cicekci", "hediyelik"}:
        return "D13_HEDIYE_CICEK"
    if cset & {"cilingir", "terzi", "lostra", "kuru_temizleme", "saatci"}:
        return "D14_GUNLUK_HIZMET"
    if cset & {"zuccaciye", "ev_dekor", "temizlik"}:
        return "D04_EV_TEMIZLIK"
    return "D01_SUPERMARKET"


def preserve_global_archive_files():
    ARCHIVE_DIR.mkdir(parents=True, exist_ok=True)
    for fn in ("google_tax_tr.txt", "google_tax_en.txt", "obf.csv.gz", "opf.csv.gz", "opff.csv.gz"):
        src = DATA_DIR / fn
        dst = ARCHIVE_DIR / fn
        if src.is_file() and not dst.is_file():
            shutil.copy2(src, dst)
    (ARCHIVE_DIR / "ARCHIVE_INFO.txt").write_text(
        "Pakhet Global Data Archive (Preserved for Future International Rollout)\n"
        "- google_tax_tr.txt / google_tax_en.txt: Official Google Product Taxonomy (5,595 lines)\n"
        "- obf.csv.gz / opf.csv.gz / opff.csv.gz: Global OpenBeautyFacts, OpenProductsFacts, OpenPetFoodFacts dumps\n"
        "- Cloud Release Asset (global_openfacts_archive.csv.gz): Full global OpenFoodFacts+Beauty+Products+PetFood archive\n"
        "  URL: https://github.com/batmazlabs/pakhet/releases/tag/master-catalog-latest\n",
        encoding="utf-8",
    )


def load_google_tax_archive():
    tr_p = ARCHIVE_DIR / "google_tax_tr.txt"
    en_p = ARCHIVE_DIR / "google_tax_en.txt"
    if not tr_p.is_file():
        tr_p = DATA_DIR / "google_tax_tr.txt"
    if not en_p.is_file():
        en_p = DATA_DIR / "google_tax_en.txt"
    if not tr_p.is_file():
        return []
    en_map = {}
    if en_p.is_file():
        for line in en_p.read_text(encoding="utf-8", errors="replace").splitlines():
            m = re.match(r"^(\d+)\s*-\s*(.+)$", line.strip())
            if m:
                en_map[int(m.group(1))] = m.group(2).strip()
    out = []
    for line in tr_p.read_text(encoding="utf-8", errors="replace").splitlines():
        m = re.match(r"^(\d+)\s*-\s*(.+)$", line.strip())
        if not m:
            continue
        tid = int(m.group(1))
        path_tr = m.group(2).strip()
        path_en = en_map.get(tid, "")
        parts = [x.strip() for x in path_tr.split(">")]
        out.append((tid, parts[0] if parts else "", parts[-1] if parts else "", len(parts), path_tr, path_en))
    return out


def style_sheet(wb, title, headers, rows, widths):
    ws = wb.create_sheet(title=title)
    hdr_font = Font(name="Calibri", size=11, bold=True, color="FCF7F8")
    hdr_fill = PatternFill("solid", fgColor="A31621")
    body_font = Font(name="Calibri", size=10, color="241317")
    alt_fill = PatternFill("solid", fgColor="FDF5F6")
    thin = Side(border_style="thin", color="E8D8DA")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    ws.append(headers)
    for ci in range(1, len(headers) + 1):
        c = ws.cell(row=1, column=ci)
        c.font = hdr_font
        c.fill = hdr_fill
        c.alignment = Alignment(vertical="center", horizontal="left")
        c.border = border
    ws.row_dimensions[1].height = 24

    for ri, row in enumerate(rows, start=2):
        ws.append(row)
        if len(rows) <= 6000:
            use_alt = (ri % 2 == 0)
            for ci in range(1, len(headers) + 1):
                c = ws.cell(row=ri, column=ci)
                c.font = body_font
                if use_alt:
                    c.fill = alt_fill
                c.border = border
                c.alignment = Alignment(vertical="center", horizontal="left")

    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:{get_column_letter(len(headers))}{len(rows) + 1}"
    return ws


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--openfacts-csv", required=True, help="tr_openfacts_skus.csv.gz")
    ap.add_argument("--places-csv", required=True, help="turkey_all_places.csv.gz")
    ap.add_argument("--summary-json", default="", help="Optional openfacts_summary.json")
    args = ap.parse_args()

    preserve_global_archive_files()
    pk = extract_pakhet_js_data()
    live_events = fetch_supabase_live()
    curated_rows = generate_curated_rows()
    tax_archive = load_google_tax_archive()

    of_summary = {}
    if args.summary_json and os.path.isfile(args.summary_json):
        of_summary = json.loads(Path(args.summary_json).read_text(encoding="utf-8"))

    cat_name = {c["id"]: c["name"] for c in pk["categories"]}
    domain_name_map = {d[0]: d[1] for d in DOMAINS}
    prod_by_id = {p["id"]: p for p in pk["products"]}

    # ---- 1. Build Curated + Pakhet Core TR SKU Rows ----
    tr_core_rows = []
    seen_skus = set()

    # 1a. Pakhet Core & 21 Multi-Variant Families (live in app v3.7.0)
    for p in pk["products"]:
        dom_id = map_pakhet_cat_to_domain(p["cats"])
        cats_tr = ", ".join(cat_name.get(c, c) for c in p["cats"])
        if p["sku"] not in seen_skus:
            seen_skus.add(p["sku"])
            tr_core_rows.append([
                p["sku"], p["legacy_code"], "Pakhet Uygulama Çekirdek", "TR_UYGULAMA_CEKIRDEK",
                dom_id, domain_name_map[dom_id], p["family_category"] or (cat_name.get(p["cats"][0], "Genel") if p["cats"] else "Genel"),
                ", ".join(p["brands"]), p["name"],
                f"Aile ({len(p['variants'])} çeşit)" if p["variants"] else "Tekil",
                cats_tr, ", ".join(p["syn"]), ""
            ])
        for v in p["variants"]:
            if v["sku"] not in seen_skus:
                seen_skus.add(v["sku"])
                tr_core_rows.append([
                    v["sku"], v["legacy_code"], "Pakhet Uygulama Varyant", "TR_UYGULAMA_CEKIRDEK",
                    dom_id, domain_name_map[dom_id], p["family_category"] or "Varyant",
                    ", ".join(p["brands"]), f"{p['name']} · {v['label']}", v["label"],
                    cats_tr, ", ".join(v["terms"]), ""
                ])

    # 1b. 14-Domain Curated Turkey Consumer Brand/Model/Local Dish Catalog
    for cr in curated_rows:
        if cr["sku_code"] in seen_skus:
            continue
        seen_skus.add(cr["sku_code"])
        st_tr = ", ".join(cat_name.get(c.strip(), c.strip()) for c in cr["store_types"].split(",") if c.strip())
        tr_core_rows.append([
            cr["sku_code"], cr["short_code"], cr["source"], cr["match_tier"],
            cr["domain_id"], cr["domain_name"], cr["sub_category"],
            cr["brand"], cr["product_name"], cr["variant_or_qty"],
            st_tr, cr["aliases"], cr["barcode"]
        ])

    # ---- 2. Store Categories + 157 Chain Profiles ----
    store_cat_rows = []
    for c in pk["categories"]:
        core_list = pk["core"].get(c["id"], [])
        store_cat_rows.append([
            f"TYPE:{c['id']}", "Dükkan Türü", c["id"], c["name"],
            "Yeme-İçme" if c["food"] else "Perakende / Hizmet",
            "Çekirdek Katalog", "", len(core_list), ""
        ])
    for ch in pk["chains"]:
        store_cat_rows.append([
            ch["profile_id"], "Zincir Mağaza", ch["cat"], ch["name"],
            cat_name.get(ch["cat"], ch["cat"]),
            ch["source"], ch["url"], len(ch["products"]), ", ".join(ch["aliases"])
        ])

    # ---- 3. Normalized Profile x SKU Stock Mappings ----
    profile_sku_rows = []
    for ch in pk["chains"]:
        for pid in ch["products"]:
            pr = prod_by_id.get(pid)
            if not pr:
                continue
            v_codes = " | ".join(f"{v['sku']} ({v['label']})" for v in pr["variants"])
            profile_sku_rows.append([
                ch["profile_id"], ch["name"], "Zincir", ch["source"],
                pr["sku"], pr["legacy_code"], pid, pr["name"], v_codes, "Tahmini Reyon"
            ])
    for cat_id, pids in pk["core"].items():
        for pid in pids:
            pr = prod_by_id.get(pid)
            if not pr:
                continue
            v_codes = " | ".join(f"{v['sku']} ({v['label']})" for v in pr["variants"])
            profile_sku_rows.append([
                f"TYPE:{cat_id}", cat_name.get(cat_id, cat_id), "Dükkan Türü", "Çekirdek Tür",
                pr["sku"], pr["legacy_code"], pid, pr["name"], v_codes, "Tahmini Tür"
            ])

    # ---- 4. Live Supabase Events ----
    live_rows = []
    for ev in live_events:
        body = ev.get("body") or {}
        live_rows.append([
            ev.get("id", ""), ev.get("type", ""), ev.get("tile_key", ""),
            ev.get("place_id") or "", ev.get("product_id") or "",
            json.dumps(body, ensure_ascii=False)[:240], ev.get("created_at", "")
        ])

    # ---- 5. Build SQLite Master Database (Pakhet_Master_Database.sqlite) ----
    sqlite_proj = ROOT / "Pakhet_Master_Database.sqlite"
    if sqlite_proj.exists():
        sqlite_proj.unlink()
    con = sqlite3.connect(str(sqlite_proj))
    con.execute("PRAGMA journal_mode=OFF;")
    con.execute("PRAGMA synchronous=OFF;")
    cur = con.cursor()
    cur.executescript("""
      CREATE TABLE urun_kategorileri_14_dikey (
        dikey_id TEXT PRIMARY KEY,
        dikey_adi TEXT,
        kapsam_aciklama TEXT,
        ilgili_dukkan_turleri TEXT
      );
      CREATE TABLE tr_cekirdek_skular (
        sku_kodu TEXT PRIMARY KEY, kisa_kod TEXT, kaynak TEXT, eslesme_seviyesi TEXT,
        dikey_id TEXT, dikey_adi TEXT, alt_kategori TEXT, marka TEXT, urun_adi TEXT,
        varyant_veya_gramaj TEXT, dukkan_turleri TEXT, arama_esanlamlilari TEXT, barkod TEXT
      );
      CREATE TABLE tr_barkodlu_skular (
        sku_kodu TEXT PRIMARY KEY, barkod TEXT, kaynak TEXT, eslesme_seviyesi TEXT,
        dikey_id TEXT, dikey_adi TEXT, alt_kategori TEXT, marka TEXT, urun_adi TEXT,
        gramaj TEXT, dukkan_turleri TEXT, magaza_etiketi TEXT, ulke TEXT
      );
      CREATE TABLE dukkan_kategorileri_ve_profiller (
        stok_profil_id TEXT PRIMARY KEY, profil_tipi TEXT, tur_kodu TEXT, ad TEXT,
        grup TEXT, veri_kaynagi TEXT, kaynak_url TEXT,
        cekirdek_sku_sayisi INTEGER, isim_kaliplari TEXT
      );
      CREATE TABLE profil_sku_stok (
        stok_profil_id TEXT, profil_adi TEXT, profil_tipi TEXT, kaynak TEXT,
        sku_kodu TEXT, kisa_kod TEXT, urun_id TEXT, urun_adi TEXT,
        varyant_kodlari TEXT, stok_turu TEXT
      );
      CREATE TABLE turkiye_dukkanlari (
        place_id TEXT PRIMARY KEY, dukkan_adi TEXT, marka TEXT, tam_gorunen_ad TEXT,
        dukkan_turu_kodu TEXT, dukkan_turu_adi TEXT, stok_profil_id TEXT,
        enlem REAL, boylam REAL, mahalle TEXT, ilce TEXT, adres TEXT,
        calisma_saatleri TEXT, kaynak_kodu INTEGER
      );
      CREATE TABLE canli_teyitli_olaylar (
        event_id TEXT PRIMARY KEY, olay_tipi TEXT, tile_key TEXT,
        place_id TEXT, product_id TEXT, detay_json TEXT, created_at TEXT
      );
      CREATE TABLE arsiv_global_taksonomi (
        tax_id INTEGER PRIMARY KEY, kok_l1 TEXT, yaprak_adi TEXT, derinlik INTEGER,
        tam_yol_tr TEXT, tam_yol_en TEXT
      );

      CREATE VIEW v_tum_tr_skular AS
        SELECT sku_kodu, barkod, kaynak, eslesme_seviyesi, dikey_id, dikey_adi, alt_kategori, marka, urun_adi, varyant_veya_gramaj AS gramaj_varyant, dukkan_turleri
        FROM tr_cekirdek_skular
        UNION ALL
        SELECT sku_kodu, barkod, kaynak, eslesme_seviyesi, dikey_id, dikey_adi, alt_kategori, marka, urun_adi, gramaj AS gramaj_varyant, dukkan_turleri
        FROM tr_barkodlu_skular;

      CREATE VIEW v_dukkan_ici_skular AS
        SELECT d.place_id, d.tam_gorunen_ad, d.dukkan_turu_adi, d.ilce, d.mahalle,
               d.stok_profil_id, p.sku_kodu, p.urun_adi, p.varyant_kodlari, p.stok_turu
        FROM turkiye_dukkanlari d
        JOIN profil_sku_stok p ON p.stok_profil_id = d.stok_profil_id;

      CREATE VIEW v_dikey_sku_ozeti AS
        SELECT dikey_id, dikey_adi, COUNT(*) AS toplam_sku
        FROM v_tum_tr_skular
        GROUP BY dikey_id, dikey_adi
        ORDER BY toplam_sku DESC;
    """)

    cur.executemany("INSERT OR REPLACE INTO urun_kategorileri_14_dikey VALUES (?,?,?,?)", DOMAINS)
    cur.executemany("INSERT OR REPLACE INTO tr_cekirdek_skular VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", tr_core_rows)
    cur.executemany("INSERT OR REPLACE INTO dukkan_kategorileri_ve_profiller VALUES (?,?,?,?,?,?,?,?,?)", store_cat_rows)
    cur.executemany("INSERT INTO profil_sku_stok VALUES (?,?,?,?,?,?,?,?,?,?)", profile_sku_rows)
    cur.executemany("INSERT OR REPLACE INTO canli_teyitli_olaylar VALUES (?,?,?,?,?,?,?)", live_rows)
    cur.executemany("INSERT OR REPLACE INTO arsiv_global_taksonomi VALUES (?,?,?,?,?,?)", tax_archive)

    # ---- 6. Stream Real Barcoded TR Open*Facts SKUs -> SQLite + Workbook #2 (Pakhet_TR_Barkodlu_Tum_Urunler.xlsx) ----
    wb_bar = openpyxl.Workbook(write_only=True)
    ws_bar = wb_bar.create_sheet(title="TR_Barkodlu_Tum_Urunler")
    ws_bar.append([
        "Optimize SKU Kodu", "EAN Barkod", "Veri Kaynağı", "Türkiye Eşleşme Seviyesi",
        "Dikey Kodu", "Tüketim Dikey Adı", "Alt Kategori", "Marka", "Ürün Adı",
        "Gramaj / Miktar", "Satıldığı Dükkan Türleri", "Mağaza Etiketi", "Ülke"
    ])
    bar_loaded = 0
    bar_by_tier = {}
    bar_by_source = {}
    bar_by_domain = {}
    batch = []
    opener = gzip.open if args.openfacts_csv.endswith(".gz") else open
    with opener(args.openfacts_csv, "rt", encoding="utf-8", errors="replace", newline="") as f:
        rdr = csv.DictReader(f)
        for row in rdr:
            rec = (
                row["sku_code"], row["barcode"], row["source"], row["match_tier"],
                row["domain_id"], row["domain_name"], row["sub_category"], row["brand"],
                row["product_name"], row["quantity"], row["store_types"], row["stores_tag"], row["countries"]
            )
            batch.append(rec)
            ws_bar.append([clean_xl(x) for x in rec])
            bar_loaded += 1
            bar_by_tier[row["match_tier"]] = bar_by_tier.get(row["match_tier"], 0) + 1
            bar_by_source[row["source"]] = bar_by_source.get(row["source"], 0) + 1
            bar_by_domain[row["domain_id"]] = bar_by_domain.get(row["domain_id"], 0) + 1
            if len(batch) >= 20000:
                cur.executemany("INSERT OR REPLACE INTO tr_barkodlu_skular VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", batch)
                batch.clear()
    if batch:
        cur.executemany("INSERT OR REPLACE INTO tr_barkodlu_skular VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", batch)
        batch.clear()

    bar_xlsx_proj = ROOT / "Pakhet_TR_Barkodlu_Tum_Urunler.xlsx"
    bar_xlsx_desk = DESK / "Pakhet_TR_Barkodlu_Tum_Urunler.xlsx"
    wb_bar.save(str(bar_xlsx_proj))
    shutil.copy2(bar_xlsx_proj, bar_xlsx_desk)
    print(f"BARCODED_XLSX_OK: {bar_xlsx_desk} ({bar_xlsx_desk.stat().st_size // 1024} KB, {bar_loaded} SKUs)", flush=True)

    # ---- 7. Stream ALL 520,733 Turkey Shops -> SQLite + Workbook #3 (Pakhet_TR_Tum_Dukkanlar_81_Il.xlsx) ----
    chain_rules = []
    for ch in pk["chains"]:
        pats = [tr_norm(ch["name"])] + [tr_norm(a) for a in ch.get("aliases", [])]
        pats = [p for p in dict.fromkeys(pats) if len(p) >= 2]
        chain_rules.append((ch["profile_id"], ch["name"], ch["cat"], [re.compile(r"(?:^|[^a-z0-9])" + re.escape(p) + r"(?:$|[^a-z0-9])") for p in pats]))
    rules_by_cat = {}
    for item in chain_rules:
        rules_by_cat.setdefault(item[2], []).append(item)

    def match_shop(name, brand, cat):
        nb = tr_norm(f"{brand} {name}")
        for prof_id, cname, _ccat, regexes in rules_by_cat.get(cat, ()):
            if any(rx.search(nb) for rx in regexes):
                b_disp = brand.strip() or cname
                disp = name if tr_norm(b_disp) in tr_norm(name) else f"{b_disp} — {name}"
                return prof_id, disp
        b_disp = brand.strip()
        disp = name if (not b_disp or tr_norm(b_disp) in tr_norm(name)) else f"{b_disp} — {name}"
        return f"TYPE:{cat}", disp

    wb_shops = openpyxl.Workbook(write_only=True)
    ws_shops = wb_shops.create_sheet(title="Turkiye_Tum_Dukkanlar_81_Il")
    ws_shops.append([
        "Dükkan ID", "Tam Görünen Ad", "Ham Ad", "Marka", "Dükkan Türü Kodu",
        "Dükkan Türü", "Stok Profil ID", "İlçe", "Mahalle", "Enlem", "Boylam",
        "Adres", "Çalışma Saatleri", "Veri Kaynağı"
    ])
    src_map = {1: "OSM", 2: "Overture/Foursquare", 3: "OSM + Overture"}
    shops_loaded = 0
    chain_matched = 0
    s_batch = []
    s_open = gzip.open if args.places_csv.endswith(".gz") else open
    with s_open(args.places_csv, "rt", encoding="utf-8", errors="replace", newline="") as f:
        rdr = csv.DictReader(f)
        for row in rdr:
            name = row.get("name", "")
            brand = row.get("brand", "")
            cat = row.get("cat", "")
            prof_id, disp = match_shop(name, brand, cat)
            if prof_id.startswith("CHAIN:"):
                chain_matched += 1
            cat_tr = cat_name.get(cat, cat)
            lat_v = float(row["lat"])
            lon_v = float(row["lon"])
            src_i = int(row.get("src") or 0)
            s_batch.append((
                row["id"], name, brand, disp, cat, cat_tr, prof_id,
                lat_v, lon_v, row.get("mahalle", ""), row.get("ilce", ""),
                row.get("addr", ""), row.get("hours", ""), src_i,
            ))
            ws_shops.append([clean_xl(x) for x in [
                row["id"], disp, name, brand, cat, cat_tr, prof_id,
                row.get("ilce", ""), row.get("mahalle", ""), lat_v, lon_v,
                row.get("addr", ""), row.get("hours", ""), src_map.get(src_i, str(src_i))
            ]])
            shops_loaded += 1
            if len(s_batch) >= 25000:
                cur.executemany("INSERT OR REPLACE INTO turkiye_dukkanlari VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", s_batch)
                s_batch.clear()
    if s_batch:
        cur.executemany("INSERT OR REPLACE INTO turkiye_dukkanlari VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", s_batch)
        s_batch.clear()

    # Create helpful SQLite indexes AFTER bulk insert (much faster)
    cur.executescript("""
      CREATE INDEX idx_bar_brand ON tr_barkodlu_skular(marka);
      CREATE INDEX idx_bar_dom ON tr_barkodlu_skular(dikey_id);
      CREATE INDEX idx_bar_tier ON tr_barkodlu_skular(eslesme_seviyesi);
      CREATE INDEX idx_core_dom ON tr_cekirdek_skular(dikey_id);
      CREATE INDEX idx_prof_sku ON profil_sku_stok(stok_profil_id, sku_kodu);
      CREATE INDEX idx_dukkan_prof ON turkiye_dukkanlari(stok_profil_id);
      CREATE INDEX idx_dukkan_ilce ON turkiye_dukkanlari(ilce);
      CREATE INDEX idx_dukkan_tur ON turkiye_dukkanlari(dukkan_turu_kodu);
    """)
    con.commit()
    con.close()

    shops_xlsx_proj = ROOT / "Pakhet_TR_Tum_Dukkanlar_81_Il.xlsx"
    shops_xlsx_desk = DESK / "Pakhet_TR_Tum_Dukkanlar_81_Il.xlsx"
    wb_shops.save(str(shops_xlsx_proj))
    shutil.copy2(shops_xlsx_proj, shops_xlsx_desk)
    print(f"SHOPS_XLSX_OK: {shops_xlsx_desk} ({shops_xlsx_desk.stat().st_size // 1024} KB, {shops_loaded} shops, {chain_matched} chain-matched)", flush=True)

    # ---- 8. Build Workbook #1: Master Catalog, 14 Domains & Stock Profiles (Pakhet_TR_Master_Katalog_ve_Stok.xlsx) ----
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    total_active_skus = len(tr_core_rows) + bar_loaded

    ozet = [
        ["Master DB Sürümü", "Pakhet Türkiye Master DB v2.0 (Tüketici Odaklı — Sıfır B2B Çöpü)"],
        ["Oluşturulma Zamanı (UTC)", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")],
        ["TOPLAM AKTİF TÜRKİYE SKU", total_active_skus],
        ["  • 14 Dikey Çekirdek + Marka/Model/Lezzet SKU", len(tr_core_rows)],
        ["  • Gerçek Barkodlu (EAN-13) Open*Facts TR SKU", bar_loaded],
        ["    - Doğrudan Türkiye Barkod/Ülke/Mağaza (TR_BARKOD)", bar_by_tier.get("TR_BARKOD", 0)],
        ["    - Türkiye Raflarındaki Global Marka SKU (TR_RAF_MARKA)", bar_by_tier.get("TR_RAF_MARKA", 0)],
        ["    - OpenFoodFacts (Gıda & İçecek)", bar_by_source.get("OpenFoodFacts", 0)],
        ["    - OpenBeautyFacts (Kozmetik & Bakım)", bar_by_source.get("OpenBeautyFacts", 0)],
        ["    - OpenProductsFacts (Ev/Temizlik/Genel)", bar_by_source.get("OpenProductsFacts", 0)],
        ["    - OpenPetFoodFacts (Evcil Hayvan)", bar_by_source.get("OpenPetFoodFacts", 0)],
        ["Tüketim Dikey Sayısı (TÜİK COICOP-2018 + ETBİS)", len(DOMAINS)],
        ["81 İl Gerçek Türkiye Dükkan Sayısı", shops_loaded],
        ["  • Zincir Mağaza Profiline Eşleşen Şube (CHAIN:*)", chain_matched],
        ["  • Dükkan Türü Profiline Eşleşen Esnaf (TYPE:*)", shops_loaded - chain_matched],
        ["Dükkan Kategorisi + Zincir Stok Profili", len(store_cat_rows)],
        ["Normalize Profil × SKU Stok Eşleşmesi", len(profile_sku_rows)],
        ["Canlı Supabase Topluluk Olayı", len(live_rows)],
        ["KORUNAN GLOBAL ARŞİV (Silinmedi — İleride Kullanım İçin)", ""],
        ["  • Global Open*Facts Arşiv SKU (GitHub Release)", of_summary.get("global_archive_skus", "GitHub Release master-catalog-latest")],
        ["  • Google Product Taxonomy TR+EN (SQLite arsiv_global_taksonomi)", len(tax_archive)],
        ["Dosya 1 (Bu Dosya)", "Pakhet_TR_Master_Katalog_ve_Stok.xlsx"],
        ["Dosya 2 (Tüm Barkodlu Ürünler)", f"Pakhet_TR_Barkodlu_Tum_Urunler.xlsx ({bar_loaded} satır)"],
        ["Dosya 3 (81 İl 520B Dükkan)", f"Pakhet_TR_Tum_Dukkanlar_81_Il.xlsx ({shops_loaded} satır)"],
        ["Tek Birleşik Veritabanı (SQLite)", "Pakhet_Master_Database.sqlite (Tüm tablolar + v_tum_tr_skular + v_dukkan_ici_skular)"],
    ]

    dom_rows = []
    core_by_dom = {}
    for r in tr_core_rows:
        core_by_dom[r[4]] = core_by_dom.get(r[4], 0) + 1
    for did, dname, desc, st in DOMAINS:
        c_cnt = core_by_dom.get(did, 0)
        b_cnt = bar_by_domain.get(did, 0)
        dom_rows.append([did, dname, desc, st, c_cnt, b_cnt, c_cnt + b_cnt])

    style_sheet(wb, "1_Ozet", ["Metrik / Katman", "Değer / Kapsam"], ozet, [50, 74])
    style_sheet(wb, "2_Urun_Kategorileri_14_Dikey", ["Dikey ID", "Tüketim Dikey Adı", "Gerçek İnsan Harcama Kapsamı", "İlgili Dükkan Türleri", "Çekirdek/Model SKU", "Barkodlu SKU", "Toplam SKU"], dom_rows, [22, 38, 60, 42, 18, 16, 16])
    style_sheet(wb, "3_TR_14_Dikey_Marka_Model_SKU", ["Optimize SKU Kodu", "Kısa Kod", "Kaynak", "Eşleşme", "Dikey ID", "Tüketim Dikey Adı", "Alt Kategori", "Marka", "Ürün Adı", "Varyant / Gramaj", "Satıldığı Dükkan Türleri", "Arama Eşanlamlıları", "Barkod"], tr_core_rows, [20, 12, 24, 20, 18, 30, 22, 22, 36, 28, 32, 46, 16])
    style_sheet(wb, "4_Dukkan_Kategorileri_217", ["Stok Profil ID", "Profil Tipi", "Tür Kodu", "Ad / Zincir", "Grup", "Veri Kaynağı", "Kaynak URL", "Çekirdek SKU", "Şube / İsim Kalıpları"], store_cat_rows, [24, 16, 16, 26, 24, 20, 28, 14, 44])
    style_sheet(wb, "5_Dukkan_Profil_SKU_Stok", ["Stok Profil ID", "Profil / Zincir Adı", "Tip", "Kaynak", "Optimize SKU", "Kısa SKU", "Ürün ID", "Ürün Adı", "Varyant SKU Kodları", "Stok Türü"], profile_sku_rows, [22, 24, 14, 16, 20, 12, 18, 32, 46, 16])
    style_sheet(wb, "6_Canli_Teyitli_Stoklar", ["Olay ID", "Tip", "Kare", "Dükkan ID", "Ürün ID", "Detay JSON", "Tarih (UTC)"], live_rows or [["—", "Henüz yeni kayıt bekleniyor", "", "", "", "", ""]], [20, 14, 14, 20, 20, 48, 26])

    master_xlsx_proj = ROOT / "Pakhet_TR_Master_Katalog_ve_Stok.xlsx"
    master_xlsx_desk = DESK / "Pakhet_TR_Master_Katalog_ve_Stok.xlsx"
    sqlite_desk = DESK / "Pakhet_Master_Database.sqlite"

    wb.save(str(master_xlsx_proj))
    shutil.copy2(master_xlsx_proj, master_xlsx_desk)
    shutil.copy2(sqlite_proj, sqlite_desk)

    # Remove superseded v1 taxonomy-heavy desktop xlsx if present so Desktop stays clean & unambiguous
    old_v1 = DESK / "Pakhet_Master_Database.xlsx"
    if old_v1.is_file():
        old_v1.unlink()

    print("MASTER_V2_COMPLETE:", json.dumps({
        "total_active_tr_skus": total_active_skus,
        "core_14_domain_skus": len(tr_core_rows),
        "barcoded_openfacts_skus": bar_loaded,
        "barcoded_by_tier": bar_by_tier,
        "barcoded_by_source": bar_by_source,
        "turkey_shops_81_provinces": shops_loaded,
        "chain_matched_shops": chain_matched,
        "store_profiles": len(store_cat_rows),
        "profile_sku_links": len(profile_sku_rows),
        "global_tax_archive_preserved": len(tax_archive),
        "global_openfacts_archive_skus": of_summary.get("global_archive_skus", 0),
        "files_kb": {
            "Pakhet_TR_Master_Katalog_ve_Stok.xlsx": master_xlsx_desk.stat().st_size // 1024,
            "Pakhet_TR_Barkodlu_Tum_Urunler.xlsx": bar_xlsx_desk.stat().st_size // 1024,
            "Pakhet_TR_Tum_Dukkanlar_81_Il.xlsx": shops_xlsx_desk.stat().st_size // 1024,
            "Pakhet_Master_Database.sqlite": sqlite_desk.stat().st_size // 1024,
        }
    }, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
