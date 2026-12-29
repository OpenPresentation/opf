import { applyJsonPatch, createValuePatch, getValueAtPath } from "./index.js";
import { ENGINE_DEFAULT_COLOR_SCHEME, ENGINE_DEFAULT_FONT_SCHEME, ENGINE_DEFAULT_THEME, copySlides, parseReference, resolveReference, rewriteSlideLinks } from "@openpresentation/opf";
import { resolveFurnitureContent } from "@openpresentation/opf/composition";
import { collectReservedPresentationIds, remapSlideTreeIds, slideIds } from "./presentation-ids.js";
import { checkFormat, firstErrorMessage } from "./checks.js";
import { mergeCatalogs, prepareSave } from "./catalogs.js";
export const MAX_OPF_BYTES = 20 * 1024 * 1024;
const clone = (value) => structuredClone(value);
/**
 * Pasting a slide or a block from another document (FR-02): an id (of the slide, a payload, a list item, bullet, timeline event or table row) that
 * is free in this document stays; one that is taken by something this paste does not replace gets a new id. Other values are returned as they are.
 */
function withFreeIds(current, path, value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || typeof path !== "string") return value;
  const parts = path.split(".");
  const isSlide = parts.length === 2 && parts[0] === "slides";
  const isBlock = parts.length >= 4 && parts.at(-2) === "blocks";
  if (!isSlide && !isBlock) return value;
  const old = getValueAtPath(current, path);
  const replaced = new Set(old && typeof old === "object" ? (isSlide ? slideIds(old) : slideIds({ blocks: [old] })) : []);
  const taken = new Set(collectReservedPresentationIds(current).filter((id) => !replaced.has(id)));
  const copy = clone(value);
  if (isSlide) {
    const before = copy.id;
    remapSlideTreeIds(copy, taken);
    if (before !== copy.id) rewriteSlideLinks(copy, (id) => id === before ? copy.id : id);
  } else remapSlideTreeIds({ blocks: [copy] }, taken);
  return copy;
}
export function assertOpf(presentation) {
  bounded(presentation);
  const result = checkFormat(presentation);
  if (!result.valid)
    throw new Error(firstErrorMessage(result, "Invalid OPF document."));
  return presentation;
}
function bounded(value, depth = 0, budget = { remaining: 250000 }) {
  if (depth > 64 || --budget.remaining < 0)
    throw new Error("OPF exceeds the supported nesting or item limit.");
  if (value && typeof value === "object")
    for (const [key, child] of Object.entries(value)) {
      if (["__proto__", "prototype", "constructor"].includes(key))
        throw new Error(`Unsupported object key: ${key}`);
      bounded(child, depth + 1, budget);
    }
}
export function unwrapOpf(value, depth = 0) {
  if (depth > 64) throw new Error("OPF exceeds the supported nesting limit.");
  if (value?.slides) return value;
  if (value?.opfSnippet) return unwrapOpf(value.opfSnippet, depth + 1);
  if (Array.isArray(value?.opf)) {
    const snippet =
      value.opf.find((item) => item.name === "default") ?? value.opf[0];
    if (snippet) return unwrapOpf(snippet.value ?? JSON.parse(snippet.source), depth + 1);
  }
  if (value?.opf && typeof value.opf === "object") return unwrapOpf(value.opf, depth + 1);
  if (value?.presentation) return unwrapOpf(value.presentation, depth + 1);
  return value;
}
export function parseOpfTransfer(text) {
  if (
    typeof text !== "string" ||
    new TextEncoder().encode(text).length > MAX_OPF_BYTES
  )
    throw new Error("Choose OPF smaller than 20 MB.");
  let source = text.replace(/^\uFEFF/, "").trim();
  if (source.includes("```")) {
    const fences = [...source.matchAll(/```(?:json|opf)?\s*\n([\s\S]*?)```/gi)];
    if (fences.length !== 1)
      throw new Error("Paste one JSON or OPF code block at a time.");
    source = fences[0][1].trim();
  }
  let value;
  try {
    value = JSON.parse(source);
  } catch {
    throw new Error("Paste valid OPF JSON, a slide, or one JSON code block.");
  }
  bounded(value);
  value = unwrapOpf(value);
  bounded(value);
  if (value?.slides) {
    assertOpf(value);
    return { kind: "presentation", value, presentation: clone(value) };
  }
  const presentation = { slides: Array.isArray(value) ? value : [value] };
  if (checkFormat(presentation).valid)
    return { kind: "slides", value, presentation };
  return { kind: "selection", value };
}
/**
 * The OPF text to copy or save. A presentation or a slide is self-contained: core's `embed` adds every catalog record it
 * references (from `catalogs`, the host's registered list), so it renders the same where no catalog is registered.
 */
export function serializeOpfTransfer(
  presentation,
  { scope = "presentation", slideIndex = 0, path, format = "pretty", catalogs } = {},
) {
  let value = presentation;
  if (scope === "slide") {
    if (!presentation.slides?.[slideIndex])
      throw new Error("Select a slide first.");
    const slide = clone(presentation.slides[slideIndex]);
    // Links to omitted siblings cannot be used in a standalone slide. Keep their visible content and any self-links.
    rewriteSlideLinks(slide, (id) => id === slide.id ? id : undefined);
    value = prepareSave({ ...presentation, slides: [slide] }, { catalogs }).document;
  } else if (scope === "presentation") {
    value = prepareSave(presentation, { catalogs }).document;
  } else if (scope === "selection") {
    value = getValueAtPath(presentation, path);
    if (value === undefined) throw new Error("Select some content first.");
  }
  const json = JSON.stringify(value, null, format === "compact" ? 0 : 2);
  return format === "markdown" ? `\`\`\`json\n${json}\n\`\`\`` : json;
}
const RESERVED_GROUPS = new Set(["default", "custom"]);
const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
// A reference read out of a record of `group` keeps naming that group's record when it is written on a slide.
function qualified(value, group) {
  const qualify = (reference) => {
    const parsed = typeof reference === "string" ? parseReference(reference) : undefined;
    return !parsed || parsed.group || RESERVED_GROUPS.has(group) ? reference : `${group}:${parsed.id}`;
  };
  if (typeof value === "string") return qualify(value);
  if (isObject(value) && typeof value.id === "string") return { ...clone(value), id: qualify(value.id) };
  return value === undefined ? undefined : clone(value);
}

/**
 * Freeze the source deck's look on its slides before they move: each slide carries its color scheme, font scheme, background
 * and header/footer, so the target deck's design does not restyle it. A value the source takes from its theme is written with
 * the theme's catalog group; one it takes from the engine default is written only when the target would not use the engine
 * default too (core's `ENGINE_DEFAULT_*`, never a catalog id).
 */
function frozenSlides(incoming, current, catalogs) {
  const target = isObject(current.design) ? current.design : {};
  const targetDefault = (key) => target[key] === undefined && target.theme === undefined;
  return incoming.slides.map((slide) => {
    // A slide's design cannot set dimensions (a PPTX has one slide size): the inserted slide takes the host deck's.
    const { dimensions: _deckSize, ...design } = { ...incoming.design, ...slide.design };
    const theme = typeof design.theme === "string" ? resolveReference(incoming, "themes", design.theme, { catalogs }) : undefined;
    const record = isObject(theme?.record) ? theme.record : {};
    const next = { ...design };
    const freeze = (key, engineDefault) => {
      if (design[key] !== undefined) return;
      if (record[key] !== undefined) next[key] = qualified(record[key], theme.group);
      else if (!targetDefault(key)) next[key] = clone(engineDefault);
    };
    freeze("colorScheme", ENGINE_DEFAULT_COLOR_SCHEME);
    freeze("fontScheme", ENGINE_DEFAULT_FONT_SCHEME);
    freeze("background", ENGINE_DEFAULT_THEME.background);
    // The header and footer the slide draws: the deck's zones with the slide's own text fields over them, or none where the slide or its
    // layout record hides them (the deck's zones written here would beat the record's "none").
    const layout = typeof slide.layout === "string" ? resolveReference(incoming, "layouts", slide.layout, { catalogs })?.record : undefined;
    for (const kind of ["header", "footer"]) {
      const { value = "none" } = resolveFurnitureContent(slide.design?.[kind], layout?.design?.[kind], incoming.design?.[kind], undefined);
      next[kind] = isObject(value) ? { ...clone(value), ...clone(slide.design?.[kind] ?? {}) } : value;
    }
    return { ...slide, design: next };
  });
}

/**
 * Apply a parsed transfer to the current document. `mode` "selection" replaces the selected value, "replace" opens the transfer
 * as the presentation, and "insert" copies its slides in after `slideIndex` with core's `copySlides`: catalog groups match by
 * `source`, identical records are reused, a differing record is renamed, and `renamed` / `addedGroups` say what changed so the
 * host can tell the user. Assets, shared datasets and the data sources they name come along under free ids. `catalogs` are the host's registered catalogs.
 * Returns `{ presentation, slideIndex, renamed, addedGroups }`.
 */
export function prepareOpfImport(
  current,
  transfer,
  { mode = "insert", slideIndex = 0, path, catalogs } = {},
) {
  if (mode === "selection") {
    const presentation = applyJsonPatch(
      current,
      createValuePatch(current, path, withFreeIds(current, path, transfer.value)),
    );
    assertOpf(presentation);
    return { presentation, slideIndex, renamed: [], addedGroups: [] };
  }
  if (!transfer.presentation)
    throw new Error(
      "This is a content fragment. Choose Replace selected content.",
    );
  if (mode === "replace")
    return { presentation: assertOpf(clone(transfer.presentation)), slideIndex: 0, renamed: [], addedGroups: [] };
  if (mode !== "insert") throw new Error("Unknown import action.");
  const list = mergeCatalogs(catalogs);
  const incoming = clone(transfer.presentation),
    target = clone(current);
  incoming.slides = frozenSlides(incoming, current, list);
  const assetMap = new Map();
  const assetIds = new Set(Object.keys(target.assets ?? {}));
  for (const id of Object.keys(incoming.assets ?? {})) {
    let next = id,
      n = 2;
    while (assetIds.has(next)) next = `${id}-${n++}`;
    assetIds.add(next);
    assetMap.set(id, next);
  }
  const references = (value, field, found = new Set()) => {
    if (Array.isArray(value)) for (const child of value) references(child, field, found);
    else if (isObject(value)) for (const [key, child] of Object.entries(value)) {
      if (key === "extensions") continue;
      if (key === field && typeof child === "string") found.add(child);
      else references(child, field, found);
    }
    return found;
  };
  const sourceMap = new Map();
  const datasetMap = new Map();
  const rewriteAsset = (value) => {
    const next = typeof value === "string" && value.startsWith("asset:") ? assetMap.get(value.slice(6)) : undefined;
    return next === undefined ? value : `asset:${next}`;
  };
  const rewrite = (value) => {
    if (Array.isArray(value)) return value.map(rewrite);
    if (!isObject(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([key, child]) => {
      if (key === "extensions") return [key, child];
      if (key === "dataset" && datasetMap.has(child)) return [key, datasetMap.get(child)];
      if (key === "datasource" && sourceMap.has(child)) return [key, sourceMap.get(child)];
      if (["src", "image", "video", "model", "poster", "preview", "captions", "background"].includes(key) && typeof child === "string") return [key, rewriteAsset(child)];
      return [key, rewrite(child)];
    }));
  };
  if (incoming.assets) {
    target.assets ??= {};
    for (const [id, asset] of Object.entries(incoming.assets)) target.assets[assetMap.get(id)] = rewriteAsset(rewrite(asset));
  }
  const usedDatasets = references(incoming.slides, "dataset");
  const usedSources = references(incoming.slides, "datasource");
  for (const id of usedDatasets) {
    if (Object.hasOwn(incoming.datasets ?? {}, id)) references(incoming.datasets[id], "datasource", usedSources);
  }
  // Resolve the source's assets first, then the dataset's source. Equality before these rewrites can merge genuinely different provenance.
  const copyRecords = (kind, used, remapped) => {
    for (const id of used) {
      if (!Object.hasOwn(incoming[kind] ?? {}, id)) continue;
      const record = rewrite(incoming[kind][id]);
      const records = target[kind] ??= {};
      let next = id, suffix = 2;
      while (Object.hasOwn(records, next) && JSON.stringify(records[next]) !== JSON.stringify(record)) next = `${id}-${suffix++}`;
      if (!Object.hasOwn(records, next)) records[next] = record;
      remapped.set(id, next);
    }
  };
  copyRecords("datasources", usedSources, sourceMap);
  copyRecords("datasets", usedDatasets, datasetMap);
  incoming.slides = rewrite(incoming.slides);
  const index = Math.max(0, Math.min(target.slides.length, slideIndex + 1));
  // Core copies the catalog records the slides use and rewrites their references (FA-20).
  const copied = copySlides(incoming, target, incoming.slides.map((_, at) => at), { catalogs: list, at: index });
  const presentation = clone(copied.document);
  const ids = new Set(collectReservedPresentationIds({ ...presentation, slides: presentation.slides.filter((_, at) => !copied.slides.includes(at)) }));
  const slideMap = new Map();
  for (const at of copied.slides) {
    const slide = presentation.slides[at];
    const before = slide.id;
    remapSlideTreeIds(slide, ids);
    if (typeof before === "string" && before !== slide.id) slideMap.set(before, slide.id);
  }
  for (const at of copied.slides) rewriteSlideLinks(presentation.slides[at], (id) => slideMap.get(id) ?? id);
  assertOpf(presentation);
  return { presentation, slideIndex: copied.slides[0] ?? index, renamed: copied.renamed ?? [], addedGroups: copied.addedGroups ?? [] };
}
