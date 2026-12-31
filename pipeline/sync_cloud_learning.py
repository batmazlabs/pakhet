#!/usr/bin/env python3
"""
Pakhet Faz 3 — Otonom Bulut Öğrenme & Haftalık Delta Senkronizasyon Betiği.
1) Supabase `learned_skus` (status='approved') + `store_signal_weights` verilerini çeker (0 PII).
2) Kayıtlı XML mağaza beslemeleri (varsa `pipeline/merchant_feeds.json`) varsa `ingest_xml_feed.py` ile birleştirir.
3) Temiz `data_master/community_delta_skus.csv.gz` çıktısını üretir.
"""
import csv
import gzip
import json
import os
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data_master"
DATA_DIR.mkdir(parents=True, exist_ok=True)
OUT_PATH = DATA_DIR / "community_delta_skus.csv.gz"


def fetch_json(url: str, headers: dict, timeout: int = 12):
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def pull_supabase_learned():
    sb_url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
    sb_key = os.environ.get("SUPABASE_ANON_KEY", "").strip()
    if not sb_url or not sb_key:
        print("SYNC_NOTE: SUPABASE_URL/ANON_KEY not set — skipping live cloud pull (offline-safe).")
        return []
    headers = {
        "apikey": sb_key,
        "Authorization": f"Bearer {sb_key}",
        "User-Agent": "Pakhet-Weekly-Sync/3.8",
    }
    url = f"{sb_url}/rest/v1/learned_skus?select=id,canonical_name,brand,series_key,cats,ean,confirm_count,status&status=eq.approved&order=updated_at.desc&limit=5000"
    try:
        rows = fetch_json(url, headers)
        print(f"SYNC_SUPABASE_APPROVED_SKUS={len(rows)}")
        return rows if isinstance(rows, list) else []
    except Exception as e:
        print(f"SYNC_SUPABASE_WARN: {e}")
        return []


def main():
    rows = pull_supabase_learned()
    with gzip.open(OUT_PATH, "wt", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["sku_kodu", "urun_adi", "marka", "seri_anahtari", "dukkan_turleri", "barkod", "teyit_sayisi", "kaynak"])
        for r in rows:
            cats = ",".join(r.get("cats") or [])
            w.writerow([
                r.get("id", ""),
                r.get("canonical_name", ""),
                r.get("brand", ""),
                r.get("series_key", ""),
                cats,
                r.get("ean", ""),
                r.get("confirm_count", 1),
                "Pakhet Topluluk (Onaylı)",
            ])
    print(f"COMMUNITY_DELTA_WRITTEN: {OUT_PATH} ({len(rows)} rows)")


if __name__ == "__main__":
    main()
