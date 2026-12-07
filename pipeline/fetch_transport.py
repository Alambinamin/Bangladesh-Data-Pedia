"""Fetch & clip Natural Earth 10m roads & railroads to Bangladesh bounding box, plus enrich pipeline extras."""
import json
from pathlib import Path
import requests
from shapely.geometry import shape, box

RAW = Path(__file__).resolve().parent / "raw"
RAW.mkdir(parents=True, exist_ok=True)
HEADERS = {"User-Agent": "bdciv/1.2"}

# Bangladesh bbox + small buffer for cross-border continuity
BBOX = box(87.7, 20.4, 93.0, 26.9)


def fetch_and_clip_ne(filename: str, out_name: str, keep_props: list[str]):
    out = RAW / out_name
    if out.exists() and out.stat().st_size > 2_000:
        print(f"Cached: {out.name}")
        return
    url = f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/{filename}"
    print(f"Downloading {filename}...")
    r = requests.get(url, headers=HEADERS, timeout=60)
    r.raise_for_status()
    data = r.json()
    feats = []
    for f in data.get("features", []):
        geom = f.get("geometry")
        if not geom:
            continue
        shp = shape(geom)
        if not shp.intersects(BBOX):
            continue
        clipped = shp.intersection(BBOX)
        if clipped.is_empty:
            continue
        props = {k: f.get("properties", {}).get(k) for k in keep_props if k in f.get("properties", {})}
        feats.append({
            "type": "Feature",
            "properties": props,
            "geometry": json.loads(json.dumps(clipped.__geo_interface__)),
        })
    fc = {"type": "FeatureCollection", "features": feats}
    out.write_text(json.dumps(fc), encoding="utf-8")
    print(f"Clipped {filename} -> {out.name}: {len(feats)} features ({out.stat().st_size:,} bytes)")


if __name__ == "__main__":
    fetch_and_clip_ne("ne_10m_roads.geojson", "bgd_roads.geojson", ["type", "scalerank", "level"])
    fetch_and_clip_ne("ne_10m_railroads.geojson", "bgd_railroads.geojson", ["featurecla", "scalerank", "category"])
