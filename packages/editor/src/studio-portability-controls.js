import { catalogReferenceSites, embed, resolveReference, validate } from "@openpresentation/opf";
import { applyCatalogUpdate, checkCatalogUpdates, moveToCustom } from "./catalogs.js";
import { catalogFields, exportChoices, exportKey, exportPreferences, portabilityObjects, withExportSettings } from "./studio-portability.js";

const recordRef = ({ group, id }) => group + ":" + id;
const options = { rejectInvalid: true };

function catalogControls({ group, kind, value, parts }, editor, select, fields) {
  if (group !== "custom") return;
  const entries = [["name", "Record name", value.name]];
  if (kind === "colorSchemes") {
    for (const key of ["accent1", "accent2", "dark1", "light1"]) {
      if (/^#[a-f0-9]{6}$/i.test(value[key])) entries.push([key, key, value[key], "color"]);
    }
  }
  if (kind === "fontSchemes") {
    for (const key of ["heading", "body"]) if (typeof value[key] === "string") entries.push([key, key, value[key]]);
  }
  fields?.(entries, edits => {
    const next = { ...value };
    for (const [key, input] of Object.entries(edits)) {
      if (key === "name" && !input.trim()) throw Error("Give the record a name.");
      if (input !== value[key] && !(input.startsWith("#") && input.toLowerCase() === value[key]?.toLowerCase())) next[key] = input;
    }
    editor.session.applyPatch([{ op: "replace", path: "/" + parts.join("/"), value: next }], options);
  });
}

const labels = { reader: "Reader", bodyText: "Body text", slideNumberFields: "Page numbers", typefaces: "Typefaces", embedFonts: "Embed fonts", provenance: "Round-trip data" };
function settingsControls(target, editor, select) {
  let settings;
  try { settings = exportPreferences(editor.getDocument()); } catch { return; }
  for (const [key, values] of Object.entries(exportChoices)) {
    const choices = ["Default", ...values.map(String)];
    select(labels[key], choices, String(settings[key] ?? "Default"), next => {
      const updated = { ...settings };
      if (next === "Default") delete updated[key];
      else updated[key] = values.find(value => String(value) === next);
      editor.session.applyPatch([{ op: "replace", path: "/extensions/" + exportKey, value: updated }], options);
    });
  }
}

export const portabilityStudios = {
  catalog: { kind: "catalog", objects: deck => portabilityObjects(deck, "catalog"), controls: catalogControls },
  export: { kind: "export", objects: deck => portabilityObjects(deck, "export"), controls: settingsControls },
};

export function portabilitySettings(deck, target, catalogs) {
  if (target.family === "export") {
    try {
      const profile = exportPreferences(deck);
      const keynote = profile.reader === "keynote";
      return { pptx: { reader: "powerpoint", bodyText: "measured", slideNumberFields: keynote ? "static" : "live",
        typefaces: keynote ? "safe" : "selected", embedFonts: "none", provenance: "full", ...profile } };
    } catch (error) { return { problem: error.message }; }
  }
  if (target.family !== "catalog") return {};
  const { group, kind, id } = target;
  const uses = catalogReferenceSites(deck).filter(site => {
    if (site.kind !== kind) return false;
    const found = resolveReference(deck, kind, site.reference, { catalogs, group: site.group });
    return found?.group === group && found.id === id;
  }).map(site => site.path.join("."));
  const updates = group === "custom" ? [] : checkCatalogUpdates(deck, { catalogs, refs: [{ kind, reference: recordRef(target) }] }).changes;
  return { group, kind, id, source: deck.catalogs[group].source, uses, updates, missing: embed(deck, { catalogs }).unresolved };
}

export function embedDependencies(editor) {
  const { document, added, unresolved } = embed(editor.getDocument(), { catalogs: editor.session.catalogs });
  if (unresolved.length) throw Error("Resolve " + unresolved.map(item => item.reference).join(", ") + " first.");
  if (!added.length) return "All referenced records are embedded.";
  editor.session.applyPatch([{ op: "add", path: "/catalogs", value: document.catalogs }], options);
  return "Embedded " + added.length + " records.";
}

export function useRecord(editor, target) {
  const field = catalogFields[target.kind];
  const ref = recordRef(target);
  const deck = editor.getDocument();
  const patch = field === "layout" ? { path: "/slides/" + editor.slideIndex + "/layout", value: ref }
    : ["theme", "fontScheme", "colorScheme"].includes(field) ? { path: "/design", value: { ...deck.design, [field]: ref } }
    : { path: "/" + field, value: ref };
  editor.session.applyPatch([{ op: "add", ...patch }], options);
}
export function makeLocal(editor, target) {
  const { to } = moveToCustom(editor.session, target);
  return ["catalogs", to.group, to.kind, to.id].join(".");
}
export function updateRecord(editor, target) {
  return applyCatalogUpdate(editor.session, { refs: [{ kind: target.kind, reference: recordRef(target) }] });
}

// Count changes for the entire JSON tree but bound the report. No source values
// or media bytes go into the diagnostic paths.
export function compareRoundTrip(before, after) {
  const paths = [];
  let changes = 0;
  function compare(left, right, path) {
    if (left === right) return;
    if (left && right && typeof left === "object" && typeof right === "object" && Array.isArray(left) === Array.isArray(right)) {
      for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
        compare(left[key], right[key], path + "/" + key.replaceAll("~", "~0").replaceAll("/", "~1"));
      }
    } else {
      changes++;
      if (paths.length < 40) paths.push(path);
    }
  }
  compare(before, after, "");
  return { changes, paths };
}

export async function readBack(deck, file, { readPptx, export: writer, catalogs }, progress) {
  const warnings = [];
  let bytes;
  if (file) {
    if (!file.size || file.size > 32 * 1024 * 1024 || !/\.pptx$/i.test(file.name)) throw Error("Choose a .pptx file up to 32 MiB.");
    bytes = new Uint8Array(await file.arrayBuffer());
  } else {
    const output = await writer.exportPptx(deck, { signal: new AbortController().signal, onProgress: progress });
    for (const note of output.warnings ?? []) warnings.push(typeof note === "string" ? note : note.message);
    const data = output.bytes ?? output;
    bytes = data instanceof Uint8Array ? data : new Uint8Array(data instanceof Blob ? await data.arrayBuffer() : data);
  }
  const imported = await readPptx(bytes, issue => warnings.push(issue.message));
  const report = validate(imported, { catalogs });
  const details = { bytes: bytes.length, slides: imported?.slides?.length, ...compareRoundTrip(deck, imported),
    valid: report.valid, warnings: [...new Set(warnings)], findings: report.findings.filter(item => item.severity !== "info").slice(0, 20) };
  return { details, document: report.valid ? withExportSettings(imported, exportPreferences(deck)) : null };
}
