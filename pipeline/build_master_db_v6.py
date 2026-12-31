"""Pakhet Master Database v6 Builder — 550K+ Unified Consumer Master DB (Single-Search Excel + SQLite).

Combines ALL 6 real consumer data sources into:
  1. Pakhet_TUM_URUNLER_Master_500K.xlsx  -> ALL ~550,000+ active products on ONE single unified
                                             searchable Excel sheet (fits cleanly under 1.04M limit!).
                                             One Ctrl+F finds xbox, shark süpürge, tv, kablo, seiko 5,
                                             citizen tsuyosa, parol, indomie, dost süt, lahmacun!
  2. Pakhet_TR_Master_Katalog_ve_Stok.xlsx -> Executive MDM workbook (9 sheets: Summary, 23 Domains,
                                             23-Domain Atomic Core, 217 Store Profiles, Profile×SKU Stock,
                                             Private Labels, Substitute Groups, Brand→Store Router, Live)
  3. Pakhet_TR_Tum_Dukkanlar_81_Il.xlsx   -> All 520,659 real 81-province Turkey shops
  4. Pakhet_Master_Database.sqlite        -> Single unified relational DB with ALL tables & views!
"""
import argparse
import csv
import gzip
import json
import re
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, r"C:\Users\bbatmaz\.cache\pakhet-tools\pydeps")
sys.path.insert(0, str(ROOT / "pipeline"))

import openpyxl

from tr_consumer_catalog import DOMAINS, BRAND_STORE_ROUTING, generate_curated_rows
from extract_openfacts_tr import ALCOHOL_RE, infer_substitute_group
from build_master_db_v3 import (
    clean_xl, tr_norm, extract_pakhet_js_data, fetch_supabase_live,
    map_pakhet_cat_to_domain, canonicalize_domain_id, load_google_tax_archive,
    style_sheet, safe_copy_to_desk, clean_app_display_name, normalize_qty_display,
    normalize_store_types_str,
)
from build_master_db_v5 import OFF_SPAM_RE, safe_save_wb

DM = ROOT / "data_master"
DESK = Path(r"C:\Users\bbatmaz\Desktop")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mega-csv", default=str(DM / "mega_consumer_skus.csv.gz"))
    args = ap.parse_args()

    pk = extract_pakhet_js_data()
    live_events = fetch_supabase_live()
    curated_rows = generate_curated_rows()
    tax_archive = load_google_tax_archive()

    of_summary = json.loads((DM / "openfacts_summary.json").read_text(encoding="utf-8")) if (DM / "openfacts_summary.json").is_file() else {}
    mg_summary = json.loads((DM / "mega_summary.json").read_text(encoding="utf-8")) if (DM / "mega_summary.json").is_file() else {}

    cat_name = {c["id"]: c["name"] for c in pk["categories"]}
    domain_name_map = {d[0]: d[1] for d in DOMAINS}
    prod_by_id = {p["id"]: p for p in pk["products"]}
    chains_by_id = {ch["profile_id"]: ch for ch in pk["chains"]}

    # ---- 1. Core + 23-Domain Atomic Curated SKUs ----
    tr_core_rows = []
    seen_skus = set()
    for p in pk["products"]:
        dom_id = map_pakhet_cat_to_domain(p["cats"])
        cats_raw = normalize_store_types_str(",".join(p["cats"]))
        muadil = f"MUADIL:{p['id'].upper()}"
        if p["sku"] not in seen_skus:
            seen_skus.add(p["sku"])
            tr_core_rows.append([
                p["sku"], p["sku"], p["legacy_code"], "Pakhet Uygulama Çekirdek", "TR_UYGULAMA_CEKIRDEK",
                dom_id, domain_name_map[dom_id],
                p["family_category"] or (cat_name.get(p["cats"][0], "Genel") if p["cats"] else "Genel"),
                ", ".join(p["brands"]), p["name"],
                f"Aile ({len(p['variants'])} çeşit)" if p["variants"] else "Tekil",
                muadil, "", cats_raw, "Perakende / Açık", "Orta", "4 Mevsim", 85, "Genel",
                ", ".join(p["syn"]), ""
            ])
        for v in p["variants"]:
            if v["sku"] not in seen_skus:
                seen_skus.add(v["sku"])
                tr_core_rows.append([
                    v["sku"], p["sku"], v["legacy_code"], "Pakhet Uygulama Varyant", "TR_UYGULAMA_CEKIRDEK",
                    dom_id, domain_name_map[dom_id], p["family_category"] or "Varyant",
                    ", ".join(p["brands"]), f"{p['name']} · {v['label']}", v["label"],
                    muadil, "", cats_raw, "Barkodlu Paket", "Orta", "4 Mevsim", 84, "Genel",
                    ", ".join(v["terms"]), ""
                ])
    for cr in curated_rows:
        if cr["sku_code"] in seen_skus:
            continue
        seen_skus.add(cr["sku_code"])
        tr_core_rows.append([
            cr["sku_code"], cr["family_sku"], cr["short_code"], cr["source"], cr["match_tier"],
            cr["domain_id"], cr["domain_name"], cr["sub_category"], cr["brand"], cr["product_name"],
            cr["attr_spec"], cr["substitute_group"], cr["exclusive_chain"], cr["store_types"],
            cr["sale_mode"], cr["price_segment"], cr["seasonality"], cr["popularity"], cr["age_gate"],
            cr["aliases"], cr["barcode"]
        ])

    # ---- 2. Store Categories + Chains + Profile x SKU ----
    extra_chains = [
        ("CHAIN:File Market", "File Market", "market", ["file", "file market"], "https://www.file.com.tr"),
        ("CHAIN:IKEA", "IKEA", "mobilya", ["ikea", "ikea turkiye"], "https://www.ikea.com.tr"),
    ]
    all_chains = list(pk["chains"])
    for pid, cname, ccat, caliases, curl in extra_chains:
        if pid not in chains_by_id:
            ch_obj = {
                "profile_id": pid, "name": cname, "aliases": caliases, "cat": ccat,
                "source": "Özel Marka / Katalog", "url": curl, "checked": pk["checked"],
                "weekly": False, "products": []
            }
            all_chains.append(ch_obj)
            chains_by_id[pid] = ch_obj

    store_cat_rows = []
    for c in pk["categories"]:
        store_cat_rows.append([
            f"TYPE:{c['id']}", "Dükkan Türü", c["id"], c["name"],
            "Yeme-İçme" if c["food"] else "Perakende / Hizmet",
            "Çekirdek Katalog", "", len(pk["core"].get(c["id"], [])), ""
        ])
    for ch in all_chains:
        store_cat_rows.append([
            ch["profile_id"], "Zincir Mağaza", ch["cat"], ch["name"],
            cat_name.get(ch["cat"], ch["cat"]),
            ch["source"], ch["url"], len(ch["products"]), ", ".join(ch["aliases"])
        ])

    profile_sku_rows = []
    seen_prof_sku = set()
    def add_prof_sku(prof_id, prof_name, ptype, src, sku, fam_sku, urun_adi, muadil, excl, stok_turu):
        k = (prof_id, sku)
        if k not in seen_prof_sku:
            seen_prof_sku.add(k)
            profile_sku_rows.append([prof_id, prof_name, ptype, src, sku, fam_sku, urun_adi, muadil, excl, stok_turu])

    for ch in all_chains:
        for pid in ch["products"]:
            pr = prod_by_id.get(pid)
            if pr:
                add_prof_sku(ch["profile_id"], ch["name"], "Zincir", ch["source"], pr["sku"], pr["sku"], pr["name"], f"MUADIL:{pid.upper()}", "", "Tahmini Reyon")
    for cat_id, pids in pk["core"].items():
        for pid in pids:
            pr = prod_by_id.get(pid)
            if pr:
                add_prof_sku(f"TYPE:{cat_id}", cat_name.get(cat_id, cat_id), "Dükkan Türü", "Çekirdek Tür", pr["sku"], pr["sku"], pr["name"], f"MUADIL:{pid.upper()}", "", "Tahmini Tür")

    chains_by_cat = {}
    for ch in all_chains:
        chains_by_cat.setdefault(ch["cat"], []).append(ch)
    for cr in curated_rows:
        excl = cr["exclusive_chain"]
        if excl:
            ch = chains_by_id.get(excl)
            add_prof_sku(excl, ch["name"] if ch else excl.replace("CHAIN:", ""), "Zincir (Özel Marka)", "Özel Marka Kilidi", cr["sku_code"], cr["family_sku"], cr["product_name"], cr["substitute_group"], excl, "Özel Marka — Sadece Bu Zincir")
        else:
            for st in [s.strip() for s in cr["store_types"].split(",") if s.strip()]:
                add_prof_sku(f"TYPE:{st}", cat_name.get(st, st), "Dükkan Türü", "23-Dikey Katalog", cr["sku_code"], cr["family_sku"], cr["product_name"], cr["substitute_group"], "", "23-Dikey Tür Eşleşmesi")
                if cr["sku_code"] == cr["family_sku"]:
                    for ch in chains_by_cat.get(st, ()):
                        add_prof_sku(ch["profile_id"], ch["name"], "Zincir", "23-Dikey Kategori", cr["sku_code"], cr["family_sku"], cr["product_name"], cr["substitute_group"], "", "Zincir Kategori Eşleşmesi")

    live_rows = [[
        ev.get("id", ""), ev.get("type", ""), ev.get("tile_key", ""),
        ev.get("place_id") or "", ev.get("product_id") or "",
        json.dumps(ev.get("body") or {}, ensure_ascii=False)[:240], ev.get("created_at", "")
    ] for ev in live_events]

    # ---- 3. Build Unified SQLite Master DB v6 + ONE SINGLE SEARCHABLE MASTER EXCEL (Pakhet_TUM_URUNLER_Master_500K.xlsx) ----
    sqlite_proj = ROOT / "Pakhet_Master_Database.sqlite"
    if sqlite_proj.exists():
        sqlite_proj.unlink()
    con = sqlite3.connect(str(sqlite_proj))
    con.execute("PRAGMA journal_mode=OFF;")
    con.execute("PRAGMA synchronous=OFF;")
    cur = con.cursor()
    cur.executescript("""
      CREATE TABLE urun_kategorileri_23_dikey (
        dikey_id TEXT PRIMARY KEY, dikey_adi TEXT, kapsam_aciklama TEXT, ilgili_dukkan_turleri TEXT
      );
      CREATE TABLE marka_yonlendirme_motoru (
        marka TEXT PRIMARY KEY, dikey_id TEXT, urun_grubu TEXT, hedef_dukkanlar TEXT, ornek_modeller TEXT
      );
      CREATE TABLE tr_cekirdek_skular (
        sku_kodu TEXT PRIMARY KEY, aile_sku_kodu TEXT, kisa_kod TEXT, kaynak TEXT, eslesme_seviyesi TEXT,
        dikey_id TEXT, dikey_adi TEXT, alt_kategori TEXT, marka TEXT, urun_adi TEXT,
        nitelik_boyut TEXT, muadil_grubu TEXT, ozel_zincir_kisit TEXT, dukkan_turleri TEXT,
        satis_sekli TEXT, fiyat_segmenti TEXT, mevsimsellik TEXT, arama_populerlik INTEGER,
        yas_siniri TEXT, arama_esanlamlilari TEXT, barkod TEXT
      );
      CREATE TABLE tr_barkodlu_skular (
        sku_kodu TEXT PRIMARY KEY, aile_sku_kodu TEXT, barkod TEXT, kaynak TEXT, eslesme_seviyesi TEXT,
        dikey_id TEXT, dikey_adi TEXT, alt_kategori TEXT, marka TEXT, ham_urun_adi TEXT,
        uygulama_gorunen_ad TEXT, gramaj TEXT, muadil_grubu TEXT, ozel_zincir_kisit TEXT,
        dukkan_turleri TEXT, arama_populerlik INTEGER, yas_siniri TEXT, magaza_etiketi TEXT, ulke TEXT
      );
      CREATE TABLE titck_resmi_ilaclar (
        sku_kodu TEXT PRIMARY KEY, aile_sku_kodu TEXT, barkod TEXT, kaynak TEXT, dikey_id TEXT,
        alt_kategori TEXT, firma TEXT, ham_ilac_adi TEXT, uygulama_gorunen_ad TEXT,
        etkin_madde TEXT, atc_kodu TEXT, muadil_grubu TEXT, dukkan_turleri TEXT, arama_populerlik INTEGER
      );
      CREATE TABLE mega_tuketici_skular (
        sku_kodu TEXT PRIMARY KEY, aile_sku_kodu TEXT, asin TEXT, kaynak TEXT, dikey_id TEXT,
        alt_kategori TEXT, marka TEXT, uygulama_gorunen_ad TEXT, tr_arama_etiketleri TEXT,
        dukkan_turleri TEXT, yorum_sayisi INTEGER, puan REAL, ref_fiyat_usd TEXT,
        arama_populerlik INTEGER, gorsel_url TEXT
      );
      CREATE TABLE wikidata_tuketici_modelleri (
        sku_kodu TEXT PRIMARY KEY, aile_sku_kodu TEXT, qid TEXT, kaynak TEXT, dikey_id TEXT,
        alt_kategori TEXT, marka TEXT, uygulama_gorunen_ad TEXT, dukkan_turleri TEXT
      );
      CREATE TABLE openlibrary_tr_kitaplar (
        sku_kodu TEXT PRIMARY KEY, aile_sku_kodu TEXT, isbn TEXT, kaynak TEXT, dikey_id TEXT,
        alt_kategori TEXT, yayinevi_yazar TEXT, uygulama_gorunen_ad TEXT, dukkan_turleri TEXT
      );
      CREATE TABLE merchant_feed_skus (
        sku_kodu TEXT PRIMARY KEY, barkod TEXT, kaynak_feed TEXT, stok_profil_id TEXT,
        dukkan_turu TEXT, marka TEXT, uygulama_gorunen_ad TEXT, kategori_yolu TEXT,
        fiyat_try REAL, stok_durumu TEXT, gorsel_url TEXT, urun_url TEXT
      );
      CREATE TABLE dukkan_kategorileri_ve_profiller (
        stok_profil_id TEXT PRIMARY KEY, profil_tipi TEXT, tur_kodu TEXT, ad TEXT,
        grup TEXT, veri_kaynagi TEXT, kaynak_url TEXT, cekirdek_sku_sayisi INTEGER, isim_kaliplari TEXT
      );
      CREATE TABLE profil_sku_stok (
        stok_profil_id TEXT, profil_adi TEXT, profil_tipi TEXT, kaynak TEXT,
        sku_kodu TEXT, aile_sku_kodu TEXT, urun_adi TEXT, muadil_grubu TEXT,
        ozel_zincir_kisit TEXT, stok_turu TEXT
      );
      CREATE TABLE barkod_dukkan_tur_koprusu (
        sku_kodu TEXT, hedef_profil_veya_tur TEXT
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
        SELECT sku_kodu, aile_sku_kodu, barkod, kaynak, dikey_id, alt_kategori, marka,
               urun_adi AS uygulama_gorunen_ad, arama_esanlamlilari AS tr_arama_etiketleri,
               muadil_grubu, ozel_zincir_kisit, dukkan_turleri, arama_populerlik, yas_siniri
        FROM tr_cekirdek_skular
        UNION ALL
        SELECT sku_kodu, aile_sku_kodu, barkod, kaynak, dikey_id, alt_kategori, marka,
               uygulama_gorunen_ad, '' AS tr_arama_etiketleri,
               muadil_grubu, ozel_zincir_kisit, dukkan_turleri, arama_populerlik, yas_siniri
        FROM tr_barkodlu_skular
        UNION ALL
        SELECT sku_kodu, aile_sku_kodu, barkod, kaynak, dikey_id, alt_kategori, firma AS marka,
               uygulama_gorunen_ad, etkin_madde AS tr_arama_etiketleri,
               muadil_grubu, '' AS ozel_zincir_kisit, dukkan_turleri, arama_populerlik, 'Genel' AS yas_siniri
        FROM titck_resmi_ilaclar
        UNION ALL
        SELECT sku_kodu, aile_sku_kodu, asin AS barkod, kaynak, dikey_id, alt_kategori, marka,
               uygulama_gorunen_ad, tr_arama_etiketleri,
               'MUADIL:' || dikey_id AS muadil_grubu, '' AS ozel_zincir_kisit,
               dukkan_turleri, arama_populerlik, 'Genel' AS yas_siniri
        FROM mega_tuketici_skular
        UNION ALL
        SELECT sku_kodu, aile_sku_kodu, '' AS barkod, kaynak, dikey_id, alt_kategori, marka,
               uygulama_gorunen_ad, '' AS tr_arama_etiketleri,
               'MUADIL:' || dikey_id AS muadil_grubu, '' AS ozel_zincir_kisit,
               dukkan_turleri, 68 AS arama_populerlik, 'Genel' AS yas_siniri
        FROM wikidata_tuketici_modelleri
        UNION ALL
        SELECT sku_kodu, aile_sku_kodu, isbn AS barkod, kaynak, dikey_id, alt_kategori,
               yayinevi_yazar AS marka, uygulama_gorunen_ad, 'kitap, roman' AS tr_arama_etiketleri,
               'MUADIL:KITAP_TR' AS muadil_grubu, '' AS ozel_zincir_kisit,
               dukkan_turleri, 72 AS arama_populerlik, 'Genel' AS yas_siniri
        FROM openlibrary_tr_kitaplar;

      CREATE VIEW v_dikey_sku_ozeti AS
        SELECT v.dikey_id, COALESCE(d.dikey_adi, v.dikey_id) AS dikey_adi,
               COUNT(*) AS toplam_sku, COUNT(DISTINCT v.aile_sku_kodu) AS aile_sayisi
        FROM v_tum_tr_skular v
        LEFT JOIN urun_kategorileri_23_dikey d ON d.dikey_id = v.dikey_id
        GROUP BY v.dikey_id, d.dikey_adi
        ORDER BY toplam_sku DESC;
    """)

    cur.executemany("INSERT OR REPLACE INTO urun_kategorileri_23_dikey VALUES (?,?,?,?)", DOMAINS)
    cur.executemany("INSERT OR REPLACE INTO marka_yonlendirme_motoru VALUES (?,?,?,?,?)", BRAND_STORE_ROUTING)
    cur.executemany("INSERT OR REPLACE INTO tr_cekirdek_skular VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", tr_core_rows)
    cur.executemany("INSERT OR REPLACE INTO dukkan_kategorileri_ve_profiller VALUES (?,?,?,?,?,?,?,?,?)", store_cat_rows)
    cur.executemany("INSERT INTO profil_sku_stok VALUES (?,?,?,?,?,?,?,?,?,?)", profile_sku_rows)
    cur.executemany("INSERT OR REPLACE INTO canli_teyitli_olaylar VALUES (?,?,?,?,?,?,?)", live_rows)
    cur.executemany("INSERT OR REPLACE INTO arsiv_global_taksonomi VALUES (?,?,?,?,?,?)", tax_archive)

    # ONE SINGLE UNIFIED SEARCHABLE EXCEL WORKBOOK FOR ALL ~550,000+ PRODUCTS!
    wb_all = openpyxl.Workbook(write_only=True)
    ws_all = wb_all.create_sheet(title="Tum_Urunler_Master")
    ws_all.append([
        "SKU Kodu", "Aile SKU", "Barkod / ASIN / ISBN", "Kaynak", "Dikey",
        "Alt Kategori", "Marka", "Ürün Adı (Uygulama Görünümü)", "Türkçe Arama Etiketleri",
        "Dükkan Türleri / Zincir", "Muadil / Etkin Madde", "Popülerlik", "Yaş Sınırı"
    ])
    all_excel_rows = 0
    dom_counts = {}
    muadil_counts = {}
    excl_counts = {}
    bridge_total = 0

    def emit_unified(sku, fam, bc, src, dom_id, subcat, brand, disp, tags, stores, muadil, pop, yas):
        nonlocal all_excel_rows
        dname = domain_name_map.get(dom_id, dom_id)
        ws_all.append([clean_xl(x) for x in [sku, fam, bc, src, dname, subcat, brand, disp, tags, stores, muadil, pop, yas]])
        all_excel_rows += 1
        dom_counts[dom_id] = dom_counts.get(dom_id, 0) + 1

    # 3a. Curated 23-Domain TR Core (first on the sheet for instant top-of-sheet visibility!)
    for r in tr_core_rows:
        muadil_counts[r[11]] = muadil_counts.get(r[11], 0) + 1
        if r[12]:
            excl_counts[r[12]] = excl_counts.get(r[12], 0) + 1
        emit_unified(r[0], r[1], r[20], r[3], r[5], r[7], r[8], r[9], r[19], r[13], r[11], r[17], r[18])

    # 3b. Open*Facts Clean TR Barcodes
    bar_loaded = off_quarantined = 0
    batch, bridge_batch = [], []
    with gzip.open(DM / "tr_openfacts_skus.csv.gz", "rt", encoding="utf-8", errors="replace", newline="") as f:
        for row in csv.DictReader(f):
            raw_n = row["product_name"]
            if len(raw_n) > 105 or OFF_SPAM_RE.search(raw_n):
                off_quarantined += 1
                continue
            dom_id = canonicalize_domain_id(row["domain_id"])
            excl = row.get("exclusive_chain", "")
            blob = f"{row['sub_category']} {raw_n} {row['brand']}"
            is_alc = bool(ALCOHOL_RE.search(blob)) and not any(k in blob.lower() for k in ("alkolsüz", "alcohol-free", "non-alcoholic", "0.0%", "eti cin", "bisküvi", "biscuit", "sirke", "vinegar", "çikolata", "chocolate"))
            if dom_id == "D19_TEKEL_18PLUS" and not is_alc:
                dom_id = "D01_SUPERMARKET"
            dom_name = domain_name_map.get(dom_id, row["domain_name"])
            muadil = infer_substitute_group(dom_id, row["sub_category"], f"{row['brand']} {raw_n}")
            pop = int(row.get("popularity") or 60)
            yas = "18+" if is_alc else "Genel"
            norm_shops = normalize_store_types_str(excl or row["store_types"])
            clean_qty = normalize_qty_display(row["quantity"])
            app_disp = clean_app_display_name(row["brand"], raw_n, clean_qty)
            rec = (
                row["sku_code"], row["family_sku"], row["barcode"], row["source"], row["match_tier"],
                dom_id, dom_name, row["sub_category"], row["brand"], raw_n,
                app_disp, clean_qty, muadil, excl, norm_shops, pop, yas,
                row.get("stores_tag", ""), row.get("countries", "")
            )
            batch.append(rec)
            emit_unified(rec[0], rec[1], rec[2], rec[3], dom_id, rec[7], rec[8], app_disp, "", norm_shops, muadil, pop, yas)
            bar_loaded += 1
            muadil_counts[muadil] = muadil_counts.get(muadil, 0) + 1
            if excl:
                excl_counts[excl] = excl_counts.get(excl, 0) + 1
                bridge_batch.append((rec[0], excl))
                bridge_total += 1
            else:
                for st in norm_shops.split(","):
                    if st:
                        bridge_batch.append((rec[0], st if st.startswith("CHAIN:") else f"TYPE:{st}"))
                        bridge_total += 1
            if len(batch) >= 20000:
                cur.executemany("INSERT OR REPLACE INTO tr_barkodlu_skular VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", batch)
                batch.clear()
            if len(bridge_batch) >= 40000:
                cur.executemany("INSERT INTO barkod_dukkan_tur_koprusu VALUES (?,?)", bridge_batch)
                bridge_batch.clear()
    if batch:
        cur.executemany("INSERT OR REPLACE INTO tr_barkodlu_skular VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", batch)
    if bridge_batch:
        cur.executemany("INSERT INTO barkod_dukkan_tur_koprusu VALUES (?,?)", bridge_batch)
    print(f"LAYER_OPENFACTS: {bar_loaded}", flush=True)

    # 3c. TİTCK Official TR Licensed Drugs
    titck_loaded = 0
    rx_batch, rx_bridge = [], []
    if (DM / "titck_tr_drugs.csv.gz").is_file():
        with gzip.open(DM / "titck_tr_drugs.csv.gz", "rt", encoding="utf-8", errors="replace", newline="") as f:
            for row in csv.DictReader(f):
                rec = (
                    row["sku_code"], row["family_sku"], row["barcode"], row["source"], row["domain_id"],
                    row["sub_category"], row["brand"], row["raw_name"], row["display_name"],
                    row["active_ingredient"], row["atc_code"], row["substitute_group"], row["store_types"], int(row["popularity"] or 75)
                )
                rx_batch.append(rec)
                rx_bridge.append((rec[0], "TYPE:eczane"))
                emit_unified(rec[0], rec[1], rec[2], rec[3], rec[4], rec[5], rec[6], rec[8], rec[9], rec[12], rec[11], rec[13], "Genel")
                titck_loaded += 1
                muadil_counts[rec[11]] = muadil_counts.get(rec[11], 0) + 1
        if rx_batch:
            cur.executemany("INSERT OR REPLACE INTO titck_resmi_ilaclar VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", rx_batch)
            cur.executemany("INSERT INTO barkod_dukkan_tur_koprusu VALUES (?,?)", rx_bridge)
            bridge_total += len(rx_bridge)
    print(f"LAYER_TITCK: {titck_loaded}", flush=True)

    # 3d. Mega 20-Category Consumer Product Catalog (~400K real products: Xbox, Shark, TV, Cable, Watches, Tools, Auto...)
    mega_loaded = 0
    mg_batch, mg_bridge = [], []
    mg_path = Path(args.mega_csv)
    if mg_path.is_file():
        with gzip.open(mg_path, "rt", encoding="utf-8", errors="replace", newline="") as f:
            for row in csv.DictReader(f):
                dom_id = row["domain_id"]
                st_norm = normalize_store_types_str(row["store_types"])
                rec = (
                    row["sku_code"], row["family_sku"], row["asin"], row["source"], dom_id,
                    row["sub_category"], row["brand"], row["display_name"], row["tr_search_tags"],
                    st_norm, int(row["review_count"] or 0), float(row["avg_rating"] or 0.0),
                    row["ref_price_usd"], int(row["popularity"] or 70), row["image_url"]
                )
                mg_batch.append(rec)
                for st in st_norm.split(","):
                    if st:
                        mg_bridge.append((rec[0], f"TYPE:{st}"))
                        bridge_total += 1
                emit_unified(rec[0], rec[1], rec[2], rec[3], dom_id, rec[5], rec[6], rec[7], rec[8], st_norm, f"MUADIL:{dom_id}", rec[13], "Genel")
                mega_loaded += 1
                if len(mg_batch) >= 25000:
                    cur.executemany("INSERT OR REPLACE INTO mega_tuketici_skular VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", mg_batch)
                    mg_batch.clear()
                if len(mg_bridge) >= 50000:
                    cur.executemany("INSERT INTO barkod_dukkan_tur_koprusu VALUES (?,?)", mg_bridge)
                    mg_bridge.clear()
        if mg_batch:
            cur.executemany("INSERT OR REPLACE INTO mega_tuketici_skular VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", mg_batch)
        if mg_bridge:
            cur.executemany("INSERT INTO barkod_dukkan_tur_koprusu VALUES (?,?)", mg_bridge)
    print(f"LAYER_MEGA_20CAT: {mega_loaded}", flush=True)

    # 3e. Wikidata CC0 Models + OpenLibrary TR Books
    wd_loaded = ol_loaded = 0
    wd_batch, ol_batch = [], []
    if (DM / "wikidata_consumer_models.csv.gz").is_file():
        with gzip.open(DM / "wikidata_consumer_models.csv.gz", "rt", encoding="utf-8", errors="replace", newline="") as f:
            for row in csv.DictReader(f):
                st_norm = normalize_store_types_str(row["store_types"])
                rec = (row["sku_code"], row["family_sku"], row["qid"], row["source"], row["domain_id"], row["sub_category"], row["brand"], row["display_name"], st_norm)
                wd_batch.append(rec)
                emit_unified(rec[0], rec[1], rec[2], rec[3], rec[4], rec[5], rec[6], rec[7], "", st_norm, f"MUADIL:{rec[4]}", 68, "Genel")
                wd_loaded += 1
        if wd_batch:
            cur.executemany("INSERT OR REPLACE INTO wikidata_tuketici_modelleri VALUES (?,?,?,?,?,?,?,?,?)", wd_batch)
    if (DM / "openlibrary_tr_books.csv.gz").is_file():
        with gzip.open(DM / "openlibrary_tr_books.csv.gz", "rt", encoding="utf-8", errors="replace", newline="") as f:
            for row in csv.DictReader(f):
                st_norm = normalize_store_types_str(row["store_types"])
                rec = (row["sku_code"], row["family_sku"], row["barcode"], row["source"], row["domain_id"], row["sub_category"], row["brand"], row["display_name"], st_norm)
                ol_batch.append(rec)
                emit_unified(rec[0], rec[1], rec[2], rec[3], rec[4], rec[5], rec[6], rec[7], "kitap, roman", st_norm, "MUADIL:KITAP_TR", 72, "Genel")
                ol_loaded += 1
        if ol_batch:
            cur.executemany("INSERT OR REPLACE INTO openlibrary_tr_kitaplar VALUES (?,?,?,?,?,?,?,?,?)", ol_batch)
    print(f"LAYER_WIKIDATA={wd_loaded} LAYER_OPENLIBRARY={ol_loaded}", flush=True)

    # Save THE ONE SINGLE UNIFIED SEARCHABLE EXCEL FILE (~550K rows!)
    all_xlsx_proj = safe_save_wb(wb_all, ROOT / "Pakhet_TUM_URUNLER_Master_500K.xlsx")
    all_xlsx_desk = safe_copy_to_desk(all_xlsx_proj, DESK / "Pakhet_TUM_URUNLER_Master_500K.xlsx")
    print(f"UNIFIED_500K_XLSX_OK: {all_xlsx_desk} ({all_xlsx_desk.stat().st_size // 1024} KB, {all_excel_rows} rows)", flush=True)

    # ---- 4. Load 520,659 Turkey Shops into SQLite ----
    chain_rules = []
    for ch in all_chains:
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
                return prof_id, (name if tr_norm(b_disp) in tr_norm(name) else f"{b_disp} — {name}")
        for pid_fb in ("CHAIN:File Market", "CHAIN:IKEA"):
            for prof_id, cname, _ccat, regexes in chain_rules:
                if prof_id == pid_fb and any(rx.search(nb) for rx in regexes):
                    return prof_id, (name if tr_norm(cname) in tr_norm(name) else f"{cname} — {name}")
        b_disp = brand.strip()
        return f"TYPE:{cat}", (name if (not b_disp or tr_norm(b_disp) in tr_norm(name)) else f"{b_disp} — {name}")

    shops_loaded = chain_matched = 0
    s_batch = []
    with gzip.open(DM / "turkey_all_places.csv.gz", "rt", encoding="utf-8", errors="replace", newline="") as f:
        for row in csv.DictReader(f):
            name, brand, cat = row.get("name", ""), row.get("brand", ""), row.get("cat", "")
            prof_id, disp = match_shop(name, brand, cat)
            if prof_id.startswith("CHAIN:"):
                chain_matched += 1
            s_batch.append((
                row["id"], name, brand, disp, cat, cat_name.get(cat, cat), prof_id,
                float(row["lat"]), float(row["lon"]), row.get("mahalle", ""), row.get("ilce", ""),
                row.get("addr", ""), row.get("hours", ""), int(row.get("src") or 0),
            ))
            shops_loaded += 1
            if len(s_batch) >= 25000:
                cur.executemany("INSERT OR REPLACE INTO turkiye_dukkanlari VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", s_batch)
                s_batch.clear()
    if s_batch:
        cur.executemany("INSERT OR REPLACE INTO turkiye_dukkanlari VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", s_batch)

    cur.executescript("""
      CREATE INDEX idx_mg_dom ON mega_tuketici_skular(dikey_id);
      CREATE INDEX idx_mg_brand ON mega_tuketici_skular(marka);
      CREATE INDEX idx_bar_dom ON tr_barkodlu_skular(dikey_id);
      CREATE INDEX idx_rx_etken ON titck_resmi_ilaclar(muadil_grubu);
      CREATE INDEX idx_prof_sku ON profil_sku_stok(stok_profil_id, sku_kodu);
      CREATE INDEX idx_kopru_hedef ON barkod_dukkan_tur_koprusu(hedef_profil_veya_tur);
      CREATE INDEX idx_dukkan_prof ON turkiye_dukkanlari(stok_profil_id);
      CREATE INDEX idx_dukkan_ilce ON turkiye_dukkanlari(ilce);
    """)
    con.commit()
    total_active_skus = cur.execute("SELECT COUNT(*) FROM v_tum_tr_skular").fetchone()[0]
    distinct_families = cur.execute("SELECT COUNT(DISTINCT aile_sku_kodu) FROM v_tum_tr_skular").fetchone()[0]
    con.close()

    # ---- 5. Update Master Overview Workbook (Pakhet_TR_Master_Katalog_ve_Stok.xlsx) ----
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    ozet = [
        ["Master DB Sürümü", "Pakhet Master DB v6.0 — 550K+ Birleşik Tüketici Kataloğu (Tek Dosyada Ctrl+F Her Şey!)"],
        ["Oluşturulma Zamanı (UTC)", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")],
        ["TEK BİRLEŞİK MASTER ÜRÜN EXCELİ", f"Pakhet_TUM_URUNLER_Master_500K.xlsx ({all_excel_rows} ürün tek sayfada!)"],
        ["TOPLAM AKTİF SKU (v_tum_tr_skular)", total_active_skus],
        ["  • Toplam Aile SKU (Parent Family)", distinct_families],
        ["  • 1) 20 Kategorili Mega Tüketici Kataloğu (Xbox, Shark, TV, Kablo, Saat, Elektronik, Ev, Oto, Spor...)", mega_loaded],
        ["  • 2) Open*Facts Temiz Barkodlu TR SKU (Süpermarket/Kozmetik/Ev/Pet)", bar_loaded],
        ["  • 3) TİTCK Resmi Türkiye Ruhsatlı İlaçlar (29.12.2026 — Etkin Madde Muadilli)", titck_loaded],
        ["  • 4) Wikidata CC0 Gerçek Tüketici Modelleri (Oto/Moto, Kamera, Kutu Oyunu, Parfüm, Saat)", wd_loaded],
        ["  • 5) OpenLibrary Türkçe ISBN Kitaplar", ol_loaded],
        ["  • 6) 23 Dikey Atomik Türkiye Çekirdek & Özel Marka SKU", len(tr_core_rows)],
        ["81 İl Gerçek Türkiye Dükkanı", shops_loaded],
        ["  • Zincir Şube Profiline Eşleşen (CHAIN:*)", chain_matched],
        ["Dükkan / Zincir Stok Profili + Köprü", f"{len(store_cat_rows)} profil | {len(profile_sku_rows)} doğrudan bağ + {bridge_total} SKU-dükkan köprüsü"],
        ["Özel Marka Zincir Kilidi (10 Zincir)", sum(excl_counts.values())],
        ["Marka → Dükkan Yönlendirme Kuralı", len(BRAND_STORE_ROUTING)],
        ["Akakçe / Cimri XML Partner Feed Motoru", "pipeline/ingest_xml_feed.py + SQLite merchant_feed_skus"],
        ["KORUNAN GLOBAL ARŞİV (Silinmedi)", f"{of_summary.get('global_archive_skus', 4741762)} Global Open*Facts + {len(tax_archive)} Google Taxonomy"],
    ]

    dom_rows = []
    core_by_dom = {}
    for r in tr_core_rows:
        core_by_dom[r[5]] = core_by_dom.get(r[5], 0) + 1
    for did, dname, desc, st in DOMAINS:
        tot_d = dom_counts.get(did, 0)
        c_cnt = core_by_dom.get(did, 0)
        dom_rows.append([did, dname, desc, st, c_cnt, tot_d - c_cnt, tot_d])

    excl_summary_rows = [[k, chains_by_id.get(k, {}).get("name", k.replace("CHAIN:", "")), v, "Sadece bu zincirde bulunur"] for k, v in sorted(excl_counts.items(), key=lambda kv: -kv[1])]
    muadil_summary_rows = [[k, v] for k, v in sorted(muadil_counts.items(), key=lambda kv: -kv[1])[:2000]]

    style_sheet(wb, "1_Ozet", ["Metrik / Veri Katmanı", "Değer / Kapsam"], ozet, [58, 78])
    style_sheet(wb, "2_Urun_Kategorileri_23_Dikey", ["Dikey ID", "Tüketim Dikey Adı", "Kapsam", "Dükkan Türleri", "Atomik Çekirdek", "Mega+Resmi+Açık", "Toplam SKU"], dom_rows, [22, 42, 62, 44, 16, 18, 16])
    style_sheet(wb, "3_TR_23_Dikey_Atomik_SKU", [
        "Optimize SKU Kodu", "Aile SKU Kodu", "Kısa Kod", "Kaynak", "Eşleşme", "Dikey ID",
        "Tüketim Dikey Adı", "Alt Kategori", "Marka", "Uygulama Görünen Adı", "Nitelik / Tip",
        "Muadil Grubu", "Özel Zincir Kilidi", "Satıldığı Dükkanlar", "Satış Şekli",
        "Fiyat Segmenti", "Mevsimsellik", "Popülerlik", "Yaş Sınırı", "Arama Eşanlamlıları", "Barkod"
    ], tr_core_rows, [18, 18, 12, 24, 20, 18, 30, 22, 22, 40, 20, 24, 20, 28, 16, 14, 14, 12, 10, 44, 14])
    style_sheet(wb, "4_Dukkan_Kategorileri_Profiller", ["Stok Profil ID", "Profil Tipi", "Tür Kodu", "Ad / Zincir", "Grup", "Veri Kaynağı", "Kaynak URL", "Çekirdek SKU", "Şube / İsim Kalıpları"], store_cat_rows, [24, 16, 16, 26, 24, 20, 28, 14, 44])
    style_sheet(wb, "5_Dukkan_Profil_SKU_Stok", ["Stok Profil ID", "Profil / Zincir Adı", "Tip", "Kaynak", "Optimize SKU", "Aile SKU", "Ürün Adı", "Muadil Grubu", "Özel Zincir Kilidi", "Stok Türü"], profile_sku_rows, [22, 24, 18, 18, 20, 18, 38, 24, 18, 26])
    style_sheet(wb, "6_Ozel_Marka_Zincir_Kilitleri", ["Zincir Profil ID", "Zincir Adı", "Kilitli Özel Marka SKU", "Kural"], excl_summary_rows, [24, 22, 22, 40])
    style_sheet(wb, "7_Muadil_ve_EtkinMadde_Gruplari", ["Muadil / Etkin Madde Kodu", "Gruptaki SKU Sayısı"], muadil_summary_rows, [38, 22])
    style_sheet(wb, "8_Marka_Yonlendirme_Motoru", ["Marka", "Dikey ID", "Ürün Grubu", "Hedef Zincir & Dükkanlar", "Örnek Modeller"], [list(x) for x in BRAND_STORE_ROUTING], [20, 22, 22, 44, 58])
    style_sheet(wb, "9_Canli_Teyitli_Stoklar", ["Olay ID", "Tip", "Kare", "Dükkan ID", "Ürün ID", "Detay JSON", "Tarih (UTC)"], live_rows or [["—", "Henüz yeni kayıt bekleniyor", "", "", "", "", ""]], [20, 14, 14, 20, 20, 48, 26])

    master_xlsx_proj = safe_save_wb(wb, ROOT / "Pakhet_TR_Master_Katalog_ve_Stok.xlsx")
    master_xlsx_desk = safe_copy_to_desk(master_xlsx_proj, DESK / "Pakhet_TR_Master_Katalog_ve_Stok.xlsx")
    sqlite_desk = safe_copy_to_desk(sqlite_proj, DESK / "Pakhet_Master_Database.sqlite")

    print("MASTER_V6_COMPLETE:", json.dumps({
        "total_active_skus": total_active_skus,
        "unified_excel_rows": all_excel_rows,
        "distinct_family_skus": distinct_families,
        "mega_20cat_skus": mega_loaded,
        "openfacts_tr_skus": bar_loaded,
        "titck_official_tr_drugs": titck_loaded,
        "wikidata_consumer_models": wd_loaded,
        "openlibrary_tr_books": ol_loaded,
        "curated_23_domain_skus": len(tr_core_rows),
        "turkey_shops_81_provinces": shops_loaded,
        "total_sku_shop_bridge_rows": bridge_total,
        "files_kb": {
            "Pakhet_TUM_URUNLER_Master_500K.xlsx": all_xlsx_desk.stat().st_size // 1024,
            "Pakhet_TR_Master_Katalog_ve_Stok.xlsx": master_xlsx_desk.stat().st_size // 1024,
            "Pakhet_Master_Database.sqlite": sqlite_desk.stat().st_size // 1024,
        },
        "desk_paths": {
            "unified_all": str(all_xlsx_desk),
            "master": str(master_xlsx_desk),
            "sqlite": str(sqlite_desk),
        }
    }, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
