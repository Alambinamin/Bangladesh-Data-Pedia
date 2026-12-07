# BD-Pedia — Bangladesh Data-Pedia

An interactive, real-data *Civilization*-inspired strategy atlas of **Bangladesh** covering all **8 Divisions (ADM1)**, **64 Districts (ADM2)**, and **544 Upazilas / Thanas (ADM3)** on an equal-area hexagonal grid (`4.5 km` radius), with full **English & বাংলা** localization and **offline PWA** support.

**Developed By Nurul Alam Reaz**

- **Live Atlas (GitHub Pages):** https://alambinamin.github.io/Bangladesh-Data-Pedia/
- **Full User Guide & Data Glossary:** [GUIDE.md](./GUIDE.md)

---

## Key Features

- **19 Real-Data Map Lenses (7 Groups):** Population Density, Pop. Growth (2011–22), Working Age, Youth Share, Economic Output (GDP), Industry & RMG, Remittance Inflow, Unemployment, Poverty & Extreme Poverty (HIES 2022), Literacy (7+), Digital & Internet, Pucca Housing, Hospital Beds, Faith Diversity, Sentinel-2 Agricultural Land & Forest/Mangrove, SRTM Elevation, and Flood & Storm-Surge Exposure.
- **Animated Census Timeline (`1991 → 2001 → 2011 → 2022`):** Watch 31 years of BBS district population density & growth animate across the map, banners, and inspectors (`▶` / `⏸`).
- **Interactive Monsoon & Sea-Level Flood Simulator (`+0m → +10m`):** Drag the surge slider under `Flood & Surge Exposure` or `Elevation (DEM)` to flood low-lying SRTM delta hexes in real time with live affected **land %**, **estimated population (M)**, and **Sentinel-2 cropland %**.
- **Distance & Elevation Profile Ruler (`📏 Profile` / `D` / `Shift+Click`):** Measure straight-line equal-area distance (`km`), list ordered crossed districts (`EN` / `বাংলা`), and render an SVG terrain & Sentinel-2 land-cover cross-section.
- **5-Tab District Screen & Upazila Focus Card:** Inspect District medals, interactive Citizens pictographs, 1991–2022 census sparklines, Sentinel-2 land-cover mix, Location Quotients (`×LQ`), 10-sector employment, nearby plants/ports/forts, clickable **544 Upazilas/Thanas** with focused Upazila cards, and peer-matched district comparisons.
- **11-Minister Council of Advisors & Cartographer Explorer (`A`):** Energy, Treasury, Labor, Census, Science, Land, Military, Commerce, Culture, Delta, plus an interactive **Explorer** scatter plot with live **Pearson correlation ($r$)**, **OLS trendline**, and **UTF-8 CSV export (`↓ CSV`)**.
- **Strategic Map Layers (`I`) & 1600×900 PNG Export:** Power plants, gas fields, mines, Natural Earth highways & railways, seaports, land ports, EPZs, bridges, cantonments, UNESCO heritage wonders, trade corridors, NOAA IBTrACS cyclone tracks (2007–2024), and branded PNG snapshots.
- **Offline PWA & Full Bangla (`বাং / EN`) Localization:** Installable desktop/mobile web app powered by a Service Worker (`sw.js`) and compact `dense-v2` map payload (`414.7 KB`).

---

## Tech Stack

- **Frontend:** Strict **TypeScript** (`web/src/**/*.ts`) + **Vite 6** + custom HTML5 **Canvas 2D** engine (offscreen static tile cache, batched `Path2D`, cursor-anchored damped zoom) + **Offline PWA**.
- **Data Pipeline:** Python 3.11+ (`shapely`, `pyproj`, `numpy`, `Pillow`) via `uv`, compiling BBS 1991–2022 Census, HIES 2022, LFS, HDX COD-PS, World Bank, WRI GPPD, Copernicus/SRTM DEM, Sentinel-2 10m Land Cover, Natural Earth 10m, and NOAA IBTrACS into compact static JSON (`web/data/`).
- **CI / CD:** GitHub Actions running `bdpedia check`, `pytest`, `tsc --noEmit`, `vite build`, Playwright E2E smoke tests, and automated **GitHub Pages** deployment of `dist/`.

---

## Local Development

```bash
# 1. Install frontend dependencies & start hot-reload dev server
npm install
npm run dev

# 2. Typecheck & build production bundle into dist/
npm run build

# 3. Rebuild datasets or run Python data-integrity checks
uv sync --extra dev
uv run bdpedia check
uv run pytest -q
uv run bdpedia serve
```
