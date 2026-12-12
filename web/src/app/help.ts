// Keyboard and mouse help modal (EN + বাংলা).
import { t } from "../i18n";

export function initHelp() {
  const btn = document.getElementById("btn-help")!;
  const modal = document.getElementById("help")!;
  const card = modal.querySelector<HTMLElement>(".help-card")!;

  function render(): void {
    card.innerHTML = `
      <button class="close icon-btn" data-close aria-label="Close help">✕</button>
      <h2 id="help-title" style="font-family:var(--serif);color:var(--gold-bright);margin-top:0;">${t("helpTitle")}</h2>
      <div class="help-grid">
        <div><kbd>Drag</kbd> / <kbd>2-Finger</kbd></div><div>${t("helpDrag")}</div>
        <div><kbd>Pinch</kbd> / <kbd>Wheel</kbd> / <kbd>+ -</kbd></div><div>${t("helpZoom")}</div>
        <div><kbd>Click</kbd></div><div>${t("helpClick")}</div>
        <div><kbd>/</kbd> or <kbd>Ctrl+K</kbd></div><div>${t("helpSearch")}</div>
        <div><kbd>A</kbd></div><div>${t("helpAdvisors")}</div>
        <div><kbd>D</kbd></div><div>${t("helpRuler")}</div>
        <div><kbd>1</kbd>–<kbd>6</kbd> / <kbd>0</kbd></div><div>${t("helpLenses")}</div>
        <div><kbd>R</kbd></div><div>${t("helpRes")}</div>
        <div><kbd>I</kbd></div><div>${t("helpLayers")}</div>
        <div><kbd>M</kbd></div><div>${t("helpMap")}</div>
        <div><kbd>H</kbd></div><div>${t("helpHome")}</div>
        <div><kbd>?</kbd></div><div>${t("helpToggle")}</div>
        <div><kbd>Esc</kbd></div><div>${t("helpEsc")}</div>
      </div>
    `;
    card.querySelector("[data-close]")?.addEventListener("click", close);
  }

  function open(): void { render(); modal.hidden = false; }
  function close(): void { modal.hidden = true; }

  render();
  btn.addEventListener("click", open);
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });

  return { open, close, refresh: render, isOpen: () => !modal.hidden };
}
