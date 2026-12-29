import { selectionFamilyGroup } from "./font-selection.js";
import { sha256Bytes } from "./sha256.js";
import { embeddedFace } from "./embedded-face.js";
import bidiFactory from "bidi-js";
import { create } from "fontkit";
import { FONT_COMPATIBILITY, disabledFeaturesFor } from "./font-compatibility.js";
import { adjustedFontSize, createScriptFonts, hasSymbolNotation, openTypeLanguage, scriptFontAliases, sizeAdjustFor } from "./script-fonts.js";
import { fontPolicyFor } from "@openpresentation/opf/font-policy";
import { hasPolicyWeightFaces, policyWeightFace } from "./weight-faces.js";
import { ENGINE_DEFAULT_FONT_SCHEME } from "@openpresentation/opf/composition";
import { BUNDLED_FONT_MANIFEST } from "./font-manifest.js";
import { SYMBOL_SCRIPT, isSymbolEncodedFamily, symbolEncodingFamily, symbolPreviewFaces } from "./symbol-fonts.js";

// The font registry the loaders (`loadFonts` in fonts-node.js and fonts-browser.js) build: faces in, one text measurement out.
// It is not a public entry point; callers load fonts with `loadFonts` and read `handle.registry`. `/fonts` (fonts.js) re-exports
// the data and helpers a host may read.
export class OPFFontError extends Error {
  constructor(code, message, details = {}) { super(message); this.name = "OPFFontError"; this.code = code; this.details = details; }
}
const bidi = bidiFactory();
const key = (family, weight, italic) => `${family.toLowerCase()}:${weight}:${!!italic}`;
function validFamily(family) {
  if (typeof family !== "string" || !family.trim() || /[\u0000-\u001f"'\\<>;]/.test(family)) throw new OPFFontError("invalid-font-family", "Font family must be a nonempty plain name.");
  return family;
}
// The open families load with the office pack (loadFonts({pack:"office"})).

const packageFor = family => BUNDLED_FONT_MANIFEST.packages.find(pkg=>pkg.renamedFrom?.toLowerCase()===family.toLowerCase() || pkg.faces.some(face=>face.family.toLowerCase()===family.toLowerCase()));
const packFor = family => { const pack = packageFor(family)?.pack; return pack==="open" ? "office" : pack; };
const percent = value => `${(value*100).toFixed(1)}%`;
/** FF-31: say why a family has no face and what the caller can do, from the OPF font policy. */
function unavailableFontError(family, style, policy) {
  const row = fontPolicyFor(family), details = {path:style.path, fontFamily:family, substitutionPolicy:policy};
  const hook = `supply licensed '${family}' font files (loadFonts({faces}))`;
  if (!row) return new OPFFontError("font-unavailable", `No local font face for '${family}'. '${family}' is not in the OPF font policy table, so there is no declared replacement: ${hook}, add an alias, or set fallbackFamily.`, {...details, licenseClass:"unknown"});
  Object.assign(details, {licenseClass:row.licenseClass});
  if (!row.replacement) {
    const pack = packFor(family), npm = pack === "scripts" ? packageFor(family) : undefined;
    const how = npm ? `; install ${npm.name}@${npm.version} (an optional npm package of the 'scripts' font pack)` : pack ? `; load the '${pack}' font pack` : undefined;
    return new OPFFontError("font-unavailable", `No local font face for '${family}'. '${family}' is ${row.licenseClass === "open" ? `openly licensed (${row.license})` : row.license}${how ??  `; no pinned renderer pack ships it yet, so supply its font files (for example from @expo-google-fonts/${family.toLowerCase().replace(/ +/g,"-")})`}.`, {...details, ...(pack?{pack}:{}), ...(npm?{package:npm.name, version:npm.version}:{})});
  }
  const {family:replacement, compatibility, measured} = row.replacement;
  const candidates = [replacement, ...(row.alternates ?? [])], packs = [...new Set(candidates.map(packFor).filter(Boolean))];
  Object.assign(details, {replacement, replacementCompatibility:compatibility, candidates, ...(packs.length?{packs}:{}), ...(measured?{measured}:{}), ...(row.replacement.decision?{decision:row.replacement.decision}:{})});
  const delta = measured ? ` (measured mean width difference ${percent(measured.meanAbsWidthDelta)}, max ${percent(measured.maxAbsWidthDelta)})` : " (not measured against the real font)";
  const owner = `'${family}' is ${row.license} and OPF never bundles or embeds it.`;
  if (compatibility === "visual" && policy !== "visual")
    return new OPFFontError("font-unavailable", `No local font face for '${family}'. ${owner} Its declared replacement ${replacement} is visual only${delta}, which substitutionPolicy '${policy}' does not allow. Pass substitutionPolicy: 'visual' to preview with ${candidates.join(" or ")}, or ${hook}. The PPTX names '${family}' either way.`, details);
  if (policy === "none")
    return new OPFFontError("font-unavailable", `No local font face for '${family}'. ${owner} Its declared ${compatibility} replacement is ${replacement}${delta}; substitutionPolicy 'none' does not allow it. Pass substitutionPolicy: '${compatibility}', or ${hook}.`, details);
  return new OPFFontError("font-unavailable", `No local font face for '${family}'. ${owner} None of its replacements (${candidates.join(", ")}) is loaded${packs.length ? `; load the ${packs.map(pack=>"'"+pack+"'").join(" or ")} font pack` : ""}, or ${hook}. The PPTX names '${family}' either way.`, details);
}
/** Local font files only. The caller explicitly chooses aliases and fallback. */
// opf-render#125: fontkit 2.0.4 caches one Glyph per glyph id (font._glyphs) with the code points of the call that created it, and
// its layout reads the input's code points back from that cache (glyphsForString -> getGlyph(id, [codePoint]) -> GlyphInfo). A glyph
// first reached another way keeps other code points: a composite outline (run.bbox for outlineBounds, glyph.path) reaches its
// components with none, and a substitution's output carries its input's. Noto Sans Bengali draws ra (U+09B0) with the nukta glyph
// (U+09BC) as a component, so once any outline with ra was bounded, a later run with a nukta shaped the nukta as an unknown
// character, the Indic shaper broke its cluster and inserted a dotted circle (0.51 em each): the measured width of a string
// depended on what the process had measured before. Every request for a glyph with code points now gets a glyph that carries
// exactly those (a view of the cached glyph when they differ), so shaping is a function of the text alone. The PDF writer's own
// faces do the same (pdf-fonts.js parseFace).
const codePointsPinned = new WeakSet();
export function pinGlyphCodePoints(font) {
  if (codePointsPinned.has(font) || typeof font?.getGlyph !== "function") return font;
  codePointsPinned.add(font);
  const getGlyph = font.getGlyph.bind(font);
  font.getGlyph = (id, codePoints = []) => {
    const glyph = getGlyph(id, codePoints);
    if (!glyph || !codePoints.length) return glyph;
    const cached = glyph.codePoints;
    if (cached?.length === codePoints.length && codePoints.every((codePoint, index) => cached[index] === codePoint)) return glyph;
    const view = Object.create(glyph);
    view.codePoints = [...codePoints];
    return view;
  };
  return font;
}

/**
 * The face a registry draws for `family` (a validated concrete family: theme tokens are already resolved) in `style`, chosen
 * from `faces` ({family, familyGroup, weight, italic, fallbackOnly?, scripts?}) under the substitution policy, aliases and
 * fallback family, or an OPFFontError when none applies. Shared by the registry's resolution and by the lazy loader's face
 * planning (lazy-fonts.js), so the browser loads exactly the faces Node would draw with everything loaded.
 */
// DD-29: the families of the engine default font scheme, and the base pack face that previews them visually when they are not held.
const DEFAULT_SCHEME_FAMILIES = new Set([ENGINE_DEFAULT_FONT_SCHEME.heading, ENGINE_DEFAULT_FONT_SCHEME.body].filter(family => typeof family === "string" && !fontPolicyFor(family)?.replacement).map(family => family.toLowerCase()));
export const DEFAULT_SCHEME_VISUAL_ALTERNATE = "Roboto";

// The named face where loaded, else its policy stand-in at the declared weight; undefined leaves the family's own resolution.
function pickWeightFace(findFamily, named, style, policy) {
  const italic = !!style.italic;
  const choose = (pool, extra) => {
    let available = pool.filter(face => face.italic === italic), styleFallback = false;
    // PowerPoint slants an upright-only face (Arial Black has no italic); the preview does the same where substitution is visual.
    if (!available.length && italic && policy === "visual") { available = pool.filter(face => !face.italic); styleFallback = available.length > 0; }
    if (!available.length) return undefined;
    available.sort((a, b) => Math.abs(a.weight - named.weight) - Math.abs(b.weight - named.weight) || a.weight - b.weight);
    return {face: available[0], styleFallback, via: "weight-face", weightFace: named.face, ...extra};
  };
  const own = choose(findFamily(named.face).filter(face => !face.fallbackOnly), {compatibility: "exact"});
  if (own) return {...own, ...(own.styleFallback ? {compatibility: "visual"} : {})};
  const replacement = fontPolicyFor(named.face)?.replacement;
  if (!replacement?.family || replacement.weight !== named.weight) return undefined;
  return choose(findFamily(replacement.family).filter(face => !face.fallbackOnly && face.weight === named.weight), {compatibility: "visual", standIn: replacement.family,
    rule: {requestedFamily: named.face, substitutes: [replacement.family], compatibility: "visual", substituteIndex: 0, ...(replacement.measured ? {measured: replacement.measured} : {}),
      note: `The font policy's stand-in for '${named.face}' at weight ${named.weight}: about as wide, another design. Load '${named.face}' to draw it exactly.`}});
}

/** Whether `family` at an author's `weight` draws as `faceFamily`: its named weight face, or that face's stand-in. */
function weightFaceDraws(family, weight, faceFamily) {
  const named = policyWeightFace(family, weight), drawn = faceFamily.toLowerCase();
  return !!named && (named.face.toLowerCase() === drawn || fontPolicyFor(named.face)?.replacement?.family?.toLowerCase() === drawn);
}
export function pickFace(faces, family, style, {policy = "none", aliases = new Map(), fallbackFamily} = {}) {
  const findFamily = name => faces.filter(face=>face.family.toLowerCase()===name.toLowerCase() || face.familyGroup.toLowerCase()===name.toLowerCase());
  const weight = style.fontWeight ?? 400;
  let matching = findFamily(family), compatibility = "exact", rule, targetWeight = weight, styleFallback = false, via = "family", encoding;
  // FR-13: an author's weight that the family has only as a named face (Arial 900 is Arial Black), when no loaded face of the family has
  // that weight itself, draws that face or its stand-in (POLICY_WEIGHT_FACES). A strict registry (policy none) keeps the family's own.
  // A style the registry already resolved to the family's replacement (Arial to Arimo) names the family as sourceFontFamily (resolveStyle).
  const source = style.sourceFontFamily && (style.sourceFontFamily.toLowerCase() === family.toLowerCase() || fontPolicyFor(style.sourceFontFamily)?.replacement?.family?.toLowerCase() === family.toLowerCase()) ? style.sourceFontFamily : family;
  const named = policy !== "none" && style.requestedWeight !== undefined && style.requestedWeight === weight ? policyWeightFace(source, weight) : undefined;
  const holds = pool => pool.some(face => !face.fallbackOnly && face.weight === weight && face.italic === !!style.italic);
  if (named && !holds(matching) && !holds(findFamily(source))) {
    const picked = pickWeightFace(findFamily, named, style, policy);
    if (picked) return picked;
  }
  // FF-45: a symbol-encoded family (Symbol, Wingdings, Wingdings 2, Wingdings 3, Webdings) whose own face is not loaded
  // draws the Unicode equivalent of each code with the first loaded open symbol face (symbol-fonts.js: Noto Sans Symbols 2,
  // Noto Sans Symbols, Noto Sans Math, or the office pack's Noto Sans). The resolved style carries the encoding so the
  // planner maps every character; the PPTX keeps the family and the original codes. Without any such face the caller's
  // fallback family applies, else the request fails as before (font-encoding-required) and names the pack to load.
  if (!matching.length && isSymbolEncodedFamily(family)) {
    for (const candidate of symbolPreviewFaces(family)) { const pool = findFamily(candidate); if (pool.length) { matching = pool; break; } }
    if (matching.length) { compatibility = "visual"; via = "encoding"; encoding = symbolEncodingFamily(family); }
    else if (!fallbackFamily) throw new OPFFontError("font-encoding-required", `Font '${family}' is symbol-encoded and no open symbol face is loaded: load the symbol faces (loadFonts with scripts: ['${SYMBOL_SCRIPT}'], or scripts: 'auto' with the presentation) or supply '${family}' itself.`, {path:style.path,fontFamily:family,scripts:[SYMBOL_SCRIPT],faces:[...symbolPreviewFaces(family)]});
  }
  if (!matching.length && aliases.has(family.toLowerCase())) {
    matching = findFamily(aliases.get(family.toLowerCase())); compatibility = "visual"; via = "alias";
  }
  if (!matching.length && policy!=="none") {
    const candidate = FONT_COMPATIBILITY.find(entry=>entry.requestedFamily.toLowerCase()===family.toLowerCase());
    const tier = candidate?.compatibility==="metric" && !candidate.weights.includes(weight) ? "visual" : candidate?.compatibility;
    // A declared visual replacement is used in visual mode, and in metric mode only when the
    // policy keeps it as a metric-mode fallback (Cambria -> Caladea); it is still reported visual.
    // In metric mode the fallback applies only where the pre-FF-31 metric rule did: the declared
    // replacement at weights 400 and 700, normal or italic, with an exact face weight.
    const metricFallback = policy!=="visual" && candidate?.metricModeFallback===true && [400,700].includes(weight);
    const allowVisual = policy==="visual" || metricFallback;
    // FR-13: in metric mode an author's weight (the run or block `weight` key, `requestedWeight`) that the metric row does not
    // declare (300, 600) draws the declared replacement's nearest weight, reported visual. It is what the role family's own face
    // gave such a run already, now without first needing that face, so a registry holding only the planned faces draws as one
    // holding them all. A style without an author's weight still throws in metric mode, as before.
    const nearestWeight = policy==="metric" && candidate?.compatibility==="metric" && tier==="visual" && style.requestedWeight!==undefined;
    if (candidate && (allowVisual || tier==="metric" || nearestWeight)) {
      // A weight-named family keeps its lighter base weight. Native bold on Light/Semilight
      // is a modest emphasis, not the Bold face of the parent family (LH-177).
      const wanted = candidate.weight ? (weight>=600 ? candidate.weight<400 ? 400 : Math.max(candidate.weight,700) : candidate.weight) : weight;
      for (const [index, substitute] of candidate.substitutes.entries()) {
        // Only the declared replacement can carry the row's metric claim; an alternate is visual.
        const substituteTier = index===0 ? tier : "visual";
        if (substituteTier==="visual" && !(policy==="visual" || (metricFallback || nearestWeight) && index===0)) continue;
        const exactWeight = (substituteTier==="metric" || policy!=="visual") && !(nearestWeight && index===0);
        const pool = findFamily(substitute).filter(face=>!face.fallbackOnly && (!exactWeight || face.weight===weight));
        let available = pool.filter(face=>face.italic===!!style.italic);
        // Visual replacements without the requested style draw the other one and say so.
        if (!available.length && substituteTier==="visual" && policy==="visual" && pool.length) { available = pool.filter(face=>!face.italic); styleFallback = available.length>0; }
        if (available.length) { matching=available; compatibility=substituteTier; rule={...candidate, substituteIndex:index}; targetWeight=wanted; via="replacement"; break; }
      }
    }
  }
  // DD-29: the engine default font scheme's families are open and bundled as themselves, so the policy declares no replacement for
  // them. A registry that does not hold them (the base pack is Roboto only) draws them, under the visual policy, with its Roboto:
  // their declared visual alternate, reported as a visual substitution. So a deck that names no font scheme renders with
  // loadFonts({ substitutionPolicy: 'visual' }); under the metric and none policies it still fails explicitly.
  if (!matching.length && policy==="visual" && DEFAULT_SCHEME_FAMILIES.has(family.toLowerCase())) {
    const pool = findFamily(DEFAULT_SCHEME_VISUAL_ALTERNATE).filter(face=>!face.fallbackOnly);
    let available = pool.filter(face=>face.italic===!!style.italic);
    if (!available.length && pool.length) { available = pool.filter(face=>!face.italic); styleFallback = available.length>0; }
    if (available.length) { matching=available; compatibility="visual"; via="replacement"; rule={requestedFamily:family,substitutes:[DEFAULT_SCHEME_VISUAL_ALTERNATE],compatibility:"visual",substituteIndex:0,note:`Approximate appearance; expect reflow against the real font. The engine default font scheme's visual alternate; load '${family}' (the office pack, or its bundled faces) to draw it exactly.`}; }
  }
  // FF-45: Cambria Math previews with STIX Two Math (the math pack, loaded as a script face: the alias above resolves it
  // under every policy). Without the pack the policy error below names the pack; the former `math-font-required` failure is gone.
  if (!matching.length && fallbackFamily) { matching=findFamily(fallbackFamily); compatibility="generic"; via="fallback"; }
  if (!matching.length) throw unavailableFontError(family, style, policy);
  const styled = styleFallback ? matching : matching.filter(face=>face.italic===!!style.italic);
  // Script replacement faces have no italics; use upright glyphs and advances. RR-17 (FF-41): so does a visual preview of a
  // single-style display face (Anton, Bebas Neue: the families Impact and the open font schemes name), reported visual; PowerPoint
  // synthesizes the slant of such a face too, so the advances agree and the preview no longer refuses the deck. A strict registry
  // (policy none) still reports font-style-unavailable.
  if (!styled.length && style.italic && matching.length && (matching.every(face=>face.scripts) || policy==="visual" && matching.every(face=>!face.italic))) { if (compatibility!=="generic") compatibility="visual"; }
  else matching = styled;
  if (!matching.length) throw new OPFFontError("font-style-unavailable", `No ${style.italic ? "italic" : "upright"} face for '${family}'.`, {path:style.path});
  matching.sort((a,b)=>Math.abs(a.weight-targetWeight)-Math.abs(b.weight-targetWeight) || a.weight-b.weight);
  const face = matching[0];
  if ((face.weight!==targetWeight || styleFallback) && compatibility!=="generic") compatibility="visual";
  return {face, compatibility, rule, styleFallback, via, ...(encoding ? {encoding} : {})};
}

export function createFontRegistry(entries, options = {}, {allowEmpty = false, controls} = {}) {
  if (!Array.isArray(entries) || !entries.length && !allowEmpty) throw new OPFFontError("empty-font-registry", "Supply at least one font file.");
  const makeFace = entry => {
    if (!(entry.data instanceof Uint8Array)) throw new OPFFontError("invalid-font-data", "Font data must be a Uint8Array.");
    const data = new Uint8Array(entry.data);
    let font;
    try { font = create(data, entry.postscriptName); } catch (error) { throw new OPFFontError("invalid-font-data", error.message); }
    if (!font?.layout || !font.unitsPerEm) throw new OPFFontError("font-collection", "Select one font from a collection with postscriptName.");
    pinGlyphCodePoints(font);
    const family = validFamily(entry.family ?? font.familyName);
    // OpenType groups Medium/SemiBold/ExtraBold under a preferred family, while
    // retaining separate legacy families for four-style native font selectors.
    // An explicit caller rename owns its namespace and must not add this alias.
    const familyGroup = validFamily(selectionFamilyGroup(font, entry.family ?? family));
    const linking = font['OS/2']?.fsSelection ?? font.head?.macStyle;
    const fontFace = linking && typeof linking.bold === 'boolean' && typeof linking.italic === 'boolean'
      ? {family:validFamily(font.getName?.('fontFamily', 'en') ?? font.familyName ?? family),bold:linking.bold,italic:linking.italic} : undefined;
    const weight = entry.weight ?? 400;
    const italic = entry.italic ?? !!font.italicAngle;
    if (!Number.isInteger(weight) || weight < 1 || weight > 1000) throw new OPFFontError("invalid-font-weight", "Font weight must be between 1 and 1000.");
    const signature = String.fromCharCode(...data.subarray(0,4));
    const format = signature === "OTTO" ? "otf" : signature === "wOFF" ? "woff" : signature === "wOF2" ? "woff2" : "ttf";
    // Script replacement faces (FF-19) declare the ISO 15924 scripts they serve.
    const scripts = Array.isArray(entry.scripts) && entry.scripts.length ? Object.freeze(entry.scripts.map(String)) : undefined;
    // "used": a bundled face is embedded in an SVG only when the slide's text names its family.
    if (entry.embed !== undefined && entry.embed !== "always" && entry.embed !== "used") throw new OPFFontError("invalid-font-embed", "Font embed must be 'always' or 'used'.");
    // A fallback-only face (the default Noto Sans) serves glyph fallback and explicit requests by its own name,
    // but never stands in for another family, so loading it does not change what any other font previews with.
    return {family,familyGroup,fontFace,weight,italic,font,data,format,
      // The Node shaper is shared across handles: reuse its immutable font by content, never by a new byte-array identity.
      get hash() {
        const hash = Array.from(sha256Bytes(data), byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
        Object.defineProperty(this, "hash", {value: hash});
        return hash;
      },license:entry.license,embed:entry.embed,scripts,fallbackOnly:entry.fallbackOnly===true,cache:new Map()};
  };
  // The texts whose advance a face keeps. A deck measures some thousands (every word, and every line start tried), in more than one pass.
  const MAX_FACE_METRICS = 8192;
  let shaper, ownedShaper, ownedBackend = true;
  const faces = [], duplicates = new Set(), familySlots = new Map();
  // Bumped whenever the held faces or what selection reads of them (their scripts, fallbackOnly) change: addFaces, activateScriptFamilies.
  // A cache of selection results (lazyFontNames) compares this number instead of describing every face on every call.
  let generation = 0;
  // Adds faces atomically: every check runs before any face is registered.
  const register = added => {
    const ids = new Set(duplicates), slots = new Map(familySlots);
    for (const face of added) {
      const id = key(face.family,face.weight,face.italic);
      if (ids.has(id)) throw new OPFFontError("duplicate-font-face", `Duplicate face: ${id}`);
      ids.add(id);
    }
    for (const face of added) for (const family of new Set([face.family,face.familyGroup])) {
      const id=key(family,face.weight,face.italic),previous=slots.get(id);
      if(previous && previous!==face) throw new OPFFontError('ambiguous-font-face', `Multiple physical faces match '${family}' at weight ${face.weight}.`, {fontFamily:family,fontWeight:face.weight,italic:face.italic});
      slots.set(id,face);
    }
    faces.push(...added);
    generation++;
    for (const id of ids) duplicates.add(id);
    for (const [id,face] of slots) familySlots.set(id,face);
  };
  register(entries.map(makeFace));
  const substitutions = new Map();
  // Loaded script replacement faces stand in for the proprietary script fonts
  // they replace (Meiryo -> Noto Sans JP). Caller aliases take precedence.
  let aliases = new Map();
  const buildAliases = () => {
    const scriptAliases = scriptFontAliases(new Set(faces.filter(face=>face.scripts&&!face.fallbackOnly).map(face=>face.family)));
    aliases = new Map(Object.entries({...scriptAliases,...options.aliases}).map(([from,to])=>[validFamily(from).toLowerCase(),validFamily(to)]));
  };
  buildAliases();
  // Private loader control: a fallback first loaded for coverage may later be explicitly selected by a script font scheme.
  if (controls) controls.activateScriptFamilies = families => {
    const named = new Set(families.map(family=>family.toLowerCase()));
    let changed = false;
    for (const face of faces) if (face.fallbackOnly && named.has(face.family.toLowerCase())) { face.fallbackOnly = false; changed = true; }
    if (changed) { buildAliases(); substitutions.clear(); generation++; }
    return changed;
  };
  const policy = options.substitutionPolicy ?? "none";
  if (!["none","metric","visual"].includes(policy)) throw new OPFFontError("invalid-font-policy", "substitutionPolicy must be none, metric, or visual.");
  if (options.fallbackFamily) validFamily(options.fallbackFamily);
  // Text fitting asks for the same few faces thousands of times, and a selection filters and sorts every held face. So each successful
  // selection is kept until the faces or the aliases change. The key is all that pickFace reads of a style except its path, which only
  // an error carries (errors are not kept); a value of an unexpected type is selected afresh, as pickFace compares it strictly.
  const MAX_SELECTIONS = 1024, selections = new Map();
  let selectionsOf;
  const select = (family, style) => {
    const pick = () => pickFace(faces, family, style, {policy, aliases, fallbackFamily:options.fallbackFamily});
    const {requestedWeight, sourceFontFamily} = style;
    if (requestedWeight !== undefined && typeof requestedWeight !== "number" || sourceFontFamily !== undefined && typeof sourceFontFamily !== "string") return pick();
    if (selectionsOf?.generation !== generation || selectionsOf.aliases !== aliases) { selections.clear(); selectionsOf = {generation, aliases}; }
    const id = `${style.fontWeight ?? 400}|${!!style.italic}|${requestedWeight}|${family}\u0000${sourceFontFamily ?? ""}`;
    let picked = selections.get(id);
    if (!picked) {
      picked = pick();
      if (selections.size >= MAX_SELECTIONS) selections.clear();
      selections.set(id, picked);
    }
    return picked;
  };
  // `record: false` leaves no substitution behind: a question of the font preparation, not of a drawing.
  const resolve = (style, record = true) => {
    const requested = validFamily(style?.fontFamily);
    const weight = style.fontWeight ?? 400;
    if (!Number.isFinite(weight) || weight < 1 || weight > 1000) throw new OPFFontError("invalid-font-weight", "Font weight must be between 1 and 1000.");
    // DrawingML theme tokens are resolved before family lookup, never as literal fonts.
    const themeKey = {"+mj-lt":"majorLatin","+mn-lt":"minorLatin","+mj-ea":"majorEastAsia","+mn-ea":"minorEastAsia","+mj-cs":"majorComplexScript","+mn-cs":"minorComplexScript"}[requested.toLowerCase()];
    if (requested.startsWith("+") && !themeKey) throw new OPFFontError("unresolved-theme-font", `Unknown theme font '${requested}'.`, {path:style.path});
    const family = themeKey ? options.themeFonts?.[themeKey] : requested;
    if (!family || family.startsWith("+")) throw new OPFFontError("unresolved-theme-font", `Supply a concrete theme family for '${requested}'.`, {path:style.path});
    validFamily(family);
    const {face, compatibility, rule, styleFallback, via, encoding, weightFace, standIn} = select(family, style);
    // FF-31: `substitute` is true whenever the face is not the chosen family itself (policy
    // replacement, alias, script replacement or fallback). Exporters keep writing sourceFamily.
    const substitute = via!=="family", policyRow = substitute ? fontPolicyFor(family) : undefined;
    // RR-38: a policy row can scale its replacement's size (Arabic Typesetting -> Noto Naskh Arabic: 0.64) so measured and drawn
    // advances approximate the real font's. It holds only for the face the multiplier was measured on.
    const sizeAdjust = sizeAdjustFor(policyRow, face.family);
    const measured = rule?.measured && rule.substituteIndex===0 ? rule.measured : undefined;
    const resolution={requestedFamily:requested,sourceFamily:family,resolvedFamily:face.family,requestedWeight:weight,resolvedWeight:face.weight,italic:face.italic,compatibility,substitute,...(styleFallback?{styleFallback:true}:{}),...(face.fontFace?{fontFace:{...face.fontFace}}:{}),...(style.path?{path:style.path}:{}),...(rule?{source:rule.source,note:rule.note,...(rule.decision?{decision:rule.decision}:{})}:{}),...(measured?{measured:{...measured}}:{}),...(policyRow?{licenseClass:policyRow.licenseClass,availability:[...policyRow.availability]}:{}),...(sizeAdjust?{sizeAdjust}:{}),...(encoding?{symbolEncoding:encoding}:{}),...(weightFace?{weightFace}:{}),...(standIn?{standIn}:{})};
    if (record && (face.family.toLowerCase()!==family.toLowerCase() || face.weight!==weight || face.italic!==!!style.italic)) substitutions.set(JSON.stringify([requested,weight,!!style.italic,style.path]),resolution);
    return {face,resolution,alternate:via==="replacement"&&rule?.substituteIndex>0};
  };
  const resolveFace = style => resolve(style).face;
  const resolveStyle = style => resolvedStyle(style, true);
  const resolvedStyle = (style, record) => {
    const {face,resolution,alternate}=resolve(style,record),resolved={...style,fontFamily:face.family,fontWeight:face.weight,italic:face.italic};
    // A rich run's explicit bold flag must link from the named lightweight family, not its parent replacement.
    const sourceWeight = fontPolicyFor(resolution.sourceFamily)?.replacement?.weight;
    // FR-13: so does a family drawn with an alternate of its policy row (the declared replacement lacks the weight in this registry):
    // a run at an author's weight resolves the named family again and finds the declared replacement's nearest face.
    // FR-13: so does a family drawn with its named weight face or that face's stand-in (Arial at 900 drawn as Arial Black or Montserrat).
    // FR-13: and a substituted family the policy names weight faces of (Arial, drawn as Arimo), so a run at an author's weight inside it
    // (core builds the run's style from the resolved block style) still finds Arial Black (pickFace reads sourceFontFamily).
    if (resolution.substitute && (sourceWeight && sourceWeight<400 || alternate || resolution.weightFace || hasPolicyWeightFaces(resolution.sourceFamily))) resolved.sourceFontFamily=resolution.sourceFamily;
    else if (style.sourceFontFamily && fontPolicyFor(style.sourceFontFamily)?.replacement?.family===face.family) resolved.sourceFontFamily=style.sourceFontFamily;
    else if (style.sourceFontFamily && weightFaceDraws(style.sourceFontFamily, style.requestedWeight, face.family)) resolved.sourceFontFamily=style.sourceFontFamily;
    else delete resolved.sourceFontFamily;
    // Never carry a stale selection from a previously resolved style.
    delete resolved.fontFace;
    delete resolved.symbolEncoding;
    if(face.fontFace) resolved.fontFace={...face.fontFace};
    // FF-45: the planner maps a symbol-encoded family's codes (symbol-fonts.js); the face only lends its glyphs.
    if(resolution.symbolEncoding) resolved.symbolEncoding=resolution.symbolEncoding;
    // render#220: resolving a resolved style again keeps its encoding. Core composes each list paragraph from its block's resolved
    // style, so the item asks for the open symbol face (Noto Sans Symbols 2) by name; that face is the encoding's own, so the codes
    // still map. Any other family drops a stale encoding.
    else if(style.symbolEncoding && symbolPreviewFaces(style.symbolEncoding).some(name=>name.toLowerCase()===face.family.toLowerCase())) resolved.symbolEncoding=symbolEncodingFamily(style.symbolEncoding);
    return resolved;
  };
  const validateMeasurementInput = (text,size) => {
    if (typeof text!=='string'||!Number.isFinite(size)||size<=0) throw new OPFFontError('invalid-text-measurement','Text measurement requires a string and a positive finite font size.');
  };
  const checkGlyphCoverage = (face,text,style) => {
      if (options.strictGlyphs!==false) for(const character of text) {
        if (/\p{Default_Ignorable_Code_Point}/u.test(character)) continue;
        const code=character.codePointAt(0);
        if (!face.font.hasGlyphForCodePoint(code)) {
          // No loaded face has it: the script faces for this text are not loaded (glyph fallback needs a face to fall back to).
          const loadedElsewhere=faces.some(other=>other!==face&&other.font.hasGlyphForCodePoint(code));
          // DD-29: a symbol (U+2713 in Figtree) falls back to the open symbol faces; name them when none of them is loaded.
          const symbol=hasSymbolNotation(character)&&!faces.some(other=>other.scripts?.includes(SYMBOL_SCRIPT));
          const hint=symbol?" Glyph fallback draws a symbol from the open symbol faces, and none is loaded: load them (loadFonts with scripts: ['Zsym'], or scripts: 'auto' and the presentation, or fonts.ensure(presentation))."
            :loadedElsewhere?"":" No loaded font has it, so glyph fallback has no face to fall back to; if it is a script character, load that script's font (loadFonts with scripts: 'auto' and the presentation, or fonts.ensure(presentation)).";
          throw new OPFFontError("missing-glyph", `Font '${face.family}' cannot display U+${code.toString(16).toUpperCase()}.${hint}`, {path:style.path,fontFamily:face.family,character,...(loadedElsewhere?{}:{loadedFaceHasGlyph:false}),...(symbol?{scripts:[SYMBOL_SCRIPT]}:{})});
        }
      }
  };
  if (controls) {
    // Node-only preparation control. It never supplies geometry or populates metric caches.
    controls.probeGlyphs = (text,size,style) => { validateMeasurementInput(text,size); const {face}=resolve(style); checkGlyphCoverage(face,text,style); };
    controls.canProbeGlyphs = () => ownedBackend && shaper === ownedShaper;
    // Called only by the local fonts-node handoff after it attaches its own default outline adapter.
    controls.acceptOwnedShaper = () => { ownedShaper=shaper; ownedBackend=true; };
  }
  const metrics = (text,size,style,includeOutline=false) => {
    validateMeasurementInput(text,size);
    const {face,resolution}=resolve(style);
    // Automatic and explicit direction requests have separate keys. A cache hit
    // needs neither Unicode direction analysis nor OpenType language lookup.
    const directionKey = style.direction == null ? "auto" : `explicit:${style.direction}`;
    const key = `${directionKey}\u0000${style.lang ?? ""}\u0000${text}`;
    let value=face.cache.get(key);
    if (value===undefined) {
      checkGlyphCoverage(face,text,style);
    }
    if(value===undefined||includeOutline&&!Object.hasOwn(value,'outline')) {
      // A width-only entry is shaped again when its outline is first requested.
      const language = openTypeLanguage(style.lang);
      const direction = style.direction ?? (bidi.getEmbeddingLevels(text).paragraphs[0]?.level % 2 ? "rtl" : "ltr");
      // FF-31: features a policy row turns off in its replacement (Gelasio for Georgia: liga, clig), the
      // same ones the SVG output turns off, so measured and drawn advances agree.
      const off=disabledFeaturesFor(face.family),policyFeatures=off&&Object.fromEntries(off.map(tag=>[tag,false]));
      const shape=extra=>{const features=policyFeatures||extra?{...policyFeatures,...extra}:undefined;return language?face.font.layout(text,features,undefined,language):features?face.font.layout(text,features):face.font.layout(text);};
      let run;
      if (shaper) {
        try {
          const glyphs = shaper.shape(face, text, {direction, lang: style.lang, features: policyFeatures});
          let pen = 0, bounds = null;
          for (const glyph of glyphs) {
            if (includeOutline) {
              // Color/bitmap glyphs may have no fontkit outline (the em-box fallback below still applies).
              let box;
              try { box = face.font.getGlyph(glyph.gid).bbox; } catch { box = null; }
              if (box && [box.minX, box.minY, box.maxX, box.maxY].every(Number.isFinite) && box.width > 0 && box.height > 0) {
                const next = {minX: pen + glyph.xOffset + box.minX, maxX: pen + glyph.xOffset + box.maxX, minY: glyph.yOffset + box.minY, maxY: glyph.yOffset + box.maxY};
                bounds = bounds ? {minX: Math.min(bounds.minX, next.minX), maxX: Math.max(bounds.maxX, next.maxX), minY: Math.min(bounds.minY, next.minY), maxY: Math.max(bounds.maxY, next.maxY)} : next;
              }
            }
            pen += glyph.advance;
          }
          run = {positions: [{xAdvance: pen}], bbox: bounds && {...bounds, width: bounds.maxX - bounds.minX, height: bounds.maxY - bounds.minY}};
        } catch (error) {
          throw new OPFFontError("font-shaping-failed", `Font '${face.family}' cannot shape this text with HarfBuzz.`, {path:style.path,fontFamily:face.family,cause:error?.message});
        }
      } else try { run=shape(); }
      catch (error) { throw new OPFFontError("font-shaping-failed", `Font '${face.family}' cannot shape this text.`, {path:style.path,fontFamily:face.family,cause:error?.message}); }
      value={width:run.positions.reduce((total,position)=>total+position.xAdvance,0)/face.font.unitsPerEm,...value};
      if(includeOutline) {
        const unit=face.font.unitsPerEm;
        let bounds=null;
        // FF-45: fontkit reads COLR v0 layers only; a COLRv1 color face (Noto Color Emoji) has no outlines it can bound (its
        // glyf outlines are empty), so its ink box is the face's em box over the run: the color image fills the em square.
        try { bounds=run.bbox; } catch { bounds=null; }
        if(bounds&&[bounds.minX,bounds.minY,bounds.maxX,bounds.maxY].every(Number.isFinite)) value.outline={x:bounds.minX/unit,y:-bounds.maxY/unit,width:bounds.width/unit,height:bounds.height/unit};
        else if(face.font.directory?.tables?.COLR&&value.width>0) { const ascent=face.font.ascent/unit,descent=face.font.descent/unit; value.outline={x:0,y:-ascent,width:value.width,height:ascent-descent}; }
        else value.outline=null;
      }
      if (text.length<=2048) {
        if (face.cache.size>=MAX_FACE_METRICS&&!face.cache.has(key)) face.cache.delete(face.cache.keys().next().value);
        face.cache.set(key,value);
      }
    }
    // RR-38: the replacement is measured at its adjusted size, the one the SVG draws it at.
    return {value,scale:resolution.sizeAdjust??1};
  };
  const measure=(text,size,style)=>{const {value,scale}=metrics(text,size,style);return value.width*adjustedFontSize(size,scale===1?undefined:scale);};
  const outlineBounds=(text,size,style)=>{
    const {value,scale}=metrics(text,size,style,true),bounds=value.outline,drawn=adjustedFontSize(size,scale===1?undefined:scale);
    return bounds===null?null:{x:bounds.x*drawn,y:bounds.y*drawn,width:bounds.width*drawn,height:bounds.height*drawn};
  };
  // resolveFont lets exporters tell a substitute from the chosen family (FF-31). forScripts (opf#485) is the script planner core
  // validate asks for each slide's measurement, so its layout checks measure script runs in the faces this renderer draws.
  const textMeasurement={measure,resolveStyle,outlineBounds,resolveFont:style=>resolve(style).resolution};
  textMeasurement.forScripts=profile=>createScriptFonts(profile,textMeasurement).textMeasurement;
  const registry = {
    textMeasurement,
    // Attach the handle's outline shaper after its WASM loads. Earlier measurements must not survive the engine switch.
    setShaper(engine) {
      shaper = engine;
      // A public setter call is never a trusted Node-owned attachment.
      ownedBackend = false;
      for (const face of faces) face.cache.clear();
    },
    resolveFont(style) { return resolve(style).resolution; },
    clearSubstitutions() { substitutions.clear(); },
    get substitutions() { return [...substitutions.values()]; },
    // Faces flagged embed:"used" (the open pack, FF-31) are not in this eager list: they come with selectEmbeddedFonts (or the
    // `loadFonts` handle's embeddedFonts). Whichever list it is given, the SVG writer embeds a face only where its text draws it (RR-61).
    get embeddedFonts() { return embedded(face=>face.embed!=="used"); },
    /** Parsed face metadata in entry order, without encoding font bytes. */
    describeFaces: ({selection = false} = {})=>faces.map(face=>({family:face.family,weight:face.weight,italic:face.italic,...(selection?{familyGroup:face.familyGroup}:{}),...(face.scripts?{scripts:[...face.scripts]}:{}),...(face.fallbackOnly?{fallbackOnly:true}:{})})),
    /** Embedded faces for which `predicate({family,weight,italic,scripts})` holds; large script faces can be left to raster fontFiles. */
    selectEmbeddedFonts: predicate=>embedded(predicate),
    /** Every face as `{family, data}` (the bytes the registry measures with), for the browser PDF export to embed. */
    exportFaces: ()=>faces.map(face=>({family:face.family,data:face.data})),
    /** True when a loaded script-pack face has a glyph for the character (FF-19 glyph fallback planning). */
    scriptFacesCover: character => faces.some(face => face.scripts && face.font.hasGlyphForCodePoint(character.codePointAt(0))),
    /**
     * Register more faces in this registry (FF-19: script faces are added once a document needs
     * them). Atomic: on an error no face is added. Returns the added faces' metadata. Text
     * measurements planned before the call may not know the new faces; plan again afterwards.
     */
    addFaces(added) {
      if (!Array.isArray(added)) throw new OPFFontError("invalid-font-data", "addFaces requires an array of font entries.");
      const made = added.map(makeFace);
      register(made);
      buildAliases();
      substitutions.clear();
      return made.map(face=>({family:face.family,weight:face.weight,italic:face.italic,...(face.scripts?{scripts:[...face.scripts]}:{})}));
    },
  };
  // Not part of the public registry (like fontNames): the number lazyFontNames compares to know the face pool changed.
  Object.defineProperty(registry, "facesGeneration", { get: () => generation });
  // What `textMeasurement.resolveStyle` answers, without recording a substitution: the analysis's real-metrics pass (lazy-fonts.js).
  Object.defineProperty(registry, "previewStyle", { value: style => resolvedStyle(style, false) });
  return registry;
  function embedded(predicate) { return faces.filter(face=>predicate({family:face.family,weight:face.weight,italic:face.italic,scripts:face.scripts,embed:face.embed,fallbackOnly:face.fallbackOnly})).map(face=>embeddedFace({family:face.family,weight:face.weight,italic:face.italic,...(face.license ? {license:face.license} : {}),...(face.embed ? {embed:face.embed} : {})},face)); }
}
