import csv
import io
import json
from pathlib import Path
import requests

RAW_DIR = Path(__file__).resolve().parent / "raw"
RAW_DIR.mkdir(parents=True, exist_ok=True)
HEADERS = {"User-Agent": "bdciv-pipeline/1.0 (https://github.com/bdciv)"}


def fetch_json(url: str, dest: Path):
    if dest.exists():
        print(f"cached: {dest.name}")
        return json.loads(dest.read_text(encoding="utf-8"))
    print(f"fetching: {url}")
    r = requests.get(url, timeout=60, headers=HEADERS)
    r.raise_for_status()
    dest.write_bytes(r.content)
    return r.json()


def fetch_geoboundaries():
    for level in ("ADM1", "ADM2"):
        meta = requests.get(
            f"https://www.geoboundaries.org/api/current/gbOpen/BGD/{level}/",
            timeout=30,
            headers=HEADERS,
        ).json()
        gj_url = meta.get("simplifiedGeometryGeoJSON") or meta.get("gjDownloadURL")
        gj = fetch_json(gj_url, RAW_DIR / f"bgd_{level.lower()}.geojson")
        names = [f["properties"].get("shapeName") for f in gj["features"]]
        print(f"  {level}: {len(names)} features -> {names[:8]}...")


def fetch_natural_earth():
    countries = fetch_json(
        "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson",
        RAW_DIR / "ne_50m_countries.geojson",
    )
    bgd_bbox = (87.0, 19.5, 93.8, 27.5)
    keep = []
    for f in countries["features"]:
        iso = f["properties"].get("ISO_A3") or f["properties"].get("ADM0_A3")
        if iso in ("BGD", "IND", "MMR", "BTN", "NPL"):
            keep.append(f)
    (RAW_DIR / "ne_neighbors.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": keep}), encoding="utf-8"
    )
    print(f"  neighbors extracted: {[f['properties'].get('ADMIN') for f in keep]}")

    rivers = fetch_json(
        "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson",
        RAW_DIR / "ne_10m_rivers.geojson",
    )
    # Filter rivers touching the Bangladesh bounding box
    from shapely.geometry import shape, box
    region = box(*bgd_bbox)
    reg_rivers = []
    for f in rivers["features"]:
        geom = f.get("geometry")
        if not geom:
            continue
        if shape(geom).intersects(region):
            reg_rivers.append(f)
    (RAW_DIR / "bgd_rivers.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": reg_rivers}), encoding="utf-8"
    )
    print(f"  rivers intersecting region: {len(reg_rivers)} -> {[f['properties'].get('name') for f in reg_rivers]}")


def fetch_wri_power_plants():
    dest = RAW_DIR / "bgd_power_plants_wri.json"
    if dest.exists():
        print(f"cached: {dest.name}")
        return
    url = "https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv"
    print(f"fetching WRI power plants CSV...")
    r = requests.get(url, timeout=90, headers=HEADERS)
    r.raise_for_status()
    reader = csv.DictReader(io.StringIO(r.text))
    bgd_plants = [row for row in reader if row.get("country") == "BGD"]
    dest.write_text(json.dumps(bgd_plants, indent=2), encoding="utf-8")
    print(f"  WRI BGD plants: {len(bgd_plants)}")


def fetch_worldbank():
    indicators = {
        "gdp_usd": "NY.GDP.MKTP.CD",
        "gdp_per_capita": "NY.GDP.PCAP.CD",
        "pop_total": "SP.POP.TOTL",
        "emp_agri_pct": "SL.AGR.EMPL.ZS",
        "emp_ind_pct": "SL.IND.EMPL.ZS",
        "emp_srv_pct": "SL.SRV.EMPL.ZS",
        "electricity_pct": "EG.ELC.ACCS.ZS",
        "internet_pct": "IT.NET.USER.ZS",
        "urban_pct": "SP.URB.TOTL.IN.ZS",
        "forest_pct": "AG.LND.FRST.ZS",
        "agri_land_pct": "AG.LND.AGRI.ZS",
        "arable_pct": "AG.LND.ARBL.ZS",
        "literacy_pct": "SE.ADT.LITR.ZS",
        "poverty_pct": "SI.POV.NAHC",
        "agri_gdp_pct": "NV.AGR.TOTL.ZS",
        "ind_gdp_pct": "NV.IND.TOTL.ZS",
        "manuf_gdp_pct": "NV.IND.MANF.ZS",
        "srv_gdp_pct": "NV.SRV.TOTL.ZS",
    }
    out = {}
    for key, code in indicators.items():
        url = f"https://api.worldbank.org/v2/country/BGD/indicator/{code}?format=json&mrv=10"
        r = requests.get(url, timeout=30, headers=HEADERS).json()
        rows = r[1] if isinstance(r, list) and len(r) > 1 and r[1] else []
        latest = next((row for row in rows if row.get("value") is not None), None)
        out[key] = {
            "indicator": code,
            "year": latest["date"] if latest else None,
            "value": latest["value"] if latest else None,
            "name": latest["indicator"]["value"] if latest else code,
        }
    (RAW_DIR / "worldbank_bgd.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"  World Bank indicators fetched: {len(out)}")


def fetch_wikipedia_districts():
    url = "https://en.wikipedia.org/w/api.php"
    params = {
        "action": "parse",
        "page": "Districts_of_Bangladesh",
        "prop": "wikitext",
        "format": "json",
    }
    r = requests.get(url, params=params, timeout=30, headers=HEADERS).json()
    wt = r["parse"]["wikitext"]["*"]
    (RAW_DIR / "wiki_districts.wikitext").write_text(wt, encoding="utf-8")
    print(f"  Wikipedia Districts_of_Bangladesh wikitext: {len(wt)} chars")


def test_elevation():
    r = requests.get(
        "https://api.open-meteo.com/v1/elevation?latitude=23.8103,22.3569,24.8949&longitude=90.4125,91.7832,91.8687",
        timeout=20,
        headers=HEADERS,
    )
    print(f"  Open-Meteo elevation test [{r.status_code}]: {r.json()}")


if __name__ == "__main__":
    fetch_geoboundaries()
    fetch_natural_earth()
    fetch_wri_power_plants()
    fetch_worldbank()
    fetch_wikipedia_districts()
    test_elevation()
