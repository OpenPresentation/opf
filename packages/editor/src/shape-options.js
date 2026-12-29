// Shape blocks (SH-06, OPF 0.34): insert a shape, change its preset, drag its adjust handles and edit every property of it (fill, stroke, style,
// effects, rotation, text, accessibility), each one validated JSON Patch applied as one undoable step through the session (`editor.applyPatch`),
// so Undo, Redo, proposals and every host subscription work as for any other edit. The `prepare...` form of each returns the patch without
// touching a session. The catalog (gallery groups, search) is core's `@openpresentation/opf/shape-catalog`; the geometry that pins an
// adjust value to its handle's range loads on demand (`loadShapeEngine`): until it has loaded a value is only checked as a number and by the
// validator. Plain JS with no DOM and no Node imports, so it runs in a browser, a Worker or Node.
import { BLOCK_SIZE_KEY, SHAPE_NAMES, isShapeBlock, presetAspect } from "@openpresentation/opf/composition";
import { SHAPE_CATALOG, SHAPE_CATEGORIES, searchShapeCatalog, shapeCatalogEntry, shapesInCategory } from "@openpresentation/opf/shape-catalog";
import { getValueAtPath, opfPathToJsonPointer, splitOpfPath } from "./index.js";
import { checkedDocument, fail, same } from "./edit-helpers.js";
import { flatSettings, settingPatches, shapeNameIn } from "./setting-patches.js";
import { checkFormat } from "./checks.js";
import { prepareBlockInsert } from "./blocks.js";
import { normalizeBlockSize } from "./image-options.js";
import { loadShapeEngine, shapeEngine } from "./shape-engine.js";

export { SHAPE_CATALOG, SHAPE_CATEGORIES, loadShapeEngine, shapeEngine };

const INDEX = /^(0|[1-9][0-9]*)$/;
/** The keys an overlay connector shares with a shape (PartB: a connector has its own line, accessibility keys and `connector`, nothing else). */
export const CONNECTOR_PROPERTY_KEYS = Object.freeze(["stroke", "alt", "decorative", "hidden", "adjust", "group"]);
const CONNECTOR_PATH = /^slides\.(0|[1-9][0-9]*)\.shapes\.(0|[1-9][0-9]*)$/;
const DECORATION_PATH = /^(?:slides\.(?:0|[1-9]\d*)\.)?design\.decoration\.(?:0|[1-9]\d*)$/;
const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const bad = (message, details) => fail("invalid-shape", message, details);

/**
 * Where each key of the flat settings below is written: on the block, or (every other one) inside its `shape`, `image` or `connector`.
 */
const BLOCK_KEYS = new Set([BLOCK_SIZE_KEY, "text", "align", "anchor", "hidden", "layer", "group"]);

/** The keys of a shape block this module edits, as one flat record (they are written where the format keeps them: inside `shape`, but for the size, the text, its alignment, `hidden` and `layer`): the preset and its adjust values, the fill, the line, the theme style, the effects, the transform, the text and the accessibility keys. */
export const SHAPE_PROPERTY_KEYS = Object.freeze([
  "shape", "adjust", "aspectRatio", BLOCK_SIZE_KEY, "fill", "opacity", "stroke", "style", "shadow", "innerShadow", "glow", "softEdge", "reflection", "blur",
  "rotate", "flip", "text", "align", "verticalAlign", "anchor", "padding", "textDirection", "textCurve", "alt", "decorative", "hidden", "link", "layer", "group", "fit",
]);

// --- the catalog ------------------------------------------------------------------------------------------------------------------

/** The shapes matching `query` (name, DrawingML name, common words), best first; an empty query lists the gallery in order. `{ category, limit }` narrow it. */
export function searchShapes(query = "", options = {}) {
  return searchShapeCatalog(query, options).map((result) => result.entry);
}

/** PowerPoint's gallery groups, each `{ id, title, shapes }` with its presets in gallery order. */
export function shapeGroups() {
  return SHAPE_CATEGORIES.map((category) => ({ id: category.id, title: category.title, shapes: shapesInCategory(category.id) }));
}

/** A readable label for a preset: `rightArrowCallout` is "Right Arrow Callout". */
export function shapeLabel(name) {
  return String(name).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Za-z])([0-9])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase());
}

/** Up to three presets nearest to a typed name: those the search finds, then those within a few edits. */
function nearestPresets(typed) {
  const target = typed.toLowerCase();
  const found = searchShapeCatalog(typed, { limit: 3 }).map((result) => result.entry.name);
  if (found.length) return found;
  const distance = (a, b) => {
    let previous = Array.from({ length: b.length + 1 }, (_, at) => at);
    for (let i = 1; i <= a.length; i += 1) {
      const row = [i];
      for (let j = 1; j <= b.length; j += 1) row[j] = Math.min(row[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = row;
    }
    return previous[b.length];
  };
  return SHAPE_NAMES.map((name) => [name, distance(target, name.toLowerCase())]).filter(([, d]) => d <= Math.max(2, Math.floor(target.length / 4))).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([name]) => name);
}

function requirePreset(name) {
  if (typeof name !== "string" || !SHAPE_NAMES.includes(name)) {
    const near = typeof name === "string" && name ? nearestPresets(name) : [];
    throw bad(`${JSON.stringify(name)} is not a preset shape.${near.length ? ` Did you mean ${near.join(", ")}?` : ""} Search them with searchShapes (or the MCP's search_shapes).`, { shape: name, nearest: near });
  }
  return name;
}

// --- finding the shape block -------------------------------------------------------------------------------------------------------

/**
 * The shape block a selection is in, as its path: `slides.0.blocks.1.shape` and `slides.0.blocks.1.text` give `slides.0.blocks.1`; a slide or
 * region that holds a shape inline is the block only when the selection is its `shape`. Undefined for anything else.
 */
export function shapeBlockPathForSelection(presentation, selectedPath) {
  let parts;
  try {
    parts = splitOpfPath(selectedPath);
  } catch {
    return undefined;
  }
  if (parts[0] !== "slides") return undefined;
  for (let length = parts.length; length >= 2; length -= 1) {
    const at = parts.slice(0, length);
    const value = getValueAtPath(presentation, at);
    const picture = isObject(value) && at.length === 4 && at.at(-2) === "shapes" && value.image !== undefined; // FR-24
    if (!picture && (!isObject(value) || !isShapeBlock(value))) continue;
    // A block of the slide, or an overlay shape of its `shapes` (SH-04): both are shape blocks to the editor.
    const explicit = (at.at(-2) === "blocks" || at.at(-2) === "shapes") && INDEX.test(at.at(-1) ?? "");
    if (explicit || parts[length] === "shape") return at.join(".");
  }
  return undefined;
}

/**
 * The shape block at `path` (a selection inside it works): `{ path, explicit, overlay, preset, custom, block }`. `preset` is the shape's name (undefined for a
 * custom `path`), `block` the block with every setting beside its text as one flat record, `custom` is true for an outline of the author's own, `explicit` is false for a slide or region that holds the shape inline, `overlay` is
 * true for an overlay shape of the slide's `shapes` (placed by `x`, `y`, `width`, `height` or by `at`), `picture` for one that holds an `image`.
 * Undefined when the path is no shape block.
 */
export function readShape(presentation, path) {
  const found = shapeBlockPathForSelection(presentation, path);
  if (!found) return undefined;
  const parts = splitOpfPath(found);
  const block = getValueAtPath(presentation, parts);
  return {
    path: found,
    explicit: (parts.at(-2) === "blocks" || parts.at(-2) === "shapes") && INDEX.test(parts.at(-1) ?? ""),
    overlay: parts.at(-2) === "shapes",
    preset: shapeNameIn(block.image === undefined ? block : block.image),
    custom: block.image === undefined && isObject(block.shape) && block.shape.path !== undefined,
    picture: parts.at(-2) === "shapes" && block.image !== undefined,
    block: flatSettings(block),
    holder: block.image === undefined ? "shape" : "image",
  };
}

function requireShape(presentation, path, fields) {
  const found = readShape(presentation, path);
  if (found) return found;
  // An overlay connector takes its line and accessibility keys through the same command.
  let parts;
  try {
    parts = splitOpfPath(path);
  } catch {
    parts = [];
  }
  // A shape drawn behind every slide (design.decoration) is edited by its path; it is never a selected block.
  const start = parts[0] === "slides" ? 2 : 0;
  const decorationPath = parts.slice(0, start + 3).join(".");
  const decoration = DECORATION_PATH.test(decorationPath) ? getValueAtPath(presentation, parts.slice(0, start + 3)) : undefined;
  if (isObject(decoration) && isShapeBlock(decoration)) {
    return { path: decorationPath, explicit: true, overlay: true, preset: shapeNameIn(decoration), custom: shapeNameIn(decoration) === undefined, block: flatSettings(decoration), holder: "shape" };
  }
  const connectorPath = parts.slice(0, 4).join(".");
  const entry = CONNECTOR_PATH.test(connectorPath) ? getValueAtPath(presentation, parts.slice(0, 4)) : undefined;
  if (isObject(entry) && isObject(entry.connector)) {
    const refused = Object.keys(fields ?? {}).filter((key) => !CONNECTOR_PROPERTY_KEYS.includes(key) && fields[key] !== undefined);
    if (refused.length) throw fail("not-a-shape-block", `A connector has ${CONNECTOR_PROPERTY_KEYS.join(", ")} and its route and ends (setConnector); ${refused.join(", ")} belong to a shape.`, { path, keys: refused });
    return { path: connectorPath, explicit: true, overlay: true, preset: undefined, custom: false, block: flatSettings(entry), connector: true, holder: "connector" };
  }
  throw fail("not-a-shape-block", "Choose a shape block: these settings edit a shape.", { path });
}

// --- normalizing values --------------------------------------------------------------------------------------------------------------

/** A copy without `undefined` and `null` members, recursively; an empty object stays (the caller decides what empty means). */
function clean(value) {
  if (Array.isArray(value)) return value.map(clean);
  if (isObject(value)) return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined && entry !== null).map(([key, entry]) => [key, clean(entry)]));
  return value;
}

const rounded = (value, places) => Math.round(value * 10 ** places) / 10 ** places;

/** The value to write for a key, or `null` when the value means "remove the key". Throws `invalid-shape` for a value that cannot be written. */
function normalize(key, value) {
  switch (key) {
    case "shape":
      return requirePreset(value);
    case "adjust":
      return clean(value);
    case BLOCK_SIZE_KEY:
      // FR-21: the block's size in its cell; an empty size removes the key.
      return normalizeBlockSize(value, bad);
    case "text":
      if (typeof value === "string") return value === "" ? null : value;
      return clean(value);
    case "alt":
    case "link":
      if (typeof value !== "string") throw bad(`${key} is text.`, { key, value });
      return value.trim() === "" ? null : value.trim();
    case "group":
      if (typeof value !== "string") throw bad("A group is a name: the entries of a slide that share it are one object in PowerPoint.", { key, value });
      return value.trim() === "" ? null : value.trim();
    case "decorative":
    case "hidden":
      if (typeof value !== "boolean") throw bad(`${key} is true or false.`, { key, value });
      return value ? true : null;
    case "rotate": {
      const turn = Number(value);
      if (!Number.isFinite(turn)) throw bad("Rotation is a number of degrees.", { key, value });
      const wrapped = turn % 360 === 0 ? 0 : turn > 360 || turn < -360 ? turn % 360 : turn;
      return wrapped === 0 ? null : rounded(wrapped, 2);
    }
    case "flip":
      return value === "" ? null : value;
    case "layer":
      // SH-04: front is the default, so it is not written.
      return value === "front" || value === "" ? null : value;
    case "fit":
      // FR-24: a picture covers its frame unless it says otherwise.
      return value === "cover" || value === "" ? null : value;
    case "softEdge":
    case "blur": {
      const radius = Number(value);
      if (!Number.isFinite(radius)) throw bad(`${key} is a radius in reference pixels.`, { key, value });
      return radius === 0 ? null : radius;
    }
    default:
      return clean(value);
  }
}

/** A shape's default frame in a 100-unit box (for range checks without a layout): the block's `aspectRatio`, else the preset's. */
function defaultFrame(block, preset) {
  const aspect = Number(block.aspectRatio) > 0 ? Number(block.aspectRatio) : presetAspect(preset);
  return { width: 100 * aspect, height: 100 };
}

/**
 * The adjust values to write for `adjust` merged over a block's own: names the preset has, finite numbers, pinned to each handle's range at
 * the frame (`size`, else the default frame) once the geometry is loaded (`loadShapeEngine`). `null` removes a value (the preset's default
 * is drawn). Rounded to 4 places (fractions) and 2 (degrees). Returns `{ adjust, pinned }`; `adjust` is undefined when nothing is left.
 */
function mergeAdjust(block, preset, adjust, size) {
  if (!isObject(adjust)) throw bad("Adjust values are { name: number }, for example { adj1: 0.4 }.", { adjust });
  if (typeof preset !== "string") throw bad("Only a preset shape has adjust values; a custom path has none.", { adjust });
  const engine = shapeEngine();
  const frame = size ?? defaultFrame(block, preset);
  const known = engine ? engine.presetAdjustments(preset, frame.width, frame.height) : undefined;
  const next = isObject(block.adjust) ? { ...block.adjust } : {};
  const pinned = [];
  for (const [name, raw] of Object.entries(adjust)) {
    if (raw === null || raw === undefined) {
      delete next[name];
      continue;
    }
    let value = Number(raw);
    if (typeof raw === "boolean" || !Number.isFinite(value)) throw bad(`Adjust value ${name} is a number.`, { name, value: raw });
    if (known) {
      const spec = known[name];
      if (!spec) throw fail("shape-adjust-unknown", `${preset} has no adjust value '${name}'; it has ${Object.keys(known).join(", ") || "none"}.`, { name, shape: preset, known: Object.keys(known) });
      // The handle's range, widened to hold the preset's default (star24, star32 and mathDivide report one that leaves it out).
      const low = spec.min === null ? -Infinity : Math.min(spec.min, spec.default);
      const high = spec.max === null ? Infinity : Math.max(spec.max, spec.default);
      const pin = Math.min(high, Math.max(low, value));
      if (pin !== value) pinned.push(name);
      // Rounding must not step outside the range it was pinned to.
      value = Math.min(high, Math.max(low, rounded(pin, spec.unit === "degrees" ? 2 : 4)));
    } else value = rounded(value, 4);
    next[name] = value;
  }
  return { adjust: Object.keys(next).length ? next : undefined, pinned };
}

/** What changing the preset keeps of the adjust values: the names the new preset has (with the geometry loaded), else none. */
function adjustAfterPreset(block, preset) {
  if (!isObject(block.adjust)) return undefined;
  const engine = shapeEngine();
  if (!engine || block.shape === undefined) return undefined;
  const frame = defaultFrame(block, preset);
  const known = engine.presetAdjustments(preset, frame.width, frame.height);
  const kept = Object.fromEntries(Object.entries(block.adjust).filter(([name, value]) => {
    const spec = known[name];
    return spec && (spec.min === null || value >= spec.min) && (spec.max === null || value <= spec.max);
  }));
  return Object.keys(kept).length ? kept : undefined;
}

// --- one change -------------------------------------------------------------------------------------------------------------------

/** The patches that set (a value) or remove (`null`) keys of the shape block at `path`. */
export function shapePropertyPatches(presentation, path, fields, options = {}) {
  if (!isObject(fields)) throw bad("Pass the shape settings to change, for example { fill: \"accent2\" }.", { fields });
  const found = requireShape(presentation, path, fields);
  const parts = splitOpfPath(found.path);
  const block = found.block;
  const payload = getValueAtPath(presentation, parts);
  const patches = [], inside = {};
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
  for (const [key] of entries) if (!SHAPE_PROPERTY_KEYS.includes(key)) throw bad(`Unknown shape setting: ${key}. Use ${SHAPE_PROPERTY_KEYS.join(", ")}.`, { key });
  const staged = { ...block };
  const write = (key, value) => {
    const before = staged[key];
    if (value === null || value === undefined) delete staged[key];
    else staged[key] = value;
    if (!BLOCK_KEYS.has(key)) {
      inside[key] = value ?? null;
      return;
    }
    const at = opfPathToJsonPointer([...parts, key]);
    if (value === null || value === undefined) {
      if (before !== undefined) patches.push({ op: "remove", path: at });
    } else if (before === undefined) patches.push({ op: "add", path: at, value: structuredClone(value) });
    else if (!same(before, value)) patches.push({ op: "replace", path: at, value: structuredClone(value) });
  };
  for (const [key, raw] of entries) {
    if (key === "text" && !found.explicit && raw !== null)
      throw fail("shape-text-needs-block", "This shape sits directly in its slide or region, so text there would be a second block. Add the shape as a block of the slide to give it text.", { path: found.path });
    if (key === "adjust") {
      if (raw === null) write("adjust", null);
      else write("adjust", mergeAdjust(staged, found.preset, raw, options.size).adjust ?? null);
      continue;
    }
    if (key === "shape" && raw !== null) {
      const preset = requirePreset(raw);
      write("shape", preset);
      if (!("adjust" in fields)) write("adjust", adjustAfterPreset(block, preset) ?? null);
      continue;
    }
    if (key === "shape") throw bad("A shape block always has a preset; choose one with searchShapes.", { key });
    write(key, raw === null ? null : normalize(key, raw));
  }
  const { shape: name, decorative, ...settings } = inside;
  if (found.holder === "image") {
    // The outline of a picture is its `shape`, with the adjust values; a decorative picture has an empty alt text.
    if (name !== undefined || settings.adjust !== undefined) settings.shape = staged.adjust ? { name: staged.shape ?? "rectangle", adjust: staged.adjust } : (staged.shape ?? null);
    delete settings.adjust;
    if (decorative !== undefined && settings.alt === undefined) settings.alt = decorative ? "" : block.alt === "" ? null : undefined;
  } else {
    if (name !== undefined) Object.assign(settings, { name, path: null });
    if (decorative !== undefined) settings.decorative = decorative;
  }
  return [...settingPatches(parts, payload, found.holder, settings), ...patches];
}

/** Compute the patch for `setShapeProperties` without touching a session: `{ presentation, patches, changed, path }`. */
export function prepareShapeProperties(presentation, path, fields, options = {}) {
  const found = requireShape(presentation, path, fields);
  const before = checkFormat(presentation);
  const patches = shapePropertyPatches(presentation, found.path, fields, options);
  const next = checkedDocument(presentation, patches, before);
  return { presentation: structuredClone(next), patches, changed: patches.length > 0, path: found.path };
}

function requireEditor(editor) {
  if (!editor || typeof editor.applyPatch !== "function") throw fail("invalid-editor", "Expected an editor session created by createEditorSession.");
}

function applyPrepared(editor, prepared, meta, source) {
  const { presentation, patches, ...summary } = prepared;
  void presentation;
  if (!prepared.changed) return { ...summary, presentation: editor.presentation, patches: [], inversePatches: [], validation: editor.validation };
  const change = editor.applyPatch(patches, { ...meta, source: meta.source ?? source, path: prepared.path });
  return { ...change, ...summary };
}

/**
 * Set or remove (`null`) keys of one shape block as a single undoable step:
 * `setShapeProperties(editor, "slides.1.blocks.0", { fill: { gradient: { type: "linear", angle: 45, stops: [...] } }, shadow: "soft", rotate: 15 })`.
 * Empty values remove their key (empty text, `false`, rotation 0, an empty effect), so the file stays small. Throws `not-a-shape-block`,
 * `invalid-shape` (an unknown key, a name that is not a preset, a value of the wrong kind), `shape-adjust-unknown` and `invalid-opf-edit`
 * (the schema's message) when the result would not be valid OPF; nothing changes then.
 */
export function setShapeProperties(editor, path, fields, meta = {}) {
  requireEditor(editor);
  return applyPrepared(editor, prepareShapeProperties(editor.presentation, path, fields, { size: meta.size }), meta, "shape-properties");
}

/** Change the preset of a shape block. The adjust values the new preset also has (and that fit its handles) are kept; the others are dropped. One undoable step. */
export function setShapePreset(editor, path, preset, meta = {}) {
  return setShapeProperties(editor, path, { shape: preset }, { ...meta, source: meta.source ?? "shape-preset" });
}

/**
 * Set the adjust values (the yellow handles) of a shape block: `{ adj1: 0.4 }` merges over the block's own, `null` removes one (the preset's default
 * is drawn). Values are fractions and degrees, pinned to each handle's range at the shape's frame (`meta.size`: `{ width, height }` in any one unit; else
 * the block's default frame; load the geometry first, `await loadShapeEngine()`, or the range is only the validator's to report). One undoable step.
 */
export function setShapeAdjust(editor, path, adjust, meta = {}) {
  requireEditor(editor);
  const prepared = prepareShapeProperties(editor.presentation, path, { adjust }, { size: meta.size });
  return applyPrepared(editor, prepared, meta, "shape-adjust");
}

/** The adjust values of a shape block at a size: each handle value's current value (the block's, else the preset's default), range and unit. Needs the geometry (`loadShapeEngine`); undefined before. */
export function readShapeAdjust(presentation, path, size) {
  const found = readShape(presentation, path);
  const engine = shapeEngine();
  if (!found?.preset || !engine) return undefined;
  const frame = size ?? defaultFrame(found.block, found.preset);
  const known = engine.presetAdjustments(found.preset, frame.width, frame.height);
  return Object.fromEntries(Object.entries(known).map(([name, spec]) => [name, { ...spec, value: typeof found.block.adjust?.[name] === "number" ? found.block.adjust[name] : spec.default, set: found.block.adjust?.[name] !== undefined }]));
}

// --- inserting -------------------------------------------------------------------------------------------------------------------------

/** A block or overlay shape of `name` from flat settings (`{ text: "Plan", fill: "accent2" }`), each written where the format keeps it. */
export function shapeEntry(name, settings) {
  const own = {}, inside = {};
  for (const [key, value] of Object.entries(isObject(settings) ? clean(settings) : {})) (SHAPE_PROPERTY_KEYS.includes(key) && !BLOCK_KEYS.has(key) ? inside : own)[key] = value;
  // A picture takes the name as its mask.
  if (own.image !== undefined) {
    const { image, ...rest } = own;
    return { image: { ...(isObject(image) ? image : { src: image }), shape: name, ...inside }, ...rest };
  }
  return { shape: Object.keys(inside).length ? { name, ...inside } : name, ...own };
}

/** Compute the patch that inserts a shape block (`{ shape, ...block }`) into a slide, group or region: `{ presentation, patches, path, changed }` with `path` the new block. */
export function prepareShapeInsert(presentation, options) {
  const preset = requirePreset(options?.shape);
  const container = options.containerPath ?? (Number.isInteger(options.slideIndex) ? `slides.${options.slideIndex}` : undefined);
  if (container === undefined) throw bad("Say where the shape goes: a slideIndex or a containerPath.", { options });
  const block = shapeEntry(preset, options.block);
  const prepared = prepareBlockInsert(presentation, container, block, options.index);
  return { ...prepared, path: splitOpfPath(prepared.path).join("."), shape: preset };
}

/**
 * Insert a shape block as one undoable step: `insertShape(editor, { slideIndex: 0, shape: "chevron" })` adds it at the end of the slide's blocks (a
 * slide that holds its content inline becomes blocks first, in the same step). `containerPath` and `index` place it in a group or region or before another
 * block; `block` adds keys (`{ text: "Plan", fill: "accent2" }`). Returns the change with `path`, the new block.
 */
export function insertShape(editor, options, meta = {}) {
  requireEditor(editor);
  const prepared = prepareShapeInsert(editor.presentation, options);
  const { presentation, patches, ...summary } = prepared;
  void presentation;
  const change = editor.applyPatch(patches, { ...meta, source: meta.source ?? "shape-insert", path: prepared.path });
  return { ...change, ...summary };
}

export { shapeCatalogEntry };
