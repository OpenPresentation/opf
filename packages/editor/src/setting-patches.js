// Where a setting is written (OPF 0.40): the settings of a shape, a picture or a connector are inside `shape`, `image` or `connector`, and
// `shape` and `image` have a short form with no settings ("shape": "chevron", "image": "team.jpg"). The commands of this package take one flat
// record of settings; `settingPatches` writes each to its place, and `flatSettings` reads them back as one flat record.
import { blockSettings, shapeNameOf } from "@openpresentation/opf/composition";
import { opfPathToJsonPointer } from "./index.js";
import { same } from "./edit-helpers.js";

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
/** The key that says which shape or picture it is; alone it is written as the short form. */
const SHORT = { shape: "name", image: "src" };

const BLOCK_PICTURE = ["fit", "focus", "aspectRatio", "shape", "stroke", "opacity", "recolor", "overlay", "placement", "portrait", "shadow"];
/** What an image block says of its place and look, not of the one picture in it: a new picture keeps it. */
export const pictureSettings = (image) => Object.fromEntries(Object.entries(image && typeof image === "object" ? image : {}).filter(([key]) => BLOCK_PICTURE.includes(key)));

/** The name of a block's shape ("chevron"), whichever form it is written in; undefined for a drawn outline or no shape. */
export const shapeNameIn = (block) => {
  const shape = block?.shape, name = isObject(shape) ? shape.name : shape;
  return typeof name === "string" ? name : undefined;
};

/**
 * Every setting of a block, overlay shape or connector as one flat record: the block's own keys with those of its shape, picture or
 * connector beside them, `shape` as the format names it. A copy; it is not a block of the format.
 */
export function flatSettings(block) {
  const flat = { ...blockSettings(block) };
  if (typeof flat.shape === "string") flat.shape = shapeNameOf(flat.shape);
  if (isObject(block?.image) && typeof block.image.alt === "string") flat.alt = block.image.alt;
  return structuredClone(flat);
}

/**
 * The patches that set (a value) or remove (`null`) settings inside `holder` ("shape", "image" or "connector") of the payload at `parts`.
 * A short form becomes an object when it gets its first setting, and goes back to the short form when it loses its last.
 */
export function settingPatches(parts, payload, holder, changes) {
  const short = SHORT[holder], before = payload[holder];
  const own = isObject(before) ? before : before === undefined || short === undefined ? {} : { [short]: before };
  const next = { ...own };
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) continue;
    if (value === null) delete next[key];
    else next[key] = structuredClone(value);
  }
  if (same(own, next)) return [];
  const at = (...keys) => opfPathToJsonPointer([...parts, holder, ...keys]);
  const only = short !== undefined && typeof next[short] === "string" && Object.keys(next).length === 1;
  if (before === undefined) return [{ op: "add", path: at(), value: only ? next[short] : next }];
  if (only || !isObject(before)) return [{ op: "replace", path: at(), value: only ? next[short] : next }];
  const patches = [];
  for (const key of new Set([...Object.keys(own), ...Object.keys(next)])) {
    if (next[key] === undefined) patches.push({ op: "remove", path: at(key) });
    else if (own[key] === undefined) patches.push({ op: "add", path: at(key), value: next[key] });
    else if (!same(own[key], next[key])) patches.push({ op: "replace", path: at(key), value: next[key] });
  }
  return patches;
}
