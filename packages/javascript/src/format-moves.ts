/**
 * Settings an earlier OPF release wrote in another place or form, one entry per move, in one table that has three readers:
 *
 *   validation  says where the setting went and offers the safe fix (moveRepair, called by schema-fixes.ts);
 *   `opf fix`   applies that fix, on a deck, a catalog record or this repository's own files;
 *   import      rewrites the records a PowerPoint file stores (renameRecordKeys in renamed-keys.ts).
 *
 * A move that only one of them knew would lose content silently: a stored record that does not validate is dropped, and the importer falls
 * back to the shapes it sees. So a move is written once, as a function from the old object to the new one. The fix's JSON Patch is the
 * difference of the two (ownerPatch), never written by hand.
 *
 * A plain rename of one key belongs in KEY_RENAMES (renamed-keys.ts), which the same three readers share. Internal module.
 */
import type { Finding, JsonPatchOperation } from "./generated/types/finding.js";
import { isRecord, pointerOf, readAt } from "./finding-text-util.js";
import { shapeNameOf } from "./block-settings.js";
import { IMAGE_SOURCE } from "./image-source.js";
import { DARK_BACKGROUND_LUMINANCE, normalizeHexColor } from "./color.js";
import { luminance } from "./legible-color.js";

type Rec = Record<string, unknown>;

/** Reference pixels in points (a point is 4/3 of a pixel at a 720-pixel short edge), without the noise of a binary fraction. */
export const pointsOf = (pixels: number): number => Math.round(pixels * 750000) / 1e6;

/** The numbers a deck of OPF 0.36 or earlier wrote as a composition's `minFontSize` and `maxFontSize`: reference pixels then, points now. */
export function pixelTextSizes(document: unknown): { path: string; value: number }[] {
  const found: { path: string; value: number }[] = [];
  const walk = (value: unknown, segments: string[]): void => {
    if (value === null || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      if (key === "extensions" || (key === "datasets" && !segments.length)) continue;
      const path = [...segments, key];
      if (segments.at(-1) === "composition" && (key === "minFontSize" || key === "maxFontSize") && typeof child === "number") found.push({ path: pointerOf(path), value: child });
      else walk(child, path);
    }
  };
  walk(document, []);
  return found;
}

/** What a move does to one object that uses the old form. */
export interface Moved {
  /** The old keys it rewrites: a finding at one of them is answered by this move. */
  keys: string[];
  /** Where the old keys sit inside the one object `keys` names (a color scheme's roles, moved with the design that holds them). */
  inner?: string[];
  /** The object in the new form (a copy; the old one is never changed). */
  value: Rec;
  /** The fix's id and title, and the finding's message and help. */
  id: string;
  title: string;
  message: string;
  help: string;
  /** Whether the new form can draw differently (FindingFix `changesDrawing`). */
  changesDrawing?: true;
}

/** One move: `at` says which objects can hold the old form (by the path of the object), `move` rewrites one, or says it has none. */
export interface FormatMove {
  at: (segments: readonly string[], owner: Rec) => boolean;
  move: (owner: Rec) => Moved | undefined;
}

/**
 * OPF 0.38 (cleanup B): a key 0.37 wrote beside its partner that moved into the partner's object form: a reference line's labelPosition
 * (label: { text, position }), a header or footer zone's dateFormat (date: { format }, with { value, format } for a written date) and a
 * connector's fromSite and toSite (from: { id, site }, to: { id, site }). `wrap` turns the partner's old value into the object, or gives
 * undefined when the partner is absent or takes no object (the moved key then meant nothing and is only removed).
 */
const folded = (key: string, into: string, field: string, at: FormatMove["at"], wrap: (value: unknown) => Rec | undefined): FormatMove => ({
  at,
  move(owner) {
    if (owner[key] === undefined) return undefined;
    const { [key]: old, ...rest } = owner, partner = owner[into];
    const object = isRecord(partner) ? (Object.hasOwn(partner, field) ? undefined : partner) : wrap(partner);
    return {
      keys: [key],
      value: object ? { ...rest, [into]: { ...object, [field]: old } } : rest,
      id: object ? "fold-into-object" : `remove:${key}`,
      title: object ? `Move to ${into}.${field}` : `Delete ${key}`,
      message: `"${key}" is now ${into}.${field} (OPF 0.38).`,
      help: `OPF 0.38 moved ${key} into ${into}: { ${field} }. ${object ? "It draws the same; the fix moves it." : `Here ${into} takes no ${field}, so ${key} did nothing; the fix removes it.`}`,
    };
  },
});

/** OPF 0.38 (cleanup B, B9): `false` no longer switches something off; "none" does, as everywhere else in OPF. */
const falseToNone = (key: string, name: string, at: FormatMove["at"]): FormatMove => ({
  at,
  move: (owner) => owner[key] !== false ? undefined : {
    keys: [key],
    value: { ...owner, [key]: "none" },
    id: "false-to-none",
    title: 'Write "none"',
    message: `${name} is "none" when it is off, not false (OPF 0.38).`,
    help: `OPF 0.38 writes "off" as "none" everywhere: ${name} is "none", not false. It draws the same.`,
  },
});

/** A font scheme (a design's or theme's `fontScheme`, an embedded record, a record file) or its `eastAsian` or `complexScript` fonts. */
const isFontFamilies: FormatMove["at"] = (segments, owner) => {
  const scheme = segments.at(-1) === "eastAsian" || segments.at(-1) === "complexScript" ? segments.slice(0, -1) : segments;
  return scheme.at(-1) === "fontScheme" || (scheme.at(-2) === "fontSchemes" && scheme.at(-4) === "catalogs") || (scheme.length === 0 && !Array.isArray(owner.slides));
};
const inDesign: FormatMove["at"] = (segments) => segments.at(-1) === "design";
const inConnector: FormatMove["at"] = (segments) => segments.at(-1) === "connector";
const inZone: FormatMove["at"] = (segments) => segments.at(-2) === "header" || segments.at(-2) === "footer";
const idObject = (value: unknown): Rec | undefined => (typeof value === "string" ? { id: value } : undefined);

/** FR-15 (anchor): what replaced the one-direction `anchor` of a layout record, a split and a region. */
export const ANCHOR_HELP = "An anchor places an object and names its two directions: { \"x\": start | center | end | stretch, \"y\": top | middle | bottom | stretch } on a block, a group, a composition, a layout record, a split and a body region (a heading region takes { \"y\": top | middle | bottom }). It replaced the one-direction anchor there (\"middle\" is { \"y\": \"middle\" }). The text inside a shape, an overlay shape or a table cell is placed by verticalAlign instead.";
/** FR-15: what replaced the one-direction `anchor` of a box that holds text. */
export const VERTICAL_ALIGN_HELP = "The text inside a shape, an overlay shape or a table cell sits up and down by verticalAlign: \"top\", \"middle\" or \"bottom\" (OPF 0.37 wrote it anchor). anchor places objects: on a shape block, anchor { x, y } places the shape in its cell.";

const DIRECTIONS: readonly unknown[] = ["top", "middle", "bottom"];
/** Whether an object's 0.37 `anchor` placed its text: an overlay shape (`shapes/n`), a table cell's style, or a shape block. */
const holdsText = (segments: readonly string[], owner: Rec): boolean =>
  segments.at(-2) === "shapes" || (segments.at(-1) === "style" && segments.length > 1) || (typeof owner.shape === "string" && owner.image === undefined) || owner.path !== undefined;

/** The slots a role of a color scheme could mean before 0.40: accents have one, the rest a dark and a light one (PowerPoint's color map). */
const ROLE_SLOTS: Readonly<Record<string, string | { dark: string; light: string }>> = Object.freeze({
  primary: "accent1",
  secondary: "accent2",
  accent: "accent3",
  background: { dark: "dark1", light: "light1" },
  surface: { dark: "dark2", light: "light2" },
  text: { dark: "dark1", light: "light1" },
  textSecondary: { dark: "dark2", light: "light2" },
});

/** Whether a role's color is brighter than `limit` (relative luminance); undefined for one that is not set or not a color. */
const brighter = (color: unknown, limit: number): boolean | undefined => {
  const hex = normalizeHexColor(color);
  return hex === undefined ? undefined : luminance(hex) > limit;
};

/** The slot that takes `role` of `scheme`: a dark color goes into a dark slot. A text color is the opposite of the ground written beside it. */
function slotOfRole(role: string, scheme: Rec): string {
  const slots = ROLE_SLOTS[role]!;
  if (typeof slots === "string") return slots;
  const lightGround = (key: string) => brighter(scheme[key], DARK_BACKGROUND_LUMINANCE);
  if (role === "background" || role === "surface") return lightGround(role) ?? true ? slots.light : slots.dark;
  const ground = lightGround("surface") ?? lightGround("background");
  return (ground === undefined ? brighter(scheme[role], 0.3) ?? false : !ground) ? slots.light : slots.dark;
}

/**
 * Whether the object at `segments` is a content block, a slide or an overlay entry: what 0.39 wrote a shape's or a picture's settings on.
 * A map of catalog records is not one: its keys are ids, and the layouts "image" and "path" are two records.
 */
const holdsContent: FormatMove["at"] = (segments) => !["surface", "card", "chip", "shape", "image", "connector", "background", "marker", "layouts"].includes(segments.at(-1) ?? "") && segments.at(-3) !== "catalogs";
/** The settings of a shape, which 0.39 wrote beside `shape` (or beside `path`, an outline of its own). */
export const SHAPE_SETTINGS: readonly string[] = ["adjust", "aspectRatio", "fill", "stroke", "opacity", "style", "rotate", "flip", "verticalAlign", "padding", "textDirection", "textCurve", "alt", "decorative", "link", "shadow", "innerShadow", "glow", "softEdge", "reflection", "blur"];
/** The settings of a picture, which 0.39 wrote beside `image`, in the order `image` lists them. */
export const PICTURE_SETTINGS: readonly string[] = ["alt", "decorative", "fit", "focus", "aspectRatio", "shape", "adjust", "path", "stroke", "opacity", "recolor", "overlay", "placement", "portrait"];
/** Whether a `path` is an outline (SVG path data, alone or with its viewBox), and not some other object's path. */
const isOutline = (path: unknown): boolean => typeof path === "string" ? /^\s*m\s*[-+.\d]/i.test(path) : isRecord(path) && typeof path.d === "string";
const CONNECTOR_SETTINGS = ["adjust", "stroke", "alt", "decorative"];
const written = (owner: Rec, keys: readonly string[]): string[] => keys.filter((key) => owner[key] !== undefined);
const picked = (owner: Rec, keys: readonly string[]): Rec => Object.fromEntries(keys.map((key) => [key, owner[key]]));
/** `owner` without `gone`, with `key` replaced where it stood (or added at the end). */
const withValue = (owner: Rec, gone: readonly string[], key: string, value: unknown): Rec => {
  const kept = Object.entries(owner).filter(([name]) => name === key || !gone.includes(name)).map(([name, old]): [string, unknown] => [name, name === key ? value : old]);
  return Object.fromEntries(Object.hasOwn(owner, key) ? kept : [...kept, [key, value]]);
};
const words = (keys: readonly string[]): string => keys.map((key) => `"${key}"`).join(", ");
/** The outline of a frame (a picture, a surface, a card) from 0.39's `shape`, `adjust` and `path`. */
const frameOutline = (owner: Rec, fallback: string): unknown => {
  if (owner.path !== undefined && owner.shape === undefined) return { path: owner.path };
  if (owner.adjust === undefined) return owner.shape;
  return { name: owner.shape ?? fallback, adjust: owner.adjust };
};
/** The rewriting of settings that moved into the object they set, which draws the same. */
const nested = (keys: string[], value: Rec, into: string, what: string): Moved => ({
  keys,
  value,
  id: "fold-into-object",
  title: `Move into ${into}`,
  message: `${words(keys)} ${keys.length > 1 ? "belong" : "belongs"} inside "${into}" (OPF 0.40).`,
  help: `OPF 0.40 writes every setting of ${what} inside "${into}". It draws the same; the fix moves ${keys.length > 1 ? "them" : "it"}.`,
});

/** `owner` with the key `from` replaced, in its place, by `into`; the keys in `without` go. */
const keyAt = (owner: Rec, from: string, into: Rec, without: readonly string[]): Rec =>
  Object.fromEntries(Object.entries(owner).flatMap(([key, value]) => key === from ? Object.entries(into) : without.includes(key) ? [] : [[key, value]]));

const BACKGROUND_SLOTS: readonly unknown[] = ["light1", "light2", "dark1", "dark2"];
/** What 0.39 wrote as `{ "type": ... }` in the form a shape's fill has; undefined for a value of no known type. */
function backgroundOf(old: Rec): unknown {
  const { type, ...rest } = old, slot = rest.slot ?? rest.color, plain = rest.opacity === undefined || rest.opacity === 1;
  // A slot's name alone is the theme's own background, which a variant replaces; as `color` it is a fill, as it was with type "solid".
  if (type === "theme" || type === "solid") return slot === undefined ? undefined : !plain ? { color: slot, opacity: rest.opacity } : type === "solid" && BACKGROUND_SLOTS.includes(slot) ? { color: slot } : slot;
  if (type === "pattern") return rest;
  // Before 0.40 a background's gradient without an angle ran left to right; a gradient now runs top to bottom everywhere.
  if (type === "gradient") return isRecord(rest.gradient) ? { ...rest, gradient: rest.gradient.angle === undefined ? { angle: 0, ...rest.gradient } : rest.gradient } : undefined;
  if (type !== "image") return undefined;
  // `tone` was 0.36's appearance, and `overlay: false` 0.37's "none": the picture's keys move once, so they are written new here.
  const { tone, appearance = tone, textPlacement, ...settings } = rest, picture: Rec = settings.overlay === false ? { ...settings, overlay: "none" } : settings;
  const outside = { ...(appearance === undefined ? {} : { appearance }), ...(textPlacement === undefined ? {} : { textPlacement }) };
  if (Object.keys(picture).length === 1 && !Object.keys(outside).length && typeof picture.src === "string" && IMAGE_SOURCE.test(picture.src)) return picture.src;
  return { image: Object.keys(picture).length === 1 ? picture.src : picture, ...outside };
}
/** 0.39's `inset: true` was the slide's own padding, which is 4.5% of 1280 reference pixels unless the slide sets another. */
const INSET_PIXELS = 57.6;

export const FORMAT_MOVES: readonly FormatMove[] = Object.freeze([
  {
    // FR-15: the 0.37 `anchor` string of a box that holds text placed the text. With a verticalAlign beside it, a person decides.
    at: (segments, owner) => DIRECTIONS.includes(owner.anchor) && holdsText(segments, owner) && !Object.hasOwn(owner, "verticalAlign"),
    move({ anchor, ...rest }) {
      return {
        keys: ["anchor"],
        value: { ...rest, verticalAlign: anchor },
        id: "use-vertical-align",
        title: `Write verticalAlign ${String(anchor)}`,
        message: `The text's place is written verticalAlign "${String(anchor)}" since OPF 0.38 (0.37 wrote anchor "${String(anchor)}"); run opf fix, which rewrites it and draws the same.`,
        help: VERTICAL_ALIGN_HELP,
      };
    },
  },
  {
    // FR-15: everywhere else (a layout record, a split, a region) it placed the content, up and down.
    at: (segments, owner) => DIRECTIONS.includes(owner.anchor) && !holdsText(segments, owner),
    move: (owner) => ({
      keys: ["anchor"],
      value: { ...owner, anchor: { y: owner.anchor } },
      id: "use-anchor-y",
      title: `Write anchor { y: ${String(owner.anchor)} }`,
      message: `anchor is written { "y": "${String(owner.anchor)}" } since OPF 0.38 (0.37 wrote "${String(owner.anchor)}"); run opf fix, which rewrites it and draws the same.`,
      help: ANCHOR_HELP,
    }),
  },
  folded("labelPosition", "label", "position", (segments) => segments.at(-2) === "referenceLines", (value) => (typeof value === "string" ? { text: value } : undefined)),
  folded("dateFormat", "date", "format", inZone, (value) => (value === true ? {} : typeof value === "string" ? { value } : undefined)),
  folded("fromSite", "from", "site", inConnector, idObject),
  folded("toSite", "to", "site", inConnector, idObject),
  ...["logo", "watermark", "header", "footer"].map((key) => falseToNone(key, `design.${key}`, inDesign)),
  falseToNone("overlay", "the background picture's overlay", (segments) => segments.at(-1) === "image" && segments.at(-2) === "background"),
  {
    // OPF 0.40: the same word switches the default catalog off.
    at: (segments) => segments.length === 1 && segments[0] === "catalogs",
    move: (owner) => owner.default !== false ? undefined : {
      keys: ["default"],
      value: { ...owner, default: "none" },
      id: "false-to-none",
      title: 'Write "none"',
      message: 'catalogs.default is "none" when a bare id takes no catalog, not false (OPF 0.40).',
      help: 'OPF 0.40 writes "off" as "none" here too. A bare id still resolves only in the records the document embeds.',
    },
  },
  {
    // OPF 0.38 (cleanup B, B10): a chart's `dataLabels` true and false are the words "all" and "none".
    at: (segments) => segments.at(-1) === "chart",
    move(owner) {
      const old = owner.dataLabels;
      if (typeof old !== "boolean") return undefined;
      const word = old ? "all" : "none";
      return {
        keys: ["dataLabels"],
        value: { ...owner, dataLabels: word },
        id: "boolean-to-word",
        title: `Write "${word}"`,
        message: `dataLabels is "${word}" when it is ${old} (OPF 0.38).`,
        help: `OPF 0.38 writes a chart's dataLabels as a word: "all" for true, "none" for false ("highlighted" labels the highlighted marks only). It draws the same.`,
      };
    },
  },
  {
    // OPF 0.38 (cleanup B): a code block's highlight list moved into highlight: { lines }.
    at: (segments) => segments.at(-1) === "code",
    move: (owner) => !Array.isArray(owner.highlight) ? undefined : {
      keys: ["highlight"],
      value: { ...owner, highlight: { lines: owner.highlight } },
      id: "wrap-in-object",
      title: "Move to highlight.lines",
      message: "A code block's highlight is now highlight: { lines } (OPF 0.38).",
      help: "OPF 0.38 moved a code block's list of marked lines into highlight: { lines }; the lines are unchanged. It draws the same; the fix moves the list.",
    },
  },
  {
    // OPF 0.40: a font scheme names its families by role only. PowerPoint's `major` and `minor` said the same as `heading` and `body`.
    at: isFontFamilies,
    move(owner) {
      const old = [["major", "heading"], ["minor", "body"]].filter(([from]) => owner[from!] !== undefined) as [string, string][];
      if (!old.length) return undefined;
      const names = new Map(old), both = old.filter(([, to]) => owner[to] !== undefined);
      // The role won over the pair before 0.40 too, so a pair key beside its role had no effect.
      const value = Object.fromEntries(Object.entries(owner).flatMap(([key, family]) => !names.has(key) ? [[key, family]] : owner[names.get(key)!] === undefined ? [[names.get(key)!, family]] : []));
      const list = (at: 0 | 1) => old.map((pair) => `"${pair[at]}"`).join(" and ");
      return {
        keys: old.map(([from]) => from),
        value,
        id: "font-roles",
        title: `Write ${list(1)}`,
        message: `A font scheme's ${list(0)} ${old.length > 1 ? "are" : "is"} written ${list(1)} (OPF 0.40)${both.length ? `; this object has both, and ${both.map(([, to]) => `"${to}"`).join(" and ")} already won` : ""}.`,
        help: 'OPF 0.40 has one name for each font of a scheme: heading, body, accent and code. PowerPoint\'s names "major" (heading) and "minor" (body) are gone. It draws the same; the fix renames them.',
      };
    },
  },
  {
    // OPF 0.40: a color scheme sets its slots and its named colors. Content still names a role ("primary"); the role is always a slot.
    at: (_segments, owner) => isRecord(owner.colorScheme),
    move(owner) {
      const scheme = owner.colorScheme as Rec, roles = Object.keys(ROLE_SLOTS).filter((role) => scheme[role] !== undefined);
      if (!roles.length) return undefined;
      const slotOf = (role: string) => slotOfRole(role, scheme);
      // A slot written beside its role stays (and the first of two roles for one slot): charts, content that names the slot and the PowerPoint theme already used it.
      const moved = roles.filter((role, index) => scheme[slotOf(role)] === undefined && !roles.slice(0, index).some((other) => slotOf(other) === slotOf(role))), dropped = roles.filter((role) => !moved.includes(role));
      const same = !moved.length && dropped.every((role) => normalizeHexColor(scheme[role]) === normalizeHexColor(scheme[slotOf(role)]));
      const kept = Object.entries(scheme).flatMap(([key, value]) => !roles.includes(key) ? [[key, value]] : moved.includes(key) ? [[slotOf(key), value]] : []);
      // A dark background color made the slide dark. In a slot it no longer says so; the variant does.
      const variant = roles.includes("background") && slotOf("background") === "dark1" && owner.background === undefined && owner.variant === undefined ? { variant: "dark1" } : {};
      const names = roles.map((role) => `"${role}"`).join(", "), slots = roles.map((role) => `"${slotOf(role)}"`).join(", ");
      return {
        keys: ["colorScheme"],
        inner: roles,
        value: { ...owner, colorScheme: Object.fromEntries(kept), ...variant },
        id: "role-to-slot",
        title: `Write ${slots}${"variant" in variant ? ' and variant "dark1"' : ""}`,
        message: `A color scheme sets ${names} as ${slots} (OPF 0.40)${dropped.length ? `; ${dropped.map((role) => `"${slotOf(role)}"`).join(", ")} is set here already and stays` : ""}.`,
        help: "OPF 0.40 color schemes set the 12 slots PowerPoint has and the six named colors. A role is always one of the slots: primary, secondary and accent are accent1 to accent3; background, surface, text and textSecondary are light1, light2, dark1 and dark2 on a light slide, and dark1, dark2, light1 and light2 on a dark one. Content can still name a role. The slot also colors charts, tables and everything else that uses it, so slides can look different after the fix.",
        ...(same && !("variant" in variant) ? {} : { changesDrawing: true as const }),
      };
    },
  },
  {
    // OPF 0.40: a composition's text size limits are in points, as every other font size of the format (a point is 4/3 reference pixels).
    at: (_segments, owner) => typeof owner.minFontSizePx === "number" || typeof owner.maxFontSizePx === "number",
    move(owner) {
      const keys = (["min", "max"] as const).filter((limit) => typeof owner[`${limit}FontSizePx`] === "number" && !Object.hasOwn(owner, `${limit}FontSize`));
      if (!keys.length) return undefined;
      const renamed = new Map(keys.map((limit) => [`${limit}FontSizePx`, `${limit}FontSize`]));
      return {
        keys: [...renamed.keys()],
        value: Object.fromEntries(Object.entries(owner).map(([key, value]) => (renamed.has(key) ? [renamed.get(key), pointsOf(value as number)] : [key, value]))),
        id: "use-points",
        title: `Write ${[...renamed.values()].join(" and ")} in points`,
        message: `${[...renamed].map(([from, to]) => `${from} is now ${to}`).join(", ")}, in points (OPF 0.40).`,
        help: "OPF 0.40 writes every text size in points. A point is 4/3 of the reference pixels these keys used, so minFontSizePx: 16 is minFontSize: 12. The fix converts the numbers, and the slide draws the same.",
      };
    },
  },
  {
    // OPF 0.40: a table names its shared data as a chart does, in `data`.
    at: (segments) => segments.at(-1) === "table",
    move(owner) {
      if (typeof owner.dataset !== "string" || owner.data !== undefined) return undefined;
      const { dataset, fields, ...rest } = owner;
      return {
        keys: ["dataset", "fields"],
        value: { data: { dataset, ...(fields === undefined ? {} : { fields }) }, ...rest },
        id: "wrap-in-data",
        title: "Move to data",
        message: "A table's dataset and fields are now data: { dataset, fields } (OPF 0.40).",
        help: "OPF 0.40 writes a table's shared data the way a chart does: data: { dataset, fields }. It draws the same; the fix moves both keys.",
      };
    },
  },
  {
    // OPF 0.40: a chart's axis titles sit in the axis they name.
    at: (segments) => segments.at(-1) === "chart",
    move(owner) {
      const { axisTitles, ...rest } = owner;
      if (!isRecord(axisTitles)) return undefined;
      const axes: Rec = isRecord(rest.axes) ? { ...rest.axes } : {};
      for (const name of ["category", "value", "secondary"]) {
        const title = axisTitles[name], axis = axes[name];
        if (title === undefined || (isRecord(axis) && axis.title !== undefined)) continue;
        axes[name] = { title, ...(isRecord(axis) ? axis : {}) };
      }
      return {
        keys: ["axisTitles"],
        value: keyAt(owner, "axisTitles", Object.keys(axes).length ? { axes } : {}, ["axes"]),
        id: "wrap-in-axes",
        title: "Move to axes",
        message: "A chart's axisTitles is now axes, with the title inside each axis (OPF 0.40).",
        help: 'OPF 0.40 describes each axis in one place: axes: { value: { title: "Revenue" } }. It draws the same; the fix moves the titles.',
      };
    },
  },
  {
    // OPF 0.40: how a combo chart draws a series sits in the series' own entry.
    at: (segments) => segments.at(-1) === "chart",
    move(owner) {
      const names = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((name): name is string => typeof name === "string"))] : [];
      const lines = names(owner.lineSeries), secondary = names(owner.secondaryAxis), keys = ["lineSeries", "secondaryAxis"].filter((key) => Array.isArray(owner[key]));
      if (!keys.length) return undefined;
      const series: unknown[] = Array.isArray(owner.series) ? [...owner.series] : [];
      for (const name of new Set([...lines, ...secondary])) {
        const at = series.findIndex((entry) => isRecord(entry) && entry.name === name), entry = at < 0 ? {} : series[at] as Rec;
        const next = { name, ...(lines.includes(name) ? { draw: "line" } : {}), ...(secondary.includes(name) ? { axis: "secondary" } : {}), ...entry };
        if (at < 0) series.push(next); else series[at] = next;
      }
      return {
        keys,
        value: keyAt(owner, keys[0]!, series.length ? { series } : {}, ["series", ...keys]),
        id: "list-in-series",
        title: "Move to series",
        message: `${words(keys)} ${keys.length > 1 ? "are" : "is"} now series, with one entry for each series it names (OPF 0.40).`,
        help: 'OPF 0.40 says how a combo chart draws a series in one place: series: [{ name: "Margin", draw: "line", axis: "secondary" }]. A series without an entry is drawn as before. It draws the same; the fix moves the names.',
      };
    },
  },
  {
    // OPF 0.40: 28 shape names DrawingML abbreviates are spelled out, wherever a shape name is taken.
    at: (segments, owner) => typeof owner.shape === "string" || (segments.at(-1) === "shape" && typeof owner.name === "string"),
    move(owner) {
      const key = typeof owner.shape === "string" ? "shape" : "name", old = owner[key] as string, name = shapeNameOf(old);
      if (name === old) return undefined;
      return {
        keys: [key],
        value: { ...owner, [key]: name },
        id: "spell-out-shape",
        title: `Write "${name}"`,
        message: `The shape "${old}" is written "${name}" (OPF 0.40).`,
        help: "OPF 0.40 spells out the shape names PowerPoint's file format abbreviates. It draws the same shape, and PowerPoint still gets its own name for it.",
      };
    },
  },
  {
    // OPF 0.40: a shape's settings are written inside `shape`. An outline of the author's own (`path`) is one of them.
    at: (segments, owner) => holdsContent(segments, owner) && owner.image === undefined && owner.connector === undefined && !Array.isArray(owner.blocks) && (typeof owner.shape === "string" || isRecord(owner.shape) || isOutline(owner.path) || (owner.type === "shape" && owner.shape === undefined)),
    move(owner) {
      if (isRecord(owner.shape)) {
        // A setting written beside the new form joins it. With another value of it inside, a person decides.
        const inside = owner.shape, beside = written(owner, SHAPE_SETTINGS).filter((key) => inside[key] === undefined);
        return beside.length ? nested(beside, withValue(owner, beside, "shape", { ...inside, ...picked(owner, beside) }), "shape", "a shape") : undefined;
      }
      const named = typeof owner.shape === "string", settings = written(owner, SHAPE_SETTINGS), path = isOutline(owner.path);
      if (!settings.length && !path) return undefined;
      // With a name beside it the path was never drawn.
      const shape = { ...(named ? { name: owner.shape } : path ? { path: owner.path } : { name: "rectangle" }), ...picked(owner, settings) };
      return nested([...(path ? ["path"] : []), ...settings], withValue(owner, ["path", ...settings], "shape", settings.length || !named ? shape : owner.shape), "shape", "a shape");
    },
  },
  {
    // OPF 0.40: a picture's settings are written inside `image`.
    at: (segments, owner) => holdsContent(segments, owner) && owner.image !== undefined && !Array.isArray(owner.blocks),
    move(owner) {
      const keys = written(owner, PICTURE_SETTINGS);
      if (!keys.length) return undefined;
      const outline = frameOutline(owner, "rectangle"), image = isRecord(owner.image) ? owner.image : { src: owner.image };
      const settings = keys.filter((key) => !["decorative", "shape", "adjust", "path"].includes(key));
      // A picture that only decorates has an empty alt text; `decorative` won over a text beside it.
      const moved = { ...image, ...(outline === undefined ? {} : { shape: outline }), ...picked(owner, settings), ...(owner.decorative === true ? { alt: "" } : {}) };
      return nested(keys, withValue(owner, keys, "image", moved), "image", "a picture");
    },
  },
  {
    // OPF 0.40: a connector's line is written inside `connector`.
    at: (_segments, owner) => isRecord(owner.connector),
    move(owner) {
      const keys = written(owner, CONNECTOR_SETTINGS);
      return keys.length ? nested(keys, withValue(owner, keys, "connector", { ...(owner.connector as Rec), ...picked(owner, keys) }), "connector", "a connector") : undefined;
    },
  },
  {
    // OPF 0.40: the adjust handles of a surface's or a card's outline are written with its name.
    at: (segments) => segments.at(-1) === "surface" || segments.at(-1) === "card",
    move: (owner) => owner.adjust === undefined ? undefined : nested(["adjust"], withValue(owner, ["adjust"], "shape", frameOutline(owner, "roundedRectangle")), "shape", "an outline"),
  },
  {
    // OPF 0.40: and a surface's picture holds its own settings, as every picture does.
    at: (segments, owner) => segments.at(-1) === "surface" && owner.image !== undefined,
    move(owner) {
      const keys = written(owner, ["fit", "focus", "overlay"]);
      return keys.length ? nested(keys, withValue(owner, keys, "image", { ...(isRecord(owner.image) ? owner.image : { src: owner.image }), ...picked(owner, keys) }), "image", "a picture") : undefined;
    },
  },
  {
    // OPF 0.40: the room around a placed picture is a length, as every other distance.
    at: (segments, owner) => segments.at(-1) === "placement" && typeof owner.inset === "boolean",
    move(owner) {
      const { inset, ...rest } = owner;
      return {
        keys: ["inset"],
        value: inset ? { ...owner, inset: INSET_PIXELS } : rest,
        id: inset ? "inset-pixels" : "remove:inset",
        title: inset ? `Write inset ${INSET_PIXELS}` : "Delete inset",
        message: `A placed picture's inset is a number of reference pixels, not ${String(inset)} (OPF 0.40).`,
        help: `OPF 0.40 writes a placed picture's inset as a length: one number, or one for each side. ${inset ? `The fix writes ${INSET_PIXELS}, the slide padding inset: true stood for. A slide with a composition.padding of its own used that number instead; write it here.` : "Without inset the picture fills its band, as inset: false did."}`,
      };
    },
  },
  {
    // OPF 0.40: a background is written as a shape's fill is, without `type`.
    at: (_segments, owner) => isRecord(owner.background) && typeof owner.background.type === "string",
    move(owner) {
      const old = owner.background as Rec, value = backgroundOf(old);
      if (value === undefined) return undefined;
      return {
        keys: ["background"],
        inner: ["type"],
        value: { ...owner, background: value },
        id: "background-as-fill",
        title: "Write the background as a fill",
        message: `A background has no "type" (OPF 0.40): it is written as a shape's fill is, by the key that says what it is.`,
        help: 'OPF 0.40 writes a background as a color ("light1", "accent1", "#1E40AF"), an image source, or an object with one of color, gradient, pattern or image. It draws the same, except that a variant no longer replaces a see-through theme background; the fix rewrites it.',
        // A variant replaced a theme background with an opacity too; a color with an opacity is a fill, which it does not.
        ...(old.type === "theme" && isRecord(value) ? { changesDrawing: true as const } : {}),
      };
    },
  },
]);

/** The moves the object at `segments` still needs, each applied to the result of the one before. */
export function movesOf(owner: Rec, segments: readonly string[], table: readonly FormatMove[] = FORMAT_MOVES): Moved[] {
  const found: Moved[] = [];
  let current = owner;
  for (const entry of table) {
    if (!entry.at(segments, current)) continue;
    const moved = entry.move(current);
    if (!moved) continue;
    found.push(moved);
    current = moved.value;
  }
  return found;
}

/** `owner` in the current form; the same object when it needs no move. */
export const movedOwner = (owner: Rec, segments: readonly string[], table?: readonly FormatMove[]): Rec => movesOf(owner, segments, table).at(-1)?.value ?? owner;

/**
 * The JSON Patch that turns the object `before` at `segments` into `after`: keys that went are removed first, then new and changed ones are
 * written, going into an object both have so that a patch touches only what moved.
 */
export function ownerPatch(before: Rec, after: Rec, segments: readonly string[]): JsonPatchOperation[] {
  const removed: JsonPatchOperation[] = Object.keys(before).filter((key) => !Object.hasOwn(after, key)).map((key) => ({ op: "remove", path: pointerOf([...segments, key]) }));
  const written = Object.entries(after).flatMap(([key, value]): JsonPatchOperation[] => {
    const path = [...segments, key];
    if (!Object.hasOwn(before, key)) return [{ op: "add", path: pointerOf(path), value }];
    const old = before[key];
    if (old === value || JSON.stringify(old) === JSON.stringify(value)) return [];
    return isRecord(old) && isRecord(value) ? ownerPatch(old, value, path) : [{ op: "replace", path: pointerOf(path), value }];
  });
  return [...removed, ...written];
}

/**
 * The move that answers a schema finding of `document`, with its patch: the finding names one of the move's old keys, or (a union none of
 * whose forms fits) the object that holds them. Undefined when the finding is about something else.
 */
export function moveAt(finding: Finding, segments: readonly string[], document: unknown, table: readonly FormatMove[] = FORMAT_MOVES): (Moved & { patch: JsonPatchOperation[] }) | undefined {
  const union = finding.validation?.keyword === "oneOf" || finding.validation?.keyword === "anyOf";
  const places: { at: readonly string[]; key?: string; inner?: string }[] = [
    ...(segments.length ? [{ at: segments.slice(0, -1), key: segments.at(-1)! }] : []),
    ...(segments.length > 1 ? [{ at: segments.slice(0, -2), key: segments.at(-2)!, inner: segments.at(-1)! }] : []),
    ...(union ? [{ at: segments }] : []),
  ];
  for (const { at, key, inner } of places) {
    const owner = readAt(document, at);
    if (!isRecord(owner)) continue;
    // Each move is offered on its own, on the document as it stands; `fix` applies the next one in its next round.
    for (const entry of table) {
      const moved = entry.at(at, owner) ? entry.move(owner) : undefined;
      if (!moved) continue;
      const answers = key === undefined || (moved.keys.includes(key) && (inner !== undefined ? moved.inner?.includes(inner) === true : !moved.inner || union));
      if (answers) return { ...moved, patch: ownerPatch(owner, moved.value, at) };
    }
  }
  return undefined;
}
