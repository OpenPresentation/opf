// The small drawings of a catalog record: a theme as a slide, a color scheme as swatches, a layout as its regions, a font scheme's own face.
// Shared by the Design menu and the library browser; the styles are in src/styles/design-menu.css. Internal: not a package entry.
import { el } from "./export-dom.js";

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const HEX = /^#[0-9a-f]{3,8}$/i;
/** The id a scheme reference names, written as a string or as an object with overrides. */
export const recordId = (reference) => (isObject(reference) ? reference.id : reference);
export const cssColor = (value) => (typeof value === "string" && HEX.test(value) ? value : undefined);
export const paint = (node, color) => {
  if (color) node.style.backgroundColor = color;
  return node;
};

// A font scheme's sample and name ask for its own heading face: the browser draws it where this computer has it or the editor loaded it,
// and the UI font otherwise. The menu loads no font file.
export const faceOf = (family) => `"${family.replace(/["\\]/g, "")}", var(--opf-ui-font)`;

// A small slide in the theme's own colors: its background, a title bar, two lines of text and an accent.
export function themeThumb(doc, record, scheme = {}) {
  const slot = Object.hasOwn(scheme, record.background) ? record.background : "light1";
  const dark = /^dark/.test(slot);
  const ink = cssColor(scheme[dark ? "light1" : "dark1"]);
  const line = () => paint(el(doc, "span", { class: "opf-design-menu-thumb-line" }), ink);
  return paint(el(doc, "span", { class: "opf-design-menu-thumb", "aria-hidden": "true" },
    paint(el(doc, "span", { class: "opf-design-menu-thumb-title" }), ink), line(), line(),
    paint(el(doc, "span", { class: "opf-design-menu-thumb-accent" }), cssColor(scheme.accent1))), cssColor(scheme[slot]));
}

// A schematic of a layout from its record: the title as a bar (above the regions, or in its own part of a row where the record anchors it),
// each region as a block, nested regions in their own direction, sized by the record. What a region holds shapes its block: a picture, chart, table or diagram fills it in the accent, metrics are three accent
// tiles, a group of cards three tiles, a list or text three lines, a supporting region is quiet.
export function layoutThumb(doc, record) {
  const block = (region) => {
    if (region.name === "title") return grow(region, el(doc, "span", { class: "opf-design-menu-thumb-side", "data-anchor": region.anchor?.y }, el(doc, "span", { class: "opf-design-menu-thumb-title" })));
    if (Array.isArray(region.regions)) return grow(region, el(doc, "span", { class: "opf-design-menu-thumb-row", "data-direction": region.direction === "column" ? "column" : "row" }, ...region.regions.filter(isObject).map(block)));
    const accepts = Array.isArray(region.accepts) ? region.accepts : [];
    const first = accepts[0];
    const shape = region.role === "media" || ["image", "video", "chart", "table", "diagram", "code", "timeline"].includes(first) ? "fill"
      : first === "metric" ? "metrics" : accepts.includes("group") && (accepts.includes("metric") || accepts.includes("image")) ? "tiles"
      : first === "list" || first === "text" || first === "quote" ? "lines" : "fill";
    const parts = shape === "metrics" || shape === "tiles" || shape === "lines" ? [0, 1, 2].map(() => el(doc, "span", { class: "opf-design-menu-thumb-part" })) : [];
    return grow(region, el(doc, "span", { class: "opf-design-menu-thumb-block", "data-shape": shape, "data-tone": shape === "fill" && first !== "text" ? "accent" : region.role === "supporting" ? "quiet" : "plain" }, ...parts));
  };
  // A style property, not a style attribute, which a strict content security policy blocks.
  const grow = (region, node) => {
    const share = typeof region.size === "number" && region.size > 0 ? region.size : region.size === "auto" || region.role === "supporting" ? 0.5 : undefined;
    if (share) node.style.flexGrow = String(share);
    return node;
  };
  const regions = (Array.isArray(record.regions) ? record.regions : []).filter(isObject);
  const row = record.direction === "row";
  const title = row ? undefined : regions.find((region) => region.name === "title");
  const rest = regions.filter((region) => region !== title);
  return el(doc, "span", { class: "opf-design-menu-thumb", "aria-hidden": "true", "data-section": "layout" },
    title ? el(doc, "span", { class: "opf-design-menu-thumb-title", "data-alone": rest.length ? undefined : "true" }) : null,
    rest.length ? el(doc, "span", { class: "opf-design-menu-thumb-row", "data-direction": row ? "row" : "column", "data-mirror": record.design?.mirror === true }, ...rest.map(block)) : null);
}

// Four accents joined in one chip; empty when the scheme names none.
export function swatches(doc, record) {
  const strip = el(doc, "span", { class: "opf-design-menu-swatches", "aria-hidden": "true" });
  for (const slot of ["accent1", "accent2", "accent3", "accent4"]) if (cssColor(record[slot])) strip.append(paint(el(doc, "span", { class: "opf-design-menu-swatch" }), record[slot]));
  return strip;
}
