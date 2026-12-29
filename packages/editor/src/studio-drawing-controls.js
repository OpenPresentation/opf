import { drawingObjects } from "./studio-drawings.js";
import { setShapeProperties, setShapePreset, shapeLabel } from "./shape-options.js";
import { flatSettings, shapeNameIn } from "./setting-patches.js";
import { createShapeMenu } from "./shape-picker.js";
import { CONNECTOR_ROUTES, setConnector } from "./shape-overlays.js";

function drawing(kind, controls) {
  return { kind, objects: (deck, index) => drawingObjects(deck, index, kind), controls };
}

// Preserve a nonstandard authored value as a choice. Never coerce a custom
// dash array or a nested color reference merely by focusing the control.
function choice(select, label, values, initial, change) {
  const list = values.map(String);
  const selected = typeof initial === "object" ? "Custom" : String(initial);
  if (!list.includes(selected)) list.unshift(selected);
  select(label, list, selected, (text) => {
    const value = values.find((item) => String(item) === text);
    if (value !== undefined) change(value);
  });
}
const colors = ["accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "dark1", "light1"];
const widths = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 24, 32];
const distances = [0, 2, 4, 8, 12, 16, 20, 24, 36, 48, 64, 100];
const angles = [0, 30, 45, 60, 90, 135, 180, 225, 270, 315];
const dashes = ["solid", "dot", "dash", "longDash", "dashDot", "longDashDot", "longDashDotDot", "sysDot", "sysDash", "sysDashDot", "sysDashDotDot"];

function gradientControls(select, gradient, apply) {
  choice(select, "Gradient type", ["linear", "radial", "rectangle", "shape"], gradient.type ?? "linear",
    (type) => apply({ ...gradient, type }));
  if (!gradient.type || gradient.type === "linear") choice(select, "Gradient angle", angles, gradient.angle ?? 0,
    (angle) => apply({ ...gradient, angle }));
  for (const index of [0, gradient.stops.length - 1]) {
    choice(select, index ? "Last color" : "First color", colors, gradient.stops[index].color, (color) => {
      const stops = gradient.stops.map((stop, i) => i === index ? { ...stop, color } : stop);
      apply({ ...gradient, stops });
    });
  }
}

export const drawingStudios = {
  shape: drawing("shape", ({ path, value: block }, editor, select, fields) => {
    const value = flatSettings(block);
    const set = (props) => setShapeProperties(editor.session, path, props);
    choice(select, "Shape style", ["none", "subtle", "moderate", "intense"], value.style ?? "Inherit", (style) => set({ style }));
    choice(select, "Rotation", angles, value.rotate ?? 0, (rotate) => set({ rotate }));
    choice(select, "Fill color", [...colors, "none"], value.fill ?? "Inherit", (fill) => set({ fill }));
    if (path.includes(".blocks.") || path.includes(".shapes.") || path.includes(".decoration.")) {
      const entries = typeof value.text === "string" || value.text == null ? [["label", "Shape text", value.text]] : [];
      fields?.([...entries, ["alt", "Alternative text", value.alt]], ({ label, alt }) =>
        set({ ...(entries.length ? { text: label || null } : {}), alt: alt || null }));
    }
  }),
  fill: drawing("fill", ({ path, value: { fill } }, editor, select) => {
    const set = (value) => editor.session.set(path, value, { rejectInvalid: true });
    choice(select, "Fill color", [...colors, "none"], fill, set);
    if (fill.gradient) gradientControls(select, fill.gradient, (gradient) => set({ gradient }));
    if (fill.pattern) {
      const pattern = fill.pattern;
      choice(select, "Pattern", ["ltUpDiag", "cross", "diagCross", "pct20", "pct50"], pattern.preset,
        (preset) => set({ pattern: { ...pattern, preset } }));
      for (const [key, label] of [["foregroundColor", "Pattern ink"], ["backgroundColor", "Pattern paper"]]) {
        choice(select, label, colors, pattern[key] ?? "Inherit", (color) => set({ pattern: { ...pattern, [key]: color } }));
      }
    }
  }),
  stroke: drawing("stroke", ({ path, value: { stroke } }, editor, select) => {
    const line = stroke === "none" ? {} : stroke;
    const set = (fields) => editor.session.set(path, { ...line, ...fields }, { rejectInvalid: true });
    choice(select, "Line width", widths, line.width ?? "Inherit", (width) => set({ width }));
    choice(select, "Dash", dashes, line.dash ?? "solid", (dash) => set({ dash }));
    choice(select, "Cap", ["flat", "round", "square"], line.cap ?? "flat", (cap) => set({ cap }));
    choice(select, "Join", ["miter", "round", "bevel"], line.join ?? "miter", (join) => set({ join }));
    if (line.gradient) gradientControls(select, line.gradient, (gradient) => set({ gradient }));
    else choice(select, "Line color", colors, line.color ?? "Inherit", (color) => set({ color }));
  }),
  effect: drawing("effect", ({ path, value }, editor, select) => {
    const [key, effect] = Object.entries(value)[0];
    const set = (next) => editor.session.set(path, next, { rejectInvalid: true });
    if (typeof effect === "number") {
      choice(select, key === "softEdge" ? "Soft edge" : "Blur", distances, effect, set);
      return;
    }
    if (typeof effect === "string") {
      choice(select, "Shadow", ["soft", "hard", "perspective"], effect, set);
      return;
    }
    const control = (field, label, list) => choice(select, label, list, effect[field] ?? "Inherit",
      (item) => set({ ...effect, [field]: item }));
    control("opacity", "Effect opacity", [0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1]);
    if (key !== "reflection") control("color", "Effect color", colors);
    if (key === "glow") control("radius", "Glow radius", distances);
    else {
      control("blur", "Blur", distances);
      control("distance", "Distance", distances);
      if (key !== "reflection") control("angle", "Angle", angles);
      else control("size", "Reflection size", [0.1, 0.25, 0.5, 0.75, 1]);
    }
  }),
  connector: drawing("connector", ({ path, value }, editor, select) => {
    const owner = path.slice(0, -".connector".length);
    choice(select, "Route", CONNECTOR_ROUTES, value.connector.route ?? "straight",
      (route) => setConnector(editor.session, owner, { route }));
    const line = value.connector.stroke && value.connector.stroke !== "none" ? value.connector.stroke : {};
    const set = (props) => setShapeProperties(editor.session, owner, { stroke: { ...line, ...props } });
    choice(select, "Line width", widths, line.width ?? "Inherit", (width) => set({ width }));
    choice(select, "Arrowhead", ["none", "triangle", "stealth", "diamond", "oval", "arrow"], line.end?.type ?? "none",
      (type) => set({ end: { ...line.end, type } }));
  }),
};

export function drawingPicker(button, target, run) {
  button.textContent = "Shape · " + (shapeNameIn(target.value) ? shapeLabel(shapeNameIn(target.value)) : "Custom outline");
  return createShapeMenu(button, {
    selected: shapeNameIn(target.value),
    onPick: (name) => run(({ editor, target: current }) => {
      if (current?.path !== target.path) throw new Error("Select the shape again.");
      setShapePreset(editor.session, target.path, name);
    })(),
  });
}
