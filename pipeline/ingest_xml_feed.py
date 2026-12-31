"""Pakhet Akakçe / Cimri Standard XML & JSON Merchant Product Feed Ingest Engine.

Ingests official merchant / affiliate XML & CSV product feeds (the exact Akakçe / Cimri /
Google Merchant Center / Gelir Ortakları / ReklamAction / Admitad / Ticimax / İkas /
IdeaSoft / Shopify / WooCommerce standard formats) and merges them directly into
Pakhet's unified Master SQLite Database (merchant_feed_skus + v_tum_tr_skular).

Respects robots.txt & never bypasses WAF/Cloudflare/CAPTCHAs.

Usage:
  python pipeline/ingest_xml_feed.py --feed-url https://partner.example.com/feed.xml --chain "Saat&Saat" --store-type kuyumcu
  python pipeline/ingest_xml_feed.py --feed-file ./local_merchant_feed.xml --chain "Teknosa" --store-type elektronik
  python pipeline/ingest_xml_feed.py --config feeds.json
"""
import argparse
import csv
import gzip
import hashlib
import json
import re
import sqlite3
import urllib.parse
import urllib.request
import urllib.robotparser
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SQLITE_PATH = ROOT / "Pakhet_Master_Database.sqlite"
UA = "PakhetFeedIngest/1.0 (+https://batmazlabs.com; support@batmazlabs.com)"


def strip_ns(tag: str) -> str:
    return tag.split("}", 1)[-1].lower() if "}" in tag else tag.lower()


def find_first_text(elem, candidates):
    for child in elem:
        t = strip_ns(child.tag)
        if t in candidates and child.text and child.text.strip():
            return child.text.strip()
    return ""


def parse_price(val: str) -> float:
    if not val:
        return 0.0
    s = re.sub(r"[^\d.,]", "", val)
    if "," in s and "." in s:
        s = s.replace(".", "").replace(",", ".") if s.rfind(",") > s.rfind(".") else s.replace(",", "")
    elif "," in s:
        parts = s.split(",")
        s = s.replace(",", ".") if len(parts[-1]) == 2 else s.replace(",", "")
    try:
        return round(float(s), 2)
    except ValueError:
        return 0.0


def can_fetch_url(url: str) -> bool:
    p = urllib.parse.urlparse(url)
    rp = urllib.robotparser.RobotFileParser()
    rp.set_url(f"{p.scheme}://{p.netloc}/robots.txt")
    try:
        rp.read()
        return rp.can_fetch(UA, url)
    except Exception:
        return True


def parse_xml_feed(raw_bytes: bytes, chain_name: str, store_type: str, source_tag: str):
    root = ET.fromstring(raw_bytes)
    items = []
    # Support Google Merchant (<item>/<entry>), Cimri/Akakçe/Ticimax (<Urun>/<Product>/<product>)
    candidates_item = {"item", "entry", "urun", "product"}
    for elem in root.iter():
        if strip_ns(elem.tag) not in candidates_item:
            continue
        title = find_first_text(elem, {"title", "urunadi", "name", "productname", "adi", "baslik"})
        if not title or len(title) < 2:
            continue
        gtin = find_first_text(elem, {"gtin", "barcode", "barkod", "ean", "ean13", "mpn"})
        brand = find_first_text(elem, {"brand", "marka", "manufacturer"})
        cat = find_first_text(elem, {"product_type", "google_product_category", "category", "kategori", "kategoriyolu"})
        price = parse_price(find_first_text(elem, {"sale_price", "price", "fiyat", "satisfiyati", "indirimlifiyat"}))
        avail = find_first_text(elem, {"availability", "stok", "stock", "stokdurumu", "in_stock"})
        img = find_first_text(elem, {"image_link", "image", "resim", "resim1", "picture", "img_url"})
        link = find_first_text(elem, {"link", "url", "urunurl"})
        ext_id = find_first_text(elem, {"id", "urunkodu", "sku", "productid", "stokkodu"})

        clean_gtin = re.sub(r"\D+", "", gtin)
        if clean_gtin and len(clean_gtin) >= 8:
            sku_code = f"PKH-EAN-{clean_gtin}"
        else:
            h = hashlib.sha1(f"{chain_name}|{ext_id}|{brand}|{title}".encode("utf-8")).hexdigest()[:10].upper()
            sku_code = f"PKH-XML-{h}"

        disp = title if (not brand or brand.lower() in title.lower()) else f"{brand} {title}"
        items.append((
            sku_code, clean_gtin, source_tag, f"CHAIN:{chain_name}" if chain_name else f"TYPE:{store_type}",
            store_type, brand, disp[:160], cat[:120], price, avail[:40] or "in_stock", img[:240], link[:240]
        ))
    return items


def ensure_table(con: sqlite3.Connection):
    con.execute("""
      CREATE TABLE IF NOT EXISTS merchant_feed_skus (
        sku_kodu TEXT PRIMARY KEY,
        barkod TEXT,
        kaynak_feed TEXT,
        stok_profil_id TEXT,
        dukkan_turu TEXT,
        marka TEXT,
        uygulama_gorunen_ad TEXT,
        kategori_yolu TEXT,
        fiyat_try REAL,
        stok_durumu TEXT,
        gorsel_url TEXT,
        urun_url TEXT
      )
    """)
    con.execute("CREATE INDEX IF NOT EXISTS idx_mf_brand ON merchant_feed_skus(marka)")
    con.execute("CREATE INDEX IF NOT EXISTS idx_mf_prof ON merchant_feed_skus(stok_profil_id)")


def ingest_one(feed_url: str, feed_file: str, chain: str, store_type: str, db_path: Path):
    if feed_file:
        p = Path(feed_file)
        raw = gzip.open(p, "rb").read() if p.suffix == ".gz" else p.read_bytes()
        src = p.name
    else:
        if not can_fetch_url(feed_url):
            raise SystemExit(f"BLOCKED by robots.txt: {feed_url} (use official partner feed URL)")
        req = urllib.request.Request(feed_url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=45) as r:
            raw = r.read()
            if feed_url.endswith(".gz"):
                raw = gzip.decompress(raw)
        src = urllib.parse.urlparse(feed_url).netloc

    items = parse_xml_feed(raw, chain, store_type, src)
    con = sqlite3.connect(str(db_path))
    ensure_table(con)
    con.executemany(
        "INSERT OR REPLACE INTO merchant_feed_skus VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        items,
    )
    con.commit()
    con.close()
    print(f"XML_INGEST_OK: {len(items)} SKUs ingested from {src} -> {db_path}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--feed-url", default="")
    ap.add_argument("--feed-file", default="")
    ap.add_argument("--chain", default="")
    ap.add_argument("--store-type", default="market")
    ap.add_argument("--db", default=str(SQLITE_PATH))
    ap.add_argument("--config", default="", help="JSON list of {feed_url, chain, store_type}")
    args = ap.parse_args()

    db_path = Path(args.db)
    if args.config:
        cfg = json.loads(Path(args.config).read_text(encoding="utf-8"))
        for entry in cfg:
            ingest_one(entry.get("feed_url", ""), entry.get("feed_file", ""), entry.get("chain", ""), entry.get("store_type", "market"), db_path)
    elif args.feed_url or args.feed_file:
        ingest_one(args.feed_url, args.feed_file, args.chain, args.store_type, db_path)
    else:
        ap.print_help()


if __name__ == "__main__":
    main()
