import { embed, resolveSlideContext, validate } from "@openpresentation/opf";
import { CHART_LEGEND_POSITIONS, readChartOptions, setChartOptions } from "./chart-options.js";
import { METRIC_TRENDS, readMetricTrend, setMetricTrend } from "./content-actions.js";
import { readTableStyleOfTable, setTableStyle, TABLE_STYLE_PRESETS } from "./table-options.js";
import { createOpfEditor } from "./workspace.js";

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

export const chartStudio = {
  kind: "chart",
  objects: (deck, index) => blockObjects(deck, index, "chart"),
  controls({ value, path }, editor, select) {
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

export const contentStudios = Object.freeze({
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
    fieldsFor(target, editor, fields, metric, [["label", "Metric label", metric.label], ["unit", "Unit", metric.unit]]);
  }),
  diagram: contentAdapter("diagram", (target, editor, select, fields) => {
    const diagram = typeof target.value === "string" ? { source: target.value } : target.value;
    const flow = /^(\s*(?:graph|flowchart)\s+)(LR|RL|TB|TD|BT)\b/;
    const direction = diagram.source.match(flow)?.[2];
    if (direction) select("Direction", ["LR", "RL", "TB", "TD", "BT"], direction, (next) =>
      editor.session.set(target.path, { ...diagram, source: diagram.source.replace(flow, "$1" + next) }));
    fieldsFor(target, editor, fields, diagram, [["source", "Diagram source", diagram.source, true], ["alt", "Alternative text", diagram.alt]]);
  }),
  code: contentAdapter("code", (target, editor, select, fields) => {
    const code = typeof target.value === "string" ? { source: target.value } : target.value;
    fieldsFor(target, editor, fields, code, [["source", "Code sample", code.source, true], ["language", "Language", code.language], ["filename", "Filename", code.filename]]);
  }),
  quote: contentAdapter("quote", (target, editor, select, fields) => {
    const quote = typeof target.value === "string" ? { text: target.value } : target.value;
    const entries = [["attribution", "Attribution", quote.attribution], ["role", "Role", quote.role]];
    if (typeof quote.text === "string") entries.unshift(["text", "Quotation", quote.text, true]);
    fieldsFor(target, editor, fields, quote, entries);
  }),
  timeline: contentAdapter("timeline", ({ path, value }, editor, select, fields) => {
    const events = Array.isArray(value) ? value : value.events;
    fields?.(events.flatMap((event, i) => [
      ["when" + i, "Date " + (i + 1), event.when],
      ["what" + i, "Event " + (i + 1), event.what],
    ]), (values) => {
      const updated = events.map((event, i) => {
        const next = { ...event, what: values["what" + i] };
        if (values["when" + i]) next.when = values["when" + i];
        else delete next.when;
        return next;
      });
      editor.session.set(path, Array.isArray(value) ? updated : { ...value, events: updated });
    });
  }),
});

export function inspectObject(deck, index, target, catalogs) {
  const { resolved } = resolveSlideContext(deck, index, { catalogs });
  return {
    "Object": target.value,
    "Settings": { design: deck.design, slide: deck.slides[index].design, layout: deck.slides[index].layout },
    "Resolved design": resolved,
    "Catalog records": embed(deck, { catalogs }).document.catalogs ?? {},
    "Complete deck": deck,
  };
}

/** A host supplies fonts, catalogs, exporters and optional account actions. Only the session owns a working copy. */
export function mountObjectStudio(root, adapter, { examples, actions = [], ...options }) {
  const dom = root.ownerDocument;
  function add(parent, tag, text) {
    const el = dom.createElement(tag);
    if (text != null) el.textContent = text;
    parent.append(el);
    return el;
  }
  if (!examples.length) throw new Error("Choose a starting example.");
  const bar = add(root, "div");
  bar.className = "opf-object-bar";
  const controls = add(bar, "span");
  const status = add(bar, "output");
  const frame = add(root, "div");
  frame.className = "opf-object-editor";
  const inspector = add(root, "details");
  add(inspector, "summary", "Inspect source and inherited settings");
  const tabs = add(inspector, "div");
  const code = add(inspector, "pre");
  const editor = createOpfEditor(frame, {
    layout: "full", panels: { thumbnails: false, review: false, design: false, sorter: false, outline: false, layouts: false },
    guardUnload: true, ...options, document: examples[0].document,
  });
  let active = "Object";
  let selected = "";
  let stopped = false;
  function current() {
    const deck = editor.getDocument();
    const targets = adapter.objects(deck, editor.slideIndex);
    const target = targets.find(({ path }) => path === selected) ?? targets[0];
    return { deck, targets, target };
  }
  function inspect() {
    if (!inspector.open) return;
    const { deck, target } = current();
    code.textContent = target && editor.sourceState?.status.kind === "valid"
      ? JSON.stringify(inspectObject(deck, editor.slideIndex, target, options.catalogs)[active], null, 2)
      : "Select a valid " + adapter.kind + " to inspect.";
  }
  function run(action) {
    return async () => {
      try {
        if (!editor.commit() || editor.readSource().draft) throw new Error("Fix the source errors first.");
        const { deck, target } = current();
        if (!validate(deck, { catalogs: options.catalogs }).valid) throw new Error("Fix the source errors first.");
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
  function refresh() {
    if (stopped) return;
    const { targets, target } = current();
    controls.replaceChildren();
    status.textContent = "";
    inspect();
    if (editor.sourceState?.status.kind !== "valid") {
      status.textContent = "Fix the source to resume editing.";
      return;
    }
    function select(label, choices, initial, update) {
      const field = add(add(controls, "label", label + " "), "select");
      for (const choice of choices) add(field, "option", choice);
      field.value = initial;
      field.onchange = run(() => { update(field.value); });
    }
    function fields(entries, update) {
      const pane = add(controls, "details");
      pane.className = "opf-object-fields";
      add(pane, "summary", "Edit fields");
      const form = add(pane, "form");
      for (const [key, label, initial, multiline] of entries) {
        const input = add(add(form, "label", label), multiline ? "textarea" : "input");
        input.name = key;
        input.value = initial ?? "";
        if (multiline) input.rows = 5;
        input.required = key === "source" || key === "text" || key.startsWith("what");
      }
      add(form, "button", "Apply fields").type = "submit";
      form.onsubmit = (event) => {
        event.preventDefault();
        const values = Object.fromEntries(new dom.defaultView.FormData(form));
        void run(() => { update(values); })();
      };
    }
    select("Example", ["Choose…", ...examples.map((e) => e.label)], "Choose…", (label) => {
      const sample = examples.find((e) => e.label === label);
      if (sample) {
        selected = "";
        editor.setDocument(sample.document, { rebase: false });
        editor.setSlide(0);
      }
    });
    if (!target) {
      status.textContent = "No " + adapter.kind + " on this slide.";
      return;
    }
    if (targets.length > 1) select("Object", targets.map((item) => item.path), target.path, (path) => {
      selected = path;
      editor.select(path);
      refresh();
    });
    adapter.controls?.(target, editor, select, fields);
    button(controls, "Edit " + adapter.kind, () => editor.select(target.path));
    for (const scope of [adapter.kind, "deck"]) button(controls, "Copy " + scope, run(async (snapshot) => {
      await dom.defaultView.navigator.clipboard.writeText(JSON.stringify(scope === "deck" ? snapshot.deck : snapshot.target.value, null, 2));
      return "Copied " + scope;
    }));
    for (const action of actions) button(controls, action.label, run(action.run));
  }
  editor.on("source", refresh);
  editor.on("sync", refresh);
  editor.on("selection", ({ path }) => {
    const match = current().targets.find((item) => path === item.path || path?.startsWith(item.path + "."));
    if (match && match.path !== selected) { selected = match.path; refresh(); }
  });
  editor.ready.then(refresh).catch((error) => { if (!stopped) status.textContent = error.message; });
  return { editor, destroy() { stopped = true; editor.destroy(); bar.remove(); frame.remove(); inspector.remove(); } };
}
