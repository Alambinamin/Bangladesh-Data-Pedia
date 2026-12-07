// Global "/" or Ctrl+K search across 64 districts, 8 divisions, 544 upazilas/thanas, resources, military, and landmarks (EN + বাংলা).
import { locDiv, locName, t } from "../i18n";
import type { City, InfraItem, MilitaryItem, ResourcesFile, StateDiv, UpazilaMap, UpazilaRecord, WonderItem } from "../types";

export type SearchSelection =
  | { type: "division"; item: StateDiv }
  | { type: "city"; item: City }
  | { type: "upazila"; distName: string; upazila: UpazilaRecord; city?: City }
  | { type: "point"; x: number; y: number; label: string; sub: string };

interface SearchEntry {
  kind: string;
  label: string;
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

export function initSearch({ cities, states, upazilas, resources, infra, wonders, military, onSelect }: SearchOptions) {
  const input = document.getElementById("search-input") as HTMLInputElement;
  const listEl = document.getElementById("search-results")!;
  let matches: SearchEntry[] = [];
  let activeIdx = -1;
  let index: SearchEntry[] = [];

  function rebuildIndex(): void {
    index = [];
    for (const s of states || []) {
      index.push({
        kind: t("tagDivision"),
        label: locName(s),
        searchTxt: `${s.name} ${s.nameBn || ""} ${s.capital}`.toLowerCase(),
        sub: `${s.districtsCount} ${t("districtsLabel")} · ${(s.pop / 1e6).toFixed(1)}M`,
        data: { type: "division", item: s },
      });
    }
    const cityByName = new Map((cities || []).map((c) => [c.name, c]));
    for (const c of cities || []) {
      index.push({
        kind: t("tagDistrict"),
        label: locName(c),
        searchTxt: `${c.name} ${c.nameBn || ""} ${c.division} ${c.divisionBn || ""}`.toLowerCase(),
        sub: `${locDiv(c)} · ${(c.pop / 1e6).toFixed(2)}M`,
        data: { type: "city", item: c },
      });
    }
    for (const [dName, uList] of Object.entries(upazilas || {})) {
      const distObj = cityByName.get(dName);
      const dispDist = distObj ? locName(distObj) : dName;
      for (const u of uList) {
        index.push({
          kind: t("tagUpazila"),
          label: locName(u),
          searchTxt: `${u.name} ${u.nameBn || ""} ${dName} ${distObj?.nameBn || ""}`.toLowerCase(),
          sub: `${dispDist} · ${u.pop.toLocaleString()}`,
          data: { type: "upazila", distName: dName, upazila: u, city: distObj },
        });
      }
    }
    for (const r of resources?.items || []) {
      index.push({
        kind: t("tagEnergy"),
        label: r.name,
        searchTxt: `${r.name} ${r.detail || ""}`.toLowerCase(),
        sub: r.detail,
        data: { type: "point", x: r.x, y: r.y, label: r.name, sub: r.detail },
      });
    }
    for (const inf of infra || []) {
      index.push({
        kind: inf.kind.toUpperCase(),
        label: inf.name,
        searchTxt: `${inf.name} ${inf.note || ""} ${inf.kind}`.toLowerCase(),
        sub: inf.note,
        data: { type: "point", x: inf.x, y: inf.y, label: inf.name, sub: inf.note },
      });
    }
    for (const m of military || []) {
      index.push({
        kind: t("tagMilitary"),
        label: m.name,
        searchTxt: `${m.name} ${m.role || ""} ${m.note || ""}`.toLowerCase(),
        sub: `${m.role} · ${m.note}`,
        data: { type: "point", x: m.x, y: m.y, label: m.name, sub: m.note },
      });
    }
    for (const wn of wonders || []) {
      index.push({
        kind: t("tagWonder"),
        label: wn.name,
        searchTxt: `${wn.name} ${wn.note || ""}`.toLowerCase(),
        sub: wn.note,
        data: { type: "point", x: wn.x, y: wn.y, label: wn.name, sub: wn.note },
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
    const q = input.value.trim().toLowerCase();
    if (!q) { matches = []; render(); return; }
    const prefix: SearchEntry[] = [];
    const contains: SearchEntry[] = [];
    for (const it of index) {
      if (it.label.toLowerCase().startsWith(q) || it.searchTxt.startsWith(q)) prefix.push(it);
      else if (it.searchTxt.includes(q)) contains.push(it);
      if (prefix.length >= 14) break;
    }
    matches = prefix.concat(contains).slice(0, 14);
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
