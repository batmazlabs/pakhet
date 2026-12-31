"""Pakhet Master Data v5 — Wikidata CC0 Real Consumer Brand + Model Extractor.

Fetches tens of thousands of real-world non-food consumer products (smartphones,
watches, smartwatches, cameras, lenses, laptops, tablets, GPUs, CPUs, game consoles,
musical instruments, perfumes, board games, video games, sneakers, cars & motorcycles)
from Wikidata's official CC0 SPARQL endpoint.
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
OUT = ROOT / "data_master" / "wikidata_consumer_models.csv.gz"
HDR = {
    "User-Agent": "PakhetMasterData/1.0 (https://batmazlabs.com; support@batmazlabs.com)",
    "Accept": "application/sparql-results+json",
}

# (query_name, domain_id, sub_category, store_types, sparql_body)
QUERIES = [
    ("Smartphones", "D06_ELEKTRONIK", "Akıllı Telefon", "elektronik,telefoncu", """
      SELECT DISTINCT ?item ?itemLabel ?brandLabel WHERE {
        ?item wdt:P31/wdt:P279* wd:Q22645 .
        OPTIONAL { ?item wdt:P176 ?brand . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
      } LIMIT 6000
    """),
    ("MobilePhones", "D06_ELEKTRONIK", "Cep Telefonu", "elektronik,telefoncu", """
      SELECT DISTINCT ?item ?itemLabel ?brandLabel WHERE {
        ?item wdt:P31 wd:Q17517 .
        OPTIONAL { ?item wdt:P176 ?brand . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
      } LIMIT 4000
    """),
    ("WatchesAndSmartwatches", "D18_SAAT_KUYUM_OPTIK", "Kol Saati & Akıllı Saat", "kuyumcu,avm,elektronik", """
      SELECT DISTINCT ?item ?itemLabel ?brandLabel WHERE {
        { ?item wdt:P31/wdt:P279* wd:Q178794 . }
        UNION { ?item wdt:P31/wdt:P279* wd:Q360040 . }
        UNION { ?item wdt:P31/wdt:P279* wd:Q122248 . }
        UNION { ?item wdt:P176 ?b . VALUES ?b { wd:Q332009 wd:Q1093385 wd:Q659553 wd:Q217365 wd:Q62288 wd:Q159722 wd:Q1551775 wd:Q267230 wd:Q319631 wd:Q670560 } }
        OPTIONAL { ?item wdt:P176 ?brand . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
      } LIMIT 5000
    """),
    ("CamerasAndLenses", "D21_MUZIK_FOTOGRAF", "Fotoğraf Makinesi & Lens", "fotograf,elektronik", """
      SELECT DISTINCT ?item ?itemLabel ?brandLabel WHERE {
        { ?item wdt:P31/wdt:P279* wd:Q20888659 . }
        UNION { ?item wdt:P31/wdt:P279* wd:Q192234 . }
        UNION { ?item wdt:P31 wd:Q62925 . }
        OPTIONAL { ?item wdt:P176 ?brand . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
      } LIMIT 6000
    """),
    ("LaptopsAndTablets", "D06_ELEKTRONIK", "Laptop & Tablet", "elektronik", """
      SELECT DISTINCT ?item ?itemLabel ?brandLabel WHERE {
        { ?item wdt:P31/wdt:P279* wd:Q3962 . }
        UNION { ?item wdt:P31/wdt:P279* wd:Q155972 . }
        OPTIONAL { ?item wdt:P176 ?brand . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
      } LIMIT 5000
    """),
    ("GPUsAndCPUs", "D06_ELEKTRONIK", "Ekran Kartı & İşlemci", "elektronik", """
      SELECT DISTINCT ?item ?itemLabel ?brandLabel WHERE {
        { ?item wdt:P31/wdt:P279* wd:Q183484 . }
        UNION { ?item wdt:P31/wdt:P279* wd:Q5297 . }
        OPTIONAL { ?item wdt:P176 ?brand . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
      } LIMIT 5000
    """),
    ("GameConsolesAndHeadphones", "D06_ELEKTRONIK", "Oyun Konsolu & Ses", "elektronik", """
      SELECT DISTINCT ?item ?itemLabel ?brandLabel WHERE {
        { ?item wdt:P31/wdt:P279* wd:Q8076 . }
        UNION { ?item wdt:P31/wdt:P279* wd:Q186819 . }
        OPTIONAL { ?item wdt:P176 ?brand . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
      } LIMIT 3000
    """),
    ("MusicalInstruments", "D21_MUZIK_FOTOGRAF", "Müzik Aleti", "muzik", """
      SELECT DISTINCT ?item ?itemLabel ?brandLabel WHERE {
        { ?item wdt:P31/wdt:P279* wd:Q6607 . ?item wdt:P176 ?brand . }
        UNION { ?item wdt:P31/wdt:P279* wd:Q163829 . ?item wdt:P176 ?brand . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
      } LIMIT 4000
    """),
    ("Perfumes", "D03_KOZMETIK", "Parfüm", "kozmetik,avm", """
      SELECT DISTINCT ?item ?itemLabel ?brandLabel WHERE {
        ?item wdt:P31/wdt:P279* wd:Q131746 .
        OPTIONAL { ?item wdt:P176 ?brand . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
      } LIMIT 4000
    """),
    ("BoardGames", "D09_KITAP_KIRTASIYE", "Kutu Oyunu", "oyuncak,kitapci", """
      SELECT DISTINCT ?item ?itemLabel ?brandLabel WHERE {
        ?item wdt:P31 wd:Q131436 .
        OPTIONAL { ?item wdt:P123 ?brand . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
      } LIMIT 6000
    """),
    ("VideoGames", "D06_ELEKTRONIK", "Video Oyunu", "elektronik,oyuncak", """
      SELECT DISTINCT ?item ?itemLabel ?brandLabel WHERE {
        ?item wdt:P31 wd:Q7889 .
        ?item wdt:P400 ?plat .
        VALUES ?plat { wd:Q10683 wd:Q10677 wd:Q19610114 wd:Q63184502 wd:Q98973368 }
        OPTIONAL { ?item wdt:P123 ?brand . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
      } LIMIT 12000
    """),
    ("SneakersAndFootwear", "D05_GIYIM_AYAKKABI", "Ayakkabı & Sneaker", "ayakkabi,spor", """
      SELECT DISTINCT ?item ?itemLabel ?brandLabel WHERE {
        { ?item wdt:P31/wdt:P279* wd:Q512804 . }
        UNION { ?item wdt:P31 wd:Q22676 . ?item wdt:P176 ?brand . }
        OPTIONAL { ?item wdt:P176 ?brand . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
      } LIMIT 3000
    """),
    ("CarAndMotoModels", "D08_YAPI_OTO", "Otomobil & Motosiklet Modeli (Yedek Parça)", "oto_parca,oto_servis,bisiklet", """
      SELECT DISTINCT ?item ?itemLabel ?brandLabel WHERE {
        { ?item wdt:P31 wd:Q3231690 . ?item wdt:P176 ?brand . }
        UNION { ?item wdt:P31 wd:Q23866334 . ?item wdt:P176 ?brand . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
      } LIMIT 12000
    """),
]

QID_RE = re.compile(r"^Q\d+$")


def run_sparql(query: str):
    url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": query, "format": "json"})
    req = urllib.request.Request(url, headers=HDR)
    with urllib.request.urlopen(req, timeout=55) as r:
        return json.loads(r.read().decode("utf-8"))["results"]["bindings"]


def make_fam(brand: str, name: str, dom_id: str) -> str:
    k = f"{dom_id}|{brand.lower()[:20]}|{name.lower()[:28]}"
    h = int(hashlib.sha1(k.encode("utf-8")).hexdigest()[:8], 16)
    return f"PKH-WD-{100000 + (h % 899999)}"


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    seen = set()
    rows = []
    for qname, dom_id, subcat, stypes, sparql in QUERIES:
        try:
            res = run_sparql(sparql)
            added = 0
            for b in res:
                uri = b.get("item", {}).get("value", "")
                qid = uri.rsplit("/", 1)[-1]
                lbl = (b.get("itemLabel", {}).get("value") or "").strip()
                br = (b.get("brandLabel", {}).get("value") or "").strip()
                if not lbl or QID_RE.match(lbl) or len(lbl) < 2 or len(lbl) > 120:
                    continue
                if QID_RE.match(br):
                    br = ""
                if qid in seen:
                    continue
                seen.add(qid)
                disp = lbl if (not br or br.lower() in lbl.lower()) else f"{br} {lbl}"
                sku = f"PKH-WD-{qid}"
                fam = make_fam(br, lbl, dom_id)
                rows.append([sku, fam, qid, "Wikidata CC0", dom_id, subcat, br, disp, stypes])
                added += 1
            print(f"WD_OK {qname}: raw={len(res)} kept={added}", flush=True)
        except Exception as e:
            print(f"WD_ERR {qname}: {e}", flush=True)
        time.sleep(1.2)

    with gzip.open(OUT, "wt", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["sku_code", "family_sku", "qid", "source", "domain_id", "sub_category", "brand", "display_name", "store_types"])
        w.writerows(rows)
    print(f"WIKIDATA_DONE: {len(rows)} consumer models -> {OUT} ({OUT.stat().st_size // 1024} KB)", flush=True)


if __name__ == "__main__":
    main()
