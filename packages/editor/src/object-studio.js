import { embed, inlineChartData, inlineTableData, resolveSlideContext, validate } from "@openpresentation/opf";
export { mountStudioFinder } from "./studio-finder.js";
import { studioSelection, studioSelectionParams } from "./studio-navigation.js";
export { studioSelection, studioSelectionParams };
import { CHART_LEGEND_POSITIONS, readChartOptions, setChartOptions } from "./chart-options.js";
import { chartTypeControl, createStudioTools } from "./studio-chart-tools.js";
import { checkExampleSelection, createExampleGallery, indexStudioExamples } from "./studio-examples.js";
import { METRIC_TRENDS, readMetricTrend, setMetricTrend } from "./content-actions.js";
import { readTableStyleOfTable, setTableStyle, TABLE_STYLE_PRESETS } from "./table-options.js";
import { createDiagramCode } from "./studio-diagram-code.js";
import { createOpfEditor } from "./workspace.js";
import { focusStudioError, followStudioCursor, pointerOf, resolveStudioPointer, revealStudioObject } from "./studio-navigation.js";
import { TIMELINE_LOOK_CHOICES } from "./canvas-fields.js";
import { listSwitchOptions, switchDimension } from "./switches.js";
import { setDesignVariant } from "./design-variants.js";
import { studioDesignKeys, studioKinds, studioTitle } from "./studio-catalog.js";
import { LAYOUT_SCHEMA } from "./layout-model.js";
import { sampleDeck } from "./layout-samples.js";
import { drawingPicker, drawingStudios } from "./studio-drawing-controls.js";
import { studioDrawingKeys } from "./studio-drawings.js";
import { backgroundControls, proseStudios } from "./studio-prose-controls.js";
import { structureStudios } from "./studio-structure-controls.js";
import { mountTrackWeights } from "./studio-track-weights.js";
import { brandStudios } from "./studio-brand-controls.js";
import { iconStudios, iconDialog, portableIcons } from "./studio-icon-controls.js";
import { addPictureAsset, mediaStudios, mediaSettings } from "./studio-media-controls.js";
import { intentSettings, intentStudios, intentSummary } from "./studio-intent-controls.js";
import { referencesSlideFor } from "./annotations.js";
import { exportKey, exportPreferences } from "./studio-portability.js";
import { compareRoundTrip, embedDependencies, makeLocal, portabilitySettings, portabilityStudios, readBack, updateRecord, useRecord } from "./studio-portability-controls.js";
import { describeImage } from "./image-crop.js";
import { IMAGE_ACCEPT } from "./assets.js";
import { dataStudios, dataSettings, filledExample } from "./studio-data-controls.js";

/** Keep paths in the same dotted notation used by the canvas and the form helpers. */
export function blockObjects(deck, index, key) {
  const found = [];
  function visit(block, path) {
    if (!block || typeof block !== "object") return;
    if (Object.hasOwn(block, key) && block[key] != null) found.push({ path: path + "." + key, value: block[key] });
    if (Array.isArray(block.blocks)) block.blocks.forEach((child, n) => visit(child, path + ".blocks." + n));
  }
  visit(deck.slides?.[index], "slides." + index);
  return found;
}

// Resolve the selected fields in the engine's order. A chart inherits the
// dataset's provenance too, so only carry its columns and rows across decks.
function standaloneBlock(kind, value, deck) {
  let block;
  if (kind === "chart") {
    const { columns, rows } = inlineChartData(value, deck).data;
    block = { chart: { ...value, data: { columns, rows } } };
  } else {
    block = { table: inlineTableData(value, deck) };
  }
  const sample = { name: "Example", slides: [{ blocks: [block] }] };
  if (!validate(sample, { catalogs: [] }).valid) {
    throw Error("This " + kind + " still needs other parts of the presentation. Copy the complete deck instead.");
  }
  return block;
}

export const chartStudio = {
  kind: "chart",
  objects: (deck, index) => blockObjects(deck, index, "chart"),
  controls({ value, path }, editor, select) {
    chartTypeControl({ value, path }, editor, select);
    const { fields, state } = readChartOptions(value, editor.getDocument());
    if (fields.legend) select("Legend", CHART_LEGEND_POSITIONS, state.legend, (legend) =>
      setChartOptions(editor.session, path, { legend }));
  },
};

function contentAdapter(kind, controls) {
  return { kind, objects: (deck, index) => blockObjects(deck, index, kind), controls };
}

// A field group commits the whole payload once. Shorthand is expanded only
// when someone applies an edit. Preserve every unedited field and rich run.
function fieldsFor(target, editor, fields, object, entries) {
  fields?.(entries, (values) => {
    const next = structuredClone(object);
    for (const [key, text] of Object.entries(values)) {
      if (text === "") delete next[key];
      else next[key] = text;
    }
    editor.session.set(target.path, next, { source: "studio-fields" });
  });
}

// Text with formatting is edited on the canvas; a plain input would drop its formatting, so it gets none.
const plainField = (key, label, value) => (Array.isArray(value) ? [] : [[key, label, value]]);

// Design references are scoped to the deck or one slide. Their stored value can
// be a bare catalog id or an inline override. Never materialize inherited values
// into the source merely by opening a Studio or changing another role.
function designAdapter(kind, controls) {
  return {
    kind,
    objects(deck, index) {
      const targets = [];
      for (const [owner, path] of [[deck.slides?.[index], "slides." + index + ".design"], [deck, "design"]]) {
        for (const [field, type] of Object.entries(studioDesignKeys)) {
          if (kind === type && owner?.design?.[field] != null) targets.push({ path: path + "." + field, value: owner.design[field] });
        }
      }
      return targets;
    },
    controls,
  };
}

function schemeAdapter(kind, dimension, label) {
  return designAdapter(kind, ({ path, value }, editor, select, fields) => {
    const deck = editor.getDocument();
    const { session } = editor;
    const slideIndex = path.startsWith("slides.") ? Number(path.split(".")[1]) : undefined;
    const catalogs = session.catalogs;
    const choices = listSwitchOptions(deck, dimension, { catalogs });
    const ref = typeof value === "string" ? value : value.id;
    const options = choices.map((choice) => choice.reference);
    const current = ref ?? "Custom";
    if (!options.includes(current)) options.unshift(current);
    select(label, options, current, (next) => {
      if (next !== "Custom") switchDimension(session, dimension, next, { slideIndex, bundle: false });
    });
    if (kind === "theme") {
      const variants = choices.find((c) => c.reference === ref)?.record?.variants ?? [];
      if (!variants.length) return;
      const owner = slideIndex === undefined ? deck : deck.slides[slideIndex];
      const variant = owner.design.variant;
      const selected = variants.find((v) => JSON.stringify(v.variant) === JSON.stringify(variant));
      const names = ["Inherit", ...variants.map((v) => v.name)];
      if (variant != null && !selected) names.push("Custom");
      select("Variant", names, selected?.name ?? (variant == null ? "Inherit" : "Custom"), (next) => {
        if (next !== "Custom") setDesignVariant(session, variants.find((v) => v.name === next)?.variant ?? null, { slideIndex });
      });
      return;
    }
    const overrides = typeof value === "string" ? { id: value } : value;
    if (kind === "font-scheme") {
      const families = [...new Set(choices.flatMap((c) => [c.record.heading, c.record.body, c.record.accent, c.record.code]).filter((face) => typeof face === "string"))].sort();
      for (const [key, label] of [["heading", "Heading face"], ["body", "Body face"], ["code", "Code face"], ["accent", "Accent face"]]) {
        const face = overrides[key];
        if (face != null && typeof face !== "string") continue;
        const names = [...new Set(["Inherit", ...(face ? [face] : []), ...families])];
        select(label, names, face || "Inherit", (next) => {
          const scheme = { ...overrides };
          if (next === "Inherit") delete scheme[key];
          else scheme[key] = next;
          session.set(path, Object.keys(scheme).length === 1 && scheme.id ? scheme.id : scheme);
        });
      }
      return;
    }
    const base = choices.find((c) => c.reference === ref)?.record ?? {};
    const colors = { ...base, ...overrides };
    const slots = ["accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "light1", "light2", "dark1", "dark2"];
    const entries = slots.filter((key) => /^#[0-9a-f]{6}$/i.test(colors[key])).map((key) => [key, key, colors[key], "color"]);
    if (entries.length) fields?.(entries, (values) => {
      const scheme = { ...overrides };
      for (const [key, color] of Object.entries(values)) {
        if (colors[key].toUpperCase() === color.toUpperCase()) continue;
        if (base[key]?.toUpperCase() === color.toUpperCase()) delete scheme[key];
        else scheme[key] = color.toUpperCase();
      }
      session.set(path, Object.keys(scheme).length === 1 && scheme.id ? scheme.id : scheme);
    });
  });
}

function chooseStyle({ path, value }, editor, select, key, label, values) {
  const current = value[key] == null ? "Inherit" : String(value[key]);
  const names = ["Inherit", ...values.map(String)];
  if (!names.includes(current)) names.push(current);
  select(label, names, current, (choice) => {
    const style = { ...value };
    if (choice === "Inherit") delete style[key];
    else style[key] = values.find((v) => String(v) === choice) ?? value[key];
    editor.session.set(path, style);
  });
}

// The slide owns the pointer. Its record may be a private override of a
// registered layout, so resolve it against the same catalogs as the renderer.
export function studioLayoutRecord(deck, reference, catalogs) {
  const choice = listSwitchOptions(deck, "layouts", { catalogs }).find((item) => item.reference === reference);
  if (!choice?.record) throw new Error("This slide needs a layout record.");
  return { ...structuredClone(choice.record), $schema: LAYOUT_SCHEMA, id: choice.id.split(":").at(-1) };
}

function editRegions({ deck, target, editor }) {
  const ref = target.value;
  const custom = deck.catalogs?.custom?.layouts ?? {};
  const record = studioLayoutRecord(deck, ref, editor.session.catalogs);
  if (!editor.setView("layouts") || !editor.layoutStudio) throw new Error("Open the layout editor to edit regions.");
  const studio = editor.layoutStudio;
  if (Object.hasOwn(custom, ref)) {
    studio.pick.value = ref;
    studio.load(ref);
  } else {
    // Work on a named copy. Do not write the registered record or silently
    // replace another slide's earlier fork.
    const base = record.id + "-copy";
    let id = base;
    for (let n = 2; Object.hasOwn(custom, id); n++) id = base + "-" + n;
    studio.pick.value = "";
    delete record.preview;
    studio.editor.setRecord({ ...record, id });
    studio.status.textContent = "Editing a copy of " + ref + ".";
  }
  return "Use on this slide applies region edits to the deck. Return to Slide to preview.";
}

export const contentStudios = Object.freeze({
  ...proseStudios,
  ...structureStudios,
  ...brandStudios,
  ...iconStudios,
  ...mediaStudios,
  ...intentStudios,
  ...portabilityStudios,
  ...dataStudios,
  ...drawingStudios,
  layout: {
    kind: "layout",
    objects(deck, index) {
      const value = deck.slides?.[index]?.layout;
      return typeof value === "string" ? [{ path: "slides." + index + ".layout", value }] : [];
    },
    controls({ value }, editor, select) {
      const record = editor.getDocument().catalogs?.custom?.layouts?.[value];
      if (!record) return;
      const root = "catalogs.custom.layouts." + value;
      const i = record.regions.findIndex((region) => Array.isArray(region.regions));
      if (i >= 0 && !record.regions[i].regions.some((entry) => entry.size === "auto")) {
        select("Split direction", ["row", "column"], record.regions[i].direction, (direction) =>
          editor.session.set(root + ".regions." + i + ".direction", direction, { rejectInvalid: true }));
      }
      select("Vertical anchor", ["Inherit", "top", "middle", "bottom", "stretch"], record.anchor?.y ?? "Inherit", (y) => {
        const next = { ...record, anchor: { ...record.anchor, y } };
        if (y === "Inherit") delete next.anchor.y;
        if (!Object.keys(next.anchor).length) delete next.anchor;
        editor.session.set(root, next, { rejectInvalid: true });
      });
    },
  },
  theme: schemeAdapter("theme", "themes", "Theme"),
  background: designAdapter("background", backgroundControls),
  "color-scheme": schemeAdapter("color-scheme", "color-schemes", "Color scheme"),
  "font-scheme": schemeAdapter("font-scheme", "font-schemes", "Font scheme"),
  typography: designAdapter("typography", (target, editor, select) => {
    chooseStyle(target, editor, select, "fontWeight", "Weight", [100, 200, 300, 400, 500, 600, 700, 800, 900]);
    chooseStyle(target, editor, select, "fontSize", "Size", [18, 24, 28, 32, 36, 40, 44, 48, 54, 60, 72]);
    chooseStyle(target, editor, select, "caps", "Capitals", ["none", "small", "all"]);
    chooseStyle(target, editor, select, "letterSpacing", "Tracking", [-0.02, 0, 0.02, 0.05, 0.1]);
    if (!target.path.endsWith(".tag")) chooseStyle(target, editor, select, "align", "Alignment", ["start", "center", "end"]);
  }),
  surface: contentAdapter("surface", (target, editor, select) => {
    const { path, value } = target;
    const presets = ["card", "emphasis", "none"];
    const custom = typeof value === "object";
    select("Surface preset", custom ? ["Custom", ...presets] : presets, custom ? "Custom" : value, (next) => {
      if (next !== "Custom") editor.session.set(path, next);
    });
    if (!custom && value !== "card") return;
    const style = custom ? target : { path, value: { preset: "card" } };
    if (typeof value.radius !== "object") chooseStyle(style, editor, select, "radius", "Corner radius", [0, 4, 8, 12, 18, 24, 32]);
    if (typeof value.padding !== "object") chooseStyle(style, editor, select, "padding", "Padding", [0, 8, 12, 16, 24, 32, 48]);
  }),
  chart: chartStudio,
  table: contentAdapter("table", ({ path, value }, editor, select) => {
    if (!value.rows || !value.columns) return;
    const { preset } = readTableStyleOfTable(value);
    const choices = Object.keys(TABLE_STYLE_PRESETS);
    if (preset === "custom") choices.unshift(preset);
    select("Table style", choices, preset, (next) => {
      if (next !== "custom") setTableStyle(editor.session, path, next);
    });
  }),
  metric: contentAdapter("metric", (target, editor, select, fields) => {
    const owner = target.path.slice(0, -".metric".length);
    const current = readMetricTrend(editor.getDocument(), owner);
    if (current) select("Trend", ["none", ...METRIC_TRENDS], current.trend ?? "none", (next) =>
      setMetricTrend(editor.session, owner, next === "none" ? null : next));
    const metric = typeof target.value === "object" ? target.value : { value: target.value };
    fieldsFor(target, editor, fields, metric, [...plainField("label", "Metric label", metric.label), ["unit", "Unit", metric.unit]]);
  }),
  diagram: contentAdapter("diagram", (target, editor, select, fields) => {
    const diagram = typeof target.value === "string" ? { source: target.value } : target.value;
    const flow = /^(\s*(?:graph|flowchart)\s+)(LR|RL|TB|TD|BT)\b/;
    const direction = diagram.source.match(flow)?.[2];
    if (direction) select("Direction", ["LR", "RL", "TB", "TD", "BT"], direction, (next) =>
      editor.session.set(target.path, { ...diagram, source: diagram.source.replace(flow, "$1" + next) }));
    fieldsFor(target, editor, fields, diagram, [["alt", "Alternative text", diagram.alt]]);
  }),
  code: contentAdapter("code", (target, editor, select, fields) => {
    const code = typeof target.value === "string" ? { source: target.value } : target.value;
    fieldsFor(target, editor, fields, code, [["source", "Code sample", code.source, true], ["language", "Language", code.language], ["filename", "Filename", code.filename]]);
  }),
  quote: contentAdapter("quote", (target, editor, select, fields) => {
    const quote = typeof target.value === "string" ? { text: target.value } : target.value;
    fieldsFor(target, editor, fields, quote, [
      ...(typeof quote.text === "string" ? [["text", "Quotation", quote.text, true]] : []),
      ...plainField("attribution", "Attribution", quote.attribution),
      ...plainField("role", "Role", quote.role),
    ]);
  }),
  timeline: contentAdapter("timeline", ({ path, value }, editor, select, fields) => {
    const own = Array.isArray(value) ? {} : value, events = Array.isArray(value) ? value : value.events;
    // A start column only means something in a gantt; an icon with its own color is an object, which a text field cannot hold.
    const bars = own.style === "gantt" || own.columns !== undefined || events.some((event) => event.start !== undefined);
    fields?.([
      ["style", "Timeline style", own.style, ["", ...TIMELINE_LOOK_CHOICES.style]],
      ["marker", "Markers", own.marker, ["", ...TIMELINE_LOOK_CHOICES.marker]],
      ...events.flatMap((event, i) => [
        ["when" + i, "Date " + (i + 1), event.when],
        ...plainField("what" + i, "Event " + (i + 1), event.what),
        ["status" + i, "Status " + (i + 1), event.status, ["", "done", "current", "planned"]],
        ["phase" + i, "Phase " + (i + 1), event.phase],
        ["color" + i, "Color " + (i + 1), event.color],
        ...(event.icon === undefined || typeof event.icon === "string" ? [["icon" + i, "Icon " + (i + 1), event.icon]] : []),
        ...(bars ? [["start" + i, "Start column " + (i + 1), event.start === undefined ? undefined : String(event.start)]] : []),
      ]),
    ], (values) => {
      const updated = events.map((event, i) => {
        const next = { ...event, what: values["what" + i] ?? event.what };
        if (values["when" + i]) next.when = values["when" + i];
        else if (event.when) delete next.when;
        const progress = values["status" + i];
        if (progress === "") delete next.status;
        else if (progress !== undefined) next.status = progress;
        for (const key of ["phase", "color", "icon", "start"]) {
          const entered = values[key + i]?.trim();
          if (entered === undefined) continue;
          if (entered === "") delete next[key];
          else next[key] = key === "start" ? Number(entered) : entered;
        }
        return next;
      });
      const look = { ...own };
      for (const key of ["style", "marker"]) {
        if (values[key] === "") delete look[key];
        else if (values[key] !== undefined) look[key] = values[key];
      }
      // The short form (a list of events) stays short until the timeline has a look of its own.
      editor.session.set(path, Array.isArray(value) && Object.keys(look).length === 0 ? updated : { ...look, events: updated });
    });
  }),
});

const draftKey = "org.openpresentation.studio";
const draftFormat = "opf-studio-draft/1";
const maxDraftSize = 50 * 1024 * 1024;

/** Transport only the working OPF and the exact selection. The host owns save destinations. */
export async function createStudioDraft(kind, deck, slideIndex, target, catalogs = []) {
  if (!studioKinds.includes(kind)) throw Error("Choose a registered Studio.");
  if (Object.hasOwn(deck?.extensions ?? {}, draftKey)) {
    throw Error("This deck already contains a Studio selection. Use Export to keep it unchanged.");
  }
  const params = studioSelectionParams(slideIndex, target);
  const adapter = contentStudios[kind];
  studioSelection(adapter, deck, params);
  const saved = embed(await portableIcons(deck, catalogs), { catalogs });
  if (saved.unresolved.length) throw Error("Resolve missing records before transferring the deck.");
  const document = saved.document;
  studioSelection(adapter, document, params);
  const marker = { format: draftFormat, kind, slide: slideIndex, object: params.get("object") };
  const draft = { ...document, extensions: { ...document.extensions, [draftKey]: marker } };
  if (!validate(draft, { catalogs: [] }).valid) throw Error("Resolve the deck’s dependencies before downloading this draft.");
  const file = new Blob([JSON.stringify(draft)], { type: "application/json" });
  if (file.size > maxDraftSize) throw Error("Reduce the deck to 50 MiB or less to open a Studio draft.");
  return file;
}

/** No host callbacks or remote lookups. The file's pointer must match a real adapter target. */
export async function readStudioDraft(file, kind) {
  if (file.size > maxDraftSize) throw Error("Choose a Studio draft up to 50 MiB.");
  let document;
  try {
    document = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()));
  } catch {
    throw Error("Choose a valid Studio draft in OPF JSON format.");
  }
  const extensions = document?.extensions;
  const marker = extensions?.[draftKey];
  if (marker?.format !== draftFormat || !studioKinds.includes(marker.kind) ||
    !Number.isSafeInteger(marker.slide) || marker.slide < 0 || typeof marker.object !== "string") {
    throw Error("Choose the OPF file created by Download Studio draft.");
  }
  if (marker.kind !== kind) throw Error("Open this draft in " + studioTitle(marker.kind) + ".");
  delete extensions[draftKey];
  if (!Object.keys(extensions).length) delete document.extensions;
  if (!validate(document, { catalogs: [] }).valid || embed(document, { catalogs: [] }).unresolved.length) {
    throw Error("The Studio draft needs a valid embedded deck.");
  }
  const params = new URLSearchParams({ slide: String(marker.slide), object: marker.object });
  return { document, ...studioSelection(contentStudios[kind], document, params) };
}

export function inspectObject(deck, index, target, catalogs) {
  const { resolved } = resolveSlideContext(deck, index, { catalogs });
  return {
    "Object": !target.family && target.path.endsWith(".layout") ? studioLayoutRecord(deck, target.value, catalogs) : target.value,
    "Settings": { design: deck.design, slide: deck.slides[index].design, layout: deck.slides[index].layout, ...dataSettings(deck, target), ...mediaSettings(deck, target), ...intentSettings(deck, index, target, catalogs), ...portabilitySettings(deck, target, catalogs) },
    "Resolved design": resolved,
    "Catalog records": embed(deck, { catalogs }).document.catalogs ?? {},
    "Complete deck": deck,
  };
}

/** A host supplies fonts, catalogs, exporters and optional account actions. Only the session owns a working copy. */
export function mountObjectStudio(root, adapter, options) {
  return mount(root, adapter, options);
}

/** Attach the same object controls to a live workspace without owning its lifecycle. */
export function mountStudioPanel(root, editor, kind) {
  if (editor.destroyed) throw Error("The editor has been destroyed.");
  if (!studioKinds.includes(kind)) throw Error("Unknown Studio.");
  const panel = root.ownerDocument.createElement("section");
  panel.className = "opf-ui opf-object-panel";
  panel.setAttribute("aria-label", studioTitle(kind).replace(/ Studio$/, " controls"));
  root.append(panel);
  return mount(panel, contentStudios[kind], { catalogs: editor.session.catalogs }, editor);
}

function mount(root, adapter, { examples, actions = [], initialObject, ...options }, host) {
  const dom = root.ownerDocument;
  function add(parent, tag, text) {
    const el = dom.createElement(tag);
    if (text != null) el.textContent = text;
    parent.append(el);
    return el;
  }
  if (!host && !examples.length) throw new Error("Choose a starting example.");
  const layouts = adapter.kind === "layout";
  if (layouts && !host) {
    const choices = listSwitchOptions({ slides: [] }, "layouts", { catalogs: options.catalogs });
    examples = [...examples, ...choices.filter((item) => item.record).map(({ id, record }) => {
      const document = sampleDeck({ ...record, id: id.split(":").at(-1) });
      document.language = "en-US";
      document.name = record.name || id;
      return { label: "Gallery · " + id, document };
    })];
  }
  const entries = host ? [] : indexStudioExamples(examples, options.slideIndex, initialObject);
  if (!host) checkExampleSelection(adapter, entries[0]);
  const bar = add(root, "div");
  bar.className = "opf-object-bar";
  const controls = add(bar, "span");
  const status = add(bar, "output");
  const dock = !host && adapter.kind === "deck" ? add(root, "div") : null;
  let child;
  let childKind;
  function closePanel() {
    child?.destroy();
    child = childKind = undefined;
  }
  const report = adapter.kind === "export" ? add(root, "div") : null;
  let sequence = 0;
  let compared;
  const frame = host ? null : add(root, "div");
  if (frame) frame.className = "opf-object-editor";
  const inspector = add(root, "details");
  inspector.className = "opf-object-inspector";
  add(inspector, "summary", "Inspect source and inherited settings");
  const tabs = add(inspector, "div");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "Inspection view");
  const code = add(inspector, "pre");
  code.tabIndex = 0;
  code.setAttribute("role", "region");
  const renderOptions = options.renderOptions ?? (adapter.kind === "variable" || adapter.kind === "template" ? { variables: {} } : {});
  const editor = host ?? createOpfEditor(frame, {
    renderOptions,
    layout: "full", panels: { thumbnails: false, review: false, design: false, sorter: false, outline: false, layouts: layouts || !!dock },
    guardUnload: true, ...options, document: entries[0].document, slideIndex: entries[0].slide,
  });
  const tools = ["chart", "table"].includes(adapter.kind)
    ? createStudioTools(frame ?? inspector, editor, message => { status.textContent = message; }) : undefined;
  // Above the deck's source, so the slide stays in view while the diagram is typed. A panel has no source pane of its own.
  const diagramCode = adapter.kind !== "diagram" ? undefined : createDiagramCode(editor, dom, area => {
    const pane = frame?.querySelector(".opf-ws-source");
    if (!pane) { (frame ?? inspector).before(area); return; }
    pane.classList.add("opf-has-diagram-code");
    pane.prepend(area);
  });
  let active = "Object";
  let selected = entries[0]?.object ?? "";
  let anchor;
  function valid() {
    return editor.sourceState ? editor.sourceState.status.kind === "valid" : !editor.sourcePane && editor.session.validation.valid;
  }
  function remember(target) {
    selected = target?.path ?? "";
    anchor = target && { deck: editor.getDocument(), pointer: pointerOf(target) };
  }
  let part;
  let lastView;
  let stopped = false;
  let picker;
  function openExample(entry) {
    if (!entry || stopped) return;
    checkExampleSelection(adapter, entry);
    options.beforeImport?.();
    closePanel();
    remember();
    part = undefined;
    if (!editor.setDocument(entry.document, { rebase: false })) throw Error("Cannot open the selected example.");
    editor.setSlide(entry.slide);
    if (entry.object !== undefined) selectObject(entry.object);
  }
  const examplesView = host ? null : createExampleGallery(root, entries, editor, {
    ...renderOptions, catalogs: options.catalogs,
    ...(options.imageResolver ? { imageResolver: options.imageResolver } : {}),
  }, entry => run(() => openExample(entry))());
  function current() {
    const deck = editor.getDocument();
    const targets = adapter.objects(deck, editor.slideIndex);
    // A resumed draft can deliberately have no selection. Only a fresh
    // workspace (undefined) may adopt its first object automatically.
    if (anchor === null) return { deck, targets };
    if (anchor !== undefined) {
      // Names such as datasets.orders.2026 can contain literal dots. Match
      // the adapter's pointer, including map keys, after resolving stable IDs.
      const pointer = resolveStudioPointer(anchor.deck, deck, anchor.pointer);
      const matches = pointer === undefined ? [] : targets.filter(item => pointerOf(item) === pointer);
      if (matches.length !== 1) {
        // Undoing Make local removes the copy and brings back the exact deck
        // it was made from. Return to the record that was selected there.
        const original = anchor.madeFrom && !compareRoundTrip(anchor.madeFrom.deck, deck).changes &&
          targets.find(item => pointerOf(item) === anchor.madeFrom.pointer);
        if (!original) return { deck, targets };
        remember(original);
        return { deck, targets, target: original };
      }
      if (anchor.deck !== deck) anchor = { ...anchor, deck, pointer };
      return { deck, targets, target: matches[0] };
    }
    const target = targets.find(item => item.path === selected) ?? (host ? undefined : targets[0]);
    return { deck, targets, target };
  }
  function selectObject(path) {
    if (stopped) return false;
    if (path === null) {
      remember(null);
      part = undefined;
      refresh();
      return true;
    }
    const matches = current().targets.filter(item => item.path === path);
    if (matches.length !== 1) return false;
    const [target] = matches;
    remember(target);
    if (valid()) {
      if (path.startsWith("slides.")) editor.select(path);
      if (editor.sourcePane) revealStudioObject(editor.sourcePane, target);
    }
    refresh();
    return true;
  }
  function inspect() {
    if (!inspector.open) return;
    for (const tab of tabs.children) tab.setAttribute("aria-pressed", String(tab.textContent === active));
    code.setAttribute("aria-label", active + " JSON");
    const { deck, target } = current();
    code.textContent = target && valid()
      ? JSON.stringify(inspectObject(deck, editor.slideIndex, target, host?.session.catalogs ?? options.catalogs)[active], null, 2)
      : "Select a valid " + adapter.kind + " to inspect.";
  }
  function run(action) {
    return async () => {
      if (stopped || editor.readOnly) return;
      try {
        if (!editor.commit() || editor.readSource().draft) throw new Error("Fix the source errors first.");
        const { deck, target } = current();
        if (!validate(deck, { catalogs: host?.session.catalogs ?? options.catalogs }).valid) throw new Error("Fix the source errors first.");
        if (adapter.kind === "export") exportPreferences(deck);
        status.textContent = (await action({ deck, target, editor })) ?? "";
      } catch (error) {
        status.textContent = error.message;
      }
    };
  }
  function button(parent, label, click) {
    const el = add(parent, "button", label);
    el.type = "button";
    el.onclick = click;
    return el;
  }
  for (const tab of ["Object", "Settings", "Resolved design", "Catalog records", "Complete deck"]) {
    button(tabs, tab, () => { active = tab; inspect(); });
  }
  inspector.ontoggle = inspect;
  async function compare(file) {
    const source = editor.readSource().text;
    const request = ++sequence;
    report.replaceChildren();
    status.textContent = file ? "Reading the local file…" : "Exporting and reading back…";
    const result = await readBack(editor.getDocument(), file, options, () => {});
    if (stopped || sequence !== request) return;
    if (source !== editor.readSource().text) throw Error("The source changed. Run the comparison again.");
    compared = source;
    const details = add(report, "details");
    const { bytes, slides, changes } = result.details;
    add(details, "summary", (file ? "Imported file" : "PowerPoint round trip") + " · " + bytes + " bytes · " + slides + " slides · " + changes + " changed fields");
    if (result.document) button(details, "Open imported copy", run(() => {
      if (editor.readSource().text !== source) throw Error("The source changed. Run the comparison again.");
      options.beforeImport?.();
      if (!editor.setDocument(result.document, { rebase: false })) throw Error("Cannot open the imported presentation.");
      editor.setSlide(0);
      report.replaceChildren();
      return "Opened the imported copy with your export settings. Undo restores the original.";
    }));
    add(details, "pre", JSON.stringify(result.details, null, 2)).tabIndex = 0;
    details.open = true;
  }
  function refresh() {
    if (stopped) return;
    // The session reuses its frozen deck until a real edit. A redraw for
    // fonts, images or the same selection must leave native input state
    // (including an unfinished IME composition) and open pickers intact.
    const state = current();
    // The first visible object is also the default for copy and handoff.
    // Keep even a lone chart selected if a second is inserted ahead of it.
    if (!host && anchor === undefined && state.target) remember(state.target);
    const view = [state.deck, editor.session.catalogs, editor.slideIndex, state.target?.path, part, childKind,
      editor.readOnly, editor.sourceState?.text, editor.sourceState?.status.kind, valid(), !!editor.sourcePane];
    if (lastView && view.every((value, index) => value === lastView[index])) return;
    lastView = view;
    status.textContent = "";
    // Session updates rebuild the controls. Keep keyboard users at the same
    // setting, without pulling focus from the canvas, source or a host dialog.
    const focused = dom.activeElement;
    const inBar = controls.contains(focused);
    const fields = inBar && focused.closest(".opf-object-fields");
    const field = inBar && focused.dataset.studioField;
    renderControls(state);
    if (!inBar || dom.activeElement !== dom.body) return;
    const next = fields ? controls.querySelector(".opf-object-fields summary")
      : field ? [...controls.querySelectorAll("select")].find((el) => el.dataset.studioField === field)
      : [...controls.querySelectorAll("button")].find((el) => el.textContent === focused.textContent);
    (next ?? controls.querySelector("select"))?.focus({ preventScroll: true });
  }
  function renderControls({ deck, targets, target }) {
    picker?.destroy();
    picker = undefined;
    controls.replaceChildren();
    // readSource() flushes pending edits and can emit another source event
    // while this toolbar is being built. Use the last validation snapshot.
    const source = editor.sourceState?.text;
    if (report && compared !== source) report.replaceChildren();
    inspect();
    // The deck owns draft diagnostics. Keep the selected panel for recovery.
    if (dock) dock.hidden = !valid();
    if (editor.readOnly) {
      closePanel();
      diagramCode?.pause(true);
      tools?.update();
      status.textContent = "Read only";
      return;
    }
    if (!valid()) {
      diagramCode?.pause(true);
      tools?.update();
      status.textContent = "Fix the source to resume editing.";
      if (editor.sourcePane) button(controls, "Show first error", () => {
        const message = focusStudioError(editor);
        if (message) status.textContent = message;
      });
      return;
    }
    function select(label, choices, initial, update) {
      const field = add(add(controls, "label", label + " "), "select");
      field.dataset.studioField = label;
      for (const choice of choices) add(field, "option", choice);
      field.value = initial;
      field.onchange = run(() => {
        try { update(field.value); }
        catch (error) { field.value = initial; throw error; }
      });
    }
    function fields(entries, update) {
      const pane = add(controls, "details");
      pane.className = "opf-object-fields";
      add(pane, "summary", "Edit fields");
      const form = add(pane, "form");
      for (const [key, label, initial, mode] of entries) {
        const input = add(add(form, "label", label), Array.isArray(mode) ? "select" : mode === true ? "textarea" : "input");
        if (Array.isArray(mode)) {
          for (const choice of mode) add(input, "option", choice || "Not set").value = choice;
        }
        if (mode === "color") input.type = "color";
        input.name = key;
        input.value = initial ?? "";
        if (mode === true) input.rows = 5;
        input.required = key === "source" || key === "text" || key.startsWith("what");
      }
      add(form, "button", "Apply fields").type = "submit";
      form.onsubmit = (event) => {
        event.preventDefault();
        const values = Object.fromEntries(new dom.defaultView.FormData(form));
        void run(() => {
          // Committing a pending source edit can replace the form.
          if (!controls.contains(form)) throw Error("The selection or source changed. Review the fields and try again.");
          update(values);
        })();
      };
    }
    if (!host) select("Example", ["Choose…", ...entries.map(e => e.name)], "Choose…", name => openExample(entries.find(e => e.name === name)));
    if (examplesView) button(controls, "Browse examples", run(examplesView.open)).setAttribute("aria-haspopup", "dialog");
    if (dock) {
      const available = studioKinds.filter(kind => kind !== "deck" && contentStudios[kind].objects(deck, editor.slideIndex).length);
      if (childKind && !available.includes(childKind)) closePanel();
      function show(kind) {
        closePanel();
        if (kind) {
          childKind = kind;
          child = mountStudioPanel(dock, editor, kind);
          const objects = contentStudios[kind].objects(editor.getDocument(), editor.slideIndex);
          if (objects.length === 1) child.selectObject(objects[0].path);
        }
        refresh();
      }
      const shortcuts = ["chart", "table"];
      for (const kind of shortcuts) {
        if (!available.includes(kind)) continue;
        const open = childKind === kind;
        const toggle = button(controls, kind === "chart" ? "Chart controls" : "Table controls", run(() => show(open ? undefined : kind)));
        toggle.setAttribute("aria-expanded", String(open));
      }
      const more = available.filter(kind => !shortcuts.includes(kind));
      if (more.length) {
        const active = more.includes(childKind);
        const prompt = active ? "Close panel" : "Choose…";
        select("More controls", [prompt, ...more.map(studioTitle).sort()], active ? studioTitle(childKind) : prompt,
          title => show(more.find(kind => studioTitle(kind) === title)));
      }
    }
    if (adapter.kind === "asset") upload("Add picture and slide", async file => {
      selectObject(await addPictureAsset(editor, file));
    });
    if (adapter.kind === "catalog") button(controls, "Embed dependencies", run(() => embedDependencies(editor)));
    if (adapter.kind === "export" && !target) button(controls, "Add export settings", run(({ deck }) => {
      editor.session.applyPatch([{ op: "add", path: "/extensions", value: { ...deck.extensions, [exportKey]: { reader: "powerpoint" } } }]);
    }));
    diagramCode?.update(target);
    if (!target) {
      tools?.update();
      if (targets.length) {
        select("Object", ["Choose…", ...targets.map(item => item.path)], "Choose…", selectObject);
        status.textContent = (/^[aeiou]/.test(adapter.kind) ? "Select an " : "Select a ") + adapter.kind + " to edit.";
        return;
      }
      status.textContent = "No " + adapter.kind + " on this slide.";
      return;
    }
    if (targets.length > 1) select("Object", targets.map((item) => item.path), target.path, selectObject);
    if (adapter.kind === "shape" && target.value.shape) picker = drawingPicker(button(controls, "Shape", null), target, run);
    if (adapter.kind === "icon") picker = iconDialog(button(controls, "Icon gallery", null), target, editor);
    function choosePart(label, count, names) {
      const index = part?.path === target.path && part.index < count ? part.index : 0;
      const choices = names ?? Array.from({ length: count }, (_, i) => String(i + 1));
      if (count > 1) select(label, choices, choices[index], (choice) => {
        part = { path: target.path, index: choices.indexOf(choice) };
        refresh();
      });
      return index;
    }
    function upload(label, change, accept = IMAGE_ACCEPT) {
      const input = add(controls, "input");
      input.type = "file";
      input.hidden = true;
      input.accept = accept;
      input.setAttribute("aria-label", label);
      input.onchange = run(async () => {
        const file = input.files[0];
        input.value = "";
        if (file) await change(file);
      });
      button(controls, label, () => input.click());
    }
    adapter.controls?.(target, editor, select, fields, choosePart, upload);
    if (adapter.kind === "composition" || adapter.kind === "group") {
      mountTrackWeights(target, editor, { controls, add, run });
    }
    if (adapter.kind === "chart" && !controls.querySelector('[data-studio-field="Chart type"]')) {
      add(controls, "small", "Only " + target.value.type + " fits these settings. Choose another example to try a different data layout.");
    }
    tools?.update(target, (name, toggle) => button(controls, name, run(toggle)));
    if (adapter.kind === "catalog") {
      const settings = portabilitySettings(editor.getDocument(), target, options.catalogs);
      add(controls, "small", settings.group + " · " + settings.kind + " · " + settings.id + " · " +
        settings.uses.length + " uses · " + settings.missing.length + " unresolved");
      button(controls, "Use record", run(() => useRecord(editor, target)));
      if (target.group !== "custom") button(controls, "Make local", run(() => {
        const madeFrom = { deck: editor.getDocument(), pointer: pointerOf(target) };
        if (selectObject(makeLocal(editor, target))) anchor.madeFrom = madeFrom;
      }));
      if (settings.updates.length) button(controls, "Review update", run(() => {
        active = "Settings";
        inspector.open = true;
        inspect();
        if (!controls.querySelector("[data-apply-record]")) {
          const apply = button(controls, "Apply gallery update", run(() => { updateRecord(editor, target); }));
          apply.dataset.applyRecord = "";
        }
        inspector.scrollIntoView({ block: "nearest" });
        return "Compare the embedded and current records in Settings before applying the update.";
      }));
    }
    if (adapter.kind === "export") {
      const { pptx, problem } = portabilitySettings(editor.getDocument(), target, options.catalogs);
      if (problem) { status.textContent = problem; return; }
      add(controls, "small", "OPF preview · PPTX uses " + pptx.typefaces + " typefaces and " + pptx.slideNumberFields + " page numbers in phrases." +
        (pptx.provenance === "full" ? " Full round-trip data includes authoring metadata." : " Reduced round-trip data can lose authoring details."));
      if (options.readPptx && options.export?.exportPptx) {
        button(controls, "Compare round trip", run(() => compare()));
        upload("Import PowerPoint", compare, ".pptx");
      }
    }
    if (Object.hasOwn(intentStudios, adapter.kind)) {
      add(controls, "small", intentSummary(editor.getDocument(), editor.slideIndex, target, options.catalogs));
    }
    if (adapter.kind === "reference") button(controls, "Add references slide", run(({ deck }) => {
      const slide = referencesSlideFor(deck);
      if (!slide.list?.length) throw new Error("Cite a source first.");
      editor.session.applyPatch([{ op: "add", path: "/slides/-", value: slide }], { rejectInvalid: true });
      editor.setSlide(deck.slides.length);
      return "Added a snapshot of the cited sources.";
    }));
    if (adapter.kind === "image") {
      const image = describeImage(editor.getDocument(), target.path);
      if (image.error || !image.assetSrc?.startsWith("data:image/")) add(controls, "small", "Use a local PNG or JPEG for pixel cropping.");
      else button(controls, "Crop picture", run(async () => {
        if (!await editor.canvas?.cropImage(target.path)) return "Select an embedded picture to crop.";
      }));
    }
    if (adapter.kind === "asset") {
      const count = mediaSettings(editor.getDocument(), target).references;
      add(controls, "small", count + (count === 1 ? " reference" : " references") + " in this deck");
    }
    if (adapter.kind === "video") add(controls, "small", "Present plays the clip. The preview shows its picture or a play badge, and an HTTPS video opens from the link in PowerPoint.");
    if (adapter.kind === "embed") add(controls, "small", "Preview and PowerPoint use a linked picture or card. The editor never opens the page.");
    if (layouts && editor.views.includes("layouts")) button(controls, "Edit regions", run(editRegions));
    else if (target.path) button(controls, "Edit " + adapter.kind, () => editor.select(target.parts ?? target.path));
    if (editor.sourcePane && !child) button(controls, "Show in source", () => {
      const range = revealStudioObject(editor.sourcePane, target, true);
      status.textContent = range?.exact ? "" : "This setting has no separate entry in the current source.";
    });
    if (adapter.kind === "data-source") add(controls, "small", "Provenance only. OPF never connects or refreshes. Keep credentials out.");
    if (adapter.kind === "template") button(controls, "Copy filled example", run(async ({ deck }) => {
      await dom.defaultView.navigator.clipboard.writeText(JSON.stringify(filledExample(deck, options.catalogs), null, 2));
      return "Copied a filled deck using current values and examples.";
    }));
    for (const scope of host || dock ? [adapter.kind] : [adapter.kind, "deck"]) button(controls, "Copy " + scope, run(async (snapshot) => {
      const value = scope === "deck" ? (Object.hasOwn(iconStudios, adapter.kind) ? await portableIcons(snapshot.deck, options.catalogs)
        : Object.hasOwn(intentStudios, adapter.kind) || Object.hasOwn(portabilityStudios, adapter.kind) ? embed(snapshot.deck, { catalogs: options.catalogs }).document : snapshot.deck) : layouts
        ? studioLayoutRecord(snapshot.deck, snapshot.target.value, options.catalogs) : snapshot.target.value;
      await dom.defaultView.navigator.clipboard.writeText(JSON.stringify(value, null, 2));
      return "Copied " + scope;
    }));
    if (adapter.kind === "chart" || adapter.kind === "table") {
      button(controls, "Copy block with data", run(async (snapshot) => {
        const block = standaloneBlock(adapter.kind, snapshot.target.value, snapshot.deck);
        await dom.defaultView.navigator.clipboard.writeText(JSON.stringify(block, null, 2));
        return "Copied the " + adapter.kind + " with inline data. Paste it into a slide’s blocks array.";
      })).title = "Include all rows and the selected dataset fields, or all columns if no fields are specified. Omit data source details.";
    }
    for (const action of actions) button(controls, action.label, run(action.run));
  }
  const subscriptions = [];
  const listen = (event, handler) => subscriptions.push(editor.on(event, handler));
  listen("source", refresh);
  listen("sync", refresh);
  listen("slide", () => {
    if (!host) remember();
    refresh();
  });
  listen("readOnly", refresh);
  listen("cursor", ({ pointer }) => {
    if (stopped) return;
    const match = followStudioCursor(editor, adapter, pointer);
    if (!match || match.path === current().target?.path) return;
    remember(match);
    if (selected.startsWith("slides.")) editor.select(selected);
    refresh();
  });
  function follow({ path, items }) {
    if (stopped) return;
    const { targets, target } = current();
    // A block's fill, line and effects are settings inside its shape, picture or connector. The one that is open stays open.
    const settings = host && path && Object.values(studioDrawingKeys).includes(adapter.kind) ? targets.filter(item =>
      item.path.startsWith(path + ".") && /^(?:(?:shape|image|connector)\.)?\w+$/.test(item.path.slice(path.length + 1))) : [];
    const match = items?.length > 1 ? undefined : targets.findLast(item =>
      path === item.path || path?.startsWith(item.path + ".") || (host && item.path === path + "." + adapter.kind))
      ?? settings.find(item => item.path === target?.path) ?? settings[0];
    if (host || (match && match.path !== target?.path)) { remember(match); refresh(); }
  }
  listen("selection", follow);
  listen("destroy", destroy);
  editor.ready.then(() => {
    if (stopped) return;
    if (host) {
      const item = editor.selection;
      if (item && !anchor) return follow(Array.isArray(item) ? { items: item, path: item[0]?.path } : item);
    }
    const first = entries[0]?.object;
    if (first === undefined || !selectObject(first)) refresh();
  }).catch((error) => { if (!stopped) status.textContent = error.message; });
  return {
    editor,
    get selectedObject() { return stopped ? undefined : current().target?.path; },
    selectObject,
    destroy,
  };
  function destroy() {
    if (stopped) return;
    stopped = true;
    lastView = undefined;
    for (const off of subscriptions) off();
    closePanel();
    picker?.destroy(); examplesView?.destroy(); tools?.destroy(); diagramCode?.destroy();
    if (!host && !editor.destroyed) editor.destroy();
    bar.remove(); dock?.remove(); report?.remove(); frame?.remove(); inspector.remove();
    if (host) root.remove();
  }
}
