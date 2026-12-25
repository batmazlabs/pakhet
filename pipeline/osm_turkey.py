"""Türkiye'nin tamamı için OpenStreetMap dükkanlarını ve yerleşim noktalarını çıkarır.

Geofabrik'in günlük Türkiye dosyası (.osm.pbf) indirilir, osmium ile sadece gereken etiketler süzülür,
pyosmium ile noktalar (yollar için ağırlık merkezi) okunur. Çıktı Overpass cevabıyla aynı biçimdedir,
böylece build_places.load_osm aynen kullanılır.

Kullanım: python pipeline/osm_turkey.py data_raw/osm_tr.json [--pbf mevcut.pbf]
"""
import argparse
import json
import os
import shutil
import socket
import subprocess
import time
import urllib.request

import osmium

GEOFABRIK_URLS = [
    "https://download.geofabrik.de/europe/turkey-latest.osm.pbf",
    "https://download.openstreetmap.fr/extracts/europe/turkey-latest.osm.pbf",
]
USER_AGENT = "PakhetDirectoryBuilder/3.5 (+https://batmazlabs.com)"


def _prefer_ipv4():
    """GitHub Actions Ubuntu runner'da rotasız IPv6 [Errno 101] hatasını önlemek için IPv4 tercih et."""
    orig = socket.getaddrinfo

    def getaddrinfo_v4(host, port, family=0, type=0, proto=0, flags=0):
        try:
            res = orig(host, port, socket.AF_INET, type, proto, flags)
            if res:
                return res
        except OSError:
            pass
        return orig(host, port, family, type, proto, flags)

    socket.getaddrinfo = getaddrinfo_v4


def download_pbf(dest):
    _prefer_ipv4()
    curl = shutil.which("curl")
    last_err = None
    for url in GEOFABRIK_URLS:
        for attempt in range(1, 4):
            tmp = f"{dest}.part"
            try:
                print(f"İndiriliyor (deneme {attempt}/3): {url}", flush=True)
                if curl:
                    subprocess.run(
                        [
                            curl, "-4", "-fSL",
                            "--connect-timeout", "20",
                            "--retry", "3",
                            "--retry-delay", "5",
                            "-A", USER_AGENT,
                            "-o", tmp,
                            url,
                        ],
                        check=True,
                    )
                else:
                    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
                    with urllib.request.urlopen(req, timeout=180) as r, open(tmp, "wb") as out:
                        shutil.copyfileobj(r, out, 1024 * 1024)
                if os.path.getsize(tmp) < 20_000_000:
                    raise RuntimeError(f"Beklenenden küçük PBF dosyası: {os.path.getsize(tmp)} byte")
                os.replace(tmp, dest)
                return
            except Exception as e:
                last_err = e
                print(f"İndirme hatası ({url}, deneme {attempt}): {e}", flush=True)
                if os.path.exists(tmp):
                    try:
                        os.remove(tmp)
                    except OSError:
                        pass
                time.sleep(4 * attempt)
    raise RuntimeError(f"Türkiye PBF dosyası indirilemedi: {last_err}")
FILTERS = [
    "nwr/shop",
    "nwr/amenity=restaurant,fast_food,cafe,pharmacy,marketplace,ice_cream,fuel",
    "nwr/craft=tailor,shoemaker,key_cutter,upholsterer,dressmaker",
    "n/place=neighbourhood,suburb,quarter,village,town,city",
]
KEEP_TAGS = ("name", "name:tr", "brand", "shop", "amenity", "craft", "cuisine", "opening_hours",
             "addr:street", "addr:housenumber", "place")


class Collector(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.elements = []

    def _tags(self, o):
        return {k: o.tags[k] for k in KEEP_TAGS if k in o.tags}

    def node(self, n):
        t = self._tags(n)
        if not (t.get("shop") or t.get("amenity") or t.get("craft") or t.get("place")):
            return
        if not n.location.valid():
            return
        self.elements.append({"type": "node", "id": n.id, "lat": round(n.location.lat, 6), "lon": round(n.location.lon, 6), "tags": t})

    def way(self, w):
        t = self._tags(w)
        if not (t.get("shop") or t.get("amenity") or t.get("craft")):
            return
        lats, lons = [], []
        for nd in w.nodes:
            if nd.location.valid():
                lats.append(nd.location.lat)
                lons.append(nd.location.lon)
        if not lats:
            return
        self.elements.append({"type": "way", "id": w.id, "center": {"lat": round(sum(lats) / len(lats), 6), "lon": round(sum(lons) / len(lons), 6)}, "tags": t})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--pbf", default="data_raw/turkey-latest.osm.pbf")
    args = ap.parse_args()
    os.makedirs(os.path.dirname(args.pbf) or ".", exist_ok=True)
    if not os.path.exists(args.pbf):
        print("Geofabrik Türkiye dosyası indiriliyor…", flush=True)
        download_pbf(args.pbf)
    print(f"PBF: {os.path.getsize(args.pbf) // (1024 * 1024)} MB", flush=True)
    filtered = args.pbf.replace(".osm.pbf", "-shops.osm.pbf")
    subprocess.run(["osmium", "tags-filter", "--overwrite", "-o", filtered, args.pbf, *FILTERS], check=True)
    h = Collector()
    h.apply_file(filtered, locations=True, idx="flex_mem")
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump({"elements": h.elements}, f, ensure_ascii=False)
    shops = sum(1 for e in h.elements if not e["tags"].get("place"))
    print(f"OSM Türkiye: {shops} dükkan/mekân, {len(h.elements) - shops} yerleşim noktası -> {args.out}")


if __name__ == "__main__":
    main()
