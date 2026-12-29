// opf#1971: a font profile is a checked file that holds what an app passes to `loadFonts` for every deck: the font files it may load and
// what to draw when a family is missing. It is the app's, never the deck's. `fontReport` says what a deck asked for and what was drawn.
import { resolveSlideContext } from "@openpresentation/opf";
import { BUNDLED_FONT_MANIFEST } from "./font-manifest.js";
import { OPFFontError } from "./font-registry.js";
import { textRole } from "./script-fonts.js";
import { resolvePresentation, toSvg } from "./svg.js";

/** The `format` of a font profile. */
export const FONT_PROFILE_FORMAT = "opf-font-profile/v1";
const KEYS = new Set(["format", "name", "faces", "aliases", "substitutionPolicy", "fallbackFamily"]);
const FACE_KEYS = new Set(["file", "family", "weight", "italic", "sha256", "license"]);
const POLICIES = ["visual", "metric", "none"];

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const plainFamily = (value) => typeof value === "string" && value.trim() === value && value !== "" && !/[\u0000-\u001f"'\\<>;+]/.test(value);
// A file is named below the profile's own folder, so a profile cannot reach other files or addresses.
const plainFile = (value) => typeof value === "string" && value !== "" && !/[\u0000-\u001f\\]/.test(value) && !/^(?:\/|[a-z][a-z\d+.-]*:)/i.test(value) && !value.split("/").some((part) => part === ".." || part === "");
const token = (key) => String(key).replaceAll("~", "~0").replaceAll("/", "~1");
const invalid = (problems) => new OPFFontError("invalid-font-profile", `The font profile has ${problems.length === 1 ? "a problem" : `${problems.length} problems`}: ${problems.map(({ path, message }) => `${path || "/"} ${message}`).join(" ")}`, { problems });

let bundled;
const bundledFamilies = () => (bundled ??= new Set(BUNDLED_FONT_MANIFEST.packages.flatMap((pkg) => pkg.faces.map((face) => face.family.toLowerCase()))));

/**
 * Check a font profile (JSON text or the parsed object) and return it with its defaults filled in. Every problem is found at once: it
 * throws `OPFFontError` `invalid-font-profile` with `details.problems`, each a JSON Pointer path and a message.
 */
export function readFontProfile(source) {
  let profile = source;
  if (typeof source === "string") {
    try { profile = JSON.parse(source); } catch (error) { throw invalid([{ path: "", message: `is not JSON: ${error.message}.` }]); }
  }
  if (!isObject(profile)) throw invalid([{ path: "", message: "must be a JSON object." }]);
  const problems = [], problem = (path, message) => problems.push({ path, message });
  for (const key of Object.keys(profile)) if (!KEYS.has(key)) problem(`/${token(key)}`, `is not a key of a font profile (${[...KEYS].join(", ")}).`);
  if (profile.format !== FONT_PROFILE_FORMAT) problem("/format", `must be "${FONT_PROFILE_FORMAT}".`);
  if (profile.name !== undefined && (typeof profile.name !== "string" || !profile.name.trim())) problem("/name", "must be text.");

  const faces = [], held = new Map(), files = new Map();
  if (profile.faces !== undefined && !Array.isArray(profile.faces)) problem("/faces", "must be a list of font files.");
  for (const [index, face] of (Array.isArray(profile.faces) ? profile.faces : []).entries()) {
    const path = `/faces/${index}`, before = problems.length;
    if (!isObject(face)) { problem(path, 'must be an object with "file" and "family".'); continue; }
    for (const key of Object.keys(face)) if (!FACE_KEYS.has(key)) problem(`${path}/${token(key)}`, `is not a key of a face (${[...FACE_KEYS].join(", ")}).`);
    const { file, family, weight = 400, italic = false, sha256, license } = face;
    if (!plainFile(file)) problem(`${path}/file`, "must name a font file in the profile's folder or below it, with / between folders.");
    else if (!/\.(?:ttf|otf)$/i.test(file)) problem(`${path}/file`, "must be a .ttf or .otf file.");
    if (!plainFamily(family)) problem(`${path}/family`, "must be the plain family name decks use.");
    if (!Number.isInteger(weight) || weight < 1 || weight > 1000) problem(`${path}/weight`, "must be a whole number between 1 and 1000.");
    if (typeof italic !== "boolean") problem(`${path}/italic`, "must be true or false.");
    if (sha256 !== undefined && (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(sha256))) problem(`${path}/sha256`, "must be the file's SHA-256 (64 hex digits).");
    if (license !== undefined && (typeof license !== "string" || !license.trim())) problem(`${path}/license`, "must be text.");
    if (problems.length > before) continue;
    const key = `${family.toLowerCase()}\u0000${weight}\u0000${italic}`;
    if (held.has(key)) problem(path, `repeats ${family} ${weight}${italic ? " italic" : ""} of ${held.get(key)}.`);
    else held.set(key, path);
    if (files.has(file)) problem(`${path}/file`, `is also the file of ${files.get(file)}.`);
    else files.set(file, path);
    faces.push(Object.freeze({ file, family, weight, italic, ...(sha256 === undefined ? {} : { sha256: sha256.toLowerCase() }), ...(license === undefined ? {} : { license }) }));
  }

  const own = new Set((Array.isArray(profile.faces) ? profile.faces : []).map((face) => (typeof face?.family === "string" ? face.family.toLowerCase() : "")));
  const available = (family) => own.has(family.toLowerCase()) || bundledFamilies().has(family.toLowerCase());
  const target = (path, family) => {
    if (!plainFamily(family)) problem(path, "must be a plain family name.");
    else if (!available(family)) problem(path, `names ${family}, which is neither one of the profile's faces nor a font OPF ships.`);
  };
  if (profile.aliases !== undefined && !isObject(profile.aliases)) problem("/aliases", "must map a missing family to the family drawn instead.");
  const aliases = isObject(profile.aliases) ? profile.aliases : {}, seen = new Set();
  for (const [from, to] of Object.entries(aliases)) {
    const path = `/aliases/${token(from)}`;
    if (!plainFamily(from)) { problem(path, "must be a plain family name."); continue; }
    if (seen.has(from.toLowerCase())) problem(path, "is given twice, in different case.");
    seen.add(from.toLowerCase());
    if (own.has(from.toLowerCase())) problem(path, "is one of the profile's own faces, which is drawn as itself.");
    target(path, to);
  }
  if (profile.substitutionPolicy !== undefined && !POLICIES.includes(profile.substitutionPolicy)) problem("/substitutionPolicy", `must be ${POLICIES.map((name) => `"${name}"`).join(", ")}.`);
  if (profile.fallbackFamily !== undefined) target("/fallbackFamily", profile.fallbackFamily);
  if (problems.length) throw invalid(problems);
  return Object.freeze({
    format: FONT_PROFILE_FORMAT,
    ...(profile.name === undefined ? {} : { name: profile.name }),
    faces: Object.freeze(faces),
    aliases: Object.freeze({ ...aliases }),
    substitutionPolicy: profile.substitutionPolicy ?? "visual",
    ...(profile.fallbackFamily === undefined ? {} : { fallbackFamily: profile.fallbackFamily }),
  });
}

const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * The options of `loadFonts` a profile stands for, its files read by `read(file)` (bytes, or null when there is none). A file that is
 * missing or is not the one its `sha256` names throws `OPFFontError` `font-resource-unavailable` or `font-hash-mismatch`.
 */
export async function fontProfileOptions(source, { read } = {}) {
  const { faces, aliases, substitutionPolicy, fallbackFamily } = readFontProfile(source);
  if (faces.length && typeof read !== "function") throw new OPFFontError("invalid-font-profile", "The profile has font files: pass read(file), which gives a file's bytes.", { problems: [] });
  const loaded = await Promise.all(faces.map(async ({ file, sha256, ...face }) => {
    const bytes = await read(file);
    if (!bytes) throw new OPFFontError("font-resource-unavailable", `The font profile's file ${file} (${face.family} ${face.weight}${face.italic ? " italic" : ""}) was not found.`, { file, family: face.family });
    const data = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (sha256) {
      const actual = hex(await crypto.subtle.digest("SHA-256", data));
      if (actual !== sha256) throw new OPFFontError("font-hash-mismatch", `The font profile's file ${file} is not the one it names: its SHA-256 is ${actual}.`, { file, family: face.family, expected: sha256, actual });
    }
    return { ...face, data };
  }));
  return { faces: loaded, aliases: { ...aliases }, substitutionPolicy, ...(fallbackFamily ? { fallbackFamily } : {}) };
}

const faceId = (family, weight, italic) => `${family.toLowerCase()}\u0000${weight}\u0000${!!italic}`;
const slideOf = (place) => { const found = /^slides\.(\d+)(?:\.|$)/.exec(place); return found ? Number(found[1]) : undefined; };
const WAY = { metric: "replacement", visual: "replacement", generic: "fallback" };

/**
 * What a deck asked for and what was drawn, one row per font and style: `{ chosen, weight, italic, drawn, drawnWeight, drawnItalic, how,
 * compatibility, slides }`. `how` is `"own"` (the chosen font itself), `"nearest"` (its nearest weight or style), `"alias"`,
 * `"replacement"` (the font policy) or `"fallback"`. Only text that is drawn counts. The deck is drawn once, with `fonts`; call
 * `fonts.ensure(deck)` first. `options` are those of `toSvg`; `aliases` marks the rows an alias made.
 */
export function fontReport(deck, { fonts, aliases = {}, ...options } = {}) {
  const inner = fonts?.textMeasurement;
  if (typeof inner?.resolveStyle !== "function" || typeof inner.resolveFont !== "function") throw new OPFFontError("fonts-missing", "fontReport needs the fonts handle loadFonts() returns, as `fonts`.");
  const renamed = new Map(Object.entries(aliases).map(([from, to]) => [from.toLowerCase(), String(to).toLowerCase()]));
  // What each place asked for, by the face it got; and the faces each place measured text with.
  const asked = new Map(), drawn = new Map();
  const placeOf = (style) => (typeof style?.path === "string" ? style.path : "");
  const note = (map, place, id, value) => { const at = map.get(place) ?? new Map(); if (!at.has(id)) at.set(id, value); map.set(place, at); };
  const recording = {
    ...inner,
    resolveStyle(style) {
      const result = inner.resolveStyle(style);
      if (typeof style?.path === "string" && typeof style.fontFamily === "string") {
        const resolution = inner.resolveFont(style);
        const id = faceId(resolution.resolvedFamily, resolution.resolvedWeight, resolution.italic);
        // A style that was resolved before asks for the face it got; the first question is the deck's.
        note(asked, style.path, id, { weight: style.requestedWeight ?? style.fontWeight ?? 400, italic: !!style.italic, resolution });
      }
      return result;
    },
    measure(text, size, style) {
      if (/\S/.test(String(text)) && typeof style?.fontFamily === "string") {
        const { resolvedFamily, resolvedWeight, italic } = inner.resolveFont(style);
        note(drawn, placeOf(style), faceId(resolvedFamily, resolvedWeight, italic), { family: resolvedFamily, weight: resolvedWeight, italic: !!italic });
      }
      return inner.measure(text, size, style);
    },
  };
  toSvg(deck, { ...options, fonts: { textMeasurement: recording } });
  // Text that names no font takes its slide's: a role's font is replaced before the text is laid out, so the text asks for the face it got.
  const { presentation } = resolvePresentation(deck, { ...options, validate: false }, { slides: [] });
  const roles = new Map();
  const roleQuestion = (place, face, question) => {
    const index = slideOf(place);
    if (index === undefined) return undefined;
    if (!roles.has(index)) roles.set(index, resolveSlideContext(presentation, index, options.catalogs === undefined ? {} : { catalogs: options.catalogs }).options.fontFamilies ?? {});
    const families = roles.get(index), weight = question?.weight ?? face.weight, italic = question?.italic ?? face.italic;
    for (const role of [textRole({ path: place }) ?? "body", "code", "accent"]) {
      const named = families[role];
      if (typeof named !== "string") continue;
      if (named.toLowerCase() === face.family.toLowerCase()) return undefined;
      let resolution;
      try { resolution = inner.resolveFont({ fontFamily: named, fontWeight: weight, italic }); } catch { continue; }
      if (resolution.resolvedFamily === face.family) return { weight, italic, resolution };
    }
    return undefined;
  };
  const rows = new Map();
  for (const [place, faces] of drawn) for (const [id, face] of faces) {
    let question = asked.get(place)?.get(id);
    if (!question?.resolution.substitute) question = roleQuestion(place, face, question) ?? question;
    const resolution = question?.resolution;
    const chosen = resolution?.sourceFamily ?? face.family;
    const weight = question?.weight ?? face.weight, italic = question?.italic ?? face.italic;
    const own = !resolution?.substitute;
    const how = own ? (weight === face.weight && italic === face.italic ? "own" : "nearest") : renamed.get(chosen.toLowerCase()) === face.family.toLowerCase() ? "alias" : WAY[resolution.compatibility] ?? "replacement";
    const key = `${faceId(chosen, weight, italic)}\u0000${id}`;
    const row = rows.get(key) ?? { chosen, weight, italic, drawn: face.family, drawnWeight: face.weight, drawnItalic: face.italic, how, compatibility: own ? "exact" : resolution.compatibility, slides: new Set() };
    const slide = slideOf(place);
    if (slide !== undefined) row.slides.add(slide + 1);
    rows.set(key, row);
  }
  const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  return [...rows.values()].map((row) => ({ ...row, slides: [...row.slides].sort((a, b) => a - b) })).sort((a, b) => order(a.chosen, b.chosen) || a.weight - b.weight || Number(a.italic) - Number(b.italic) || order(a.drawn, b.drawn));
}
