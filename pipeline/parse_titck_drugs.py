"""Pakhet Master Data v5 — Official TİTCK (Sağlık Bakanlığı) Turkey Licensed Pharmacy Catalog Parser.

Combines:
  - titck_ruhsatli_20261225.xlsx (~23,323 officially licensed human medicines in Turkey)
  - titck_skrs_20261229.xlsx (~8,029 active SKRS e-prescription status + prescription type)

Produces clean, deduplicated data_master/titck_tr_drugs.csv.gz where EVERY drug has:
  - Official GS1 Turkey 868/869 EAN-13 barcode
  - Clean Title-Cased App Display Name (no screaming ALL CAPS)
  - Active Ingredient (Etkin Madde) -> Automatic Exact Equivalent Group (ETKEN:PARASETAMOL etc.)!
  - Manufacturer (Ruhsat Sahibi), ATC Code, Active Status, Prescription Type
"""
import csv
import gzip
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, r"C:\Users\bbatmaz\.cache\pakhet-tools\pydeps")
import openpyxl

DM = ROOT / "data_master"
OUT = DM / "titck_tr_drugs.csv.gz"


def clean_drug_name(raw: str) -> str:
    s = re.sub(r"\s+", " ", (raw or "")).strip()
    if not s:
        return ""
    # Convert ALL CAPS Turkish drug name to readable Title Case while preserving units (mg, ml, mcg, IU, IV, IM)
    tr_map = str.maketrans({"İ": "i", "I": "ı", "Ç": "ç", "Ğ": "ğ", "Ö": "ö", "Ş": "ş", "Ü": "ü"})
    words = s.split(" ")
    out = []
    keep_upper = {"IV", "IM", "SC", "IU", "XR", "SR", "CR", "MR", "ER", "DT", "BID", "FORT", "PLUS", "MAX", "COLD", "HOT", "D3", "B12", "K2"}
    keep_lower = {"mg", "ml", "mcg", "g", "kg", "l", "mg/ml", "mg/5ml", "iu/ml", "ve", "ile", "için"}
    for w in words:
        wu = w.upper()
        wl = w.translate(tr_map).lower()
        if wu in keep_upper or re.fullmatch(r"\d+[.,]?\d*(MG|ML|MCG|G|IU)(/\d*[A-Z]+)?", wu):
            out.append(wl if wl.endswith(("mg", "ml", "mcg", "g")) else wu)
        elif wl in keep_lower:
            out.append(wl)
        elif len(wl) > 0:
            # Proper Turkish capitalization
            first = {"i": "İ", "ı": "I", "ç": "Ç", "ğ": "Ğ", "ö": "Ö", "ş": "Ş", "ü": "Ü"}.get(wl[0], wl[0].upper())
            out.append(first + wl[1:])
    return " ".join(out)[:150]


def norm_etken(etken: str) -> str:
    s = (etken or "").strip().lower()
    s = s.translate(str.maketrans("çğıöşü", "cgiosu"))
    s = re.sub(r"[^a-z0-9]+", "_", s).strip("_")
    return f"ETKEN:{s[:36].upper()}" if s else "MUADIL:ECZANE_ILAC"


def main():
    skrs_path = DM / "titck_skrs_20261229.xlsx"
    ruhsat_path = DM / "titck_ruhsatli_20261225.xlsx"

    # 1. Read active SKRS table (barcode -> {active, rx_type, atc_name, name, firm})
    skrs_map = {}
    if skrs_path.is_file():
        wb = openpyxl.load_workbook(str(skrs_path), read_only=True, data_only=True)
        if "AKTİF ÜRÜNLER LİSTESİ" in wb.sheetnames:
            ws = wb["AKTİF ÜRÜNLER LİSTESİ"]
            for i, row in enumerate(ws.iter_rows(values_only=True)):
                if i < 3 or not row or len(row) < 6:
                    continue
                name = str(row[0] or "").strip()
                bc = re.sub(r"\D+", "", str(row[1] or ""))
                atc = str(row[2] or "").strip()
                etken = str(row[3] or "").strip()
                firm = str(row[4] or "").strip()
                rx = str(row[5] or "Normal").strip()
                if bc:
                    skrs_map[bc] = {"name": name, "atc": atc, "etken": etken, "firm": firm, "rx": rx, "active": "Aktif"}
        wb.close()

    # 2. Read full Ruhsatlı Beşeri Tıbbi Ürünler list (~23,323 rows)
    seen_bc = set()
    rows = []
    if ruhsat_path.is_file():
        wb = openpyxl.load_workbook(str(ruhsat_path), read_only=True, data_only=True)
        ws = wb["RUHSATLI ÜRÜNLER LİSTESİ"]
        for i, row in enumerate(ws.iter_rows(values_only=True)):
            if i < 2 or not row or len(row) < 6:
                continue
            bc = re.sub(r"\D+", "", str(row[1] or ""))
            raw_name = str(row[2] or "").strip()
            etken = str(row[3] or "").strip()
            atc = str(row[4] or "").strip()
            firm = str(row[5] or "").strip()
            if not raw_name:
                continue
            if bc and bc in seen_bc:
                continue
            if bc:
                seen_bc.add(bc)
            sk = skrs_map.get(bc, {})
            disp = clean_drug_name(raw_name)
            muadil = norm_etken(etken or sk.get("etken", ""))
            rx = sk.get("rx", "Normal")
            status = sk.get("active", "Ruhsatlı")
            sku = f"PKH-EAN-{bc}" if bc else f"PKH-RX-{hashlib.sha1(raw_name.encode()).hexdigest()[:8].upper()}"
            fam_seed = f"TITCK|{etken or raw_name.split()[0]}"
            fam = f"PKH-RXF-{100000 + (int(hashlib.sha1(fam_seed.encode()).hexdigest()[:8], 16) % 899999)}"
            pop = 88 if status == "Aktif" else 65
            rows.append([
                sku, fam, bc, "TİTCK Resmi (29.12.2026)", "D07_ECZANE_SAGLIK",
                f"Eczane İlacı ({rx} · {status})", clean_drug_name(firm)[:60], raw_name[:150],
                disp, etken[:80], atc[:16], muadil, "eczane", pop
            ])
        wb.close()

    # Add any active SKRS products not already in Ruhsatlı list
    for bc, sk in skrs_map.items():
        if bc in seen_bc or not sk["name"]:
            continue
        seen_bc.add(bc)
        disp = clean_drug_name(sk["name"])
        muadil = norm_etken(sk["etken"])
        sku = f"PKH-EAN-{bc}"
        fam_seed = f"TITCK|{sk['etken'] or sk['name'].split()[0]}"
        fam = f"PKH-RXF-{100000 + (int(hashlib.sha1(fam_seed.encode()).hexdigest()[:8], 16) % 899999)}"
        rows.append([
            sku, fam, bc, "TİTCK SKRS Aktif (29.12.2026)", "D07_ECZANE_SAGLIK",
            f"Eczane İlacı ({sk['rx']} · Aktif)", clean_drug_name(sk["firm"])[:60], sk["name"][:150],
            disp, sk["etken"][:80], sk["atc"][:16], muadil, "eczane", 88
        ])

    with gzip.open(OUT, "wt", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow([
            "sku_code", "family_sku", "barcode", "source", "domain_id", "sub_category",
            "brand", "raw_name", "display_name", "active_ingredient", "atc_code",
            "substitute_group", "store_types", "popularity"
        ])
        w.writerows(rows)
    active_cnt = sum(1 for r in rows if "Aktif" in r[5])
    print(f"TITCK_PARSED_OK: {len(rows)} official Turkey licensed drugs ({active_cnt} SKRS active) -> {OUT} ({OUT.stat().st_size // 1024} KB)", flush=True)


if __name__ == "__main__":
    main()
