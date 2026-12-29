import { proseObjects } from "./studio-catalog.js";
import { COLOR_NAMES, IMAGE_BACKGROUND_FITS, PATTERN_PRESETS, readBackground, setBackground, THEME_BACKGROUND_SLOTS } from "./background-options.js";

const options = (values, current) => [...new Set([String(current), ...values.map(String)])];
const rich = (value) => typeof value === "object" && !Array.isArray(value);

function textControls({ path, value }, editor, select, fields, choosePart) {
  const runs = Array.isArray(value.text) ? value.text : [value.text];
  const index = choosePart?.("Run", runs.length) ?? 0;
  const current = runs[index] ?? "";
  const run = typeof current === "string" ? { text: current } : current;
  const update = (changes) => {
    const next = { ...run, ...changes };
    for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
    const result = [...runs];
    result[index] = Object.keys(next).length === 1 ? next.text : next;
    editor.session.set(path, !Array.isArray(value.text) && typeof result[0] === "string" ? result[0] : result, { rejectInvalid: true });
  };
  for (const [key, label] of [["bold", "Bold"], ["italic", "Italic"], ["underline", "Underline"]]) {
    select(label, ["Inherit", "On", "Off"], run[key] == null ? "Inherit" : run[key] ? "On" : "Off", (choice) =>
      update({ [key]: choice === "Inherit" ? undefined : choice === "On", ...(key === "bold" ? { fontWeight: undefined } : {}) }));
  }
  const color = typeof run.color === "object" ? "Custom" : run.color ?? "Inherit";
  select("Text color", options(["Inherit", ...COLOR_NAMES], color), color, (choice) => {
    if (choice !== "Custom") update({ color: choice === "Inherit" ? undefined : choice });
  });
  fields?.([["text", "Run text", run.text, true], ["link", "Link", run.link]], ({ text, link }) => update({ text, link: link || undefined }));
}

const styles = ["numbers", "roman-upper", "roman-lower", "alpha-upper", "alpha-lower"];
function listControls({ path, value }, editor, select, fields, choosePart) {
  const key = path.split(".").at(-1);
  const entries = value[key];
  const index = choosePart?.("Item", entries.length) ?? 0;
  const entry = entries[index];
  const item = rich(entry) ? entry : { text: entry };
  const set = (items) => editor.session.set(path, items, { rejectInvalid: true });
  const change = (next) => set(entries.map((old, i) => i === index ? next : old));
  const parent = path.slice(0, -(key.length + 1));
  const owner = parent.split(".").reduce((node, part) => node[part], editor.getDocument());
  const number = value.numbering;
  const level = item.level ?? 0;
  const marker = Array.isArray(number) ? number[Math.min(level, number.length - 1)] : number;
  const style = typeof marker === "string" ? marker : marker?.style ?? (marker ? "numbers" : "none");
  select("Numbering", ["none", ...styles], style, (choice) => {
    const next = { ...owner };
    const changed = choice !== "none" && rich(marker) ? { ...marker, style: choice } : choice;
    if (Array.isArray(number)) {
      const levels = [...number];
      const at = Math.min(level, 8);
      while (levels.length <= at) levels.push(levels.at(-1));
      levels[at] = changed;
      if (levels.every((v) => v === "none")) delete next.numbering;
      else next.numbering = levels;
    } else if (choice === "none") delete next.numbering;
    else next.numbering = changed;
    editor.session.set(parent, next, { rejectInvalid: true });
  });
  select("Edit list", ["Choose…", "Insert after", ...(entries.length > 1 ? ["Remove item"] : [])], "Choose…", (action) => {
    const result = [...entries];
    if (action === "Insert after") result.splice(index + 1, 0, "New item");
    if (action === "Remove item") result.splice(index, 1);
    set(result);
  });
  if (!entries.length) return;
  select("Indent level", options([0, 1, 2, 3, 4, 5, 6, 7, 8], level), String(level), (choice) => change({ ...item, level: Number(choice) }));
  if (style !== "none") {
    const start = item.start ?? "Continue";
    select("Restart at", options(["Continue", 1, 2, 3, 4, 5, 10], start), String(start), (choice) => {
      const next = { ...item };
      if (choice === "Continue") delete next.start;
      else next.start = Number(choice);
      change(next);
    });
  }
  const runs = Array.isArray(item.text) ? item.text : [item.text];
  fields?.(runs.map((run, i) => ["run" + i, "Item " + (index + 1) + (runs.length > 1 ? " run " + (i + 1) : ""), rich(run) ? run.text : run, true]), (values) => {
    const next = runs.map((run, i) => rich(run) ? { ...run, text: values["run" + i] } : values["run" + i]);
    const text = Array.isArray(item.text) ? next : next[0];
    change(rich(entry) ? { ...entry, text } : text);
  });
}

export const proseStudios = {
  text: { kind: "text", objects: (deck, index) => proseObjects(deck, index, "text"), controls: textControls },
  list: { kind: "list", objects: (deck, index) => proseObjects(deck, index, "list"), controls: listControls },
};

export function backgroundControls({ path, value }, editor, select, fields) {
  const scope = path.startsWith("slides.") ? { slideIndex: Number(path.split(".")[1]) } : {};
  const state = readBackground(editor.getDocument(), scope);
  const set = (spec) => setBackground(editor.session, spec, scope);
  // Keep authored appearance, transforms and any other unedited properties.
  const patch = (props) => editor.session.set(path, { ...value, ...props }, { rejectInvalid: true });
  if (state.type === "theme") select("Theme slot", THEME_BACKGROUND_SLOTS, state.slot, set);
  if (state.type === "solid") {
    const color = typeof state.color === "string" ? state.color : "Custom";
    select("Background color", options(COLOR_NAMES, color), color, (next) => {
      if (next !== "Custom") set({ color: next, opacity: state.opacity });
    });
    fields?.([["color", "Custom color", color === "Custom" ? "" : color]], ({ color }) =>
      set({ color, opacity: state.opacity }));
  }
  if (state.type === "gradient") {
    select("Gradient type", ["linear", "radial", "rectangle"], state.gradientType ?? "linear", (type) =>
      set({ ...value, gradient: { ...value.gradient, type } }));
    const angle = state.angle ?? 90;
    if (!state.gradientType || state.gradientType === "linear") select("Gradient angle", options([0, 45, 90, 135, 180, 225, 270, 315], angle), String(angle), (next) =>
      patch({ gradient: { ...value.gradient, angle: Number(next) } }));
    for (const [index, stop] of state.stops.entries()) {
      const color = typeof stop.color === "string" ? stop.color : "Custom";
      select("Stop " + (index + 1), options(COLOR_NAMES, color), color, (next) => {
        if (next !== "Custom") patch({ gradient: { ...value.gradient, stops: state.stops.map((s, i) => i === index ? { ...s, color: next } : s) } });
      });
    }
  }
  if (state.type === "pattern") select("Pattern", options(PATTERN_PRESETS, value.pattern.preset), value.pattern.preset, (preset) =>
    patch({ pattern: { ...value.pattern, preset } }));
  // A picture's own settings are inside `image`; the other kinds have their opacity beside them.
  const picture = state.type !== "image" ? undefined : typeof value === "string" ? { src: value } : typeof value.image === "string" ? { src: value.image } : value.image;
  const patchPicture = (props) => set({ ...(typeof value === "string" ? {} : value), image: { ...picture, ...props } });
  if (picture) select("Image fit", IMAGE_BACKGROUND_FITS, state.fit, (fit) => patchPicture({ fit }));
  if (picture) select("Background opacity", options([0.25, 0.5, 0.75, 1], state.opacity ?? 1), String(state.opacity ?? 1), (next) =>
    patchPicture({ opacity: Number(next) }));
  else if (typeof value === "object" && value.lighten === undefined && value.darken === undefined) select("Background opacity", options([0.25, 0.5, 0.75, 1], state.opacity ?? 1), String(state.opacity ?? 1), (next) =>
    patch({ opacity: Number(next) }));
}
