// Global "/" or Ctrl+K search across 64 districts, 8 divisions, 544 upazilas/thanas, resources, military, and landmarks (EN + বাংলা).
import { locDiv, locName, t } from "../i18n";
import type { City, InfraItem, MilitaryItem, ResourcesFile, StateDiv, UpazilaMap, UpazilaRecord, WonderItem } from "../types";

export type PointLayerKind = "resources" | "infra" | "military" | "wonders";

export type SearchSelection =
  | { type: "division"; item: StateDiv }
  | { type: "city"; item: City }
  | { type: "upazila"; distName: string; upazila: UpazilaRecord; city?: City }
  | { type: "point"; x: number; y: number; label: string; sub: string; kind: string; layer: PointLayerKind };

// Common legacy English & phonetic spellings for Bangladesh districts/divisions
const NAME_ALIASES: Record<string, string[]> = {
  Chattogram: ["chittagong", "ctg", "chattagram"],
  Cumilla: ["comilla"],
  Bogura: ["bogra"],
  Jashore: ["jessore"],
  Barishal: ["barisal"],
  Chapainawabganj: ["nawabganj", "chapai nawabganj"],
  Brahmanbaria: ["brahamanbaria", "bbaria", "b baria"],
  Moulvibazar: ["maulvibazar", "moulvibajar"],
  Netrokona: ["netrakona"],
  Jhalokati: ["jhalakathi", "jhalokathi"],
  Khagrachhari: ["khagrachari"],
  "Cox's Bazar": ["coxs bazar", "coxsbazar", "cxb"],
  Sirajganj: ["serajganj"],
  Munshiganj: ["bikrampur"],
  Habiganj: ["hobiganj"],
  Shariatpur: ["shariotpur"],
  Joypurhat: ["jaipurhat"],
  Panchagarh: ["panchagar"],
  Narayanganj: ["nganj"],
};

function normSearch(s: string): string {
  return s.toLowerCase().replace(/['’.\-]/g, " ").replace(/\s+/g, " ").trim();
}

interface SearchEntry {
  kind: string;
  label: string;
  aliases?: string[];
  searchTxt: string;
  sub: string;
  data: SearchSelection;
}

export interface SearchOptions {
  cities: City[];
  states: StateDiv[];
  upazilas?: UpazilaMap | null;
  resources?: ResourcesFile | null;
  infra?: InfraItem[] | null;
  wonders?: WonderItem[] | null;
  military?: MilitaryItem[] | null;
  onSelect: (res: SearchSelection) => void;
}

export function initSearch(opts: SearchOptions) {
  const { onSelect } = opts;
  const input = document.getElementById("search-input") as HTMLInputElement;
  const listEl = document.getElementById("search-results")!;
  let matches: SearchEntry[] = [];
  let activeIdx = -1;
  let index: SearchEntry[] = [];

  function rebuildIndex(): void {
    const { cities, states, upazilas, resources, infra, wonders, military } = opts;
    index = [];
    for (const s of states || []) {
      const aliases = NAME_ALIASES[s.name] || [];
      index.push({
        kind: t("tagDivision"),
        label: locName(s),
        aliases,
        searchTxt: normSearch(`${s.name} ${s.nameBn || ""} ${s.capital} ${aliases.join(" ")}`),
        sub: `${s.districtsCount} ${t("districtsLabel")} · ${(s.pop / 1e6).toFixed(1)}M`,
        data: { type: "division", item: s },
      });
    }
    const cityByName = new Map((cities || []).map((c) => [c.name, c]));
    for (const c of cities || []) {
      const distAliases = NAME_ALIASES[c.name] || [];
      const divAliases = NAME_ALIASES[c.division] || [];
      index.push({
        kind: t("tagDistrict"),
        label: locName(c),
        aliases: distAliases,
        searchTxt: normSearch(`${c.name} ${c.nameBn || ""} ${c.division} ${c.divisionBn || ""} ${distAliases.join(" ")} ${divAliases.join(" ")}`),
        sub: `${locDiv(c)} · ${(c.pop / 1e6).toFixed(2)}M`,
        data: { type: "city", item: c },
      });
    }
    for (const [dName, uList] of Object.entries(upazilas || {})) {
      const distObj = cityByName.get(dName);
      const dispDist = distObj ? locName(distObj) : dName;
      const dAlias = (NAME_ALIASES[dName] || []).join(" ");
      for (const u of uList) {
        index.push({
          kind: t("tagUpazila"),
          label: locName(u),
          searchTxt: normSearch(`${u.name} ${u.nameBn || ""} ${dName} ${distObj?.nameBn || ""} ${dAlias}`),
          sub: `${dispDist} · ${u.pop.toLocaleString()}`,
          data: { type: "upazila", distName: dName, upazila: u, city: distObj },
        });
      }
    }
    for (const r of resources?.items || []) {
      index.push({
        kind: t("tagEnergy"),
        label: r.name,
        searchTxt: normSearch(`${r.name} ${r.detail || ""} ${r.district || ""}`),
        sub: r.detail,
        data: { type: "point", x: r.x, y: r.y, label: r.name, sub: r.detail, kind: t("tagEnergy"), layer: "resources" },
      });
    }
    for (const inf of infra || []) {
      index.push({
        kind: inf.kind.toUpperCase(),
        label: inf.name,
        searchTxt: normSearch(`${inf.name} ${inf.note || ""} ${inf.kind}`),
        sub: inf.note,
        data: { type: "point", x: inf.x, y: inf.y, label: inf.name, sub: inf.note, kind: inf.kind.toUpperCase(), layer: "infra" },
      });
    }
    for (const m of military || []) {
      index.push({
        kind: t("tagMilitary"),
        label: m.name,
        searchTxt: normSearch(`${m.name} ${m.role || ""} ${m.note || ""}`),
        sub: `${m.role} · ${m.note}`,
        data: { type: "point", x: m.x, y: m.y, label: m.name, sub: `${m.role} · ${m.note}`, kind: m.role, layer: "military" },
      });
    }
    for (const wn of wonders || []) {
      index.push({
        kind: t("tagWonder"),
        label: wn.name,
        searchTxt: normSearch(`${wn.name} ${wn.note || ""}`),
        sub: wn.note,
        data: { type: "point", x: wn.x, y: wn.y, label: wn.name, sub: wn.note, kind: t("tagWonder"), layer: "wonders" },
      });
    }
  }

  rebuildIndex();

  function close(): void {
    listEl.hidden = true;
    input.setAttribute("aria-expanded", "false");
    activeIdx = -1;
  }

  function render(): void {
    listEl.innerHTML = "";
    if (!matches.length) {
      close();
      return;
    }
    listEl.hidden = false;
    input.setAttribute("aria-expanded", "true");
    matches.forEach((m, idx) => {
      const btn = document.createElement("button");
      btn.className = "search-item" + (idx === activeIdx ? " active" : "");
      btn.setAttribute("role", "option");
      btn.innerHTML = `<span><strong>${m.label}</strong><br><span class="muted" style="font-size:11px">${m.sub}</span></span><span class="search-tag">${m.kind}</span>`;
      btn.addEventListener("click", () => {
        onSelect(m.data);
        input.value = "";
        close();
        input.blur();
      });
      listEl.appendChild(btn);
    });
  }

  input.addEventListener("input", () => {
    const q = normSearch(input.value);
    if (!q) { matches = []; render(); return; }
    const exact: SearchEntry[] = [];
    const prefix: SearchEntry[] = [];
    const wordPrefix: SearchEntry[] = [];
    const contains: SearchEntry[] = [];
    const spaceQ = " " + q;
    for (const it of index) {
      const lblNorm = normSearch(it.label);
      if (lblNorm === q || it.aliases?.includes(q)) exact.push(it);
      else if (lblNorm.startsWith(q) || it.aliases?.some((a) => a.startsWith(q)) || it.searchTxt.startsWith(q)) prefix.push(it);
      else if (it.searchTxt.includes(spaceQ)) wordPrefix.push(it);
      else if (it.searchTxt.includes(q)) contains.push(it);
      if (exact.length + prefix.length >= 14) break;
    }
    matches = exact.concat(prefix, wordPrefix, contains).slice(0, 14);
    activeIdx = matches.length ? 0 : -1;
    render();
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (matches.length) { activeIdx = (activeIdx + 1) % matches.length; render(); }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (matches.length) { activeIdx = (activeIdx - 1 + matches.length) % matches.length; render(); }
    } else if (e.key === "Enter" && activeIdx >= 0 && matches[activeIdx]) {
      e.preventDefault();
      onSelect(matches[activeIdx].data);
      input.value = "";
      close();
      input.blur();
    } else if (e.key === "Escape") {
      close();
      input.blur();
    }
  });

  document.addEventListener("click", (e) => {
    const target = e.target as Node | null;
    if (target && !listEl.contains(target) && target !== input) close();
  });

  return {
    focus() { input.focus(); input.select(); },
    close,
    refresh: rebuildIndex,
  };
}
