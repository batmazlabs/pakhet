"""Pakhet Master Data v5 — OpenLibrary Real Turkish Books (ISBN) Extractor.

Fetches real Turkish books (language:tur) from OpenLibrary's public Search API
with polite pacing and clean deduplication by ISBN / title+author.
"""
import csv
import gzip
import hashlib
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data_master" / "openlibrary_tr_books.csv.gz"
HDR = {"User-Agent": "PakhetMasterData/1.0 (https://batmazlabs.com; support@batmazlabs.com)"}


def fetch_page(page: int, limit: int = 100):
    params = urllib.parse.urlencode({
        "q": "language:tur",
        "sort": "editions",
        "page": page,
        "limit": limit,
        "fields": "key,title,author_name,isbn,publisher,first_publish_year",
    })
    url = f"https://openlibrary.org/search.json?{params}"
    req = urllib.request.Request(url, headers=HDR)
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    seen = set()
    rows = []
    max_pages = 80  # up to 8,000 top popular Turkish books cleanly in ~50s
    num_found = 0
    for pg in range(1, max_pages + 1):
        try:
            d = fetch_page(pg, 100)
            if pg == 1:
                num_found = d.get("numFound", 0)
                print(f"OPENLIBRARY_TR_TOTAL_AVAILABLE: {num_found}", flush=True)
            docs = d.get("docs", [])
            if not docs:
                break
            for doc in docs:
                title = re.sub(r"\s+", " ", (doc.get("title") or "")).strip()
                if not title or len(title) < 2 or len(title) > 140:
                    continue
                authors = doc.get("author_name") or []
                author = authors[0].strip() if authors else ""
                pubs = doc.get("publisher") or []
                pub = pubs[0].strip()[:60] if pubs else ""
                isbns = doc.get("isbn") or []
                isbn13 = next((x for x in isbns if len(x) == 13 and x.isdigit()), "")
                isbn = isbn13 or (isbns[0] if isbns else "")
                key = (title.lower()[:50], author.lower()[:30])
                if key in seen:
                    continue
                seen.add(key)
                h = hashlib.sha1(f"OL|{title}|{author}".encode("utf-8")).hexdigest()[:8].upper()
                sku = f"PKH-ISBN-{isbn}" if isbn13 else f"PKH-BOOK-{h}"
                fam = f"PKH-BKF-{h[:6]}"
                disp = f"{title} — {author}" if author and author.lower() not in title.lower() else title
                rows.append([sku, fam, isbn, "OpenLibrary TR", "D09_KITAP_KIRTASIYE", "Kitap (Türkçe)", pub or author, disp[:150], "kitapci,kirtasiye"])
            if pg % 10 == 0:
                print(f"  OL page {pg}/{max_pages} -> kept={len(rows)}", flush=True)
        except Exception as e:
            print(f"OL_ERR page {pg}: {e}", flush=True)
            if pg > 5:
                break
        time.sleep(0.35)

    with gzip.open(OUT, "wt", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["sku_code", "family_sku", "barcode", "source", "domain_id", "sub_category", "brand", "display_name", "store_types"])
        w.writerows(rows)
    print(f"OPENLIBRARY_DONE: {len(rows)} Turkish books (out of {num_found} available) -> {OUT} ({OUT.stat().st_size // 1024} KB)", flush=True)


if __name__ == "__main__":
    main()
