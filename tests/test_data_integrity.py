"""Automated data-integrity tests for BD-Pedia generated JSON datasets."""
from pathlib import Path
import json
from bdciv import DATA_DIR, validate_data


def test_full_data_integrity():
    errors = validate_data(DATA_DIR)
    assert errors == [], f"Data integrity failures:\n" + "\n".join(errors)


def test_dense_v2_world_payload_is_compact():
    world_path = DATA_DIR / "world.json"
    size_kb = world_path.stat().st_size / 1024
    world = json.loads(world_path.read_text(encoding="utf-8"))
    assert world.get("format") == "dense-v2"
    assert len(world["bdIdx"]) == 2746
    assert size_kb < 500, f"Expected dense-v2 world.json < 500 KB, got {size_kb:.1f} KB"


def test_census_population_consistency():
    cities = json.loads((DATA_DIR / "cities.json").read_text(encoding="utf-8"))
    states = json.loads((DATA_DIR / "states.json").read_text(encoding="utf-8"))
    for yr in ("pop", "pop2011", "pop2001", "pop1991"):
        sum_cities = sum(c[yr] for c in cities)
        sum_states = sum(s[yr] for s in states)
        assert sum_cities == sum_states, f"Sum mismatch for {yr}: cities={sum_cities} vs states={sum_states}"


def test_upazila_centroids_complete():
    upazilas = json.loads((DATA_DIR / "upazilas.json").read_text(encoding="utf-8"))
    all_u = [u for ulist in upazilas.values() for u in ulist]
    assert len(all_u) == 544
    assert all(isinstance(u.get("x"), (int, float)) and isinstance(u.get("y"), (int, float)) for u in all_u)
