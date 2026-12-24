"""Türkiye'nin TÜM 81 ili (Adana -> Düzce) için koordinat, ISO 3166-2 kodu ve Overture/OSM sınırları.

Kullanım:
  python pipeline/provinces.py data_raw/provinces.json
  python pipeline/provinces.py data_raw/provinces.json --top 20
"""
import argparse
import json
import urllib.parse
import urllib.request

# (ad, ISO 3166-2, merkez enlem, merkez boylam, yedek yarıçap derece)
PROVINCES = [
    ("Adana", "TR-01", 37.00, 35.32, 0.90),
    ("Adıyaman", "TR-02", 37.76, 38.28, 0.65),
    ("Afyonkarahisar", "TR-03", 38.76, 30.54, 0.95),
    ("Ağrı", "TR-04", 39.72, 43.05, 0.85),
    ("Amasya", "TR-05", 40.65, 35.83, 0.60),
    ("Ankara", "TR-06", 39.93, 32.86, 1.30),
    ("Antalya", "TR-07", 36.90, 30.70, 1.35),
    ("Artvin", "TR-08", 41.18, 41.82, 0.65),
    ("Aydın", "TR-09", 37.84, 27.84, 0.75),
    ("Balıkesir", "TR-10", 39.65, 27.88, 1.00),
    ("Bilecik", "TR-11", 40.14, 29.98, 0.55),
    ("Bingöl", "TR-12", 38.88, 40.50, 0.65),
    ("Bitlis", "TR-13", 38.40, 42.11, 0.65),
    ("Bolu", "TR-14", 40.73, 31.61, 0.70),
    ("Burdur", "TR-15", 37.72, 30.29, 0.70),
    ("Bursa", "TR-16", 40.19, 29.06, 0.85),
    ("Çanakkale", "TR-17", 40.15, 26.41, 0.90),
    ("Çankırı", "TR-18", 40.60, 33.62, 0.70),
    ("Çorum", "TR-19", 40.55, 34.95, 0.85),
    ("Denizli", "TR-20", 37.77, 29.09, 0.85),
    ("Diyarbakır", "TR-21", 37.91, 40.24, 0.95),
    ("Edirne", "TR-22", 41.68, 26.56, 0.75),
    ("Elazığ", "TR-23", 38.67, 39.22, 0.75),
    ("Erzincan", "TR-24", 39.75, 39.49, 0.85),
    ("Erzurum", "TR-25", 39.90, 41.27, 1.15),
    ("Eskişehir", "TR-26", 39.78, 30.52, 0.95),
    ("Gaziantep", "TR-27", 37.07, 37.38, 0.75),
    ("Giresun", "TR-28", 40.91, 38.39, 0.65),
    ("Gümüşhane", "TR-29", 40.46, 39.48, 0.60),
    ("Hakkari", "TR-30", 37.57, 43.74, 0.70),
    ("Hatay", "TR-31", 36.20, 36.16, 0.70),
    ("Isparta", "TR-32", 37.76, 30.55, 0.75),
    ("Mersin", "TR-33", 36.81, 34.64, 1.05),
    ("İstanbul", "TR-34", 41.01, 28.98, 0.75),
    ("İzmir", "TR-35", 38.42, 27.14, 0.90),
    ("Kars", "TR-36", 40.60, 43.09, 0.75),
    ("Kastamonu", "TR-37", 41.39, 33.78, 0.90),
    ("Kayseri", "TR-38", 38.72, 35.48, 0.95),
    ("Kırklareli", "TR-39", 41.73, 27.22, 0.65),
    ("Kırşehir", "TR-40", 39.15, 34.16, 0.65),
    ("Kocaeli", "TR-41", 40.77, 29.92, 0.55),
    ("Konya", "TR-42", 37.87, 32.48, 1.60),
    ("Kütahya", "TR-43", 39.42, 29.98, 0.85),
    ("Malatya", "TR-44", 38.35, 38.31, 0.85),
    ("Manisa", "TR-45", 38.61, 27.43, 0.85),
    ("Kahramanmaraş", "TR-46", 37.58, 36.93, 0.90),
    ("Mardin", "TR-47", 37.31, 40.73, 0.80),
    ("Muğla", "TR-48", 37.21, 28.36, 1.05),
    ("Muş", "TR-49", 38.74, 41.49, 0.70),
    ("Nevşehir", "TR-50", 38.62, 34.71, 0.60),
    ("Niğde", "TR-51", 37.97, 34.68, 0.70),
    ("Ordu", "TR-52", 40.98, 37.88, 0.65),
    ("Rize", "TR-53", 41.02, 40.52, 0.55),
    ("Sakarya", "TR-54", 40.76, 30.39, 0.60),
    ("Samsun", "TR-55", 41.29, 36.33, 0.80),
    ("Siirt", "TR-56", 37.93, 41.94, 0.60),
    ("Sinop", "TR-57", 42.03, 35.15, 0.65),
    ("Sivas", "TR-58", 39.75, 37.02, 1.25),
    ("Tekirdağ", "TR-59", 40.98, 27.51, 0.65),
    ("Tokat", "TR-60", 40.31, 36.55, 0.80),
    ("Trabzon", "TR-61", 41.00, 39.72, 0.60),
    ("Tunceli", "TR-62", 39.11, 39.55, 0.65),
    ("Şanlıurfa", "TR-63", 37.16, 38.79, 1.05),
    ("Uşak", "TR-64", 38.68, 29.41, 0.60),
    ("Van", "TR-65", 38.50, 43.38, 1.05),
    ("Yozgat", "TR-66", 39.82, 34.81, 0.90),
    ("Zonguldak", "TR-67", 41.45, 31.79, 0.55),
    ("Aksaray", "TR-68", 38.37, 34.03, 0.70),
    ("Bayburt", "TR-69", 40.26, 40.22, 0.45),
    ("Karaman", "TR-70", 37.18, 33.22, 0.75),
    ("Kırıkkale", "TR-71", 39.85, 33.51, 0.55),
    ("Batman", "TR-72", 37.88, 41.13, 0.55),
    ("Şırnak", "TR-73", 37.52, 42.46, 0.65),
    ("Bartın", "TR-74", 41.63, 32.34, 0.45),
    ("Ardahan", "TR-75", 41.11, 42.70, 0.55),
    ("Iğdır", "TR-76", 39.92, 44.04, 0.50),
    ("Yalova", "TR-77", 40.65, 29.27, 0.35),
    ("Karabük", "TR-78", 41.20, 32.62, 0.55),
    ("Kilis", "TR-79", 36.72, 37.12, 0.35),
    ("Osmaniye", "TR-80", 37.07, 36.25, 0.45),
    ("Düzce", "TR-81", 40.84, 31.16, 0.45),
]

OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]


def fetch_bounds(provs):
    codes = "|".join(p[1] for p in provs)
    q = f'[out:json][timeout:180];rel["boundary"="administrative"]["admin_level"="4"]["ISO3166-2"~"^({codes})$"];out bb tags;'
    data = urllib.parse.urlencode({"data": q}).encode()
    for url in OVERPASS:
        try:
            req = urllib.request.Request(url, data=data, headers={"User-Agent": "pakhet-cloud-data/2.0 (batmazlabs.com)"})
            with urllib.request.urlopen(req, timeout=180) as r:
                js = json.loads(r.read())
            out = {}
            for el in js.get("elements", []):
                b = el.get("bounds")
                code = (el.get("tags") or {}).get("ISO3166-2")
                if b and code:
                    out[code] = (b["minlon"], b["minlat"], b["maxlon"], b["maxlat"])
            if len(out) >= 15:
                return out
        except Exception as e:  # noqa: BLE001
            print("Overpass sınır hatası:", e, flush=True)
    return {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out", nargs="?", default="provinces.json")
    ap.add_argument("--top", type=int, default=81, help="Kaç il dahil edilsin (varsayılan: 81 tüm Türkiye)")
    args = ap.parse_args()

    selected = PROVINCES[: max(1, min(81, args.top))]
    bounds = fetch_bounds(selected)
    rows = []
    for name, code, lat, lon, r in selected:
        bb = bounds.get(code) or (lon - r * 1.3, lat - r, lon + r * 1.3, lat + r)
        rows.append({"name": name, "code": code, "center": [lat, lon], "bbox": [round(x, 4) for x in bb], "exact": code in bounds})
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, indent=1)
    print(f"{len(rows)} il ({sum(r['exact'] for r in rows)} tanesi gerçek sınırla) -> {args.out}")


if __name__ == "__main__":
    main()
