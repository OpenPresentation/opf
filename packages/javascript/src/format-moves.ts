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
  segments.at(-2) === "shapes" || (segments.at(-1) === "style" && segments.length > 1) || (owner.shape !== undefined && owner.image === undefined) || owner.path !== undefined;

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
  falseToNone("overlay", "the image background's overlay", (segments, owner) => owner.type === "image" && segments.at(-1) === "background" && segments.at(-2) === "design"),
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
  const places: { at: readonly string[]; key?: string }[] = [
    ...(segments.length ? [{ at: segments.slice(0, -1), key: segments.at(-1)! }] : []),
    ...(union ? [{ at: segments }] : []),
  ];
  for (const { at, key } of places) {
    const owner = readAt(document, at);
    if (!isRecord(owner)) continue;
    // Each move is offered on its own, on the document as it stands; `fix` applies the next one in its next round.
    for (const entry of table) {
      const moved = entry.at(at, owner) ? entry.move(owner) : undefined;
      if (moved && (key === undefined || moved.keys.includes(key))) return { ...moved, patch: ownerPatch(owner, moved.value, at) };
    }
  }
  return undefined;
}
