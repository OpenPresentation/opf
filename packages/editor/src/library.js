// CE-22: the records a library browser offers and how one is applied. A source says where records come from (the registered catalogs, the
// document, a web address); every record it holds is listed, searched and applied the same way. Applying goes through `switchDimension`'s
// patch, so a choice is one validated, undoable edit. No DOM; the browser is src/library-panel.js.
import { catalogKinds, catalogRecords, parseReference, sameRecord } from "@openpresentation/opf";
import { catalogRecordLabel, mergeCatalogs } from "./catalogs.js";
import { fetchGalleryJson } from "./galleries.js";
import { applyJsonPatch, OPFEditorError } from "./index.js";
import { prepareDimensionSwitch } from "./switches.js";

/** The kinds of record a library lists, and the dimension that applies each. */
export const LIBRARY_KINDS = Object.freeze({
  themes: "themes",
  colorSchemes: "color-schemes",
  fontSchemes: "font-schemes",
  layouts: "layouts",
  narratives: "narratives",
  audiences: "audiences",
  purposes: "purposes",
  tones: "tones",
});
const SLIDE_KINDS = new Set(["themes", "colorSchemes", "fontSchemes", "layouts"]);
const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const fail = (code, message, details) => new OPFEditorError(code, message, details);

/** Whether a kind can be applied to one slide; the others describe the whole presentation. */
export const appliesToSlide = (kind) => SLIDE_KINDS.has(kind);

/** The catalogs a host registered (an array, or a function that returns it). */
export function gallerySource(catalogs, { id = "gallery", label = "Gallery" } = {}) {
  return { id, label, load: () => mergeCatalogs(typeof catalogs === "function" ? catalogs() : catalogs) };
}

/** The records the open document embeds. */
export function documentSource({ id = "document", label = "This presentation" } = {}) {
  return { id, label, embedded: true, load: () => [] };
}

/**
 * A catalog at a web address: a catalog (`{ source, themes, ... }`) or an OPF document, whose embedded groups are listed. It is read once, on
 * first use, without credentials; a failed read is tried again the next time.
 */
export function urlSource(url, { id = url, label, fetch } = {}) {
  let loaded;
  return {
    id,
    label: label ?? new URL(url).hostname,
    load({ signal } = {}) {
      loaded ??= fetchGalleryJson(url, { fetch, signal }).then((data) => catalogsFrom(data, url)).catch((error) => {
        loaded = undefined;
        throw error;
      });
      return loaded;
    },
  };
}

function catalogsFrom(data, url) {
  const groups = isObject(data?.catalogs) ? Object.values(data.catalogs) : [data];
  const catalogs = groups.filter(isObject).map((group) => {
    const kinds = catalogKinds.filter((kind) => isObject(group[kind])).map((kind) => [kind, group[kind]]);
    return kinds.length ? { source: typeof group.source === "string" && group.source ? group.source : url, ...Object.fromEntries(kinds) } : undefined;
  }).filter(Boolean);
  if (!catalogs.length) throw fail("empty-library", "This address holds no OPF catalog records.", { url });
  // An embedded `custom` group has no source: keep records of the same source together, the first of an id winning.
  const bySource = new Map();
  for (const { source, ...kinds } of catalogs) {
    const known = bySource.get(source) ?? { source };
    for (const [kind, records] of Object.entries(kinds)) known[kind] = { ...records, ...known[kind] };
    bySource.set(source, known);
  }
  return [...bySource.values()];
}

const searchText = (text) => String(text).toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();

function entry(source, kind, id, record, extra) {
  const label = catalogRecordLabel(record, id);
  const description = [record.summary, record.description].find((text) => typeof text === "string" && text) ?? "";
  const words = [label, id, description, record.type, ...(Array.isArray(record.keywords) ? record.keywords : [])].filter((word) => typeof word === "string");
  return Object.freeze({ key: JSON.stringify([source.id, kind, extra.reference ?? extra.catalog.source, id]), kind, id, label, description, record, sourceId: source.id, search: searchText(words.join(" ")), ...extra });
}

/** The records of one kind in one source. Rejects when the source cannot be read. */
export async function listLibrary(presentation, source, kind, { signal } = {}) {
  if (!Object.hasOwn(LIBRARY_KINDS, kind)) throw fail("unknown-library-kind", `Unknown record kind: ${kind}. Use one of ${Object.keys(LIBRARY_KINDS).join(", ")}.`, { kind });
  if (source.embedded)
    return catalogRecords(presentation, kind).map(({ id, record, reference }) => entry(source, kind, id, record, { reference }));
  const loaded = await source.load({ signal });
  return [loaded].flat().filter(isObject).flatMap((catalog) =>
    Object.entries(isObject(catalog[kind]) ? catalog[kind] : {}).filter(([, record]) => isObject(record)).map(([id, record]) => entry(source, kind, id, record, { catalog })));
}

/** The records whose name, id, description or keywords contain every word of the query. */
export function searchLibrary(records, query) {
  const words = searchText(query).split(" ");
  return records.filter((record) => words.every((word) => record.search.includes(word)));
}

function groupName(groups, source) {
  let base = "library";
  try {
    base = new URL(source).hostname.replace(/^www\./, "");
  } catch { /* not a URL: the plain name */ }
  base = base.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^[^a-z]+|-+$/g, "") || "library";
  let name = base;
  for (let n = 2; Object.hasOwn(groups, name) || name === "default" || name === "custom"; n += 1) name = `${base}-${n}`;
  return name;
}

// A record as a document holds it, as core's `embed` writes it.
const embedded = (record) => Object.fromEntries(Object.entries(structuredClone(record)).filter(([key]) => key !== "$schema" && key !== "id" && !key.startsWith("x-")));

// Copy a record of a catalog the host did not register, with the schemes its theme names, into a group of its own. The document's default
// catalog stays what it was, so the references already written keep their meaning.
function embedFrom(presentation, { kind, id, record, catalog }) {
  const groups = isObject(presentation.catalogs) ? presentation.catalogs : {};
  const found = Object.entries(groups).find(([name, group]) => name !== "default" && name !== "custom" && isObject(group) && group.source === catalog.source);
  const name = found?.[0] ?? groupName(groups, catalog.source);
  const group = structuredClone(found?.[1] ?? { source: catalog.source });
  const add = (recordKind, recordId, value) => {
    const kinds = (group[recordKind] ??= {});
    if (Object.hasOwn(kinds, recordId)) {
      if (!sameRecord(kinds[recordId], value))
        throw fail("library-record-differs", `This presentation already has another version of ${catalogRecordLabel(value, recordId)}. Use that one, or update it from its catalog first.`, { group: name, kind: recordKind, id: recordId });
      return;
    }
    kinds[recordId] = embedded(value);
  };
  add(kind, id, record);
  if (kind === "themes") {
    for (const [field, schemes] of [["colorScheme", "colorSchemes"], ["fontScheme", "fontSchemes"]]) {
      const reference = typeof record[field] === "string" ? record[field] : record[field]?.id;
      const parsed = parseReference(reference);
      if (parsed && !parsed.group && isObject(catalog[schemes]?.[parsed.id])) add(schemes, parsed.id, catalog[schemes][parsed.id]);
    }
  }
  const patches = !isObject(presentation.catalogs)
    ? [{ op: "add", path: "/catalogs", value: { [name]: group } }]
    : [{ op: found ? "replace" : "add", path: `/catalogs/${name}`, value: group }];
  return { patches, reference: `${name}:${id}` };
}

/**
 * The patch that applies one record to the deck, or to a slide with `slideIndex`. A record the document can already name is only
 * referenced; one from another catalog is embedded with it. `changed` is false when the document has it already.
 */
export function prepareLibraryRecord(presentation, record, { slideIndex, catalogs, ...options } = {}) {
  const { kind, id } = record;
  const dimension = LIBRARY_KINDS[kind];
  if (!dimension) throw fail("unknown-library-kind", `Unknown record kind: ${kind}.`, { kind });
  if (kind === "layouts" && slideIndex === undefined) throw fail("library-needs-slide", "Choose the slide this layout is for.", { kind });
  const registered = mergeCatalogs(catalogs);
  let reference = record.reference;
  let embedPatches = [];
  if (reference === undefined) {
    const known = catalogRecords(presentation, kind, { catalogs: registered }).find((found) => found.id === id && found.source === record.catalog.source && sameRecord(found.record, record.record));
    if (known) reference = known.reference;
    else ({ patches: embedPatches, reference } = embedFrom(presentation, record));
  }
  const base = embedPatches.length ? applyJsonPatch(presentation, embedPatches) : presentation;
  const prepared = prepareDimensionSwitch(base, dimension, reference, { ...options, catalogs: registered, ...(SLIDE_KINDS.has(kind) && slideIndex !== undefined ? { slideIndex } : {}) });
  return { ...prepared, reference, patches: prepared.changed ? [...embedPatches, ...prepared.patches] : [] };
}

/** Apply one record to the session as ONE undoable step (`meta.source: "library"`). */
export function applyLibraryRecord(editor, record, { meta, ...options } = {}) {
  if (typeof editor?.applyPatch !== "function") throw fail("invalid-editor", "Expected an editor session created by createEditorSession.");
  const { presentation: _presentation, patches, ...summary } = prepareLibraryRecord(editor.presentation, record, { ...options, catalogs: mergeCatalogs(editor.catalogs, options.catalogs) });
  if (!patches.length) return { ...summary, presentation: editor.presentation, patches: [], inversePatches: [], validation: editor.validation };
  return { ...editor.applyPatch(patches, { ...meta, source: meta?.source ?? "library", dimension: summary.dimension, scope: summary.scope }), ...summary };
}
