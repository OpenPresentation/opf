import { embed, resolveSlideContext, validate } from "@openpresentation/opf";
import { CHART_LEGEND_POSITIONS, readChartOptions, setChartOptions } from "./chart-options.js";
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
    adapter.controls?.(target, editor, select);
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
