// Event emitter, URL hash state, and UI mode manager.
import type { AppBus, AppState, CameraView, Lang } from "../types";

export function createEmitter(): {
  on: (evt: string, fn: (data?: unknown) => void) => () => void;
  emit: (evt: string, data?: unknown) => void;
} {
  const listeners = new Map<string, Set<(data?: unknown) => void>>();
  return {
    on(evt, fn) {
      let set = listeners.get(evt);
      if (!set) { set = new Set(); listeners.set(evt, set); }
      set.add(fn);
      return () => { listeners.get(evt)?.delete(fn); };
    },
    emit(evt, data) {
      const set = listeners.get(evt);
      if (!set) return;
      for (const fn of set) {
        try { fn(data); } catch (e) { console.error(e); }
      }
    },
  };
}

export interface HashStateExtras {
  cyclones?: boolean;
  layers?: string | null;
  tab?: string | null;
  upa?: string | null;
  lang?: Lang;
}

export interface HashStateOptions {
  onApply?: (params: URLSearchParams) => void;
  getExtras?: () => HashStateExtras;
}

export function createHashState(cam: CameraView, state: AppState, { onApply, getExtras }: HashStateOptions = {}) {
  let timer = 0;

  function serialize(): string {
    const p = new URLSearchParams();
    p.set("x", cam.x.toFixed(1));
    p.set("y", cam.y.toFixed(1));
    p.set("z", cam.scale.toFixed(2));
    if (state.lens) p.set("lens", state.lens.id);
    if (state.censusYear && state.censusYear !== 2022) p.set("yr", String(state.censusYear));
    if (state.floodLevelM > 0) p.set("fl", String(state.floodLevelM));
    if (!state.showResources) p.set("res", "0");
    if (state.selectedCity) {
      p.set("city", state.selectedCity.name);
      if (state.selectedUpazilaName) p.set("upa", state.selectedUpazilaName);
    } else if (state.selectedState != null) {
      p.set("div", String(state.selectedState));
    }
    if (state.ruler?.a && state.ruler?.b) {
      p.set("ra", `${state.ruler.a[0].toFixed(1)},${state.ruler.a[1].toFixed(1)}`);
      p.set("rb", `${state.ruler.b[0].toFixed(1)},${state.ruler.b[1].toFixed(1)}`);
    }
    const ex = getExtras?.() || {};
    if (ex.tab && ex.tab !== "overview" && state.selectedCity) p.set("tab", ex.tab);
    if (ex.layers != null) p.set("ly", ex.layers);
    else if (ex.cyclones) p.set("cy", "1");
    if (ex.lang === "bn") p.set("lang", "bn");
    return "#" + p.toString();
  }

  function schedule(): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const h = serialize();
      if (location.hash !== h) history.replaceState(null, "", h);
    }, 220);
  }

  function read(): URLSearchParams | null {
    const raw = location.hash.startsWith("#") ? location.hash.slice(1) : "";
    if (!raw) return null;
    return new URLSearchParams(raw);
  }

  function applyFromHash(): boolean {
    const p = read();
    if (!p) return false;
    onApply?.(p);
    return true;
  }

  return { serialize, schedule, read, applyFromHash };
}

export function createModes(app: AppBus) {
  let active: string | null = null;
  return {
    get current() { return active; },
    set(name: string | null) {
      if (active === name) return;
      active = name;
      app.emit("mode", name);
    },
    clear() { this.set(null); },
  };
}
