// The look of what the canvas draws over a slide: the box around a text, its handles and the small buttons.
//
// One accent for all of it. It lies on the slide and not on the host's page, so it follows the slide and not the page's light or dark scheme:
// a target whose text is light lies on a dark color and takes the light accent. A host sets `--opf-canvas-accent` and
// `--opf-canvas-accent-on-dark` to change them.
export const ACCENT = "var(--opf-canvas-accent,#2563eb)";
/** The accent at a share of its strength, for fills. */
export const accentTint = (percent) => `color-mix(in srgb,${ACCENT} ${percent}%,transparent)`;
/** A resize or drag handle: a white square on the box's line. */
export const HANDLE_STYLE = `background:#fff;border:1.5px solid ${ACCENT};border-radius:2px;box-shadow:0 1px 2px #0f172a33`;
/** A small button that floats over the slide. */
export const CHIP_STYLE = "padding:6px 10px;background:#fff;color:#1f2937;border:1px solid #d9dde3;border-radius:6px;box-shadow:0 1px 3px #0f172a1f;font:500 12px/1.4 system-ui,sans-serif;cursor:pointer";

/** The accent of a target or its input: `data-opf-on-dark` switches it. */
export const LINE = `var(--opf-canvas-line,${ACCENT})`;
const LINE_ON_DARK = "var(--opf-canvas-accent-on-dark,#bfdbfe)";

/** Whether a text of this color (`#rrggbb` or `rgb(...)`) is light, so what is behind it is dark. */
export function isLightColor(color) {
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(color ?? "");
  const rgb = hex ? hex.slice(1).map((part) => parseInt(part, 16)) : /^rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)/.exec(color ?? "")?.slice(1).map(Number);
  if (!rgb) return false;
  const [r, g, b] = rgb.map((part) => (part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4;
}

const SELECTION = ".opf-canvas [data-canvas-target]";
// The selected box wins over the hover box.
const OWN = ".opf-canvas.opf-canvas.opf-canvas [data-canvas-target]";
export const canvasCss = [
  ".opf-canvas-preview>svg{display:block;width:100%;height:auto}",
  `.opf-canvas [data-opf-on-dark]{--opf-canvas-line:${LINE_ON_DARK}}`,
  `${SELECTION}{cursor:text}.opf-canvas [data-opf-trend-arrow]{cursor:pointer}`,
  `.opf-canvas .opf-inline-input::selection{background:color-mix(in srgb,${LINE} 26%,transparent);color:var(--opf-inline-selection-color,transparent)}`,
  `${SELECTION}:focus,.opf-canvas .opf-selection:focus{outline:none}`,
  // The hover box is for a pointer that hovers: a touch screen keeps :hover on the last element touched (a scroll that started on the
  // title), which would look like a selection nobody made. Only the innermost target shows it, never the list or table around it as well.
  `@media (hover:hover){${SELECTION}:hover:not(:has([data-canvas-target]:hover))>.opf-selection{stroke:${LINE};stroke-width:1;stroke-opacity:.55}}`,
  `${OWN}[data-canvas-selected]>.opf-selection,${OWN}[data-canvas-editing]>.opf-selection,${OWN}:focus-visible>.opf-selection,${OWN}>.opf-selection:focus-visible{stroke:${LINE};stroke-width:1.5;stroke-opacity:1}`,
  // An input that shows its own text draws the box itself.
  `${OWN}[data-canvas-own-text][data-canvas-editing]>.opf-selection{stroke:none}`,
  `.opf-canvas[data-readonly] a[href]{cursor:pointer}.opf-canvas[data-readonly] a[href]:focus-visible{outline:2px solid ${ACCENT};outline-offset:2px}.opf-canvas[data-readonly]:focus{outline:none}`,
  `.opf-canvas button:focus-visible,.opf-canvas textarea:focus-visible,.opf-canvas input:focus-visible{outline:2px solid ${ACCENT};outline-offset:2px}`,
].join("");
