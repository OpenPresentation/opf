/**
 * Shared id collection for slides, content payloads and (FR-02) the list items, bullets, timeline events and table rows inside them: one
 * document-wide namespace (matches @openpresentation/opf). Edit, move and reorder keep an id. A copy inside the document gets a new one
 * (remapSlideTreeIds); pasting from another document keeps an id that is free and replaces one that is taken (the same call). Splitting a
 * slide keeps every id on the part that holds the entry, and merging keeps the first slide's id (core splitSlide and mergeSlides).
 */

const MAX_COMPOSITION_DEPTH = 8;

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function visitContentPayloads(slide, slidePath, visit) {
  const walk = (payload, path, depth, ancestors) => {
    visit(payload, path);
    if (!Array.isArray(payload.blocks) || depth >= MAX_COMPOSITION_DEPTH || ancestors.includes(payload)) return;
    const nested = [...ancestors, payload];
    payload.blocks.forEach((block, index) => {
      if (isRecord(block)) walk(block, path ? `${path}.blocks.${index}` : `blocks.${index}`, depth + 1, nested);
    });
  };
  if (Array.isArray(slide?.blocks)) {
    slide.blocks.forEach((block, index) => {
      if (isRecord(block)) walk(block, slidePath ? `${slidePath}.blocks.${index}` : `blocks.${index}`, 0, []);
    });
  }
}

/** The entries of one payload (or slide) that can carry an id: items, bullets, timeline events, inline table rows. Dataset and chart rows are data. */
export function payloadEntries(payload) {
  if (!isRecord(payload)) return [];
  const timeline = Array.isArray(payload.timeline) ? payload.timeline : isRecord(payload.timeline) && Array.isArray(payload.timeline.events) ? payload.timeline.events : [];
  const rows = isRecord(payload.table) && Array.isArray(payload.table.rows) ? payload.table.rows : [];
  return [payload.list, payload.bullets, timeline, rows].flatMap((list) => (Array.isArray(list) ? list : [])).filter(isRecord);
}

export function slideIds(slide) {
  const ids = typeof slide?.id === "string" ? [slide.id] : [];
  if (isRecord(slide)) {
    for (const entry of payloadEntries(slide)) if (typeof entry.id === "string") ids.push(entry.id);
    visitContentPayloads(slide, "", (payload) => {
      if (typeof payload.id === "string") ids.push(payload.id);
      for (const entry of payloadEntries(payload)) if (typeof entry.id === "string") ids.push(entry.id);
    });
  }
  return ids;
}

export function collectReservedPresentationIds(presentation) {
  const ids = [];
  for (const slide of presentation.slides ?? []) ids.push(...slideIds(slide));
  return ids.filter(Boolean);
}

let random = false;
/**
 * New ids end in random letters from now on, on this page (the session option `randomIds`). With counted ids two people who each add a slide at the
 * same moment both make `slide-5`, and neither can know.
 */
export function useRandomIds() { random = true; }
const letters = () => [...globalThis.crypto.getRandomValues(new Uint8Array(8))].map((byte) => (byte % 32).toString(32)).join("");

/** An id for something new that is not in `taken`: `slide-5` (counting from `number`), or with random ids `slide-k3f09x2a`. */
export function newId(base, taken, number = 1) {
  let id;
  do id = `${base}-${random ? letters() : number++}`; while (taken.has(id));
  return id;
}
/** `name` itself when it is free, else with a number. With random ids always with letters: another person may be taking the same name. */
export const nameOrNewId = (name, taken) => (random || taken.has(name) ? newId(name, taken, 2) : name);

/** With random ids, how core names the files it moves to `assets`; undefined for core's own counting. */
export const assetIdMaker = () => (random ? nameOrNewId : undefined);

function remapNodeId(node, ids) {
  if (typeof node.id !== "string") return;
  if (ids.has(node.id)) node.id = newId(node.id, ids, 2);
  ids.add(node.id);
}

/** Remap slide and payload ids when inserting slides (shared document namespace). */
export function remapSlideTreeIds(slide, ids) {
  remapNodeId(slide, ids);
  for (const entry of payloadEntries(slide)) remapNodeId(entry, ids);
  visitContentPayloads(slide, "", (payload) => {
    remapNodeId(payload, ids);
    for (const entry of payloadEntries(payload)) remapNodeId(entry, ids);
  });
}
