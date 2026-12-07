"""Fetch enhanced real-world datasets for BD-Pedia:
1. Historical BBS census (1991, 2001, 2011, 2022) & Bangla names from citypopulation.de
2. Bangladesh Multidimensional Poverty Index (MPI) CSV from HDX
3. NOAA IBTrACS North Indian Ocean cyclone tracks (filtered to Bangladesh region)
"""
from pathlib import Path
import requests

RAW = Path(__file__).resolve().parent / "raw"
RAW.mkdir(parents=True, exist_ok=True)
HEADERS = {"User-Agent": "BD-Pedia/2.0 (educational strategy atlas)"}


def fetch_citypop():
    out = RAW / "citypop_bd_admin.html"
    if out.exists() and out.stat().st_size > 100_000:
        print(f"Cached: {out.name}")
        return
    r = requests.get("https://www.citypopulation.de/en/bangladesh/admin/", headers=HEADERS, timeout=30)
    r.raise_for_status()
    out.write_text(r.text, encoding="utf-8")
    print(f"Downloaded: {out.name} ({len(r.text):,} chars)")


def fetch_mpi():
    out = RAW / "bgd_mpi.csv"
    if out.exists() and out.stat().st_size > 200:
        print(f"Cached: {out.name}")
        return
    url = "https://data.humdata.org/dataset/3dff0e65-7aea-4eb0-9be8-af68af882911/resource/ef76973c-1d4e-451b-8a30-56c71492cb9e/download/bgd_mpi.csv"
    r = requests.get(url, headers=HEADERS, timeout=20)
    r.raise_for_status()
    out.write_text(r.text, encoding="utf-8")
    print(f"Downloaded: {out.name} ({len(r.text):,} chars)")


def fetch_cyclones():
    out = RAW / "ibtracs_bd_cyclones.csv"
    if out.exists() and out.stat().st_size > 1_000:
        print(f"Cached: {out.name}")
        return
    url = "https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.NI.list.v04r01.csv"
    try:
        r = requests.get(url, headers=HEADERS, timeout=45)
        r.raise_for_status()
        lines = r.text.splitlines()
        header = lines[0]
        keep = [header]
        cols = header.split(",")
        idx_season = cols.index("SEASON")
        idx_lat = cols.index("LAT")
        idx_lon = cols.index("LON")
        for line in lines[2:]:
            parts = line.split(",")
            if len(parts) <= max(idx_season, idx_lat, idx_lon):
                continue
            try:
                yr = int(parts[idx_season])
                lat = float(parts[idx_lat])
                lon = float(parts[idx_lon])
            except ValueError:
                continue
            if yr >= 1990 and 19.0 <= lat <= 27.0 and 87.0 <= lon <= 94.0:
                keep.append(line)
        out.write_text("\n".join(keep), encoding="utf-8")
        print(f"Downloaded & filtered: {out.name} ({len(keep)-1} track points)")
    except Exception as e:
        print(f"Cyclone fetch skipped: {e}")


if __name__ == "__main__":
    fetch_citypop()
    try:
        fetch_mpi()
    except Exception as e:
        print(f"MPI fetch skipped: {e}")
    fetch_cyclones()
