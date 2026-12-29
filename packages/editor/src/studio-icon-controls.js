import { embedIcons, ensureIcons, iconPathCommands } from "@openpresentation/opf/composition";
import { createIconPicker } from "./icon-picker.js";
import { iconTargetForSelection } from "./icon-options.js";
import { iconObjects } from "./studio-icons.js";

export async function portableIcons(deck, catalogs) {
  await ensureIcons(deck, { catalogs });
  return embedIcons(deck, { catalogs }).document;
}

export function iconDialog(button, target, editor) {
  const path = target.path.slice(0, -5);
  const selected = iconTargetForSelection(editor.getDocument(), path);
  if (selected?.path !== path || selected.target !== target.role) {
    button.remove();
    return;
  }
  const dialog = button.ownerDocument.createElement("dialog");
  dialog.setAttribute("aria-label", "Icon gallery");
  dialog.style.cssText = "width:min(32rem,90vw);max-height:80dvh;overflow:auto;border:1px solid #9996;border-radius:12px;padding:20px";
  const close = button.ownerDocument.createElement("button");
  close.textContent = "Close gallery";
  close.type = "button";
  close.onclick = () => dialog.close();
  dialog.append(close);
  button.after(dialog);
  let picker;
  button.onclick = () => {
    picker ??= createIconPicker(dialog, { editor: editor.session, getSelectedPath: () => path, onChange: () => dialog.close() });
    dialog.showModal();
    picker.open();
    dialog.querySelector("input[type=search]")?.focus();
  };
  return { destroy() { picker?.destroy(); dialog.close(); dialog.remove(); } };
}

function choice(select, label, choices, initial, update) {
  const current = String(initial ?? "Inherit");
  select(label, [...new Set([current, ...choices])], current, (value) => {
    if (value !== current) update(value);
  });
}

function icon({ path, value, role }, editor, select) {
  const own = typeof value === "string" ? { name: value } : value;
  const set = (patch) => editor.session.set(path, { ...own, ...patch }, { rejectInvalid: true });
  if (own.name) {
    const deck = editor.getDocument();
    const local = iconObjects(deck, 0, "icon-set").flatMap(({ id, value: record }) =>
      Object.keys(record.icons).map(key => id + ":" + key));
    const names = [...local, ...Object.keys(deck.icons ?? {})];
    if (names.length) choice(select, "Glyph", names, own.name, name => set({ name }));
  }
  const colors = ["accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "light1", "dark1"];
  choice(select, "Glyph color", colors, own.color, color => set({ color }));
  if (role === "shape") return;
  choice(select, "Icon size", ["24", "32", "48", "64", "80", "96", "128"], own.size, size => set({ size: Number(size) }));
  const chip = typeof own.chip === "object" ? own.chip : {};
  choice(select, "Chip shape", ["ellipse", "roundedRectangle", "rectangle", "hexagon", "none"], own.chip === "none" ? "none" : chip.shape,
    shape => set({ chip: shape === "none" ? "none" : { ...chip, shape } }));
  if (own.chip !== "none") choice(select, "Chip fill", colors, chip.fill, fill => set({ chip: { ...chip, shape: chip.shape ?? "ellipse", fill } }));
}

function iconSet({ path, value }, editor, select, fields, choose) {
  const set = (patch) => editor.session.set(path, { ...value, ...patch }, { rejectInvalid: true });
  choice(select, "Drawing style", ["stroke", "fill"], value.style, style => set({ style }));
  if (value.style === "stroke") {
    choice(select, "Stroke width", ["1", "1.5", "2", "2.5", "3", "4"], value.strokeWidth ?? 2,
      width => set({ strokeWidth: Number(width) }));
    choice(select, "Line cap", ["round", "butt", "square"], value.strokeLinecap ?? "round", strokeLinecap => set({ strokeLinecap }));
    choice(select, "Line join", ["round", "miter", "bevel"], value.strokeLinejoin ?? "round", strokeLinejoin => set({ strokeLinejoin }));
  }
  const keys = Object.keys(value.icons);
  if (!keys.length) return;
  const key = keys[choose?.("Edit glyph", keys.length, keys) ?? 0];
  const current = value.icons[key];
  const paths = typeof current === "string" ? { path: current } : current;
  const entries = Object.entries(paths).map(([part, data]) => [part, key + " " + part, data, true]);
  fields?.([["name", "Set name", value.name], ...entries], (values) => {
    const glyph = {};
    for (const [part] of entries) {
      const data = values[part].trim();
      if (!/^[Mm][MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+$/.test(data) || iconPathCommands(data).length < 2) {
        throw new Error("Enter SVG path commands beginning with M for " + key + ".");
      }
      glyph[part] = data;
    }
    set({ name: values.name, icons: { ...value.icons, [key]: glyph.path ?? glyph } });
  });
}

export const iconStudios = Object.fromEntries(Object.entries({ icon, "icon-set": iconSet }).map(([kind, controls]) => [
  kind, { kind, objects: (deck, index) => iconObjects(deck, index, kind), controls },
]));
