# `BD-Pedia` User Guide — Reading the Map, Abbreviations & Measuring Bars

This guide explains every short form, number format, measuring bar, map symbol, and data term used in **BD-Pedia** (`Bangladesh Data-Pedia`, `http://127.0.0.1:8765/`).

---

## 1. Number Short Forms

| Short Form | Meaning | Example in `BD-Pedia` |
|---|---|---|
| `k` | Thousand (`1,000`) | `898k` = ~898,000 people |
| `M` | Million (`1,000,000`) | `14.7M` = 14.7 million; `31.8M` = 31.8 million workers |
| `B` | Billion (`1,000,000,000`) | `$456.3B` = 456.3 billion US dollars |
| `T` | Trillion (`1,000,000,000,000`) | `$1.00T` (used if totals reach trillions) |
| `/ km²` | Per square kilometer | `10,065 / km²` = ~10,065 people living in each sq km |
| `$M / km²` | Millions of USD per square km | Economic output density on the GDP lens |
| `m` | Meters above sea level | `Elev 19 m` (from satellite DEM elevation) |
| `MW` | Megawatts (electrical power capacity) | `2,400 MW` = Rooppur Nuclear Power Plant capacity |

---

## 2. Topbar Yield Chips (What the 5 Icons Measure)

Inspired by *Civilization* / `usaciv`, the 5 topbar chips translate real Bangladesh economic and workforce statistics into strategy-game yields:

| Icon & Label | What It Actually Measures | Real-World Basis |
|---|---|---|
| `🌾` **Food** (`31.8M`) | **Agricultural workforce** (farming, forestry, fishing) — *not* crop tonnage | World Bank / ILO agriculture employment share (`~44.3%`) across districts |
| `⚙️` **Production** (`12.9M`) | **Industrial & factory workforce** (RMG/garments, manufacturing, construction, mining) | World Bank / ILO industry share (`~18.0%`) weighted by EPZs & industrial hubs |
| `💰` **Gold** (`$456.3B`) | **Estimated Annual GDP** in current US dollars | World Bank 2025 Bangladesh GDP distributed by regional workforce & productivity |
| `🔬` **Science** (`7.6M`) | **Knowledge & tech workforce** (IT, engineering, universities, R&D, professional services) | Calibrated to services share, literacy, and university/tech hubs |
| `🎭` **Culture** (`2.2M`) | **Arts, heritage, tourism & media workforce** | Calibrated to cultural/heritage/eco-tourism hubs (Dhaka, Cox's Bazar, Sylhet, Bagerhat, CHT) |

> **Tip:** Click any topbar yield chip (or **Stats ▾** on narrower screens) to open the **Yield Leaders** report showing the top 14 districts for that yield.

---

## 3. How to Read Measuring Bars & Legends

### A. District Panel Yield Bars (`#city-panel`)
When you click a district (like **Dhaka** or **Chattogram**), you see 5 horizontal colored progress bars:

- **Workforce Bars (`🌾 Food`, `⚙️ Production`, `🔬 Science`, `🎭 Culture`):**
  These 4 bars share **one relative scale per district**: the district's largest workforce category fills **100%** of the bar width, and the other 3 bars scale proportionally to it.
  - *Example:* In **Gazipur** or **Narayanganj**, `⚙️ Production` fills `100%` while `🌾 Food` is much shorter—showing an industrial economy. In **Naogaon** or **Sunamganj**, `🌾 Food` fills `100%`—showing an agricultural economy.
- **GDP Bar (`💰 Gold`):**
  Because GDP is measured in dollars (`$B`) rather than workers, its bar uses a **logarithmic scale** (`log10` from `$100M` up to multi-hundred-billion scale) so smaller rural economies (`~$1B–$3B`) and megacities like Dhaka (`$102.1B`) both stay readable on the bar.

### B. Division Panel Yield Bars
When you click a Division (e.g., **Chattogram Division**), the colored bars are shown as full-width summary rows alongside exact division totals. Click any district row underneath to inspect that district's internal yield ratios.

### C. Bottom Lens Color Legend Bar
When any data lens is active, a color gradient bar appears above the bottom dock with **3 reference stops** (`low` — `middle` — `high+`):

- **Logarithmic (`log`) Lenses** — used where values vary hugely between rural areas and Dhaka:
  - **Population Density** (`150` → `1800` → `18000+` people/km²)
  - **Economic Output (GDP)** (`0.5` → `6` → `120+` `$M/km²`)
  - **Elevation (DEM)** (`2` → `25` → `450+` m)
- **Linear Lenses (16 across 7 groups):**
  - **Working Age (15–64)** (`58%`–`74%`), **Youth Share (0–19)** (`30%`–`47%`), **Pop. Growth (2011–22)** (`0%`–`35%+`), **Literacy Rate (7+)** (`56%`–`88%`), **Digital & Internet** (`48%`–`88%`), **Poverty Rate** (`14%`–`27%`), **Extreme Poverty** (`2.5%`–`14.5%`), **Unemployment Rate** (`2.0%`–`6.0%`), **Remittance Inflow** (`$80`–`$460`/cap), **Industry & RMG** (`5`–`90`), **Brick / Pucca Housing** (`25%`–`82%`), **Hospital Beds / 10k** (`5`–`22`), **Faith Diversity** (`2%`–`65%`), **Agricultural Land** (`15%`–`85%`, Sentinel-2), **Forest & Mangrove** (`4%`–`88%`, Sentinel-2), **Flood & Surge Exposure** (`10`–`90`).

---

## 4. City Banners & District Stat Short Forms

### Map Banner Badges
- **`★ Dhaka` (Red dot + Star):** National Capital.
- **`◆ Chattogram` (Gold dot + Diamond):** Divisional Capital (8 total: Dhaka, Chattogram, Rajshahi, Khulna, Barishal, Sylhet, Rangpur, Mymensingh).
- **`Dinajpur` (Cream dot):** District (Zila) headquarters.
- **Number pill on banner:** `14.7M` = 2022 Census population; zooming in reveals `· $102.1B` (estimated annual GDP).

### District Panel Fields
| Term / Short Form | Meaning |
|---|---|
| `Rank #X of 64 Districts` | Population rank among Bangladesh's 64 districts (`#1` Dhaka to `#64` Bandarban) |
| `Population (2022)` | Enumerated district population from the BBS 2022 Census |
| `Density` | People per `km²` (`Population ÷ Area`) |
| `Literacy (7+)` | % of residents aged **7 years and older** who can read and write (anchored to BBS 2022 divisional rates + urban adjustment) |
| `Working Age (15–64)` | % of district population aged **15–64** (core labor-force age group, exact HDX/BBS 2022 brackets) |
| `Youth (0–19)` | % of district population aged **0–19** (exact HDX/BBS 2022 brackets) |
| `Est.` | Year the district was established (`1666` Chattogram, `1772` Dhaka, `1984` sub-division upgrades) |
| `Upazilas` | Number of sub-districts (`upazilas`) in the district |
| `Parliament Seats` | Number of National Parliament (`Jatiya Sangsad`) constituencies |
| `Div. Poverty (HIES 2022): X% upper / Y% ext` | **Upper Poverty Line** (overall poverty headcount %) and **Lower Poverty Line** (`ext` = extreme poverty headcount %) for that Division |

### Specialization Tags
- **`RMG`:** Ready-Made Garments
- **`Industrial / RMG`:** Major manufacturing, textile, or EPZ concentration
- **`Campus & Tech`:** Major university, research, and IT/services center
- **`Seaport`:** Maritime port or deep-sea port district
- **`Gas Basin`:** Major natural gas field region
- **`Granary`:** High agricultural / rice-producing belt
- **`Heritage & Eco`:** UNESCO sites, mangroves, hills, haors, or coastal tourism
- **`Agri & Trade`:** Mixed rural agriculture and regional commerce

---

## 5. Map Terrain, Borders & Resource Icons

### Hexes & Borders
- **Hexagon size:** Each hex has a radius of `4.5 km` (`~52.6 km²`).
- **Bright gold outer border:** International boundary of Bangladesh (neighboring India & Myanmar appear dimmed).
- **Colored territory bands + solid lines:** The **8 Divisions**.
- **Faint dashed lines (zoom >= 1.1×):** The **64 Districts (ADM2)**.
- **Subtle inner borders (zoom >= 1.85×):** All **544 Upazilas (ADM3)** — hovering shows the Upazila name + real **Sentinel-2 10m** crop/forest/built percentages, and clicking highlights the Upazila perimeter!
- **Glowing cyan-blue edges:** Bay of Bengal coastline.
- **Blue lines:** 13 major rivers (Padma, Jamuna, Meghna, Old Brahmaputra, Teesta, Surma, Kushiyara, Karnaphuli, Gorai-Madhumati, Rupsha-Pasur, Arial Khan, Buriganga-Shitalakshya, Sangu).

### Terrain Mode Symbols (when `Terrain` lens is selected)
- **Green plain hexes:** Bengal Delta cropland / paddy.
- **Dark green hexes with tree dots:** Forests & mangroves (Sundarbans, Chittagong Hill Tracts, Madhupur).
- **Tan triangles:** Hills & mountain ridges (Chittagong Hill Tracts, Sylhet).
- **Light gold squares:** Dense urban centers.
- **Teal-blue hexes:** Wetlands, Sylhet Haor basin, and Kaptai Lake.

### Resources (`R` key) & Infrastructure (`I` key)
- **Power & Mineral Circles (`R`):**
  - `☢️` Nuclear Power (`VVER-1200` at Rooppur)
  - `💧` Hydroelectric Dam (Kaptai)
  - `🏭` Coal Power Plant
  - `🔥` Gas Power Plant (`CCPP` = Combined Cycle Power Plant; `ST` = Steam Turbine; `GT` = Gas Turbine)
  - `🛢️` `HFO` / Oil Plant (`HFO` = Heavy Fuel Oil)
  - `☀️` Solar Park
  - `⛽` Natural Gas Field
  - `⛏️` Coal or Hard Rock Mine
- **Infrastructure Squares & Wonders (`I`):**
  - `⚓` Seaport (Chattogram, Mongla, Payra, Matarbari)
  - `✈️` Airport (`DAC` Dhaka, `CGP` Chattogram, `ZYL` Sylhet, `CXB` Cox's Bazar, `JSR` Jashore, `RJH` Rajshahi, `SPD` Saidpur, `BZL` Barishal)
  - `🏗️` **EPZ** (Export Processing Zone managed by BEPZA)
  - `🌉` Mega-Bridge / Underwater Tunnel (Padma Bridge, Jamuna Bridge, Karnaphuli Tunnel)
  - **Dashed gold curves:** Major national economic & trade corridors
  - **Gold-ringed Wonder circles:** Sundarbans, Cox's Bazar Coast, Sixty Dome Mosque, Somapura Mahavihara (Paharpur), Lalbagh Fort, Tanguar Haor, Kaptai Lake

---

## 6. Dataset & Agency Abbreviations (Data Source)

| Abbreviation | Full Name | Role in `BD-Pedia` |
|---|---|---|
| **BBS** | Bangladesh Bureau of Statistics | Official 2022 Population & Housing Census and HIES 2022 |
| **HIES** | Household Income and Expenditure Survey | Divisional upper & extreme poverty headcount rates (2022) |
| **HDX / COD-PS** | Humanitarian Data Exchange / Common Operational Dataset | Subnational age-bracket population tables (`ADM1`, `ADM2`, `ADM3`) |
| **ADM1 / ADM2 / ADM3** | Administrative Levels 1, 2, 3 | Divisions (`8`), Districts/Zilas (`64`), Upazilas (`~500+`) |
| **WB / ILO** | World Bank / International Labour Organization | National GDP (`$456.3B`), employment sector shares, land & forest % |
| **WRI GPPD** | World Resources Institute Global Power Plant Database | Geolocated Bangladesh power plants & MW capacities |
| **BPDB** | Bangladesh Power Development Board | National power capacity & flagship mega-plants |
| **Petrobangla** | Bangladesh Oil, Gas and Mineral Corporation | Domestic gas fields & mining complexes |
| **BEPZA** | Bangladesh Export Processing Zones Authority | 8 Export Processing Zones (`EPZs`) |
| **DEM / SRTM** | Digital Elevation Model / Shuttle Radar Topography Mission | Real terrain elevation (`m`) for shading, relief, and flood exposure |

---

## 7. Quick Controls

| Input | Action |
|---|---|
| `Drag` | Pan the map |
| `Scroll` / `+` `-` | Zoom in and out |
| `Click` | Inspect any District banner, map hex, or Division |
| `/` or `Ctrl+K` | Search all 64 districts, 544 upazilas, 8 divisions, plants, ports, cantonments & wonders (EN + বাংলা) |
| `A` | Open or close Council of Advisors (11 ministers + Explorer) |
| `1`–`6` / `0` | Switch quick data lenses / return to `Terrain` |
| `R` | Show or hide power plants, gas fields & mines |
| `I` | Show or hide EPZs, seaports, airports, bridges, wonders & trade corridors |
| `D` / `Shift+Click` | Toggle Distance & Elevation Profile Ruler (`📏 Profile`) |
| `M` | Show or hide the minimap |
| `H` | Reset camera to full Bangladesh view |
| `?` / `Esc` | Open shortcuts help / close active panels & modals |

---

## 8. Enhanced Features (Data & UX)

- **Animated Census Timeline (`1991 → 2001 → 2011 → 2022`):** When **Population Density** is active, use the year pills or press **`▶`** / **`⏸`** in the legend to animate 31 years of BBS district population density and totals live on the map and banners.
- **Monsoon & Sea-Level Flood Simulator (`+0m → +10m`):** When **Flood & Surge Exposure** or **Elevation (DEM)** is active, drag the inline **`🌊 Surge / Flood`** slider (`+0m` to `+10m`) to submerge SRTM low-lying hexes in real time with live affected **land %**, **estimated population (M)**, and **Sentinel-2 cropland %** readouts.
- **Distance & Elevation Profile Ruler (`📏 Profile` / `D` / `Shift+Click`):** Click any two points across Bangladesh to measure exact equal-area distance (`km`), view ordered crossed districts (`EN` / `বাংলা`), and inspect an SVG terrain & Sentinel-2 land-cover cross-section.
- **Interactive Upazila Focus Card (ADM3):** Zoom in (`>= 1.85×`) to see faint inner borders across all **544 Upazilas/Thanas**; searching or clicking any Upazila highlights its perimeter and opens a focused Upazila card in **District Panel → Assets** with `% of district pop`, population, working-age/youth share, mean elevation, flood exposure, and a Sentinel-2 land-cover stacked bar.
- **Explorer Pearson Correlation ($r$), OLS Trendline & CSV Export:** In **Advisors → Explorer**, every scatter plot automatically calculates Pearson's **`r`** and draws a dashed OLS trendline across 64 Districts or 8 Divisions, with a **`↓ CSV`** button exporting all 10 metrics in UTF-8 CSV format.
- **District Comparison (`⇄ Compare`):** In the **Compare** tab of any District Panel, pick any of the **4 closest peer districts** or choose any district to compare demographics, MPI/poverty, remittances, unemployment, and all 5 yields.
- **Cyclone Tracks (2007–2024):** Toggle under **Layers** to overlay observed NOAA IBTrACS tracks of major Bay of Bengal cyclones (Sidr, Aila, Amphan, Mocha, Remal, etc.).
- **Council of Advisors (`Advisors` / `A`):** Opens the full **11-minister** cabinet (**Energy**, **Treasury**, **Labor**, **Census**, **Science**, **Land**, **Military**, **Commerce**, **Culture**, **Delta**, and **Explorer** Cartographer scatter/table tool) with MW generation mix, remittance inflows, unemployment & informal-employment analytics, 1991–2022 census charts, Sentinel-2 land cover shares, cantonments, ports/land ports, wonders/faith, and flood/cyclone risk. Clicking any row flies to that district or asset on the map.
- **Data Provenance Badges (`Data Source`):** Every indicator and dataset in **Data Source → 19 Map Lenses** and **Data Sources** displays a **`Direct Record`** (enumerated census/survey/SRTM/Sentinel-2) vs **`Calibrated Split`** methodology pill plus primary data caveats (HIES divisional poverty benchmarks, Bangladesh Bank clearinghouse vs migrant-origin remittances).
- **19 Map Lenses & Responsive Topbar (`Stats ▾`):** Includes **Population**, **5 Civ Yields**, and **Unemployment** clickable report chips in the topbar (auto-collapsing secondary yields into a **`Stats ▾`** dropdown on `701px–1240px` screens so nothing clips), plus **19 lenses** across **7 groups**.
- **5-Tab District Screen & On-Map City Plaques:** Clicking any district illuminates its boundary with schematic Civ **District Plaques** & per-hex resident counts on the map, and opens **Overview** (medals, Citizens pictographs, sparkline, age cohorts), **Land** (Sentinel-2 10m land cover mix, urban/housing/health), **Economy** (`×LQ`, 10-sector breakdown, unemployment, remittance), **Assets** (nearby plants, land ports, campuses, forts + clickable 544 Upazilas), and **Compare** (peer-matched districts).
- **Map Art Layers (`Layers` / `I`) & 1600×900 PNG Export:** Procedural city skylines, protected reserve & military range polygon hatching, Natural Earth highways & railroads with hover tooltips, cantonments, wonders, trade routes, cyclone tracks, and a branded **1600×900 PNG Snapshot** under **Share**.
- **Full Bangla Localization (`বাং / EN`):** Click **বাং** in the topbar to switch the entire interface—topbar, lenses, layers, District 5-tab panel, Citizens pictographs, all 11 Advisors + Explorer, Yield reports, Data Source modal, tooltips, and district/division/upazila names—live to Bangla.
- **Offline PWA & Installable Atlas:** Built with **Vite + strict TypeScript** and a compact `dense-v2` Bangladesh-only map payload (`~415 KB`, `-64%`), bundled with a `manifest.webmanifest` and Service Worker (`sw.js`) so BD-Pedia can be installed as a standalone desktop/mobile app and used **100% offline**.

---

## 9. Development, Data Build & Automated Quality Checks

| Command | Purpose |
|---|---|
| `npm run dev` | Start Vite hot-reload dev server (`http://127.0.0.1:8765/`) |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) across all 30 modules |
| `npm run build` | Typecheck and build content-hashed production bundle into `dist/` |
| `npm run preview` | Preview built `dist/` bundle locally |
| `uv run bdpedia build` | Rebuild all `web/data/*.json` (including `dense-v2` `world.json`) from raw datasets |
| `uv run bdpedia check` | Run data-integrity validator (`64` districts, `8` divisions, `544` upazilas, `19` lenses) |
| `uv run pytest -q` | Execute automated Python data-integrity test suite |
| `uv run bdpedia serve` | Serve built `dist/` (or `web/`) with no-cache headers on port `8765` |

