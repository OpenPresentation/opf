// Backgrounds (RR-06, FA-22/FA-23): every background form the schema has, with validation that explains itself.
// A background is a theme slot, a color, a gradient, a picture or a pattern, at the deck or on one slide. It is the only canvas fill
// and never moves content. It is written as a shape's fill is (OPF 0.40): a string (a color, or an image source, which is a cover
// picture), or an object with `color`, `gradient`, `pattern` or `image`; a picture's own settings are inside `image`.
// `setBackground` is one undoable patch through the `backgrounds` switch, so the preview, export and Undo behave like every
// other dimension.
import { backgroundSettings } from "@openpresentation/opf/composition";
import { prepareDimensionSwitch, switchDimension } from "./switches.js";
import { fail } from "./edit-helpers.js";
import { normalizeFocus, normalizeOverlay, normalizeRecolor } from "./image-options.js";

export const BACKGROUND_TYPES = Object.freeze(["theme", "solid", "gradient", "image", "pattern"]);
export const THEME_BACKGROUND_SLOTS = Object.freeze(["light1", "light2", "dark2", "dark1"]);
export const IMAGE_BACKGROUND_FITS = Object.freeze(["cover", "contain", "stretch", "tile"]);
/** LH-158: where a cover's or section's heading group goes on a picture background (the schema's `textPlacement`). */
export const TEXT_PLACEMENTS = Object.freeze(["top-start", "top-center", "middle-start", "middle-center", "bottom-start", "bottom-center", "panel"]);
/** Image sources the background string shorthand accepts (the schema's ImageSource). */
export const IMAGE_SOURCE = /^(?:asset:|https:\/\/|data:|\.{1,2}\/|\/(?!\/)|file:|[A-Za-z]:[\\/]|(?!(?:var|slide|pkg|blob|http):)[a-z][a-z0-9-]+:[a-z0-9][a-z0-9-]*$|(?!\/\/)[^:#]+\.[A-Za-z0-9]{2,5}$)/;
/** Scheme slots, roles and named colors a ColorRef may name (the schema's ColorRef enum), besides hex colors and `var:<id>`. */
export const COLOR_NAMES = Object.freeze([
  "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "dark1", "dark2", "light1", "light2", "hyperlink", "followedHyperlink",
  "primary", "secondary", "accent", "background", "surface", "surfaceAlt", "text", "textSecondary",
  "positive", "negative", "neutral", "highlight", "related", "muted",
]);
/**
 * The 54 DrawingML preset patterns (ECMA-376 ST_PresetPatternVal) by family. PPTX export writes them as
 * native pattern fills; the schema also allows engine-defined ids, which `setBackground` accepts as text.
 */
export const PATTERN_GROUPS = Object.freeze({
  Percent: ["pct5", "pct10", "pct20", "pct25", "pct30", "pct40", "pct50", "pct60", "pct70", "pct75", "pct80", "pct90"],
  "Horizontal and vertical": ["horz", "vert", "ltHorz", "ltVert", "dkHorz", "dkVert", "narHorz", "narVert", "dashHorz", "dashVert", "cross"],
  Diagonal: ["dnDiag", "upDiag", "ltDnDiag", "ltUpDiag", "dkDnDiag", "dkUpDiag", "wdDnDiag", "wdUpDiag", "dashDnDiag", "dashUpDiag", "diagCross"],
  "Checks, grids and bricks": ["smCheck", "lgCheck", "smGrid", "lgGrid", "dotGrid", "smConfetti", "lgConfetti", "horzBrick", "diagBrick"],
  "Shapes and textures": ["solidDmnd", "openDmnd", "dotDmnd", "plaid", "sphere", "weave", "divot", "shingle", "wave", "trellis", "zigZag"],
});
export const PATTERN_PRESETS = Object.freeze(Object.values(PATTERN_GROUPS).flat());

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Whether `value` is a ColorRef: a hex color, a scheme slot or role name, or `var:<id>`. */
export function isColorRef(value) {
  return typeof value === "string" && (HEX.test(value) || COLOR_NAMES.includes(value) || /^var:[a-z][a-z0-9-]*$/.test(value));
}

function colorRef(value, what) {
  if (!isColorRef(value)) throw fail("invalid-background", `${what} must be a hex color such as #1F2937, a scheme color such as accent1 or surface, or var:<id>.`, { value });
  return typeof value === "string" && HEX.test(value) ? value.toUpperCase() : value;
}

function opacityOf(spec) {
  if (spec.opacity === undefined || spec.opacity === null) return undefined;
  if (typeof spec.opacity !== "number" || !(spec.opacity >= 0 && spec.opacity <= 1)) throw fail("invalid-background", "Background opacity is a number from 0 to 1.", { opacity: spec.opacity });
  return spec.opacity;
}

/** The keys of a background object, each a kind of background of its own. */
const KINDS = Object.freeze({ color: "solid", gradient: "gradient", pattern: "pattern", image: "image" });
const GRADIENT_TYPES = ["linear", "radial", "rectangle", "shape"];
const APPEARANCES = ["dark", "light"];

/**
 * Validate a background, written as the deck writes it, and return the value to store in its shortest form: a color or an image source
 * with nothing else to say is a string (a theme slot stays `{ color }`, because the slot's name alone is the theme's own background).
 * Throws `invalid-background` with a sentence a person can act on. Gradient stops are sorted by position (at least two).
 */
export function normalizeBackground(spec) {
  if (typeof spec === "string") {
    const text = spec.trim();
    if (isColorRef(text)) return HEX.test(text) ? text.toUpperCase() : text;
    if (IMAGE_SOURCE.test(text)) return text;
    throw fail("invalid-background", `A background written as a string is a color (a theme slot such as ${THEME_BACKGROUND_SLOTS.join(", ")}, another color name, a hex color or var:<id>) or an image source starting with asset:, https://, data:, ./ or ../.`, { spec });
  }
  if (!isObject(spec)) throw fail("invalid-background", "A background is a color, an image source, or an object with color, gradient, pattern or image.", { spec });
  const kinds = Object.keys(KINDS).filter((key) => spec[key] !== undefined);
  if (kinds.length !== 1) throw fail("invalid-background", "A background object has one of color, gradient, pattern or image.", { spec });
  const kind = kinds[0];
  const known = { color: ["opacity", "lighten", "darken"], gradient: ["opacity", "appearance"], pattern: ["opacity"], image: ["appearance", "textPlacement"] }[kind];
  const unknown = Object.keys(spec).find((key) => key !== kind && spec[key] !== undefined && spec[key] !== null && spec[key] !== "" && !known.includes(key));
  if (unknown) throw fail("invalid-background", `A background with ${kind} has no "${unknown}"${kind === "image" && unknown === "opacity" ? "; a picture's opacity goes inside image" : ""}.`, { spec });
  const opacity = opacityOf(spec);
  const withOpacity = (value) => (opacity === undefined ? value : { ...value, opacity });
  const appearance = spec.appearance === undefined || spec.appearance === null || spec.appearance === "" ? undefined : spec.appearance;
  if (appearance !== undefined && !APPEARANCES.includes(appearance)) throw fail("invalid-background", "A background's appearance is dark or light.", { spec });
  const look = appearance === undefined ? {} : { appearance };
  switch (kind) {
    case "color": {
      const color = colorRef(spec.color, "A background color");
      const tint = Object.fromEntries(["lighten", "darken"].filter((key) => spec[key] !== undefined && spec[key] !== null).map((key) => [key, spec[key]]));
      if (Object.keys(tint).length) return { color, ...tint };
      return opacity === undefined && !THEME_BACKGROUND_SLOTS.includes(color) ? color : withOpacity({ color });
    }
    case "gradient": {
      const gradient = spec.gradient;
      if (!isObject(gradient) || !Array.isArray(gradient.stops) || gradient.stops.length < 2) throw fail("invalid-background", "A gradient needs at least two color stops.", { spec });
      const stops = gradient.stops.map((stop, index) => {
        if (!isObject(stop)) throw fail("invalid-background", `Stop ${index + 1} needs a color and a position.`, { spec });
        const position = typeof stop.position === "string" && stop.position.trim() !== "" ? Number(stop.position) : stop.position;
        if (typeof position !== "number" || !(position >= 0 && position <= 1)) throw fail("invalid-background", `Stop ${index + 1}: the position is a number from 0 (start) to 1 (end).`, { spec });
        return { ...stop, color: colorRef(stop.color, `Stop ${index + 1}: the color`), position };
      });
      stops.sort((a, b) => a.position - b.position);
      const type = gradient.type === undefined || gradient.type === null || gradient.type === "" || gradient.type === "linear" ? undefined : gradient.type;
      if (type !== undefined && !GRADIENT_TYPES.includes(type)) throw fail("invalid-background", `A gradient's type is one of ${GRADIENT_TYPES.join(", ")}.`, { spec });
      // Only a linear gradient has an angle.
      const angle = type !== undefined || gradient.angle === undefined || gradient.angle === null || gradient.angle === "" ? undefined : Number(gradient.angle);
      if (angle !== undefined && !Number.isFinite(angle)) throw fail("invalid-background", "The gradient angle is a number of degrees (0 is left to right, 90 top to bottom).", { spec });
      return withOpacity({ gradient: { ...(type === undefined ? {} : { type }), ...(angle === undefined ? {} : { angle }), stops }, ...look });
    }
    case "image": {
      const picture = isObject(spec.image) ? spec.image : { src: spec.image };
      if (typeof picture.src !== "string" || !picture.src.trim()) throw fail("invalid-background", "An image background needs an image: choose a file or enter a source.", { spec });
      const src = picture.src.trim();
      if (!IMAGE_SOURCE.test(src)) throw fail("invalid-background", "An image source is an asset: reference, an https:// address, a data URI, a file path or a library picture (opf-backgrounds:dune).", { spec });
      const fit = picture.fit === "" || picture.fit === null ? undefined : picture.fit;
      if (fit !== undefined && !IMAGE_BACKGROUND_FITS.includes(fit)) throw fail("invalid-background", `Image fit is one of ${IMAGE_BACKGROUND_FITS.join(", ")}.`, { spec });
      const alt = typeof picture.alt === "string" && picture.alt.trim() ? picture.alt.trim() : undefined;
      const wrap = (call) => {
        try {
          return call();
        } catch (error) {
          throw fail("invalid-background", error.message, { spec });
        }
      };
      const focus = picture.focus === undefined || picture.focus === null ? undefined : wrap(() => normalizeFocus(picture.focus));
      const faded = opacityOf(picture);
      // LH-02: `"none"` turns off core's automatic scrim behind text on the picture.
      const overlay = picture.overlay === undefined || picture.overlay === null ? undefined : picture.overlay === "none" ? "none" : wrap(() => normalizeOverlay(picture.overlay));
      const recolor = picture.recolor === undefined || picture.recolor === null || picture.recolor === "" ? undefined : wrap(() => normalizeRecolor(picture.recolor));
      // LH-158: where the heading group goes on the picture; absent, core picks it from the measured picture.
      const textPlacement = spec.textPlacement === undefined || spec.textPlacement === null || spec.textPlacement === "" ? undefined : spec.textPlacement;
      if (textPlacement !== undefined && !TEXT_PLACEMENTS.includes(textPlacement)) throw fail("invalid-background", `Text placement is one of ${TEXT_PLACEMENTS.join(", ")}.`, { spec });
      const image = { src, ...(alt ? { alt } : {}), ...(fit ? { fit } : {}), ...(focus ? { focus } : {}), ...(faded === undefined ? {} : { opacity: faded }), ...(recolor ? { recolor } : {}), ...(overlay !== undefined ? { overlay } : {}) };
      const beside = { ...look, ...(textPlacement ? { textPlacement } : {}) };
      const plain = Object.keys(image).length === 1;
      // A cover picture with nothing else is the source string.
      return plain && !Object.keys(beside).length ? src : { image: plain ? src : image, ...beside };
    }
    default: {
      const pattern = spec.pattern;
      if (!isObject(pattern) || typeof pattern.preset !== "string" || !pattern.preset.trim()) throw fail("invalid-background", "A pattern background needs a preset.", { spec });
      const out = { preset: pattern.preset.trim() };
      if (pattern.foregroundColor) out.foregroundColor = colorRef(pattern.foregroundColor, "The pattern foreground color");
      if (pattern.backgroundColor) out.backgroundColor = colorRef(pattern.backgroundColor, "The pattern background color");
      return withOpacity({ pattern: out });
    }
  }
}

/** Compute the patch that sets (or, for `null`, removes) the background, without touching a session. Options as `prepareDimensionSwitch` (`slideIndex`, `clearSlideOverrides`). */
export function prepareBackground(presentation, spec, options = {}) {
  return prepareDimensionSwitch(presentation, "backgrounds", spec === null ? null : normalizeBackground(spec), options);
}

/** Set the background as one undoable transaction; `null` removes it so the theme's (or the deck's) shows again. */
export function setBackground(editor, spec, options = {}) {
  return switchDimension(editor, "backgrounds", spec === null ? null : normalizeBackground(spec), options);
}

const stated = (settings) => Object.fromEntries(Object.entries(settings).filter(([, value]) => value !== undefined));

/**
 * The background that applies at a scope as a flat description for a form:
 * `{ type, slot?, color?, lighten?, darken?, opacity?, gradientType?, angle?, stops?, src?, alt?, fit?, focus?, recolor?, overlay?, textPlacement?, appearance?, preset?, foregroundColor?, backgroundColor?, scope, value }`.
 * `type` says which kind it is ("theme", "solid", "gradient", "image" or "pattern"; undefined when nothing is set), `value` is what the deck
 * holds, and `scope` is "slide" when the slide sets its own, else "deck".
 */
export function readBackground(presentation, { slideIndex } = {}) {
  const own = slideIndex === undefined ? undefined : presentation.slides?.[slideIndex]?.design?.background;
  const value = own !== undefined ? own : presentation.design?.background;
  const scope = own !== undefined ? "slide" : "deck";
  if (value === undefined) return { scope };
  const { type, ...settings } = structuredClone(backgroundSettings(value) ?? {});
  const said = { type, scope, value };
  if (type === "solid" && isObject(settings.color)) return { ...said, ...settings.color };
  if (type === "gradient") {
    const { type: gradientType, angle, stops } = settings.gradient;
    return { ...said, ...stated({ opacity: settings.opacity, appearance: settings.appearance, gradientType, angle: gradientType === undefined || gradientType === "linear" ? angle : undefined }), stops: stops ?? [] };
  }
  if (type === "pattern") return { ...said, ...stated({ opacity: settings.opacity }), ...settings.pattern };
  if (type === "image" && settings.fit === undefined) settings.fit = "cover";
  return { ...said, ...settings };
}
