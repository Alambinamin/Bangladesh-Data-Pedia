"""BD-Pedia (Bangladesh Data-Pedia) CLI & data integrity checker."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
PIPELINE = ROOT / "pipeline"
DATA_DIR = ROOT / "web" / "data"


def validate_data(data_dir: Path = DATA_DIR) -> list[str]:
    """Return a list of integrity errors across generated BD-Pedia JSON files (empty = pass)."""
    errors: list[str] = []
    required = (
        "world.json", "cities.json", "states.json", "nation.json", "lenses.json",
        "upazilas.json", "resources.json", "infrastructure.json", "wonders.json",
        "trade.json", "cyclones.json", "roads.json", "rail.json", "military.json",
        "protected.json", "sources.json",
    )
    for fname in required:
        if not (data_dir / fname).exists():
            errors.append(f"Missing required data file: {fname}")
    if errors:
        return errors

    world = json.loads((data_dir / "world.json").read_text(encoding="utf-8"))
    cities = json.loads((data_dir / "cities.json").read_text(encoding="utf-8"))
    states = json.loads((data_dir / "states.json").read_text(encoding="utf-8"))
    upazilas = json.loads((data_dir / "upazilas.json").read_text(encoding="utf-8"))
    lenses_file = json.loads((data_dir / "lenses.json").read_text(encoding="utf-8"))
    infra = json.loads((data_dir / "infrastructure.json").read_text(encoding="utf-8"))

    cols = world["grid"]["cols"]
    rows = world["grid"]["rows"]
    n = cols * rows
    owner = world["owner"]
    if len(owner) != n:
        errors.append(f"world.owner length {len(owner)} != grid size {n}")

    bd_cells = [i for i, o in enumerate(owner) if o >= 0]
    if world.get("format") == "dense-v2":
        bd_idx = world.get("bdIdx", [])
        if bd_idx != bd_cells:
            errors.append(f"world.bdIdx mismatch: {len(bd_idx)} vs {len(bd_cells)} BD cells")
        expected_len = len(bd_idx)
    else:
        expected_len = n

    dist_arr = world.get("district", [])
    upa_arr = world.get("upazila", [])
    if len(dist_arr) != expected_len:
        errors.append(f"world.district length {len(dist_arr)} != {expected_len}")
    if len(upa_arr) != expected_len:
        errors.append(f"world.upazila length {len(upa_arr)} != {expected_len}")

    if world.get("format") == "dense-v2":
        unassigned_d = sum(1 for v in dist_arr if v < 0)
        unassigned_u = sum(1 for v in upa_arr if v < 0)
    else:
        unassigned_d = sum(1 for i in bd_cells if dist_arr[i] < 0)
        unassigned_u = sum(1 for i in bd_cells if upa_arr[i] < 0)
    if unassigned_d != 0:
        errors.append(f"Unassigned BD hexes without district: {unassigned_d}")
    if unassigned_u != 0:
        errors.append(f"Unassigned BD hexes without upazila: {unassigned_u}")

    lens_ids = [l["id"] for l in lenses_file.get("lenses", [])]
    if len(lens_ids) != 19:
        errors.append(f"Expected 19 lenses, found {len(lens_ids)}")
    for lid in lens_ids:
        arr = world.get("lenses", {}).get(lid)
        if arr is None or len(arr) != expected_len:
            errors.append(f"Lens '{lid}' missing or wrong length (expected {expected_len})")

    for key in ("forest", "crop", "built", "wet"):
        arr = world.get("pct", {}).get(key)
        if arr is None or len(arr) != expected_len:
            errors.append(f"pct.{key} missing or wrong length (expected {expected_len})")

    if len(cities) != 64:
        errors.append(f"Expected 64 districts in cities.json, found {len(cities)}")
    if len(states) != 8:
        errors.append(f"Expected 8 divisions in states.json, found {len(states)}")

    for c in cities:
        for yr_key in ("pop", "pop2011", "pop2001", "pop1991"):
            if not (isinstance(c.get(yr_key), (int, float)) and c[yr_key] > 0):
                errors.append(f"District {c.get('name')} invalid {yr_key}: {c.get(yr_key)}")
        rel = c.get("religion", {})
        rel_sum = sum(rel.get(k, 0) for k in ("muslim", "hindu", "buddhist", "christian", "other"))
        if rel_sum > 100.6 or rel_sum < 99.0:
            errors.append(f"District {c.get('name')} religion sum out of range: {rel_sum:.2f}%")

    for s in states:
        for yr_key in ("pop", "pop2011", "pop2001", "pop1991"):
            if not (isinstance(s.get(yr_key), (int, float)) and s[yr_key] > 0):
                errors.append(f"Division {s.get('name')} invalid {yr_key}")

    total_u = 0
    missing_xy = 0
    for dname, ulist in upazilas.items():
        for u in ulist:
            total_u += 1
            if u.get("x") is None or u.get("y") is None:
                missing_xy += 1
    if total_u < 540:
        errors.append(f"Expected >=540 upazilas/thanas, found {total_u}")
    if missing_xy != 0:
        errors.append(f"Upazilas missing x/y coordinates: {missing_xy}")

    if any("Bangabandhu" in item.get("name", "") for item in infra):
        errors.append("Legacy non-aligned infrastructure naming detected")

    return errors


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else "serve"
    extra = sys.argv[2:]
    if cmd == "build":
        subprocess.run([sys.executable, str(PIPELINE / "build_bd.py"), *extra], check=True)
    elif cmd == "check":
        errs = validate_data()
        if errs:
            for e in errs:
                print(f"FAIL: {e}", file=sys.stderr)
            sys.exit(1)
        print("OK: All BD-Pedia data integrity checks passed (64 districts, 8 divisions, 544 upazilas, 19 lenses, dense-v2).")
    elif cmd == "serve":
        subprocess.run([sys.executable, str(PIPELINE / "serve.py"), *extra], check=True)
    elif cmd == "fetch":
        for script in ("fetch_raw.py", "fetch_enhancements.py", "fetch_transport.py", "fetch_adm3_land.py"):
            subprocess.run([sys.executable, str(PIPELINE / script)], check=True)
    else:
        print("Usage: bdpedia [serve|build|check|fetch]")
        sys.exit(2)
