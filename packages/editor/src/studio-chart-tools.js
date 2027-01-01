import { chartDrawPlan, resolveChartData } from "@openpresentation/opf";
import { CHART_REFERENCE_TYPES } from "@openpresentation/opf/composition";
import { createChartOptionsPanel } from "./chart-options-panel.js";
import { createChartBandsPanel } from "./chart-bands-panel.js";
import { createDataGrid } from "./data-grid.js";
import { compatibleChartTypes, switchDimension } from "./switches.js";

// Offer a switch only when the engine can draw the chosen type with these
// columns. Examples remain available for types that need different data.
const choicesBySnapshot = new WeakMap();
function chartChoices(deck, value, options) {
  // The session shares a frozen snapshot across source, sync and focus events.
  const cached = choicesBySnapshot.get(deck);
  if (cached?.path === options.path) return cached.choices;
  const choices = compatibleChartTypes(deck, options).filter(({ id, current }) => {
    if (current) return true;
    if (value.referenceLines?.length && (!CHART_REFERENCE_TYPES.has(id) || id.startsWith("100pct") !== String(value.type).startsWith("100pct") ||
        (id !== "combo" && value.referenceLines.some(line => line.axis === "secondary")))) return false;
    const candidate = { ...value, type: id };
    const resolved = resolveChartData(candidate, deck);
    if (!resolved.ok || resolved.diagnostics.some(d => d.severity === "error" || d.code === "chart-mapping-adapted")) return false;
    if (id === "bubble" && (!resolved.size || resolved.size.values.some(n => n == null || n <= 0))) return false;
    const plan = chartDrawPlan(candidate, resolved, { language: deck.language });
    return !plan.fallback && !plan.dropped.length;
  }).map(item => item.id);
  if (Object.isFrozen(deck)) choicesBySnapshot.set(deck, { path: options.path, choices });
  return choices;
}

export function chartTypeControl({ value, path }, editor, select) {
  const options = { path: path.slice(0, -".chart".length), slideIndex: Number(path.split(".")[1]) };
  const choices = chartChoices(editor.getDocument(), value, options);
  if (choices.length > 1) select("Chart type", choices, value.type, type =>
    switchDimension(editor.session, "charts", type, options));
}

let nextId = 0;

// Keep the mounted panel outside the toolbar. Session patches rebuild the
// toolbar, while the grid owns its active cell and keyboard selection.
export function createStudioTools(host, editor, onStatus) {
  const doc = host.ownerDocument;
  const area = doc.createElement("section");
  area.id = "opf-object-tools-" + ++nextId;
  area.className = "opf-ui opf-object-tools";
  area.hidden = true;
  const close = doc.createElement("button");
  close.type = "button";
  close.textContent = "Close";
  const body = doc.createElement("div");
  area.append(close, body);
  host.before(area);
  let path;
  let mode;
  let panels = [];
  let triggers = new Map();
  const options = { editor: editor.session, getSelectedPath: () => path, onStatus };
  function show(next) {
    for (const panel of panels) panel.destroy();
    panels = [];
    body.replaceChildren();
    mode = next;
    area.hidden = !mode;
    for (const [key, trigger] of triggers) trigger.setAttribute("aria-expanded", String(key === mode));
    if (!mode) return;
    area.setAttribute("aria-label", mode);
    if (mode === "Edit data") {
      panels.push(createDataGrid(body, { ...options, maxHeight: "min(32vh, 280px)" }));
      panels[0].focus();
    } else {
      panels.push(createChartOptionsPanel(body, options), createChartBandsPanel(body, options));
      close.focus({ preventScroll: true });
    }
  }
  close.onclick = () => {
    const trigger = triggers.get(mode);
    show();
    trigger?.focus();
  };
  area.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      close.click();
    }
  });
  return {
    update(target, makeButton) {
      triggers = new Map();
      if (!target) { path = undefined; show(); return; }
      for (const name of ["Edit data", ...(target.path.endsWith(".chart") ? ["Format chart"] : [])]) {
        const trigger = makeButton(name, () => show(mode === name ? undefined : name));
        trigger.setAttribute("aria-controls", area.id);
        trigger.setAttribute("aria-expanded", String(mode === name));
        triggers.set(name, trigger);
      }
      if (path !== target.path) {
        path = target.path;
        for (const panel of panels) panel.refresh();
      }
    },
    destroy() { show(); area.remove(); },
  };
}
