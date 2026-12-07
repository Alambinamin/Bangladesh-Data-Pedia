// Share popover: copy permalink or export branded 1600x900 PNG snapshot via snapshot.ts.
import { renderSnapshotDataUrl } from "../render/snapshot";
import { locLensLabel, t } from "../i18n";
import type { AppState, CameraView, PreparedWorld, StaticLayer } from "../types";

export interface ShareOptions {
  cam: CameraView;
  w: PreparedWorld;
  state: AppState;
  staticLayers: StaticLayer[];
  getUrl: () => string;
  showToast: (msg: string) => void;
  onOpen?: () => void;
}

export function initShare({ cam, w, state, staticLayers, getUrl, showToast, onOpen }: ShareOptions) {
  const btn = document.getElementById("btn-share")!;
  const pop = document.getElementById("share-pop")!;

  function render(): void {
    pop.innerHTML = `
      <div style="font-family:var(--serif);color:var(--gold-bright);font-weight:700;">${t("shareTitle")}</div>
      <button id="share-copy" class="btn">${t("shareCopy")}</button>
      <button id="share-png" class="btn">${t("sharePng")}</button>
    `;
    pop.querySelector("#share-copy")?.addEventListener("click", async () => {
      const url = getUrl();
      try {
        await navigator.clipboard.writeText(url);
        showToast(t("shareCopied"));
      } catch {
        showToast(t("shareUrlUpdated"));
      }
      toggle(false);
    });
    pop.querySelector("#share-png")?.addEventListener("click", () => {
      const dataUrl = renderSnapshotDataUrl(cam, w, state, staticLayers, locLensLabel(state.lens));
      const a = document.createElement("a");
      a.download = "bd-pedia-map.png";
      a.href = dataUrl;
      a.click();
      showToast(t("sharePngSaved"));
      toggle(false);
    });
  }

  function toggle(force?: boolean): void {
    const open = force !== undefined ? force : pop.hidden;
    if (open) onOpen?.();
    pop.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
  }

  render();

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    toggle();
  });

  document.addEventListener("click", (e) => {
    const target = e.target as Node | null;
    if (!pop.hidden && target && !pop.contains(target) && target !== btn) toggle(false);
  });

  return { close: () => toggle(false), open: () => toggle(true), refresh: render };
}
