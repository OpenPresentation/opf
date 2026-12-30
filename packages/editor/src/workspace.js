// CE-06: the embeddable editor. `createOpfEditor(element, options)` mounts the editor's components (the source pane, the canvas, the slide row,
// the presenter, the export menu, the sorter, the outline, Layout Studio, the Review and Design panels, Find and the autosave) over ONE editor
// session and the ONE fonts handle, wires them to each other, and hands back a small handle. It is the glue the playground and the sites wrote
// by hand, promoted: the font gate before every draw, one slide index, commit-before-navigate, the source verdict, the lifecycle of the fonts
// lease and of every listener, and the order in which the parts hear a change.
//
// A host picks a layout: `"full"` (a bar, the source, the slide, the slide row and a side panel are built for it), `"canvas"`, `"source"`,
// or `slots`, an object of its own elements, one per part, for a host that arranges the page itself. Each part is optional (`panels`).
// Nothing here fetches anything, stores anything on its own or talks to a service; the host supplies fonts, catalogs and storage.
import { resolveAssetStore } from "./asset-store.js";
import { opfPathToJsonPointer, OPFEditorError, createEditorSession, mergeCatalogs } from "./index.js";
import { fontGate, whenFontsReady } from "./font-gate.js";
import { createSourcePane } from "./source-pane.js";
import { createPersistence } from "./persistence.js";
import { createPersistenceUi } from "./persistence-ui.js";
import { ITEM_SLOTS, TOOLBAR_PRESETS, buildItemControls, buildToolbar, buildWorkspaceShell, viewLabel } from "./workspace-shell.js";
import { TOOLBAR_ITEMS, createToolbar, normalizeToolbarItems } from "./toolbar.js";
import { normalizeIcons } from "./icons.js";
import { deckNamePatch } from "./deck-title.js";
import { fontSubstitutionNotes, layoutOptionsFor } from "./workspace-measure.js";
import { SOURCE_CHECKS, copyText, downloadSourceFile, lf, reportSource } from "./workspace-source.js";
import { createThemeController } from "./workspace-theme.js";
import { retainedSlideIndex } from "./slide-retention.js";
import { createSourceMemory, updateJsonSource } from "./exact-source.js";
import { continuationOf, pageCount } from "./continuation.js";
import { withPictureSizes } from "./picture-sizes.js";
import { jsonEqual, toIdPointer } from "@openpresentation/opf/patch";
import { createDeckModels } from "./deck-models.js";
import { collaboratorName, createCollaboratorLayer, normalizeCollaborators, peopleBySlide, peopleInSource } from "./collaborators.js";
import { openOutside, slideIndexOf } from "./view-links.js";

export { THEME_TOKENS, createThemeController, normalizeTheme, normalizeThemeTokens } from "./workspace-theme.js";
// The script-aware measurement options for composing one slide: a host that calls `composeSlide` or `paginateSlide` on the session passes these (the playground does).
export { layoutOptionsFor } from "./workspace-measure.js";

// The slide and everything around it (the renderer, the canvas, the slide row, the presenter, Export, Review, Find, Design and the views) load
// on demand, in one chunk (`workspace-parts.js`): a host that mounts only the source pane never loads the renderer. Its factories are bound
// here once the chunk has arrived, before any part is mounted.
let toSvg, createCanvasEditor, createSlideNavigator, createThumbnailStrip, createThumbnailCache, createSlideManager, createOutlineView, createExportMenu;
let bindPresentShortcut, createPresentButton, createPresenter, createReviewPanel, createFindPanel, installFindShortcuts, createDesignControls;
let prepareDimensionSwitch, mergeSlides, splitSlideByBlocks, installCanvasVariableEditing, createLayoutStudio, buildStudioShell, createStudio;
let createDeckTitle, createExpandController, createExpandButton, createDesignMenu, createReviewPill, createHelpButton, createToolbarActions, listSwitchOptions;
let partsModule;
let partsLoaded = false;
function loadParts() {
  partsModule ??= import("./workspace-parts.js").then((parts) => {
    ({ toSvg, createCanvasEditor, createSlideNavigator, createThumbnailStrip, createThumbnailCache, createSlideManager, createOutlineView, createExportMenu } = parts);
    ({ bindPresentShortcut, createPresentButton, createPresenter, createReviewPanel, createFindPanel, installFindShortcuts, createDesignControls } = parts);
    ({ prepareDimensionSwitch, mergeSlides, splitSlideByBlocks, installCanvasVariableEditing, createLayoutStudio, buildStudioShell, createStudio } = parts);
    ({ createDeckTitle, createExpandController, createExpandButton, createDesignMenu, createReviewPill, createHelpButton, createToolbarActions, listSwitchOptions } = parts);
    partsLoaded = true;
  });
  // A chunk that failed to load is asked for again by the next editor.
  partsModule.catch(() => {
    partsModule = undefined;
  });
  return partsModule;
}
/**
 * Whether the parts to mount need the slide chunk: any part but the source pane, its autosave and the history buttons, that has an element to
 * mount in (the presenter mounts in the overlay).
 */
const SOURCE_ONLY_PARTS = new Set(["source", "persistence", "history"]);
const CHROME_PARTS = ["title", "counter", "expand", "designMenu", "reviewPill", "help", "actions"];
const needsSlideParts = (parts, slots) => CHROME_PARTS.some((name) => slots[name]) || Object.entries(parts).some(([name, on]) => on && !SOURCE_ONLY_PARTS.has(name) && (name === "present" || Boolean(slots[name])));

// A deck of more slides than this is prepared in steps while it opens, and drawn before its first review, which reads every slide.
const LONG_DECK = 60;
// From here on a deck's faces are worked out in steps before the parts ask for them; a shorter one is measured faster than it is stepped.
const PREPARED_DECK = 20;
// #1966, for edits made elsewhere, in milliseconds: the shown slide draws again after at least this long, and the rest of the editor catches up after this long.
const MIN_REDRAW = 50, CATCH_UP = 200;
const VIEWS = Object.freeze(["slide", "sorter", "outline", "layouts"]);
const MUTATORS = new Set(["set", "setGroupComposition", "setCatalog", "setCatalogs", "applyPatch", "replaceDocument", "restoreState", "undo", "redo", "setComposition", "paginateSlide", "transact", "assignIds", "setLock"]);
const STARTER = Object.freeze({ name: "Untitled presentation", slides: [{ id: "slide-1", title: "Untitled slide" }] });
const MESSAGES = Object.freeze({
  ready: "Ready to edit",
  loadingFonts: "Loading fonts…",
  views: {
    slide: "Slide view",
    sorter: "Slide sorter: drag slides, or use Alt and the arrow keys, to reorder",
    outline: "Outline: edit titles and text as an outline",
    layouts: "Layouts: build a layout from regions and splits, then save it to this presentation",
  },
});
const PART_NAMES = ["source", "navigator", "thumbnails", "history", "find", "present", "export", "review", "design", "layouts", "sorter", "outline", "slides", "persistence"];
const LAYOUT_PARTS = {
  full: { source: true, navigator: true, thumbnails: true, history: true, find: true, present: true, export: true, review: true, layouts: true, sorter: true, outline: true },
  canvas: { navigator: true, thumbnails: true, history: true },
  // CE-28: the slide alone, for a page that shows a deck (the homepage hero): its toolbar has the title, the history, the counter and Present.
  embed: { history: true, present: true },
  // CE-28 wave 2: a deck to look at: read-only, the slide and its counter, Present (Export when the toolbar lists it).
  viewer: { present: true },
  source: { source: true },
  // CE-20: the Studio and its Playground preset arrange the same parts; the Studio mounts its own Design panel.
  studio: { source: true, navigator: true, thumbnails: true, history: true, find: true, present: true, export: true, review: true, layouts: true, slides: true },
  playground: { source: true, navigator: true, thumbnails: true, history: true, find: true, present: true, export: true, review: true, layouts: true, slides: true },
};
const STUDIO_LAYOUTS = new Set(["studio", "playground"]);
const LAYOUTS = ["full", "canvas", "embed", "viewer", "source", "slots", "studio", "playground"];
// The layouts that live inside a page: their keys (arrows, F5, Ctrl/Cmd Z and S, "?") act only while the focus is inside the editor.
const SCOPED_LAYOUTS = new Set(["embed", "viewer"]);
// CE-28: the toolbar items a host can place in its own element (`slots.<item>`); `autosave`, `export` and `present` were slots already.
// The slots that hold only the toolbar or its items: given alone, the layout is still built.
const CHROME_SLOTS = new Set(["title", "history", "counter", "views", "expand", "designMenu", "reviewPill", "help", "actions", "toolbar"]);
// The slot that places an item in the host's own element: the item's name, but `designMenu` and `reviewPill` for `design` and `review`.
const itemSlot = (id) => ITEM_SLOTS[id]?.[0] ?? id;
const ITEM_SLOT_NAMES = new Set(["title", "history", "counter", "views", "expand", "autosave", "export", "present", "design", "review", "help", "actions"]);
// Reserved (accepted and left out): `zoom` is the Studio's own.
const RESERVED_ITEMS = new Set(["zoom"]);
// CE-29 styling hooks: the icon names of every part the editor mounts, for the one flat `icons` option (`close` is the help sheet's and the
// Design menu's both). Each part gets the names it has.
const PART_ICONS = Object.freeze({
  toolbar: ["more"],
  expand: ["expand", "collapse"],
  reviewPill: ["valid", "error", "warning", "info", "checking", "unavailable"],
  help: ["help", "close"],
  designMenu: ["trigger", "close", "check"],
  navigator: ["previous", "next"],
  strip: ["add"],
  present: ["present"],
});
const ICON_NAMES = [...new Set(Object.values(PART_ICONS).flat())];

/** The `toolbar` option as the list of items it asks for (the layout's preset when it is not given). */
function toolbarSpec(options, layout) {
  if (STUDIO_LAYOUTS.has(layout)) return [];
  const spec = options.toolbar === false ? [] : options.toolbar === undefined || options.toolbar === true ? (TOOLBAR_PRESETS[layout] ?? []) : options.toolbar;
  if (!Array.isArray(spec)) throw new TypeError("toolbar must be false or an array of toolbar items.");
  return normalizeToolbarItems(spec);
}

const isThenable = (value) => value !== null && typeof value === "object" && typeof value.then === "function";

/**
 * Normalize the `fonts` option: a fonts handle, a lease `{ fonts, release() }` (what a host's own acquire function returns), a promise of either, a
 * function that returns any of those, or `{ lease(), release(handle) }`. `use(resolved)` turns what arrived into the handle to draw with and the
 * function that gives it back.
 */
function fontsSource(spec) {
  const unwrap = (resolved, release) => {
    if (resolved && typeof resolved === "object" && resolved.fonts && typeof resolved.release === "function") return { fonts: resolved.fonts, release: () => resolved.release() };
    return { fonts: resolved, release: release ? () => release(resolved) : undefined };
  };
  if (spec === undefined || spec === null) return { value: undefined, use: (resolved) => unwrap(resolved) };
  if (typeof spec === "function") return { value: spec(), use: (resolved) => unwrap(resolved) };
  if (typeof spec === "object" && typeof spec.lease === "function") {
    const release = typeof spec.release === "function" ? (handle) => spec.release(handle) : undefined;
    return { value: spec.lease(), use: (resolved) => unwrap(resolved, release) };
  }
  return { value: spec, use: (resolved) => unwrap(resolved) };
}

/** The session with its writes refused while the editor is read-only; everything else is the session itself. */
function guardSession(session, isReadOnly) {
  return new Proxy(session, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (typeof value !== "function") return value;
      if (!MUTATORS.has(property)) return value.bind(target);
      return (...args) => {
        if (isReadOnly()) throw new OPFEditorError("read-only", "This editor is read-only.");
        return value.apply(target, args);
      };
    },
  });
}

function resolveParts(options, layout, slots, asked = []) {
  const panels = options.panels ?? {};
  const base = LAYOUT_PARTS[layout];
  const parts = {};
  for (const name of PART_NAMES) {
    if (name === "persistence") parts[name] = Boolean(options.persistence) && panels[name] !== false;
    else if (panels[name] !== undefined) parts[name] = Boolean(panels[name]);
    else parts[name] = base ? Boolean(base[name]) : Boolean(slots[name]);
  }
  // The slide is the editor; a source-only layout has none.
  parts.canvas = layout === "source" ? false : panels.canvas !== false;
  // CE-28 wave 2: an item the toolbar lists brings the part it shows: Export in the viewer, Present (CE-30: also where the host arranges the
  // parts with `slots`), and Review (run without its panel where the layout has none, so the pill has counts) wherever it is listed.
  const listed = (id) => asked.some((item) => item.id === id) || Boolean(slots[itemSlot(id)]);
  if (panels.export === undefined && listed("export")) parts.export = true;
  if (panels.present === undefined && listed("present")) parts.present = true;
  if (panels.review === undefined && listed("review") && !parts.review) {
    parts.review = true;
    // A layout without a Review panel gets none: the review runs headless for the pill.
    parts.reviewHeadless = true;
  }
  return parts;
}

/**
 * CE-28: the toolbar items this editor builds: the preset of the layout, or the `toolbar` option, without the items it has nothing for (Export
 * when there is no Export, the views with one view, a reserved name) and without the ones the host placed in its own element (`slots.<item>`).
 */
function resolveToolbar(options, layout, parts, views, given, items) {
  if (STUDIO_LAYOUTS.has(layout)) return [];
  const preset = options.toolbar === undefined || options.toolbar === true;
  const available = {
    // The Design quick menu stands in for the Design side panel: a preset leaves it out where that panel is on (the embed has none).
    design: !(preset && parts.design && layout !== "embed"),
    review: parts.review,
    help: true,
    actions: true,
    title: true,
    // A host that arranges the page itself and asks for the history in its toolbar gets it (there is no other slot to name it by).
    history: parts.history || (layout === "slots" && options.panels?.history !== false),
    counter: parts.canvas,
    views: views.length > 1,
    find: parts.find,
    autosave: parts.persistence,
    export: parts.export,
    present: parts.present,
    expand: true,
    more: true,
    spacer: true,
    "|": true,
  };
  // A host's own item (`{ id, priority }` with a name of its own) is always built: its slot is the host's to fill (`editor.toolbar.slot(id)`).
  const host = (id) => !Object.hasOwn(TOOLBAR_ITEMS, id);
  return items.filter((item) => !RESERVED_ITEMS.has(item.id) && (host(item.id) || available[item.id]) && !(ITEM_SLOT_NAMES.has(item.id) && given[itemSlot(item.id)]));
}

/**
 * Mount the editor in `element`. Returns the handle at once; the parts mount once a `fonts` promise has resolved and, for a layout that shows
 * slides, once the slide chunk has loaded (`mounted` is emitted then, and `ready` settles after the first update). A source-only editor whose
 * fonts are at hand mounts before this returns.
 * See `workspace.d.ts` for the options and the handle.
 */
export function createOpfEditor(element, options = {}) {
  if (!element || element.nodeType !== 1 || !element.ownerDocument) throw new TypeError("createOpfEditor needs a DOM element to mount in.");
  const doc = element.ownerDocument;
  const win = doc.defaultView;
  const listeners = new Map();
  const cleanups = [];
  let destroyed = false;
  let mounted = false;
  // The viewer is read-only unless the host says otherwise.
  let readOnly = Boolean(options.readOnly ?? options.layout === "viewer");
  let lastError;
  const densityFor = (setting) => (setting === "touch" || setting === "comfortable" ? setting : win?.matchMedia?.("(pointer: coarse)").matches ? "touch" : "comfortable");

  // ---- events -----------------------------------------------------------------------------------------------------------------
  function off(name, listener) {
    listeners.get(name)?.delete(listener);
  }
  function on(name, listener) {
    if (typeof listener !== "function") throw new TypeError("An editor listener must be a function.");
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(listener);
    return () => off(name, listener);
  }
  function emit(name, detail = {}) {
    // A copy or a download of the source (or a JSON, YAML or Markdown export) is the person's work kept somewhere: no longer dirty.
    if (name === "kept") recordBaseline();
    // The host's actions read state the editor does not change through the document: whether it is saved, expanded, the slide on show.
    // `ready` too: a host's `enabled: () => editor.dirty` reads its own `editor` variable, assigned only once `createOpfEditor` has returned.
    if (name === "dirty" || name === "expand" || name === "slide" || name === "ready") actionsPart?.refresh();
    for (const listener of [...(listeners.get(name) ?? [])]) {
      try {
        listener(detail);
      } catch (error) {
        if (name === "error") globalThis.console?.error?.(error);
        else report(error);
      }
    }
  }
  function report(error, detail = {}) {
    const value = error instanceof Error ? error : new Error(String(error));
    lastError = value;
    emit("error", { error: value, message: value.message, ...detail });
  }
  for (const [name, listener] of Object.entries(options.on ?? {})) on(name, listener);
  if (options.onChange) on("change", options.onChange);
  if (options.onSelection) on("selection", options.onSelection);
  if (options.onCursor) on("cursor", options.onCursor);
  if (options.onError) on("error", ({ error, ...detail }) => options.onError(error, detail));
  if (options.onReady) on("ready", options.onReady);

  // ---- the session ------------------------------------------------------------------------------------------------------------
  const startText = typeof options.document === "string" ? options.document : undefined;
  const session = options.session ?? createEditorSession(options.document ?? STARTER, { rejectInvalid: true, catalogs: options.catalogs, canEdit: options.canEdit });
  const ui = guardSession(session, () => readOnly);
  const hostCatalogs = options.catalogs;
  const catalogs = () => mergeCatalogs(session.catalogs, hostCatalogs);

  // ---- layout, parts and slots ------------------------------------------------------------------------------------------------
  const given = options.slots ?? {};
  // CE-28: slots for the toolbar's items only (mode B: the title in the host's own header) keep the built layout.
  const chromeOnly = Boolean(options.slots) && Object.keys(options.slots).every((name) => CHROME_SLOTS.has(name));
  const layout = options.slots && !STUDIO_LAYOUTS.has(options.layout) && !chromeOnly ? "slots" : (options.layout ?? "full");
  if (!LAYOUTS.includes(layout)) throw new RangeError('layout must be "full", "canvas", "embed", "viewer", "source", "studio" or "playground", or pass `slots`.');
  const studioLayout = STUDIO_LAYOUTS.has(layout);
  const asked = toolbarSpec(options, layout);
  const icons = normalizeIcons(options.icons, ICON_NAMES, "createOpfEditor icons");
  // The icons one part takes, or nothing (the part keeps its own) when the host gave none of its names.
  const iconsFor = (part) => {
    const picked = Object.fromEntries(PART_ICONS[part].filter((name) => name in icons).map((name) => [name, icons[name]]));
    return Object.keys(picked).length ? { icons: picked } : {};
  };
  const parts = resolveParts(options, layout, given, asked);
  const views = VIEWS.filter((view) => view === "slide" || parts[view]);
  const toolbarItems = resolveToolbar(options, layout, parts, views, given, asked);
  // CE-28: an embedded editor or a viewer keeps its keys (the arrows, F5, Ctrl/Cmd Z) to itself; the other layouts own the page.
  const scopedKeys = SCOPED_LAYOUTS.has(layout);
  // CE-28 wave 2: slide management on the thumbnail strip, in the layouts the editor arranges for editing (a host's own arrangement opts in).
  const slideActions = options.slideActions ?? (layout === "full" || layout === "embed");
  const keyTarget = scopedKeys ? element : doc;
  if (options.view !== undefined && !views.includes(options.view)) throw new RangeError(`view "${options.view}" is not available in this layout (${views.join(", ")}).`);
  if (options.persistence && parts.persistence && (typeof options.persistence !== "object" || typeof options.persistence.key !== "string" || !options.persistence.key)) {
    throw new TypeError("persistence needs a `key` that names the document.");
  }

  const root = doc.createElement("div");
  root.className = "opf-workspace opf-ui";
  // The editor owns the content of the element it builds a layout in. With `slots` the element is the host's own page (it holds the slots), so the
  // editor only adds one empty node for its overlays.
  if (layout === "slots") element.append(root);
  else element.replaceChildren(root);
  const themeController = createThemeController(element, options.theme);
  let slots = { ...given };
  let controls = {};
  let toolbar;
  let studioShell = null;
  let overlay = root;
  // CE-20: the Studio builds its own shell; a host's slots add parts to it (`topbarEnd`, `overlay`). Its code is in the slide chunk, so the Studio
  // shell is built once that has loaded, right before the parts mount.
  function buildStudio() {
    const built = buildStudioShell(root, { parts, layout, labels: options.labels, studio: options.studio, slots: given });
    const { topbarEnd: _placed, ...rest } = given;
    slots = { ...built.slots, ...rest };
    controls = built.controls;
    studioShell = built.shell;
    overlay = slots.overlay ?? root;
  }
  if (layout === "slots") root.setAttribute("data-opf-layout", "slots");
  else if (!studioLayout) {
    const built = buildWorkspaceShell(root, { parts, views, layout, labels: options.labels, toolbar: toolbarItems, createToolbar, density: densityFor(options.density), toolbarHost: given.toolbar, onError: (error) => report(error), onCollapse: (detail) => onToolbarCollapse(detail), ...iconsFor("toolbar") });
    slots = { ...built.slots, ...given };
    controls = built.controls;
    toolbar = built.toolbar;
  }
  // CE-28: a host that arranges the page itself and gives `slots.toolbar` gets the toolbar there.
  if (layout === "slots" && given.toolbar && toolbarItems.length) {
    const built = buildToolbar(given.toolbar, { items: toolbarItems, views, labels: options.labels, density: densityFor(options.density), createToolbar, onError: (error) => report(error), onCollapse: (detail) => onToolbarCollapse(detail), ...iconsFor("toolbar") });
    slots = { ...built.slots, ...given };
    Object.assign(controls, built.controls);
    toolbar = built.toolbar;
  }
  // Mode B: the history and the view switch in the host's own elements.
  if (!studioLayout) {
    if (given.history && parts.history) Object.assign(controls, buildItemControls("history", given.history, { labels: options.labels }));
    if (given.views && views.length > 1) Object.assign(controls, buildItemControls("views", given.views, { views, labels: options.labels }));
  }
  overlay = slots.overlay ?? root;
  // The slide chunk is loaded before the parts mount, unless only the source pane (with its autosave) is mounted. The Studio always needs it.
  const slideParts = studioLayout || needsSlideParts(parts, slots);

  // ---- state ------------------------------------------------------------------------------------------------------------------
  let fonts;
  let canvas;
  let pane;
  let slideNav;
  let counterNav;
  let deckTitle;
  let expandCtl;
  let expandButton;
  let deckName;
  let designMenu;
  let reviewPill;
  let helpButton;
  let actionsPart;
  let hostActions = Array.isArray(options.actions) ? [...options.actions] : [];
  let reviewCounts = null;
  let exportCollapsed = false;
  let strip;
  let slideManager;
  let sorter;
  let outline;
  let studio;
  let studioCtl;
  let fontsPending = false;
  let presenter;
  let presentButton;
  let exportMenu;
  let review;
  let find;
  let design;
  let persistence;
  let persistenceUi;
  let thumbnailCache;
  let unbindKeys;
  let checking;
  let slideIndex = Math.max(0, Number(options.slideIndex) || 0);
  let activeView = "slide";
  let selection = null;
  let slides = [];
  let authoredTemplate = false;
  let draftInvalid = false;
  let inSync = true;
  let reportedText = "";
  let drafting = false;
  let openedText;
  let sourceState = null;
  let lastSourceReport = null;
  let sourceCursor = null;
  let fontsFailure;
  let refreshToken = 0;
  let reviewResources = 0;
  let reviewSnapshot;
  let lastRefresh = Promise.resolve();
  let geometrySize = null;
  let statusText = "";
  let density = "comfortable";
  let exportMode = "menu";
  // The parts are bound once the slide chunk has arrived and the fonts are at hand; `partsReady` is true from then on. A call on the handle made
  // before that (a React host's effects run right after `createOpfEditor` returns) must neither reach a factory that is not bound yet nor be lost:
  // a setting is remembered in `requested` and read when the parts mount; a call that acts on a mounted part waits in `queued` and runs, in order,
  // once the editor is mounted (a later call with the same key replaces the earlier one).
  let partsReady = false;
  const requested = {};
  const queued = [];
  const waiting = () => !mounted && !destroyed;
  const queue = (key, task) => {
    const at = queued.findIndex((entry) => entry.key === key);
    if (at >= 0) queued.splice(at, 1);
    const entry = { key, task };
    queued.push(entry);
    return entry;
  };
  function flushQueued() {
    for (const { task } of queued.splice(0)) {
      if (destroyed) return;
      try {
        task();
      } catch (error) {
        report(error);
      }
    }
  }
  let frameSize = { width: 0, height: 0 };
  const draftMemory = createSourceMemory();
  // CE-30: `variables: { focusSource }` is "resolved" with the host's own code editor: a press on text without a field of its own focuses that.
  const variablesObject = options.variables !== null && typeof options.variables === "object" ? options.variables : undefined;
  const variablesMode = options.variables === "authored" ? "authored" : "resolved";
  if (variablesObject && variablesObject.focusSource !== undefined && typeof variablesObject.focusSource !== "function") throw new TypeError("variables.focusSource must be a function.");
  const fitMode = studioLayout ? false : options.fit === undefined ? (layout === "slots" ? false : "contain") : options.fit;

  const say = (message, { undoable = false } = {}) => {
    statusText = message;
    if (slots.status) slots.status.textContent = message;
    emit("status", { message, ...(undoable ? { undoable } : {}) });
  };
  const exportModeFor = (setting) => (setting === "sheet" || setting === "menu" ? setting : win?.matchMedia?.("(max-width: 900px)").matches ? "sheet" : "menu");

  // The deck's 3D models, read when the host opts in; the parts draw again once the files are there.
  const deckModels = typeof options.models === "function" && !options.renderOptions?.models
    ? createDeckModels({ load: options.models, resolver: options.modelResolver, baseUrl: options.baseUrl ?? doc?.baseURI, onChange: () => { if (destroyed || !mounted) return; thumbnailCache?.clear(); strip?.refresh({ clear: true }); refresh(undefined, { images: true }); } })
    : undefined;

  // The options a draw uses: the host's, the image hook, and the registered catalogs. `variables` follow the document in "resolved" mode.
  function renderOptions() {
    const out = { ...(options.renderOptions ?? {}), catalogs: catalogs() };
    if (options.imageResolver) out.imageResolver = options.imageResolver;
    if (deckModels) out.models = deckModels.models;
    if (variablesMode === "resolved") out.variables = authoredTemplate ? false : {};
    return withPictureSizes(out);
  }
  const layoutFor = (deck, index) => {
    const { pictureSizes } = renderOptions();
    return { ...layoutOptionsFor(fonts, deck, index, catalogs()), ...(pictureSizes ? { pictureSizes } : {}) };
  };

  // The one slide index on every part that shows it: the slide row's navigator, the toolbar's counter and the strip.
  function showIndex(index) {
    slideNav?.setSlide(index);
    counterNav?.setSlide(index);
    strip?.setSlide(index);
  }
  // ---- navigation and the refresh loop ----------------------------------------------------------------------------------------
  // ---- other people and agents in the deck -------------------------------------------------------------------------------------
  let collaborators = [], collaboratorLayer;
  /** Who is where belongs to the deck as it is now: drawn again after an edit, a new list and a redrawn slide. */
  function showCollaborators() {
    if (destroyed || (!collaborators.length && !collaboratorLayer)) return;
    const deck = session.snapshot().presentation, people = peopleBySlide(collaborators, deck);
    slideManager?.setPeople(people);
    sorter?.setPeople(people);
    pane?.setDecorations(peopleInSource(collaborators, deck).map(({ path, one }) => ({ path, part: "entry", line: true, kind: one.kind, color: one.color, label: collaboratorName(one) })), { group: "collaborators" });
    if (!collaboratorLayer && canvas) collaboratorLayer = createCollaboratorLayer(slots.canvas, { read: () => ({ document: session.snapshot().presentation, slideIndex }) });
    collaboratorLayer?.set(collaborators);
  }
  function setCollaborators(list) {
    collaborators = normalizeCollaborators(list, (color) => win.CSS?.supports?.("color", color) !== false);
    showCollaborators();
  }
  // Where this person is, for the host to send to the others: `presence` events, only when something changed.
  let ownPlace = "", ownPointer, placeTimer;
  function reportPlace() {
    placeTimer = undefined;
    if (destroyed || !mounted || !listeners.get("presence")?.size) return;
    const deck = session.snapshot().presentation, editing = canvas?.editingPath, field = doc.activeElement;
    const path = editing ?? (studioCtl ? studioCtl.selection.at(-1)?.path : selection?.path) ?? `slides.${slideIndex}`;
    let at;
    try { at = toIdPointer(deck, path.startsWith("/") ? path : opfPathToJsonPointer(path)); } catch { return; }
    if (!at.startsWith("/slides/")) return;
    const text = editing && slots.canvas?.contains(field) && Number.isInteger(field?.selectionStart) ? { start: field.selectionStart, end: field.selectionEnd } : undefined;
    const detail = Object.freeze({ at, ...(text ? { text: Object.freeze(text) } : {}), ...(ownPointer ? { pointer: ownPointer } : {}) }), key = JSON.stringify(detail);
    if (key === ownPlace) return;
    ownPlace = key;
    emit("presence", detail);
  }
  function placeChanged() {
    if (listeners.get("presence")?.size) placeTimer ??= setTimeout(reportPlace, 50);
  }
  function trackPlace() {
    const area = slots.canvas;
    const move = (event) => {
      if (event.pointerType === "touch" || !listeners.get("presence")?.size) return;
      const box = area.querySelector(".opf-canvas-preview > svg")?.getBoundingClientRect();
      const x = box?.width ? (event.clientX - box.left) / box.width : -1, y = box?.height ? (event.clientY - box.top) / box.height : -1;
      const round = (value) => Math.round(value * 1000) / 1000;
      ownPointer = event.type !== "pointerleave" && x >= 0 && x <= 1 && y >= 0 && y <= 1 ? Object.freeze({ x: round(x), y: round(y) }) : undefined;
      placeChanged();
    };
    // The Studio's own layer lies over the canvas, so the pointer is followed on what holds both.
    const over = area.parentElement ?? area;
    for (const type of ["pointermove", "pointerleave"]) over.addEventListener(type, move);
    doc.addEventListener("selectionchange", placeChanged);
    cleanups.push(() => {
      clearTimeout(placeTimer);
      for (const type of ["pointermove", "pointerleave"]) over.removeEventListener(type, move);
      doc.removeEventListener("selectionchange", placeChanged);
    });
    for (const name of ["selection", "slide", "commit", "cancel", "change", "ready"]) cleanups.push(on(name, placeChanged));
  }

  function renderViews(deck) {
    // Only the slide manager and active sorter consume this cache. A slots host
    // can have a canvas and lazy strip without either; the strip owns its cache.
    // The Studio's filmstrip draws the thumbnails it shows itself, as they scroll in.
    if (!studioLayout && (slideManager || (activeView === "sorter" && sorter))) thumbnailCache?.prepare(deck);
    slideManager?.render();
    if (activeView === "sorter") sorter?.render();
    if (activeView === "outline") outline?.render();
    showCollaborators();
  }
  // The detail of a `sync` event. Geometry and diagnostics compose the slide, so they are worked out only when a listener asks.
  function syncDetail(deck) {
    let geometry;
    let diagnostics;
    const compute = () => {
      geometry ??= session.composeSlide(slideIndex, layoutFor(deck, slideIndex));
      return geometry;
    };
    return {
      presentation: deck,
      slideIndex,
      count: deck.slides.length,
      get geometry() {
        return compute();
      },
      get diagnostics() {
        diagnostics ??= [...compute().diagnostics, ...fontSubstitutionNotes(fonts)];
        return diagnostics;
      },
    };
  }
  function sync(navigation) {
    fonts?.registry?.clearSubstitutions?.();
    // The frozen snapshot (one object per version): the session's `presentation` copies the whole deck on every read.
    const snapshot = session.snapshot();
    const deck = snapshot.presentation;
    slideIndex = Math.max(0, Math.min(slideIndex, deck.slides.length - 1));
    renderViews(deck);
    showIndex(slideIndex);
    fonts?.registry?.clearSubstitutions?.();
    if (canvas && canvas.slideIndex !== slideIndex) canvas.setSlide(slideIndex);
    emit("sync", syncDetail(deck));
    // Navigation changes the current-slide filter, not the document's findings. An already scheduled edit check
    // must remain pending; a refresh superseded during font loading must still schedule the new snapshot.
    if (navigation?.snapshot === snapshot && navigation.catalogs === session.catalogs && navigation.resources === reviewResources && reviewSnapshot === snapshot) review?.update();
    else {
      reviewSnapshot = snapshot;
      review?.schedule();
    }
    design?.refresh();
  }
  // The one "ensure fonts, then update" path: every document change and every slide change goes through whenFontsReady, so nothing outside
  // the canvas (which gates its own draws with the same handle) measures a document whose faces are still loading.
  function invalidateReview() {
    reviewResources++;
    reviewSnapshot = undefined;
    review?.invalidate();
  }
  // #1966: edits made elsewhere (people, many agents) can arrive faster than the editor draws one, and most are on slides nobody is looking
  // at. The document changes at once; the shown slide is drawn right away when the edit touched it, at most half of the time while they
  // keep coming; everything else (the slide list, the panels, the check) follows in one update for all that arrived, whose slides
  // are worked out in short steps first, so the page answers meanwhile.
  const incoming = { shown: undefined, rest: undefined, stale: false, drawnAt: -Infinity, cost: 0, running: 0, done: undefined, settle: undefined };
  function dropIncoming() {
    clearTimeout(incoming.shown);
    clearTimeout(incoming.rest);
    incoming.shown = incoming.rest = undefined;
    incoming.running += 1;
  }
  function drawShown() {
    clearTimeout(incoming.shown);
    incoming.shown = undefined;
    if (destroyed || !canvas) return;
    const start = performance.now();
    canvas.showSlide();
    incoming.drawnAt = performance.now();
    incoming.cost = incoming.drawnAt - start;
  }
  // Whether an edit can have changed how the shown slide looks: the slide itself, or anything that is not a slide.
  function touchesShown(before, after, patches) {
    const index = canvas?.slideIndex ?? slideIndex;
    return !patches || patches.some((patch) => !patch.path.startsWith("/slides/")) || !jsonEqual(before.slides?.[index], after.slides?.[index]);
  }
  function followIncoming(before, after, patches) {
    if (!mounted || destroyed) return;
    incoming.stale = true;
    review?.hold();
    if (canvas && incoming.shown === undefined && touchesShown(before, after, patches)) {
      const wait = incoming.drawnAt + Math.max(MIN_REDRAW, incoming.cost) - performance.now();
      if (wait <= 0) drawShown();
      else incoming.shown = setTimeout(drawShown, wait);
    }
    if (!incoming.done) lastRefresh = incoming.done = new Promise((resolve) => { incoming.settle = resolve; });
    if (incoming.rest === undefined) incoming.rest = setTimeout(catchUp, CATCH_UP);
  }
  // The slides that changed are worked out one after the other, with a pause as long as each took, so the page has half of the time for the
  // person and for the shown slide. Edits that arrive meanwhile are worked out too before the update, which then holds the page up shortly.
  function catchUp() {
    const run = ++incoming.running, gate = fonts ? fontGate(fonts) : undefined;
    let deck, preparation;
    const next = () => {
      if (destroyed || run !== incoming.running) return;
      const start = performance.now(), latest = session.snapshot().presentation;
      if (deck !== latest && !preparation) {
        deck = latest;
        try { preparation = gate?.prepare?.(deck, renderOptions()); } catch { /* the update reports it */ }
      }
      if (preparation?.step(() => performance.now() - start >= 16)) preparation = undefined;
      if (!preparation && deck === latest) refresh();
      else incoming.rest = setTimeout(next, Math.min(200, performance.now() - start));
    };
    next();
  }
  function refresh(navigation, { images = false } = {}) {
    if (!mounted || destroyed) return Promise.resolve();
    // Any full update covers the edits that wait for one.
    dropIncoming();
    const { settle } = incoming;
    incoming.done = incoming.settle = undefined;
    const updated = update(navigation, { images });
    if (settle) updated.then(settle, settle);
    return updated;
  }
  function update(navigation, { images = false } = {}) {
    const token = ++refreshToken;
    let loaded = false;
    deckModels?.update(session.snapshot().presentation);
    lastRefresh = whenFontsReady(fonts, session.snapshot().presentation, {
      renderOptions: renderOptions(),
      isCurrent: () => token === refreshToken && !destroyed,
      loading: () => {
        loaded = true;
        fontsPending = true;
        emit("fonts", { state: "loading" });
        say(MESSAGES.loadingFonts);
      },
      ready: () => {
        fontsFailure = undefined;
        fontsPending = false;
        if (loaded) {
          thumbnailCache?.clear();
          // The fonts handle also prepares lazy icons, shapes and diagram engines; all change derived review geometry.
          invalidateReview();
          emit("fonts", { state: "ready" });
          if (/Loading fonts/.test(statusText)) say(options.labels?.ready ?? MESSAGES.ready);
        }
        try {
          if ((images || incoming.stale) && !canvas?.editingPath) canvas?.render();
          incoming.stale = false;
          sync(navigation);
        } catch (error) {
          report(error);
        }
      },
      failed: (error) => {
        // Earlier verified resources may have committed before a later one failed; a different complete deck can have no pending load.
        invalidateReview();
        fontsFailure = error;
        emit("fonts", { state: "error", error });
        say(error.message);
        report(error);
      },
    });
    return lastRefresh;
  }
  function go(index) {
    if (!mounted || !canvas) {
      slideIndex = Math.max(0, index);
      return false;
    }
    try {
      if (canvas.setSlide(index)) {
        const changed = index !== slideIndex;
        slideIndex = index;
        showIndex(index);
        if (changed) emit("slide", { index, count: slides.length });
        refresh({ snapshot: session.snapshot(), catalogs: session.catalogs, resources: reviewResources });
        return true;
      }
    } catch (error) {
      report(error);
    }
    showIndex(canvas.slideIndex);
    return false;
  }
  function goTo(index, path) {
    if (waiting()) {
      go(index);
      queue("goTo", () => goTo(index, path));
      return true;
    }
    if (index !== slideIndex && !go(index)) return false;
    if (studioCtl) studioCtl.revealPath(path ?? `slides.${index}`);
    else if (path) canvas?.reveal(path);
    return true;
  }

  // ---- chrome that follows the source verdict, the history and read-only ------------------------------------------------------
  const slideFrame = () => (slots.slide ?? slots.canvas?.closest?.(".opf-ws-frame") ?? slots.canvas);
  function syncChrome() {
    exportMenu?.setDisabled(!inSync);
    presentButton?.setDisabled(!inSync || slides.length === 0);
    if (controls.undo) controls.undo.disabled = !inSync || readOnly || !session.canUndo;
    if (controls.redo) controls.redo.disabled = !inSync || readOnly || !session.canRedo;
    // The deck name is not renamed over text in the source pane that is not a valid deck (that would replace the person's draft).
    deckTitle?.setDisabled(!inSync);
    strip?.setReadOnly(readOnly || !inSync);
    designMenu?.setDisabled(!inSync);
    actionsPart?.setDisabled(!inSync);
    actionsPart?.refresh();
    // Text in the source pane that is not a valid deck: the slide shows the last valid one and is not editable until the text is fixed.
    const frame = slots.canvas && (slots.slide ?? slots.canvas);
    // The Studio keeps selection, zoom and Present while read-only (its commands say why they are off); only invalid text locks the slide.
    // A read-only slide is not inert (its links work: the canvas shows it read only); only text that is not a valid deck locks it.
    if (frame && (!inSync || (readOnly && !studioLayout && !canvas))) frame.setAttribute("inert", "");
    else frame?.removeAttribute("inert");
  }
  function applyFit() {
    if (!fitMode || !slots.canvas) return;
    const { width, height } = frameSize;
    if (geometrySize && width > 0 && height > 0) {
      const scale = Math.min(width / geometrySize.width, height / geometrySize.height);
      slots.canvas.style.width = `${geometrySize.width * scale}px`;
      slots.canvas.style.height = `${geometrySize.height * scale}px`;
      slots.canvas.style.visibility = "";
    } else {
      slots.canvas.style.width = "0px";
      slots.canvas.style.height = "0px";
      slots.canvas.style.visibility = "hidden";
    }
  }

  // ---- views ------------------------------------------------------------------------------------------------------------------
  function slideManagerOptions() {
    return {
      editor: ui,
      getSlideIndex: () => slideIndex,
      setSlideIndex: (index) => {
        go(index);
      },
      // The Studio's filmstrip draws only the thumbnails it shows (an IntersectionObserver fills the rest as they scroll in).
      renderThumbnail: studioLayout ? (deck, index) => thumbnailCache.peek(deck, index) ?? "" : (deck, index) => thumbnailCache.html(deck, index),
      renderLayoutPreview: (deck, index, choice) => {
        const candidate = prepareDimensionSwitch(deck, "layouts", choice.id, { slideIndex: index, catalogs: catalogs() }).presentation;
        return toSvg(candidate, index + 1, { ...renderOptions(), fonts, text: "system", trace: false });
      },
      onStatus: say,
      onError: (error) => report(error),
      autoRender: false,
      contentActions: { splitSlideByBlocks, mergeSlides },
      // LH-99: the pages the export continues an overfull slide on, measured as the thumbnails draw.
      pagesOf: (deck, index) => options.continuation === false ? 1 : pageCount(continuationOf(deck, { fonts, catalogs: renderOptions().catalogs, date: renderOptions().date, pictureSizes: renderOptions().pictureSizes }), index),
    };
  }
  function markView(view) {
    root.setAttribute("data-view", view);
    for (const [name, button] of Object.entries(controls.views ?? {})) button.setAttribute("aria-pressed", String(name === view));
  }
  function setView(view, { focus = false } = {}) {
    if (!views.includes(view)) return false;
    if (!mounted) {
      activeView = view;
      requested.view = view;
      return true;
    }
    if (view !== "slide" && canvas && !canvas.commit()) return false;
    const previous = activeView;
    activeView = view;
    if (view === "sorter" && !sorter && slots.sorter) sorter = createSlideManager(slots.sorter, { ...slideManagerOptions(), ...(studioLayout ? { openPanel: (element, onClose) => studioCtl.openSide(element, onClose) } : {}), variant: "sorter" });
    if (view === "outline" && !outline && slots.outline) {
      outline = createOutlineView(slots.outline, {
        editor: ui,
        getSlideIndex: () => slideIndex,
        onSelectSlide: (index) => {
          if (index !== slideIndex) go(index);
        },
        onStatus: say,
      });
    }
    if (view === "layouts" && !studio && slots.layouts) {
      studio = createLayoutStudio(slots.layouts, { session: ui, toSvg, fonts, renderOptions, getSlideIndex: () => slideIndex, onStatus: say, density, readOnly });
    }
    if (view === "layouts") studio?.refresh();
    const frame = slideFrame();
    if (frame) frame.hidden = view !== "slide";
    // `slots.sorterView` (and the like) name the element that is hidden when the view is not shown, when it is not the element the view mounts in.
    for (const name of ["sorter", "outline", "layouts"]) {
      const panel = slots[`${name}View`] ?? slots[name];
      if (panel) panel.hidden = view !== name;
    }
    markView(view);
    if (view === "sorter") {
      sorter?.render();
      if (focus) sorter?.focus(slideIndex);
    }
    if (view === "outline") {
      outline?.render();
      if (focus) outline?.focusSlide(slideIndex);
    }
    if (view === "slide" && canvas) canvas.setSlide(slideIndex);
    say(MESSAGES.views[view]);
    if (previous !== view) emit("view", { view, previous });
    return true;
  }
  function showPanel(name, focus = false) {
    if (!mounted) {
      // The tabs of the shell are known now, the Studio's when it mounts; the panel is shown after the default one.
      if (destroyed || (!studioLayout && !controls.tabs?.[name])) return false;
      queue("panel", () => showPanel(name, focus));
      return true;
    }
    return showPanelNow(name, focus);
  }
  function showPanelNow(name, focus = false) {
    if (studioCtl) return studioCtl.showTab(name, { focus });
    const tabs = controls.tabs;
    if (!tabs?.[name]) return false;
    for (const [tabName, tab] of Object.entries(tabs)) {
      const selected = tabName === name;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      const panel = doc.getElementById(tab.getAttribute("aria-controls"));
      if (panel) panel.hidden = !selected;
    }
    if (focus) tabs[name].focus();
    emit("panel", { panel: name });
    return true;
  }

  // ---- the parts --------------------------------------------------------------------------------------------------------------
  function mountSlideRow() {
    // The row is built from the slide chunk's factories: before they are bound (and after destroy) there is nothing to rebuild; the first
    // mount reads the density and the layout as they are by then.
    if (!partsReady || destroyed) return;
    unbindKeys?.();
    slideNav?.destroy();
    counterNav?.destroy();
    strip?.destroy();
    slideNav = undefined;
    counterNav = undefined;
    strip = undefined;
    // The Studio shows its filmstrip; the slide row is the Playground preset's, mounted only while that preset is on.
    if (studioLayout && (studioCtl?.layout ?? layout) !== "playground") return;
    if (parts.navigator && slots.navigator) {
      slideNav = createSlideNavigator(slots.navigator, {
        editor: ui,
        slideIndex,
        density,
        ...iconsFor("navigator"),
        ...(options.labels?.navigator ? { labels: { navigation: options.labels.navigator } } : {}),
        onChange: (index) => {
          go(index);
        },
      });
      unbindKeys = slideNav.bindKeys(keyTarget);
    }
    // CE-28: the toolbar's counter is a second navigator on the same slide index; it binds the arrow keys only when there is no slide row.
    if (parts.canvas && slots.counter) {
      counterNav = createSlideNavigator(slots.counter, {
        editor: ui,
        slideIndex,
        density,
        ...iconsFor("navigator"),
        ...(options.labels?.counter ? { labels: { navigation: options.labels.counter } } : {}),
        onChange: (index) => {
          go(index);
        },
      });
      if (!slideNav) unbindKeys = counterNav.bindKeys(keyTarget);
    }
    if (parts.thumbnails && slots.thumbnails) {
      strip = createThumbnailStrip(slots.thumbnails, {
        editor: ui,
        fonts,
        continuation: options.continuation !== false,
        slideIndex,
        density,
        ...iconsFor("strip"),
        ...(options.labels?.thumbnails || options.labels?.thumbnailStrip ? { labels: { ...options.labels.thumbnailStrip, ...(options.labels.thumbnails ? { navigation: options.labels.thumbnails } : {}) } } : {}),
        renderOptions: renderOptions(),
        onSelect: (index) => {
          if (index !== slideIndex) go(index);
        },
        onError: (error) => report(error instanceof Error ? error : new Error("Thumbnails unavailable")),
        // CE-28 wave 2: "+" and the thumbnail menu (duplicate, delete, hide, move), each one undoable change; "+" offers the deck's layouts.
        ...(slideActions
          ? {
              actions: true,
              readOnly: readOnly || !inSync,
              onStatus: say,
              ...(slideActions === "starters" ? {
                starters: true,
                onAdd(index) {
                  if (session.presentation.slides[index]?.title) canvas?.beginEdit(`slides.${index}.title`);
                },
              } : listSwitchOptions ? {
                layoutOptions: (presentation) => listSwitchOptions(presentation, "layouts", { catalogs: catalogs() }),
              } : {}),
            }
          : {}),
      });
    }
  }

  // Design, Find and Export open their one panel under the host's bar when it names one (`panelAnchor`), so the three open in the same place.
  const panelAnchor = options.panelAnchor ? { anchor: options.panelAnchor } : {};
  function exportOptions() {
    const configured = options.export ?? {};
    return {
      ...configured,
      getDeck: () => session.presentation,
      // An open canvas edit is committed, and text typed a moment ago is applied, before the document is read; slide exports of a
      // document that turns out not to be valid wait for the fix.
      beforeExport: (kind) => {
        if (canvas?.commit() === false) return false;
        pane?.getText();
        return !(kind === "slides" && draftInvalid);
      },
      fonts,
      catalogs,
      renderOptions: { ...(configured.renderOptions ?? options.renderOptions ?? {}), ...(options.imageResolver ? { imageResolver: options.imageResolver } : {}), ...(deckModels ? { models: deckModels.models } : {}) },
      onExport: (done) => {
        configured.onExport?.(done);
        emit("export", done);
        if (["json", "yaml", "markdown"].includes(done.format)) {
          persistence?.markSaved();
          emit("kept", { kind: "download" });
        }
      },
      onStatus: (value) => {
        configured.onStatus?.(value);
        if (value.state === "error") say(value.message);
      },
      handoffContainer: configured.handoffContainer ?? overlay,
      ...(studioLayout && !configured.handoffContainer ? { openPanel: (element, onClose) => studioCtl.openSide(element, onClose) } : {}),
      mode: exportMode,
      density,
      ...panelAnchor,
    };
  }

  function paneOptions() {
    const configured = options.source ?? {};
    const text = configured.text ?? startText;
    return {
      ...(configured.outline !== undefined ? { outline: configured.outline } : {}),
      ...(configured.applyDelay !== undefined ? { applyDelay: configured.applyDelay } : {}),
      ...(configured.cursorDelay !== undefined ? { cursorDelay: configured.cursorDelay } : {}),
      ...(configured.completions !== undefined ? { completions: configured.completions } : {}),
      ...(configured.catalogs !== undefined ? { catalogs: configured.catalogs } : {}),
      ...((requested.name ?? configured.name) !== undefined ? { name: requested.name ?? configured.name } : {}),
      ...(text !== undefined ? { source: text } : {}),
      editor: ui,
      format: configured.format ?? "json",
      density,
      label: configured.label ?? "OPF source",
      readOnly,
      worker: configured.worker ?? false,
      resolvePreview: configured.resolvePreview,
      onRename: (name) => {
        configured.onRename?.(name);
        emit("rename", { name });
      },
      // CE-17: the path under the caret of the source pane, as `cursor` events.
      onCursor: (detail) => {
        sourceCursor = Object.freeze(detail);
        emit("cursor", sourceCursor);
      },
      getFindings: ({ format, text: shown }) => {
        reportedText = shown;
        const made = reportSource(format, shown, { catalogs: catalogs(), checks: configured.checks ?? SOURCE_CHECKS });
        lastSourceReport = made;
        draftInvalid = !made.valid;
        inSync = made.status.kind === "valid";
        sourceState = { status: made.status, format, text: shown, findings: made.findings };
        syncChrome();
        review?.setSource(sourceProblems(made));
        emit("source", sourceState);
        updateDirty();
        return made.findings;
      },
      onCopy: async (file) => {
        await (configured.onCopy ?? ((value) => copyText(value.text)))(file);
        emit("kept", { kind: "copy" });
      },
      onDownload: async (file) => {
        // A file the person opened and has not touched is written with its own bytes (its line endings included; the code editor holds LF).
        const original = file.format === "json" && openedText !== undefined && file.text === lf(openedText) ? openedText : undefined;
        await (configured.onDownload ?? ((value) => downloadSourceFile(value, original)))(original === undefined ? file : { ...file, text: original });
        emit("kept", { kind: "download" });
      },
      onError: (error) => report(error),
    };
  }

  // The findings of source text that is not a valid deck, for the Review panel and the pill (null while it is one): the pane's own findings,
  // or its syntax message as one error. The review of the document cannot see that text, so it must not be the only verdict on show.
  function sourceProblems(made) {
    if (!made || made.valid) return null;
    if (made.status.kind === "syntax") return [{ severity: "error", message: made.status.message }];
    return made.findings;
  }

  // While the canvas holds an inline edit, the source shows the draft as it is typed, without touching the session.
  function showDraft(presentation) {
    if (!pane || pane.getFormat() !== "json") return;
    // Text typed in the source a moment ago is applied first, so its typing delay cannot fire while the draft is on show.
    if (!drafting) {
      pane.getText();
      drafting = true;
    }
    try {
      pane.editor.update(updateJsonSource(pane.editor.api.getValue(), presentation, draftMemory));
    } catch {
      /* the document stays as it was */
    }
  }

  // FR-03: a link followed in a slide that is read (or Ctrl or Cmd with a click in one that is edited). A `slide:<id>` link shows that slide, a hidden one
  // included (the way the presenter and PowerPoint jump), and the focus lands on the slide; an id no slide has does nothing. A web, mail or phone link goes to
  // `onOpenLink(href)` when the host gave it, else opens in a new tab with noopener and noreferrer; any other address is ignored.
  function followLink(link, event) {
    if (link.slide !== undefined) {
      const index = slideIndexOf(session.snapshot().presentation, link.slide);
      if (index < 0) return false;
      if (index !== slideIndex && !go(index)) return false;
      canvas?.focusSlide();
      emit("link", { slide: link.slide, index });
      return true;
    }
    openOutside(link.href, { openLink: options.onOpenLink ? (href) => options.onOpenLink(href, event) : undefined, win });
    emit("link", { href: link.href });
    return true;
  }

  function mountCanvas() {
    const configured = options.canvas ?? {};
    // Registered before the canvas, so it runs first: a source edit that reorders the slides keeps the slide the person was on (stable ids)
    // before the canvas draws the new document.
    cleanups.push(
      session.subscribe((event) => {
        const next = event.snapshot.presentation.slides ?? [];
        const before = slides;
        slides = next;
        // `slideRetention: "position"` keeps the position (the update clamps it to the deck) instead of following the slide's id.
        if (!canvas || event.type === "catalogs" || options.slideRetention === "position") return;
        const keep = retainedSlideIndex(before, next, canvas.slideIndex);
        // The canvas itself follows the text being typed when someone else moves its slide: showing the slide again would end the edit.
        if (event.meta?.origin === "remote" && canvas.typing) {
          if (keep !== slideIndex) emit("slide", { index: (slideIndex = keep), count: next.length });
          return;
        }
        if (keep !== canvas.slideIndex) {
          try {
            canvas.setSlide(keep);
          } catch {
            /* the canvas redraws its own slide */
          }
        }
      }),
    );
    canvas = createCanvasEditor(slots.canvas, {
      ...configured,
      readOnly: readOnly && !studioLayout,
      onLink: (link, event) => followLink(link, event),
      ...(studioLayout ? { textEntry: layout === "playground" ? "click" : "dblclick", targets: layout === "playground" ? "interactive" : "passive", escape: "commit", cropArea: slots.canvas.closest(".opf-studio-canvasarea") ?? undefined } : {}),
      editor: ui,
      fonts,
      deferRemote: () => true,
      continuation: options.continuation !== false,
      renderOptions: renderOptions(),
      slideIndex,
      ...(slots.properties ? { propertiesContainer: slots.properties } : {}),
      onFonts: (event) => {
        if (destroyed) return;
        if (event.state === "error") {
          fontsFailure = event.error;
          say(event.error.message);
        } else if (event.state === "loading") {
          fontsPending = true;
          say(MESSAGES.loadingFonts);
        }
        else if (fontsFailure) {
          fontsFailure = undefined;
          refresh();
        }
        if (event.state === "ready") fontsPending = false;
        emit("fonts", event);
        configured.onFonts?.(event);
      },
      onSelect: (value) => {
        selection = { path: value.path, value: value.value };
        actionsPart?.refresh();
        // The Studio emits its own selection (a list of nodes); the canvas's single selection is internal there.
        if (!studioLayout) emit("selection", { path: value.path, value: value.value, slideIndex, element: value.element });
        design?.refresh();
        configured.onSelect?.(value);
      },
      onDraft: (value) => {
        if (destroyed) return;
        showDraft(value.presentation);
        emit("draft", value);
        configured.onDraft?.(value);
      },
      onCommit: (value) => {
        emit("commit", value);
        configured.onCommit?.(value);
      },
      onCancel: (value) => {
        if (destroyed) return;
        drafting = false;
        pane?.refresh();
        emit("cancel", value);
        configured.onCancel?.(value);
      },
      onError: (error) => {
        if (!destroyed) report(error);
        configured.onError?.(error);
      },
      onRender: (event) => {
        if (destroyed) return;
        geometrySize = { width: event.geometry.width, height: event.geometry.height };
        applyFit();
        emit("geometry", geometrySize);
        if (event.slideIndex !== slideIndex) {
          // The canvas moved to another slide itself (its slide was removed, say): the rest of the parts follow it.
          slideIndex = event.slideIndex;
          showIndex(slideIndex);
          emit("slide", { index: slideIndex, count: slides.length });
          refresh({ snapshot: session.snapshot(), catalogs: session.catalogs, resources: reviewResources });
        }
        collaboratorLayer?.paint();
        emit("render", event);
        configured.onRender?.(event);
      },
    });
    // Without a choice of the host's, a filled-in text is typed in on the slide like any other; it shows its `{{blanks}}` meanwhile.
    if (variablesMode === "resolved" && options.variables !== undefined) {
      cleanups.push(
        installCanvasVariableEditing(slots.canvas, ui, canvas, {
          resolved: () => !authoredTemplate,
          focusSource: () => {
            if (!variablesObject?.focusSource) return pane?.editor?.api?.focus?.();
            try {
              variablesObject.focusSource();
            } catch (error) {
              report(error);
            }
          },
        }),
      );
    }
  }

  function mountPersistence() {
    const configured = options.persistence;
    persistenceUi = createPersistenceUi({
      banner: slots.banner,
      indicator: slots.autosave,
      restoreEarlier: () => persistence.restoreEarlier(),
      suffix: configured.suffix ?? "Save an OPF file to keep a copy.",
      fallback: configured.fallback ?? "Changes stay in this session.\nSave an OPF file to keep your work.",
    });
    const { suffix, fallback, ...rest } = configured;
    persistence = createPersistence(ui, {
      ...rest,
      onRestorePrompt: configured.onRestorePrompt ?? persistenceUi.prompt,
      onStatus: (value) => {
        persistenceUi.status(value);
        configured.onStatus?.(value);
        emit("persistence", value);
      },
      beforeFlush: () => canvas?.commit(),
    });
  }

  function mountFind() {
    const configured = typeof options.find === "object" ? options.find : {};
    find = createFindPanel(slots.find, {
      editor: ui,
      canvas: () => canvas,
      getSlideIndex: () => slideIndex,
      goToSlide: (index) => {
        if (index === slideIndex) return undefined;
        go(index);
        return lastRefresh;
      },
      getSelectionText: () => {
        const active = doc.activeElement;
        if (active && /^(TEXTAREA|INPUT)$/.test(active.tagName) && active.selectionStart !== active.selectionEnd && !slots.find.contains(active)) {
          return active.value.slice(active.selectionStart, active.selectionEnd);
        }
        return win?.getSelection?.().toString() || undefined;
      },
      onGoTo: configured.onGoTo,
      ...panelAnchor,
      onStatus: (message) => say(message),
      onClose() {
        controls.find?.setAttribute("aria-expanded", "false");
        slots.find.hidden = true;
      },
    });
    slots.find.hidden = true;
    const open = (openOptions) => {
      slots.find.hidden = false;
      controls.find?.setAttribute("aria-expanded", "true");
      find.open(openOptions);
    };
    find.openPanel = open;
    controls.find?.addEventListener("click", () => (find.isOpen ? find.close() : open({})));
    cleanups.push(
      installFindShortcuts({
        open,
        element: find.element,
        get isOpen() {
          return find.isOpen;
        },
      }),
    );
  }

  function mountReview() {
    const configured = typeof options.review === "object" ? options.review : {};
    const { hook, ...panelOptions } = configured;
    let reviewDeck;
    const reviewMeasurement = (index) => layoutFor(reviewDeck, index).fonts.textMeasurement;
    const checkedSnapshot = session.snapshot();
    review = createReviewPanel(slots.review, {
      ...panelOptions,
      editor: ui,
      getSlideIndex: () => slideIndex,
      // The layout checks measure text with the fonts the canvas draws with, script-aware per slide.
      getValidateOptions: (deck) => {
        reviewDeck = deck;
        return fonts?.textMeasurement ? { fonts: { textMeasurement: reviewMeasurement } } : {};
      },
      // The workspace re-checks after it has redrawn, so the faces are loaded and the checks measure what the canvas shows.
      autoRefresh: false,
      deferFirst: checkedSnapshot.presentation.slides.length > LONG_DECK,
      ...(hook ? { review: hook } : {}),
      onGoTo: ({ finding, target }) => {
        if (target.slide === null) emit("review-goto", { finding, target });
        else goTo(target.slide, target.path);
        say(finding.message);
      },
      onFocusField: ({ fix, target }) => emit("review-focus", { fix, target }),
      onStatus: say,
      onChange: (counts) => {
        const tab = controls.tabs?.review ?? studioShell?.tabs.review?.tab;
        if (tab) {
          const name = options.labels?.review ?? "Review";
          const found = !counts.unavailable && counts.total;
          tab.textContent = found ? `${name} (${counts.total})` : name;
          tab.setAttribute("aria-label", found ? `${name}, ${counts.total} finding${counts.total === 1 ? "" : "s"}` : name);
        }
        reviewCounts = counts;
        reviewPill?.update(counts);
        emit("review", counts);
      },
    });
    reviewSnapshot = checkedSnapshot;
    if (sourceState && sourceState.status.kind !== "valid") review.setSource(sourceProblems(lastSourceReport));
  }

  function present(from) {
    if (waiting() && parts.present) {
      queue("present", () => present(from));
      return true;
    }
    if (destroyed || !mounted || !presenter || presenter.isRunning() || !inSync || slides.length === 0) return false;
    // An open canvas edit is committed, and text typed a moment ago is applied, before the document is shown; a source that is not a valid deck waits.
    if (canvas?.commit() === false) return false;
    pane?.getText();
    if (draftInvalid) return false;
    void presenter.start(Number.isInteger(from) ? from : (canvas?.slideIndex ?? slideIndex));
    return true;
  }

  // The Studio gives a deck without ids its ids. That happens before anything is drawn or checked, so a long deck is measured once and not
  // again for its ids; the change is reported once the parts are mounted, when a host's listeners hear changes.
  let idsAdded;
  function addIds() {
    if (layout !== "studio" || options.studio?.assignIds === false || readOnly) return;
    const stop = session.subscribe((event) => { idsAdded = event; });
    try { session.assignIds({}, { source: "assign-ids", label: "Add ids" }); } catch { /* a deck that refuses ids keeps index keys */ } finally { stop(); }
  }
  // The faces of a long deck, worked out in short steps before the parts ask for them, so the page answers meanwhile; twice when the first
  // round loads faces, since the deck is then measured with them.
  async function prepareFonts(handle) {
    const gate = fontGate(handle);
    say(MESSAGES.loadingFonts);
    // A page that starts with one face knows no width of a deck in others, and measures every slide again once they are there. So a few
    // slides across the deck say first which faces it draws, and the round over all of them measures with those.
    const whole = session.snapshot().presentation, last = whole.slides.length - 1;
    for (const slide of new Set([0, 1, 2, (last + 1) >> 1, last])) {
      try { await gate.ensure(whole, { renderOptions: renderOptions(), slide }); } catch { break; /* the rounds below say what is missing */ }
      if (destroyed) return;
    }
    for (let round = 0; round < 2; round += 1) {
      const deck = session.snapshot().presentation, preparation = gate.prepare(deck, renderOptions());
      for (;;) {
        const until = performance.now() + 16;
        if (preparation.step(() => performance.now() >= until)) break;
        await new Promise((resolve) => setTimeout(resolve));
        if (destroyed) return;
      }
      if (!gate.pending(deck, renderOptions()).length) return;
      try { await gate.ensure(deck, { renderOptions: renderOptions() }); } catch { return; /* the canvas reports it */ }
      if (destroyed) return;
    }
  }

  function mountParts() {
    slides = session.presentation.slides ?? [];
    authoredTemplate = session.presentation.template === true;
    if (parts.canvas && slots.canvas) { mountCanvas(); trackPlace(); }
    if (slideParts) thumbnailCache = createThumbnailCache({ toSvg, getOptions: () => ({ ...renderOptions(), fonts, text: "system", trace: false }) });
    mountSlideRow();
    if (parts.slides && slots.slides) slideManager = createSlideManager(slots.slides, { ...slideManagerOptions(), ...(studioLayout ? { openPanel: (element, onClose) => studioCtl.openSide(element, onClose) } : {}), ...(slots.slideToolbar ? { toolbar: slots.slideToolbar } : {}) });
    if (parts.source && slots.source) {
      pane = createSourcePane(slots.source, paneOptions());
      checking = new MutationObserver(() => {
        if (!destroyed) emit("checking", { checking: pane.editor.api.getValue() !== reportedText });
      });
      checking.observe(pane.editor.view.dom, { subtree: true, childList: true, characterData: true });
    }
    if (parts.export && slots.export) exportMenu = createExportMenu(slots.export, exportOptions());
    if (parts.present) {
      presenter = createPresenter(overlay, {
        editor: ui,
        fonts,
        continuation: options.continuation !== false,
        // FR-08: the embedded pages shown live in the presenter, by address (default none).
        ...(typeof options.embeds === "function" ? { embeds: options.embeds } : {}),
        ...(typeof options.models === "function" ? { models: options.models } : {}),
        get renderOptions() {
          return renderOptions();
        },
        density,
        onExit: (index) => {
          if (!destroyed && index >= 0) go(index);
        },
      });
      if (slots.present) {
        presentButton = createPresentButton(slots.present, {
          variant: "quiet",
          onPresent: () => {
            present();
          },
          density,
          ...iconsFor("present"),
        });
      }
      cleanups.push(
        bindPresentShortcut(keyTarget, () => {
          present();
        }),
      );
    }
    if (parts.find && slots.find) mountFind();
    // CE-28 wave 2: a `review` item without a Review panel (the embed) runs the review in a hidden element, so the pill has its counts.
    if (parts.review && !slots.review && slots.reviewPill) {
      // The panel owns its container's attributes; the hidden wrapper keeps it out of sight.
      const hidden = doc.createElement("div");
      hidden.hidden = true;
      hidden.setAttribute("data-opf-headless", "review");
      slots.review = doc.createElement("div");
      slots.review.setAttribute("data-opf-slot", "review");
      hidden.append(slots.review);
      root.append(hidden);
    }
    if (parts.review && slots.review) mountReview();
    if (parts.design && slots.design) {
      const configured = typeof options.design === "object" ? options.design : {}, assetStore = resolveAssetStore(options);
      design = createDesignControls(slots.design, {
        ...configured,
        editor: ui,
        getSlideIndex: () => slideIndex,
        getSelectedPath: () => selection?.path,
        // LH-126: the image section reads the fit an `auto` fit resolved to from the slide as the canvas draws it (with the fonts).
        getGeometry: (index) => session.composeSlide(index, layoutFor(session.presentation, index)),
        catalogs: hostCatalogs,
        ...(assetStore.upload ? { onAddAsset: assetStore.upload } : {}),
        onSelectPath: (path) => {
          canvas?.reveal(path);
        },
        onStatus: say,
      });
    }
    if (parts.persistence) mountPersistence();
    mountChrome();
    mountControls();
    mountEnvironment();
    if (studioShell && canvas) mountStudio();
    // These come last, so a host hears a change after every part has. The refresh runs for every event, the catalogs' included.
    let seen = session.snapshot().presentation;
    const changed = (event) => {
      const before = seen;
      seen = event.snapshot.presentation;
      if (event.type !== "catalogs") drafting = false;
      const template = event.snapshot.presentation.template === true;
      if (template !== authoredTemplate) {
        authoredTemplate = template;
        if (variablesMode === "resolved") canvas?.setRenderOptions(renderOptions());
        mountSlideRow();
      }
      if (event.type !== "catalogs") {
        syncChrome();
        emit("change", { document: event.snapshot.presentation, canUndo: event.snapshot.canUndo, canRedo: event.snapshot.canRedo, event });
        // CE-28: the deck's name changed, from whatever changed it (the title, the source, undo, the host).
        const name = currentDeckName();
        if (name !== deckName) {
          const previous = deckName;
          deckName = name;
          emit("deckName", { name, previous });
        }
        updateDirty();
      }
      if (event.meta?.origin === "remote" && event.type !== "catalogs") followIncoming(before, seen, event.patches);
      else refresh();
    };
    cleanups.push(
      session.subscribe(changed),
      // An edit of a catalog's record forks it into this deck's own records; tell the person.
      session.subscribe((event) => {
        if (event.meta?.notice) setTimeout(() => !destroyed && say(event.meta.notice));
      }),
    );
    if (idsAdded) changed({ ...idsAdded, snapshot: session.snapshot() });
  }

  // CE-20: the Studio over the parts mounted above (src/studio.js).
  function mountStudio() {
    studioCtl = createStudio({
      root,
      element,
      shell: studioShell,
      slots,
      session,
      ui,
      canvas,
      options,
      layout,
      hostCatalogs,
      get pane() {
        return pane;
      },
      get find() {
        return find;
      },
      get exportMenu() {
        return exportMenu;
      },
      get slideManager() {
        return slideManager;
      },
      get thumbnailCache() {
        return thumbnailCache;
      },
      get persistence() {
        return persistence;
      },
      get handle() {
        return handle;
      },
      slideIndex: () => slideIndex,
      go: (index) => go(index),
      present: (from) => present(from),
      say,
      emit,
      report,
      on,
      setView: (view) => setView(view),
      readOnly: () => readOnly,
      inSync: () => inSync,
      fontsLoading: () => fontsPending,
      catalogs,
      layoutFor: (deck, index) => layoutFor(deck, index),
      setDocument: (document, openOptions) => setDocument(document, openOptions),
      openFind: (openOptions) => {
        if (!find) return false;
        find.openPanel(openOptions ?? {});
        return true;
      },
      getName: () => pane?.getName(),
      setName: (name) => pane?.setName(name),
      layoutStudio: () => studio,
      // CE-28 wave 2: the rows the Studio's shortcut sheet adds to its commands, the same the help item lists.
      extraShortcuts: () => chromeShortcuts(),
      mountSlideRow: () => mountSlideRow(),
    });
  }

  // ---- CE-28: the toolbar's parts --------------------------------------------------------------------------------------------------
  // What an open edit needs before the document changes from outside it: the canvas commits it, text typed in the source is applied.
  function commitPending() {
    if (canvas?.commit() === false) return false;
    pane?.getText();
    return true;
  }
  const chromeLabels = () => options.labels ?? {};
  function mountChrome() {
    deckName = currentDeckName();
    if (slots.title && createDeckTitle) {
      deckTitle = createDeckTitle(slots.title, {
        editor: ui,
        ...(chromeLabels().untitled ? { placeholder: chromeLabels().untitled } : {}),
        ...(chromeLabels().title ? { label: chromeLabels().title } : {}),
        labels: { ...(chromeLabels().titleSave ? { save: chromeLabels().titleSave } : {}), ...(chromeLabels().titleCancel ? { cancel: chromeLabels().titleCancel } : {}) },
        readOnly,
        density,
        beforeCommit: () => inSync && commitPending(),
        onError: (error) => report(error),
      });
    }
    // The editor fills the window (or, with `expand.fullscreen`, the screen): the mount element becomes a fixed overlay, in place.
    if (createExpandController && options.expand !== false) {
      const labels = { ...(chromeLabels().expand ? { expand: chromeLabels().expand } : {}), ...(chromeLabels().collapse ? { collapse: chromeLabels().collapse } : {}) };
      const configured = typeof options.expand === "object" && options.expand ? options.expand : {};
      const target = configured.target ?? element;
      // The host's own elements for the bar and its items that sit outside what expands stay usable over the overlay.
      const keep = ["toolbar", ...CHROME_SLOTS].map((name) => given[name]).filter((node, at, all) => node && all.indexOf(node) === at && !target.contains(node));
      expandCtl = createExpandController(target, {
        labels,
        onStatus: say,
        ...(keep.length ? { keep } : {}),
        ...(configured.fullscreen !== undefined ? { fullscreen: configured.fullscreen } : {}),
        onChange: ({ expanded }) => {
          if (destroyed) return;
          root.toggleAttribute("data-expanded", expanded);
          emit("expand", { expanded });
        },
      });
      if (slots.expand && createExpandButton) expandButton = createExpandButton(slots.expand, { controller: expandCtl, density, labels, ...iconsFor("expand") });
    }
    mountChromeParts();
    if (!toolbar) return;
    // What each item offers in the more menu once it has collapsed into it, read when the menu opens (so always the current state).
    const text = { undo: "Undo", redo: "Redo", find: "Find", ...chromeLabels() };
    const register = (name, part) => cleanups.push(toolbar.mount(name, part));
    register("history", {
      menuItems: () => [
        { id: "undo", label: text.undo, disabled: Boolean(controls.undo?.disabled), run: () => undo() },
        { id: "redo", label: text.redo, disabled: Boolean(controls.redo?.disabled), run: () => redo() },
      ],
    });
    register("find", { menuItems: () => (find ? [{ id: "find", label: `${text.find}…`, run: () => find.openPanel({}) }] : []) });
    register("views", { menuItems: () => views.map((view) => ({ id: `view:${view}`, label: viewLabel(view), pressed: activeView === view, run: () => setView(view, { focus: true }) })) });
    register("counter", {
      menuItems: () => [
        { id: "previous", label: "Previous slide", disabled: slideIndex <= 0, run: () => go(slideIndex - 1) },
        { id: "next", label: "Next slide", disabled: slideIndex >= slides.length - 1, run: () => go(slideIndex + 1) },
      ],
    });
    register("present", { menuItems: () => (presenter ? [{ id: "present", label: "Present", disabled: !inSync || slides.length === 0, run: () => present() }] : []) });
    // Export: one entry that opens the Export menu as its sheet (while Export is in ⋯ the menu is a sheet, so its progress and result stay on screen).
    register("export", { menuItems: () => (exportMenu ? [{ id: "export", label: text.exportItem ?? "Export…", run: () => openExportFromMore() }] : []) });
    if (deckTitle) register("title", deckTitle);
    if (expandButton) register("expand", expandButton);
    if (designMenu) register("design", designMenu);
    if (reviewPill) register("review", reviewPill);
    if (helpButton) register("help", helpButton);
    if (actionsPart) register("actions", actionsPart);
  }
  // The Export sheet opened from ⋯ gives the focus back to ⋯ when it closes (its own trigger is out of sight there), or, when ⋯ is gone (the
  // bar widened meanwhile), to the Export button back in the bar, else to the first control of the bar: never to the body.
  function openExportFromMore() {
    if (!exportMenu) return;
    const shown = (node) => Boolean(node?.isConnected && node.getClientRects().length && win.getComputedStyle(node).visibility !== "hidden");
    const back = () => {
      const more = toolbar?.element.querySelector(".opf-tb-more-button");
      const candidates = [more, exportMenu?.trigger, ...(toolbar ? toolbar.element.querySelectorAll("button, input") : [])];
      candidates.find((node) => shown(node) && !node.disabled)?.focus();
    };
    const watch = new win.MutationObserver(() => {
      if (exportMenu?.trigger.getAttribute("aria-expanded") === "true") return;
      watch.disconnect();
      if (destroyed) return;
      const active = doc.activeElement;
      if (!active || active === doc.body || !shown(active)) back();
    });
    watch.observe(exportMenu.trigger, { attributes: true, attributeFilter: ["aria-expanded"] });
    cleanups.push(() => watch.disconnect());
    exportMenu.open("first");
  }
  // While Export is collapsed into ⋯ its menu opens as the bottom sheet (fixed on screen); back in the bar it is the editor's mode again.
  function onToolbarCollapse({ collapsed }) {
    exportCollapsed = collapsed.includes("export");
    exportMenu?.setMode(exportCollapsed ? "sheet" : exportMode);
  }

  // CE-28 wave 2: the Design quick menu, the review pill, the help sheet and the host's actions.
  function mountChromeParts() {
    const labels = chromeLabels();
    const designPanel = () => Boolean(design || controls.tabs?.design || studioShell?.tabs?.design);
    if (slots.designMenu && createDesignMenu) {
      designMenu = createDesignMenu(slots.designMenu, {
        editor: ui,
        catalogs,
        getSlideIndex: () => slideIndex,
        density,
        readOnly,
        ...panelAnchor,
        ...iconsFor("designMenu"),
        ...(labels.designMenu ? { labels: labels.designMenu } : {}),
        // "More design options…": the workspace's Design panel when there is one, else the host's (`designMenu.onOpenPanel`), else no row.
        ...(designPanel()
          ? { onOpenPanel: () => showPanel("design", true) }
          : typeof options.designMenu?.onOpenPanel === "function"
            ? { onOpenPanel: () => options.designMenu.onOpenPanel() }
            : {}),
        onStatus: say,
      });
    }
    if (slots.reviewPill && createReviewPill) {
      reviewPill = createReviewPill(slots.reviewPill, {
        density,
        ...iconsFor("reviewPill"),
        ...(labels.reviewPill ? { labels: labels.reviewPill } : {}),
        // The Review panel when there is one; without it (the embed) the host hears `review-open` and shows the findings its own way.
        onOpen: () => {
          if (controls.tabs?.review || studioShell?.tabs?.review) showPanel("review", true);
          else emit("review-open", { counts: reviewCounts, findings: review?.findings ?? [] });
        },
      });
      reviewPill.update(reviewCounts);
    }
    if (slots.help && createHelpButton) {
      helpButton = createHelpButton(slots.help, {
        overlay,
        getShortcuts: () => shortcuts(),
        density,
        ...iconsFor("help"),
        ...(labels.help ? { labels: labels.help } : {}),
        // "?" opens it from anywhere in a page the editor owns; an embedded editor or a viewer only from inside it (the button still works).
        bindKey: !scopedKeys,
      });
    }
    if (slots.actions && createToolbarActions) {
      actionsPart = createToolbarActions(slots.actions, { actions: hostActions, density, ...(labels.actions ? { labels: labels.actions } : {}) });
      slots.actions.hidden = hostActions.length === 0;
      syncActionsPriority();
    }
  }

  // The shell's own controls: history, views, tabs.
  function mountControls() {
    controls.undo?.addEventListener("click", () => undo());
    controls.redo?.addEventListener("click", () => redo());
    for (const [name, button] of Object.entries(controls.views ?? {})) button.addEventListener("click", () => setView(name, { focus: true }));
    for (const [name, tab] of Object.entries(controls.tabs ?? {})) {
      tab.addEventListener("click", () => showPanelNow(name));
      tab.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const names = Object.keys(controls.tabs);
        const at = names.indexOf(name);
        const next = event.key === "Home" ? 0 : event.key === "End" ? names.length - 1 : (at + (event.key === "ArrowRight" ? 1 : -1) + names.length) % names.length;
        showPanelNow(names[next], true);
      });
    }
    if (controls.tabs) showPanelNow(options.panel && controls.tabs[options.panel] ? options.panel : Object.keys(controls.tabs)[0]);
    // CE-28 wave 2: Ctrl/Cmd+S inside the editor asks the host to save (`save`); the browser's own Save page is kept unless a host listens.
    if (options.shortcuts !== false && layout !== "viewer") {
      const onSave = (event) => {
        if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "s" || event.defaultPrevented) return;
        // As for Undo: the editor's own element, or the page's body (nothing focused) where the editor owns the page; embed and viewer stay scoped.
        if (!listeners.get("save")?.size) return;
        if (!element.contains(event.target) && (event.target !== doc.body || scopedKeys)) return;
        event.preventDefault();
        requestSave();
      };
      doc.addEventListener("keydown", onSave);
      cleanups.push(() => doc.removeEventListener("keydown", onSave));
    }
    // The viewer edits nothing, so it has no Undo keys.
    if (options.shortcuts !== false && layout !== "viewer") {
      // Ctrl/Cmd+Z and +Shift+Z undo and redo when nothing that edits text has focus (the code editor and the canvas's inputs keep their own).
      const onKey = (event) => {
        if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z" || event.defaultPrevented) return;
        if (event.target?.closest?.("input,textarea,select,[contenteditable],.cm-editor,dialog[open]")) return;
        if (!element.contains(event.target) && (event.target !== doc.body || scopedKeys)) return;
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      };
      doc.addEventListener("keydown", onKey);
      cleanups.push(() => doc.removeEventListener("keydown", onKey));
    }
  }

  // The slide fits its frame; the density and the export mode follow the device when they were left to "auto".
  function mountEnvironment() {
    if (fitMode && slots.canvas && typeof ResizeObserver === "function" && slots.canvas.parentElement) {
      const observer = new ResizeObserver(([entry]) => {
        const { width, height } = entry.contentRect;
        if (width !== frameSize.width || height !== frameSize.height) {
          frameSize = { width, height };
          applyFit();
        }
      });
      observer.observe(slots.canvas.parentElement);
      cleanups.push(() => observer.disconnect());
    }
    const follow = (setting, query, apply) => {
      if (setting !== undefined && setting !== "auto") return;
      const media = win?.matchMedia?.(query);
      if (!media?.addEventListener) return;
      const change = () => apply("auto");
      media.addEventListener("change", change);
      cleanups.push(() => media.removeEventListener("change", change));
    };
    follow("density" in requested ? requested.density : options.density, "(pointer: coarse)", setDensity);
    follow("exportMode" in requested ? requested.exportMode : options.exportMode, "(max-width: 900px)", setExportMode);
  }

  // ---- the handle -------------------------------------------------------------------------------------------------------------
  function undo() {
    if (!mounted || readOnly) return false;
    if (canvas?.commit() === false) return false;
    pane?.getText();
    try {
      session.undo();
      return true;
    } catch (error) {
      report(error);
      return false;
    }
  }
  function redo() {
    if (!mounted || readOnly) return false;
    if (canvas?.commit() === false) return false;
    pane?.getText();
    try {
      session.redo();
      return true;
    } catch (error) {
      report(error);
      return false;
    }
  }
  function applyReadOnly() {
    canvas?.setReadOnly(readOnly && !studioLayout);
    pane?.setReadOnly(readOnly);
    studio?.setReadOnly(readOnly);
    deckTitle?.setReadOnly(readOnly);
    designMenu?.setReadOnly(readOnly);
    root.toggleAttribute("data-readonly", readOnly);
    syncChrome();
    studioCtl?.refresh();
  }
  function setDensity(setting) {
    if (destroyed) return;
    // Before the parts mount the setting is kept; the mount reads it instead of the `density` option.
    if (!partsReady) {
      requested.density = setting;
      density = densityFor(setting);
      root.setAttribute("data-density", density);
      toolbar?.setDensity(density);
      return;
    }
    const next = densityFor(setting);
    if (next === density) return;
    density = next;
    root.setAttribute("data-density", density);
    pane?.setDensity(density);
    exportMenu?.setDensity(density);
    presentButton?.setDensity(density);
    studio?.setDensity(density);
    deckTitle?.setDensity(density);
    expandButton?.setDensity(density);
    designMenu?.setDensity(density);
    reviewPill?.setDensity(density);
    helpButton?.setDensity(density);
    actionsPart?.setDensity(density);
    toolbar?.setDensity(density);
    mountSlideRow();
  }
  function setExportMode(setting) {
    if (destroyed) return;
    if (!partsReady) requested.exportMode = setting;
    exportMode = exportModeFor(setting);
    exportMenu?.setMode(exportCollapsed ? "sheet" : exportMode);
  }
  function setDocument(document, openOptions = {}) {
    if (destroyed || !mounted) throw new OPFEditorError("not-ready", "The editor is not mounted yet. Await `ready` first.");
    const text = typeof openOptions.text === "string" ? lf(openOptions.text).replace(/^﻿/, "") : undefined;
    try {
      if (pane) {
        if (openOptions.format && pane.getFormat() !== openOptions.format && !pane.setFormat(openOptions.format)) throw new Error("The editor could not switch the source format.");
        // The pane shows the text as written (JSON, or a YAML or Markdown file with its comments and prose layout) and brings it back on Undo and Redo.
        pane.replaceDocument(document, {
          ...(text !== undefined ? { source: text } : {}),
          ...(openOptions.format ? { format: openOptions.format } : {}),
          ...(openOptions.name !== undefined ? { name: openOptions.name } : {}),
        });
        pane.getText();
        openedText = text !== undefined && pane.getFormat() === "json" ? openOptions.text : undefined;
      } else session.replaceDocument(document, { source: "load" });
      // A document the host loaded is not the person's work: it is not autosaved or warned about until it is edited.
      if (openOptions.rebase !== false) {
        persistence?.rebase();
        recordBaseline();
      }
      return true;
    } catch (error) {
      if (error?.code !== "invalid-opf-edit") throw error;
      // A document the session refuses is no document to open: show its text with its findings, as a draft the person can fix.
      if (pane && text !== undefined) pane.setSourceText(text, { ...(openOptions.format ? { format: openOptions.format } : {}), ...(openOptions.name !== undefined ? { name: openOptions.name } : {}) });
      return false;
    }
  }
  // Raw text in the source pane (a file as it was read, a draft that does not parse), without converting it: what the person would get by
  // pasting it over everything. True when the session now holds its document; false when it stays a draft with its problems.
  function setSourceText(text, openOptions = {}) {
    if (destroyed || !mounted) throw new OPFEditorError("not-ready", "The editor is not mounted yet. Await `ready` first.");
    if (!pane) throw new OPFEditorError("no-source-pane", "This editor has no source pane.");
    if (readOnly) throw new OPFEditorError("read-only", "This editor is read-only.");
    if (typeof text !== "string") throw new TypeError("setSourceText needs the source text as a string.");
    // An open canvas edit is committed first; the text then replaces it.
    if (canvas?.commit() === false) return false;
    drafting = false;
    openedText = undefined;
    const applied = pane.setSourceText(text, {
      ...(openOptions.format ? { format: openOptions.format } : {}),
      ...(openOptions.name !== undefined ? { name: openOptions.name } : {}),
    });
    // Text the host loaded is not the person's work: it is not autosaved or warned about until it is edited.
    if (applied && openOptions.rebase !== false) {
      persistence?.rebase();
      recordBaseline();
    }
    return applied;
  }

  // ---- CE-28: the deck name and the expanded editor ------------------------------------------------------------------------------
  function currentDeckName() {
    const name = session.snapshot().presentation?.name;
    return typeof name === "string" ? name : "";
  }
  // ---- CE-28 wave 2: unsaved changes, save, the host's actions and the shortcuts ----------------------------------------------------
  // The baseline is what was last loaded or saved: the document (as JSON) and the text of the source pane. Dirty is the document differing from
  // it, or the pane holding a draft that is not a valid deck (it never reaches the document) whose text differs from the baseline's.
  let baseline = null;
  let dirty = false;
  const documentKey = () => JSON.stringify(session.snapshot().presentation);
  const paneText = () => pane?.editor?.api?.getValue?.() ?? "";
  function recordBaseline() {
    if (!partsReady || destroyed) return;
    baseline = { document: documentKey(), text: paneText() };
    updateDirty();
  }
  function updateDirty() {
    if (!baseline || destroyed) return;
    const next = documentKey() !== baseline.document || Boolean(pane && !inSync && paneText() !== baseline.text);
    if (next === dirty) return;
    dirty = next;
    root.toggleAttribute("data-dirty", dirty);
    emit("dirty", { dirty });
  }
  function markSaved() {
    if (destroyed) return false;
    if (!mounted) return true;
    commitPending();
    recordBaseline();
    persistence?.markSaved();
    return true;
  }
  /** What a save writes: the document, and the source pane's text as it is (a draft too, so a host can keep it as text). */
  function saveDetail() {
    commitPending();
    const source = handle.readSource();
    return { document: session.snapshot().presentation, text: source.text, format: source.format, draft: Boolean(source.draft) };
  }
  function requestSave() {
    if (!mounted || destroyed) return false;
    emit("save", saveDetail());
    return true;
  }
  function setActions(list) {
    if (!Array.isArray(list)) throw new TypeError("setActions needs an array of actions.");
    hostActions = [...list];
    if (actionsPart) {
      actionsPart.setActions(hostActions);
      slots.actions.hidden = hostActions.length === 0;
      syncActionsPriority();
      toolbar?.update();
    }
  }
  // A primary action (Save) stays in the bar: while one is listed the item's priority is 90, above everything but the title and the counter
  // (85 < 90 < 95), unless the host gave the item a priority of its own in `toolbar`.
  const explicitActionsPriority = Array.isArray(options.toolbar) && options.toolbar.some((item) => item && typeof item === "object" && item.id === "actions" && item.priority !== undefined);
  function syncActionsPriority() {
    if (!toolbar || explicitActionsPriority) return;
    toolbar.setItem("actions", { priority: hostActions.some((action) => action?.primary) ? 90 : TOOLBAR_ITEMS.actions.priority });
  }
  /** The keyboard shortcuts this editor binds now, for the help sheet (and, in the Studio, beside its command registry). */
  function shortcuts() {
    const list = [];
    const add = (id, label, keys, group) => list.push({ id, label, keys, group });
    if (studioCtl) {
      // The Studio's registry: every command with a key, as its own sheet lists them; then what the registry does not hold.
      for (const entry of studioCtl.commands.list()) if (entry.keys.length) add(entry.id, entry.label, entry.keys, entry.group ?? "Studio");
    } else {
      if (parts.history && layout !== "viewer" && options.shortcuts !== false) {
        add("undo", "Undo", ["Mod-z"], "Edit");
        add("redo", "Redo", ["Shift-Mod-z"], "Edit");
      }
      if (find) {
        add("find", "Find", ["Mod-f"], "Edit");
        add("replace", "Find and replace", ["Mod-h"], "Edit");
      }
      if (slideNav || counterNav) {
        add("previous", "Previous slide", ["ArrowLeft"], "Slides");
        add("next", "Next slide", ["ArrowRight"], "Slides");
      }
      if (presenter) add("present", "Present from this slide", ["F5"], "Slides");
      if (helpButton && !scopedKeys) add("help", "Keyboard shortcuts", ["?"], "Window");
    }
    return [...list, ...chromeShortcuts()];
  }
  /** The shortcuts of the chrome itself (save, the title, expand): the help sheet lists them, and so does the Studio's own sheet. */
  function chromeShortcuts() {
    const list = [];
    const add = (id, label, keys, group) => list.push({ id, label, keys, group });
    if (listeners.get("save")?.size && layout !== "viewer" && options.shortcuts !== false) add("save", "Save", ["Mod-s"], "Edit");
    if (deckTitle && !readOnly) {
      add("title-commit", "Rename: save the name typed in the title", ["Enter"], "Presentation name");
      add("title-cancel", "Rename: cancel and put the name back", ["Escape"], "Presentation name");
    }
    if (expandCtl) add("expand-exit", "Leave the expanded editor", ["Escape"], "Window");
    return list;
  }

  function setDeckName(name) {
    if (destroyed) return false;
    if (typeof name !== "string") throw new TypeError("setDeckName needs the name as a string.");
    if (waiting()) {
      queue("deckName", () => setDeckName(name));
      return true;
    }
    // Not over text in the source pane that is not a valid deck (that would replace the draft), and an open canvas edit is committed first.
    if (readOnly || !inSync || !commitPending()) return false;
    const patch = deckNamePatch(session.snapshot().presentation?.name, name);
    if (!patch) return true;
    try {
      ui.applyPatch(patch, { source: "deck-name", rejectInvalid: true });
      return true;
    } catch (error) {
      report(error);
      return false;
    }
  }
  function expand(on = true) {
    if (destroyed || options.expand === false) return false;
    if (waiting()) {
      queue("expand", () => expand(on));
      return true;
    }
    return expandCtl ? expandCtl.expand(on) : false;
  }

  // The Studio's command registry is not there before mount: `register` keeps the command and adds it when the Studio mounts (the function it
  // returns removes it either way); `list` is empty and `run` finds nothing yet.
  const preMountCommands = {
    list: () => [],
    run: () => false,
    register(command) {
      if (!waiting() || !studioLayout) return () => {};
      let stop;
      let withdrawn = false;
      const entry = queue(Symbol("command"), () => {
        if (!withdrawn) stop = studioCtl?.commands.register(command);
      });
      return () => {
        withdrawn = true;
        const at = queued.indexOf(entry);
        if (at >= 0) queued.splice(at, 1);
        stop?.();
      };
    },
  };
  let fontsRef = { value: undefined };
  let releaseFonts;
  let readyPromise;
  const handle = {
    get element() {
      return element;
    },
    get root() {
      return root;
    },
    get ready() {
      return readyPromise;
    },
    get destroyed() {
      return destroyed;
    },
    get mounted() {
      return mounted;
    },
    /** The editor session: every part reads and writes it. The host may write to it directly, also while the editor is read-only. */
    get session() {
      return session;
    },
    get canvas() {
      return canvas;
    },
    get sourcePane() {
      return pane;
    },
    get presenter() {
      return presenter;
    },
    get exportMenu() {
      return exportMenu;
    },
    get review() {
      return review;
    },
    get find() {
      return find;
    },
    get design() {
      return design;
    },
    get persistence() {
      return persistence;
    },
    get slideManager() {
      return slideManager;
    },
    get layoutStudio() {
      return studio;
    },
    get fonts() {
      return fonts;
    },
    get slideIndex() {
      return slideIndex;
    },
    /** The selection: the canvas's `{ path, value }` (or null); in the Studio, the list `[{ key, path, idPath, kind }]`. */
    get selection() {
      return studioCtl ? studioCtl.selection : selection;
    },
    /** CE-20: the arrangement ("full", "canvas", "source", "slots", or the Studio's "studio" and "playground"). */
    get layout() {
      return studioCtl?.layout ?? layout;
    },
    /** CE-20: switch the Studio between "studio" and "playground" in place (same session, history, slide and selection). */
    setLayout(next) {
      if (studioCtl) return studioCtl.setLayout(next);
      // Before mount the switch is queued (true), as the Studio's own check of the name would refuse it later.
      if (!waiting() || !studioLayout) return false;
      if (next !== "studio" && next !== "playground") throw new RangeError('setLayout takes "studio" or "playground".');
      queue("layout", () => studioCtl?.setLayout(next));
      return true;
    },
    get zoom() {
      return studioCtl?.zoom ?? 1;
    },
    setZoom(value) {
      if (studioCtl) studioCtl.setZoom(value);
      else if (waiting() && studioLayout) queue("zoom", () => studioCtl?.setZoom(value));
    },
    fit(mode) {
      if (studioCtl) studioCtl.fit(mode);
      else if (waiting() && studioLayout) queue("zoom", () => studioCtl?.fit(mode));
    },
    openLayout(layoutId, openOptions = {}) {
      if (studioCtl) return studioCtl.openLayout(layoutId, openOptions);
      if (!waiting() || !studioLayout) return false;
      queue("openLayout", () => studioCtl?.openLayout(layoutId, openOptions));
      return true;
    },
    /** CE-20: the Studio's command registry (`list`, `run`, `register`); empty outside the Studio. Commands registered before mount are added when it mounts. */
    get commands() {
      return studioCtl?.commands ?? preMountCommands;
    },
    get view() {
      return activeView;
    },
    get views() {
      return [...views];
    },
    get readOnly() {
      return readOnly;
    },
    get inSync() {
      return inSync;
    },
    /** The latest verdict on the text of the source pane (what the last `source` event carried), or `null` before the first. */
    get sourceCursor() {
      return sourceCursor;
    },
    get sourceState() {
      return sourceState;
    },
    get lastError() {
      return lastError;
    },
    get slots() {
      return slots;
    },
    /** CE-28: the toolbar the editor built (undefined without one) and the deck title part. */
    get toolbar() {
      return toolbar;
    },
    get deckTitle() {
      return deckTitle;
    },
    /** CE-28 wave 2: the toolbar's other parts, once mounted (a host that runs its own Review feeds `reviewPill.update(counts)`). */
    get designMenu() {
      return designMenu;
    },
    get reviewPill() {
      return reviewPill;
    },
    get helpButton() {
      return helpButton;
    },
    get toolbarActions() {
      return actionsPart;
    },
    getDeckName: currentDeckName,
    /** CE-28 wave 2: whether the document (or a source draft) differs from what was last loaded or saved. */
    get dirty() {
      return dirty;
    },
    markSaved,
    save: requestSave,
    setActions,
    shortcuts,
    setDeckName,
    expand,
    get expanded() {
      return Boolean(expandCtl?.expanded);
    },
    getDocument() {
      return session.snapshot().presentation;
    },
    setDocument,
    setSourceText,
    setView,
    setSlide: go,
    goTo,
    select(path, selectOptions = {}) {
      if (waiting()) {
        queue("select", () => handle.select(path, selectOptions));
        return studioLayout ? true : null;
      }
      if (studioCtl) return studioCtl.selectTargets(path, selectOptions);
      return canvas?.reveal(path, { focus: Boolean(selectOptions.focus) }) ?? null;
    },
    showPanel,
    present,
    undo,
    redo,
    /** Run the update again now. Invalidate rendered pictures when the host changed its image resolver's results. */
    refresh({ images = false } = {}) {
      if (images) {
        thumbnailCache?.clear();
        strip?.refresh({ clear: true });
        invalidateReview();
      }
      return refresh(undefined, { images });
    },
    /** Resolves when the latest update has finished (fonts loaded, parts redrawn). */
    whenIdle() {
      return lastRefresh;
    },
    setCollaborators,
    commit() {
      return canvas?.commit() !== false;
    },
    focus(target) {
      if (waiting()) {
        queue("focus", () => handle.focus(target));
        return true;
      }
      if ((target ?? (pane ? "source" : "canvas")) === "source") {
        pane?.editor?.api?.focus?.();
        return Boolean(pane);
      }
      const node = slots.canvas?.querySelector?.("[data-canvas-target], [role='button']");
      node?.focus();
      return Boolean(node);
    },
    openFind(openOptions) {
      if (waiting() && parts.find) {
        queue("find", () => handle.openFind(openOptions));
        return true;
      }
      if (!find) return false;
      find.openPanel(openOptions ?? {});
      return true;
    },
    readSource() {
      if (!pane) return { text: JSON.stringify(session.presentation, null, 2), format: "json", draft: false };
      // While the canvas holds an inline edit the pane shows that draft; reading it must not commit it to the document.
      if (canvas?.editingPath != null) return { text: pane.editor.api.getValue(), format: pane.getFormat(), draft: true };
      const text = pane.getText();
      return { text, format: pane.getFormat(), draft: draftInvalid };
    },
    setName(name) {
      if (waiting()) requested.name = name;
      pane?.setName(name);
    },
    getName() {
      if (pane) return pane.getName();
      return waiting() ? (requested.name ?? options.source?.name) : undefined;
    },
    setReadOnly(value) {
      const changed = readOnly !== Boolean(value);
      readOnly = Boolean(value);
      if (mounted) applyReadOnly();
      if (changed) emit("readOnly", { readOnly });
    },
    setTheme(theme) {
      return themeController.update(theme);
    },
    setDensity,
    setExportMode,
    status: say,
    on,
    off,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      deckModels?.dispose();
      mounted = false;
      refreshToken++;
      dropIncoming();
      incoming.settle?.();
      emit("destroy", {});
      for (const stop of cleanups.splice(0).reverse()) {
        try {
          stop();
        } catch {
          /* already gone */
        }
      }
      collaboratorLayer?.destroy();
      studioCtl?.destroy();
      expandButton?.destroy();
      expandCtl?.destroy();
      deckTitle?.destroy();
      designMenu?.destroy();
      reviewPill?.destroy();
      helpButton?.destroy();
      actionsPart?.destroy();
      counterNav?.destroy();
      toolbar?.destroy();
      unbindKeys?.();
      checking?.disconnect();
      persistence?.destroy();
      persistenceUi?.destroy();
      find?.destroy();
      review?.destroy();
      design?.destroy();
      studio?.destroy();
      outline?.destroy();
      sorter?.destroy();
      slideManager?.destroy();
      presentButton?.destroy();
      presenter?.destroy();
      exportMenu?.destroy();
      strip?.destroy();
      slideNav?.destroy();
      pane?.destroy();
      canvas?.destroy();
      themeController.destroy();
      root.remove();
      releaseFonts?.();
      listeners.clear();
    },
  };

  // ---- start ------------------------------------------------------------------------------------------------------------------
  function mount(resolved) {
    if (studioLayout && !studioShell) buildStudio();
    fonts = resolved;
    // A density, an export mode or a view the host chose before the parts mounted wins over the option.
    density = densityFor("density" in requested ? requested.density : options.density);
    exportMode = exportModeFor("exportMode" in requested ? requested.exportMode : options.exportMode);
    root.setAttribute("data-density", density);
    partsReady = true;
    mountParts();
    mounted = true;
    if (readOnly) applyReadOnly();
    say(options.labels?.ready ?? MESSAGES.ready);
    const wantedView = "view" in requested ? requested.view : options.view;
    activeView = "slide";
    if (wantedView && wantedView !== "slide") setView(wantedView);
    else markView("slide");
    syncChrome();
    // The document as it was opened is the baseline of `dirty`; calls queued before mount (a rename) are changes after it.
    recordBaseline();
    if (options.guardUnload) mountUnloadGuard();
    flushQueued();
    // The bar's parts are in their slots now: fit the row at once rather than on the next frame.
    toolbar?.update();
  }
  // CE-28 wave 2 (promoted from openpresentation.org's source unload guard): the browser asks before the page closes while there is unsaved work.
  // `guardUnload: true` asks while `dirty`; a function decides itself (a host with state of its own), given the editor.
  function mountUnloadGuard() {
    if (!win?.addEventListener) return;
    const decide = typeof options.guardUnload === "function" ? () => Boolean(options.guardUnload(handle)) : () => dirty;
    const onBeforeUnload = (event) => {
      if (destroyed) return;
      // Text typed a moment ago is applied first, so its verdict counts.
      pane?.getText();
      updateDirty();
      let warn = false;
      try {
        warn = decide();
      } catch (error) {
        report(error);
      }
      if (!warn) return;
      event.preventDefault();
      event.returnValue = "";
    };
    win.addEventListener("beforeunload", onBeforeUnload);
    cleanups.push(() => win.removeEventListener("beforeunload", onBeforeUnload));
  }
  readyPromise = new Promise((resolve, reject) => {
    const start = (arrived) => {
      const lease = fontsRef.use(arrived);
      if (destroyed) {
        lease.release?.();
        resolve(handle);
        return;
      }
      releaseFonts = lease.release;
      addIds();
      if (lease.fonts?.prepare && (session.snapshot().presentation.slides?.length ?? 0) > PREPARED_DECK) {
        prepareFonts(lease.fonts).then(() => {
          if (destroyed) resolve(handle);
          else mountWith(lease.fonts);
        }).catch(fail);
      } else mountWith(lease.fonts);
    };
    const mountWith = (arrived) => {
      mount(arrived);
      emit("mounted", { editor: handle });
      // The first update runs a tick later, so a host that listens after `createOpfEditor` returns hears it. Ready once it is done: the document has
      // been checked against the fonts it needs.
      Promise.resolve()
        .then(() => refresh())
        .then(() => {
          if (!destroyed) emit("ready", { editor: handle });
          resolve(handle);
        })
        .catch(reject);
    };
    const fail = (error) => {
      report(error);
      if (!destroyed) say(error.message);
      reject(error);
    };
    try {
      fontsRef = fontsSource(options.fonts);
      const chunk = slideParts && !partsLoaded ? loadParts() : null;
      if (isThenable(fontsRef.value) || chunk) {
        if (isThenable(fontsRef.value)) say(MESSAGES.loadingFonts);
        Promise.all([fontsRef.value, chunk]).then(([resolved]) => {
          try {
            start(resolved);
          } catch (error) {
            fail(error);
          }
        }, (error) => {
          // The slide chunk did not load: fonts that did arrive are given back.
          Promise.resolve(fontsRef.value).then((resolved) => fontsRef.use(resolved).release?.(), () => {});
          fail(error);
        });
      } else start(fontsRef.value);
    } catch (error) {
      fail(error);
    }
  });
  // A host that never awaits `ready` must not get an unhandled rejection for a failure it can read from `error`.
  readyPromise.catch(() => {});
  return handle;
}
