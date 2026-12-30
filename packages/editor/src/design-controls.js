// Design controls (RR-06): the DOM panel for the dimension switches, the design options, block
// conversion, chart type and table style/merge. Every control commits one validated, undoable
// change through the session (switchDimension, setDesignOption, setOrganizationLogo,
// setHeaderFooterZone, insertZoneLogo, convertBlock, setTableStyle, mergeTableCells, ...), so a host that already
// subscribes to the session redraws on every change, on Undo and on Redo. The panel owns no
// document state: it reads the session, mirrors it into native form controls, and reports
// problems in a live region. Importing this module does not need a DOM; mounting does.
import { compatibleChartTypes, currentSwitchValue, listSwitchOptions, switchDimension } from "./switches.js";
import { DEFAULT_MAX_IMAGE_BYTES, IMAGE_ACCEPT, applyImageUpload, assetIdOf, setAssetAlt } from "./assets.js";
import {
  COLOR_NAMES,
  IMAGE_BACKGROUND_FITS,
  PATTERN_GROUPS,
  TEXT_PLACEMENTS,
  THEME_BACKGROUND_SLOTS,
  prepareBackground,
  readBackground,
  setBackground,
} from "./background-options.js";
import { isDatasetRef } from "./dataset-refs.js";
import { BLOCK_KIND_LABELS, blockConversionTargets, blockPathForSelection, readBlockContent } from "./block-convert.js";
import {
  DATE_FORMAT_TOKENS,
  HEADER_FOOTER_ZONES,
  LOGO_BACKGROUNDS,
  LOGO_SHAPES,
  ZONE_VALUES,
  designWarnings,
  getDesignOption,
  headerFooterState,
  insertZoneLogo,
  insertZoneValue,
  listOrganizations,
  logoReference,
  parseLogoReference,
  prepareDesignOption,
  prepareHeaderFooterZone,
  prepareOrganizationLogo,
  readHeaderFooterZone,
  readLogoChoice,
  readOrganizationLogo,
  setDesignOption,
  setHeaderFooterZone,
  setOrganizationLogo,
} from "./design-options.js";
import { ACCENT_SLOTS } from "./color-slots.js";
import { readDesignVariant, setDesignVariant, variantSwatches } from "./design-variants.js";
import { createContentControls, iconNode, shortReason } from "./content-controls.js";
import { createIconPicker } from "./icon-picker.js";
import { createShapeControls } from "./shape-controls.js";
import { readShape, shapeBlockPathForSelection, shapeLabel } from "./shape-options.js";
import { readOverlay } from "./shape-overlays.js";
import { IMAGE_EDGES, IMAGE_FITS, IMAGE_SHAPES, imageShadowChoice, readEffectiveImageFit, readImageTreatments, setImageTreatment } from "./image-options.js";
import { EMBED_ASPECT_PRESETS, prepareEmbed, readEmbed, setEmbed } from "./embed-options.js";
import { METRIC_TRENDS, readMetricTrend, setMetricTrend } from "./content-actions.js";
import { createMetricDataControls } from "./metric-data-controls.js";
import { createMetricGaugeControls } from "./metric-gauge-controls.js";
import { applyCatalogUpdate, catalogRecordAt, checkCatalogUpdates, mergeCatalogs, moveToCustom, referenceFindings } from "./catalogs.js";
import { describeTableCell, mergeTableCells, parseTableCellPath, readTableAlt, readTableStyle, setTableAlt, setTableCellStyle, setTableLook, setTableStyle, splitTableCell } from "./table-options.js";
import { OPFEditorError } from "./index.js";

/** The sections a panel can show. `selection` and `table` follow the current selection; the rest follow the deck or the current slide. */
export const DESIGN_CONTROL_SECTIONS = Object.freeze(["look", "variant", "background", "header-footer", "brand", "layout-options", "info", "selection", "shape", "image", "table", "slide-content", "catalog"]);

const SECTION_TITLES = {
  look: "Look and language",
  variant: "Background style",
  background: "Background",
  image: "Selected image",
  catalog: "Catalog records",
  "header-footer": "Header and footer",
  brand: "Logo, watermark and bullets",
  "layout-options": "Alignment and arrangement",
  info: "Audience and story",
  selection: "Selected content",
  shape: "Selected shape",
  table: "Table",
  "slide-content": "Slide structure",
};
const OPEN_BY_DEFAULT = new Set(["look", "selection", "shape", "image", "table"]);
// RR-71: the four shapes of an organization's logo, and the two backgrounds a shape can be split by.
const LOGO_SHAPE_LABELS = {
  all: "All shapes (one image)",
  full: "Full (mark and name side by side)",
  stacked: "Stacked (mark above the name)",
  icon: "Icon (the mark alone)",
  wordmark: "Wordmark (the name alone)",
};
const LOGO_BACKGROUND_LABELS = {
  both: "Both backgrounds",
  onLight: "Light backgrounds (usually dark artwork)",
  onDark: "Dark backgrounds (usually light artwork)",
};
const CELL_FILLS = [
  ["", "No fill"],
  ["primary", "Primary"],
  ["secondary", "Secondary"],
  ["accent", "Accent"],
  ["surface", "Surface"],
  ["background", "Background"],
  ["text", "Text color"],
];
const BLOCK_REPLACEMENTS = ["text", "list", "chart", "table", "metric", "quote", "code", "diagram", "timeline", "group"];

let instances = 0;

const messageOf = (error) => error?.issues?.[0]?.message ?? error?.message ?? String(error);
/** Whether `path` (an OPF path such as slides.0.blocks.1) is an explicit block that is a group of blocks. */
function isGroupBlock(presentation, path) {
  const parts = String(path).split(".");
  if (parts.at(-2) !== "blocks" || !/^\d+$/.test(parts.at(-1) ?? "")) return false;
  let value = presentation;
  for (const part of parts) value = value?.[/^\d+$/.test(part) ? Number(part) : part];
  return Boolean(value) && typeof value === "object" && Array.isArray(value.blocks);
}
const titleCase = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Mount the controls into `container` and return `{ element, refresh, destroy }`.
 *
 * Options: `editor` (an editor session), `getSlideIndex()` and `getSelectedPath()` (the host's current
 * slide and selection; call `refresh()` when they change), `sections` (default: all), `scope`
 * ("deck" or "slide", the initial "Applies to" choice), `catalogs` (host catalogs, `Catalog[]`, merged after the session's
 * registered ones), `vocabularies` (display metadata for languages, chart types and social platforms: `catalogDisplay`
 * from `@openpresentation/gallery`), `onChange(change)`, `onStatus(message, { error })` and `onSelectPath(path)`, called
 * after a content conversion or replacement with the path to keep selected (the block, or the inline
 * payload field), because the host's old selection path may no longer exist. `showPath` (default true) shows the
 * selected block's path as a copyable chip under the selection section's Advanced; `blockActions` (`{ before, after }`)
 * adds host actions to the selected block's arrange toolbar. `getGeometry(slideIndex)` (optional) returns the composed geometry of a
 * slide as the host draws it (with its fonts), which the image section reads to show the fit an `auto` fit resolved to (LH-126); without
 * it the panel composes the slide with `editor.composeSlide`.
 *
 * Every option is a visible control with a short label. A hint is the control's tooltip and accessible description, never a
 * paragraph; an option that does not apply is shown disabled, with its reason as its tooltip.
 */
export function createDesignControls(container, options = {}) {
  const editor = options.editor;
  if (!editor || typeof editor.applyPatch !== "function" || typeof editor.subscribe !== "function") throw new TypeError("createDesignControls needs an editor session.");
  if (!container || typeof container.appendChild !== "function") throw new TypeError("createDesignControls needs a container element.");
  /** The deck, read only: the snapshot is one object per version, where `editor.presentation` copies the whole deck on every read. */
  const deckNow = () => editor.snapshot?.().presentation ?? editor.presentation;
  const doc = container.ownerDocument;
  const uid = `opf-dc-${++instances}`;
  const sections = (options.sections ?? DESIGN_CONTROL_SECTIONS).filter((name) => DESIGN_CONTROL_SECTIONS.includes(name));
  const getSlide = () => options.getSlideIndex?.() ?? 0;
  const getSelected = () => options.getSelectedPath?.();
  // The composed geometry of the slide that holds `path` (an OPF path such as slides.1.blocks.0), or undefined when it cannot be composed here.
  const geometryFor = (path) => {
    const index = Number(/^slides\.(\d+)(?:\.|$)/.exec(path)?.[1]);
    if (!Number.isInteger(index)) return undefined;
    try { return options.getGeometry ? options.getGeometry(index) : editor.composeSlide?.(index); } catch { return undefined; }
  };
  // One catalog list for every picker and switch: the session's registered catalogs, then the panel's own `catalogs`.
  const catalogOptions = () => ({ catalogs: mergeCatalogs(editor.catalogs, options.catalogs), vocabularies: options.vocabularies });
  const state = { scope: options.scope === "slide" ? "slide" : "deck" };
  const syncs = [];
  let destroyed = false;
  let uploadEpoch = 0;
  // After a refused change the field the person typed in is reset too, even though it still has focus.
  let restoring = false;
  // The background form is a draft until Apply; edits to it survive unrelated refreshes.
  let backgroundDirty = false;
  const maxImageBytes = options.maxImageBytes ?? DEFAULT_MAX_IMAGE_BYTES;
  const sizeLabel = `${maxImageBytes >= 1024 * 1024 ? `${+(maxImageBytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(maxImageBytes / 1024)} KB`}`;

  const h = (tag, attrs = {}, ...children) => {
    const node = doc.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || value === false || value === null) continue;
      if (key === "class") node.className = value;
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (value === true) node.setAttribute(key, "");
      else node.setAttribute(key, String(value));
    }
    for (const child of children.flat()) if (child !== undefined && child !== null && child !== false) node.append(child);
    return node;
  };

  const root = h("div", { class: "opf-design-controls", "data-opf-component": "design-controls" });
  const invalidateUpload = () => { uploadEpoch++; };
  // Capture before the file input's own listener starts the next upload.
  root.addEventListener("input", invalidateUpload, true);
  root.addEventListener("change", invalidateUpload, true);
  const statusEl = h("p", { class: "opf-dc-status", role: "status", "aria-live": "polite" });
  const errorEl = h("p", { class: "opf-dc-error", role: "alert" });

  const say = (message) => {
    errorEl.textContent = "";
    statusEl.textContent = message;
    options.onStatus?.(message, { error: false });
  };
  const complain = (message) => {
    statusEl.textContent = "";
    errorEl.textContent = message;
    options.onStatus?.(message, { error: true });
  };
  const reselect = (blockPath) => {
    if (!blockPath || !options.onSelectPath) return;
    const content = readBlockContent(deckNow(), blockPath);
    options.onSelectPath(content && !content.explicit ? `${blockPath}.${content.key}` : blockPath);
  };
  /** Run a change; report its outcome; on failure restore every control to the document. */
  const run = (action, done) => {
    try {
      const change = action();
      const warnings = change?.warnings?.length ? ` ${change.warnings.map((warning) => warning.message).join(" ")}` : "";
      // An edit of a catalog's record forked it into the deck's own records: say so (FA-23).
      const notice = change?.notice ? ` ${change.notice}` : "";
      if (change && change.changed === false) say("Already set. Nothing changed.");
      else say(`${typeof done === "function" ? done(change) : (done ?? "Changed.")}${warnings}${notice}`);
      options.onChange?.(change);
    } catch (error) {
      complain(messageOf(error));
      restoring = true;
      try {
        sync();
      } finally {
        restoring = false;
      }
    }
  };

  // --- field builders ----------------------------------------------------------------------------

  let fieldCount = 0;
  const nextId = (name) => `${uid}-${name}-${++fieldCount}`;

  // A hint is a tooltip on the field (and the control's accessible description), never a paragraph under it.
  function wrapField(id, label, control, { help, extra } = {}) {
    const note = h("span", { class: "opf-dc-note" });
    const labelEl = h("label", { for: id }, label, note);
    if (help) control.title = help;
    const wrap = h("div", { class: "opf-dc-field", title: help }, labelEl, control, extra);
    return { wrap, note, label: labelEl };
  }

  function selectField(name, label, { empty, help, multiple, size, onChange } = {}) {
    const id = nextId(name);
    const select = h("select", { id, multiple: multiple || undefined, size: multiple ? (size ?? 6) : undefined });
    const { wrap, note } = wrapField(id, label, select, { help });
    let signature = "";
    const api = {
      wrap,
      select,
      setOptions(list) {
        const next = JSON.stringify(list.map((entry) => [entry.value, entry.label, entry.disabled ?? false, entry.title ?? "", entry.group ?? ""]));
        if (next === signature) return;
        signature = next;
        const entries = empty === undefined ? list : [{ value: "", label: empty }, ...list];
        const optionNode = (entry) => h("option", { value: entry.value, disabled: entry.disabled || undefined, title: entry.title }, entry.label);
        const nodes = [];
        for (const entry of entries) {
          if (!entry.group) nodes.push(optionNode(entry));
          else {
            let groupNode = nodes.find((node) => node.tagName === "OPTGROUP" && node.label === entry.group);
            if (!groupNode) nodes.push((groupNode = h("optgroup", { label: entry.group })));
            groupNode.append(optionNode(entry));
          }
        }
        select.replaceChildren(...nodes);
      },
      set(value, noteText = "") {
        note.textContent = noteText ? ` (${noteText})` : "";
        if (multiple) {
          const wanted = new Set(Array.isArray(value) ? value : value === undefined ? [] : [value]);
          for (const option of select.options) option.selected = wanted.has(option.value);
          return;
        }
        const wanted = value === undefined || value === null ? "" : String(value);
        select.querySelector("option[data-custom]")?.remove();
        if (![...select.options].some((option) => option.value === wanted)) {
          select.append(h("option", { value: wanted, "data-custom": "", disabled: true }, wanted === "" ? "Not set" : `${wanted} (custom)`));
        }
        select.value = wanted;
      },
    };
    if (onChange) select.addEventListener("change", () => onChange(multiple ? [...select.selectedOptions].map((option) => option.value) : select.value));
    return api;
  }

  // `multiline` makes it a two-line box: Enter commits (like a one-line field), Shift+Enter starts a new line.
  function textField(name, label, { help, placeholder, list, onCommit, type = "text", multiline = false } = {}) {
    const id = nextId(name);
    const input = multiline
      ? h("textarea", { id, rows: 2, placeholder, autocomplete: "off", spellcheck: "false" })
      : h("input", { id, type, placeholder, list: list ? `${id}-list` : undefined, autocomplete: "off", spellcheck: "false" });
    const datalist = list ? h("datalist", { id: `${id}-list` }) : undefined;
    const { wrap, note } = wrapField(id, label, input, { help, extra: datalist });
    const api = {
      wrap,
      input,
      setList(values) {
        if (datalist) datalist.replaceChildren(...values.map((value) => h("option", { value })));
      },
      set(value, noteText = "") {
        note.textContent = noteText ? ` (${noteText})` : "";
        // Never overwrite what the person is typing; they commit with Enter or by leaving the field.
        if (restoring || doc.activeElement !== input) input.value = value ?? "";
      },
    };
    if (onCommit) input.addEventListener("change", () => onCommit(input.value));
    if (onCommit && multiline) {
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
        event.preventDefault();
        onCommit(input.value);
      });
    }
    return api;
  }

  // A range is the field's placeholder (a unit hint), so the label stays short.
  function numberField(name, label, { min, max, step, help, placeholder, onCommit } = {}) {
    const field = textField(name, label, { help, placeholder: placeholder ?? (min !== undefined && max !== undefined ? `${min}–${max}` : undefined), type: "number", onCommit: onCommit ? (value) => onCommit(value === "" ? null : Number(value)) : undefined });
    for (const [key, value] of Object.entries({ min, max, step })) if (value !== undefined) field.input.setAttribute(key, String(value));
    return field;
  }

  function checkField(name, label, { help, onChange } = {}) {
    const id = nextId(name);
    const input = h("input", { id, type: "checkbox", title: help });
    const note = h("span", { class: "opf-dc-note" });
    const wrap = h("div", { class: "opf-dc-field opf-dc-check", title: help }, input, h("label", { for: id }, label, note));
    if (onChange) input.addEventListener("change", () => onChange(input.checked));
    return {
      wrap,
      input,
      set(checked, noteText = "") {
        note.textContent = noteText ? ` (${noteText})` : "";
        input.checked = Boolean(checked);
      },
    };
  }

  const button = (label, onClick, { quiet = false, title } = {}) => h("button", { type: "button", class: quiet ? "quiet" : "secondary", title, onclick: onClick }, label);

  /**
   * The overlay of an image background or an image block: a scrim over the whole picture, or a band along one edge.
   * `value()` is the overlay to write (undefined without a color), `set(overlay)` loads one. `onCommit` (optional) runs on a change.
   */
  function overlayFields(name, label, { onCommit } = {}) {
    const commit = () => onCommit?.();
    const color = textField(`${name}-color`, `${label} color`, { list: true, placeholder: "dark1 or #000000", help: "Theme color, hex or var:<id>. Clear to remove.", onCommit: commit });
    color.setList(COLOR_NAMES);
    const opacity = numberField(`${name}-opacity`, `${label} opacity`, { min: 0, max: 1, step: 0.05, onCommit: commit });
    const edge = selectField(`${name}-edge`, `${label} band`, { empty: "Whole picture", help: "Cover a band along one edge only", onChange: commit });
    edge.setOptions(IMAGE_EDGES.map((value) => ({ value, label: `Along the ${value}` })));
    const size = numberField(`${name}-size`, `${label} band size`, { min: 0.05, max: 1, step: 0.05, onCommit: commit });
    const wrap = h("fieldset", { class: "opf-dc-fieldset", "data-role": name }, h("legend", {}, label), color.wrap, opacity.wrap, edge.wrap, size.wrap);
    return {
      wrap,
      value() {
        const ref = color.input.value.trim();
        if (!ref) return undefined;
        return {
          color: ref,
          opacity: opacity.input.value === "" ? 0.4 : Number(opacity.input.value),
          ...(edge.select.value ? { edge: edge.select.value, ...(size.input.value === "" ? {} : { size: Number(size.input.value) }) } : {}),
        };
      },
      set(overlay) {
        color.set(overlay?.color ?? "");
        opacity.set(overlay?.opacity === undefined ? "" : String(overlay.opacity));
        edge.set(overlay?.edge ?? "");
        size.set(overlay?.size === undefined ? "" : String(overlay.size));
        size.wrap.hidden = !overlay?.edge && !edge.select.value;
      },
    };
  }

  /**
   * Source text, file upload and alt text for one image. `apply(ref | null)` commits a typed source (null removes it);
   * `captureBuild()` freezes the target and form before reading a file. Its returned
   * builder prepares the change after the asset patch, in the same undo step.
   */
  function imageCluster(name, label, { apply, captureBuild, help }) {
    const source = textField(`${name}-source`, `${label} source`, {
      list: true,
      placeholder: "asset:photo or https://…",
      help: help ?? "Asset, URL or data URL. Enter applies; clear to remove.",
      onCommit: (value) => {
        const ref = value.trim();
        run(() => apply(ref === "" ? null : ref), ref === "" ? `${label} removed.` : `${label} changed.`);
      },
    });
    const fileId = nextId(`${name}-file`);
    const fileHint = `PNG, JPEG, GIF, WebP or SVG, up to ${sizeLabel}`;
    const input = h("input", { id: fileId, type: "file", accept: IMAGE_ACCEPT, title: fileHint });
    const fileWrap = h("div", { class: "opf-dc-field", title: fileHint }, h("label", { for: fileId }, `Upload ${label.toLowerCase()} file`), input);
    let lastRef = "";
    let lastKey = "";
    const alt = textField(`${name}-alt`, `${label} alt text`, {
      help: "Read by screen readers. Enter applies.",
      onCommit: (value) => {
        const id = assetIdOf(lastRef);
        if (!id || deckNow().assets?.[id] === undefined) return;
        run(() => setAssetAlt(editor, id, value), "Alt text saved.");
      },
    });
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      input.value = "";
      if (!file) return;
      const epoch = ++uploadEpoch;
      const targetKey = lastKey;
      // A host may register assets before returning asset:id. Only assets are
      // excluded; replacing content or changing any other source is stale.
      const sourceSignature = () => JSON.stringify({ ...deckNow(), assets: undefined });
      const originalSource = sourceSignature();
      const capturedBuild = captureBuild();
      const build = (ref, presentation) => {
        if (destroyed || uploadEpoch !== epoch || lastKey !== targetKey || sourceSignature() !== originalSource)
          throw new OPFEditorError("stale-image-upload", "The upload target or form changed. Choose the image again.", {});
        return capturedBuild(ref, presentation);
      };
      statusEl.textContent = `Adding ${file.name}…`;
      errorEl.textContent = "";
      try {
        const change = await applyImageUpload(editor, file, build, { alt: alt.input.value, maxBytes: maxImageBytes, onAddAsset: options.onAddAsset });
        const warnings = change.prepared?.warnings?.length ? ` ${change.prepared.warnings.map((warning) => warning.message).join(" ")}` : "";
        say(`${label} set to ${file.name}${change.assetId ? `, added to assets as ${change.assetId}` : ""}.${warnings}`);
        options.onChange?.(change);
      } catch (error) {
        if (destroyed) return;
        complain(messageOf(error));
        sync();
      }
    });
    const wrap = h("div", { class: "opf-dc-cluster" }, source.wrap, fileWrap, alt.wrap);
    return {
      wrap,
      source,
      alt,
      refreshAssets: () => source.setList(assetList()),
      // `key` names what the image is for (variant, zone, slide, scope): alt text typed for one target is not offered to another.
      set(ref, note = "", key = "") {
        const targetChanged = (ref ?? "") !== lastRef || key !== lastKey;
        if (targetChanged) invalidateUpload();
        lastKey = key;
        lastRef = ref ?? "";
        source.setList(assetList());
        source.set(lastRef, note);
        const id = assetIdOf(lastRef);
        const entry = id ? deckNow().assets?.[id] : undefined;
        // Alt text belongs to one image: another target (variant, zone, slide) never inherits what was typed for the last one.
        alt.set(entry && typeof entry === "object" && typeof entry.alt === "string" ? entry.alt : "");
        // The field keeps what is being typed, except when the image it describes has changed.
        if (targetChanged) alt.input.value = entry && typeof entry === "object" && typeof entry.alt === "string" ? entry.alt : "";
      },
    };
  }

  function group(section) {
    const body = h("div", { class: "opf-dc-body" });
    const details = h("details", { class: "opf-dc-group", "data-section": section, open: OPEN_BY_DEFAULT.has(section) || undefined }, h("summary", {}, SECTION_TITLES[section]), body);
    return { details, body };
  }

  // --- scope --------------------------------------------------------------------------------------

  const target = () => `${state.scope}:${state.scope === "slide" ? getSlide() : ""}`;
  const scopeIndex = () => (state.scope === "slide" ? getSlide() : undefined);
  const scoped = (extra = {}) => (state.scope === "slide" ? { slideIndex: getSlide(), ...extra } : extra);
  const sourceNote = (scope, inherited) => (state.scope === "slide" ? (scope === "slide" ? "set on this slide" : inherited ? "from the presentation" : "default") : "");
  const scopeNeeded = sections.some((name) => ["look", "variant", "background", "header-footer", "brand", "layout-options"].includes(name));
  let scopeField;
  if (scopeNeeded) {
    scopeField = selectField("scope", "Applies to", {
      onChange: (value) => {
        state.scope = value === "slide" ? "slide" : "deck";
        sync();
      },
    });
    scopeField.setOptions([
      { value: "deck", label: "Whole presentation" },
      { value: "slide", label: "This slide only" },
    ]);
    scopeField.set(state.scope);
    root.append(scopeField.wrap);
  }

  const assetList = () => Object.keys(deckNow().assets ?? {}).map((id) => `asset:${id}`);
  const stringOf = (value) => (typeof value === "string" ? value : value && typeof value === "object" && typeof value.src === "string" ? value.src : "");
  const isCustomObject = (value) => Boolean(value) && typeof value === "object";

  const built = {};
  for (const section of sections) built[section] = group(section);
  // RR-26: list levels, grouping, regions and images between content and design (content-controls.js).
  const contentControls = built.selection || built["slide-content"] ? createContentControls({ editor, doc, h, selectField, checkField, run, nextId, getSlide, reselect, blockActions: options.blockActions }) : undefined;

  // --- look and language --------------------------------------------------------------------------

  if (built.look) {
    const { body } = built.look;
    const catalogField = (name, label, dimension, { help, perSlide = true } = {}) => {
      const field = selectField(name, label, {
        help,
        onChange: (value) => run(() => switchDimension(editor, dimension, value, { ...(perSlide ? scoped() : {}), ...catalogOptions() }), `${label} set to ${field.select.selectedOptions[0]?.textContent ?? value}.`),
      });
      body.append(field.wrap);
      syncs.push(() => {
        field.setOptions(listSwitchOptions(deckNow(), dimension, catalogOptions()).map((entry) => ({ value: entry.id, label: entry.label })));
        const current = currentSwitchValue(deckNow(), dimension, { ...catalogOptions(), ...(perSlide ? scoped() : {}) });
        field.set(current.value, perSlide ? sourceNote(current.scope, current.value !== undefined) : "");
      });
      return field;
    };
    catalogField("theme", "Theme", "themes", { help: "Brings its own colors, fonts and background" });
    catalogField("color-scheme", "Color scheme", "color-schemes");
    catalogField("font-scheme", "Font scheme", "font-schemes", { help: "Unbundled fonts preview as an open look-alike" });
    catalogField("language", "Language", "languages", { perSlide: false, help: "Whole presentation, with its script fonts" });
    // RR-41: one size for the whole presentation; the slides recompose and the export writes the matching slide size.
    const slideSize = selectField("slide-size", "Slide size", {
      help: "Every slide",
      onChange: (value) => run(() => switchDimension(editor, "slide-sizes", value), `Slide size set to ${slideSize.select.selectedOptions[0]?.textContent ?? value}.`),
    });
    body.append(slideSize.wrap);
    syncs.push(() => {
      slideSize.setOptions(listSwitchOptions(deckNow(), "slide-sizes").map((entry) => ({ value: entry.id, label: entry.label })));
      const { value } = currentSwitchValue(deckNow(), "slide-sizes", catalogOptions());
      slideSize.set(value && typeof value === "object" ? "Custom size" : value);
    });

    const layout = selectField("layout", "Layout of this slide", {
      onChange: (value) => run(() => switchDimension(editor, "layouts", value, { slideIndex: getSlide(), ...catalogOptions() }), `Layout changed to ${layout.select.selectedOptions[0]?.textContent ?? value}.`),
    });
    body.append(layout.wrap);
    syncs.push(() => {
      layout.setOptions(listSwitchOptions(deckNow(), "layouts", catalogOptions()).map((entry) => ({ value: entry.id, label: entry.label })));
      layout.set(currentSwitchValue(deckNow(), "layouts", { slideIndex: getSlide() }).value);
    });
  }

  // --- color variant (RR-96) ----------------------------------------------------------------------

  // PowerPoint's Variants gallery: four swatches built from the deck's own scheme slots (light1, light2, dark1, dark2) and, below
  // them, the order of the accents. A choice writes the slot name (`design.variant`), so it keeps following the color scheme, and the
  // preview comes from core's roles. Needs core 0.23 (`design.variant`).
  if (built.variant) {
    const { body } = built.variant;
    const view = () => ({ ...scoped(), catalogs: catalogOptions().catalogs });
    const SLOT_LABELS = { light1: "Light 1", light2: "Light 2", dark1: "Dark 1", dark2: "Dark 2", ...Object.fromEntries(ACCENT_SLOTS.map((slot, index) => [slot, `Accent ${index + 1}`])) };
    // LH-97: what a layout's variant is called when it decides the selected swatch ("surface" and "brand" are relative to the deck's tone).
    const LAYOUT_ROLE_LABELS = { surface: "the layout's surface variant", brand: "the layout's brand variant" };
    const gallery = h("div", { class: "opf-dc-variants", role: "radiogroup", "aria-label": "Background style" });
    const sameAsDeck = button("Same as presentation", () => run(() => setDesignVariant(editor, null, view()), "This slide follows the presentation's background style."), { quiet: true });
    const accentRows = ACCENT_SLOTS.map((_, index) => {
      const field = selectField(`variant-accent-${index + 1}`, `Accent ${index + 1}`, {
        onChange: (value) => {
          const order = readDesignVariant(deckNow(), view()).accents;
          const from = order.indexOf(value);
          const next = [...order];
          // A permutation: the slot that was drawn as this accent takes the place of the one chosen.
          [next[index], next[from]] = [order[from], order[index]];
          run(() => setDesignVariant(editor, { accents: next }, view()), "Accent order changed.");
        },
      });
      field.setOptions(ACCENT_SLOTS.map((slot, k) => ({ value: slot, label: `Accent ${k + 1} color (${slot})` })));
      return field;
    });
    const resetAccents = button("Reset accent order", () => run(() => {
      const current = readDesignVariant(deckNow(), view());
      return setDesignVariant(editor, { background: current.background, accents: ACCENT_SLOTS }, view());
    }, "Accents are back in the color scheme's own order."), { quiet: true });
    const accentGroup = h("fieldset", { class: "opf-dc-fieldset", "data-variant-accents": "" }, h("legend", {}, "Accent order"), ...accentRows.map((row) => row.wrap), resetAccents);
    body.append(gallery, sameAsDeck, accentGroup);
    const pick = (slot) => {
      const current = readDesignVariant(deckNow(), view());
      // Keep a reordered accent order when only the background changes.
      const accents = current.own?.accents;
      return run(() => setDesignVariant(editor, accents ? { background: slot, accents } : slot, view()), (change) => {
        const hidden = change.shadowed?.length ? ` ${change.shadowed.length === 1 ? "One slide keeps its own" : `${change.shadowed.length} slides keep their own`} background or variant.` : "";
        return `Background style set to ${SLOT_LABELS[slot]}.${hidden}`;
      });
    };
    syncs.push(() => {
      const current = readDesignVariant(deckNow(), view());
      const swatches = variantSwatches(deckNow(), view());
      // LH-97: a slide whose layout decides its variant shows that variant as the selected swatch, named for what the layout authored.
      const fromLayout = state.scope === "slide" && current.scope === "layout" ? current.layout : undefined;
      const layoutNote = fromLayout ? `from ${LAYOUT_ROLE_LABELS[fromLayout.role] ?? "the layout"}` : "";
      const signature = JSON.stringify([swatches, state.scope, layoutNote]);
      if (gallery.dataset.signature !== signature) {
        gallery.dataset.signature = signature;
        gallery.replaceChildren(...swatches.map((entry) => {
          const chip = (color, className) => h("span", { class: className, style: color ? `background:${color}` : undefined, "aria-hidden": "true" });
          const accent = ACCENT_SLOTS.includes(entry.slot);
          const origin = entry.selected && layoutNote ? ` (${layoutNote})` : "";
          return h("button", {
            type: "button",
            class: accent ? "opf-dc-variant opf-dc-variant-accent" : "opf-dc-variant",
            role: "radio",
            "aria-checked": String(entry.selected),
            "data-variant": entry.slot,
            ...(entry.selected && layoutNote ? { "data-variant-source": "layout" } : {}),
            "aria-label": `${SLOT_LABELS[entry.slot]}: ${entry.slot} background${entry.dark ? " (dark)" : ""}${origin}`,
            title: `${SLOT_LABELS[entry.slot]}: ${entry.slot} background${origin}`,
            style: entry.background ? `background:${entry.background};color:${entry.text ?? "inherit"}` : undefined,
            onclick: () => pick(entry.slot),
          }, h("span", { class: "opf-dc-variant-text", "aria-hidden": "true" }, "Aa"), accent ? undefined : h("span", { class: "opf-dc-variant-chips", "aria-hidden": "true" }, chip(entry.surface, "opf-dc-variant-chip"), ...entry.accents.map((color) => chip(color, "opf-dc-variant-chip"))));
        }));
      }
      const note = current.scope === "default" ? "default" : state.scope === "slide" ? (fromLayout ? layoutNote : current.inherited ? "from the presentation" : "set on this slide") : "";
      gallery.setAttribute("aria-description", note);
      sameAsDeck.hidden = !(state.scope === "slide" && current.own !== undefined);
      accentRows.forEach((row, index) => row.set(current.accents[index]));
      resetAccents.hidden = current.own?.accents === undefined;
    });
  }

  // --- background ---------------------------------------------------------------------------------

  if (built.background) {
    const { body } = built.background;
    const typeSelect = selectField("bg-type", "Background type", { help: "Applies with Apply background" });
    typeSelect.setOptions([
      { value: "theme", label: "Theme color" },
      { value: "solid", label: "Solid color" },
      { value: "gradient", label: "Gradient" },
      { value: "image", label: "Image" },
      { value: "pattern", label: "Pattern" },
    ]);
    const panel = (type, title) => h("fieldset", { class: "opf-dc-fieldset", "data-bg-type": type }, h("legend", {}, title));
    const themePanel = panel("theme", "Theme color");
    const slot = selectField("bg-slot", "Theme slot", { help: "Follows the color scheme" });
    slot.setOptions(THEME_BACKGROUND_SLOTS.map((value) => ({ value, label: value.replace(/(\D+)(\d)/, (_, name, n) => `${titleCase(name)} ${n}`) })));
    themePanel.append(slot.wrap);

    const colorList = [...COLOR_NAMES];
    const solidPanel = panel("solid", "Solid color");
    const solidColor = textField("bg-color", "Color", { list: true, placeholder: "#1F2937 or accent1", help: "Hex, scheme color (accent1, surface) or var:<id>" });
    solidColor.setList(colorList);
    solidPanel.append(solidColor.wrap);

    const gradientPanel = panel("gradient", "Gradient");
    const gradientType = selectField("bg-gradient-type", "Gradient type", { onChange: () => showGradient() });
    gradientType.setOptions([{ value: "linear", label: "Linear" }, { value: "radial", label: "Radial" }, { value: "rectangle", label: "Rectangle" }]);
    const angle = numberField("bg-angle", "Angle", { step: 1, placeholder: "degrees", help: "0° left to right, 90° top to bottom" });
    const showGradient = () => { angle.wrap.hidden = gradientType.select.value !== "linear"; };
    const stopsBox = h("div", { class: "opf-dc-stops", role: "group", "aria-label": "Gradient stops" });
    const stopRows = [];
    const renderStops = () => {
      stopsBox.replaceChildren(
        ...stopRows.map((row, index) => {
          for (const [field, text] of [[row.color, `Stop ${index + 1} color`], [row.position, `Stop ${index + 1} position`]]) field.wrap.querySelector("label").firstChild.textContent = text;
          const remove = h("button", { type: "button", class: "quiet", disabled: stopRows.length <= 2 || undefined, "aria-label": `Remove stop ${index + 1}`, onclick: () => { stopRows.splice(index, 1); backgroundDirty = true; renderStops(); } }, "Remove");
          return h("div", { class: "opf-dc-stop" }, row.color.wrap, row.position.wrap, remove);
        }),
      );
    };
    const addStop = (color = "", position = "") => {
      const row = { color: textField(`bg-stop-color`, "Stop color", { list: true, placeholder: "#1E40AF or accent1" }), position: numberField("bg-stop-position", "Stop position", { min: 0, max: 1, step: 0.05 }) };
      row.color.setList(colorList);
      row.color.input.value = color;
      row.position.input.value = String(position);
      stopRows.push(row);
    };
    const addStopButton = button("Add stop", () => {
      addStop("", stopRows.length ? "1" : "0");
      backgroundDirty = true;
      renderStops();
    });
    gradientPanel.append(gradientType.wrap, angle.wrap, stopsBox, addStopButton);

    const imagePanel = panel("image", "Image");
    const fit = selectField("bg-fit", "Fit", { help: "Cover crops to fill; contain shows it all; tile repeats it" });
    fit.setOptions(IMAGE_BACKGROUND_FITS.map((value) => ({ value, label: titleCase(value) })));
    const bgAlt = textField("bg-alt", "Background alt text", {
      help: "Leave empty for a decorative background",
    });
    const focusX = numberField("bg-focus-x", "Focus X", { min: 0, max: 1, step: 0.05, help: "0 left to 1 right" });
    const focusY = numberField("bg-focus-y", "Focus Y", { min: 0, max: 1, step: 0.05, help: "0 top to 1 bottom" });
    const overlay = overlayFields("bg-overlay", "Overlay");
    // LH-02: without an overlay, core draws an automatic scrim behind text on the picture; `overlay: "none"` turns it off.
    const scrimOff = checkField("bg-scrim-off", "No automatic scrim", { help: "Without an overlay, a scrim keeps text on the picture readable. Check to show the picture as it is." });
    // LH-158: where a cover's or section's heading group goes on the picture; Automatic lets core pick the calmest place it measured.
    const textPlacement = selectField("bg-text-placement", "Text placement", { empty: "Automatic", help: "Where a cover's or section's title sits on the picture" });
    textPlacement.setOptions(TEXT_PLACEMENTS.map((value) => ({ value, label: value === "panel" ? "Panel beside the picture" : value.replace("-", ", ").replace(/^./, (first) => first.toUpperCase()) })));
    const bgRecolor = selectField("bg-recolor", "Recolor", { empty: "None", help: "Changes the picture, not the overlay" });
    bgRecolor.setOptions([
      { value: "grayscale", label: "Grayscale" },
      { value: "duotone", label: "Duotone" },
    ]);
    const bgDuoDark = textField("bg-duo-dark", "Background duotone dark color", { list: true, placeholder: "dark1" });
    const bgDuoLight = textField("bg-duo-light", "Background duotone light color", { list: true, placeholder: "accent1" });
    bgDuoDark.setList(COLOR_NAMES);
    bgDuoLight.setList(COLOR_NAMES);
    const showDuotone = () => { for (const field of [bgDuoDark, bgDuoLight]) field.wrap.hidden = bgRecolor.select.value !== "duotone"; };
    bgRecolor.select.addEventListener("change", showDuotone);
    const recolorValue = () => (bgRecolor.select.value === "grayscale" ? "grayscale" : bgRecolor.select.value === "duotone" ? { dark: bgDuoDark.input.value.trim(), light: bgDuoLight.input.value.trim() } : undefined);
    const imageSpec = (src) => {
      const x = focusX.input.value, y = focusY.input.value;
      const image = {
        src,
        ...(fit.select.value ? { fit: fit.select.value } : {}),
        ...(bgAlt.input.value.trim() ? { alt: bgAlt.input.value.trim() } : {}),
        ...(x !== "" || y !== "" ? { focus: { x: x === "" ? 0.5 : Number(x), y: y === "" ? 0.5 : Number(y) } } : {}),
        ...(opacityValue() === undefined ? {} : { opacity: opacityValue() }),
        ...(recolorValue() ? { recolor: recolorValue() } : {}),
        ...(overlay.value() ? { overlay: overlay.value() } : scrimOff.input.checked ? { overlay: "none" } : {}),
      };
      return { image, ...appearanceKept("image"), ...(textPlacement.select.value ? { textPlacement: textPlacement.select.value } : {}) };
    };
    const bgImage = imageCluster("bg-image", "Background image", {
      apply: (ref) => (ref === null ? setBackground(editor, null, scoped()) : setBackground(editor, imageSpec(ref), scoped())),
      captureBuild: () => {
        const spec = imageSpec(undefined), target = scoped();
        return (ref, doc) => prepareBackground(doc, { ...spec, image: { ...spec.image, src: ref } }, target);
      },
      help: "Asset, URL or data URL. Enter applies.",
    });
    imagePanel.append(bgImage.wrap, fit.wrap, bgAlt.wrap, focusX.wrap, focusY.wrap, bgRecolor.wrap, bgDuoDark.wrap, bgDuoLight.wrap, overlay.wrap, scrimOff.wrap, textPlacement.wrap);

    const patternPanel = panel("pattern", "Pattern");
    const preset = selectField("bg-preset", "Pattern", { help: "PowerPoint presets, exported as native fills" });
    preset.setOptions(Object.entries(PATTERN_GROUPS).flatMap(([name, ids]) => ids.map((id) => ({ value: id, label: id, group: name }))));
    const patternFg = textField("bg-pattern-fg", "Pattern color", { list: true, placeholder: "#000000 or text" });
    patternFg.setList(colorList);
    const patternBg = textField("bg-pattern-bg", "Behind the pattern", { list: true, placeholder: "#FFFFFF or background" });
    patternBg.setList(colorList);
    patternPanel.append(preset.wrap, patternFg.wrap, patternBg.wrap);

    const opacity = numberField("bg-opacity", "Opacity", { min: 0, max: 1, step: 0.05 });
    const opacityValue = () => (opacity.input.value === "" ? undefined : Number(opacity.input.value));
    const panels = { theme: themePanel, solid: solidPanel, gradient: gradientPanel, image: imagePanel, pattern: patternPanel };

    // The appearance has no control here, so the one the deck states stays with a background of the same kind.
    const appearanceKept = (kind) => {
      const now = readBackground(editor.presentation, scoped());
      return now.type === kind && now.appearance ? { appearance: now.appearance } : {};
    };
    const draftSpec = () => {
      const type = typeSelect.select.value;
      const withOpacity = (value) => (opacityValue() === undefined ? value : { ...value, opacity: opacityValue() });
      if (type === "theme") return slot.select.value;
      if (type === "solid") {
        const color = solidColor.input.value.trim(), now = readBackground(editor.presentation, scoped());
        // A lighter or darker color keeps its tint while its base color stays.
        const tint = now.type === "solid" && now.color === color && opacityValue() === undefined ? { lighten: now.lighten, darken: now.darken } : {};
        return withOpacity({ color, ...tint });
      }
      if (type === "gradient")
        return withOpacity({ ...appearanceKept("gradient"), gradient: { type: gradientType.select.value, ...(angle.input.value === "" || gradientType.select.value !== "linear" ? {} : { angle: Number(angle.input.value) }), stops: stopRows.map((row) => ({ color: row.color.input.value.trim(), position: row.position.input.value })) } });
      if (type === "image") return imageSpec(bgImage.source.input.value.trim());
      return withOpacity({ pattern: { preset: preset.select.value, foregroundColor: patternFg.input.value.trim() || undefined, backgroundColor: patternBg.input.value.trim() || undefined } });
    };
    const showType = () => {
      for (const [name, element] of Object.entries(panels)) element.hidden = name !== typeSelect.select.value;
      opacity.wrap.hidden = typeSelect.select.value === "theme";
    };
    const apply = button("Apply background", () => run(() => setBackground(editor, draftSpec(), scoped()), "Background changed."));
    const remove = button("Remove background", () => run(() => setBackground(editor, null, scoped()), state.scope === "slide" ? "Background removed; this slide uses the presentation's." : "Background removed; the theme's shows."), { quiet: true });
    body.addEventListener("input", () => {
      backgroundDirty = true;
    });
    typeSelect.select.addEventListener("change", () => {
      backgroundDirty = true;
      showType();
    });
    body.append(typeSelect.wrap, themePanel, solidPanel, gradientPanel, imagePanel, patternPanel, opacity.wrap, h("div", { class: "opf-dc-actions" }, apply, remove));

    const load = () => {
      const current = readBackground(deckNow(), scoped());
      const note = sourceNote(current.scope, current.type !== undefined);
      typeSelect.set(current.type ?? "theme", note);
      slot.set(current.type === "theme" ? current.slot : "light1");
      solidColor.set(current.type === "solid" ? current.color : "");
      gradientType.set(current.type === "gradient" ? (current.gradientType ?? "linear") : "linear");
      showGradient();
      angle.set(current.type === "gradient" && current.angle !== undefined ? String(current.angle) : "");
      stopRows.length = 0;
      if (current.type === "gradient" && current.stops?.length) for (const stop of current.stops) addStop(stop.color, stop.position);
      else {
        addStop("accent1", "0");
        addStop("accent2", "1");
      }
      renderStops();
      fit.set(current.type === "image" ? (current.fit ?? "cover") : "cover");
      bgImage.set(current.type === "image" ? (current.src ?? "") : "", "", target());
      bgAlt.set(current.type === "image" ? (current.alt ?? "") : "");
      focusX.set(current.type === "image" && current.focus ? String(current.focus.x) : "");
      focusY.set(current.type === "image" && current.focus ? String(current.focus.y) : "");
      overlay.set(current.type === "image" && current.overlay && current.overlay !== "none" ? current.overlay : undefined);
      scrimOff.set(current.type === "image" && current.overlay === "none");
      textPlacement.set(current.type === "image" ? (current.textPlacement ?? "") : "");
      const recolor = current.type === "image" ? current.recolor : undefined;
      bgRecolor.set(recolor === "grayscale" ? "grayscale" : recolor && typeof recolor === "object" ? "duotone" : "");
      bgDuoDark.set(recolor && typeof recolor === "object" ? recolor.dark : "");
      bgDuoLight.set(recolor && typeof recolor === "object" ? recolor.light : "");
      showDuotone();
      preset.set(current.type === "pattern" ? current.preset : "pct5");
      patternFg.set(current.type === "pattern" ? (current.foregroundColor ?? "") : "");
      patternBg.set(current.type === "pattern" ? (current.backgroundColor ?? "") : "");
      opacity.set(current.opacity === undefined ? "" : String(current.opacity));
      showType();
    };
    let draftTarget = "";
    syncs.push(() => {
      // A draft belongs to the scope and slide it was started on; moving to another discards it.
      const target = `${state.scope}:${state.scope === "slide" ? getSlide() : ""}`;
      if (target !== draftTarget) {
        draftTarget = target;
        backgroundDirty = false;
      }
      // A draft being edited is kept; Undo, Redo and every other change reload it from the document.
      if (backgroundDirty) {
        bgImage.refreshAssets();
        return;
      }
      load();
    });
  }

  // --- header and footer --------------------------------------------------------------------------

  if (built["header-footer"]) {
    const { body } = built["header-footer"];
    const pick = { which: "footer", zone: "center" };
    const which = () => pick.which;
    const zone = () => pick.zone;
    const furniture = selectField("hf-which", "Edit");
    furniture.setOptions([
      { value: "header", label: "Header" },
      { value: "footer", label: "Footer" },
    ]);
    furniture.set(pick.which);
    const zoneSelect = selectField("hf-zone", "Zone", { help: "Parts sit side by side from the edge: image, text, socials, date" });
    zoneSelect.setOptions(HEADER_FOOTER_ZONES.map((value) => ({ value, label: titleCase(value) })));
    zoneSelect.set(pick.zone);
    furniture.select.addEventListener("change", () => {
      pick.which = furniture.select.value;
      sync();
    });
    zoneSelect.select.addEventListener("change", () => {
      pick.zone = zoneSelect.select.value;
      sync();
    });
    // Hiding is for a slide that would otherwise show the deck's furniture; at the deck, clear the zones instead.
    const hide = checkField("hf-hide", "Hide it", {
      help: "Hide the presentation's on this slide",
      onChange: (checked) => run(() => switchDimension(editor, "headers-footers", { [which()]: checked ? "none" : null }, scoped()), checked ? `${titleCase(which())} hidden on this slide.` : `${titleCase(which())} shown again.`),
    });
    const edit = (fields, done) => run(() => setHeaderFooterZone(editor, which(), zone(), fields, scoped()), done);
    const where = () => `${titleCase(which())} ${zone()}`;
    const currentText = () => {
      const value = readHeaderFooterZone(deckNow(), which(), zone(), scoped()).text;
      return typeof value === "string" ? value : "";
    };
    const text = textField("hf-text", "Text", {
      multiline: true,
      help: "Shift+Enter for a new line. Clear to remove.",
      onCommit: (value) => {
        if (value === currentText()) return;
        edit({ text: value }, `${where()} text changed.`);
      },
    });
    // The menu inserts a variable token at the caret (or over the selection) as one edit, together with any text typed but not yet committed.
    const insertValue = selectField("hf-insert-value", "Insert value", {
      empty: "Choose a value…",
      help: "Adds a {{ }} variable at the cursor",
    });
    insertValue.setOptions(ZONE_VALUES.map((value) => ({ value: value.name, label: value.label, title: value.token })));
    insertValue.select.addEventListener("change", () => {
      const name = insertValue.select.value;
      insertValue.select.value = "";
      if (!name) return;
      const box = text.input;
      const base = box.value;
      const start = Math.min(box.selectionStart ?? base.length, base.length);
      const end = Math.min(box.selectionEnd ?? start, base.length);
      const { token, label } = ZONE_VALUES.find((value) => value.name === name);
      run(() => insertZoneValue(editor, which(), zone(), name, { ...scoped(), text: base, start, end }), `${where()} text now includes ${label.toLowerCase()} (${token}).`);
      // Back in the text box after the token, ready to carry on typing. The box shows the document's text again first: a sync leaves a
      // focused box alone, and a stale value would be committed over the insert when the box loses focus.
      box.value = currentText();
      const caret = start + token.length;
      box.focus();
      box.setSelectionRange?.(caret, caret);
    });
    const image = imageCluster("hf-image", "Image", {
      apply: (ref) => setHeaderFooterZone(editor, which(), zone(), { image: ref }, scoped()),
      captureBuild: () => {
        const kind = which(), place = zone(), target = scoped();
        return (ref, doc) => prepareHeaderFooterZone(doc, kind, place, { image: ref }, target);
      },
      help: "Asset, URL or data URL, or Insert logo. Enter applies.",
    });
    // RR-71: a logo is the zone's image, written as a reference to the organization's logo (var:organization.logo.icon). Which artwork is drawn (light or dark) follows each slide's background.
    const logoShape = selectField("hf-logo-shape", "Logo shape", { help: "Icon fits a zone best" });
    logoShape.setOptions(LOGO_SHAPES.map((value) => ({ value, label: LOGO_SHAPE_LABELS[value] })));
    logoShape.set("icon");
    const logoOrganization = selectField("hf-logo-organization", "Logo of", { empty: "Primary organization" });
    const insertLogoButton = button("Insert logo", () => {
      const shape = logoShape.select.value;
      const organization = logoOrganization.select.value || undefined;
      run(() => insertZoneLogo(editor, which(), zone(), { ...scoped(), shape, ...(organization ? { organization } : {}) }), `${where()} now shows the ${shape} logo (${logoReference({ ...(organization ? { organization } : {}), ...(shape !== "full" ? { shape } : {}) })}), replacing any image.`);
    });
    insertLogoButton.dataset.action = "insert-logo";
    insertLogoButton.title = "Uses the organization's logo as this zone's image";
    const logo = { wrap: h("fieldset", { class: "opf-dc-fieldset", "data-role": "hf-logo" }, h("legend", {}, "Logo"), logoShape.wrap, logoOrganization.wrap, h("div", { class: "opf-dc-actions" }, insertLogoButton)) };
    // The zone's `date` from the three date controls: the current date or a fixed one, with its pattern when it has one.
    const dateWith = (now, fixed, format) => (now ? (format ? { format } : true) : fixed ? (format ? { value: fixed, format } : fixed) : false);
    const dateNow = checkField("hf-date-now", "Today's date", {
      help: "The host supplies the date when it renders or exports",
      onChange: (checked) => edit({ date: checked ? dateWith(true, "", dateFormat.input.value.trim()) : false }, `${where()} date ${checked ? "shown" : "removed"}.`),
    });
    const dateFixed = textField("hf-date-fixed", "Fixed date", {
      placeholder: "2026-10-01",
      help: "YYYY-MM-DD, or text",
      onCommit: (value) => edit({ date: dateWith(false, value.trim(), dateFormat.input.value.trim()) }, `${where()} date changed.`),
    });
    const dateFormat = textField("hf-date-format", "Date format", {
      placeholder: "MMMM d, yyyy",
      help: `Tokens: ${DATE_FORMAT_TOKENS.join(", ")}. 'Quoted' text is literal.`,
      onCommit: (value) => {
        const date = readHeaderFooterZone(deckNow(), which(), zone(), scoped()).date;
        const fixed = typeof date === "string" ? date : typeof date?.value === "string" ? date.value : "";
        const now = date === true || (date !== null && typeof date === "object" && date.value === undefined);
        // A pattern formats a date, so it waits for one.
        if (now || fixed) edit({ date: dateWith(now, fixed, value.trim()) }, `${where()} date format changed.`);
      },
    });
    const socials = checkField("hf-socials", "Social profiles", { onChange: (checked) => edit({ socials: checked }, `${where()} social profiles ${checked ? "shown" : "removed"}.`) });
    let shownContext;
    const summary = h("ul", { class: "opf-dc-summary", "aria-label": "Zones in use" });
    const warnings = h("ul", { class: "opf-dc-warnings", "aria-label": "Header and footer warnings" });
    const controls = [text, insertValue, logo, image, dateNow, dateFixed, dateFormat, socials];
    body.append(furniture.wrap, hide.wrap, zoneSelect.wrap, summary, ...controls.map((control) => control.wrap), warnings);
    const describe = (fields) =>
      Object.entries(fields)
        .map(([key, value]) => (typeof value === "boolean" ? key : `${key} ${typeof value === "string" ? `“${value}”` : ""}`.trim()))
        .join(", ");
    syncs.push(() => {
      const state = headerFooterState(deckNow(), which(), scoped());
      // Offered on a slide that inherits the deck's furniture or already hides it, never over zones the slide set itself; at the deck only to undo a hidden state.
      hide.wrap.hidden = scopeIndex() === undefined ? !state.hidden : state.own && !state.hidden;
      hide.set(state.hidden, state.inherited && !state.hidden ? "from the presentation" : "");
      const fields = readHeaderFooterZone(deckNow(), which(), zone(), scoped());
      // A box that has the focus keeps what is being typed, except when it now belongs to another header or footer, zone or scope.
      const textValue = typeof fields.text === "string" ? fields.text : "";
      const textContext = `${target()}:${which()}:${zone()}`;
      if (textContext !== shownContext) {
        shownContext = textContext;
        text.input.value = textValue;
      }
      text.set(textValue);
      image.set(stringOf(fields.image), "", `${target()}:${which()}:${zone()}`);
      // The logo menus follow the organizations, and show the logo the zone already has.
      const organizations = listOrganizations(deckNow());
      logoOrganization.setOptions(organizations.filter((entry) => entry.id).map((entry) => ({ value: entry.id, label: entry.name ? `${entry.name} (${entry.id})` : entry.id })));
      logoOrganization.wrap.hidden = organizations.length < 2;
      const shown = parseLogoReference(fields.image);
      if (shown) {
        logoShape.set(shown.shape ?? "full");
        logoOrganization.set(shown.organization ?? "");
      }

      const date = fields.date;
      const dateObject = date !== null && typeof date === "object" ? date : {};
      dateNow.set(date === true || (date !== null && typeof date === "object" && date.value === undefined));
      dateFixed.set(typeof date === "string" ? date : typeof dateObject.value === "string" ? dateObject.value : "");
      dateFormat.set(typeof dateObject.format === "string" ? dateObject.format : "");
      socials.set(fields.socials === true);
      insertValue.set("");
      for (const control of controls) for (const input of control.wrap.querySelectorAll("input,select,textarea,button")) input.disabled = state.hidden;
      insertLogoButton.disabled = state.hidden || !listOrganizations(deckNow()).length;
      summary.replaceChildren(
        ...HEADER_FOOTER_ZONES.map((name) => {
          const zoneFields = readHeaderFooterZone(deckNow(), which(), name, scoped());
          return h("li", {}, `${titleCase(name)}: ${Object.keys(zoneFields).length ? describe(zoneFields) : "empty"}`);
        }),
      );
      warnings.replaceChildren(...designWarnings(deckNow(), getSlide()).filter((warning) => /^design\.(header|footer)/.test(warning.path)).map((warning) => h("li", {}, warning.message)));
    });
  }

  // --- logo, watermark, bullets, accent font -------------------------------------------------------

  if (built.brand) {
    const { body } = built.brand;
    // RR-71: logos live on the organization. One image serves every shape, or each of the four shapes (full, stacked, icon,
    // wordmark) has its own, optionally split by the background it is drawn on (light or dark).
    const logoOrganizationPick = selectField("org-logo-organization", "Organization to edit", {
      onChange: () => sync(),
    });
    const logoShapePick = selectField("org-logo-shape", "Shape to edit", {
      help: "A missing shape falls back to the full logo",
      onChange: () => sync(),
    });
    logoShapePick.setOptions(["all", ...LOGO_SHAPES].map((value) => ({ value, label: LOGO_SHAPE_LABELS[value] })));
    logoShapePick.set("all");
    const logoBackgroundPick = selectField("org-logo-background", "Background to edit", {
      help: "Each slide draws the one that suits its background",
      onChange: () => sync(),
    });
    logoBackgroundPick.setOptions(LOGO_BACKGROUNDS.map((value) => ({ value, label: LOGO_BACKGROUND_LABELS[value] })));
    logoBackgroundPick.set("both");
    const logoTarget = () => ({ shape: logoShapePick.select.value, background: logoShapePick.select.value === "all" ? "both" : logoBackgroundPick.select.value, organization: Number(logoOrganizationPick.select.value || 0) });
    const orgLogo = imageCluster("org-logo", "Organization logo", {
      apply: (ref) => {
        const { shape, ...rest } = logoTarget();
        return setOrganizationLogo(editor, shape, ref, rest);
      },
      captureBuild: () => {
        const { shape, ...rest } = logoTarget();
        return (ref, doc) => prepareOrganizationLogo(doc, shape, ref, rest);
      },
      help: "Asset, URL or data URL. Enter applies; clear to remove.",
    });
    const logoSummary = h("ul", { class: "opf-dc-summary", "aria-label": "Logo shapes set" });
    const organizationLogoGroup = h("fieldset", { class: "opf-dc-fieldset", "data-role": "organization-logo" }, h("legend", {}, "Organization logo"), logoOrganizationPick.wrap, logoShapePick.wrap, logoBackgroundPick.wrap, orgLogo.wrap, logoSummary);
    const logoSummaryText = (state) => {
      if (!state) return ["No organization yet: add one to give it a logo."];
      if (state.all !== undefined) return ["One image for every shape."];
      const rows = LOGO_SHAPES.filter((shape) => state.shapes[shape]).map((shape) => {
        const entry = state.shapes[shape];
        return `${titleCase(shape)}: ${entry.both !== undefined ? "both backgrounds" : [entry.onLight !== undefined ? "light backgrounds" : "", entry.onDark !== undefined ? "dark backgrounds" : ""].filter(Boolean).join(" and ")}`;
      });
      return rows.length ? rows : ["No logo yet."];
    };
    const syncOrganizationLogo = () => {
      const organizations = listOrganizations(deckNow());
      const wanted = logoOrganizationPick.select.value;
      logoOrganizationPick.setOptions(organizations.map((entry) => ({ value: String(entry.index), label: `${entry.name ?? entry.id ?? `Organization ${entry.index + 1}`}${entry.primary ? " (primary)" : ""}` })));
      const fallback = organizations.find((entry) => entry.primary) ?? organizations[0];
      logoOrganizationPick.set(organizations.some((entry) => String(entry.index) === wanted) ? wanted : String(fallback?.index ?? ""));
      logoOrganizationPick.wrap.hidden = organizations.length < 2;
      const all = logoShapePick.select.value === "all";
      logoBackgroundPick.wrap.hidden = all;
      const state = organizations.length ? readOrganizationLogo(deckNow(), { organization: Number(logoOrganizationPick.select.value) }) : null;
      const { shape, background } = logoTarget();
      const entry = shape === "all" ? undefined : state?.shapes[shape];
      let value = "";
      let note = "";
      if (shape === "all") value = stringOf(state?.all);
      else if (entry) value = stringOf(background === "both" ? entry.both : entry[background]);
      else if (state?.all !== undefined) note = "uses the image for all shapes";
      if (shape !== "all" && entry?.both !== undefined && background !== "both") note = "uses the image for both backgrounds";
      if (shape !== "all" && background === "both" && entry && entry.both === undefined) note = "set per background";
      orgLogo.set(value, note, `logo:${logoOrganizationPick.select.value}:${shape}:${background}`);
      for (const input of [...orgLogo.wrap.querySelectorAll("input"), ...logoShapePick.wrap.querySelectorAll("select"), ...logoBackgroundPick.wrap.querySelectorAll("select")]) input.disabled = !organizations.length;
      logoSummary.replaceChildren(...logoSummaryText(state).map((line) => h("li", {}, line)));
    };
    // The logo that covers, sections and picture bullets draw: the primary organization's by default, another organization's or shape, or none.
    const choiceOrganizationPick = selectField("design-logo-organization", "Logo for covers, sections and bullets", {
      empty: "Primary organization",
      onChange: () => applyLogoChoice(),
    });
    const choiceShapePick = selectField("design-logo-shape", "Shape to draw", {
      empty: "Default (full; icon for bullets)",
      help: "A missing shape falls back to the full logo",
      onChange: () => applyLogoChoice(),
    });
    choiceShapePick.setOptions(LOGO_SHAPES.map((value) => ({ value, label: LOGO_SHAPE_LABELS[value] })));
    const logoChoiceGroup = h("fieldset", { class: "opf-dc-fieldset", "data-role": "design-logo" }, h("legend", {}, "Which logo to draw"), choiceOrganizationPick.wrap, choiceShapePick.wrap);
    const applyLogoChoice = () => {
      const organization = choiceOrganizationPick.select.value;
      const shape = choiceShapePick.select.value || undefined;
      let value;
      if (organization === "none") value = "none";
      else if (organization === "" && shape === undefined) value = null;
      else value = logoReference({ ...(organization !== "" && organization !== "primary" ? { organization } : {}), ...(shape ? { shape } : {}) });
      run(() => setDesignOption(editor, "logo", value, scoped()), value === null ? "Logo set to the primary organization's." : value === "none" ? "No logo is drawn." : `Logo set to ${value}.`);
    };
    const syncLogoChoice = () => {
      const choice = readLogoChoice(deckNow(), scoped());
      const entries = listOrganizations(deckNow())
        .filter((entry) => entry.id)
        .map((entry) => ({ value: entry.id, label: `${entry.name ?? entry.id}${entry.primary ? " (primary)" : ""}` }));
      // On a slide, an explicit reference to the primary organization overrides a logo setting the presentation made.
      if (state.scope === "slide" && deckNow().design?.logo !== undefined) entries.unshift({ value: "primary", label: "Primary organization (instead of the presentation's setting)" });
      entries.push({ value: "none", label: "None" });
      choiceOrganizationPick.setOptions(entries);
      let organization = "";
      if (choice.mode === "none") organization = "none";
      else if (choice.mode === "custom") organization = String(choice.value);
      else if (choice.mode === "reference") organization = choice.organization ?? (state.scope === "slide" && choice.shape === undefined ? "primary" : "");
      choiceOrganizationPick.set(organization, sourceNote(choice.scope, choice.value !== undefined));
      choiceShapePick.set(choice.mode === "reference" ? (choice.shape ?? "") : "");
      for (const input of choiceShapePick.wrap.querySelectorAll("select")) input.disabled = choice.mode === "none";
    };
    const bullet = selectField("list-bullet", "List bullets", {
      empty: "Default (character)",
      help: "Picture bullets need a logo",
      onChange: (value) => run(() => setDesignOption(editor, "list.bullet", value === "" ? null : value, scoped()), value === "image" ? "Picture bullets on." : value === "none" ? "No bullets." : "Character bullets."),
    });
    bullet.setOptions([
      { value: "character", label: "Character" },
      { value: "image", label: "Picture (the logo)" },
      { value: "none", label: "None (no bullets)" },
    ]);
    const nodeStyle = selectField("list-node-style", "Diagram shapes", {
      empty: "Default (filled)",
      help: "Fill of the shapes a list is drawn as in a diagram layout",
      onChange: (value) => run(() => setDesignOption(editor, "list.nodeStyle", value === "" ? null : value, scoped()), value === "" ? "Diagram shapes: default." : `Diagram shapes: ${value}.`),
    });
    nodeStyle.setOptions([
      { value: "filled", label: "Filled" },
      { value: "pale", label: "Pale" },
      { value: "outline", label: "Outline" },
      { value: "tints", label: "Light to dark" },
    ]);
    const timelineStyle = selectField("timeline-style", "Timeline style", {
      empty: "Default (line)",
      help: "How a timeline is drawn: markers on a line, stems up and down, or bars in columns",
      onChange: (value) => run(() => setDesignOption(editor, "timeline.style", value === "" ? null : value, scoped()), value === "" ? "Timeline style: default." : `Timeline style: ${value}.`),
    });
    timelineStyle.setOptions([
      { value: "line", label: "Line" },
      { value: "stems", label: "Stems up and down" },
      { value: "gantt", label: "Bars in columns (Gantt)" },
    ]);
    const timelineMarker = selectField("timeline-marker", "Timeline markers", {
      empty: "Default (dot)",
      help: "The mark of an event on the line; an event with a status keeps its status mark",
      onChange: (value) => run(() => setDesignOption(editor, "timeline.marker", value === "" ? null : value, scoped()), value === "" ? "Timeline markers: default." : `Timeline markers: ${value}.`),
    });
    timelineMarker.setOptions([
      { value: "dot", label: "Dot" },
      { value: "ring", label: "Ring" },
      { value: "badge", label: "Badge (icon or number)" },
    ]);
    const timelineBleed = checkField("timeline-bleed", "Timeline line runs to the slide edges", {
      // Off removes the value, unless the deck turns it on: then the slide says false.
      onChange: (checked) => {
        const inherited = scopeIndex() !== undefined && getDesignOption(editor.presentation, "timeline.bleed").value === true;
        run(() => setDesignOption(editor, "timeline.bleed", checked ? (inherited ? null : true) : inherited ? false : null, scoped()), checked ? "Timeline line runs to the slide edges." : "Timeline line ends at the timeline.");
      },
    });
    const accent = textField("accent-font", "Accent font", {
      placeholder: "Font family name",
      help: "For accent text such as tags. Enter applies.",
      onCommit: (value) => run(() => setDesignOption(editor, "accentFont", value.trim() === "" ? null : value.trim(), scoped()), value.trim() === "" ? "Accent font removed." : "Accent font changed."),
    });
    const watermarkSource = imageCluster("watermark", "Watermark", {
      apply: (ref) => setDesignOption(editor, "watermark", ref === null ? null : { src: ref }, scoped()),
      captureBuild: () => {
        const target = scoped();
        return (ref, doc) => prepareDesignOption(doc, "watermark", { src: ref }, target);
      },
    });
    // FA-13: a watermark is an image or a text stamp; the text field and the image cluster replace each other.
    const watermarkText = textField("watermark-text", "Watermark text", {
      placeholder: "DRAFT",
      help: "A diagonal text stamp; replaces a watermark image",
      onCommit: (value) => run(() => {
        const text = value.trim();
        const current = getDesignOption(deckNow(), "watermark", scoped()).value;
        if (text === "") return current && typeof current === "object" && typeof current.text === "string" ? setDesignOption(editor, "watermark", null, scoped()) : { changed: false };
        const opacity = current && typeof current === "object" && typeof current.opacity === "number" ? current.opacity : 0.1;
        return setDesignOption(editor, "watermark", { text, opacity }, scoped());
      }, value.trim() === "" ? "Watermark removed." : "Watermark text set."),
    });
    const watermarkOpacity = numberField("watermark-opacity", "Watermark opacity", {
      min: 0,
      max: 1,
      step: 0.05,
      onCommit: (value) => run(() => setDesignOption(editor, "watermark", { opacity: value === null ? 0.1 : value }, scoped()), "Watermark opacity changed."),
    });
    const watermarkOff = checkField("watermark-off", "Hide inherited watermark", {
      onChange: (checked) => run(() => setDesignOption(editor, "watermark", checked ? "none" : null, scoped()), checked ? "Watermark hidden." : "Watermark restored."),
    });
    const decorationOff = checkField("decoration-off", "Hide shapes behind every slide", {
      onChange: (checked) => run(() => setDesignOption(editor, "decoration", checked ? [] : null, scoped()), checked ? "Shapes hidden." : "Shapes restored."),
    });
    body.append(organizationLogoGroup, logoChoiceGroup, bullet.wrap, nodeStyle.wrap, timelineStyle.wrap, timelineMarker.wrap, timelineBleed.wrap, accent.wrap, watermarkSource.wrap, watermarkText.wrap, watermarkOpacity.wrap, watermarkOff.wrap, decorationOff.wrap);
    const warningList = h("ul", { class: "opf-dc-warnings", "aria-label": "Logo warnings" });
    body.append(warningList);
    syncs.push(() => {
      syncOrganizationLogo();
      syncLogoChoice();
      const bulletOption = getDesignOption(deckNow(), "list.bullet", scoped());
      // FR-12: the object form is a styled character bullet; choosing another value here replaces it.
      bullet.set(bulletOption.value !== null && typeof bulletOption.value === "object" ? "character" : (bulletOption.value ?? ""), sourceNote(bulletOption.scope, bulletOption.value !== undefined));
      const nodeStyleOption = getDesignOption(deckNow(), "list.nodeStyle", scoped());
      nodeStyle.set(nodeStyleOption.value ?? "", sourceNote(nodeStyleOption.scope, nodeStyleOption.value !== undefined));
      for (const [field, id] of [[timelineStyle, "timeline.style"], [timelineMarker, "timeline.marker"]]) {
        const option = getDesignOption(deckNow(), id, scoped());
        field.set(option.value ?? "", sourceNote(option.scope, option.value !== undefined));
      }
      const bleedOption = getDesignOption(deckNow(), "timeline.bleed", scoped());
      timelineBleed.set(bleedOption.value === true, sourceNote(bleedOption.scope, bleedOption.value !== undefined));
      const accentOption = getDesignOption(deckNow(), "accentFont", scoped());
      accent.set(accentOption.value ?? "", sourceNote(accentOption.scope, accentOption.value !== undefined));
      const watermark = getDesignOption(deckNow(), "watermark", scoped());
      const mark = watermark.value;
      // The opacity belongs to a watermark image or text; without one there is nothing to fade.
      for (const input of watermarkOpacity.wrap.querySelectorAll("input")) input.disabled = !(typeof mark === "string" || (mark && typeof mark === "object" && (typeof mark.src === "string" || typeof mark.text === "string")));
      watermarkText.set(mark && typeof mark === "object" && typeof mark.text === "string" ? mark.text : "", sourceNote(watermark.scope, mark !== undefined));
      watermarkSource.set(typeof mark === "string" ? mark : mark && typeof mark === "object" ? stringOf(mark) : "", sourceNote(watermark.scope, mark !== undefined), target());
      watermarkOpacity.set(mark && typeof mark === "object" && typeof mark.opacity === "number" ? String(mark.opacity) : "");
      const own = scopeIndex() === undefined ? deckNow().design?.watermark : deckNow().slides?.[scopeIndex()]?.design?.watermark;
      watermarkOff.set(own === "none");
      watermarkOff.wrap.hidden = state.scope !== "slide";
      const ownDecoration = scopeIndex() === undefined ? undefined : deckNow().slides?.[scopeIndex()]?.design?.decoration;
      decorationOff.set(Array.isArray(ownDecoration) && !ownDecoration.length);
      decorationOff.wrap.hidden = state.scope !== "slide";
      warningList.replaceChildren(...designWarnings(deckNow(), getSlide()).filter((warning) => warning.path === "design.list.bullet" || /^(slides\.\d+\.)?design\.logo$/.test(warning.path)).map((warning) => h("li", {}, warning.message)));
    });
  }

  // --- alignment and arrangement -------------------------------------------------------------------

  if (built["layout-options"]) {
    const { body } = built["layout-options"];
    const enumField = (id, label, values, labels, help) => {
      const field = selectField(`opt-${id.replaceAll(".", "-")}`, label, {
        empty: "Default",
        help,
        onChange: (value) => run(() => setDesignOption(editor, id, value === "" ? null : value, scoped()), `${label} changed.`),
      });
      field.setOptions(values.map((value) => ({ value, label: labels[value] ?? titleCase(value) })));
      body.append(field.wrap);
      syncs.push(() => {
        const option = getDesignOption(deckNow(), id, scoped());
        field.set(option.value ?? "", sourceNote(option.scope, option.value !== undefined));
      });
    };
    // OPF 0.38: the fields of design.title, design.titleSlide.title (the title of a slide on a title slide layout: covers, sections
    // and closings) and design.subtitle. A size is "auto" or a number of points (one control each; the other shows empty).
    const sizeField = (id, label, help) => {
      const name = id.replaceAll(".", "-");
      const keyword = selectField(`opt-${name}`, label, {
        empty: "Default",
        help,
        onChange: (value) => run(() => setDesignOption(editor, id, value === "" ? null : value, scoped()), `${label} changed.`),
      });
      keyword.setOptions([{ value: "auto", label: "Auto" }]);
      const points = numberField(`opt-${name}-points`, `${label} in points`, {
        min: 1,
        max: 4000,
        step: 1,
        onCommit: (value) => run(() => setDesignOption(editor, id, value, scoped()), value === null ? `${label} removed.` : `${label} changed.`),
      });
      body.append(keyword.wrap, points.wrap);
      syncs.push(() => {
        const option = getDesignOption(deckNow(), id, scoped());
        keyword.set(typeof option.value === "string" ? option.value : "", sourceNote(option.scope, typeof option.value === "string"));
        points.set(typeof option.value === "number" ? String(option.value) : "");
      });
    };
    // A title's line: a value in the object form shows its position (from the deck when the slide's object names none), and a choice
    // replaces the whole object at this scope.
    const RULE_LABELS = { above: "Above the title", below: "Below the title", none: "No line" };
    const ruleField = (id, label, help) => {
      const field = selectField(`opt-${id.replaceAll(".", "-")}`, label, {
        empty: "Default",
        help,
        onChange: (value) => run(() => setDesignOption(editor, id, value === "" ? null : value, scoped()), `${label} changed.`),
      });
      field.setOptions(Object.entries(RULE_LABELS).map(([value, text]) => ({ value, label: text })));
      body.append(field.wrap);
      const word = (value) => (typeof value === "string" ? value : value?.position);
      syncs.push(() => {
        const option = getDesignOption(deckNow(), id, scoped());
        field.set(word(option.value) ?? word(getDesignOption(deckNow(), id).value) ?? "", sourceNote(option.scope, option.value !== undefined));
      });
    };
    enumField("title.align", "Title alignment", ["start", "center", "end"], {});
    enumField("title.position", "Title position", ["top", "start", "bottom"], { top: "Above the body", start: "Beside the body", bottom: "Under the body" }, "Beside: a column on the reading side, two fifths of the slide wide unless Title width says otherwise");
    const titleWidth = numberField("opt-title-width", "Title width", {
      min: 0.15,
      max: 0.6,
      step: 0.01,
      help: "The share of the slide's content width a title beside the body takes; unset, 0.4",
      onCommit: (value) => run(() => setDesignOption(editor, "title.width", value, scoped()), value === null ? "Title width removed." : "Title width changed."),
    });
    // Off removes the value, unless a hidden title is inherited: then the slide says false to show its own.
    const titleHidden = checkField("opt-title-hidden", "Hide the title", {
      help: "The slide draws no title; it stays in the file, the outline and what a screen reader reads",
      onChange: (checked) => {
        const inherited = scopeIndex() !== undefined && getDesignOption(editor.presentation, "title.hidden").value === true;
        run(() => setDesignOption(editor, "title.hidden", checked ? (inherited ? null : true) : inherited ? false : null, scoped()), checked ? "Title hidden." : "Title shown.");
      },
    });
    body.append(titleWidth.wrap, titleHidden.wrap);
    syncs.push(() => {
      const width = getDesignOption(editor.presentation, "title.width", scoped());
      titleWidth.set(typeof width.value === "number" ? String(width.value) : "", sourceNote(width.scope, width.value !== undefined));
      const hidden = getDesignOption(editor.presentation, "title.hidden", scoped());
      titleHidden.set(hidden.value === true, sourceNote(hidden.scope, hidden.value !== undefined));
    });
    sizeField("title.fontSize", "Title size");
    ruleField("title.rule", "Title line", "A short line above or below the title; unset, the theme's or the layout's");
    enumField("titleSlide.title.align", "Title slide title alignment", ["start", "center", "end"], {}, "Slides on a title slide layout (covers, sections, closings); unset, the title alignment");
    sizeField("titleSlide.title.fontSize", "Title slide title size", "Slides on a title slide layout (covers, sections, closings); unset, the title slide's own size");
    ruleField("titleSlide.title.rule", "Title slide title line", "Slides on a title slide layout (covers, sections, closings); unset, the title line");
    enumField("subtitle.align", "Subtitle alignment", ["start", "center", "end"], {});
    enumField("align", "Text alignment", ["start", "center", "end"], {}, "Body text, quotes and metrics; the title follows Title alignment");
    enumField("image.fit", "Image fit", IMAGE_FITS, { cover: "Cover (crop to fill)", contain: "Contain (whole image)", stretch: "Stretch to the frame", auto: "Auto (cover a near fit, else whole)" }, "When an image block sets no fit");
    const imageRadius = numberField("opt-image-radius", "Picture corners", {
      min: 0,
      max: 200,
      step: 2,
      help: "The corner radius of pictures that name no shape, in slide pixels; unset, 0",
      onCommit: (value) => run(() => setDesignOption(editor, "image.radius", value, scoped()), value === null ? "Picture corners removed." : "Picture corners changed."),
    });
    body.append(imageRadius.wrap);
    syncs.push(() => {
      const radius = getDesignOption(editor.presentation, "image.radius", scoped());
      imageRadius.set(typeof radius.value === "number" ? String(radius.value) : "", sourceNote(radius.scope, radius.value !== undefined));
    });
    enumField("surface", "Content surface", ["card", "none"], { card: "A card behind each block", none: "No card" }, "Blocks, groups and layout regions can set a surface of their own");
  }

  // --- audience and story --------------------------------------------------------------------------

  if (built.info) {
    const { body } = built.info;
    const single = (name, label, dimension, help) => {
      const field = selectField(name, label, { help, onChange: (value) => run(() => switchDimension(editor, dimension, value, catalogOptions()), `${label} set to ${field.select.selectedOptions[0]?.textContent ?? value}.`) });
      body.append(field.wrap);
      syncs.push(() => {
        field.setOptions(listSwitchOptions(deckNow(), dimension, catalogOptions()).map((entry) => ({ value: entry.id, label: entry.label })));
        field.set(currentSwitchValue(deckNow(), dimension).value);
      });
    };
    single("narrative", "Narrative", "narratives", "Authoring metadata; slides do not change");
    single("tone", "Tone", "tones");
    single("purpose", "Purpose", "purposes", "Authoring metadata; slides do not change");
    const audience = selectField("audience", "Audience", {
      multiple: true,
      size: 6,
      help: "Ctrl or Shift selects several",
      onChange: (values) => {
        if (!values.length) return complain("Choose at least one audience.");
        run(() => switchDimension(editor, "audiences", values, catalogOptions()), "Audience changed.");
      },
    });
    body.append(audience.wrap);
    syncs.push(() => {
      audience.setOptions(listSwitchOptions(deckNow(), "audiences", catalogOptions()).map((entry) => ({ value: entry.id, label: entry.label })));
      // The root audience is a string, one inline Audience object or an array of both: the picker shows the references.
      const value = deckNow().audience;
      const entries = Array.isArray(value) ? value : value === undefined ? [] : [value];
      audience.set(entries.map((entry) => (entry && typeof entry === "object" ? entry.id : entry)).filter((id) => typeof id === "string"));
    });

    const owner = selectField("social-owner", "Socials belong to");
    const platform = selectField("social-platform", "Platform");
    const handle = textField("social-handle", "Handle or address", { placeholder: "@handle" });
    const applySocial = () => {
      const value = handle.input.value.trim();
      if (!value) return complain("Enter a handle for the platform.");
      run(() => switchDimension(editor, "socials", { platform: platform.select.value, handle: value }, { owner: owner.select.value, ...catalogOptions() }), "Social handle saved.");
    };
    handle.input.addEventListener("change", applySocial);
    body.append(owner.wrap, platform.wrap, handle.wrap, button("Save handle", applySocial));
    const showHandle = () => {
      const host = deckNow()[owner.select.value];
      const target = Array.isArray(host) ? host[0] : host;
      handle.set(typeof target?.socials?.[platform.select.value] === "string" ? target.socials[platform.select.value] : "");
    };
    owner.select.addEventListener("change", showHandle);
    platform.select.addEventListener("change", showHandle);
    syncs.push(() => {
      const owners = ["speaker", "organization"].filter((name) => deckNow()[name]);
      owner.setOptions(owners.length ? owners.map((name) => ({ value: name, label: titleCase(name) })) : [{ value: "speaker", label: "Speaker (add one first)", disabled: true }]);
      if (!owner.select.value || !owners.includes(owner.select.value)) owner.select.value = owners[0] ?? "speaker";
      platform.setOptions(listSwitchOptions(deckNow(), "socials", catalogOptions()).map((entry) => ({ value: entry.id, label: entry.label })));
      showHandle();
    });
  }

  // --- selected content ----------------------------------------------------------------------------

  const dynamic = {};
  if (built.selection) {
    const { body, details } = built.selection;
    const convert = selectField("convert", "Content type", {
      onChange: (value) => {
        if (!value) return;
        const path = dynamic.blockPath;
        run(() => switchDimension(editor, "blocks", value, { path, convert: true }), (change) => `Converted to ${BLOCK_KIND_LABELS[value]?.toLowerCase() ?? value}.${change.loss?.length ? ` Not carried over: ${change.loss.join(", ")}.` : ""}`);
        reselect(path);
      },
    });
    const replace = selectField("replace", "Replace with", {
      empty: "New content…",
      help: "Replaces this content with a sample",
      onChange: (value) => {
        if (!value) return;
        const path = dynamic.blockPath;
        run(() => switchDimension(editor, "blocks", value, { path }), `Replaced with ${BLOCK_KIND_LABELS[value]?.toLowerCase() ?? value} content.`);
        reselect(path);
      },
    });
    replace.setOptions(BLOCK_REPLACEMENTS.map((value) => ({ value, label: BLOCK_KIND_LABELS[value] ?? titleCase(value) })));
    // LH-123: the metric's trend, the other way to change what the canvas shows as an arrow (a press on the arrow opens the same field).
    const trend = selectField("metric-trend", "Trend", {
      empty: "None",
      help: "The arrow beside the change: up, down or flat",
      onChange: (value) => run(() => setMetricTrend(editor, dynamic.blockPath, value === "" ? null : value), value === "" ? "Trend removed." : `Trend set to ${value}.`),
    });
    trend.setOptions(METRIC_TRENDS.map((value) => ({ value, label: titleCase(value) })));
    // LH-166: the icon of the selected list entry, metric or group: pick from the registered sets, or paste an SVG into the deck's icons.
    const iconHost = h("div", { class: "opf-dc-icon", "data-role": "selection-icon" });
    const iconPicker = createIconPicker(iconHost, {
      editor,
      getSelectedPath: getSelected,
      catalogs: options.catalogs,
      onChange: (change) => options.onChange?.(change),
      onStatus: (message, info) => (info.error ? complain(message) : say(message)),
    });
    const chartType = selectField("chart-type", "Chart type", {
      help: "Types this data supports",
      onChange: (value) => run(() => {
        const switchOptions = { slideIndex: getSlide(), path: dynamic.blockPath, ...catalogOptions() };
        try {
          return switchDimension(editor, "charts", value, switchOptions);
        } catch (error) {
          // A type that cannot draw the chart's reference lines: offer to remove them rather than refuse or drop them silently.
          const win = doc.defaultView;
          if (error?.code !== "chart-reference-lines-unsupported" || typeof win?.confirm !== "function") throw error;
          const count = error.details?.count ?? 1;
          if (!win.confirm(`This chart type cannot draw ${count === 1 ? "the chart's reference line" : `${count} of the chart's reference lines`}. Remove ${count === 1 ? "it" : "them"} and switch?`)) throw error;
          return switchDimension(editor, "charts", value, { ...switchOptions, removeReferenceLines: true });
        }
      }, (change) => `Chart type set to ${chartType.select.selectedOptions[0]?.textContent ?? value}.${change?.loss?.length ? ` Removed: ${change.loss.join(" ")}` : ""}`),
    });
    // The block's path is internal: it is a copyable chip under Advanced (a host with its own Advanced, such as the Studio, turns it off).
    const pathChip = h("button", { type: "button", class: "opf-dc-path", "data-role": "selection-path", title: "Copy path" });
    pathChip.addEventListener("click", () => {
      const path = pathChip.dataset.path;
      const clipboard = doc.defaultView?.navigator?.clipboard;
      if (!path || !clipboard?.writeText) return complain("Copying is not available here.");
      clipboard.writeText(path).then(() => say(`Copied ${path}.`), () => complain("Could not copy the path."));
    });
    const advanced = h("details", { class: "opf-dc-advanced", "data-role": "selection-advanced", hidden: options.showPath === false || undefined }, h("summary", {}, "Advanced"), pathChip);
    // FR-06: the Data section of a metric: its link to a dataset, the change, the direction that is good and the number format.
    const metricData = createMetricDataControls({ editor, h, selectField, textField, button, run });
    // FR-07, part 3: the Gauge section of a metric: the toggle, the range, the target and the bands.
    const metricGauge = createMetricGaugeControls({ editor, h, checkField, numberField, selectField, textField, button, run });
    // FR-08: an embed's address, title, aspect ratio and preview (the editor never loads the page; the canvas draws its picture or card).
    const embedSet = (fields, done) => run(() => setEmbed(editor, dynamic.embedPath, fields), done);
    const embedSrc = textField("embed-src", "Address", { placeholder: "https://app.example.com/dashboard", help: "The page's https address. Enter applies.", onCommit: (value) => embedSet({ src: value }, "Embed address changed.") });
    const embedTitle = textField("embed-title", "Title", { help: "Its accessible name and the card's heading. Clear to use the site name.", onCommit: (value) => embedSet({ title: value.trim() === "" ? null : value }, value.trim() === "" ? "Title removed." : "Embed title changed.") });
    const embedRatio = selectField("embed-ratio", "Aspect ratio", {
      empty: "16:9 (default)",
      help: "The frame's width over its height",
      onChange: (value) => {
        if (value === "custom") return embedRatioNumber.input.focus();
        embedSet({ aspectRatio: value === "" ? null : Number(value) }, "Embed aspect ratio changed.");
      },
    });
    embedRatio.setOptions([...EMBED_ASPECT_PRESETS.slice(1).map((preset) => ({ value: String(preset.value), label: preset.label })), { value: "custom", label: "Other (number)" }]);
    const embedRatioNumber = numberField("embed-ratio-number", "Aspect ratio (number)", { min: 0.1, max: 10, step: 0.01, placeholder: "width / height", help: "1.78 for 16:9. Clear for 16:9.", onCommit: (value) => embedSet({ aspectRatio: value }, "Embed aspect ratio changed.") });
    const embedPreview = imageCluster("embed-preview", "Preview", {
      help: "A picture of the page, drawn wherever it is not shown live. Asset, URL or data URL. Enter applies; clear to remove.",
      apply: (ref) => setEmbed(editor, dynamic.embedPath, { preview: ref }),
      captureBuild: () => {
        const path = dynamic.embedPath;
        return (ref, document_) => prepareEmbed(document_, path, { preview: ref });
      },
    });
    const embedOpen = button("Open page", () => {
      const address = embedSrc.input.value.trim();
      if (/^https:\/\/[^\s/?#]/.test(address)) doc.defaultView?.open?.(address, "_blank", "noopener,noreferrer");
    }, { quiet: true, title: "Open the page in a new tab" });
    const embedBox = h("fieldset", { class: "opf-dc-fieldset", "data-role": "embed", hidden: true }, h("legend", {}, "Embed"), embedSrc.wrap, embedTitle.wrap, embedRatio.wrap, embedRatioNumber.wrap, embedPreview.wrap, embedOpen);
    body.append(contentControls.nodes.arrange, contentControls.nodes.list, contentControls.nodes.align, contentControls.nodes.quote, contentControls.nodes.metric, convert.wrap, contentControls.nodes.metrics, trend.wrap, metricData.node, metricGauge.node, iconHost, chartType.wrap, replace.wrap, contentControls.nodes.image, contentControls.nodes.surface, contentControls.nodes.regionSurface, embedBox, advanced);
    dynamic.selection = { details, convert, replace, chartType, trend, metricData, metricGauge, iconPicker, pathChip, advanced, embed: { box: embedBox, src: embedSrc, title: embedTitle, ratio: embedRatio, ratioNumber: embedRatioNumber, preview: embedPreview } };
  }

  if (built["slide-content"]) built["slide-content"].body.append(contentControls.slideNode);

  // --- selected shape (SH-06): the preset, its adjust values, fill, line, style, effects, transform, text and accessibility keys ---------

  if (built.shape) {
    const { body, details } = built.shape;
    dynamic.shape = { details, controls: createShapeControls({ editor, doc, h, nextId, reselect, selectField, textField, numberField, checkField, button, run, say, complain, geometryFor, body }) };
  }

  // --- selected image (FA-22): fit, focus, treatments and placement of one image block -----------------------------

  if (built.image) {
    const { body, details } = built.image;
    const treat = (fields, done) => run(() => setImageTreatment(editor, dynamic.imagePath, fields), done);
    const fit = selectField("img-fit", "Fit", {
      help: "Cover crops to fill; contain shows it all; stretch distorts; auto covers when the crop is small, else shows it all",
      onChange: (value) => treat({ fit: value === "" ? null : value }, "Image fit changed."),
    });
    // LH-126: an `auto` fit is decided per frame, so the select says what it came to: "Auto (cover)", and, when the block sets none and the
    // deck default (or the layout's) is auto, "Presentation default (Auto, cover)".
    const fitOptions = (block, effective) => [
      { value: "", label: `Presentation default${effective?.auto && block.fit === undefined ? ` (Auto, ${effective.fit})` : ""}` },
      ...IMAGE_FITS.map((value) => ({ value, label: value === "auto" && effective?.auto && block.fit === "auto" ? `Auto (${effective.fit})` : titleCase(value) })),
    ];
    const focusCommit = () => {
      const x = focusX.input.value, y = focusY.input.value;
      treat({ focus: x === "" && y === "" ? null : { x: x === "" ? 0.5 : Number(x), y: y === "" ? 0.5 : Number(y) } }, "Focus point changed.");
    };
    const focusX = numberField("img-focus-x", "Focus X", { min: 0, max: 1, step: 0.05, help: "0 left to 1 right; the point a cover fit keeps in view", onCommit: focusCommit });
    const focusY = numberField("img-focus-y", "Focus Y", { min: 0, max: 1, step: 0.05, help: "0 top to 1 bottom", onCommit: focusCommit });
    const shape = selectField("img-shape", "Shape", { empty: "Rectangle", onChange: (value) => treat({ shape: value === "" ? null : value }, "Image shape changed.") });
    shape.setOptions(IMAGE_SHAPES.filter((value) => value !== "rectangle").map((value) => ({ value, label: shapeLabel(value) })));
    // SH-02: a roundedRectangle frame's corner is its adjust value adj (a share of the shorter side).
    const radius = numberField("img-radius", "Corner radius", { min: 0, max: 0.5, step: 0.02, help: "Share of the shorter side", onCommit: (value) => treat({ adjust: value === null ? null : { adj: value } }, "Corner radius changed.") });
    const aspect = numberField("img-aspect", "Aspect ratio", { min: 0.1, max: 10, step: 0.01, placeholder: "width / height", help: "1.78 for 16:9, 1 for a square. Clear to fill the region.", onCommit: (value) => treat({ aspectRatio: value }, "Frame aspect ratio changed.") });
    const opacity = numberField("img-opacity", "Opacity", { min: 0, max: 1, step: 0.05, onCommit: (value) => treat({ opacity: value }, "Image opacity changed.") });
    // SH-02: the picture's line is its stroke (renamed from border).
    const borderCommit = () => {
      const ref = borderColor.input.value.trim();
      treat({ stroke: ref ? { color: ref, width: borderWidth.input.value === "" ? 2 : Number(borderWidth.input.value) } : null }, ref ? "Stroke changed." : "Stroke removed.");
    };
    const borderColor = textField("img-border-color", "Stroke color", { list: true, placeholder: "dark1 or #1F2937", help: "Clear to remove", onCommit: borderCommit });
    borderColor.setList(COLOR_NAMES);
    const borderWidth = numberField("img-border-width", "Stroke width", { min: 0, max: 64, step: 1, onCommit: borderCommit });
    const shadow = selectField("img-shadow", "Shadow", { empty: "None", onChange: (value) => treat({ shadow: value === "" ? null : value }, "Picture shadow changed.") });
    const recolorCommit = () => {
      const kind = recolor.select.value;
      if (kind === "duotone" && (!duoDark.input.value.trim() || !duoLight.input.value.trim())) return say("Enter the dark and light duotone colors to apply it.");
      treat({ recolor: kind === "" ? null : kind === "grayscale" ? "grayscale" : { dark: duoDark.input.value.trim(), light: duoLight.input.value.trim() } }, "Recolor changed.");
    };
    const recolor = selectField("img-recolor", "Recolor", { empty: "None", onChange: recolorCommit });
    recolor.setOptions([
      { value: "grayscale", label: "Grayscale" },
      { value: "duotone", label: "Duotone" },
    ]);
    const duoDark = textField("img-duo-dark", "Duotone dark color", { list: true, placeholder: "dark1", onCommit: recolorCommit });
    const duoLight = textField("img-duo-light", "Duotone light color", { list: true, placeholder: "accent1", onCommit: recolorCommit });
    duoDark.setList(COLOR_NAMES);
    duoLight.setList(COLOR_NAMES);
    const overlay = overlayFields("img-overlay", "Overlay", { onCommit: () => treat({ overlay: overlay.value() ?? null }, "Overlay changed.") });
    // An inset that differs per side has no single number to show; the field stays empty and the deck keeps it.
    const insetKept = () => {
      const { inset } = readImageTreatments(editor.presentation, dynamic.imagePath).placement ?? {};
      return inset !== null && typeof inset === "object" ? { inset } : {};
    };
    const placementCommit = () => {
      const edge = placeEdge.select.value;
      treat(
        { placement: edge === "" ? null : { edge, ...(placeSize.input.value === "" ? {} : { size: Number(placeSize.input.value) }), ...(placeInset.input.value === "" ? insetKept() : { inset: Number(placeInset.input.value) }) } },
        edge === "" ? "The image flows with the content again." : `The image bleeds to the ${edge} edge.`,
      );
    };
    const placeEdge = selectField("img-place-edge", "Bleed to an edge", {
      empty: "None",
      help: "Takes a band along that slide edge",
      onChange: placementCommit,
    });
    const placeSize = numberField("img-place-size", "Band size", { min: 0.1, max: 0.9, step: 0.05, onCommit: placementCommit });
    const placeInset = numberField("img-place-inset", "Inset", { min: 0, max: 200, step: 1, placeholder: "pixels", help: "Room around the picture inside its band", onCommit: placementCommit });
    const placement = h("fieldset", { class: "opf-dc-fieldset", "data-role": "img-placement" }, h("legend", {}, "Placement"), placeEdge.wrap, placeSize.wrap, placeInset.wrap);
    body.append(fit.wrap, focusX.wrap, focusY.wrap, shape.wrap, radius.wrap, aspect.wrap, opacity.wrap, borderColor.wrap, borderWidth.wrap, shadow.wrap, recolor.wrap, duoDark.wrap, duoLight.wrap, overlay.wrap, placement);
    dynamic.image = {
      details,
      load(path) {
        const current = readImageTreatments(deckNow(), path);
        fit.setOptions(fitOptions(current, readEffectiveImageFit(geometryFor(path), path)));
        fit.set(current.fit ?? "");
        focusX.set(current.focus ? String(current.focus.x) : "");
        focusY.set(current.focus ? String(current.focus.y) : "");
        shape.set(current.shape && current.shape !== "rectangle" ? current.shape : "");
        radius.set(current.adjust?.adj === undefined ? "" : String(current.adjust.adj));
        radius.wrap.hidden = current.shape !== "roundedRectangle";
        aspect.set(current.aspectRatio === undefined ? "" : String(current.aspectRatio));
        opacity.set(current.opacity === undefined ? "" : String(current.opacity));
        borderColor.set(typeof current.stroke?.color === "string" ? current.stroke.color : "");
        borderWidth.set(current.stroke?.width === undefined ? "" : String(current.stroke.width));
        const cast = imageShadowChoice(current.shadow);
        shadow.setOptions(cast.options);
        shadow.set(cast.value);
        const duotone = current.recolor && typeof current.recolor === "object";
        recolor.set(current.recolor === "grayscale" ? "grayscale" : duotone ? "duotone" : "");
        duoDark.set(duotone ? current.recolor.dark : "");
        duoLight.set(duotone ? current.recolor.light : "");
        for (const field of [duoDark, duoLight]) field.wrap.hidden = !(duotone || recolor.select.value === "duotone");
        overlay.set(current.overlay);
        placement.hidden = !current.placeable;
        placeEdge.setOptions(IMAGE_EDGES.map((edge) => ({ value: edge, label: titleCase(edge), disabled: current.usedEdges.includes(edge), title: current.usedEdges.includes(edge) ? "Another image bleeds to this edge" : undefined })));
        placeEdge.set(current.placement?.edge ?? "");
        placeSize.set(current.placement?.size === undefined ? "" : String(current.placement.size));
        placeInset.set(typeof current.placement?.inset === "number" ? String(current.placement.inset) : "");
        for (const control of [placeSize, placeInset]) control.wrap.hidden = !current.placement;
      },
    };
  }

  // --- catalog records (FA-23): reference findings and the explicit "Update from catalog" ---------------------------

  if (built.catalog) {
    const { body } = built.catalog;
    const findings = h("ul", { class: "opf-dc-warnings", "aria-label": "Catalog reference problems", "data-role": "reference-findings" });
    const updates = h("ul", { class: "opf-dc-summary", "aria-label": "Catalog updates", "data-role": "catalog-updates" });
    const review = { changes: [] };
    const check = button("Check for catalog updates", () => {
      try {
        const update = checkCatalogUpdates(deckNow(), catalogOptions());
        review.changes = update.changes;
        renderUpdates();
        say(update.changes.length ? `${update.changes.length} embedded record${update.changes.length === 1 ? " differs" : "s differ"} from the catalog. Choose what to update.` : "Every embedded record matches its catalog.");
      } catch (error) {
        complain(messageOf(error));
      }
    });
    const applyButton = button("Apply selected updates", () => {
      const refs = [...updates.querySelectorAll("input[type=checkbox]:checked")].map((input) => review.changes[Number(input.value)]).filter(Boolean).map(({ kind, reference }) => ({ kind, reference }));
      if (!refs.length) return complain("Choose at least one update to apply.");
      run(() => {
        const change = applyCatalogUpdate(editor, { ...catalogOptions(), refs });
        review.changes = [];
        renderUpdates();
        return change;
      }, (change) => `Updated ${change.changes?.length ?? 0} record${change.changes?.length === 1 ? "" : "s"} from the catalog.`);
    });
    const renderUpdates = () => {
      updates.replaceChildren(
        ...review.changes.map((change, index) => {
          const id = nextId("catalog-update");
          const fields = [...new Set([...Object.keys(change.embedded ?? {}), ...Object.keys(change.current ?? {})])].filter((key) => JSON.stringify(change.embedded?.[key]) !== JSON.stringify(change.current?.[key]));
          return h("li", {}, h("input", { type: "checkbox", id, value: String(index) }), h("label", { for: id }, `${change.kind} ${change.reference} (${change.source}): ${fields.length ? `changes ${fields.join(", ")}` : "changed"}`));
        }),
      );
      applyButton.hidden = review.changes.length === 0;
    };
    renderUpdates();
    check.title = "Compares embedded records with the catalog; nothing changes until you apply";
    body.append(findings, h("div", { class: "opf-dc-actions" }, check, applyButton), updates);
    syncs.push(() => {
      const list = referenceFindings(editor.validation);
      findings.replaceChildren(
        ...list.map((finding) => {
          const item = h("li", { "data-rule": finding.ruleId }, `${finding.path ? `${finding.path}: ` : ""}${finding.message}`);
          // A record the registered catalog does not publish belongs to the document: offer to move it to custom.
          const target = finding.ruleId === "opf/catalog-record-not-in-source" ? catalogRecordAt(finding.path) : undefined;
          if (target)
            item.append(
              " ",
              button(`Move ${target.id} to this document's own records`, () =>
                run(() => moveToCustom(editor, target, catalogOptions()), (change) => `Moved ${target.kind} ${target.id} to catalogs.custom${change.to.id === target.id ? "" : ` as ${change.to.id}`}; its references follow.`),
              ),
            );
          return item;
        }),
      );
      findings.hidden = list.length === 0;
    });
  }

  // --- table --------------------------------------------------------------------------------------

  if (built.table) {
    const { body, details } = built.table;
    const applyStyle = (change, done) => run(() => setTableStyle(editor, dynamic.tablePath, change), done);
    // OPF 0.40: the look of the whole table (`table.style`); the fields under it write the fills and borders of the cells.
    const look = selectField("table-look", "Table style", {
      empty: "Same as the deck",
      // Colors of its own the style has stay with the new look.
      onChange: (value) => run(() => setTableLook(editor, dynamic.tablePath, value === "" ? null : dynamic.tableColors ? { ...dynamic.tableColors, preset: value } : value), "Table style changed."),
    });
    look.setOptions([
      { value: "lines", label: "Lines under rows" },
      { value: "banded", label: "Shaded rows" },
      { value: "grid", label: "Grid" },
      { value: "plain", label: "Plain" },
    ]);
    const headerStyle = selectField("table-header", "Header row", {
      help: "Theme uses the primary color",
      onChange: (value) => applyStyle({ ...dynamic.tableStyle, header: value }, "Table header changed."),
    });
    headerStyle.setOptions([
      { value: "theme", label: "Theme (primary color)" },
      { value: "plain", label: "Plain" },
      { value: "accent", label: "Accent color" },
    ]);
    const banding = checkField("table-banding", "Banded rows", {
      onChange: (checked) => applyStyle({ ...dynamic.tableStyle, banding: checked }, checked ? "Banded rows on." : "Banded rows off."),
    });
    const borders = selectField("table-borders", "Borders", {
      onChange: (value) => applyStyle({ ...dynamic.tableStyle, borders: value }, "Table borders changed."),
    });
    borders.setOptions([
      { value: "theme", label: "Theme" },
      { value: "grid", label: "Grid" },
      { value: "horizontal", label: "Horizontal rules" },
      { value: "none", label: "None" },
    ]);
    const resetStyle = button("Reset table style", () => applyStyle("theme", "Table style reset to the theme."), { quiet: true });
    const cellLabel = h("p", { class: "opf-dc-cell-label", "data-role": "cell-summary" });
    const columns = numberField("span-columns", "Columns to merge", { min: 1, step: 1 });
    const rows = numberField("span-rows", "Rows to merge", { min: 1, step: 1 });
    const join = checkField("merge-join", "Keep merged text", { help: "Otherwise merging cells that hold text is refused" });
    const merge = button("Merge cells", () => {
      const cell = dynamic.cell;
      if (!cell) return;
      const colSpan = Number(columns.input.value || 1);
      const rowSpan = Number(rows.input.value || 1);
      run(() => mergeTableCells(editor, dynamic.tablePath, cell, { colSpan, rowSpan }, { join: join.input.checked }), `Merged ${colSpan} by ${rowSpan} cells.`);
    });
    const split = button("Split cell", () => run(() => splitTableCell(editor, dynamic.tablePath, dynamic.cell), "Cell split."));
    const fill = selectField("cell-fill", "Cell fill", { onChange: (value) => run(() => setTableCellStyle(editor, dynamic.tablePath, dynamic.cell, { fill: value === "" ? null : value }), "Cell fill changed.") });
    fill.setOptions(CELL_FILLS.map(([value, label]) => ({ value, label })));
    const align = selectField("cell-align", "Cell text alignment", { empty: "Default", onChange: (value) => run(() => setTableCellStyle(editor, dynamic.tablePath, dynamic.cell, { align: value === "" ? null : value }), "Cell alignment changed.") });
    align.setOptions(["start", "center", "end"].map((value) => ({ value, label: titleCase(value) })));
    // RR-93: `bold` is a cell style field, so a number cell stays bold without rich runs and keeps its number format and alignment. Unchecking removes the field.
    const bold = checkField("cell-bold", "Bold cell text", { onChange: (checked) => run(() => setTableCellStyle(editor, dynamic.tablePath, dynamic.cell, { bold: checked ? true : null }), checked ? "Cell text is bold." : "Cell text is no longer bold.") });
    const cellBox = h("div", { class: "opf-dc-cell" }, cellLabel, columns.wrap, rows.wrap, join.wrap, h("div", { class: "opf-dc-actions" }, merge, split), fill.wrap, align.wrap, bold.wrap);
    // FA-27: the table's text alternative, like a chart's. It belongs to the table, so a dataset-backed table has it too.
    const alt = textField("table-alt", "Alt text", {
      help: "Its point and key numbers. Enter applies.",
      placeholder: "What the table shows",
      onCommit: (value) => run(() => setTableAlt(editor, dynamic.tablePath, { alt: value }), "Table alt text changed."),
    });
    alt.input.setAttribute("aria-label", "Table alt text");
    const decorative = checkField("table-decorative", "Decorative (no alt text)", {
      onChange: (checked) => run(() => setTableAlt(editor, dynamic.tablePath, { decorative: checked }), checked ? "Table marked decorative." : "The table is no longer decorative."),
    });
    const styleControls = [headerStyle.wrap, banding.wrap, borders.wrap, resetStyle, cellBox];
    body.append(alt.wrap, decorative.wrap, look.wrap, ...styleControls);
    dynamic.table = { details, alt, decorative, styleControls, look, headerStyle, banding, borders, cellBox, cellLabel, columns, rows, merge, split, fill, align, bold, join };
  }

  // --- sync -----------------------------------------------------------------------------------------

  function syncSelection() {
    const selected = getSelected();
    const document_ = deckNow();
    // SH-06: a shape block is its own kind (it has no content to convert, though it carries text), and its section follows it.
    // An overlay shape or connector of the slide's `shapes` is no block: it has no arrange toolbar, and its own section places, stacks and deletes it.
    const overlay = selected ? readOverlay(document_, selected) : undefined;
    const shapePath = selected && !overlay ? shapeBlockPathForSelection(document_, selected) : undefined;
    const shaped = shapePath ? readShape(document_, shapePath) : undefined;
    const blockPath = overlay ? undefined : (shapePath ?? (selected ? blockPathForSelection(document_, selected) : undefined));
    const content = overlay ? undefined : shaped ? { path: shaped.path.split("."), explicit: shaped.explicit, owner: shaped.block, key: "shape", kind: "shape", content: shaped.block } : blockPath ? readBlockContent(document_, blockPath) : undefined;
    dynamic.blockPath = blockPath;
    // A selected group has no content of its own, but it can be arranged (grouped with the next block, ungrouped).
    const groupPath = !blockPath && selected && isGroupBlock(document_, selected) ? selected : undefined;
    const ui = dynamic.selection;
    if (ui) {
      ui.details.hidden = !content && !groupPath;
      const path = blockPath ?? groupPath;
      ui.pathChip.dataset.path = path ?? "";
      ui.pathChip.replaceChildren(h("code", {}, path ?? ""), iconNode(doc, "Copy", 14));
      ui.pathChip.setAttribute("aria-label", `Copy path ${path ?? ""}`);
      for (const field of [ui.convert, ui.replace]) field.wrap.hidden = !content || shaped !== undefined;
      ui.chartType.wrap.hidden = true;
      const metricTrend = content?.kind === "metric" ? readMetricTrend(document_, blockPath) : undefined;
      ui.trend.wrap.hidden = !metricTrend;
      if (metricTrend) ui.trend.set(metricTrend.trend ?? "");
      ui.metricData.sync(content?.kind === "metric" ? blockPath : undefined);
      ui.metricGauge.sync(content?.kind === "metric" ? blockPath : undefined);
      ui.iconPicker.refresh();
      if (content && !shaped) {
        const targets = blockConversionTargets(document_, blockPath);
        // Every type is listed; one this content cannot become is disabled, with the reason as its tooltip and accessible description.
        ui.convert.setOptions([
          { value: "", label: `${BLOCK_KIND_LABELS[content.kind] ?? content.kind} (current)` },
          ...targets.map((target) => ({
            value: target.kind,
            label: target.available ? `${target.label}${target.lossless ? "" : ` (loses ${target.loss.join(", ")})`}` : target.label,
            disabled: !target.available,
            title: target.available ? undefined : `${target.label}: ${shortReason(target.reason)}`,
          })),
        ]);
        ui.convert.set("");
        ui.convert.wrap.hidden = targets.length === 0;
        ui.replace.set("");
        const charts = content.kind === "chart" ? compatibleChartTypes(document_, { slideIndex: getSlide(), path: blockPath, ...catalogOptions() }) : [];
        ui.chartType.wrap.hidden = charts.length === 0;
        if (charts.length) {
          ui.chartType.setOptions(charts.map((entry) => ({ value: entry.id, label: entry.label })));
          ui.chartType.set(content.content?.type);
        }
      }
    }
    // FR-08: the embed's form fields follow the selected block (a slide's own root embed included).
    dynamic.embedPath = content?.key === "embed" ? blockPath : undefined;
    if (ui?.embed) {
      ui.embed.box.hidden = !dynamic.embedPath;
      if (dynamic.embedPath) {
        const current = readEmbed(document_, dynamic.embedPath);
        ui.embed.src.set(current.src ?? "");
        ui.embed.title.set(current.title ?? "");
        const preset = current.aspectRatio === undefined ? "" : EMBED_ASPECT_PRESETS.find((entry) => Math.abs(entry.value - current.aspectRatio) < 1e-9);
        ui.embed.ratio.set(current.aspectRatio === undefined || preset?.id === "16:9" ? "" : preset ? String(preset.value) : "custom");
        ui.embed.ratioNumber.set(current.aspectRatio === undefined ? "" : String(current.aspectRatio));
        ui.embed.preview.set(current.preview ?? "", "", dynamic.embedPath);
        ui.embed.preview.refreshAssets();
      }
    }
    const shapeUi = dynamic.shape;
    if (shapeUi) {
      shapeUi.details.hidden = !shaped && !overlay;
      if (shaped || overlay) shapeUi.controls.load(overlay ? overlay.path : shaped.path);
    }
    const imageUi = dynamic.image;
    if (imageUi) {
      // The slide's own image (a root `image`) is not an image block: it takes no framing fields.
      dynamic.imagePath = content?.key === "image" && blockPath.split(".").length > 2 ? blockPath : undefined;
      imageUi.details.hidden = !dynamic.imagePath;
      if (dynamic.imagePath) imageUi.load(dynamic.imagePath);
    }
    const tableUi = dynamic.table;
    if (tableUi) {
      const parsed = selected ? parseTableCellPath(selected) : undefined;
      const tablePath = parsed?.tablePath ?? (content?.key === "table" ? `${blockPath}.table` : undefined);
      dynamic.tablePath = tablePath;
      dynamic.cell = parsed?.cell;
      // A table that shows a shared dataset (RR-54) has no cell styles or merges: the style and merge controls are for inline tables.
      // Its alt text (FA-27) belongs to the table and not to the data, so the panel still opens for it.
      const tableValue = tablePath ? editor.get(tablePath) : undefined;
      const inline = Array.isArray(tableValue?.rows);
      tableUi.details.hidden = !tablePath || !(inline || isDatasetRef(tableValue?.data));
      if (tablePath && !tableUi.details.hidden) {
        const textAlternative = readTableAlt(tableValue);
        tableUi.alt.set(textAlternative.alt);
        tableUi.alt.input.disabled = textAlternative.decorative;
        tableUi.decorative.set(textAlternative.decorative);
        const lookValue = tableValue?.style;
        dynamic.tableColors = lookValue && typeof lookValue === "object" && (lookValue.header || lookValue.body) ? lookValue : undefined;
        tableUi.look.set(typeof lookValue === "string" ? lookValue : lookValue?.preset ?? "");
        for (const node of tableUi.styleControls) node.hidden = !inline;
      }
      if (tablePath && !tableUi.details.hidden && inline) {
        const table = tableValue;
        const style = readTableStyle(document_, tablePath);
        dynamic.tableStyle = style.preset === "custom" ? { header: "theme", banding: false, borders: "theme" } : { header: style.header, banding: style.banding, borders: style.borders };
        tableUi.headerStyle.set(style.header);
        tableUi.banding.set(style.banding === true);
        tableUi.borders.set(style.borders);
        tableUi.cellBox.hidden = !parsed;
        if (parsed) {
          let state;
          try {
            state = describeTableCell(table, parsed.cell);
          } catch {
            state = undefined;
          }
          if (state) {
            tableUi.cellLabel.textContent = `${state.section === "header" ? "Header" : `Row ${state.row + 1}`}, column ${state.column + 1}${state.merged ? ` · merged ${state.colSpan} by ${state.rowSpan}` : ""}`;
            // A refused merge keeps the spans the person typed so they can tick "Keep text" and try again.
            if (!restoring) {
              tableUi.columns.set(String(state.colSpan));
              tableUi.rows.set(String(state.rowSpan));
            }
            tableUi.rows.input.disabled = state.section === "header";
            tableUi.split.disabled = !state.anchor;
            const fillValue = typeof state.style.fill === "string" ? state.style.fill : "";
            tableUi.fill.set(CELL_FILLS.some(([value]) => value === fillValue) ? fillValue : fillValue ? "(custom)" : "");
            tableUi.align.set(state.style.align ?? "");
            tableUi.bold.set(state.style.bold === true);
          }
        }
      }
    }
    if (contentControls) {
      contentControls.sync({ blockPath, groupPath, content, selectedPath: selected, slideIndex: getSlide() });
      const slideContent = built["slide-content"];
      if (slideContent) slideContent.details.hidden = [...contentControls.slideNode.children].every((node) => node.hidden);
    }
  }

  function sync() {
    if (destroyed) return;
    if (scopeField) {
      scopeField.set(state.scope);
      const slideOption = scopeField.select.querySelector('option[value="slide"]');
      if (slideOption) slideOption.textContent = `This slide only (slide ${getSlide() + 1})`;
    }
    for (const update of syncs) update();
    syncSelection();
  }

  root.append(...sections.map((name) => built[name].details), statusEl, errorEl);
  container.append(root);
  const unsubscribe = editor.subscribe(() => {
    backgroundDirty = false;
    sync();
  });
  sync();

  return {
    element: root,
    /** Re-read the session, the current slide and the current selection. Call it when the host's slide or selection changes. */
    refresh: sync,
    /** The "Applies to" choice: "deck" or "slide". */
    get scope() {
      return state.scope;
    },
    setScope(scope) {
      state.scope = scope === "slide" ? "slide" : "deck";
      sync();
    },
    destroy() {
      destroyed = true;
      invalidateUpload();
      root.removeEventListener("input", invalidateUpload, true);
      root.removeEventListener("change", invalidateUpload, true);
      dynamic.selection?.iconPicker.destroy();
      dynamic.shape?.controls.destroy();
      unsubscribe();
      root.remove();
    },
  };
}
