import { structureObjects } from "./studio-structure.js";

function metadata({ path, value }, editor, select, fields) {
  const keys = path ? [["title", "Slide title"], ["section", "Section"], ["notes", "Speaker notes", true]]
    : [["name", "Deck name"], ["description", "Description", true], ["audience", "Audience"]];
  // A plain input must never flatten a rich title or erase its links.
  const entries = keys.filter(([key]) => value[key] == null || typeof value[key] === "string")
    .map(([key, label, multiline]) => [key, label, value[key], multiline]);
  fields?.(entries, (values) => {
    const prefix = path ? "/" + path.replaceAll(".", "/") : "";
    const changes = entries.filter(([key]) => (value[key] ?? "") !== values[key]).map(([key]) => {
      const pointer = prefix + "/" + key;
      return values[key] ? { op: "add", path: pointer, value: values[key] } : { op: "remove", path: pointer };
    });
    if (changes.length) editor.session.applyPatch(changes, { rejectInvalid: true });
  });
  if (path) select("In slideshow", ["Yes", "No"], value.hidden ? "No" : "Yes", (choice) =>
    editor.session.set(path + ".hidden", choice === "No", { rejectInvalid: true }));
}

function arrange({ path, value, family }, editor, select, _fields, choosePart) {
  const group = family === "group";
  const flow = group ? value.composition ?? {} : value;
  function option(key, label, choices) {
    const current = flow[key] == null ? "Inherit" : typeof flow[key] === "object" ? "Custom" : String(flow[key]);
    select(label, [...new Set(["Inherit", ...choices.map(String), current])], current, (choice) => {
      if (choice === "Custom") return;
      const next = { ...flow };
      if (choice === "Inherit") delete next[key];
      else next[key] = typeof choices[0] === "number" ? Number(choice) : choice;
      editor.session.set(group ? path + ".composition" : path, next, { rejectInvalid: true });
    });
  }
  option("mode", "Arrangement", ["auto", "grid", "row", "column"]);
  if (flow.mode === "grid") option("columns", "Columns", Array.from({ length: 12 }, (_, i) => i + 1));
  option("gap", "Gap", [0, 0.01, 0.02, 0.04, 0.06, 0.1]);
  option("padding", "Padding", [0, 0.02, 0.04, 0.08, 0.12, 0.2]);
  option("tracks", "Tracks", ["shared", "none"]);
  if (!group || value.blocks.length < 2) return;
  const index = choosePart?.("Child", value.blocks.length) ?? 0;
  select("Move to", value.blocks.map((_, i) => String(i + 1)), String(index + 1), (choice) => {
    const blocks = [...value.blocks];
    blocks.splice(Number(choice) - 1, 0, ...blocks.splice(index, 1));
    editor.session.set(path + ".blocks", blocks, { rejectInvalid: true });
  });
}

export const structureStudios = Object.fromEntries(["deck", "slide", "composition", "group"].map((kind) => [kind, {
  kind, objects: (deck, index) => structureObjects(deck, index, kind),
  controls: kind === "deck" || kind === "slide" ? metadata : arrange,
}]));
