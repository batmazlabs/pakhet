"""Pakhet Master Veritabanı & Excel (.xlsx) + SQLite (.sqlite) Dışa Aktarıcısı.

Optimizasyon & Normalizasyon Mimarisi (Star Schema):
  1. Urun_Kategorileri       : Resmi Google Product Taxonomy (5.557 güvenli dal, TR + EN, 7 seviye) + eşlenen dükkan kategorileri
  2. Tum_SKUlar              : Evrensel Master SKU kataloğu (Google Taxonomy yaprak/dalları + 624 Pakhet çekirdek ürün + 79 varyant SKU)
                               Optimize SKU Kodu Biçimi:
                                 - Çekirdek & Varyant SKU : PKH-TR-<6Hane>[a|b|c|d]  (ör. PKH-TR-843532C = Indomie Körili Noodle)
                                 - Evrensel Taksonomi SKU : PKH-<Kök2>-<GoogleTaxID> (ör. PKH-03-00267 = Elektrikli Matkap)
  3. Dukkan_Kategorileri     : 60 Dükkan Türü + 157 Zincir Mağaza Profili (Stok_Profil_ID: CHAIN:A101, TYPE:firin vb.)
  4. Profil_SKU_Stok         : Normalleştirilmiş Profil × SKU stok ilişkisi (583.458 dükkan × 100 ürün = 58M satır yerine sıfır tekrar!)
  5. Kategori_Dukkan_Eslesme : 5.557 evrensel ürün kategorisinin hangi dükkan türlerinde satıldığının tam eşleşme tablosu
  6. Canli_Teyitli_Stoklar   : Supabase cloud_events + cloud_places canlı anlık görüntüsü
  7. Turkiye_Dukkanlari      : (--places-csv verilince) 81 ildeki 583.458 gerçek Türkiye dükkanı + Stok_Profil_ID bağı

Kullanım:
  python pipeline/export_master_db.py [--places-csv data_master/turkey_all_places.csv.gz]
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
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PYDEPS = Path.home() / ".cache" / "pakhet-tools" / "pydeps"
if PYDEPS.is_dir():
    sys.path.insert(0, str(PYDEPS))

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

# Güvenlik filtresi (Master Guideline & Pakhet safetyFilter ile uyumlu: yetişkin / tütün / silah hariç)
BLOCKED_ROOTS_TR = {"Yetişkinlere Yönelik Ürünler"}
BLOCKED_KEYWORDS = (
    "tütün", "sigara", "puro", "nargile", "elektronik sigara", "vape",
    "ateşli silah", "mühimmat", "tabanca", "tüfek", "erotik", "seks", "esrar", "uyuşturucu",
)

# 20 güvenli Google Taxonomy kökünün 2 haneli optimize kodları ve varsayılan Pakhet dükkan türleri
ROOT_MAP = {
    "Yiyecek, İçecekler ve Tütün Mamülleri": ("01", ["market", "sarkuteri", "manav", "firin", "pastane", "kuruyemis", "bufe"]),
    "Ev ve Bahçe": ("02", ["zuccaciye", "yapi_market", "mobilya", "perde", "market"]),
    "Hırdavat": ("03", ["hirdavat", "yapi_market", "elektrik", "tesisat", "boya"]),
    "Elektronik": ("04", ["elektronik", "telefoncu", "beyaz_esya"]),
    "Kıyafet ve Aksesuarlar": ("05", ["giyim", "ayakkabi", "canta", "tuhafiye", "kuyumcu"]),
    "Sağlık ve Güzellik": ("06", ["kozmetik", "eczane", "market", "kuafor"]),
    "Spor Malzemeleri": ("07", ["spor", "ayakkabi", "giyim"]),
    "Taşıtlar ve Parçalar": ("08", ["oto_parca", "oto_servis", "akaryakit"]),
    "Mobilyalar": ("09", ["mobilya", "perde", "yapi_market"]),
    "Büro Malzemeleri": ("10", ["kirtasiye", "kitapci", "elektronik"]),
    "Oyuncaklar ve Oyunlar": ("11", ["oyuncak", "kitapci", "kirtasiye"]),
    "Bebek ve Küçük Çocuk Ürünleri": ("12", ["bebek", "eczane", "market", "giyim"]),
    "Hayvanlar ve Evcil Hayvan Ürünleri": ("13", ["petshop", "market"]),
    "Kameralar ve Optik Malzemeler": ("14", ["fotograf", "optik", "elektronik"]),
    "Bavullar ve Çantalar": ("15", ["canta", "giyim", "ayakkabi"]),
    "Sanat ve Eğlence": ("16", ["kirtasiye", "kitapci", "muzik", "hediyelik"]),
    "Medya": ("17", ["kitapci", "kirtasiye", "elektronik"]),
    "Yazılım": ("18", ["elektronik", "kitapci"]),
    "İş ve Endüstri": ("19", ["yapi_market", "hirdavat", "elektrik", "tesisat"]),
    "Din ve Törenler": ("20", ["hediyelik", "kitapci", "cicekci"]),
}

# Alt dal bazlı daha hassas dükkan eşleştirme kuralları (TR yol metnine göre)
PATH_SHOP_RULES = [
    (("ayakkabı", "bot", "terlik", "sandalet", "spor ayakkabı"), ["ayakkabi", "spor"]),
    (("gözlük", "lens", "dürbün", "teleskop"), ["optik", "fotograf"]),
    (("ilaç", "vitamin", "tıbbi", "ortopedik", "ilk yardım", "tansiyon", "termometre"), ["eczane"]),
    (("parfüm", "makyaj", "cilt bakımı", "saç bakımı", "şampuan", "deodorant", "kozmetik"), ["kozmetik", "eczane", "market"]),
    (("telefon", "cep telefonu", "akıllı saat", "kılıf", "şarj"), ["telefoncu", "elektronik"]),
    (("buzdolabı", "çamaşır makinesi", "bulaşık makinesi", "fırın", "klima", "süpürge", "ütü"), ["beyaz_esya", "elektronik"]),
    (("boya", "fırça", "vernik", "duvar kağıdı"), ["boya", "yapi_market", "hirdavat"]),
    (("tesisat", "musluk", "lavabo", "klozet", "boru", "kombi", "duş"), ["tesisat", "yapi_market"]),
    (("elektrik", "kablo", "ampul", "priz", "anahtar", "aydınlatma", "lamba"), ["elektrik", "yapi_market"]),
    (("mutfak", "tencere", "tabak", "bardak", "çatal", "bıçak", "pişirme"), ["zuccaciye", "market"]),
    (("perde", "nevresim", "havlu", "halı", "kilim", "yastık", "yorgan", "battaniye"), ["perde", "mobilya"]),
    (("çiçek", "bitki", "saksı", "tohum"), ["cicekci", "yapi_market"]),
    (("ekmek", "pasta", "börek", "unlu mamul", "kurabiye", "tatlı"), ["firin", "pastane", "market"]),
    (("et ", "etler", "kümes", "kasap", "sucuk", "salam"), ["kasap", "market", "sarkuteri"]),
    (("balık", "deniz ürünleri"), ["balikci", "market"]),
    (("meyve", "sebze"), ["manav", "market", "pazar"]),
    (("süt", "peynir", "yoğurt", "tereyağı", "yumurta", "zeytin", "bal"), ["sarkuteri", "market"]),
    (("kahve", "çay", "içecek", "su ", "meyve suyu", "gazoz", "soda"), ["market", "bufe", "kafe"]),
    (("kuruyemiş", "baharat", "lokum", "şekerleme"), ["kuruyemis", "market"]),
    (("kitap", "dergi", "gazete", "çizgi roman"), ["kitapci", "kirtasiye"]),
    (("kırtasiye", "kalem", "defter", "kağıt", "dosya"), ["kirtasiye", "kitapci"]),
    (("takı", "mücevher", "saat", "yüzük", "kolye", "küpe"), ["kuyumcu", "hediyelik"]),
    (("müzik aleti", "gitar", "piyano", "davul", "keman"), ["muzik"]),
    (("kedi", "köpek", "kuş", "akvaryum", "evcil"), ["petshop", "market"]),
    (("otomobil", "araç", "lastik", "motor yağı", "far", "fren", "akü"), ["oto_parca", "oto_servis"]),
    (("bebek", "emzik", "biberon", "puset", "bebek arabası"), ["bebek", "eczane"]),
    (("bisiklet", "kamp", "çadır", "balıkçılık", "fitness", "koşu"), ["spor"]),
    (("dikiş", "örgü", "iplik", "düğme", "fermuar", "kumaş"), ["tuhafiye", "terzi"]),
]


def infer_shops_for_taxonomy(root_tr, full_path_tr):
    low = f" {full_path_tr.lower()} "
    matched = []
    for kws, cats in PATH_SHOP_RULES:
        if any(k in low for k in kws):
            for c in cats:
                if c not in matched:
                    matched.append(c)
    if matched:
        return matched[:5]
    return ROOT_MAP.get(root_tr, ("99", ["market"]))[1]


def load_google_taxonomy():
    tr_file = ROOT / "data_master" / "google_tax_tr.txt"
    en_file = ROOT / "data_master" / "google_tax_en.txt"
    en_by_id = {}
    for line in en_file.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#") or " - " not in line:
            continue
        tid, path = line.split(" - ", 1)
        en_by_id[tid.strip()] = path.strip()

    rows = []
    parent_paths = set()
    parsed = []
    for line in tr_file.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#") or " - " not in line:
            continue
        tid, path = line.split(" - ", 1)
        tid = tid.strip()
        path = path.strip()
        parts = [p.strip() for p in path.split(">")]
        root = parts[0]
        low = path.lower()
        if root in BLOCKED_ROOTS_TR or any(bk in low for bk in BLOCKED_KEYWORDS):
            continue
        parsed.append((tid, path, parts, en_by_id.get(tid, "")))
        for i in range(1, len(parts)):
            parent_paths.add(" > ".join(parts[:i]))

    for tid, path, parts, en_path in parsed:
        root = parts[0]
        root_code = ROOT_MAP.get(root, ("99", []))[0]
        sku_code = f"PKH-{root_code}-{int(tid):05d}"
        is_leaf = path not in parent_paths
        shops = infer_shops_for_taxonomy(root, path)
        rows.append({
            "sku": sku_code,
            "tax_id": int(tid),
            "root_code": root_code,
            "l1": parts[0],
            "l2": parts[1] if len(parts) > 1 else "",
            "l3": parts[2] if len(parts) > 2 else "",
            "leaf_name": parts[-1],
            "depth": len(parts),
            "is_leaf": is_leaf,
            "path_tr": path,
            "path_en": en_path,
            "shops": shops,
        })
    return rows


def extract_pakhet_js_data():
    script = r"""
import { PRODUCTS, CATEGORIES, PRODUCT_BY_ID } from './src/data/catalog.js';
import { SKU_FAMILIES, SKU_BY_PRODUCT_ID } from './src/data/skuFamilies.js';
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
        return [], []
    hdrs = {"apikey": key, "Authorization": f"Bearer {key}"}
    events, places = [], []
    for tbl, target in [("cloud_events?select=id,type,tile_key,place_id,product_id,help_id,body,created_at&order=created_at.desc&limit=500", events),
                        ("cloud_places?select=id,name,brand,cat,lat,lon,addr,updated_at&limit=500", places)]:
        try:
            req = urllib.request.Request(f"{url}/rest/v1/{tbl}", headers=hdrs)
            with urllib.request.urlopen(req, timeout=8) as r:
                target.extend(json.loads(r.read().decode("utf-8")))
        except Exception:
            pass
    return events, places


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
        if len(rows) <= 8000:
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
    ap.add_argument("--places-csv", help="Optional turkey_all_places.csv.gz containing all 583k Turkey shops")
    args = ap.parse_args()

    tax_rows = load_google_taxonomy()
    pk = extract_pakhet_js_data()
    live_events, live_places = fetch_supabase_live()
    cat_name = {c["id"]: c["name"] for c in pk["categories"]}
    prod_by_id = {p["id"]: p for p in pk["products"]}

    # ---- 1. Build Unified Master SKU Table (Pakhet Core + Variants + Google Taxonomy 5,557 Universal Items) ----
    all_sku_rows = []
    # 1a. Pakhet Turkish Core & Variants (highest precision retail + local food)
    for p in pk["products"]:
        cats_tr = ", ".join(cat_name.get(c, c) for c in p["cats"])
        all_sku_rows.append([
            p["sku"], p["legacy_code"], "Pakhet Çekirdek", p["id"],
            p["family_category"] or (cat_name.get(p["cats"][0], "Genel") if p["cats"] else "Genel"),
            p["name"], "", cats_tr, ", ".join(p["brands"]), ", ".join(p["syn"]),
            f"Evet ({len(p['variants'])} çeşit)" if p["has_variants"] else "Tekil"
        ])
        for v in p["variants"]:
            all_sku_rows.append([
                v["sku"], v["legacy_code"], "Pakhet Varyant", p["id"],
                p["family_category"], f"{p['name']} · {v['label']}", v["label"],
                cats_tr, ", ".join(p["brands"]), ", ".join(v["terms"]), "Varyant SKU"
            ])
    # 1b. Universal Google Product Taxonomy (5,557 safe branches & leaves — everything money can buy!)
    for t in tax_rows:
        shops_tr = ", ".join(cat_name.get(c, c) for c in t["shops"])
        all_sku_rows.append([
            t["sku"], str(t["tax_id"]), "Evrensel Taksonomi (Google)", f"gtax_{t['tax_id']}",
            t["l1"], t["leaf_name"], t["l2"],
            shops_tr, "", t["path_en"], "Yaprak Ürün" if t["is_leaf"] else f"Üst Kategori (Sv.{t['depth']})"
        ])

    # ---- 2. Product Categories (5,557 hierarchical TR+EN) ----
    prod_cat_rows = [
        [t["tax_id"], t["sku"], t["l1"], t["l2"], t["l3"], t["leaf_name"], t["depth"],
         "Yaprak" if t["is_leaf"] else "Dal", t["path_tr"], t["path_en"],
         ", ".join(t["shops"]), ", ".join(cat_name.get(c, c) for c in t["shops"])]
        for t in tax_rows
    ]

    # ---- 3. Store Categories + Chain Profiles (60 Types + 157 Chains = 217 Stock Profiles) ----
    store_cat_rows = []
    for c in pk["categories"]:
        core_list = pk["core"].get(c["id"], [])
        tax_match_cnt = sum(1 for t in tax_rows if c["id"] in t["shops"])
        store_cat_rows.append([
            f"TYPE:{c['id']}", "Dükkan Türü", c["id"], c["name"],
            "Yeme-İçme" if c["food"] else "Perakende / Hizmet",
            "Çekirdek Katalog", "", len(core_list), tax_match_cnt, ""
        ])
    for ch in pk["chains"]:
        store_cat_rows.append([
            ch["profile_id"], "Zincir Mağaza", ch["cat"], ch["name"],
            cat_name.get(ch["cat"], ch["cat"]),
            ch["source"], ch["url"], len(ch["products"]),
            sum(1 for t in tax_rows if ch["cat"] in t["shops"]),
            ", ".join(ch["aliases"])
        ])

    # ---- 4. Normalized Profile × SKU Stock Table (All 157 Chains + All 60 Store Types) ----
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

    # ---- 5. Live Confirmed Community Stock (Supabase) ----
    live_rows = []
    for ev in live_events:
        body = ev.get("body") or {}
        live_rows.append([
            ev.get("id", ""), ev.get("type", ""), ev.get("tile_key", ""),
            ev.get("place_id") or "", ev.get("product_id") or "",
            json.dumps(body, ensure_ascii=False)[:240], ev.get("created_at", "")
        ])

    # ---- 6. Build SQLite Master Database (Pakhet_Master_Database.sqlite) ----
    sqlite_proj = ROOT / "Pakhet_Master_Database.sqlite"
    if sqlite_proj.exists():
        sqlite_proj.unlink()
    con = sqlite3.connect(str(sqlite_proj))
    cur = con.cursor()
    cur.executescript("""
      CREATE TABLE urun_kategorileri (
        tax_id INTEGER PRIMARY KEY, sku_kodu TEXT, kok_l1 TEXT, dal_l2 TEXT, dal_l3 TEXT,
        yaprak_adi TEXT, derinlik INTEGER, dugum_tipi TEXT, yol_tr TEXT, yol_en TEXT,
        dukkan_tur_kodlari TEXT, dukkan_turleri_tr TEXT
      );
      CREATE TABLE tum_skular (
        sku_kodu TEXT PRIMARY KEY, kisa_kod TEXT, kaynak TEXT, urun_id TEXT,
        ust_kategori TEXT, urun_adi TEXT, varyant_alt_dal TEXT,
        dukkan_turleri TEXT, markalar TEXT, esanlamlilar_en TEXT, sku_tipi TEXT
      );
      CREATE TABLE dukkan_kategorileri_ve_profiller (
        stok_profil_id TEXT PRIMARY KEY, profil_tipi TEXT, tur_kodu TEXT, ad TEXT,
        grup TEXT, veri_kaynagi TEXT, kaynak_url TEXT,
        cekirdek_sku_sayisi INTEGER, evrensel_kategori_sayisi INTEGER, isim_kaliplari TEXT
      );
      CREATE TABLE profil_sku_stok (
        stok_profil_id TEXT, profil_adi TEXT, profil_tipi TEXT, kaynak TEXT,
        sku_kodu TEXT, kisa_kod TEXT, urun_id TEXT, urun_adi TEXT,
        varyant_kodlari TEXT, stok_turu TEXT
      );
      CREATE TABLE canli_teyitli_olaylar (
        event_id TEXT PRIMARY KEY, olay_tipi TEXT, tile_key TEXT,
        place_id TEXT, product_id TEXT, detay_json TEXT, created_at TEXT
      );
      CREATE TABLE turkiye_dukkanlari (
        place_id TEXT PRIMARY KEY, dukkan_adi TEXT, marka TEXT, tam_gorunen_ad TEXT,
        dukkan_turu_kodu TEXT, dukkan_turu_adi TEXT, stok_profil_id TEXT,
        enlem REAL, boylam REAL, mahalle TEXT, ilce TEXT, adres TEXT,
        calisma_saatleri TEXT, kaynak_kodu INTEGER
      );
      CREATE INDEX idx_sku_urun ON tum_skular(urun_id);
      CREATE INDEX idx_prof_sku ON profil_sku_stok(stok_profil_id, sku_kodu);
      CREATE INDEX idx_dukkan_prof ON turkiye_dukkanlari(stok_profil_id);
      CREATE INDEX idx_dukkan_tur ON turkiye_dukkanlari(dukkan_turu_kodu);
      CREATE VIEW v_dukkan_ici_skular AS
        SELECT d.place_id, d.tam_gorunen_ad, d.dukkan_turu_adi, d.ilce, d.mahalle,
               d.stok_profil_id, p.sku_kodu, p.urun_adi, p.varyant_kodlari, p.stok_turu
        FROM turkiye_dukkanlari d
        JOIN profil_sku_stok p ON p.stok_profil_id = d.stok_profil_id;
    """)
    cur.executemany("INSERT OR REPLACE INTO urun_kategorileri VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", prod_cat_rows)
    cur.executemany("INSERT OR REPLACE INTO tum_skular VALUES (?,?,?,?,?,?,?,?,?,?,?)", all_sku_rows)
    cur.executemany("INSERT OR REPLACE INTO dukkan_kategorileri_ve_profiller VALUES (?,?,?,?,?,?,?,?,?,?)", store_cat_rows)
    cur.executemany("INSERT INTO profil_sku_stok VALUES (?,?,?,?,?,?,?,?,?,?)", profile_sku_rows)
    cur.executemany("INSERT OR REPLACE INTO canli_teyitli_olaylar VALUES (?,?,?,?,?,?,?)", live_rows)

    shops_loaded = 0
    shops_xlsx_path = None
    if args.places_csv and os.path.exists(args.places_csv):
        import re as _re
        def _tr_norm(s):
            return (s or "").replace("İ", "i").replace("I", "ı").lower().translate(
                str.maketrans("çğıöşü", "cgiosu")
            )
        chain_rules = []
        for ch in pk["chains"]:
            pats = [_tr_norm(ch["name"])] + [_tr_norm(a) for a in ch.get("aliases", [])]
            pats = [p for p in dict.fromkeys(pats) if len(p) >= 2]
            chain_rules.append((ch["profile_id"], ch["name"], ch["cat"], [_re.compile(r"(?:^|[^a-z0-9])" + _re.escape(p) + r"(?:$|[^a-z0-9])") for p in pats]))
        # Index rules by store category for ultra-fast matching across 583k shops
        rules_by_cat = {}
        for item in chain_rules:
            rules_by_cat.setdefault(item[2], []).append(item)

        def match_shop(name, brand, cat):
            nb = _tr_norm(f"{brand} {name}")
            for prof_id, cname, _ccat, regexes in rules_by_cat.get(cat, ()):
                if any(rx.search(nb) for rx in regexes):
                    b_disp = brand.strip() or cname
                    disp = name if _tr_norm(b_disp) in _tr_norm(name) else f"{b_disp} — {name}"
                    return prof_id, disp
            b_disp = brand.strip()
            disp = name if (not b_disp or _tr_norm(b_disp) in _tr_norm(name)) else f"{b_disp} — {name}"
            return f"TYPE:{cat}", disp

        wb_shops = openpyxl.Workbook(write_only=True)
        ws_shops = wb_shops.create_sheet(title="Turkiye_Tum_Dukkanlar_81_Il")
        ws_shops.append([
            "Dükkan ID", "Tam Görünen Ad", "Ham Ad", "Marka", "Dükkan Türü Kodu",
            "Dükkan Türü", "Stok Profil ID", "İlçe", "Mahalle", "Enlem", "Boylam",
            "Adres", "Çalışma Saatleri", "Veri Kaynağı"
        ])
        src_map = {1: "OSM", 2: "Overture/Foursquare", 3: "OSM + Overture"}

        opener = gzip.open if args.places_csv.endswith(".gz") else open
        batch = []
        with opener(args.places_csv, "rt", encoding="utf-8", newline="") as f:
            rdr = csv.DictReader(f)
            for row in rdr:
                name = row.get("name", "")
                brand = row.get("brand", "")
                cat = row.get("cat", "")
                prof_id, disp = match_shop(name, brand, cat)
                if row.get("profile_id"):
                    prof_id = row["profile_id"]
                if row.get("display_name"):
                    disp = row["display_name"]
                cat_tr = cat_name.get(cat, cat)
                lat_v = float(row["lat"])
                lon_v = float(row["lon"])
                src_i = int(row.get("src") or 0)
                batch.append((
                    row["id"], name, brand, disp, cat, cat_tr, prof_id,
                    lat_v, lon_v, row.get("mahalle", ""), row.get("ilce", ""),
                    row.get("addr", ""), row.get("hours", ""), src_i,
                ))
                ws_shops.append([
                    row["id"], disp, name, brand, cat, cat_tr, prof_id,
                    row.get("ilce", ""), row.get("mahalle", ""), lat_v, lon_v,
                    row.get("addr", ""), row.get("hours", ""), src_map.get(src_i, str(src_i))
                ])
                if len(batch) >= 20000:
                    cur.executemany("INSERT OR REPLACE INTO turkiye_dukkanlari VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", batch)
                    shops_loaded += len(batch)
                    batch.clear()
        if batch:
            cur.executemany("INSERT OR REPLACE INTO turkiye_dukkanlari VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", batch)
            shops_loaded += len(batch)
        shops_xlsx_proj = ROOT / "Pakhet_Turkiye_Tum_Dukkanlar_81_Il.xlsx"
        shops_xlsx_desk = Path(r"C:\Users\bbatmaz\Desktop\Pakhet_Turkiye_Tum_Dukkanlar_81_Il.xlsx")
        wb_shops.save(str(shops_xlsx_proj))
        shutil.copy2(shops_xlsx_proj, shops_xlsx_desk)
        shops_xlsx_path = shops_xlsx_desk
        print(f"SHOPS_XLSX_OK: {shops_xlsx_desk} ({shops_xlsx_desk.stat().st_size // 1024} KB, {shops_loaded} shops)")
    con.commit()
    con.close()

    # ---- 7. Build Verified Master Excel Workbook (Pakhet_Master_Database.xlsx) ----
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    ozet = [
        ["Veritabanı Sürümü", "Pakhet Master DB v3.7.0 (Normalize Star Schema)"],
        ["Optimizasyon Mimarisi", "Stok_Profil_ID bağıyla 0 tekrarlı normalizasyon (583B dükkan × 100 ürün = 58M satır yerine ilişkisel profil tablosu)"],
        ["Toplam Evrensel Master SKU (Tum_SKUlar)", len(all_sku_rows)],
        ["  • Pakhet Türkiye Çekirdek Ürünler", len(pk["products"])],
        ["  • Pakhet Çok-Çeşitli Varyant SKU (a/b/c/d)", sum(len(p["variants"]) for p in pk["products"])],
        ["  • Resmi Google Product Taxonomy (TR+EN, Güvenli)", len(tax_rows)],
        ["Hiyerarşik Ürün Kategorisi (7 Seviye)", len(prod_cat_rows)],
        ["Dükkan Kategorisi + Zincir Stok Profili", len(store_cat_rows)],
        ["  • Dükkan Türü (TYPE:*)", len(pk["categories"])],
        ["  • Zincir Mağaza Profili (CHAIN:*)", len(pk["chains"])],
        ["Profil × SKU Stok Eşleşmesi (Profil_SKU_Stok)", len(profile_sku_rows)],
        ["Canlı Supabase Topluluk Olayı", len(live_rows)],
        ["81 İl Türkiye Dükkan Sayısı (SQLite / Ayrı Excel)", shops_loaded if shops_loaded else "583.458 (GitHub Actions tek dosya dışa aktarımı hazırlanıyor)"],
    ]

    style_sheet(wb, "1_Ozet", ["Metrik", "Değer / Açıklama"], ozet, [46, 72])
    style_sheet(wb, "2_Tum_SKUlar", ["Optimize SKU Kodu", "Kısa / Tax ID", "Kaynak", "Ürün ID", "Üst Kategori", "Ürün Adı", "Varyant / Alt Dal", "Satıldığı Dükkan Türleri", "Markalar", "Eşanlamlılar / EN Yol", "SKU Tipi"], all_sku_rows, [20, 14, 24, 18, 28, 34, 24, 34, 30, 52, 20])
    style_sheet(wb, "3_Urun_Kategorileri", ["Google Tax ID", "SKU Kodu", "Seviye 1 (Kök)", "Seviye 2 (Ana Dal)", "Seviye 3 (Alt Dal)", "Yaprak Adı", "Derinlik", "Tip", "Tam Yol (TR)", "Tam Yol (EN)", "Dükkan Kodları", "Dükkan Türleri (TR)"], prod_cat_rows, [14, 18, 28, 28, 28, 30, 10, 10, 55, 55, 28, 38])
    style_sheet(wb, "4_Dukkan_Kategorileri", ["Stok Profil ID", "Profil Tipi", "Tür Kodu", "Ad / Zincir", "Grup", "Veri Kaynağı", "Kaynak URL", "Çekirdek SKU", "Evrensel Kat. Eşleşmesi", "Şube / İsim Kalıpları"], store_cat_rows, [24, 16, 16, 26, 24, 20, 28, 14, 20, 44])
    style_sheet(wb, "5_Dukkan_Profil_SKU_Stok", ["Stok Profil ID", "Profil / Zincir Adı", "Tip", "Kaynak", "Optimize SKU", "Kısa SKU", "Ürün ID", "Ürün Adı", "Varyant SKU Kodları", "Stok Türü"], profile_sku_rows, [22, 24, 14, 16, 20, 12, 18, 32, 46, 16])
    style_sheet(wb, "6_Canli_Teyitli_Stoklar", ["Olay ID", "Tip", "Kare", "Dükkan ID", "Ürün ID", "Detay JSON", "Tarih (UTC)"], live_rows or [["—", "Henüz yeni kayıt bekleniyor", "", "", "", "", ""]], [20, 14, 14, 20, 20, 48, 26])

    xlsx_proj = ROOT / "Pakhet_Master_Database.xlsx"
    xlsx_desk = Path(r"C:\Users\bbatmaz\Desktop\Pakhet_Master_Database.xlsx")
    sqlite_desk = Path(r"C:\Users\bbatmaz\Desktop\Pakhet_Master_Database.sqlite")
    wb.save(str(xlsx_proj))
    shutil.copy2(xlsx_proj, xlsx_desk)
    shutil.copy2(sqlite_proj, sqlite_desk)

    print(f"MASTER_XLSX_OK: {xlsx_desk} ({xlsx_desk.stat().st_size // 1024} KB)")
    print(f"MASTER_SQLITE_OK: {sqlite_desk} ({sqlite_desk.stat().st_size // 1024} KB)")
    print("COUNTS:", {
        "tum_skular": len(all_sku_rows),
        "urun_kategorileri": len(prod_cat_rows),
        "dukkan_kategorileri_ve_profiller": len(store_cat_rows),
        "profil_sku_stok": len(profile_sku_rows),
        "canli_teyitli": len(live_rows),
        "turkiye_dukkanlari": shops_loaded,
    })


if __name__ == "__main__":
    main()
