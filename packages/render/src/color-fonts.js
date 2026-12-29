// Color fonts (FF-45). Noto Color Emoji ships COLRv1 and OT-SVG color glyphs with empty outlines in `glyf`. Browsers and resvg draw
// them in color, and fontkit shapes and measures the face, so the SVG names it. The package's monochrome stand-in (Noto Emoji) draws
// in the vector PDF, and in a PNG where the color face is not loaded.
import { BUNDLED_FONT_MANIFEST } from "./font-manifest.js";

/** Every color face of the manifest: its family, package-relative file, color format and the monochrome stand-in the raster path draws without it. */
export const COLOR_FONT_FACES = Object.freeze(BUNDLED_FONT_MANIFEST.packages.filter(pkg => pkg.color).flatMap(pkg => pkg.faces.map(face => Object.freeze({
  family: face.family, file: face.file, package: pkg.name, format: pkg.color.format, rasterFamily: pkg.color.rasterFamily,
}))));
const rasterFamilyOf = new Map(COLOR_FONT_FACES.map(face => [face.family.toLowerCase(), face.rasterFamily]));
const colorFiles = COLOR_FONT_FACES.map(face => face.file.replace(/\\/g, "/"));

/** Whether `name` is the family of a color face of the manifest. */
export const isColorFamily = name => rasterFamilyOf.has(String(name).toLowerCase());

/** `files` without the color faces, for the raster steps that read outlines: a color face has none. */
export function outlineFontFiles(files) {
  return files.filter(file => { if (typeof file !== "string") return !isColorFamily(file.family); const normalized = file.replace(/\\/g, "/"); return !colorFiles.some(suffix => normalized.endsWith(`/${suffix}`)); });
}

/**
 * The family that stands in for one the rasterizer's faces do not hold (`faces`: the family names of each): the default when a face has
 * it, else the first text family of the files given (`system` faces come before them), else of any face. The rasterizer drops a text
 * whose families and fallback are all missing, so a picture with live text (an SVG logo in Arial) lost its words in a deck whose own
 * fonts leave the default out.
 */
export function standInFamily(faces, defaultFontFamily, system = 0) {
  if (faces.some(names => names.some(name => name.toLowerCase() === defaultFontFamily.toLowerCase()))) return defaultFontFamily;
  const texts = faces.map(names => names.find(name => !isColorFamily(name)));
  return texts.slice(system).find(Boolean) ?? texts.find(Boolean) ?? defaultFontFamily;
}

const fontFamilyAttribute = /(\sfont-family\s*=\s*)(?:"([^"]*)"|'([^']*)')/g;
const unquote = name => name.trim().replace(/^(["'])(.*)\1$/, "$2");
const monochromeFamilies = list => list.split(",").map(name => rasterFamilyOf.get(unquote(name).toLowerCase()) ?? name.trim()).join(", ");
/** SVG about to be rasterized only (never the emitted SVG): a color family is followed by its monochrome stand-in. */
export function addMonochromeFallback(svg) {
  if (!rasterFamilyOf.size || !/<(?:text|tspan)[\s>]/.test(svg)) return svg;
  return svg.replace(fontFamilyAttribute, (match, prefix, doubleQuoted, singleQuoted) => {
    const families = (doubleQuoted ?? singleQuoted).split(",").map(name => name.trim());
    if (!families.some(name => isColorFamily(unquote(name)))) return match;
    const quote = doubleQuoted === undefined ? "'" : '"';
    return `${prefix}${quote}${families.flatMap(name => isColorFamily(unquote(name)) ? [name, rasterFamilyOf.get(unquote(name).toLowerCase())] : [name]).join(", ")}${quote}`;
  });
}

/** SVG about to be written to a vector PDF only (never the emitted SVG): text in a color family is drawn with its monochrome stand-in. */
export function monochromeColorFonts(svg) {
  if (!rasterFamilyOf.size || !/<(?:text|tspan)[\s>]/.test(svg)) return svg;
  return svg.replace(fontFamilyAttribute, (match, prefix, doubleQuoted, singleQuoted) => {
    const value = doubleQuoted ?? singleQuoted;
    if (!value.split(",").some(name => isColorFamily(unquote(name)))) return match;
    return `${prefix}"${monochromeFamilies(value)}"`;
  });
}

const TEXT = /<text(?=[\s>])(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/text>/g;
const TAG = /<(\/?)(text|tspan)(?=[\s/>])((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
const attributeOf = (attributes, name) => { const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attributes); return match ? match[1] ?? match[2] : undefined; };
const withAttributes = (attributes, values) => {
  let result = attributes;
  for (const [name, value] of Object.entries(values)) {
    result = result.replace(new RegExp(`(^|\\s)${name}\\s*=\\s*(?:"[^"]*"|'[^']*')`), "");
    if (value !== undefined) result += ` ${name}="${String(value).replace(/"/g, "'")}"`;
  }
  return result;
};
const alphaNumber = value => (value.endsWith("%") ? Number.parseFloat(value) / 100 : Number(value));
/** A paint as its opaque form and its own transparency: "#ff000080" is ["#ff0000", 0.502]. */
function splitPaint(paint) {
  if (paint === undefined) return [undefined, 1];
  const value = paint.trim();
  if (value === "none" || value === "transparent") return ["none", 0];
  const hex = /^#(?:([\da-f]{3})([\da-f])|([\da-f]{6})([\da-f]{2}))$/i.exec(value);
  if (hex) return [`#${hex[1] ?? hex[3]}`, Number.parseInt(hex[2] ? hex[2] + hex[2] : hex[4], 16) / 255];
  const call = /^(rgb|hsl)a?\(([^)]*)\)$/i.exec(value);
  if (call) {
    const parts = call[2].includes("/") ? call[2].split("/") : call[2].split(",").length === 4 ? [call[2].slice(0, call[2].lastIndexOf(",")), call[2].slice(call[2].lastIndexOf(",") + 1)] : [call[2]];
    if (parts.length === 2) return [`${call[1]}(${parts[0].trim()})`, alphaNumber(parts[1].trim())];
  }
  return [value, 1];
}

/**
 * SVG about to be rasterized only (never the emitted SVG): resvg draws a color glyph whole whatever its text's fill, fill-opacity or
 * visibility says, and it applies `opacity` to a <text> only. So a color run that is see-through is drawn by a copy of its <text> with that
 * opacity, in which nothing else shows, and left out of the <text> itself; a hidden one is only left out. Runs keep their places: the
 * parts that do not show are still laid out.
 */
export function separateFadedColorText(svg) {
  if (!rasterFamilyOf.size) return svg;
  return svg.replace(TEXT, text => {
    if (![...rasterFamilyOf.keys()].some(name => text.toLowerCase().includes(name))) return text;
    const stack = [{ color: false, fill: undefined, opacity: "1", visibility: "visible" }], states = [];
    for (const [, close, , attributes, selfClosing] of text.matchAll(TAG)) {
      if (close) { stack.pop(); continue; }
      const parent = stack.at(-1), family = attributeOf(attributes, "font-family");
      const state = {
        color: family === undefined ? parent.color : isColorFamily(unquote(family.split(",")[0])),
        family: family ?? parent.family,
        fill: attributeOf(attributes, "fill") ?? parent.fill, opacity: attributeOf(attributes, "fill-opacity") ?? parent.opacity,
        visibility: attributeOf(attributes, "visibility") ?? parent.visibility,
      };
      const [paint, own] = splitPaint(state.fill), alpha = state.visibility === "visible" ? own * alphaNumber(state.opacity.trim()) : 0;
      Object.assign(state, { paint, alpha: Number.isFinite(alpha) ? Math.round(Math.min(1, Math.max(0, alpha)) * 1000) / 1000 : 1 });
      states.push(state);
      if (!selfClosing) stack.push(state);
    }
    const faded = [...new Set(states.filter(state => state.color && state.alpha < 1).map(state => state.alpha))];
    if (!faded.length) return text;
    // The monochrome face stands in for a color run that must not show: with no fill it only takes its room.
    const room = state => ({ fill: "none", ...(state.color ? { "font-family": monochromeFamilies(state.family) } : {}) });
    const copy = (attributesFor) => {
      let index = 0;
      return text.replace(TAG, (tag, close, name, attributes, selfClosing) => {
        if (close) return tag;
        const first = index === 0, state = states[index++];
        return `<${name}${withAttributes(attributes, attributesFor(state, first, attributes))}${selfClosing}>`;
      });
    };
    const base = copy(state => (state.color && state.alpha < 1 ? room(state) : { fill: state.fill, "fill-opacity": state.opacity, ...(state.family ? { "font-family": state.family } : {}) }));
    const layers = faded.filter(alpha => alpha > 0).map(alpha => copy((state, first, attributes) => ({
      ...(state.color && state.alpha === alpha ? { fill: state.paint, "fill-opacity": 1, "font-family": state.family } : room(state)),
      ...(first ? { id: undefined, opacity: Number(attributeOf(attributes, "opacity") ?? 1) * alpha } : {}),
    })));
    return base + layers.join("");
  });
}
