// Plain words for the changes `deckChanges` lists: a line for each one, and a short summary of them all.
import { parsePointer } from "@openpresentation/opf/patch";

/** The kinds of content a slide or block can hold, with the words a person uses for them. */
const CONTENT = {
  text: "text", list: "list", bullets: "bullets", image: "picture", video: "video", audio: "audio", icon: "icon", views: "views", embed: "embed", model: "3D model", chart: "chart",
  table: "table", code: "code", metric: "metric", quote: "quote", timeline: "timeline", diagram: "diagram", shape: "shape", math: "equation", blocks: "group",
};
export const CONTENT_KEYS = new Set(Object.keys(CONTENT));

/** The kind of content a slide or block holds (`text`, `chart`, ...), or undefined for one with only a title. */
export const contentKeyOf = (value) => Object.keys(value ?? {}).find((key) => CONTENT_KEYS.has(key));

const FIELDS = {
  title: "title", subtitle: "subtitle", tag: "tag", notes: "speaker notes", layout: "layout", design: "design", composition: "arrangement", background: "background",
  header: "header", footer: "footer", section: "section", hidden: "hidden setting", transition: "transition", name: "deck name", description: "deck description",
  audience: "audience", narrative: "narrative", purpose: "purpose", tone: "tone", language: "language", speakers: "speakers", catalogs: "catalog records", slides: "slides",
  theme: "theme", colorScheme: "color scheme", fontScheme: "font scheme", assets: "files", datasets: "datasets", datasources: "data sources", variables: "variables",
};
const ENTRIES = { assets: "file", datasets: "dataset", datasources: "data source", variables: "variable", icons: "icon" };
/** `fontScheme` is "font scheme" when no better word is listed. */
const wordsFor = (key) => FIELDS[key] ?? CONTENT[key] ?? key.replace(/([a-z])([A-Z])/gu, "$1 $2").toLowerCase();
const VERBS = { added: "added", removed: "removed", moved: "moved", changed: "changed" };
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Text a person would recognize the value by, cut to `limit` characters; "" when the value has no short text. */
export function valueText(value, limit = 80) {
  let text = "";
  if (typeof value === "string") text = value;
  else if (typeof value === "number" || typeof value === "boolean") text = String(value);
  else if (Array.isArray(value)) {
    // Text runs read as one sentence, list items as a list.
    const runs = value.length > 0 && value.every((entry) => typeof entry === "string" || (typeof entry?.text === "string" && !Array.isArray(entry.text)));
    const isRuns = runs && value.some((entry) => typeof entry !== "string") && value.some((entry) => /^\s|\s$/u.test(typeof entry === "string" ? entry : entry.text));
    text = runs ? value.map((entry) => (typeof entry === "string" ? entry : entry.text)).join(isRuns ? "" : ", ") : value.slice(0, 20).map((entry) => valueText(entry, limit)).filter(Boolean).join(", ");
  } else if (value && typeof value === "object") {
    for (const key of ["title", "text", "what", "label", "name", "value", "alt", "list", "events"]) {
      if (value[key] === undefined) continue;
      text = valueText(value[key], limit);
      if (text) break;
    }
  }
  text = text.replace(/\s+/gu, " ").trim();
  const letters = [...text];
  return letters.length > limit ? `${letters.slice(0, limit - 1).join("").trimEnd()}…` : text;
}

/** A slide's block in words: `Chart "Sales by region"`, or `Chart` when it has no short text. */
export function blockName(block, limit = 32) {
  const key = contentKeyOf(block), text = valueText(block?.[key], limit);
  return `${capital(CONTENT[key] ?? "block")}${text ? ` "${text}"` : ""}`;
}

/** One change in words: `{ label, before, after }`, such as `{ label: "Title changed", before: "Sales", after: "Sales in 2026" }`. */
export function describeChange(change) {
  const tokens = parsePointer(change.path), last = tokens.at(-1);
  const texts = { before: valueText(change.before), after: valueText(change.after) };
  if (change.keys) {
    const from = contentKeyOf(change.before), to = contentKeyOf(change.after);
    return { label: `${capital(wordsFor(from))} replaced with ${wordsFor(to)}`, before: valueText(change.before[from]), after: valueText(change.after[to]) };
  }
  let what;
  if (change.property) what = tokens.length === 2 && ENTRIES[tokens[0]] ? `${ENTRIES[tokens[0]]} "${last}"` : tokens.length === 2 && tokens[0] === "design" ? `deck ${wordsFor(last)}` : wordsFor(last);
  else if (tokens.length === 2) what = "slide";
  else what = CONTENT[contentKeyOf(change.after ?? change.before)] ?? "block";
  return { label: `${capital(what)} ${VERBS[change.type]}`, ...texts };
}

const count = (number, one, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;
const sentenceList = (parts) => (parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);

/**
 * A short summary of `changes` in plain words, for the top of a comparison or a message to a colleague:
 * "2 slides added, 1 slide removed and 3 slides edited. The deck's theme changed."
 */
export function changesSummary(changes) {
  if (!changes.length) return "The two versions are the same.";
  const slides = { added: new Set(), removed: new Set(), moved: new Set(), edited: new Set() }, deck = [];
  for (const change of changes) {
    if (!change.slide) { deck.push(change); continue; }
    slides[!change.property && !change.keys && parsePointer(change.path).length === 2 ? change.type : "edited"].add(change.slide);
  }
  const parts = Object.entries(slides).filter(([, ids]) => ids.size).map(([verb, ids]) => `${count(ids.size, "slide")} ${verb}`);
  const sentences = parts.length ? [`${sentenceList(parts)}.`] : [];
  // Files and data that came with a slide are part of that slide's change.
  const needed = new Set(changes.flatMap((change) => change.needs));
  const own = deck.filter((change) => !needed.has(change.id));
  if (own.length > 3) sentences.push(`${own.length} settings of the whole deck changed.`);
  else sentences.push(...own.map((change) => `${describeChange(change).label}.`));
  return sentences.join(" ") || "Only files and data changed.";
}
