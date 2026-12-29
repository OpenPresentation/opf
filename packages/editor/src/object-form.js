// CE-24: a plain form for any object of a deck, made from the OPF schema. Every field of the object is there with a label in words, its choices as a
// list and an example of what goes in it; a change is checked and saved as one undo step when the person leaves the field. The form asks the
// schema what an object holds, so a field a later version of the format adds appears here without a change to this file.
//
// (`createSchemaInspector` is the other schema form: it stages a draft and shows the raw field names, for people who know the format.)
import { getValueAtPath, hasValueAtPath, opfPathToJsonPointer, splitOpfPath } from "./index.js";
import { activeSchema, createSchemaValue, resolveSchema, schemaAtPath, schemaType, schemaVariants } from "./schema.js";

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const WORDS = { id: "ID", url: "Web address", src: "Address", alt: "Description for people who can't see it", ic: "Individual contributor", vp: "Vice president", "c-suite": "Executive", linkedin: "LinkedIn", github: "GitHub", youtube: "YouTube", tiktok: "TikTok", x: "X" };
/** A field or choice name in words: `attentionBudgetMinutes` → "Attention budget minutes". */
export function fieldLabel(name) {
  const key = String(name);
  if (Object.hasOwn(WORDS, key.toLowerCase())) return WORDS[key.toLowerCase()];
  const words = key.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
const problemOf = (error) => (error?.issues?.[0]?.message ?? error?.message ?? "This could not be saved.").replace(/^\/\S*:?\s*/, "");
let serial = 0;

/** What control a field takes, from its schema and its value. A field with a short text form (an asset, a logo) is a text field until it holds an object. */
export function fieldKind(schema, value) {
  const variants = schemaVariants(schema), active = value === undefined ? undefined : activeSchema(schema, value), type = value === undefined ? undefined : schemaType(active, value);
  if (type === "object" || type === "array" && value.some(isObject)) return type === "object" ? "object" : "list";
  const flat = variants.length ? variants : [schema], of = (name) => flat.find((variant) => schemaType(variant) === name);
  const choices = flat.flatMap((variant) => variant.const !== undefined ? [variant.const] : variant.enum ?? []);
  if (type === "array" || value === undefined && !of("string") && of("array")) {
    const items = resolveSchema((active ?? of("array")).items ?? {});
    return schemaVariants(items).concat(items).some((variant) => schemaType(variant) === "string") ? "lines" : "list";
  }
  if (choices.length && flat.every((variant) => variant.enum || variant.const !== undefined)) return "choice";
  if (of("string")) return "text";
  if (of("number") || of("integer")) return "number";
  if (of("boolean")) return "yesno";
  return of("object") ? "object" : "text";
}

const exampleOf = (schema) => { const found = schema.examples?.find((entry) => (typeof entry === "string" || typeof entry === "number") && String(entry).length <= 48 && !/^(?:data:|asset:)/.test(entry)); return found === undefined ? "" : `For example ${found}`; };
const longText = (name, value) => /^(?:bio|description|summary|text|notes)$/i.test(name) || typeof value === "string" && (value.length > 60 || value.includes("\n"));

/**
 * Mount the form of the object at `path`. `first` names the fields to show before "More fields" (a field with a value always shows), `hide` the
 * ones to leave out, `labels` other words for a field. Returns `{ element, refresh(), destroy() }`.
 */
export function createObjectForm(container, { session, path, first, hide = [], labels = {}, meta = { source: "form" }, onChange, onError } = {}) {
  if (!session || typeof session.applyPatch !== "function") throw new Error("An editor session is required.");
  const doc = container.ownerDocument, root = opfPathToJsonPointer(path), base = `opf-form-${++serial}`;
  const el = (tag, className, text) => { const node = doc.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
  const element = el("div", "opf-form");
  const opened = new Set();
  let destroyed = false, saving = false, count = 0;
  container.append(element);

  const read = (at) => getValueAtPath(session.presentation, at);
  const join = (parts) => opfPathToJsonPointer(parts);

  /** Save one change; the message of a refusal goes to `problem`, and what was typed stays. */
  function save(patches, problem) {
    if (!patches.length) return true;
    try {
      saving = true;
      session.applyPatch(patches, { ...meta, rejectInvalid: true });
      if (problem) problem.textContent = "";
      onChange?.();
      return true;
    } catch (error) {
      const message = problemOf(error);
      if (problem) problem.textContent = message;
      onError?.(message, error);
      return false;
    } finally { saving = false; }
  }
  const setPatch = (parts, value) => {
    const at = join(parts), present = hasValueAtPath(session.presentation, at);
    if (value === undefined) {
      if (!present) return [];
      // A group whose last field is cleared goes with it.
      const parent = parts.slice(0, -1), held = read(join(parent));
      return [{ op: "remove", path: parent.length > splitOpfPath(root).length && isObject(held) && Object.keys(held).length === 1 ? join(parent) : at }];
    }
    if (present && JSON.stringify(read(at)) === JSON.stringify(value)) return [];
    // The first field of a group that is not there yet brings the group.
    let own = parts, next = value;
    while (own.length > 1 && read(join(own.slice(0, -1))) === undefined) { next = { [own.at(-1)]: next }; own = own.slice(0, -1); }
    return [{ op: present ? "replace" : "add", path: join(own), value: next }];
  };

  function field(parts, name, schema, required) {
    const at = join(parts), value = read(at), kind = fieldKind(schema, value), label = labels[name] ?? fieldLabel(name), id = `${base}-${++count}`;
    if (kind === "object" || kind === "list") return nested(parts, name, schema, kind, label, required);
    const row = el("div", "opf-form-field"), caption = el("label", "opf-form-label", required ? `${label} (needed)` : label), problem = el("p", "opf-form-problem");
    caption.htmlFor = id;
    problem.id = `${id}-problem`;
    problem.setAttribute("role", "alert");
    let control;
    if (kind === "choice" || kind === "yesno") {
      control = el("select");
      const choices = kind === "yesno" ? [true, false] : (schemaVariants(schema).length ? schemaVariants(schema) : [schema]).flatMap((variant) => variant.const !== undefined ? [variant.const] : variant.enum ?? []);
      if (!required) control.append(new doc.defaultView.Option("Not set", ""));
      choices.forEach((choice, index) => control.append(new doc.defaultView.Option(choice === true ? "Yes" : choice === false ? "No" : fieldLabel(choice), String(index))));
      control.value = value === undefined ? "" : String(choices.indexOf(value));
      control.addEventListener("change", () => save(setPatch(parts, control.value === "" ? undefined : choices[Number(control.value)]), problem));
    } else {
      const text = kind === "lines" ? (value ?? []).join("\n") : value === undefined ? "" : String(value);
      control = el(kind === "lines" || kind === "text" && longText(name, value) ? "textarea" : "input");
      if (control.tagName === "INPUT") control.type = kind === "number" ? "number" : /email/i.test(name) ? "email" : "text";
      if (kind === "number") control.step = "any";
      if (control.tagName === "TEXTAREA") control.rows = 3;
      control.placeholder = kind === "lines" ? "One on each line" : exampleOf(schema);
      control.value = text;
      const commit = () => {
        const typed = control.value.trim();
        if (typed === String(kind === "lines" ? (read(at) ?? []).join("\n") : read(at) ?? "").trim()) { problem.textContent = ""; return; }
        if (!typed && required) { problem.textContent = `${label} is needed.`; return; }
        if (kind === "number" && typed && !Number.isFinite(Number(typed))) { problem.textContent = `${label} is a number.`; return; }
        save(setPatch(parts, !typed ? undefined : kind === "number" ? Number(typed) : kind === "lines" ? typed.split("\n").map((line) => line.trim()).filter(Boolean) : typed), problem);
      };
      control.addEventListener("change", commit);
      control.addEventListener("keydown", (event) => { if (event.key === "Enter" && control.tagName === "INPUT" && !event.isComposing) { event.preventDefault(); commit(); } });
    }
    control.id = id;
    control.dataset.path = at;
    control.setAttribute("aria-describedby", problem.id);
    if (required) control.setAttribute("aria-required", "true");
    if (schema.description) row.title = schema.description;
    row.append(caption, control, problem);
    return row;
  }

  /** A group of fields that opens: an object in the object, or a list of objects. */
  function nested(parts, name, schema, kind, label, required) {
    const at = join(parts), value = read(at), group = el("details", "opf-form-group"), head = el("summary", "opf-form-label", label), problem = el("p", "opf-form-problem");
    problem.setAttribute("role", "alert");
    group.open = opened.has(at);
    group.addEventListener("toggle", () => { if (group.isConnected) opened[group.open ? "add" : "delete"](at); });
    group.append(head);
    if (kind === "object") {
      if (value === undefined) {
        // Its fields are made when it opens: an object can hold objects of its own kind without end.
        const fill = () => { if (group.open && !group.querySelector("[data-path], details")) head.after(...fields(parts, activeSchema(schema, {}), [])); };
        group.addEventListener("toggle", fill);
        fill();
      }
      else group.append(...fields(parts, activeSchema(schema, value), []), ...(required ? [] : [remove(label, () => save(setPatch(parts, undefined), problem))]));
    } else {
      const items = value ?? [], itemSchema = resolveSchema(activeSchema(schema, items).items ?? schema.items ?? {});
      items.forEach((item, index) => {
        const entry = el("fieldset", "opf-form-item");
        entry.append(el("legend", "", titleOf(item) ?? `${label} ${index + 1}`));
        if (isObject(item)) entry.append(...fields([...parts, String(index)], activeSchema(itemSchema, item), []));
        else entry.append(field([...parts, String(index)], "value", itemSchema, true));
        entry.append(remove(titleOf(item) ?? String(index + 1), () => save(items.length === 1 && !required ? setPatch(parts, undefined) : [{ op: "remove", path: join([...parts, String(index)]) }], problem)));
        group.append(entry);
      });
      const add = el("button", "opf-form-button", "Add");
      add.type = "button";
      add.setAttribute("aria-label", `Add to ${label}`);
      add.addEventListener("click", () => { opened.add(at); const next = createSchemaValue(itemSchema); if (save(value === undefined ? setPatch(parts, [next]) : [{ op: "add", path: `${at}/-`, value: next }], problem)) refresh(); });
      group.append(add);
    }
    group.append(problem);
    return group;
  }
  const titleOf = (item) => typeof item === "string" ? item : isObject(item) ? [item.name, item.title, item.label, item.id].find((text) => typeof text === "string" && text.trim()) : undefined;
  function remove(label, run) {
    const button = el("button", "opf-form-button", "Remove");
    button.type = "button";
    button.setAttribute("aria-label", `Remove ${label}`);
    button.addEventListener("click", () => { if (run()) refresh(); });
    return button;
  }

  /** The rows of an object's fields: `shown` and every field with a value, then the rest behind "More fields". Without `shown`, all of them. */
  function fields(parts, schema, shown) {
    const properties = Object.entries(schema.properties ?? {}).filter(([name]) => !hide.includes(name)), needed = new Set(schema.required ?? []);
    const value = read(join(parts)) ?? {}, order = shown?.length ? shown : undefined;
    const row = ([name, own]) => {
      const resolved = resolveSchema(own), schema = own.description && !resolved.description ? { ...resolved, description: own.description } : resolved;
      return field([...parts, name], name, { ...schema, examples: own.examples ?? schema.examples }, needed.has(name));
    };
    if (!order) return properties.map(row);
    const main = [...order.flatMap((name) => properties.filter(([other]) => other === name)), ...properties.filter(([name]) => !order.includes(name) && (value[name] !== undefined && !needed.has(name) || needed.has(name) && value[name] === undefined))];
    const rest = properties.filter((entry) => !main.includes(entry));
    if (!rest.length) return main.map(row);
    const more = el("details", "opf-form-more"), key = `${join(parts)}#more`;
    more.open = opened.has(key);
    more.addEventListener("toggle", () => { if (more.isConnected) opened[more.open ? "add" : "delete"](key); });
    more.append(el("summary", "opf-form-label", "More fields"), ...rest.map(row));
    return [...main.map(row), more];
  }

  function refresh() {
    if (destroyed) return;
    const focused = element.contains(doc.activeElement) ? doc.activeElement.dataset.path : undefined, value = read(root);
    count = 0;
    if (!isObject(value)) { element.replaceChildren(); return; }
    element.replaceChildren(...fields(splitOpfPath(root), activeSchema(schemaAtPath(session.presentation, root), value), first));
    if (focused) [...element.querySelectorAll("[data-path]")].find((node) => node.dataset.path === focused)?.focus({ preventScroll: true });
  }
  // A change from elsewhere (undo, the slide, another person) is shown, but never over a field that holds words not saved yet.
  const off = session.subscribe(() => {
    if (saving || destroyed) return;
    const active = element.contains(doc.activeElement) ? doc.activeElement : null, stored = active?.dataset.path ? read(active.dataset.path) : undefined;
    const typing = active && /^(?:INPUT|TEXTAREA)$/.test(active.tagName) && active.value.trim() !== String(Array.isArray(stored) ? stored.join("\n") : stored ?? "").trim() && active.defaultValue !== active.value;
    if (!typing) refresh();
  });
  refresh();
  return { element, refresh, destroy() { destroyed = true; off?.(); element.remove(); } };
}
