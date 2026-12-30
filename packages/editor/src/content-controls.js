// Content controls (RR-26): the DOM controls for the content actions, mounted by `createDesignControls` in its
// "Selected content" and "Slide structure" sections. The structural actions of a block are one row of icon buttons
// (each named, with a tooltip); the others are native buttons or selects with a short label. An action runs a dry run
// through the same prepare function it uses, so before it is applied its tooltip names what it would not carry over,
// and when it does not apply it is shown disabled (aria-disabled, so it stays focusable) with the reason as its tooltip
// and accessible description. Each commits one undoable change through the session. Nothing here owns document state:
// `sync` re-reads the session after every change, Undo and Redo included.
import { BLOCK_SIZE_KEY, cellBlocks } from "@openpresentation/opf/composition";
import { BLOCK_KIND_LABELS, blockConversionTargets, convertBlock, metricGroupForSelection } from "./block-convert.js";
import { isSessionSnapshot } from "./session-snapshots.js";
import {
  listItemIndexForSelection,
  moveImageToContent,
  moveImageToDesign,
  placeBlocksInRegions,
  prepareBlocksToRegions,
  prepareGroupBlocks,
  prepareImageToContent,
  prepareImageToDesign,
  prepareListShift,
  prepareRegionsToBlocks,
  prepareUngroupBlock,
  regionsAsBlocks,
  groupBlocks,
  shiftListItems,
  ungroupBlock,
  readMetricData,
  setMetricData,
  setQuoteLook,
} from "./content-actions.js";
import { getSurface, regionSurfacePath, setSurface, SURFACE_PRESETS } from "./design-options.js";
import { ICONS } from "./studio-kit/dom.js";

/** Region layouts offered for a slide with this many blocks (each block gets its own region, none overlap). */
export const REGION_LAYOUTS = Object.freeze({
  2: [
    { id: "left-right", label: "Side by side", regions: ["start", "end"] },
    { id: "top-bottom", label: "Stacked", regions: ["top", "bottom"] },
  ],
  3: [
    { id: "three-columns", label: "Three columns", regions: ["start", "center", "end"] },
    { id: "top-two-columns", label: "One on top, two below", regions: ["top", "bottom:start", "bottom:end"] },
    { id: "left-two-rows", label: "One on the left, two on the right", regions: ["start", "top:end", "bottom:end"] },
  ],
  4: [{ id: "grid", label: "Two by two", regions: ["top:start", "top:end", "bottom:start", "bottom:end"] }],
});

/**
 * Where an image block can go in the slide's design (OPF 0.15): its background (a full-bleed photo behind the content) or its
 * watermark. Bleeding an image to one edge beside the content is not a move: it is the block's `placement` (image-options.js).
 */
export const IMAGE_DESTINATIONS = Object.freeze([
  { value: "background", label: "Slide background, full slide behind the content", target: "background", options: {} },
  { value: "watermark", label: "Watermark", target: "watermark", options: {} },
]);

// OPF 0.35: the cells a slide's blocks name (`region` on a slide without a layout), or none.
const METRIC_COLORS = [{ value: "positive", label: "Good (positive)" }, { value: "negative", label: "Bad (negative)" }, { value: "highlight", label: "Highlight" }, { value: "text", label: "Text" }];
const cellsOfSlide = (slide) => cellBlocks(slide)?.map((entry) => entry.cell) ?? [];
const DESIGN_IMAGE_LABELS = { background: "background image", watermark: "watermark" };
// The keys beside `image` (FA-22) that do not stop a block being "a block that holds only an image".
const IMAGE_BLOCK_FIELDS = new Set(["id", "extensions", "type", BLOCK_SIZE_KEY]);
const messageOf = (error) => error?.issues?.[0]?.message ?? error?.message ?? String(error);
const lossText = (prepared) => (prepared.loss?.length ? `Not carried over: ${prepared.loss.join(", ")}.` : "");
const SVG = "http://www.w3.org/2000/svg";

/** An inline Lucide icon (aria-hidden) from the studio kit's set. */
export function iconNode(doc, name, size = 16) {
  const svg = doc.createElementNS(SVG, "svg");
  for (const [key, value] of Object.entries({ viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false", class: "opf-dc-icon" })) svg.setAttribute(key, String(value));
  svg.innerHTML = ICONS[name] ?? "";
  return svg;
}

/** The first sentence of a refusal, for a tooltip: "The first line is longer than 24 characters." */
export function shortReason(reason) {
  if (!reason) return "";
  const first = String(reason).split(/(?<=[.!?])\s/)[0];
  return first.replace(/, which [^.]*\./, ".");
}

/**
 * Show a button as available or not. A disabled action keeps its focus (aria-disabled) so the reason in its tooltip is reachable from the
 * keyboard; the tooltip is the label (with its shortcut) when it is available, and the label and the reason when it is not.
 */
export function setActionState(button, { label, enabled, reason, shortcut, loss }) {
  if (enabled) button.removeAttribute("aria-disabled");
  else button.setAttribute("aria-disabled", "true");
  const tip = enabled ? `${label}${shortcut ? ` (${shortcut})` : ""}${loss ? `. ${loss}` : ""}` : `${label}: ${shortReason(reason) || "not available here."}`;
  button.title = tip;
}

/**
 * Build the content controls. `ctx` supplies the panel's helpers: `editor`, `doc`, `h` (element builder), `selectField`,
 * `run(action, done)` (commit, report, restore on failure), `nextId`, `getSlide()`, `reselect(path)` and, optionally,
 * `blockActions` (`{ before, after }`: host actions for the arrange toolbar, each `{ role, label, icon, state(), run() }`).
 * Returns the nodes to place and `sync(state)`, where `state` is `{ blockPath, groupPath, content, selectedPath, slideIndex }`
 * (`groupPath` is a selected group, which has no content of its own).
 */
export function createContentControls(ctx) {
  const { editor, h, selectField, checkField, run, nextId, getSlide, reselect } = ctx;
  const updaters = [];
  const ctxState = { current: {} };
  // DD-46: what the controls only read comes from the session's snapshot (one frozen object per version of the document);
  // `editor.presentation` copies the whole deck on every read, and a sync reads it several times. An editor without snapshots is read
  // as before.
  const deck = () => editor.snapshot?.().presentation ?? editor.presentation;

  /**
   * A button for one content action: an icon button in a toolbar when `icon` is given, otherwise a text button. Before it is pressed its
   * tooltip names what the change would not carry over; it is disabled, with the reason as its tooltip, when it does not apply.
   */
  function action(label, { prepare, apply, done, selectAfter, role, icon }) {
    const button = icon
      ? h("button", { type: "button", class: "opf-dc-tool", "aria-label": label, "data-role": role }, iconNode(ctx.doc, icon))
      : h("button", { type: "button", class: "secondary", "data-role": role }, label);
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-disabled") === "true") return;
      run(
        () => {
          const change = apply();
          if (selectAfter) reselect(selectAfter(change));
          return change;
        },
        (change) => `${typeof done === "function" ? done(change) : done}${lossText(change) ? ` ${lossText(change)}` : ""}`,
      );
    });
    const wrap = icon ? button : h("div", { class: "opf-dc-action" }, button);
    let current = {};
    const update = (state) => {
      current = state;
      let prepared;
      try {
        prepared = prepare(state);
      } catch (error) {
        setActionState(button, { label, enabled: false, reason: messageOf(error) });
        return;
      }
      setActionState(button, { label, enabled: prepared.changed, reason: prepared.reason, loss: prepared.changed ? lossText(prepared) : "" });
    };
    return { wrap, button, update, state: () => current };
  }

  /** A host action in the toolbar (the Studio's move, duplicate and delete): `{ role, label, icon, state() → { enabled, reason, shortcut }, run() }`. */
  function hostAction(entry) {
    const button = h("button", { type: "button", class: "opf-dc-tool", "aria-label": entry.label, "data-role": entry.role }, iconNode(ctx.doc, entry.icon));
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-disabled") === "true") return;
      entry.run();
    });
    return { wrap: button, update: () => setActionState(button, { label: entry.label, ...entry.state() }) };
  }

  // --- list levels ---------------------------------------------------------------------------------

  const listTools = h("div", { class: "opf-dc-toolbar", role: "group", "aria-label": "List level" });
  const list = h("div", { class: "opf-dc-row", "data-role": "list-levels" }, h("span", { class: "opf-dc-row-label", "aria-hidden": "true" }, "List level"), listTools);
  {
    const index = (state) => listItemIndexForSelection(state.selectedPath, state.blockPath);
    const prepare = (delta) => (state) => {
      const item = index(state);
      if (item === undefined) return { changed: false, loss: [], reason: "Select a list item to change its level." };
      return prepareListShift(editor.presentation, state.blockPath, [item], delta, { validate: false });
    };
    const apply = (delta) => () => {
      const state = ctxState.current;
      return shiftListItems(editor, state.blockPath, [index(state)], delta);
    };
    const outdent = action("Outdent item", { role: "outdent", icon: "IndentDecrease", prepare: prepare(-1), apply: apply(-1), done: "Item moved out." });
    const indent = action("Indent item", { role: "indent", icon: "IndentIncrease", prepare: prepare(1), apply: apply(1), done: "Item moved in." });
    listTools.append(outdent.wrap, indent.wrap);
    updaters.push((state) => {
      list.hidden = state.content?.kind !== "list";
      if (!list.hidden) {
        indent.update(state);
        outdent.update(state);
      }
    });
  }

  // --- a group of metrics --------------------------------------------------------------------------

  const metrics = selectField("metric-group", "Group of metrics", {
    empty: "Convert to…",
    onChange: (value) => {
      if (!value) return;
      const path = ctxState.current.metricGroupPath;
      run(
        () => convertBlock(editor, path, value),
        (change) => `Converted the group to ${BLOCK_KIND_LABELS[value]?.toLowerCase() ?? value}.${lossText(change) ? ` ${lossText(change)}` : ""}`,
      );
      reselect(path);
    },
  });
  updaters.push((state) => {
    metrics.wrap.hidden = !state.metricGroupPath;
    if (!state.metricGroupPath) return;
    const targets = blockConversionTargets(editor.presentation, state.metricGroupPath);
    metrics.setOptions(
      targets.map((target) => ({
        value: target.kind,
        label: target.available ? `${target.label}${target.lossless ? "" : ` (loses ${target.loss.join(", ")})`}` : target.label,
        disabled: !target.available,
        title: target.available ? undefined : shortReason(target.reason),
      })),
    );
    metrics.set("");
  });

  // --- text alignment of the selected block (FR-17) ---------------------------------------------------

  // `align` on a text, quote or metric block, or on a group (the default for its blocks). Empty removes it, so the block follows its
  // group and the design. A list keeps its bullets at the start edge and a shape has its own control (shape-controls.js).
  const ALIGN_LABELS = { start: "Start", center: "Center", end: "End" };
  const alignable = (path) => {
    const block = path ? editor.get(path) : undefined;
    if (!block || typeof block !== "object" || Array.isArray(block)) return false;
    return Array.isArray(block.blocks) || block.quote !== undefined || block.metric !== undefined || (block.text !== undefined && block.shape === undefined);
  };
  const alignPath = (state) => [state.blockPath, state.groupPath].find(alignable);
  const blockAlign = selectField("block-align", "Text alignment", {
    empty: "Inherit (group or design)",
    onChange: (value) => {
      const path = ctxState.current.alignPath;
      if (!path) return;
      const pointer = `/${path.split(".").join("/")}/align`;
      if (value === "") {
        if (editor.get(`${path}.align`) === undefined) return;
        run(() => editor.applyPatch([{ op: "remove", path: pointer }], { source: "block-align" }), "Text alignment removed.");
      } else run(() => editor.set(`${path}.align`, value), "Text alignment changed.");
    },
  });
  blockAlign.setOptions(Object.entries(ALIGN_LABELS).map(([value, label]) => ({ value, label })));
  updaters.push((state) => {
    blockAlign.wrap.hidden = !state.alignPath;
    if (state.alignPath) blockAlign.set(editor.get(`${state.alignPath}.align`) ?? "");
  });

  // --- how the selected quote or metric is drawn (OPF 0.40) ---------------------------------------------

  const quoteMarks = selectField("quote-marks", "Quotation marks", {
    empty: "In the text (default)",
    help: "Around the words, one large mark over them, or none",
    onChange: (value) => run(() => setQuoteLook(editor, ctxState.current.blockPath, { marks: value || null }), "Quotation marks changed."),
  });
  quoteMarks.setOptions([{ value: "large", label: "One large mark" }, { value: "none", label: "None" }]);
  const quoteOrder = checkField("quote-order", "Name first", {
    help: "The logo, name and role over the quote instead of under it",
    onChange: (on) => run(() => setQuoteLook(editor, ctxState.current.blockPath, { order: on ? "credit-first" : null }), on ? "The name comes first." : "The quote comes first."),
  });
  const metricOrder = checkField("metric-order", "Label on top", {
    help: "The label over the value instead of under it",
    onChange: (on) => run(() => setMetricData(editor, ctxState.current.blockPath, { order: on ? "label-first" : null }), on ? "The label is on top." : "The value is on top."),
  });
  const metricColor = selectField("metric-color", "Value color", {
    empty: "Theme (default)",
    help: "The color of the value and of its gauge",
    onChange: (value) => run(() => setMetricData(editor, ctxState.current.blockPath, { color: value || null }), value ? "Value color set." : "The value takes the theme's color."),
  });
  const quoteLook = h("div", { "data-role": "quote-look" }, quoteMarks.wrap, quoteOrder.wrap), metricLook = h("div", { "data-role": "metric-look" }, metricOrder.wrap, metricColor.wrap);
  updaters.push((state) => {
    const kind = state.blockPath ? state.content?.kind : undefined, quote = kind === "quote" ? editor.get(`${state.blockPath}.quote`) : undefined;
    quoteLook.hidden = kind !== "quote";
    metricLook.hidden = kind !== "metric";
    if (kind === "quote") {
      quoteMarks.set(quote?.marks === "inline" ? "" : quote?.marks ?? "");
      quoteOrder.set(quote?.order === "credit-first");
    }
    if (kind === "metric") {
      const own = readMetricData(deck(), state.blockPath), color = typeof own?.color === "string" ? own.color : undefined;
      metricOrder.set(own?.order === "label-first");
      metricColor.setOptions([...METRIC_COLORS, ...(color && !METRIC_COLORS.some((entry) => entry.value === color) ? [{ value: color, label: color }] : [])]);
      metricColor.set(color ?? "");
    }
  });

  // --- arrange the selected block -------------------------------------------------------------------

  // One row of icon buttons: the host's actions before (the Studio's Move up and Move down), Group with the next block and Ungroup, then the
  // host's actions after (Duplicate, Delete). `target` is the selected block, or the selected group (which has no content to convert).
  const arrange = h("div", { class: "opf-dc-toolbar", role: "group", "aria-label": "Arrange", "data-role": "arrange" });
  const imageUse = selectField("image-destination", "Use image as", {
    empty: "Choose…",
    onChange: (value) => {
      const destination = IMAGE_DESTINATIONS.find((entry) => entry.value === value);
      if (!destination) return;
      const state = ctxState.current;
      run(
        () => moveImageToDesign(editor, state.blockPath, destination.target, destination.options),
        (change) => `Image is now the ${destination.label.toLowerCase()}.${lossText(change) ? ` ${lossText(change)}` : ""}`,
      );
      reselect(`slides.${state.slideIndex}`);
    },
  });
  {
    const target = (state) => state.blockPath ?? state.groupPath;
    const parts = (state) => target(state)?.split(".") ?? [];
    const blockIndex = (state) => {
      const found = parts(state);
      return found.at(-2) === "blocks" && /^\d+$/.test(found.at(-1)) ? Number(found.at(-1)) : undefined;
    };
    const containerPath = (state) => parts(state).slice(0, -2).join(".");
    const next = (state) => {
      const index = blockIndex(state);
      const blocks = index === undefined ? undefined : editor.get(`${containerPath(state)}.blocks`);
      return Array.isArray(blocks) && index + 1 < blocks.length ? [index, index + 1] : undefined;
    };
    const group = action("Group with the next block", {
      role: "group-next",
      icon: "Group",
      prepare: (state) => {
        const indices = next(state);
        if (!indices) return { changed: false, loss: [], reason: "There is no block after this one." };
        return prepareGroupBlocks(editor.presentation, containerPath(state), indices, { validate: false });
      },
      apply: () => {
        const state = ctxState.current;
        return groupBlocks(editor, containerPath(state), next(state));
      },
      selectAfter: (change) => change.path,
      done: "Blocks grouped.",
    });
    // The group to dissolve: the selected group itself, or the group the selected block is in.
    const groupToUndo = (state) => {
      if (state.groupPath && !state.blockPath) return state.groupPath;
      const found = parts(state);
      return found.length >= 6 && found.at(-4) === "blocks" ? found.slice(0, -2).join(".") : undefined;
    };
    const ungroup = action("Ungroup", {
      role: "ungroup",
      icon: "Ungroup",
      prepare: (state) => {
        const path = groupToUndo(state);
        if (!path) return { changed: false, loss: [], reason: "This block is not inside a group." };
        return prepareUngroupBlock(editor.presentation, path, { validate: false });
      },
      apply: () => ungroupBlock(editor, groupToUndo(ctxState.current)),
      selectAfter: (change) => change.path,
      done: "Group dissolved.",
    });
    const host = ctx.blockActions ?? {};
    const before = (host.before ?? []).map(hostAction);
    const after = (host.after ?? []).map(hostAction);
    const separator = () => h("span", { class: "opf-dc-toolbar-separator", "aria-hidden": "true" });
    arrange.append(...before.map((entry) => entry.wrap), ...(before.length ? [separator()] : []), group.wrap, ungroup.wrap, ...(after.length ? [separator()] : []), ...after.map((entry) => entry.wrap));
    updaters.push((state) => {
      arrange.hidden = !state.content && !state.groupPath;
      if (arrange.hidden) return;
      for (const entry of [...before, group, ungroup, ...after]) entry.update(state);
    });
    updaters.push((state) => {
      const isImage = state.imageBlock === true;
      imageUse.wrap.hidden = !isImage;
      if (!isImage) return;
      imageUse.setOptions(
        IMAGE_DESTINATIONS.map((entry) => {
          try {
            const prepared = prepareImageToDesign(editor.presentation, state.blockPath, entry.target, { ...entry.options, validate: false });
            return { value: entry.value, label: `${entry.label}${prepared.loss.length ? ` (loses ${prepared.loss.join(", ")})` : ""}` };
          } catch (error) {
            return { value: entry.value, label: entry.label, disabled: true, title: shortReason(messageOf(error)) };
          }
        }),
      );
      imageUse.set("");
    });
  }

  // --- surface (FR-14) -----------------------------------------------------------------------------

  // The selected block's or group's `surface`, and the surface of the layout region it is drawn in (written in the deck's own copy of the
  // layout record). A SurfaceStyle object is kept and named "Custom"; it is edited in the source.
  const SURFACE_LABELS = { card: "Card", emphasis: "Emphasis", none: "None (no automatic emphasis)" };
  const surfaceField = (name, label, help) => {
    const field = selectField(name, label, {
      empty: "Default",
      help,
      onChange: (value) => {
        const path = field.path;
        if (!path || value === "custom") return;
        run(() => setSurface(editor, path, value === "" ? null : value), `${label} ${value === "" ? "reset" : `set to ${SURFACE_LABELS[value]?.toLowerCase() ?? value}`}.`);
      },
    });
    field.show = (path) => {
      field.path = path;
      field.wrap.hidden = !path;
      if (!path) return;
      const current = getSurface(editor.presentation, path);
      const custom = current !== undefined && typeof current !== "string";
      field.setOptions([...SURFACE_PRESETS.map((value) => ({ value, label: SURFACE_LABELS[value] })), ...(custom ? [{ value: "custom", label: "Custom (edit in source)" }] : [])]);
      field.set(custom ? "custom" : current ?? "");
    };
    return field;
  };
  const blockSurface = surfaceField("block-surface", "Surface", "A card, the slide's emphasis or none behind this block or group");
  const regionSurface = surfaceField("region-surface", "Region surface", "Drawn behind every block of this layout region");
  updaters.push((state) => {
    blockSurface.show(state.blockPath ?? state.groupPath);
    let region;
    const target = state.blockPath ?? state.groupPath;
    if (target && state.slide?.layout) {
      try { region = editor.composeSlide(state.slideIndex).items.find((item) => item.path === target || item.path.startsWith(`${target}.`))?.region; } catch { region = undefined; }
    }
    regionSurface.show(region === undefined ? undefined : regionSurfacePath(editor.presentation, state.slideIndex, region));
  });

  // --- slide structure -----------------------------------------------------------------------------

  const slideBox = h("div", { class: "opf-dc-actions-block", "data-role": "slide-structure" });
  {
    const layouts = selectField("region-layout", "Place blocks in cells", {
      empty: "Choose a layout…",
      onChange: (value) => {
        const slideIndex = getSlide();
        const choice = REGION_LAYOUTS[blockCount(slideIndex)]?.find((entry) => entry.id === value);
        if (!choice) return;
        run(() => placeBlocksInRegions(editor, slideIndex, choice.regions), (change) => `Blocks placed: ${choice.label.toLowerCase()}.${lossText(change) ? ` ${lossText(change)}` : ""}`);
        reselect(`slides.${slideIndex}`);
      },
    });
    const toBlocks = action("Take the blocks out of their cells", {
      role: "regions-to-blocks",
      prepare: () => prepareRegionsToBlocks(editor.presentation, getSlide(), { validate: false }),
      apply: () => regionsAsBlocks(editor, getSlide()),
      done: "The blocks are out of their cells, in reading order.",
    });
    const designImages = Object.keys(DESIGN_IMAGE_LABELS).map((source) =>
      action(`Move the ${DESIGN_IMAGE_LABELS[source]} into the content`, {
        role: `back-${source}`,
        prepare: () => prepareImageToContent(editor.presentation, getSlide(), source, { validate: false }),
        apply: () => moveImageToContent(editor, getSlide(), source),
        done: `The ${DESIGN_IMAGE_LABELS[source]} is now an image block.`,
      }),
    );
    slideBox.append(layouts.wrap, toBlocks.wrap, ...designImages.map((entry) => entry.wrap));
    // DD-46: the layout choices of one slide of one version of the document (a session snapshot never changes), worked out once: the
    // controls sync several times per edit, and each choice is a dry run over the whole deck.
    let layoutChoices = { deck: null, slideIndex: -1, options: [] };
    updaters.push((state) => {
      const current = deck();
      const slide = current.slides?.[state.slideIndex];
      if (!slide) return;
      const regions = cellsOfSlide(slide);
      const count = blockCount(state.slideIndex);
      const choices = regions.length ? [] : (REGION_LAYOUTS[count] ?? []);
      layouts.wrap.hidden = choices.length === 0;
      if (choices.length) {
        if (layoutChoices.deck !== current || layoutChoices.slideIndex !== state.slideIndex || !isSessionSnapshot(current)) {
          layoutChoices = {
            deck: current,
            slideIndex: state.slideIndex,
            options: choices.map((choice) => {
              try {
                const prepared = prepareBlocksToRegions(editor.presentation, state.slideIndex, choice.regions, { validate: false });
                return { value: choice.id, label: `${choice.label}${prepared.loss.length ? ` (loses ${prepared.loss.join(", ")})` : ""}` };
              } catch (error) {
                return { value: choice.id, label: choice.label, disabled: true, title: shortReason(messageOf(error)) };
              }
            }),
          };
        }
        layouts.setOptions(layoutChoices.options.map((option) => ({ ...option })));
        layouts.set("");
      }
      toBlocks.wrap.hidden = regions.length === 0;
      if (regions.length) toBlocks.update(state);
      Object.keys(DESIGN_IMAGE_LABELS).forEach((source, index) => {
        const present = slide.design?.[source] !== undefined && slide.design[source] !== false;
        designImages[index].wrap.hidden = !present;
        if (present) designImages[index].update(state);
      });
    });
  }

  /** The number of blocks a slide can place in regions: its `blocks`, or the content fields it holds inline. */
  function blockCount(slideIndex) {
    const slide = deck().slides?.[slideIndex];
    if (!slide) return 0;
    if (Array.isArray(slide.blocks)) return slide.blocks.length;
    return ["text", "list", "bullets", "image", "video", "views", "embed", "model", "chart", "table", "code", "diagram", "math", "metric", "quote", "timeline"].filter((key) => slide[key] !== undefined).length;
  }

  return {
    /** Nodes for the "Selected content" section: the arrange toolbar, list levels, the text alignment, the group-of-metrics conversion and the image destination. */
    nodes: { arrange, list, align: blockAlign.wrap, quote: quoteLook, metric: metricLook, metrics: metrics.wrap, image: imageUse.wrap, surface: blockSurface.wrap, regionSurface: regionSurface.wrap },
    /** The node for the "Slide structure" section. */
    slideNode: slideBox,
    /** Update every control from the session and the current selection. */
    sync(state) {
      const current = deck();
      const slide = structuredClone(current.slides?.[state.slideIndex]);
      const imageBlock = state.blockPath ? isImageBlock(editor, state.blockPath) : false;
      const full = { ...state, imageBlock, alignPath: alignPath(state), metricGroupPath: state.selectedPath ? metricGroupForSelection(current, state.selectedPath) : undefined, slide };
      ctxState.current = full;
      for (const update of updaters) update(full);
    },
  };
}

function isImageBlock(editor, blockPath) {
  const block = editor.get(blockPath);
  if (!block || typeof block !== "object" || Array.isArray(block)) return false;
  const keys = Object.keys(block).filter((key) => !IMAGE_BLOCK_FIELDS.has(key));
  return keys.length === 1 && keys[0] === "image";
}
