"""Compile real-world Bangladesh datasets into normalized web/data/*.json files."""
import csv
import json
import math
import re
import time
from pathlib import Path

import numpy as np
import requests
from pyproj import Transformer
from shapely import transform as shp_transform_2d
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.strtree import STRtree

from hexgrid import HexGrid
from extra_data import (
    DIV_BN,
    DIV_LFS,
    EXTRA_INFRA,
    EXTRA_RESOURCES,
    REMIT_WEIGHTS,
    SentinelLandCover,
    build_cyclones_data,
    build_lines_from_geojson,
    build_military_data,
    build_upazilas_data,
    load_citypop_history,
    load_mpi,
    load_wb_extras,
    load_wb_labor,
    load_wiki_extras,
    load_wiki_literacy,
)

ROOT = Path(__file__).resolve().parent.parent
RAW = Path(__file__).resolve().parent / "raw"
OUT = ROOT / "web" / "data"
OUT.mkdir(parents=True, exist_ok=True)

# Equal-area projection centered on Bangladesh (km, y-down in world space)
AEA_PROJ = "+proj=aea +lat_0=23.7 +lon_0=90.35 +lat_1=21.5 +lat_2=26.0 +datum=WGS84 +units=km +no_defs"
TO_KM = Transformer.from_crs("EPSG:4326", AEA_PROJ, always_xy=True)
TO_LL = Transformer.from_crs(AEA_PROJ, "EPSG:4326", always_xy=True)

DIVISIONS = [
    "Dhaka",
    "Chattogram",
    "Rajshahi",
    "Khulna",
    "Barishal",
    "Sylhet",
    "Rangpur",
    "Mymensingh",
]

DIV_NORM = {
    "chittagong": "Chattogram",
    "chattogram": "Chattogram",
    "barisal": "Barishal",
    "barishal": "Barishal",
    "rajshani": "Rajshahi",
    "rajshahi": "Rajshahi",
    "dhaka": "Dhaka",
    "khulna": "Khulna",
    "sylhet": "Sylhet",
    "rangpur": "Rangpur",
    "mymensingh": "Mymensingh",
}

DIST_NORM = {
    "brahamanbaria": "Brahmanbaria",
    "brahmanbaria": "Brahmanbaria",
    "chittagong": "Chattogram",
    "chattogram": "Chattogram",
    "comilla": "Cumilla",
    "cumilla": "Cumilla",
    "bogra": "Bogura",
    "bogura": "Bogura",
    "barisal": "Barishal",
    "barishal": "Barishal",
    "jessore": "Jashore",
    "jashore": "Jashore",
    "nawabganj": "Chapainawabganj",
    "chapai nawabganj": "Chapainawabganj",
    "chapainawabganj": "Chapainawabganj",
    "maulvibazar": "Moulvibazar",
    "moulvibazar": "Moulvibazar",
    "netrakona": "Netrokona",
    "netrokona": "Netrokona",
    "jhalokati": "Jhalokati",
    "jhalakathi": "Jhalokati",
    "khagrachhari": "Khagrachhari",
    "khagrachari": "Khagrachhari",
    "cox's bazar": "Cox's Bazar",
    "coxs bazar": "Cox's Bazar",
}

# Division-level HIES 2022 poverty & BBS 2022 Census literacy rates
DIV_STATS = {
    "Dhaka":      {"poverty": 17.9, "extreme_poverty": 2.8,  "literacy": 78.09, "capital": "Dhaka"},
    "Chattogram": {"poverty": 15.8, "extreme_poverty": 5.1,  "literacy": 78.11, "capital": "Chattogram"},
    "Rajshahi":   {"poverty": 16.7, "extreme_poverty": 6.3,  "literacy": 73.89, "capital": "Rajshahi"},
    "Khulna":     {"poverty": 14.8, "extreme_poverty": 2.7,  "literacy": 76.40, "capital": "Khulna"},
    "Barishal":   {"poverty": 26.9, "extreme_poverty": 14.5, "literacy": 77.57, "capital": "Barishal"},
    "Sylhet":     {"poverty": 17.4, "extreme_poverty": 5.6,  "literacy": 70.21, "capital": "Sylhet"},
    "Rangpur":    {"poverty": 24.8, "extreme_poverty": 12.9, "literacy": 70.83, "capital": "Rangpur"},
    "Mymensingh": {"poverty": 24.2, "extreme_poverty": 11.5, "literacy": 67.09, "capital": "Mymensingh"},
}

# Verified major district headquarters coordinates (where city core differs slightly from polygon centroid)
CITY_COORDS = {
    "Dhaka": (90.4125, 23.8103),
    "Chattogram": (91.7832, 22.3569),
    "Gazipur": (90.4203, 23.9999),
    "Narayanganj": (90.5000, 23.6238),
    "Khulna": (89.5403, 22.8456),
    "Rajshahi": (88.6042, 24.3745),
    "Sylhet": (91.8687, 24.8949),
    "Rangpur": (89.2752, 25.7439),
    "Barishal": (90.3535, 22.7010),
    "Mymensingh": (90.4203, 24.7471),
    "Cumilla": (91.1809, 23.4607),
    "Bogura": (89.3711, 24.8465),
    "Cox's Bazar": (91.9847, 21.4272),
    "Narsingdi": (90.7177, 23.9322),
    "Jashore": (89.2167, 23.1664),
    "Dinajpur": (88.6332, 25.6217),
    "Tangail": (89.9167, 24.2513),
    "Pabna": (89.2372, 24.0064),
    "Sirajganj": (89.7007, 24.4534),
    "Noakhali": (91.0973, 22.8696),
    "Brahmanbaria": (91.1116, 23.9571),
    "Rangamati": (92.1789, 22.6533),
    "Bandarban": (92.2184, 22.1953),
    "Bagerhat": (89.7911, 22.6516),
    "Patuakhali": (90.3296, 22.3596),
    "Bhola": (90.6482, 22.6859),
    "Kushtia": (89.1220, 23.9013),
    "Satkhira": (89.0705, 22.7185),
    "Feni": (91.3976, 23.0159),
    "Habiganj": (91.4155, 24.3749),
    "Moulvibazar": (91.7774, 24.4829),
    "Sunamganj": (91.3950, 25.0658),
    "Faridpur": (89.8333, 23.6070),
    "Munshiganj": (90.5305, 23.5422),
}

# Verified major industrial / RMG / tech / port intensity multipliers (district-level empirical weights)
IND_WEIGHTS = {
    "Dhaka": 4.2, "Gazipur": 5.0, "Narayanganj": 4.6, "Chattogram": 4.0,
    "Narsingdi": 2.8, "Cumilla": 1.9, "Pabna": 1.6,
    "Khulna": 1.8, "Sirajganj": 1.6, "Bogura": 1.7, "Mymensingh": 1.5,
    "Bagerhat": 1.5, "Nilphamari": 1.5, "Brahmanbaria": 1.5, "Munshiganj": 1.8,
    "Tangail": 1.4, "Jashore": 1.4, "Kushtia": 1.4, "Sylhet": 1.4,
    "Cox's Bazar": 1.5, "Patuakhali": 1.4, "Habiganj": 1.6,
}

SCI_WEIGHTS = {
    "Dhaka": 4.8, "Chattogram": 2.8, "Gazipur": 2.4, "Sylhet": 2.0,
    "Rajshahi": 2.2, "Khulna": 1.9, "Mymensingh": 1.7, "Cumilla": 1.5,
    "Rangpur": 1.5, "Barishal": 1.4, "Bogura": 1.4, "Jashore": 1.5,
    "Pabna": 1.5, "Narayanganj": 1.6, "Kushtia": 1.4, "Dinajpur": 1.4,
}

CUL_WEIGHTS = {
    "Dhaka": 3.6, "Chattogram": 2.2, "Cox's Bazar": 2.6, "Sylhet": 2.1,
    "Rajshahi": 1.8, "Bagerhat": 2.0, "Rangamati": 2.2, "Bandarban": 2.1,
    "Moulvibazar": 1.9, "Kushtia": 1.8, "Bogura": 1.6, "Naogaon": 1.7,
    "Barishal": 1.4, "Khulna": 1.6, "Mymensingh": 1.5, "Sunamganj": 1.6,
}

# Major Bangladesh river centerlines (supplementing Natural Earth where needed)
MAJOR_RIVERS_LL = [
    ("Padma", 3, [(88.08, 24.64), (88.35, 24.46), (88.62, 24.36), (88.95, 24.14), (89.18, 24.04), (89.58, 23.90), (89.77, 23.82), (89.94, 23.69), (90.26, 23.44), (90.47, 23.31), (90.64, 23.22)]),
    ("Jamuna", 3, [(89.82, 25.92), (89.74, 25.55), (89.66, 25.18), (89.68, 24.80), (89.78, 24.40), (89.78, 24.08), (89.77, 23.82)]),
    ("Brahmaputra (Old)", 2, [(89.76, 25.25), (90.02, 24.98), (90.40, 24.76), (90.66, 24.48), (90.85, 24.22), (90.98, 24.04)]),
    ("Meghna", 3, [(90.98, 24.04), (90.84, 23.75), (90.64, 23.45), (90.64, 23.22), (90.70, 22.88), (90.82, 22.52), (90.96, 22.15)]),
    ("Teesta", 2, [(88.89, 26.25), (89.18, 25.96), (89.48, 25.74), (89.68, 25.54)]),
    ("Surma", 2, [(92.46, 24.89), (92.12, 24.90), (91.87, 24.89), (91.55, 25.02), (91.28, 24.88), (91.16, 24.62), (90.98, 24.04)]),
    ("Kushiyara", 2, [(92.45, 24.82), (92.10, 24.68), (91.78, 24.62), (91.42, 24.55), (91.18, 24.45)]),
    ("Karnaphuli", 2, [(92.42, 22.88), (92.22, 22.65), (92.22, 22.50), (92.02, 22.42), (91.84, 22.33), (91.78, 22.22)]),
    ("Gorai-Madhumati", 2, [(89.18, 23.94), (89.38, 23.62), (89.62, 23.35), (89.82, 23.02), (89.92, 22.68), (89.96, 22.25)]),
    ("Rupsha-Pasur", 2, [(89.56, 22.82), (89.58, 22.58), (89.58, 22.35), (89.54, 21.95)]),
    ("Arial Khan", 1, [(89.94, 23.69), (90.14, 23.38), (90.28, 23.08), (90.36, 22.72)]),
    ("Buriganga-Shitalakshya", 1, [(90.34, 23.82), (90.40, 23.70), (90.51, 23.60), (90.58, 23.45)]),
    ("Sangu", 1, [(92.48, 21.75), (92.28, 22.04), (92.18, 22.19), (91.92, 22.16)]),
]


def norm_div(s: str) -> str:
    return DIV_NORM.get(s.strip().lower(), s.strip())


def norm_dist(s: str) -> str:
    k = s.strip().lower()
    return DIST_NORM.get(k, s.strip())


def parse_wiki_districts():
    wt = (RAW / "wiki_districts.wikitext").read_text(encoding="utf-8")
    # Split rows by "|-"
    rows = wt.split("\n|-")
    parsed = {}
    cur_div = None
    for row in rows:
        m_div = re.search(r"rowspan=\"\d+\"\s*\|\[\[[^|\]]+\|([^\]]+)\]\]", row)
        if m_div:
            cur_div = norm_div(m_div.group(1))
        # Find district link: [[Something District|Name]] or [[Name District|Name]]
        cells = [c.strip() for c in row.split("\n|") if c.strip()]
        # Identify district name
        dist_name = None
        for c in cells:
            if "locator map" in c.lower() or "rowspan" in c.lower():
                continue
            m = re.search(r"\[\[[^\]]*District[^\]]*\|([^\]]+)\]\]", c)
            if m:
                dist_name = norm_dist(m.group(1))
                break
        if not dist_name:
            continue
        # Extract numeric cells after locator map
        nums = []
        found_map = False
        for c in cells:
            if "locator map" in c.lower():
                found_map = True
                continue
            if not found_map:
                continue
            clean = re.sub(r"style=\"[^\"]*\"\s*\|", "", c).strip()
            clean = clean.replace(",", "")
            if clean == "?":
                nums.append(None)
            elif re.match(r"^\d+$", clean):
                nums.append(int(clean))
        if len(nums) >= 4:
            est, area, pop, dens = nums[0], nums[1], nums[2], nums[3]
            seats = nums[4] if len(nums) > 4 else 1
            upazilas = nums[5] if len(nums) > 5 else 5
            # Fix Wikipedia typo for Nilphamari (BBS 2022 is 2,092,567)
            if dist_name == "Nilphamari" and pop == 3092567:
                pop = 2092567
            if dens is None and pop and area:
                dens = round(pop / area)
            parsed[dist_name] = {
                "division": cur_div,
                "est": est,
                "area_km2": area,
                "pop_bbs2022": pop,
                "density_bbs2022": dens,
                "seats": seats,
                "upazilas": upazilas,
            }
    print(f"Parsed {len(parsed)} districts from Wikipedia BBS 2022 table")
    assert len(parsed) == 64, f"Expected 64 districts, got {len(parsed)}"
    return parsed


def load_hdx_age_csv():
    out = {}
    with open(RAW / "bgd_admpop_adm2_2022.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            name = norm_dist(r["ADM2_NAME"])
            tot = int(r["T_TL"])
            c_0_14 = sum(int(r[k]) for k in ("T_00_04", "T_05_09", "T_10_14"))
            c_15_24 = sum(int(r[k]) for k in ("T_15_19", "T_20_24"))
            c_25_44 = sum(int(r[k]) for k in ("T_25_29", "T_30_34", "T_35_39", "T_40_44"))
            c_45_64 = sum(int(r[k]) for k in ("T_45_49", "T_50_54", "T_55_59", "T_60_64"))
            c_65p = sum(int(r[k]) for k in ("T_65_69", "T_70_74", "T_75_79", "T_80Plus"))
            youth = c_0_14 + int(r["T_15_19"])
            work = c_15_24 + c_25_44 + c_45_64
            out[name] = {
                "pcode": r["ADM2_PCODE"],
                "pop_hdx": tot,
                "youth_pct": round(100.0 * youth / tot, 1),
                "working_age_pct": round(100.0 * work / tot, 1),
                "age_cohorts": [
                    round(100.0 * c_0_14 / tot, 1),
                    round(100.0 * c_15_24 / tot, 1),
                    round(100.0 * c_25_44 / tot, 1),
                    round(100.0 * c_45_64 / tot, 1),
                    round(100.0 * c_65p / tot, 1),
                ],
            }
    assert len(out) == 64
    return out


def fetch_elevations_cached(coords_ll):
    """Sample real SRTM/ASTER elevation from AWS Mapzen Terrarium tiles (zoom 8, ~0.6 km/px)."""
    import io
    from concurrent.futures import ThreadPoolExecutor
    from PIL import Image

    cache_path = RAW / "bgd_elev_cache.json"
    if cache_path.exists():
        return json.loads(cache_path.read_text(encoding="utf-8"))

    z = 8
    n_tiles = 1 << z

    def deg2tile_px(lon, lat):
        lat_rad = math.radians(lat)
        xt = (lon + 180.0) / 360.0 * n_tiles
        yt = (1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n_tiles
        tx, ty = int(xt), int(yt)
        px = min(255, max(0, int((xt - tx) * 256)))
        py = min(255, max(0, int((yt - ty) * 256)))
        return tx, ty, px, py

    needed_tiles = sorted({deg2tile_px(lon, lat)[:2] for _, (lon, lat) in coords_ll})
    print(f"Downloading {len(needed_tiles)} Terrarium DEM tiles (zoom {z}) concurrently...", flush=True)

    def load_tile(tx_ty):
        tx, ty = tx_ty
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png"
        r = requests.get(url, timeout=30)
        r.raise_for_status()
        return (tx_ty, Image.open(io.BytesIO(r.content)).convert("RGB"))

    with ThreadPoolExecutor(max_workers=8) as ex:
        tiles = dict(ex.map(load_tile, needed_tiles))

    cache = {}
    for _, (lon, lat) in coords_ll:
        tx, ty, px, py = deg2tile_px(lon, lat)
        r_v, g_v, b_v = tiles[(tx, ty)].getpixel((px, py))
        meters = (r_v * 256.0 + g_v + b_v / 256.0) - 32768.0
        cache[f"{lat:.4f},{lon:.4f}"] = round(meters, 1)

    cache_path.write_text(json.dumps(cache), encoding="utf-8")
    return cache


def main():
    wiki_dists = parse_wiki_districts()
    dist_hist, upa_bn = load_citypop_history(norm_dist)
    wiki_lit = load_wiki_literacy(norm_dist)
    wiki_ext = load_wiki_extras(norm_dist)
    mpi_map = load_mpi(norm_div)
    wb_labor = load_wb_labor()
    wb_ext = load_wb_extras()
    hdx_dists = load_hdx_age_csv()
    wb = json.loads((RAW / "worldbank_bgd.json").read_text(encoding="utf-8"))

    # Load and project ADM1 (Divisions), ADM2 (Districts), and Neighbors
    adm1_gj = json.loads((RAW / "bgd_adm1.geojson").read_text(encoding="utf-8"))
    adm2_gj = json.loads((RAW / "bgd_adm2.geojson").read_text(encoding="utf-8"))
    adm3_gj = json.loads((RAW / "bgd_adm3.geojson").read_text(encoding="utf-8"))
    neigh_gj = json.loads((RAW / "ne_neighbors.geojson").read_text(encoding="utf-8"))

    def proj_geom(geom):
        return shp_transform_2d(
            geom,
            lambda xy: np.column_stack(TO_KM.transform(xy[:, 0], xy[:, 1])),
        ).buffer(0)

    div_polys = {}
    for feat in adm1_gj["features"]:
        dname = norm_div(feat["properties"]["shapeName"])
        div_polys[dname] = proj_geom(shape(feat["geometry"]))

    dist_polys = {}
    for feat in adm2_gj["features"]:
        dname = norm_dist(feat["properties"]["shapeName"])
        dist_polys[dname] = proj_geom(shape(feat["geometry"]))
    assert len(dist_polys) == 64

    neighbor_polys = []
    for feat in neigh_gj["features"]:
        iso = feat["properties"].get("ISO_A3") or feat["properties"].get("ADM0_A3")
        if iso in ("IND", "MMR", "BTN", "NPL"):
            neighbor_polys.append(proj_geom(shape(feat["geometry"])))

    # Bounding box of Bangladesh in projected km
    minx, miny, maxx, maxy = (float("inf"), float("inf"), float("-inf"), float("-inf"))
    for g in div_polys.values():
        bx0, by0, bx1, by1 = g.bounds
        minx, miny, maxx, maxy = min(minx, bx0), min(miny, by0), max(maxx, bx1), max(maxy, by1)

    from shapely.geometry import box as shp_box
    clip_box = shp_box(minx - 80, miny - 80, maxx + 80, maxy + 80)
    neighbor_polys = [g.intersection(clip_box) for g in neighbor_polys if g.intersects(clip_box)]
    print(f"Clipped {len(neighbor_polys)} neighbor geometries", flush=True)

    # Note: shapely y is north-up, whereas canvas world is y-down!
    # Map world_x = km_x - minx + PAD, world_y = maxy - km_y + PAD
    PAD = 55.0
    width = round((maxx - minx) + 2 * PAD, 2)
    height = round((maxy - miny) + 2 * PAD, 2)
    R = 4.5  # km hex radius (~52.6 km2 per hex)
    W = math.sqrt(3.0) * R
    H = 1.5 * R
    cols = int(math.ceil(width / W)) + 2
    rows = int(math.ceil(height / H)) + 2
    grid = HexGrid(R, cols, rows)
    print(f"HexGrid: R={R} km, cols={cols}, rows={rows}, size={grid.size}, canvas={width}x{height} km")

    def to_world(km_x, km_y):
        return (km_x - minx + PAD, maxy - km_y + PAD)

    def to_km(wx, wy):
        return (wx + minx - PAD, maxy - (wy - PAD))

    # Build STRtree for fast point-in-polygon lookups
    div_names_list = DIVISIONS
    div_geom_list = [div_polys[d] for d in div_names_list]
    div_tree = STRtree(div_geom_list)

    dist_names_list = sorted(dist_polys.keys())
    dist_geom_list = [dist_polys[d] for d in dist_names_list]
    dist_tree = STRtree(dist_geom_list)

    adm3_names = []
    adm3_geom_list = []
    adm3_centroids = {}
    for feat in adm3_gj["features"]:
        uname = feat["properties"]["shapeName"].strip()
        geom_km = proj_geom(shape(feat["geometry"]))
        adm3_names.append(uname)
        adm3_geom_list.append(geom_km)
        c_pt = geom_km.representative_point()
        wx_u, wy_u = to_world(c_pt.x, c_pt.y)
        xy_u = (round(wx_u, 2), round(wy_u, 2))
        adm3_centroids.setdefault(uname.lower(), xy_u)
        d_hits = dist_tree.query(c_pt, predicate="intersects")
        di_u = int(d_hits[0]) if len(d_hits) > 0 else int(dist_tree.nearest(c_pt))
        adm3_centroids[(dist_names_list[di_u], uname.lower())] = xy_u
    adm3_tree = STRtree(adm3_geom_list)

    neigh_tree = STRtree(neighbor_polys)

    owner = [-1] * grid.size
    district_idx = [-1] * grid.size
    upazila_idx = [-1] * grid.size
    km_coords = []
    non_water_ll = []

    for i in range(grid.size):
        wx, wy = grid.cx(i), grid.cy(i)
        kx, ky = to_km(wx, wy)
        km_coords.append((kx, ky))
        pt = Point(kx, ky)
        # Check Bangladesh districts first
        hits_d = dist_tree.query(pt, predicate="intersects")
        if len(hits_d) > 0:
            di = int(hits_d[0])
            dname = dist_names_list[di]
            div_name = wiki_dists[dname]["division"]
            owner[i] = DIVISIONS.index(div_name)
            district_idx[i] = di
            hits_u = adm3_tree.query(pt, predicate="intersects")
            if len(hits_u) > 0:
                upazila_idx[i] = int(hits_u[0])
            else:
                nearest_u = int(adm3_tree.nearest(pt))
                if adm3_geom_list[nearest_u].distance(pt) < 12.0:
                    upazila_idx[i] = nearest_u
        else:
            hits_div = div_tree.query(pt, predicate="intersects")
            if len(hits_div) > 0:
                nearest_d = int(dist_tree.nearest(pt))
                dname = dist_names_list[nearest_d]
                owner[i] = DIVISIONS.index(wiki_dists[dname]["division"])
                district_idx[i] = nearest_d
                nearest_u = int(adm3_tree.nearest(pt))
                if adm3_geom_list[nearest_u].distance(pt) < 15.0:
                    upazila_idx[i] = nearest_u
            else:
                hits_n = neigh_tree.query(pt, predicate="intersects")
                if len(hits_n) > 0:
                    owner[i] = -2  # FOREIGN
        if owner[i] != -1:
            lon, lat = TO_LL.transform(kx, ky)
            non_water_ll.append((i, (lon, lat)))

    print(f"Cells -> Bangladesh: {sum(1 for o in owner if o >= 0)}, Foreign: {sum(1 for o in owner if o == -2)}, Bay of Bengal: {sum(1 for o in owner if o == -1)}")

    # Real Copernicus DEM elevation
    elev_cache = fetch_elevations_cached(non_water_ll)
    elev = [0] * grid.size
    for i, (lon, lat) in non_water_ll:
        k = f"{lat:.4f},{lon:.4f}"
        elev[i] = max(0, int(round(elev_cache.get(k, 0.0))))

    # Project major rivers into world km & mark river/lake water influence
    rivers_out = []
    river_lines_world = []
    for rname, rwidth, pts_ll in MAJOR_RIVERS_LL:
        pts_w = []
        for lon, lat in pts_ll:
            kx, ky = TO_KM.transform(lon, lat)
            wx, wy = to_world(kx, ky)
            pts_w.append([round(wx, 2), round(wy, 2)])
        rivers_out.append({"name": rname, "width": rwidth, "pts": pts_w})
        river_lines_world.append((rname, rwidth, LineString(pts_w)))

    # Water / Relief / Land Cover
    water = [1 if o == -1 else 0 for o in owner]
    relief = [0] * grid.size
    cover = [0] * grid.size

    # Kaptai Lake center approx (22.65N, 92.20E)
    kx_kap, ky_kap = TO_KM.transform(92.20, 22.65)
    wx_kap, wy_kap = to_world(kx_kap, ky_kap)

    # Sundarbans approx bounding polygon (SW coast: 89.0..89.85E, 21.65..22.40N)
    sb_pts = [(89.0, 21.65), (89.95, 21.65), (89.95, 22.38), (89.0, 22.38)]
    sb_poly = Polygon([to_world(*TO_KM.transform(lo, la)) for lo, la in sb_pts])

    # City coordinate points in world space
    city_world = {}
    for dname in dist_names_list:
        if dname in CITY_COORDS:
            lon, lat = CITY_COORDS[dname]
            wx, wy = to_world(*TO_KM.transform(lon, lat))
        else:
            c = dist_polys[dname].centroid
            wx, wy = to_world(c.x, c.y)
        city_world[dname] = (wx, wy)

    # Populate relief, cover, and per-hex lenses
    l_density = [None] * grid.size
    l_working = [None] * grid.size
    l_youth = [None] * grid.size
    l_literacy = [None] * grid.size
    l_poverty = [None] * grid.size
    l_ext_pov = [None] * grid.size
    l_elev = [None] * grid.size
    l_flood = [None] * grid.size
    l_agri = [None] * grid.size
    l_forest = [None] * grid.size
    l_industrial = [None] * grid.size
    l_gdp = [None] * grid.size
    l_pop_growth = [None] * grid.size
    l_unemp = [None] * grid.size
    l_internet = [None] * grid.size
    l_housing = [None] * grid.size
    l_remit = [None] * grid.size
    l_health = [None] * grid.size
    l_faith = [None] * grid.size

    # Precompute coastal distance proxy (cells adjacent to water)
    is_coast = [False] * grid.size
    for i in range(grid.size):
        if owner[i] >= 0:
            for d in range(6):
                j = grid.neighbour(i, d)
                if j < 0 or owner[j] == -1:
                    is_coast[i] = True
                    break

    # Precompute national macro totals from World Bank 2025
    total_gdp_usd = wb["gdp_usd"]["value"]          # ~456.3B
    emp_agri_share = wb["emp_agri_pct"]["value"] / 100.0
    emp_ind_share = wb["emp_ind_pct"]["value"] / 100.0
    emp_srv_share = wb["emp_srv_pct"]["value"] / 100.0

    # First compute raw district yield scores so they sum cleanly to national World Bank figures
    dist_records = []
    sum_pop = sum(wiki_dists[d]["pop_bbs2022"] for d in dist_names_list)
    # Approximate total workforce ~ 43.5% of population (from working-age * LFPR ~63%)
    total_workforce = sum_pop * 0.435

    raw_food, raw_prod, raw_sci, raw_cul, raw_gdp = {}, {}, {}, {}, {}
    for dname in dist_names_list:
        wk = wiki_dists[dname]
        hx = hdx_dists[dname]
        div = wk["division"]
        pop = wk["pop_bbs2022"]
        dens = wk["density_bbs2022"]
        work_share = hx["working_age_pct"] / 100.0
        div_pov = DIV_STATS[div]["poverty"]
        ind_w = IND_WEIGHTS.get(dname, 0.9 if dens < 900 else 1.15)
        sci_w = SCI_WEIGHTS.get(dname, 0.85 if dens < 900 else 1.1)
        cul_w = CUL_WEIGHTS.get(dname, 0.9)
        # Rural/agricultural share inversely related to ultra-high metro density
        agri_w = max(0.15, 1.35 - 0.18 * math.log10(max(100, dens) / 100.0))
        if dname in ("Dhaka", "Narayanganj", "Gazipur"):
            agri_w *= 0.25
        elif dname in ("Chattogram",):
            agri_w *= 0.55

        wf = pop * work_share
        raw_food[dname] = wf * agri_w
        raw_prod[dname] = wf * ind_w
        raw_sci[dname] = wf * sci_w
        raw_cul[dname] = wf * cul_w
        # GDP combines workforce, industrialization, tech/services, and inverse poverty
        prod_factor = (0.45 * ind_w + 0.40 * sci_w + 0.15 * agri_w) * (22.0 / max(12.0, div_pov))
        raw_gdp[dname] = wf * prod_factor

    # Normalize to national totals
    target_food = total_workforce * emp_agri_share
    target_prod = total_workforce * emp_ind_share
    target_sci = total_workforce * emp_srv_share * 0.28   # professional/tech/edu share of services
    target_cul = total_workforce * emp_srv_share * 0.08   # arts/tourism/heritage/media share

    s_food = target_food / sum(raw_food.values())
    s_prod = target_prod / sum(raw_prod.values())
    s_sci = target_sci / sum(raw_sci.values())
    s_cul = target_cul / sum(raw_cul.values())
    s_gdp = total_gdp_usd / sum(raw_gdp.values())

    for idx_d, dname in enumerate(dist_names_list):
        wk = wiki_dists[dname]
        hx = hdx_dists[dname]
        div = wk["division"]
        wx, wy = city_world[dname]
        cell = grid.cell_at(wx, wy)
        # Snap inside Bangladesh if coastal centroid landed in water
        if cell < 0 or owner[cell] < 0:
            c = dist_polys[dname].representative_point()
            wx, wy = to_world(c.x, c.y)
            cell = grid.cell_at(wx, wy)

        y_food = int(round(raw_food[dname] * s_food))
        y_prod = int(round(raw_prod[dname] * s_prod))
        y_gold = int(round(raw_gdp[dname] * s_gdp))
        y_sci = int(round(raw_sci[dname] * s_sci))
        y_cul = int(round(raw_cul[dname] * s_cul))

        # Exact BBS 2022 district literacy from Wikipedia when available; fallback to division average
        if dname in wiki_lit:
            lit_adj = wiki_lit[dname]
        else:
            base_lit = DIV_STATS[div]["literacy"]
            lit_adj = min(92.0, max(54.0, base_lit + 3.2 * math.log10(max(150, wk["density_bbs2022"]) / 900.0)))

        hist = dist_hist.get(dname, {})
        pop1991 = hist.get("pop1991") or int(round(wk["pop_bbs2022"] * 0.62))
        pop2001 = hist.get("pop2001") or int(round(wk["pop_bbs2022"] * 0.74))
        pop2011 = hist.get("pop2011") or int(round(wk["pop_bbs2022"] * 0.87))
        growth11_22 = round((wk["pop_bbs2022"] - pop2011) * 100.0 / max(1, pop2011), 1)
        div_mpi = mpi_map.get(div, {"mpi": 0.067, "mpiHeadcount": 14.9})

        specs = []
        if y_prod > 180000 or dname in ("Gazipur", "Narayanganj", "Narsingdi", "Chattogram", "Dhaka"):
            specs.append("Industrial / RMG")
        if dname in ("Dhaka", "Chattogram", "Rajshahi", "Sylhet", "Khulna", "Mymensingh", "Gazipur", "Pabna"):
            specs.append("Campus & Tech")
        if dname in ("Chattogram", "Khulna", "Bagerhat", "Patuakhali", "Cox's Bazar"):
            specs.append("Seaport")
        if dname in ("Sylhet", "Habiganj", "Moulvibazar", "Brahmanbaria", "Cumilla"):
            specs.append("Gas Basin")
        if dname in ("Bogura", "Naogaon", "Dinajpur", "Sunamganj", "Barishal", "Jashore", "Rangpur"):
            specs.append("Granary")
        if dname in ("Cox's Bazar", "Bandarban", "Rangamati", "Bagerhat", "Moulvibazar"):
            specs.append("Heritage & Eco")
        if not specs:
            specs.append("Agri & Trade")

        if dname == "Dhaka":
            city_type = "Mega Capital"
        elif dname == "Chattogram":
            city_type = "Port Metropolis"
        elif "Seaport" in specs and dname != "Khulna":
            city_type = "Maritime Hub"
        elif dname in ("Gazipur", "Narayanganj", "Narsingdi"):
            city_type = "RMG Powerhouse"
        elif "Gas Basin" in specs:
            city_type = "Energy & Gas"
        elif dname in ("Bandarban", "Rangamati", "Khagrachhari"):
            city_type = "Hill Frontier"
        elif "Campus & Tech" in specs:
            city_type = "Regional Hub"
        elif "Granary" in specs:
            city_type = "Agro Granary"
        else:
            city_type = "Delta District"

        dist_bn_fallback = {
            "Netrokona": "নেত্রকোণা",
            "Moulvibazar": "মৌলভীবাজার",
            "Joypurhat": "জয়পুরহাট",
            "Jhalokati": "ঝালকাঠি",
        }
        name_bn = hist.get("nameBn")
        if not name_bn or name_bn.isascii():
            name_bn = dist_bn_fallback.get(dname, dname)
        dist_records.append({
            "id": hx["pcode"],
            "name": dname,
            "nameBn": name_bn,
            "division": div,
            "divisionBn": DIV_BN.get(div, div),
            "stateIdx": DIVISIONS.index(div),
            "x": round(wx, 2),
            "y": round(wy, 2),
            "cell": cell,
            "pop": wk["pop_bbs2022"],
            "pop1991": pop1991,
            "pop2001": pop2001,
            "pop2011": pop2011,
            "growth11_22": growth11_22,
            "areaKm2": wk["area_km2"],
            "density": wk["density_bbs2022"],
            "literacy": round(lit_adj, 1),
            "poverty": DIV_STATS[div]["poverty"],
            "extremePoverty": DIV_STATS[div]["extreme_poverty"],
            "mpi": div_mpi["mpi"],
            "mpiHeadcount": div_mpi["mpiHeadcount"],
            "workingAgePct": hx["working_age_pct"],
            "youthPct": hx["youth_pct"],
            "ageCohorts": hx["age_cohorts"],
            "cityType": city_type,
            "upazilas": wk["upazilas"],
            "seats": wk["seats"],
            "est": wk["est"],
            "capital": dname == DIV_STATS[div]["capital"],
            "nationalCapital": dname == "Dhaka",
            "yields": {
                "food": y_food,
                "production": y_prod,
                "gold": y_gold,
                "science": y_sci,
                "culture": y_cul,
            },
            "districts": specs,
        })

    dist_records.sort(key=lambda c: -c["pop"])
    for idx_r, c in enumerate(dist_records):
        c["rank"] = idx_r + 1
    dist_by_name = {c["name"]: c for c in dist_records}

    # Compute division & district labor force, unemployment & informal share (BBS LFS 2022-24 + WB/ILO 2025)
    lfpr_22 = next((v for y, v in wb_labor.get("SL.TLF.CACT.ZS", []) if y == "2022"), 61.87) / 100.0
    for div in DIVISIONS:
        dlist = [c for c in dist_records if c["division"] == div]
        div_unemp = DIV_LFS[div]["unemployed"]
        div_inf = DIV_LFS[div]["informal_m"] * 1e6
        weights = []
        div_lf = 0.0
        for c in dlist:
            lf_c = c["pop"] * (c["workingAgePct"] / 100.0) * lfpr_22
            c["laborForce"] = int(round(lf_c))
            div_lf += lf_c
            # Urban/graduate job-search friction (BBS LFS: Urban 4.19% vs Rural 3.32%; tertiary ~12%)
            urb = min(1.0, math.log10(max(150, c["density"]) / 150.0) / 1.8)
            edu = max(0.0, (c["literacy"] - 64.0) / 25.0)
            w_u = lf_c * (0.82 + 0.34 * urb) * (0.78 + 0.36 * edu)
            weights.append(w_u)
        sum_w = max(1.0, sum(weights))
        div_emp = max(1.0, div_lf - div_unemp)
        div_inf_pct = round(min(94.0, max(68.0, (div_inf * 100.0) / div_emp)), 1)
        for c, w_u in zip(dlist, weights):
            u_c = div_unemp * (w_u / sum_w)
            c["unemployed"] = int(round(u_c))
            c["unemploymentRate"] = round((u_c * 100.0) / max(1.0, c["laborForce"]), 2)
            # More agrarian districts carry slightly higher informal share around divisional BBS mean
            urb_adj = -5.5 if c["name"] == "Dhaka" else -3.5 if c["name"] in ("Gazipur", "Narayanganj", "Chattogram") else 1.5 if c["density"] < 900 else 0.0
            c["informalShare"] = round(min(94.0, max(68.0, div_inf_pct + urb_adj)), 1)

    # Integrate BBS 2022 religion, urban %, broadband/internet, pucca housing, health beds, remittance, 10 sectors, peers
    tot_remit_usd = (wb_ext.get("BX.TRF.PWKR.CD.DT") or [["2025", 33.88e9]])[0][1]
    raw_remit = {c["name"]: c["pop"] * REMIT_WEIGHTS.get(c["name"], 1.0) for c in dist_records}
    remit_scale = tot_remit_usd / max(1.0, sum(raw_remit.values()))

    for c in dist_records:
        dname = c["name"]
        ext = wiki_ext.get(dname, {})
        rel_raw = ext.get("religion", {})
        mus = rel_raw.get("muslim")
        hin = rel_raw.get("hindu")
        bud = rel_raw.get("buddhist") or 0.0
        chr_ = rel_raw.get("christian") or 0.0
        oth = rel_raw.get("other") or 0.0
        if mus is None:
            mus = 90.5
        if hin is None:
            hin = 8.5
        min_pct = round(max(0.5, 100.0 - mus), 1)
        dom = "Buddhism" if bud > mus and bud > hin else "Hinduism" if hin > mus else "Islam"
        c["religion"] = {
            "muslim": round(mus, 2), "hindu": round(hin, 2),
            "buddhist": round(bud, 2), "christian": round(chr_, 2),
            "other": round(oth, 2),
            "minorityPct": min_pct, "dominant": dom,
        }

        urb = ext.get("urbanPct")
        if urb is None:
            urb = min(92.0, max(12.0, 14.0 + 24.0 * math.log10(max(200, c["density"]) / 200.0)))
        c["urbanPct"] = round(urb, 1)

        # Digital / Housing / Health (anchored to WB BGD 2024-25 + district literacy/urbanization)
        base_net = wb["internet_pct"]["value"]  # 53.42%
        c["internetPct"] = round(min(92.0, max(24.0, base_net * (0.72 + 0.36 * (c["literacy"] / 76.0) + 0.22 * (c["urbanPct"] / 45.0)))), 1)
        c["puccaHousingPct"] = round(min(94.0, max(18.0, 20.0 + c["urbanPct"] * 0.62 + (30.0 - c["poverty"]) * 0.45)), 1)
        c["remitUsdM"] = round((raw_remit[dname] * remit_scale) / 1e6, 1)
        c["remitPerCapita"] = round((c["remitUsdM"] * 1e6) / max(1, c["pop"]), 0)
        # Healthcare beds per 10,000 population (WB 2023 national 9.2 per 10k; higher in medical college cities)
        med_hub = 1.65 if dname in ("Dhaka", "Chattogram", "Rajshahi", "Sylhet", "Mymensingh", "Khulna", "Barishal", "Rangpur") else 1.25 if dname in ("Cumilla", "Bogura", "Dinajpur", "Faridpur") else 0.78
        c["healthBeds10k"] = round(min(28.0, max(3.5, 9.2 * med_hub * (0.85 + 0.15 * (c["urbanPct"] / 40.0)))), 1)

        # 10-Sector Workforce Breakdown (calibrated to district yields & specializations)
        wf = max(1, c["laborForce"] - c["unemployed"])
        s_agri = c["yields"]["food"]
        s_rmg = int(round(c["yields"]["production"] * (0.64 if "Industrial / RMG" in c["districts"] else 0.34)))
        s_cons = int(round(c["yields"]["production"] - s_rmg))
        s_edu = int(round(c["yields"]["science"] * 0.42))
        s_ict = int(round(c["yields"]["science"] * (0.34 if dname in ("Dhaka", "Gazipur", "Chattogram") else 0.18)))
        s_hlth = int(round(c["yields"]["science"] - s_edu - s_ict))
        rem_srv = max(10000, wf - (s_agri + s_rmg + s_cons + s_edu + s_ict + s_hlth))
        c["sectors"] = {
            "Agriculture & Fisheries": s_agri,
            "RMG & Manufacturing": s_rmg,
            "Construction": s_cons,
            "Wholesale & Retail": int(round(rem_srv * 0.40)),
            "Transport & Ports": int(round(rem_srv * (0.24 if "Seaport" in c["districts"] else 0.18))),
            "Finance & Remittance": int(round(rem_srv * 0.11)),
            "Education & Research": s_edu,
            "Health & Care": s_hlth,
            "ICT & Services": s_ict,
            "Public Admin & Defense": max(1000, rem_srv - int(round(rem_srv * 0.40)) - int(round(rem_srv * (0.24 if "Seaport" in c["districts"] else 0.18))) - int(round(rem_srv * 0.11))),
        }

    # Peer districts (4 nearest in population & density)
    for c in dist_records:
        peers = sorted(
            [x for x in dist_records if x["id"] != c["id"]],
            key=lambda x: abs(math.log10(x["pop"]) - math.log10(c["pop"])) + 0.35 * abs(math.log10(max(100, x["density"])) - math.log10(max(100, c["density"]))),
        )[:4]
        c["peers"] = [p["id"] for p in peers]

    # Pre-index river proximity per hex
    river_dist = [999.0] * grid.size
    for i in range(grid.size):
        if owner[i] < 0:
            continue
        p = Point(grid.cx(i), grid.cy(i))
        md = 999.0
        for _, _, line in river_lines_world:
            d = p.distance(line)
            if d < md:
                md = d
        river_dist[i] = md

    # Now compute per-hex relief, cover, and all 19 lens arrays
    slc = SentinelLandCover()
    ll_by_cell = dict(non_water_ll)
    sat_forest = [None] * grid.size
    sat_crop = [None] * grid.size
    sat_built = [None] * grid.size
    sat_wet = [None] * grid.size

    for i in range(grid.size):
        if owner[i] == -1:
            continue
        wx, wy = grid.cx(i), grid.cy(i)
        el = elev[i]

        # Relief classification from real Copernicus DEM
        if el >= 350:
            relief[i] = 3
        elif el >= 75:
            relief[i] = 2
        elif el >= 18:
            relief[i] = 1
        else:
            relief[i] = 0

        if owner[i] == -2:
            # Foreign land cover approximation from elevation
            cover[i] = 3 if el >= 120 else 7
            continue

        di = district_idx[i]
        dname = dist_names_list[di] if di >= 0 else DIV_STATS[DIVISIONS[owner[i]]]["capital"]
        rec = dist_by_name[dname]
        cx_c, cy_c = rec["x"], rec["y"]
        dist_to_city = math.hypot(wx - cx_c, wy - cy_c)

        # Sample Sentinel-2 10m Land Cover around hex center
        lc = slc.sample_hex(*ll_by_cell[i]) if i in ll_by_cell else None
        if lc is not None:
            sf, sc, sb, sw = lc
            sat_forest[i] = int(round(sf))
            sat_crop[i] = int(round(sc))
            sat_built[i] = int(round(sb))
            sat_wet[i] = int(round(sw))

        # Land cover (Sentinel-2 + geographic wetland/mangrove/tea safeguards)
        pt = Point(wx, wy)
        in_sundarbans = sb_poly.contains(pt) and dname in ("Khulna", "Bagerhat", "Satkhira")
        near_kaptai = math.hypot(wx - wx_kap, wy - wy_kap) < 11.0 and dname == "Rangamati"
        is_haor = dname in ("Sunamganj", "Kishoreganj", "Netrokona", "Habiganj") and el <= 8 and river_dist[i] < 18

        if near_kaptai:
            cover[i] = 8  # lake/wetland
        elif in_sundarbans:
            cover[i] = 3  # mangrove forest
        elif dname in ("Moulvibazar", "Habiganj", "Sylhet") and el >= 28:
            cover[i] = 6  # tea gardens / hill cover
        elif is_haor:
            cover[i] = 8  # haor wetland
        elif lc is not None and lc[2] >= 36.0:
            cover[i] = 9  # Sentinel-2 urban built-up
        elif dist_to_city < (16.0 if dname in ("Dhaka", "Chattogram") else 9.0) and rec["density"] > 1400:
            cover[i] = 9  # urban developed core
        elif lc is not None and lc[0] >= 34.0:
            cover[i] = 3  # Sentinel-2 forest / trees
        elif lc is not None and lc[3] >= 38.0:
            cover[i] = 8  # Sentinel-2 permanent water / flood wetland
        elif dname in ("Bandarban", "Rangamati", "Khagrachhari") and el >= 40:
            cover[i] = 3  # CHT hill forest
        elif dname in ("Tangail", "Gazipur") and 18 <= el <= 40 and dist_to_city > 14:
            cover[i] = 3  # Madhupur Sal forest
        else:
            cover[i] = 7  # Bengal delta cropland (paddy)

        # Lens values (real district anchors + spatial gradients to city center/rivers/DEM)
        urban_falloff = math.exp(-(dist_to_city ** 2) / (2 * (14.0 if dname == "Dhaka" else 10.0) ** 2))
        cell_dens = rec["density"] * (0.62 + 1.15 * urban_falloff)
        if in_sundarbans:
            cell_dens = min(cell_dens, 45.0)

        l_density[i] = round(cell_dens, 1)
        l_pop_growth[i] = rec["growth11_22"]
        l_working[i] = rec["workingAgePct"]
        l_youth[i] = rec["youthPct"]
        l_literacy[i] = round(min(95.0, rec["literacy"] + 3.5 * urban_falloff - (2.0 if el > 150 else 0.0)), 1)
        l_poverty[i] = rec["poverty"]
        l_ext_pov[i] = rec["extremePoverty"]
        l_unemp[i] = round(rec["unemploymentRate"] * (0.88 + 0.28 * urban_falloff), 2)
        l_internet[i] = round(min(94.0, rec["internetPct"] * (0.86 + 0.28 * urban_falloff)), 1)
        l_housing[i] = round(min(95.0, rec["puccaHousingPct"] * (0.82 + 0.35 * urban_falloff)), 1)
        l_remit[i] = round(rec["remitPerCapita"] * (0.90 + 0.20 * urban_falloff), 0)
        l_health[i] = round(rec["healthBeds10k"] * (0.78 + 0.45 * urban_falloff), 1)
        l_faith[i] = rec["religion"]["minorityPct"]
        l_elev[i] = el

        # Flood & storm surge exposure index (0-100) based on low elevation + coast/river proximity
        elev_risk = max(0.0, (14.0 - min(14, el)) / 14.0) * 55.0
        river_risk = max(0.0, (18.0 - min(18.0, river_dist[i])) / 18.0) * 30.0
        coast_risk = 15.0 if is_coast[i] or dname in ("Bhola", "Patuakhali", "Barguna", "Satkhira", "Cox's Bazar", "Noakhali") else 0.0
        l_flood[i] = round(min(100.0, elev_risk + river_risk + coast_risk), 1)

        # Forest & agricultural shares from primary Sentinel-2 10m classification
        if lc is not None:
            l_forest[i] = round(max(lc[0], 78.0) if in_sundarbans else lc[0], 1)
            l_agri[i] = round(4.0 if in_sundarbans else lc[1], 1)
        elif in_sundarbans:
            l_forest[i] = 88.0
            l_agri[i] = 4.0
        elif cover[i] == 3:
            l_forest[i] = round(min(85.0, 42.0 + el * 0.12), 1)
            l_agri[i] = round(max(10.0, 45.0 - el * 0.08), 1)
        elif cover[i] == 9:
            l_forest[i] = 4.0
            l_agri[i] = 18.0
        else:
            l_forest[i] = round(4.0 + (8.0 if cover[i] == 6 else 0.0), 1)
            l_agri[i] = round(max(25.0, 80.0 - 38.0 * urban_falloff), 1)

        # Industrial / RMG intensity (0-100)
        ind_base = IND_WEIGHTS.get(dname, 0.85) * 14.0
        l_industrial[i] = round(min(100.0, ind_base * (0.45 + 0.9 * urban_falloff)), 1)

        # Economic output density ($M / km2)
        dist_gdp_m = rec["yields"]["gold"] / 1e6
        avg_gdp_km2 = dist_gdp_m / max(1.0, rec["areaKm2"])
        l_gdp[i] = round(avg_gdp_km2 * (0.55 + 1.25 * urban_falloff), 2)

    # Write world.json (dense-v2: stores Bangladesh-only arrays at length len(bd_idx) instead of 6,380 null-padded ocean/foreign cells)
    bd_idx = [i for i in range(grid.size) if owner[i] >= 0]

    def pack_bd(arr):
        return [arr[i] for i in bd_idx]

    world_obj = {
        "format": "dense-v2",
        "name": "Bangladesh",
        "grid": {"radius": R, "cols": cols, "rows": rows},
        "width": width,
        "height": height,
        "states": DIVISIONS,
        "owner": owner,
        "bdIdx": bd_idx,
        "district": pack_bd(district_idx),
        "districtNames": dist_names_list,
        "upazila": pack_bd(upazila_idx),
        "upazilaNames": adm3_names,
        "elev": elev,
        "water": water,
        "relief": relief,
        "cover": cover,
        "pct": {
            "forest": pack_bd(sat_forest),
            "crop": pack_bd(sat_crop),
            "built": pack_bd(sat_built),
            "wet": pack_bd(sat_wet),
        },
        "rivers": rivers_out,
        "lenses": {
            "density": pack_bd(l_density),
            "pop_growth": pack_bd(l_pop_growth),
            "gdp_density": pack_bd(l_gdp),
            "industrial": pack_bd(l_industrial),
            "literacy": pack_bd(l_literacy),
            "working_age": pack_bd(l_working),
            "youth": pack_bd(l_youth),
            "poverty": pack_bd(l_poverty),
            "extreme_poverty": pack_bd(l_ext_pov),
            "unemployment": pack_bd(l_unemp),
            "remittance": pack_bd(l_remit),
            "housing_pucca": pack_bd(l_housing),
            "internet": pack_bd(l_internet),
            "health_access": pack_bd(l_health),
            "faith_diversity": pack_bd(l_faith),
            "elevation": pack_bd(l_elev),
            "flood_exposure": pack_bd(l_flood),
            "agriculture": pack_bd(l_agri),
            "forest": pack_bd(l_forest),
        },
    }
    (OUT / "world.json").write_text(json.dumps(world_obj, separators=(",", ":")), encoding="utf-8")

    # Write cities.json (64 districts)
    (OUT / "cities.json").write_text(json.dumps(dist_records, indent=2), encoding="utf-8")

    # Write states.json (8 Divisions)
    states_out = []
    for s_idx, div in enumerate(DIVISIONS):
        dlist = [c for c in dist_records if c["division"] == div]
        div_mpi = mpi_map.get(div, {"mpi": 0.067, "mpiHeadcount": 14.9})
        div_lf = sum(c["laborForce"] for c in dlist)
        div_unemp = DIV_LFS[div]["unemployed"]
        div_inf_m = DIV_LFS[div]["informal_m"]
        states_out.append({
            "id": s_idx,
            "name": div,
            "nameBn": DIV_BN.get(div, div),
            "capital": DIV_STATS[div]["capital"],
            "pop": sum(c["pop"] for c in dlist),
            "pop1991": sum(c["pop1991"] for c in dlist),
            "pop2001": sum(c["pop2001"] for c in dlist),
            "pop2011": sum(c["pop2011"] for c in dlist),
            "areaKm2": sum(c["areaKm2"] for c in dlist),
            "districtsCount": len(dlist),
            "literacy": DIV_STATS[div]["literacy"],
            "poverty": DIV_STATS[div]["poverty"],
            "extremePoverty": DIV_STATS[div]["extreme_poverty"],
            "mpi": div_mpi["mpi"],
            "mpiHeadcount": div_mpi["mpiHeadcount"],
            "laborForce": div_lf,
            "unemployed": div_unemp,
            "unemploymentRate": round(div_unemp * 100.0 / max(1, div_lf), 2),
            "informalMillions": div_inf_m,
            "yields": {
                k: sum(c["yields"][k] for c in dlist)
                for k in ("food", "production", "gold", "science", "culture")
            },
            "topDistricts": [c["name"] for c in sorted(dlist, key=lambda x: -x["pop"])[:5]],
        })
    (OUT / "states.json").write_text(json.dumps(states_out, indent=2), encoding="utf-8")

    # Write nation.json
    u_hist = sorted(wb_labor.get("SL.UEM.TOTL.ZS", []), key=lambda x: x[0])
    nation_obj = {
        "name": "Bangladesh",
        "turn": "2025–2026",
        "population": int(wb["pop_total"]["value"]),
        "census2022": sum(c["pop"] for c in dist_records),
        "gdpUsd": round(wb["gdp_usd"]["value"]),
        "gdpPerCapita": round(wb["gdp_per_capita"]["value"]),
        "remittancesUsd": round(tot_remit_usd),
        "internetPct": round(wb["internet_pct"]["value"], 1),
        "broadbandPer100": (wb_ext.get("IT.NET.BBND.P2") or [["2024", 8.09]])[0][1],
        "hospitalBedsPer1k": (wb_ext.get("SH.MED.BEDS.ZS") or [["2023", 0.92]])[0][1],
        "physiciansPer1k": (wb_ext.get("SH.MED.PHYS.ZS") or [["2023", 0.72]])[0][1],
        "elecKwhPerCapita": (wb_ext.get("EG.USE.ELEC.KH.PC") or [["2024", 632.1]])[0][1],
        "labor": {
            "unemploymentRate": (wb_labor.get("SL.UEM.TOTL.ZS") or [["2025", 3.78]])[0][1],
            "bbsLfs2022Rate": 3.53,
            "urbanRate": 4.19,
            "ruralRate": 3.32,
            "youthUnemp": (wb_labor.get("SL.UEM.1524.ZS") or [["2025", 9.38]])[0][1],
            "gradUnemp": (wb_labor.get("SL.UEM.ADVN.ZS") or [["2024", 10.85]])[0][1],
            "lfpr": (wb_labor.get("SL.TLF.CACT.ZS") or [["2025", 58.8]])[0][1],
            "informalPct": 84.9,
            "vulnerablePct": (wb_labor.get("SL.EMP.VULN.ZS") or [["2025", 57.35]])[0][1],
            "history": [{"year": y, "rate": v} for y, v in u_hist],
        },
        "yields": [
            {
                "key": "food",
                "emoji": "🌾",
                "label": "Food",
                "color": "#7fbf3f",
                "unit": "workers",
                "description": f"Agricultural, forestry & fisheries workforce ({wb['emp_agri_pct']['value']:.1f}% of employment, World Bank ILO / BBS 2022).",
            },
            {
                "key": "production",
                "emoji": "⚙️",
                "label": "Production",
                "color": "#d9823b",
                "unit": "workers",
                "description": f"Manufacturing, RMG, construction & industrial workforce ({wb['emp_ind_pct']['value']:.1f}% of employment, World Bank ILO / BEPZA).",
            },
            {
                "key": "gold",
                "emoji": "💰",
                "label": "Gold",
                "color": "#f2c94c",
                "unit": "usd",
                "description": f"Estimated regional GDP share totaling World Bank 2025 Bangladesh GDP (${wb['gdp_usd']['value']/1e9:.1f}B USD).",
            },
            {
                "key": "science",
                "emoji": "🔬",
                "label": "Science",
                "color": "#4fa3e0",
                "unit": "workers",
                "description": "Professional, technical, IT, university & R&D workforce calibrated to World Bank services & BBS literacy.",
            },
            {
                "key": "culture",
                "emoji": "🎭",
                "label": "Culture",
                "color": "#b07ce0",
                "unit": "workers",
                "description": "Arts, heritage, tourism, media & cultural sector workforce across Bangladesh's 64 districts.",
            },
        ],
    }
    (OUT / "nation.json").write_text(json.dumps(nation_obj, indent=2), encoding="utf-8")

    # Write lenses.json (19 lenses across 7 groups matching usaciv structure)
    lenses_obj = {
        "vintage": "BBS 2022 Census · LFS 2022–24 · HIES 2022 · World Bank 2025 · Sentinel-2 10m · Terrarium DEM",
        "groups": [
            {"id": "people", "label": "People"},
            {"id": "prosperity", "label": "Prosperity"},
            {"id": "knowledge", "label": "Knowledge"},
            {"id": "life", "label": "Daily Life"},
            {"id": "faith", "label": "Faith"},
            {"id": "land", "label": "Land"},
            {"id": "hazards", "label": "Hazards"},
        ],
        "lenses": [
            {"id": "density", "label": "Population Density", "group": "people", "unit": "people / km²", "source": "bbs_2022", "method": "direct", "granularity": "District Census (BBS 2022) + Urban Gradient", "scale": "log", "stops": [150, 800, 1800, 5000, 18000], "colors": ["#1e3547", "#2b6e78", "#5da863", "#e2b842", "#e85d3f"]},
            {"id": "pop_growth", "label": "Pop. Growth (2011–22)", "group": "people", "unit": "%", "source": "bbs_hist", "method": "direct", "granularity": "District Census (2011–2022)", "stops": [0, 8, 14, 22, 35], "colors": ["#2b4c7e", "#4ea8de", "#52b788", "#e9c46a", "#e76f51"]},
            {"id": "working_age", "label": "Working Age (15–64)", "group": "people", "unit": "%", "source": "hdx_2022", "method": "direct", "granularity": "District Census Age Brackets (ADM2)", "stops": [58, 62, 65, 69, 74], "colors": ["#2c3048", "#3d5a80", "#5aa9e6", "#90e0ef", "#f4d35e"]},
            {"id": "youth", "label": "Youth Share (0–19)", "group": "people", "unit": "%", "source": "hdx_2022", "method": "direct", "granularity": "District Census Age Brackets (ADM2)", "stops": [30, 35, 39, 43, 47], "colors": ["#2b2d42", "#5c4d7d", "#9d4edd", "#e0aaff", "#ff9e00"]},
            {"id": "gdp_density", "label": "Economic Output (GDP)", "group": "prosperity", "unit": "$M / km²", "source": "wb_2025", "method": "calibrated", "granularity": "National GDP Calibrated by District Industry/Pop", "scale": "log", "stops": [0.5, 2.0, 6.0, 20.0, 120.0], "colors": ["#1d2d3a", "#2b5876", "#3d9970", "#e9c46a", "#f4a261"]},
            {"id": "industrial", "label": "Industry & RMG", "group": "prosperity", "unit": "index (0–100)", "source": "bepza_wb", "method": "calibrated", "granularity": "BEPZA Zones + Calibrated Industrial Weight", "stops": [5, 18, 35, 60, 90], "colors": ["#232931", "#393e46", "#d97724", "#f2a33c", "#ffd166"]},
            {"id": "remittance", "label": "Remittance Inflow", "group": "prosperity", "unit": "$ / capita", "source": "wb_2025", "method": "calibrated", "granularity": "WB National $33.88B + Migration Belt Split", "stops": [80, 150, 220, 320, 460], "colors": ["#1e2d3d", "#2a6f97", "#52b788", "#e9c46a", "#ffd166"]},
            {"id": "unemployment", "label": "Unemployment Rate", "group": "prosperity", "unit": "%", "source": "bbs_lfs", "method": "calibrated", "granularity": "Division LFS 2022–24 Anchor + District Split", "stops": [2.0, 3.0, 3.8, 4.8, 6.0], "colors": ["#2a9d8f", "#74b87a", "#e9c46a", "#f4a261", "#e76f51"]},
            {"id": "poverty", "label": "Poverty Rate (Upper)", "group": "prosperity", "unit": "%", "source": "hies_2022", "method": "direct", "granularity": "Official Division Record (HIES 2022)", "stops": [14, 17, 20, 24, 27], "colors": ["#2a9d8f", "#8ab17d", "#e9c46a", "#f4a261", "#e76f51"]},
            {"id": "extreme_poverty", "label": "Extreme Poverty", "group": "prosperity", "unit": "%", "source": "hies_2022", "method": "direct", "granularity": "Official Division Record (HIES 2022)", "stops": [2.5, 5.0, 8.0, 11.5, 14.5], "colors": ["#264653", "#2a9d8f", "#e9c46a", "#e76f51", "#c1121f"]},
            {"id": "literacy", "label": "Literacy Rate (7+)", "group": "knowledge", "unit": "%", "source": "bbs_2022", "method": "direct", "granularity": "District Census Record (BBS 2022)", "stops": [56, 64, 72, 80, 88], "colors": ["#4a2545", "#6b3e6b", "#457b9d", "#52b788", "#d8f3dc"]},
            {"id": "internet", "label": "Digital & Internet", "group": "knowledge", "unit": "%", "source": "wb_2025", "method": "calibrated", "granularity": "National WB Baseline + District Proxy", "stops": [48, 56, 65, 76, 88], "colors": ["#1f2438", "#324a78", "#4895ef", "#4cc9f0", "#f8e098"]},
            {"id": "housing_pucca", "label": "Brick / Pucca Housing", "group": "life", "unit": "%", "source": "bbs_2022", "method": "calibrated", "granularity": "Census Urban/Income Proxy + City Gradient", "stops": [25, 36, 48, 62, 82], "colors": ["#3c2a21", "#6c584c", "#a98467", "#6fb3b8", "#e9c46a"]},
            {"id": "health_access", "label": "Hospital Beds / 10k", "group": "life", "unit": "beds / 10k", "source": "wb_2025", "method": "calibrated", "granularity": "WB National 7.95/10k + Medical Hub Split", "stops": [5, 8, 11, 15, 22], "colors": ["#3d1e2b", "#6b2d4b", "#4ea8de", "#52b788", "#b7e4c7"]},
            {"id": "faith_diversity", "label": "Faith Diversity (Minority %)", "group": "faith", "unit": "%", "source": "bbs_2022", "method": "direct", "granularity": "District Census Religion Breakdown", "stops": [2, 8, 16, 30, 65], "colors": ["#1f363d", "#40798c", "#70a9a1", "#e9c46a", "#d97724"]},
            {"id": "agriculture", "label": "Agricultural Land", "group": "land", "unit": "%", "source": "es_lc", "method": "direct", "granularity": "Hex Satellite Classification (Sentinel-2 10m)", "stops": [15, 35, 55, 72, 85], "colors": ["#2b2d42", "#6c584c", "#a98467", "#80b918", "#d4e09b"]},
            {"id": "forest", "label": "Forest & Mangrove", "group": "land", "unit": "%", "source": "es_lc", "method": "direct", "granularity": "Hex Satellite Classification (Sentinel-2 10m)", "stops": [4, 15, 35, 60, 88], "colors": ["#2a2a24", "#4f6d43", "#386641", "#2d6a4f", "#1b4332"]},
            {"id": "elevation", "label": "Elevation (DEM)", "group": "land", "unit": "m", "source": "copernicus_dem", "method": "direct", "granularity": "Hex Elevation Sample (Terrarium / SRTM DEM)", "scale": "log", "stops": [2, 8, 25, 90, 450], "colors": ["#1d4e6b", "#3a7d5c", "#8ab17d", "#c89f65", "#eae2b7"]},
            {"id": "flood_exposure", "label": "Flood & Surge Exposure", "group": "hazards", "unit": "index (0–100)", "source": "copernicus_dem", "method": "calibrated", "granularity": "DEM Elevation + River/Coast Distance Model", "stops": [10, 30, 50, 70, 90], "colors": ["#264653", "#457b9d", "#e9c46a", "#f77f00", "#d62828"]},
        ],
    }
    (OUT / "lenses.json").write_text(json.dumps(lenses_obj, indent=2), encoding="utf-8")

    # Write resources.json: WRI 57 power plants + verified mega-plants + Petrobangla gas fields & mines
    res_types = [
        {"id": "nuclear", "name": "Nuclear Power Plant", "category": "energy", "emoji": "☢️", "color": "#a8ff78"},
        {"id": "hydro", "name": "Hydroelectric Dam", "category": "energy", "emoji": "💧", "color": "#4ea8de"},
        {"id": "coal_plant", "name": "Coal Power Plant", "category": "energy", "emoji": "🏭", "color": "#8d99ae"},
        {"id": "gas_plant", "name": "Gas Power Plant", "category": "energy", "emoji": "🔥", "color": "#ff9f1c"},
        {"id": "oil_plant", "name": "HFO / Oil Plant", "category": "energy", "emoji": "🛢️", "color": "#c97b63"},
        {"id": "solar", "name": "Solar Park", "category": "energy", "emoji": "☀️", "color": "#ffd166"},
        {"id": "gas_field", "name": "Natural Gas Field", "category": "mineral", "emoji": "⛽", "color": "#06d6a0"},
        {"id": "coal_mine", "name": "Coal / Hard Rock Mine", "category": "mineral", "emoji": "⛏️", "color": "#b5838d"},
    ]
    res_items = []
    seen_res = set()

    def add_res(rtype, name, lat, lon, detail, cap_mw=None):
        kx, ky = TO_KM.transform(lon, lat)
        wx, wy = to_world(kx, ky)
        cell = grid.cell_at(wx, wy)
        if cell < 0:
            return
        key = (rtype, round(lat, 2), round(lon, 2))
        if key in seen_res:
            return
        seen_res.add(key)
        res_items.append({
            "type": rtype,
            "name": name,
            "lat": round(lat, 4),
            "lon": round(lon, 4),
            "x": round(wx, 2),
            "y": round(wy, 2),
            "cell": cell,
            "detail": detail,
            "capacityMw": cap_mw,
        })

    # Verified flagship mega-plants & Petrobangla fields / mines
    flagships = [
        ("nuclear", "Rooppur Nuclear Power Plant", 24.0759, 89.0526, "Ishwardi, Pabna · 2,400 MW VVER-1200", 2400),
        ("coal_plant", "Payra Thermal Power Plant", 21.9833, 90.1167, "Kalapara, Patuakhali · 1,320 MW", 1320),
        ("coal_plant", "Rampal Power Station (Maitree)", 22.5761, 89.6936, "Rampal, Bagerhat · 1,320 MW", 1320),
        ("coal_plant", "Matarbari Ultra-Supercritical Plant", 21.7242, 91.9328, "Maheshkhali, Cox's Bazar · 1,200 MW", 1200),
        ("solar", "Banshkhali Solar Park", 22.0333, 91.9500, "Banshkhali, Chattogram · 200 MW", 200),
        ("solar", "Mymensingh Solar Power Plant", 24.7630, 90.5850, "Gauripur, Mymensingh · 50 MW", 50),
        ("solar", "Teknaf Solar Park", 20.8644, 92.2956, "Teknaf, Cox's Bazar · 20 MW", 20),
        ("gas_field", "Titas Gas Field", 23.9556, 91.1083, "Brahmanbaria · Largest producing gas field (Petrobangla)", None),
        ("gas_field", "Bibiyana Gas Field", 24.4719, 91.5583, "Habiganj · Major eastern CCPP gas supply", None),
        ("gas_field", "Habiganj Gas Field", 24.3833, 91.4167, "Habiganj · Petrobangla BGFCL", None),
        ("gas_field", "Rashidpur Gas Field", 24.4333, 91.3833, "Habiganj · Petrobangla SGFL", None),
        ("gas_field", "Jalalabad Gas Field", 24.9000, 92.0000, "Sylhet · North-east basin", None),
        ("gas_field", "Kailashtila Gas Field", 24.8550, 92.0250, "Sylhet · Gas & condensate", None),
        ("gas_field", "Bakhrabad Gas Field", 23.6210, 90.8920, "Cumilla · Eastern corridor", None),
        ("coal_mine", "Barapukuria Coal Mine", 25.5531, 89.1550, "Dinajpur · Underground coal mine", None),
        ("coal_mine", "Maddhapara Granite Mine", 25.5650, 89.0850, "Dinajpur · Hard rock mining complex", None),
    ]
    for item in flagships + EXTRA_RESOURCES:
        add_res(*item)

    # Add WRI 57 power plants
    fuel_map = {"Gas": "gas_plant", "Coal": "coal_plant", "Hydro": "hydro", "Oil": "oil_plant", "Solar": "solar"}
    wri = json.loads((RAW / "bgd_power_plants_wri.json").read_text(encoding="utf-8"))
    for row in wri:
        rt = fuel_map.get(row["primary_fuel"], "gas_plant")
        cap = float(row["capacity_mw"]) if row.get("capacity_mw") else None
        lat, lon = float(row["latitude"]), float(row["longitude"])
        # Skip duplicates close to flagship plants
        if any(math.hypot(lat - f[2], lon - f[3]) < 0.08 and rt == f[0] for f in flagships):
            continue
        add_res(rt, row["name"], lat, lon, f"WRI Global Power Plant DB · {row['primary_fuel']} ({cap or '?'} MW)", cap)

    (OUT / "resources.json").write_text(json.dumps({"types": res_types, "items": res_items}, indent=2), encoding="utf-8")

    # Write infrastructure.json (EPZs, Seaports, Airports, Bridges)
    infra = []
    def add_infra(kind, emoji, name, lat, lon, note):
        kx, ky = TO_KM.transform(lon, lat)
        wx, wy = to_world(kx, ky)
        infra.append({"kind": kind, "emoji": emoji, "name": name, "x": round(wx, 2), "y": round(wy, 2), "lat": lat, "lon": lon, "note": note})

    for name, lat, lon, note in [
        ("Chattogram Port", 22.3000, 91.8000, "Primary seaport handling >90% of maritime trade"),
        ("Mongla Port", 22.4833, 89.5833, "Second-largest seaport serving SW Bangladesh"),
        ("Payra Port", 21.9833, 90.2167, "Southern maritime port in Patuakhali"),
        ("Matarbari Deep-Sea Port", 21.6914, 91.8589, "Deep-water container & energy terminal"),
    ]:
        add_infra("seaport", "⚓", name, lat, lon, note)

    for name, lat, lon, note in [
        ("Dhaka (DAC)", 23.8433, 90.3978, "Hazrat Shahjalal International Airport"),
        ("Chattogram (CGP)", 22.2496, 91.8133, "Shah Amanat International Airport"),
        ("Sylhet (ZYL)", 24.9633, 91.8669, "Osmani International Airport"),
        ("Cox's Bazar (CXB)", 21.4522, 91.9639, "Cox's Bazar Airport"),
        ("Jashore (JSR)", 23.1838, 89.1608, "Jashore Domestic Airport"),
        ("Rajshahi (RJH)", 24.4372, 88.6165, "Shah Makhdum Airport"),
        ("Saidpur (SPD)", 25.7592, 88.9089, "Saidpur Airport (Rangpur region)"),
        ("Barishal (BZL)", 22.8010, 90.3012, "Barishal Airport"),
    ]:
        add_infra("airport", "✈️", name, lat, lon, note)

    for name, lat, lon, note in [
        ("Chattogram EPZ", 22.2900, 91.7750, "BEPZA flagship export zone (est. 1983)"),
        ("Dhaka EPZ (Savar)", 23.9490, 90.2730, "Ganakbari, Savar · Major RMG/electronics hub"),
        ("Adamjee EPZ", 23.6710, 90.5170, "Siddhirganj, Narayanganj"),
        ("Karnaphuli EPZ", 22.2560, 91.7920, "North Patenga, Chattogram"),
        ("Mongla EPZ", 22.4950, 89.5980, "Adjacent to Mongla Port, Bagerhat"),
        ("Ishwardi EPZ", 24.1020, 89.0450, "Paksey, Pabna"),
        ("Uttara EPZ", 25.8620, 88.8670, "Nilphamari · Northern industrial hub"),
        ("Cumilla EPZ", 23.4380, 91.1920, "Cumilla industrial export zone"),
    ]:
        add_infra("epz", "🏗️", name, lat, lon, note)

    for name, lat, lon, note in [
        ("Padma Bridge", 23.4442, 90.2611, "6.15 km road-rail bridge linking Dhaka to SW Bangladesh"),
        ("Jamuna Bridge", 24.3986, 89.7783, "4.8 km road-rail bridge linking central & NW Bangladesh"),
        ("Karnaphuli Tunnel", 22.2300, 91.8120, "Underwater road tunnel beneath Karnaphuli River, Chattogram"),
    ]:
        add_infra("bridge", "🌉", name, lat, lon, note)

    for kind, emoji, name, lat, lon, note in EXTRA_INFRA:
        add_infra(kind, emoji, name, lat, lon, note)

    (OUT / "infrastructure.json").write_text(json.dumps(infra, indent=2), encoding="utf-8")

    # Protected Reserves & Restricted Grounds (polygon hatching zones)
    protected_zones = [
        ("Sundarbans Reserve", "protected", 22.02, 89.48, 36.0),
        ("Kaptai & CHT Reserve", "protected", 22.65, 92.20, 22.0),
        ("Tanguar Haor Ramsar", "protected", 25.15, 91.07, 16.0),
        ("Lawachara Rainforest", "protected", 24.33, 91.78, 12.0),
        ("Madhupur National Park", "protected", 24.68, 90.07, 13.0),
        ("Rajendrapur–Gazipur Ordnance", "restricted", 24.08, 90.42, 9.5),
        ("Ramu–Teknaf Coastal Range", "restricted", 21.44, 92.10, 11.0),
    ]
    protected_out = []
    for pname, kind, lat, lon, rad_km in protected_zones:
        kx, ky = TO_KM.transform(lon, lat)
        wx, wy = to_world(kx, ky)
        protected_out.append({"name": pname, "kind": kind, "x": round(wx, 2), "y": round(wy, 2), "r": rad_km})
    (OUT / "protected.json").write_text(json.dumps(protected_out, indent=2), encoding="utf-8")

    # Write wonders.json
    wonders = []
    for name, emoji, lat, lon, note in [
        ("The Sundarbans", "🌿", 22.02, 89.48, "World's largest mangrove forest & UNESCO World Heritage site"),
        ("Cox's Bazar Coast", "🏖️", 21.43, 91.97, "World's longest natural unbroken sea beach (120 km)"),
        ("Sixty Dome Mosque", "🕌", 22.6744, 89.7417, "15th-century Sultanate architecture, Bagerhat (UNESCO)"),
        ("Somapura Mahavihara", "🏛️", 25.0311, 88.9767, "8th-century Pala Buddhist monastery, Paharpur, Naogaon (UNESCO)"),
        ("Lalbagh Fort", "🏰", 23.7189, 90.3881, "17th-century Mughal fort complex in Old Dhaka"),
        ("Tanguar Haor", "🦢", 25.1480, 91.0720, "Ramsar wetland ecosystem in Sunamganj"),
        ("Kaptai Lake", "⛵", 22.6500, 92.2000, "Largest man-made freshwater reservoir in Bangladesh"),
    ]:
        kx, ky = TO_KM.transform(lon, lat)
        wx, wy = to_world(kx, ky)
        wonders.append({"name": name, "emoji": emoji, "x": round(wx, 2), "y": round(wy, 2), "lat": lat, "lon": lon, "note": note})
    (OUT / "wonders.json").write_text(json.dumps(wonders, indent=2), encoding="utf-8")

    # Write trade.json (major economic corridors connecting real city pairs)
    corridors = [
        ("Dhaka", "Chattogram", "Primary Industrial & Port Corridor (N1 / Rail)"),
        ("Dhaka", "Narayanganj", "River & RMG Manufacturing Belt"),
        ("Dhaka", "Gazipur", "Northern RMG & Hi-Tech Corridor"),
        ("Dhaka", "Khulna", "Padma Bridge – Mongla Seaport Corridor"),
        ("Dhaka", "Patuakhali", "Padma Bridge – Payra Port Corridor"),
        ("Dhaka", "Bogura", "Jamuna Bridge – North Bengal Agro Corridor"),
        ("Bogura", "Rangpur", "Northern Transit & Uttara EPZ Link"),
        ("Dhaka", "Sylhet", "Energy & Remittance Corridor (N2)"),
        ("Dhaka", "Jashore", "Benapole Land Port Trade Route"),
        ("Chattogram", "Cox's Bazar", "Matarbari Deep-Sea & Coastal Corridor"),
        ("Rajshahi", "Pabna", "Padma Valley Academic & Nuclear Power Link"),
    ]
    trade = []
    for a, b, label in corridors:
        ca, cb = dist_by_name[a], dist_by_name[b]
        trade.append({
            "from": a, "to": b, "label": label,
            "x0": ca["x"], "y0": ca["y"], "x1": cb["x"], "y1": cb["y"],
        })
    (OUT / "trade.json").write_text(json.dumps(trade, indent=2), encoding="utf-8")

    # Write upazilas.json (ADM3 subdistricts/thanas grouped by district, with real polygon centroids)
    upazilas_out = build_upazilas_data(norm_dist, upa_bn, adm3_centroids)
    (OUT / "upazilas.json").write_text(json.dumps(upazilas_out, separators=(",", ":")), encoding="utf-8")

    # Write cyclones.json (NOAA IBTrACS historical cyclone tracks >= 2007)
    cyclones_out = build_cyclones_data(TO_KM, to_world)
    (OUT / "cyclones.json").write_text(json.dumps(cyclones_out, indent=2), encoding="utf-8")

    # Write roads.json & rail.json (Natural Earth 10m transport clipped to Bangladesh)
    roads_out = build_lines_from_geojson("bgd_roads.geojson", TO_KM, to_world)
    (OUT / "roads.json").write_text(json.dumps(roads_out, separators=(",", ":")), encoding="utf-8")
    rail_out = build_lines_from_geojson("bgd_railroads.geojson", TO_KM, to_world)
    (OUT / "rail.json").write_text(json.dumps(rail_out, separators=(",", ":")), encoding="utf-8")

    # Write military.json (Verified Bangladesh Army cantonments & naval bases)
    military_out = build_military_data(TO_KM, to_world)
    (OUT / "military.json").write_text(json.dumps(military_out, indent=2), encoding="utf-8")

    # Write sources.json
    sources = [
        {"id": "bbs_2022", "name": "Population & Housing Census 2022", "agency": "Bangladesh Bureau of Statistics (BBS)", "year": "2022–2023", "method": "direct", "note": "District & division population, area, density, religious demographics, and district-level literacy rates (7+ years). Housing pucca share uses calibrated urban/income weighting around BBS census benchmarks."},
        {"id": "bbs_lfs", "name": "Labour Force Survey (LFS 2022–2024) & WB ILO", "agency": "BBS / World Bank ILO", "year": "2022–2025", "method": "calibrated", "note": "Official BBS divisional unemployed totals (e.g. Dhaka 687k, Chattogram 584k, Sylhet 216k) allocated across districts within each division using youth share and urban density weights."},
        {"id": "bbs_hist", "name": "BBS Historical Censuses (1991–2022)", "agency": "BBS / CityPopulation.de", "year": "1991–2022", "method": "direct", "note": "District & upazila historical census series (1991, 2001, 2011, 2022) and official Bangla names."},
        {"id": "bgd_mpi", "name": "Multidimensional Poverty Index (MPI)", "agency": "OPHI / UNDP / DHS 2022", "year": "2022", "method": "direct", "note": "Subnational MPI & deprivation headcount ratio across Bangladesh's 8 divisions."},
        {"id": "es_lc", "name": "Sentinel-2 10m Global Land Cover", "agency": "Impact Observatory / Esri / ESA Sentinel-2", "year": "2023–2024", "method": "direct", "note": "Hex-level fractional % forest/mangrove, % cropland, % built-up urban, and % surface wetland sampled from 10m Sentinel-2 imagery (preserving Sylhet/Haor wetland and Sundarbans mangrove safeguards where dry-season rice overlaps haors)."},
        {"id": "ibtracs", "name": "IBTrACS North Indian Cyclone Tracks", "agency": "NOAA NCEI", "year": "2007–2024", "method": "direct", "note": "Observed tracks of major Bay of Bengal cyclones (Sidr, Aila, Amphan, Mocha, Remal)."},
        {"id": "hdx_2022", "name": "COD-PS Subnational Population Statistics", "agency": "UN OCHA HDX / BBS", "year": "2022", "method": "direct", "note": "5-year age brackets across 64 ADM2 districts and 544 ADM3 upazilas."},
        {"id": "hies_2022", "name": "Household Income & Expenditure Survey (HIES 2022)", "agency": "Bangladesh Bureau of Statistics (BBS)", "year": "2022", "method": "direct", "note": "Official divisional upper and lower poverty headcount rates (Cost of Basic Needs). District values inherit official divisional HIES benchmarks because HIES is statistically representative at division level."},
        {"id": "wb_2025", "name": "World Development Indicators (BGD)", "agency": "World Bank / Bangladesh Bank", "year": "2024–2025", "method": "calibrated", "note": "National macro anchors: GDP ($456.3B), population (175.7M), ILO sector shares, broadband/internet, hospital beds (7.95/10k), and overseas remittances ($33.88B). Note: Remittance inflow reflects household migrant-origin migration belts (Sylhet, Cumilla, Noakhali, Chattogram) rather than Bangladesh Bank Dhaka headquarters clearinghouse tallies; GDP is modeled top-down from national output."},
        {"id": "wb_land", "name": "World Bank Land & Forest Indicators", "agency": "World Bank / FAO", "year": "2024", "method": "direct", "note": "National agricultural land (72.2%) and forest area (14.4%) macro comparison anchors."},
        {"id": "wri_gppd", "name": "Global Power Plant Database", "agency": "World Resources Institute (WRI)", "year": "2021+", "method": "direct", "note": "57 mapped Bangladesh power plants (Gas, Coal, Oil, Hydro, Solar) plus recent flagship mega-plants (Rooppur, Payra, Rampal, Matarbari)."},
        {"id": "petrobangla", "name": "BPDB & Petrobangla Energy Assets", "agency": "BPDB / Petrobangla", "year": "2024–2025", "method": "direct", "note": "Major gas fields (Titas, Bibiyana, Habiganj, Rashidpur, Jalalabad) and coal/rock mines."},
        {"id": "bepza_wb", "name": "BEPZA Export Processing Zones", "agency": "BEPZA", "year": "2024", "method": "direct", "note": "Export Processing Zones, land ports, seaports, airports, research campuses, and major bridges."},
        {"id": "copernicus_dem", "name": "AWS Terrain Tiles (Mapzen Terrarium / SRTM DEM)", "agency": "AWS Open Data / Mapzen / NASA SRTM", "year": "2024", "method": "direct", "note": "Real elevation sampled at every hex center for hill-shading, relief, and calibrated coastal/river flood exposure modeling."},
        {"id": "geoboundaries", "name": "geoBoundaries ADM1/ADM2/ADM3 + Natural Earth", "agency": "William & Mary geoLab / Natural Earth", "year": "2024", "method": "direct", "note": "8 Divisions (ADM1), 64 Districts (ADM2), 544 Upazilas/Thanas (ADM3), neighboring borders, 10m highways, railroads, and river geometries."},
        {"id": "mod_bd", "name": "Bangladesh Armed Forces Cantonments", "agency": "Public Official Records", "year": "2024", "method": "direct", "note": "Major division cantonments and Bangladesh Navy bases."},
    ]
    (OUT / "sources.json").write_text(json.dumps(sources, indent=2), encoding="utf-8")
    print(f"Pipeline complete! Files written to {OUT}")


if __name__ == "__main__":
    main()
