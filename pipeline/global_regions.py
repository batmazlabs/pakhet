"""Küresel Ülke & Bölge Bazlı Bulut Kütüphanesi Üreticisi (Overture Maps + Foursquare Apache 2.0).

Ülke / bölge bazında karelendirilmiş statik bulut dizinleri üretir:
  data/<country_code>/index.json
  data/<country_code>/t/<a>_<b>.json

Kullanım:
  python pipeline/global_regions.py --region tr --out public/data/tr
  python pipeline/global_regions.py --region de --out public/data/de
"""
import argparse
import json
import math
import os
import subprocess
from datetime import datetime, timezone

from build_places import overture_feature

TILE = 0.02
PER_DEG = round(1 / TILE)

# Küresel bölge ve büyük metropol çapaları (20 dil pazarı dahil)
GLOBAL_SHARDS = {
    "de": [
        {"name": "Berlin", "code": "DE-BE", "center": [52.52, 13.405], "bbox": [13.08, 52.33, 13.76, 52.68]},
        {"name": "Munich", "code": "DE-BY", "center": [48.137, 11.576], "bbox": [11.36, 48.06, 11.73, 48.25]},
        {"name": "Hamburg", "code": "DE-HH", "center": [53.551, 9.993], "bbox": [9.72, 53.39, 10.33, 53.74]},
        {"name": "Frankfurt", "code": "DE-HE", "center": [50.11, 8.682], "bbox": [8.47, 50.01, 8.81, 50.23]},
    ],
    "gb": [
        {"name": "London", "code": "GB-LDN", "center": [51.507, -0.127], "bbox": [-0.51, 51.28, 0.33, 51.69]},
        {"name": "Manchester", "code": "GB-MAN", "center": [53.48, -2.242], "bbox": [-2.40, 53.35, -2.05, 53.58]},
    ],
    "fr": [
        {"name": "Paris", "code": "FR-PAR", "center": [48.856, 2.352], "bbox": [2.15, 48.75, 2.55, 48.96]},
        {"name": "Lyon", "code": "FR-LYO", "center": [45.764, 4.835], "bbox": [4.70, 45.68, 4.98, 45.84]},
    ],
    "es": [
        {"name": "Madrid", "code": "ES-MD", "center": [40.416, -3.703], "bbox": [-3.88, 40.31, -3.52, 40.56]},
        {"name": "Barcelona", "code": "ES-BCN", "center": [41.385, 2.173], "bbox": [2.05, 41.31, 2.26, 41.47]},
    ],
    "it": [
        {"name": "Rome", "code": "IT-RM", "center": [41.902, 12.496], "bbox": [12.34, 41.78, 12.64, 42.02]},
        {"name": "Milan", "code": "IT-MI", "center": [45.464, 9.19], "bbox": [9.04, 45.38, 9.30, 45.54]},
    ],
    "nl": [
        {"name": "Amsterdam", "code": "NL-AMS", "center": [52.367, 4.904], "bbox": [4.72, 52.27, 5.08, 52.44]},
    ],
    "us": [
        {"name": "New York", "code": "US-NYC", "center": [40.712, -74.006], "bbox": [-74.26, 40.49, -73.70, 40.92]},
        {"name": "Los Angeles", "code": "US-LA", "center": [34.052, -118.243], "bbox": [-118.67, 33.70, -118.15, 34.34]},
    ],
    "jp": [
        {"name": "Tokyo", "code": "JP-13", "center": [35.676, 139.65], "bbox": [139.52, 35.53, 139.92, 35.82]},
        {"name": "Osaka", "code": "JP-27", "center": [34.693, 135.502], "bbox": [135.37, 34.58, 135.61, 34.78]},
    ],
    "kr": [
        {"name": "Seoul", "code": "KR-11", "center": [37.566, 126.978], "bbox": [126.76, 37.42, 127.19, 37.70]},
    ],
    "pl": [{"name": "Warsaw", "code": "PL-WAW", "center": [52.229, 21.012], "bbox": [20.85, 52.09, 21.27, 52.37]}],
    "se": [{"name": "Stockholm", "code": "SE-STO", "center": [59.329, 18.068], "bbox": [17.85, 59.22, 18.25, 59.43]}],
    "br": [{"name": "Sao Paulo", "code": "BR-SP", "center": [-23.55, -46.633], "bbox": [-46.83, -23.75, -46.37, -23.35]}],
    "ae": [{"name": "Dubai", "code": "AE-DU", "center": [25.204, 55.27], "bbox": [55.08, 25.02, 55.45, 25.33]}],
}


def tile_key(lat, lon):
    return f"{math.floor(lat * PER_DEG)}_{math.floor(lon * PER_DEG)}"


def build_country_shard(region, out_dir):
    shards = GLOBAL_SHARDS.get(region.lower())
    if not shards:
        raise SystemExit(f"Desteklenmeyen küresel bölge: {region}. Seçenekler: {', '.join(sorted(GLOBAL_SHARDS))}")

    os.makedirs(os.path.join(out_dir, "t"), exist_ok=True)
    tiles = {}
    seen = set()
    total = 0

    for sh in shards:
        bbox = ",".join(str(x) for x in sh["bbox"])
        tmp_file = os.path.join(out_dir, f"tmp_{sh['code']}.geojsonseq")
        print(f"Overture indiriliyor: {sh['name']} ({bbox})…", flush=True)
        subprocess.run(["overturemaps", "download", f"--bbox={bbox}", "-f", "geojsonseq", "--type=place", "-o", tmp_file], check=True, timeout=1200)
        with open(tmp_file, encoding="utf-8") as fin:
            for line in fin:
                line = line.strip().lstrip("\x1e")
                if not line:
                    continue
                try:
                    rec = overture_feature(json.loads(line))
                except ValueError:
                    continue
                if not rec or rec["id"] in seen:
                    continue
                seen.add(rec["id"])
                k = tile_key(rec["lat"], rec["lon"])
                t = tiles.setdefault(k, {"p": [], "l": {}})
                t["p"].append([rec["id"], rec["name"], rec["cat"], round(rec["lat"], 5), round(rec["lon"], 5), -1, rec.get("addr", ""), rec.get("hours", ""), rec["src"]])
                total += 1
        os.remove(tmp_file)

    for k, t in tiles.items():
        with open(os.path.join(out_dir, "t", f"{k}.json"), "w", encoding="utf-8") as f:
            json.dump(t, f, ensure_ascii=False, separators=(",", ":"))

    idx = {
        "v": 3,
        "region": region.upper(),
        "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "tile": TILE,
        "attribution": "© Overture Maps Foundation (CDLA-Permissive 2.0, Foursquare OS Places Apache 2.0)",
        "counts": {"total": total, "tiles": len(tiles)},
        "zones": [{"name": s["name"], "code": s["code"], "center": s["center"]} for s in shards],
    }
    with open(os.path.join(out_dir, "index.json"), "w", encoding="utf-8") as f:
        json.dump(idx, f, ensure_ascii=False, indent=2)
    print(f"Bölge {region.upper()}: {total} dükkan, {len(tiles)} kare -> {out_dir}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--region", required=True, help="Ülke kodu (de, gb, fr, es, it, nl, us, jp, kr, pl, se, br, ae)")
    ap.add_argument("--out", required=True, help="Çıktı klasörü")
    a = ap.parse_args()
    build_country_shard(a.region, a.out)
