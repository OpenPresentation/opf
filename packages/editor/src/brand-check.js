// What in a deck strays from its brand: colors and fonts written by hand and slides with a look of their own, each with the edit that brings it back.
// The brand is the deck's theme with its colors and fonts, or the theme the host names. Nothing here draws: `./brand-panel` does, and a host can too.
import { resolveSlideContext } from "@openpresentation/opf";
import { formatPointer, readPointer, toIdPointer } from "@openpresentation/opf/patch";
import { catalogRecordLabel, mergeCatalogs } from "./catalogs.js";
import { blockName } from "./changes-text.js";
import { ACCENT_SLOTS, VARIANT_BACKGROUND_SLOTS } from "./color-slots.js";
import { commentTarget } from "./comments.js";

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/iu;
/** Where the schema takes a color. The same text anywhere else is only text. */
const COLOR_KEYS = new Set(["color", "colors", "background", "backgroundColor", "foregroundColor", "fill", "dark", "light", "mutedColor", "relatedColor"]);
/** Light and shade rather than brand color, and data of others. */
const SKIPPED = new Set(["shadow", "innerShadow", "glow", "overlay", "extensions"]);
const SCHEMES = { colorScheme: { kind: "color-scheme", word: "colors", records: "colorSchemes" }, fontScheme: { kind: "font-scheme", word: "fonts", records: "fontSchemes" } };
/** A color this near (CIE 1976) is the brand's color, a little off. */
const NEAR = 20;

const longHex = (hex) => (hex.length === 4 ? `#${[...hex.slice(1)].map((digit) => digit + digit).join("")}` : hex).toUpperCase();
const slotWords = (name) => name.charAt(0).toUpperCase() + name.slice(1).replace(/(\d)$/u, " $1");
function lab(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255).map((share) => (share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4));
  const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883].map((value) => (value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116));
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const distance = (a, b) => Math.hypot(...lab(a).map((value, at) => value - lab(b)[at]));

/** Every font family a font scheme names, for any script. */
function families(value, found = new Set()) {
  for (const [key, entry] of Object.entries(value ?? {})) {
    if (isObject(entry)) families(entry, found);
    else if (typeof entry === "string" && ["heading", "body", "accent", "code"].includes(key)) found.add(entry.trim().toLowerCase());
  }
  return found;
}
const referenceOf = (value) => (typeof value === "string" ? value : value?.id);

function resolveBrand(presentation, { catalogs, theme }) {
  const design = presentation.design ?? {}, own = theme === undefined;
  // Beside the reference, what the deck changed in its scheme is a change to the brand; a scheme without a reference is the deck's own.
  const scheme = (value) => (own ? referenceOf(value) ?? value : undefined);
  const probe = { ...presentation, design: { theme: theme ?? design.theme, colorScheme: scheme(design.colorScheme), fontScheme: scheme(design.fontScheme) }, slides: [{ title: "Brand" }] };
  for (const key of Object.keys(probe.design)) if (probe.design[key] === undefined) delete probe.design[key];
  const { resolved } = resolveSlideContext(probe, 0, { catalogs });
  const colors = new Map();
  for (const name of [...ACCENT_SLOTS, ...VARIANT_BACKGROUND_SLOTS]) if (HEX.test(resolved.colorScheme?.[name] ?? "")) colors.set(name, longHex(resolved.colorScheme[name]));
  const meanings = new Map(["positive", "negative", "neutral", "highlight", "related", "muted"].filter((name) => HEX.test(resolved.colorScheme?.[name] ?? "")).map((name) => [longHex(resolved.colorScheme[name]), name]));
  return { ...resolved, colors, meanings, fonts: families(resolved.fontScheme) };
}

/**
 * `{ brand: { name, colors, fonts }, findings }`. A finding is `{ id, kind, path, slide?, slideIndex?, label, before, after?, color?, near, patch? }`:
 * `kind` is `color`, `font`, `theme`, `color-scheme` or `font-scheme`; `path` the JSON Pointer of the value; `after` what the fix makes of it and `patch`
 * the fix, for the deck as it is now. `near` is true for a color whose fix can hardly be seen. `theme` (a reference) names another brand than the deck's own.
 */
export function checkBrand(presentation, options = {}) {
  const catalogs = mergeCatalogs(options.catalogs), brand = resolveBrand(presentation, { catalogs, theme: options.theme }), findings = [];
  const design = presentation.design ?? {}, slides = Array.isArray(presentation.slides) ? presentation.slides : [];
  const add = (tokens, finding) => {
    const path = formatPointer(tokens), slideIndex = tokens[0] === "slides" ? Number(tokens[1]) : undefined;
    findings.push({ id: `${finding.kind}:${toIdPointer(presentation, path)}`, path, ...(slideIndex === undefined ? {} : { slideIndex, slide: slides[slideIndex].id }), near: true, ...finding });
  };
  /** What a value is on, in words: `Chart`, `Text "Every region is up"`, or the slide's title. */
  const place = (tokens) => {
    if (tokens[0] !== "slides") return "Deck design";
    const target = commentTarget(presentation, formatPointer(tokens));
    if (target.split("/").length > 3) return blockName(readPointer(presentation, target).value);
    return { title: "Title", subtitle: "Subtitle", tag: "Tag" }[tokens[2]] ?? "Slide";
  };

  function color(value, tokens) {
    const hex = longHex(value), solid = hex.slice(0, 7), label = `${place(tokens)}: color`;
    let name, away = 0;
    for (const [slot, other] of [...brand.colors, ...[...brand.meanings].map(([hex, slot]) => [slot, hex])]) { const far = distance(solid, other); if (!name || far < away) { name = slot; away = far; } }
    // A color name holds no transparency, so such a color is only reported, and only when it is no brand color.
    if (hex.length === 9) { if (away) add(tokens, { kind: "color", label, before: hex, color: hex, near: false }); return; }
    add(tokens, { kind: "color", label, before: hex, color: hex, ...(name ? { after: away ? slotWords(name) : `${slotWords(name)}, the same color`, afterColor: brand.colors.get(name) ?? [...brand.meanings].find(([, slot]) => slot === name)[0], near: away <= NEAR, patch: [{ op: "replace", path: formatPointer(tokens), value: name }] } : { near: false }) });
  }
  function walk(value, tokens, key) {
    if (typeof value === "string") { if (COLOR_KEYS.has(key) && HEX.test(value)) color(value, tokens); return; }
    if (value === null || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach((entry, index) => walk(entry, [...tokens, String(index)], key)); return; }
    for (const [name, entry] of Object.entries(value)) {
      if (SKIPPED.has(name)) continue;
      const at = [...tokens, name];
      if (name === "fontFamily" && typeof entry === "string") {
        if (!brand.fonts.has(entry.trim().toLowerCase())) add(at, { kind: "font", label: `${place(tokens)}: font`, before: entry, after: "The brand's font", near: false, patch: [{ op: "remove", path: formatPointer(at) }] });
      } else if (name === "design" && tokens.length === 2) walk(Object.fromEntries(Object.entries(entry ?? {}).filter(([part]) => part !== "theme" && !Object.hasOwn(SCHEMES, part))), at, name);
      else walk(entry, at, name);
    }
  }
  /** A theme or scheme a slide, or the deck beside a named brand, chose for itself. */
  function choice(from, tokens, key, usual) {
    const value = from?.[key], reference = referenceOf(value);
    if (value === undefined || value === null) return;
    const at = [...tokens, key], kind = key === "theme" ? "theme" : SCHEMES[key].kind, word = key === "theme" ? "theme" : SCHEMES[key].word, who = tokens[0] === "slides" ? "Slide" : "Deck design";
    if (isObject(value) && reference !== undefined && reference === usual) { changed(value, at, key, who); return; }
    if (reference !== undefined && reference === usual) return;
    const alone = Object.keys(from).length === 1 && tokens.at(-1) === "design";
    add(at, { kind, label: `${who}: ${word}`, before: reference ?? "Its own", after: `The brand's ${word}`, near: false, patch: [{ op: "remove", path: formatPointer(alone ? tokens : at) }] });
  }
  /** Single colors or fonts changed beside the reference to the brand's scheme. */
  function changed(value, at, key, who) {
    for (const [name, entry] of Object.entries(value)) {
      if (name === "id" || typeof entry !== "string") continue;
      const usual = brand[key]?.[name], same = key === "colorScheme" && HEX.test(entry) && HEX.test(usual ?? "") ? longHex(entry) === longHex(usual) : entry === usual;
      if (same) continue;
      const isColor = HEX.test(entry);
      add([...at, name], { kind: SCHEMES[key].kind, label: `${who}: ${slotWords(name).toLowerCase()}${key === "fontScheme" ? " font" : ""}`, before: entry, ...(isColor ? { color: longHex(entry) } : {}), after: usual ?? "The brand's", ...(HEX.test(usual ?? "") ? { afterColor: longHex(usual) } : {}), near: false, patch: [{ op: "remove", path: formatPointer([...at, name]) }] });
    }
  }

  const theme = options.theme ?? referenceOf(design.theme), usual = { theme };
  for (const key of Object.keys(SCHEMES)) usual[key] = options.theme === undefined ? referenceOf(design[key]) ?? referenceOf(brand.theme?.[key]) : referenceOf(brand.theme?.[key]);
  if (options.theme !== undefined) choice(design, ["design"], "theme", theme);
  for (const key of Object.keys(SCHEMES)) {
    if (options.theme !== undefined) choice(design, ["design"], key, usual[key]);
    else if (isObject(design[key]) && design[key].id !== undefined) changed(design[key], ["design", key], key, "Deck design");
  }
  walk(Object.fromEntries(Object.entries(design).filter(([key]) => key !== "theme" && !Object.hasOwn(SCHEMES, key))), ["design"]);
  slides.forEach((slide, index) => {
    for (const key of ["theme", ...Object.keys(SCHEMES)]) choice(slide?.design, ["slides", String(index), "design"], key, usual[key]);
    walk(slide, ["slides", String(index)]);
  });
  // A deck that names another brand's theme gets this one written, since without any it would draw with the engine's default.
  if (options.theme !== undefined) {
    const found = findings.find((finding) => finding.path === "/design/theme");
    if (found) found.patch = [{ op: "replace", path: "/design/theme", value: theme }];
    else if (design.theme === undefined) findings.unshift({ id: "theme:/design/theme", kind: "theme", path: "/design/theme", label: "Deck design: theme", before: "None", after: "The brand's theme", near: false, patch: [presentation.design ? { op: "add", path: "/design/theme", value: theme } : { op: "add", path: "/design", value: { theme } }] });
  }
  return { brand: { name: catalogRecordLabel(brand.theme, theme ?? "default"), colors: Object.fromEntries(brand.colors), fonts: Object.fromEntries(["heading", "body", "accent", "code"].filter((role) => typeof brand.fontScheme?.[role] === "string").map((role) => [role, brand.fontScheme[role]])) }, findings };
}

/** Make the fixes of `findings` (of the deck as it is now) in one undo step. Returns how many were made. */
export function fixBrand(session, findings) {
  const fixes = findings.filter(({ patch }) => patch);
  if (!fixes.length) return 0;
  session.transact((open) => {
    for (const { patch } of fixes) for (const operation of patch) {
      // Two fixes can empty the same design; what an earlier one took away needs no second edit.
      if (operation.op === "remove" && !readPointer(open.snapshot().presentation, operation.path).found) continue;
      open.applyPatch([operation]);
    }
  }, { source: "brand", label: fixes.length === 1 ? "Brought one thing back to the brand" : `Brought ${fixes.length} things back to the brand`, rejectInvalid: true });
  return fixes.length;
}
