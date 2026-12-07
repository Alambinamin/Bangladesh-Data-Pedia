"""Fetch geoBoundaries ADM3 (544 Upazila boundaries) and Esri Sentinel-2 10m Land Cover raster for Bangladesh."""
from pathlib import Path
import requests

RAW = Path(__file__).resolve().parent / "raw"
RAW.mkdir(parents=True, exist_ok=True)
H = {"User-Agent": "BD-Pedia/2.0"}


def fetch_adm3():
    out = RAW / "bgd_adm3.geojson"
    if out.exists() and out.stat().st_size > 100_000:
        print(f"Cached: {out.name} ({out.stat().st_size:,} bytes)")
        return
    meta = requests.get("https://www.geoboundaries.org/api/current/gbOpen/BGD/ADM3/", headers=H, timeout=20).json()
    dl_url = meta.get("simplifiedGeometryGeoJSON") or meta.get("gjDownloadURL")
    print(f"Downloading ADM3 from: {dl_url}")
    r = requests.get(dl_url, headers=H, timeout=90)
    r.raise_for_status()
    out.write_bytes(r.content)
    data = r.json()
    print(f"Downloaded: {out.name} -> {len(data.get('features', []))} ADM3 features ({len(r.content):,} bytes)")


def fetch_sentinel2_lc():
    out = RAW / "bd_sentinel2_lc.png"
    if out.exists() and out.stat().st_size > 100_000:
        print(f"Cached: {out.name} ({out.stat().st_size:,} bytes)")
        return
    url = (
        "https://ic.imagery1.arcgis.com/arcgis/rest/services/Sentinel2_10m_LandCover/ImageServer/exportImage"
        "?bbox=88.0,20.5,92.7,26.7&bboxSR=4326&size=1200,1560&format=png&f=image"
    )
    print("Downloading Esri Sentinel-2 10m Land Cover composite...")
    r = requests.get(url, headers=H, timeout=60)
    r.raise_for_status()
    out.write_bytes(r.content)
    print(f"Downloaded: {out.name} ({len(r.content):,} bytes)")


if __name__ == "__main__":
    fetch_adm3()
    fetch_sentinel2_lc()
