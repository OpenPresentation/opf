import { coerceVariableValue, resolveVariables, validate } from "@openpresentation/opf";
import { dataObjects } from "./studio-data.js";
import { datasetUsage } from "./grid-model.js";

function save(editor, parts, value) {
  // JSON Pointer preserves a dotted identifier as one key.
  editor.session.applyPatch([{ op: "replace", path: "/" + parts.join("/"), value }], { rejectInvalid: true });
}

function metadata(controls, target, editor, fields) {
  fields?.(controls.map(([key, label]) => [key, label, target.value[key]]), (values) => {
    const next = { ...target.value };
    for (const [key] of controls) {
      if (values[key] === (target.value[key] ?? "")) continue;
      if (values[key]) next[key] = values[key];
      else delete next[key];
    }
    save(editor, target.parts, next);
  });
}

function dataset(target, editor, select, fields, choosePart) {
  const { value, parts } = target;
  const row = choosePart?.("Row", value.rows.length) ?? 0;
  const cells = value.rows[row] ?? [];
  const indexes = cells.map((_, i) => i).filter(i => cells[i] === null || typeof cells[i] !== "object");
  const entries = [["title", "Dataset title", value.title], ["query", "Source query", value.query, true], ["version", "Data version", value.version]];
  for (const i of indexes) entries.push(["cell" + i, value.columns[i]?.name ?? value.columns[i], String(cells[i] ?? "")]);
  fields?.(entries, (values) => {
    const next = structuredClone(value);
    for (const key of ["title", "query", "version"]) {
      if (values[key] === (value[key] ?? "")) continue;
      if (values[key]) next[key] = values[key];
      else delete next[key];
    }
    for (const i of indexes) {
      const raw = values["cell" + i];
      if (raw === String(cells[i] ?? "")) continue;
      const type = value.columns[i]?.type ?? typeof cells[i];
      if (raw !== "" && type === "number" && (!raw.trim() || !Number.isFinite(Number(raw)))) throw new Error("Enter a number in column " + (i + 1) + ".");
      if (raw !== "" && type === "boolean" && !["true", "false"].includes(raw)) throw new Error("Enter true or false in column " + (i + 1) + ".");
      next.rows[row][i] = raw === "" ? null : type === "number" ? Number(raw) : type === "boolean" ? raw === "true" : raw;
    }
    save(editor, parts, next);
  });
  const sources = Object.keys(editor.getDocument().datasources ?? {});
  if (sources.length && typeof value.datasource !== "object") {
    select("Data source", ["(none)", ...sources], value.datasource ?? "(none)", (choice) => {
      const next = { ...value };
      if (choice === "(none)") delete next.datasource;
      else next.datasource = choice;
      save(editor, parts, next);
    });
  }
}

function source(target, editor, _select, fields) {
  metadata([["title", "Source title"], ["connector", "Connector"], ["src", "Location"], ["license", "License"], ["refreshEvery", "Refresh interval"]], target, editor, fields);
}

function variable(target, editor, select, fields, choosePart) {
  if (target.family === "template") {
    const variables = dataObjects(target.value, "variable");
    if (!variables.length) return;
    const index = choosePart?.("Input", variables.length) ?? 0;
    target = variables[index];
  }
  const { value, parts } = target;
  if (typeof value === "string") {
    fields?.([["color", "Color", value, "color"]], ({ color }) => save(editor, parts, color));
    return;
  }
  const entries = [["label", "Input label", value.label]];
  for (const key of ["value", "example"]) {
    const current = value[key];
    if (current !== undefined && typeof current === "object" && value.type !== "list") continue;
    entries.push([key, key === "value" ? "Value" : "Example value", Array.isArray(current) ? current.join("\n") : String(current ?? ""), value.type === "list" || value.type === "text"]);
  }
  fields?.(entries, (values) => {
    const next = { ...value };
    for (const [key, , initial] of entries) {
      const raw = values[key];
      if (raw === (initial ?? "")) continue;
      if (!raw) delete next[key];
      else if (key === "label") next.label = raw;
      else {
        const result = coerceVariableValue(value.type, value.type === "list" ? raw.split(/\r?\n/) : raw);
        if (!result.ok) throw new Error(result.message);
        next[key] = result.value;
      }
    }
    save(editor, parts, next);
  });
  select("Required", ["Yes", "No"], value.required === false ? "No" : "Yes", (choice) =>
    save(editor, parts, { ...value, required: choice === "Yes" }));
}

export function filledExample(deck, catalogs) {
  const { presentation } = resolveVariables(deck, {}, { examples: true, strict: true });
  if (presentation.template || !validate(presentation, { catalogs }).valid) throw new Error("Supply all required inputs first.");
  return presentation;
}

export function dataSettings(deck, target) {
  if (target.family === "dataset") {
    const id = target.value.datasource;
    return { consumers: datasetUsage(deck, target.id).map(item => item.path), source: typeof id === "string" && Object.hasOwn(deck.datasources ?? {}, id) ? deck.datasources[id] : id };
  }
  if (target.family === "data-source") return {
    datasets: Object.entries(deck.datasets ?? {}).filter(([, value]) => value.datasource === target.id).map(([id]) => id),
  };
  return {};
}

export const dataStudios = Object.fromEntries(Object.entries({ dataset, "data-source": source, variable, template: variable }).map(([kind, controls]) => [
  kind, { kind, objects: (deck) => dataObjects(deck, kind), controls },
]));
