"""Loaders and builders for enhanced Bangladesh datasets (historical census, Bangla names, district literacy, MPI, upazilas, cyclone tracks)."""
import csv
import json
import re
from pathlib import Path

RAW = Path(__file__).resolve().parent / "raw"

DIV_BN = {
    "Dhaka": "ঢাকা",
    "Chattogram": "চট্টগ্রাম",
    "Rajshahi": "রাজশাহী",
    "Khulna": "খুলনা",
    "Barishal": "বরিশাল",
    "Sylhet": "সিলেট",
    "Rangpur": "রংপুর",
    "Mymensingh": "ময়মনসিংহ",
}

# BBS Labour Force Survey (LFS) 2022-24 divisional unemployed & informal employment benchmarks
DIV_LFS = {
    "Dhaka":      {"unemployed": 687000, "informal_m": 16.13},
    "Chattogram": {"unemployed": 584000, "informal_m": 10.09},
    "Rajshahi":   {"unemployed": 366000, "informal_m": 8.40},
    "Khulna":     {"unemployed": 331000, "informal_m": 6.69},
    "Barishal":   {"unemployed": 139000, "informal_m": 3.04},
    "Sylhet":     {"unemployed": 216000, "informal_m": 3.67},
    "Rangpur":    {"unemployed": 206000, "informal_m": 7.62},
    "Mymensingh": {"unemployed": 104000, "informal_m": 4.15},
}


def load_wb_labor():
    """Load cached World Bank ILO labor & unemployment series (wb_labor_bgd.json)."""
    p = RAW / "wb_labor_bgd.json"
    if not p.exists():
        return {}
    return json.loads(p.read_text(encoding="utf-8"))


def _clean_int(s: str) -> int | None:
    s = re.sub(r"[^\d]", "", s or "")
    return int(s) if s else None


def load_citypop_history(dist_norm_fn):
    """Parse citypop_bd_admin.html for 64 districts' 1991-2022 census populations and Bangla names."""
    html_path = RAW / "citypop_bd_admin.html"
    if not html_path.exists():
        return {}, {}
    html = html_path.read_text(encoding="utf-8")
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.S)
    dist_hist = {}
    upa_bn = {}
    cur_dist = None
    for row in rows:
        cells = [re.sub(r"<[^>]+>", "", c).strip() for c in re.findall(r"<t[hd][^>]*>(.*?)</t[hd]>", row, re.S)]
        if len(cells) < 8:
            continue
        name, status, _, native, p91, p01, p11, p22 = cells[:8]
        if status == "District":
            dname = dist_norm_fn(name)
            cur_dist = dname
            bn = re.sub(r"\s*জেলা$", "", native).strip()
            dist_hist[dname] = {
                "nameBn": bn,
                "pop1991": _clean_int(p91),
                "pop2001": _clean_int(p01),
                "pop2011": _clean_int(p11),
                "pop2022": _clean_int(p22),
            }
        elif status == "Subdistrict" and cur_dist:
            bn = re.sub(r"\s*(উপজেলা|থানা)$", "", native).strip()
            upa_bn[(cur_dist, name.lower())] = bn
    return dist_hist, upa_bn


def load_wiki_literacy(dist_norm_fn):
    """Parse BBS 2022 district-level literacy rates from cached Wikipedia district pages."""
    p = RAW / "wiki_64_districts.json"
    if not p.exists():
        return {}
    pages = json.loads(p.read_text(encoding="utf-8"))
    out = {}
    for title, txt in pages.items():
        base = title.replace(" District, Bangladesh", "").replace(" District", "").strip()
        dname = dist_norm_fn(base)
        m = re.search(r"literacy rate.{0,80}?(\d{2}(?:\.\d+)?)\s*%", txt, re.I)
        if m:
            val = float(m.group(1))
            if 40.0 <= val <= 98.0:
                out[dname] = round(val, 2)
    return out


def load_mpi(div_norm_fn):
    """Parse DHS 2022 Multidimensional Poverty Index (MPI) by division."""
    p = RAW / "bgd_mpi.csv"
    if not p.exists():
        return {}
    out = {}
    with open(p, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            adm1 = (row.get("Admin 1 Name") or "").strip()
            if not adm1:
                continue
            d = div_norm_fn(adm1)
            out[d] = {
                "mpi": round(float(row["MPI"]), 3),
                "mpiHeadcount": round(float(row["Headcount Ratio"]), 1),
            }
    return out


def build_upazilas_data(dist_norm_fn, upa_bn, adm3_centroids=None):
    """Aggregate ADM3 upazila population and age structure from HDX COD-PS 2022 CSV with projected (x, y) centroids."""
    p = RAW / "bgd_admpop_adm3_2022.csv"
    if not p.exists():
        return {}
    cents = adm3_centroids or {}
    grouped = {}
    with open(p, encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            dname = dist_norm_fn(row["ADM2_NAME"].strip())
            uname = row["ADM3_NAME"].strip()
            tot = int(float(row["T_TL"] or 0))
            if tot <= 0:
                continue
            wa_cols = ["T_15_19", "T_20_24", "T_25_29", "T_30_34", "T_35_39", "T_40_44", "T_45_49", "T_50_54", "T_55_59", "T_60_64"]
            yt_cols = ["T_00_04", "T_05_09", "T_10_14", "T_15_19"]
            wa = sum(int(float(row[c] or 0)) for c in wa_cols)
            yt = sum(int(float(row[c] or 0)) for c in yt_cols)
            bn = upa_bn.get((dname, uname.lower()), "")
            rec = {
                "name": uname,
                "nameBn": bn,
                "pop": tot,
                "workingAgePct": round(wa * 100.0 / tot, 1),
                "youthPct": round(yt * 100.0 / tot, 1),
            }
            xy = cents.get((dname, uname.lower())) or cents.get(uname.lower())
            if xy:
                rec["x"], rec["y"] = xy
            grouped.setdefault(dname, []).append(rec)
    for dname in grouped:
        grouped[dname].sort(key=lambda u: -u["pop"])
    return grouped


def build_cyclones_data(to_km_fn, to_world_fn):
    """Extract major named Bay of Bengal cyclone tracks near Bangladesh from NOAA IBTrACS."""
    p = RAW / "ibtracs_bd_cyclones.csv"
    if not p.exists():
        return []
    major = {"SIDR", "AILA", "MAHASEN", "ROANU", "MORA", "FANI", "BULBUL", "BULBUL:MATMO", "AMPHAN", "YAAS", "SITRANG", "MOCHA", "REMAL"}
    tracks = {}
    with open(p, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            name = (row.get("NAME") or "").strip().upper()
            season = int(row.get("SEASON") or 0)
            if season < 2007 or name not in major:
                continue
            try:
                lat = float(row["LAT"])
                lon = float(row["LON"])
            except (ValueError, TypeError):
                continue
            wind = 0
            for wcol in ("WMO_WIND", "USA_WIND", "NEWDELHI_WIND"):
                try:
                    wval = float(row.get(wcol) or 0)
                    if wval > wind:
                        wind = wval
                except ValueError:
                    pass
            kx, ky = to_km_fn.transform(lon, lat)
            wx, wy = to_world_fn(kx, ky)
            key = (season, name.split(":")[0])
            entry = tracks.setdefault(key, {"name": name.split(":")[0].title(), "season": season, "maxWindKt": 0, "pts": []})
            if wind > entry["maxWindKt"]:
                entry["maxWindKt"] = int(round(wind))
            entry["pts"].append([round(wx, 2), round(wy, 2)])
    out = [v for v in tracks.values() if len(v["pts"]) >= 2]
    out.sort(key=lambda c: -c["season"])
    return out


def build_lines_from_geojson(filename: str, to_km_fn, to_world_fn):
    """Project LineString/MultiLineString features from a clipped GeoJSON into world km polylines."""
    from shapely.geometry import shape

    p = RAW / filename
    if not p.exists():
        return []
    fc = json.loads(p.read_text(encoding="utf-8"))
    out = []

    def proj_coords(coords):
        pts = []
        for lon, lat in coords:
            kx, ky = to_km_fn.transform(lon, lat)
            wx, wy = to_world_fn(kx, ky)
            pts.append([round(wx, 2), round(wy, 2)])
        return pts

    for feat in fc.get("features", []):
        props = feat.get("properties") or {}
        shp = shape(feat["geometry"])
        gtype = shp.geom_type
        rank = int(props.get("scalerank") or 6)
        kind = str(props.get("type") or props.get("category") or "")
        if gtype == "LineString":
            out.append({"rank": rank, "kind": kind, "pts": proj_coords(shp.coords)})
        elif gtype in ("MultiLineString", "GeometryCollection"):
            for geom in getattr(shp, "geoms", []):
                if geom.geom_type == "LineString":
                    out.append({"rank": rank, "kind": kind, "pts": proj_coords(geom.coords)})
    return out


def build_military_data(to_km_fn, to_world_fn):
    """Major verified Bangladesh Army cantonments, naval bases, and defense complexes."""
    sites = [
        ("Dhaka Cantonment", "Army HQ & Logistics", 23.8170, 90.4020, "Bangladesh Army Headquarters & Kurmitola garrison"),
        ("Savar Cantonment", "9th Infantry Div", 23.9130, 90.2680, "Major western Dhaka armored & infantry garrison"),
        ("Gazipur BOF & Rajendrapur", "Ordnance & Logistics", 24.0840, 90.4220, "Bangladesh Ordnance Factories & BIPSOT peacekeeper training"),
        ("Chattogram Cantonment & BNS Issa Khan", "24th Inf & Navy HQ", 22.3920, 91.8160, "Chattogram Hill Tracts command & main Bangladesh Navy fleet base"),
        ("Cumilla (Mainamati) Cantonment", "33rd Infantry Div", 23.4700, 91.1160, "Historic eastern corridor garrison near Lalmai hills"),
        ("Sylhet (Jalalabad) Cantonment", "17th Infantry Div", 24.9180, 91.9260, "North-east Haor & Surma valley command"),
        ("Jashore Cantonment", "55th Infantry Div", 23.1860, 89.1660, "South-western garrison & BAF Matiur Rahman air academy"),
        ("BNS Titumir & Mongla Naval", "Khulna Naval Command", 22.7900, 89.5600, "SW riverine & Bay of Bengal naval patrol base"),
        ("Bogura (Majhira) Cantonment", "11th Infantry Div", 24.7820, 89.3830, "North Bengal armored & artillery training center"),
        ("Rangpur Cantonment", "66th Infantry Div", 25.7580, 89.2220, "Teesta corridor northern defense command"),
        ("Ghatail Cantonment", "19th Infantry Div", 24.4780, 90.0250, "Tangail – Madhupur central garrison"),
        ("Ramu Cantonment", "10th Infantry Div", 21.4410, 92.1040, "Cox's Bazar southern coastal & Teknaf defense"),
        ("Barishal Cantonment (Lebukhali)", "7th Infantry Div", 22.4600, 90.3400, "Lebukhali, Patuakhali southern delta garrison"),
    ]
    out = []
    for name, role, lat, lon, note in sites:
        kx, ky = to_km_fn.transform(lon, lat)
        wx, wy = to_world_fn(kx, ky)
        out.append({"name": name, "role": role, "lat": lat, "lon": lon, "x": round(wx, 2), "y": round(wy, 2), "note": note})
    return out


# Regional remittance intensity index (per-capita inflow weight, anchored to Bangladesh Bank top remittance districts)
REMIT_WEIGHTS = {
    "Cumilla": 2.45, "Brahmanbaria": 2.35, "Sylhet": 2.30, "Noakhali": 2.25, "Feni": 2.20,
    "Chandpur": 2.05, "Chattogram": 1.85, "Moulvibazar": 1.85, "Tangail": 1.75, "Munshiganj": 1.75,
    "Narsingdi": 1.65, "Madaripur": 1.65, "Shariatpur": 1.60, "Lakshmipur": 1.70, "Dhaka": 1.55,
    "Sunamganj": 1.50, "Habiganj": 1.45, "Gazipur": 1.30, "Narayanganj": 1.35, "Kishoreganj": 1.30,
    "Manikganj": 1.35, "Faridpur": 1.35, "Barishal": 1.15, "Pabna": 1.05, "Bogura": 0.95,
    "Jashore": 1.10, "Kushtia": 1.15, "Rangpur": 0.55, "Dinajpur": 0.55, "Kurigram": 0.45,
    "Gaibandha": 0.50, "Nilphamari": 0.50, "Bandarban": 0.35, "Rangamati": 0.35, "Khagrachhari": 0.40,
}


# Verified BBS 2022 District Report figures for Chittagong Hill Tracts (wiki uses Pie chart instead of bar percent)
CHT_RELIGION_2022 = {
    "Bandarban":    {"muslim": 52.74, "hindu": 3.43, "buddhist": 29.53, "christian": 9.78, "other": 4.52},
    "Khagrachhari": {"muslim": 46.59, "hindu": 16.76, "buddhist": 35.93, "christian": 0.62, "other": 0.10},
    "Rangamati":    {"muslim": 36.26, "hindu": 5.11, "buddhist": 57.25, "christian": 1.32, "other": 0.06},
}


def load_wiki_extras(dist_norm_fn):
    """Extract BBS 2022 religion shares (Muslim, Hindu, Buddhist, Christian, Other) and urban % from cached wiki pages."""
    p = RAW / "wiki_64_districts.json"
    if not p.exists():
        return {}
    pages = json.loads(p.read_text(encoding="utf-8"))
    out = {}
    for title, txt in pages.items():
        base = title.replace(" District, Bangladesh", "").replace(" District", "").strip()
        dname = dist_norm_fn(base)
        if dname in CHT_RELIGION_2022:
            rel = dict(CHT_RELIGION_2022[dname])
        else:
            rel = {"muslim": None, "hindu": None, "buddhist": 0.0, "christian": 0.0, "other": 0.0}
            for grp, pct_s in re.findall(r"\{\{bar percent\|[^}]*?(Islam|Muslim|Hindu|Buddh|Christ|Other)[^|]*\|[^|]+\|([0-9.]+)", txt, re.I):
                val = float(pct_s)
                g = grp.lower()
                if "islam" in g or "muslim" in g:
                    rel["muslim"] = val
                elif "hindu" in g:
                    rel["hindu"] = val
                elif "buddh" in g:
                    rel["buddhist"] = val
                elif "christ" in g:
                    rel["christian"] = val
                elif "other" in g:
                    rel["other"] = val
            if rel["muslim"] is None:
                m_i = re.search(r"(?:Islam|Muslims?)[^.\n]{0,30}?(\d{1,2}\.\d{1,2})\s*%", txt, re.I)
                if m_i:
                    rel["muslim"] = float(m_i.group(1))
            if rel["hindu"] is None:
                m_h = re.search(r"(?:Hinduism|Hindus?)[^.\n]{0,30}?(\d{1,2}\.\d{1,2})\s*%", txt, re.I)
                if m_h:
                    rel["hindu"] = float(m_h.group(1))
        m_urb = re.search(r"(\d{1,2}(?:\.\d+)?)\s*%[^.\n]{0,30}?(?:lived in urban|urban population)", txt, re.I)
        urb = float(m_urb.group(1)) if m_urb else None
        out[dname] = {"religion": rel, "urbanPct": urb}
    return out


def load_wb_extras():
    """Load cached World Bank remittance, healthcare & broadband series."""
    p = RAW / "wb_extras_bgd.json"
    if not p.exists():
        return {}
    return json.loads(p.read_text(encoding="utf-8"))


class SentinelLandCover:
    """Sample real Esri/Impact Observatory Sentinel-2 10m Land Cover (clipped PNG over Bangladesh)."""

    def __init__(self):
        import numpy as np
        from PIL import Image

        p = RAW / "bd_sentinel2_lc.png"
        self.arr = np.array(Image.open(p).convert("RGB")) if p.exists() else None
        self.H, self.W = (self.arr.shape[0], self.arr.shape[1]) if self.arr is not None else (0, 0)

    def sample_hex(self, lon: float, lat: float):
        """Sample a ~7x7 neighborhood (~3 km radius) around hex center, returning (forest%, crop%, built%, wet%)."""
        if self.arr is None:
            return None
        cx = int((lon - 88.0) / (92.7 - 88.0) * self.W)
        cy = int((26.7 - lat) / (26.7 - 20.5) * self.H)
        r = 5
        y0, y1 = max(0, cy - r), min(self.H, cy + r + 1)
        x0, x1 = max(0, cx - r), min(self.W, cx + r + 1)
        patch = self.arr[y0:y1, x0:x1].reshape(-1, 3)
        if len(patch) == 0:
            return None
        # Classify pixels by exact Sentinel-2 RGB palette:
        # Trees [53,130,33], Crops [255,219,92], Built [237,2,42], Flooded [135,209,158], Water [26,91,171], Range [239,207,168], NoData [0,0,0]
        R, G, B = patch[:, 0].astype(int), patch[:, 1].astype(int), patch[:, 2].astype(int)
        valid = (R + G + B) > 15
        n = int(valid.sum())
        if n == 0:
            return None
        trees = int(((G > 100) & (R < 90) & (B < 80) & valid).sum())
        crops = int(((R > 210) & (G > 185) & (B < 130) & valid).sum())
        built = int(((R > 195) & (G < 60) & (B < 80) & valid).sum())
        wet = int((((B > 130) & (G > 70) & valid)).sum())
        tot_lc = max(1, trees + crops + built + wet)
        return (
            round(trees * 100.0 / tot_lc, 1),
            round(crops * 100.0 / tot_lc, 1),
            round(built * 100.0 / tot_lc, 1),
            round(wet * 100.0 / tot_lc, 1),
        )


EXTRA_RESOURCES = [
    ("gas_field", "Moheshkhali Floating LNG Terminal", 21.533, 91.883, "Offshore FSRU LNG regasification terminal supplying national gas grid", None),
    ("gas_plant", "Bhola North Gas Field & CCPP", 22.742, 90.648, "Island natural gas discovery & 225 MW power hub", 225),
    ("coal_plant", "Banskhali SS Power I", 22.028, 91.925, "1,320 MW ultra-supercritical coastal plant, Chattogram", 1320),
    ("solar", "Teesta Solar Limited (Gaibandha)", 25.492, 89.648, "Sundarganj, Gaibandha · 200 MW largest operating solar park", 200),
    ("solar", "Feni Sonagazi Solar Power Plant", 22.825, 91.385, "Sonagazi, Feni · 75 MW coastal solar generation hub", 75),
    ("solar", "Pabna (Sujanagar) Solar Park", 23.918, 89.435, "Sujanagar, Pabna · 64 MW utility solar array", 64),
]

EXTRA_INFRA = [
    ("epz", "🏗️", "National Special Economic Zone (Mirsharai)", 22.765, 91.472, "Chattogram · BEZA flagship 30,000-acre coastal industrial economic zone"),
    ("landport", "🛃", "Benapole Land Port", 23.0419, 88.8981, "Jashore · Largest Bangladesh–India bilateral land trade gateway"),
    ("landport", "🛃", "Bhomra Land Port", 22.7050, 88.9530, "Satkhira · High-volume SW land port near Kolkata corridor"),
    ("landport", "🛃", "Burimari Land Port", 26.4180, 88.9470, "Lalmonirhat · Tri-junction transit port to India, Bhutan & Nepal"),
    ("landport", "🛃", "Hili Land Port", 25.2800, 89.0120, "Dinajpur · North Bengal rail & freight border crossing"),
    ("landport", "🛃", "Akhaura Land Port", 23.8760, 91.2090, "Brahmanbaria · Eastern gateway linking Agartala & Chattogram Port"),
    ("landport", "🛃", "Sonamasjid Land Port", 24.8590, 88.1410, "Chapainawabganj · Rajshahi division stone & agro import gateway"),
    ("landport", "🛃", "Tamabil Land Port", 25.1740, 92.0220, "Sylhet · Dawki border stone & mineral transit port"),
    ("landport", "🛃", "Banglabandha Land Port", 26.6420, 88.4140, "Panchagarh · Northernmost Bangladesh–India–Nepal–Bhutan corridor"),
    ("epz", "🏗️", "Araihazar Japanese EZ", 23.7920, 90.6520, "Narayanganj · Bangladesh Special Economic Zone (BSEZ)"),
    ("epz", "🏗️", "Ghorashal–Polash Urea Plant", 23.9820, 90.6350, "Narsingdi · Largest modern green urea fertilizer complex"),
    ("epz", "🏗️", "KAFCO Fertilizer & Export Hub", 22.2380, 91.8420, "Anwara, Chattogram · Multinational ammonia-urea industrial complex"),
    ("campus", "🎓", "University of Dhaka & BUET", 23.7330, 90.3920, "Dhaka · Premier national research & engineering cluster"),
    ("campus", "🎓", "University of Rajshahi & RUET", 24.3700, 88.6380, "Rajshahi · Northwest flagship university & engineering campus"),
    ("campus", "🎓", "University of Chattogram & CUET", 22.4710, 91.7870, "Hathazari / Raozan · Southeast research & engineering hub"),
    ("campus", "🎓", "BAU (Bangladesh Agri Univ.)", 24.7240, 90.4370, "Mymensingh · National agricultural & food-security research hub"),
    ("campus", "🎓", "SUST (Shahjalal Univ.)", 24.9180, 91.8320, "Sylhet · Leading science, engineering & petroleum research campus"),
    ("campus", "🎓", "Khulna Univ. & KUET", 22.8020, 89.5340, "Khulna · Southwest science, marine & engineering cluster"),
]


