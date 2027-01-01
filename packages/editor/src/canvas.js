import {
  createEditorSession,
  OPFEditorError,
  mergeCatalogs,
  opfPathToJsonPointer,
  applyJsonPatch,
  getValueAtPath,
  splitOpfPath,
} from "./index.js";
import {
  isOpenableLink,
  toSvg,
  drawSlide,
} from "@openpresentation/opf-render/svg";
import { mergeText } from "@openpresentation/opf/diff";
import { jsonEqual, readPointer, parsePointer, resolveIdPointer, toIdPointer } from "@openpresentation/opf/patch";
import {
  getEditableFields,
  emptyLike,
  fieldChoices,
  isDiagramSource,
  parseCanvasValue,
  createCanvasDraft,
  draftDocument,
} from "./canvas-fields.js";
import { createBlockControls } from "./block-controls.js";
import { createLayoutHandles } from "./layout-handles.js";
import { createRichTextInput } from "./rich-text-input.js";
import { textInputOffsetAtPoint } from "./text-pointer.js";
import { inputWrapWidth, tracesInput } from "./input-wrap.js";
import { createRichTextToolbar } from "./rich-text-toolbar.js";
import { createImageCropper } from "./image-cropper.js";
import { createShapeHandles } from "./shape-handles.js";
import { createOverlayTools } from "./overlay-tools.js";
import { CHIP_STYLE, LINE, canvasCss, isLightColor } from "./canvas-look.js";
import { FONTS_PENDING, fontGate, fontsPendingError, whenFontsReady } from "./font-gate.js";
import { checkFormat, firstErrorMessage } from "./checks.js";
import { createCanvasPages } from "./canvas-pages.js";
import { continuationOf, pageCount } from "./continuation.js";
import { createPictureMeter } from "./picture-luminance.js";
import { withPictureSizes } from "./picture-sizes.js";
import { linkAt } from "./view-links.js";
export { getEditableFields } from "./canvas-fields.js";
export { whenFontsReady, FONTS_PENDING, FONTS_UNAVAILABLE } from "./font-gate.js";

/** Allocated placeholder or internal-part bounds for the selection outline, not glyph ink. */
export function allocatedSelectionBox(node, item) {
  const traced = {
    x: Number(node.dataset?.opfBoxX),
    y: Number(node.dataset?.opfBoxY),
    width: Number(node.dataset?.opfBoxWidth),
    height: Number(node.dataset?.opfBoxHeight),
  };
  const hasTraced = [traced.x, traced.y, traced.width, traced.height].every(Number.isFinite) && (traced.width > 0 || traced.height > 0);
  const partRole = typeof node.hasAttribute === "function" && (
    node.hasAttribute("data-opf-code-role") ||
    node.hasAttribute("data-opf-metric-role") ||
    node.hasAttribute("data-opf-source-text")
  );
  if (partRole && hasTraced) return traced;
  if (item?.box && [item.box.x, item.box.y, item.box.width, item.box.height].every(Number.isFinite)) {
    return { x: item.box.x, y: item.box.y, width: item.box.width, height: item.box.height };
  }
  if (hasTraced) return traced;
  let bounds = typeof node.getBBox === "function" ? node.getBBox() : { x: 0, y: 0, width: 0, height: 0 };
  const lines = JSON.parse(node.getAttribute?.("data-opf-rich-lines") ?? "[]");
  if (!bounds.width && !bounds.height && lines.length) {
    return {
      x: lines[0].x,
      y: lines[0].y,
      width: Number(node.getAttribute("data-opf-box-width")) || 8,
      height: lines.reduce((sum, line) => sum + line.height, 0),
    };
  }
  // A line of a list is as wide as its list, not as its words: the boxes of the lines are rows of one width and keep it while one is typed.
  const width = Number(node.dataset?.opfBoxWidth), at = lines[0]?.x;
  if (lines.length && width > bounds.width) {
    const right = bounds.x + bounds.width;
    const x = Math.abs(at - bounds.x) < 2 ? bounds.x : Math.abs(at - right) < 2 ? right - width : bounds.x + bounds.width / 2 - width / 2;
    return { x, y: bounds.y, width, height: bounds.height };
  }
  return bounds;
}

/** A framework-independent SVG canvas. Drafts render immediately; each edit commits once. */
export function createCanvasEditor(container, options = {}) {
  if (!container?.ownerDocument)
    throw new TypeError("A DOM container is required.");
  const doc = container.ownerDocument,
    win = doc.defaultView;
  const editor =
    options.editor ??
    createEditorSession(options.presentation, { rejectInvalid: true, catalogs: options.catalogs });
  // `options.fonts` is the renderer's fonts handle (`loadFonts()`): it measures the text and draws the faces. A document whose faces
  // are not loaded yet is never rendered: the canvas has the handle load them first and shows "Loading fonts…" meanwhile. Without a
  // handle every document renders at once, with core's portable text estimate.
  const handle = options.fonts, fonts = fontGate(handle);
  // The document as the session holds it now: its frozen snapshot, one object per version, so the font gate's answer for it is reused
  // (CE-20; the session's \`presentation\` copies the whole deck on every read).
  const current = () => editor.snapshot?.().presentation ?? editor.presentation;
  // The renderer draws with the session's registered catalogs (plus any `renderOptions.catalogs`): the same list core resolves with.
  const resolveOptions = () => withPictureSizes({ ...renderOptions, catalogs: mergeCatalogs(editor.catalogs, renderOptions.catalogs) });
  // RR-61: the handle measures, and the canvas embeds no face: the browser handle already added its faces to the page, so
  // `@font-face` data would repeat megabytes of base64 in every redraw. Exports keep the default and carry the faces they draw.
  // LH-145: the pictures behind the text are measured once (in the page, cached), so the automatic scrim under text on a photo is sized for
  // the photo: none on a dark one under light text. A host's own `renderOptions.pictureLuminance` wins; `measurePictures: false` turns it off.
  const pictures = options.measurePictures === false ? null : createPictureMeter({ onChange: () => { if (!disposed && !active) show(); } });
  const drawOptions = (extra) => ({ ...(pictures ? { pictureLuminance: pictures.sampler } : {}), ...resolveOptions(), fonts: handle, text: "system", ...extra });
  let slideIndex = options.slideIndex ?? 0,
    // RR-32: the canvas edits the document as authored, so a template's {{tokens}} stay visible and an inline edit never
    // overwrites one with its resolved text. The Fill template panel previews the resolved deck. Pass `variables` to override.
    renderOptions = { variables: false, ...(options.renderOptions ?? {}) },
    showToken = 0,
    fontsShown = false,
    pendingEdit = null,
    active = null,
    selectedPath = null,
    disposed = false,
    frame = 0,
    // The geometry of the slide in the preview: what its SVG was drawn from, so the text input is placed without composing the slide again.
    shownGeometry = null,
    committing = false,
    pointerTaken = null,
    handledPointer = null,
    stopDrag = null;
  // How a pointer enters text editing: "click" (default; PowerPoint / Google Slides) puts the caret at the pressed
  // character on a single press and lets a press-drag select a range; "dblclick" keeps the older double-click gesture
  // but still places the caret at the pointer. Keyboard entry (Enter, Space, F2) always selects all text.
  // FR-03: a read-only canvas only shows the slide: no editing targets or handles, and its links work (`onLink`).
  let readOnly = Boolean(options.readOnly);
  let textEntry = options.textEntry ?? "click";
  if (textEntry !== "click" && textEntry !== "dblclick")
    throw new RangeError('textEntry must be "click" or "dblclick".');
  // CE-20: "passive" targets are for a host that draws its own selection over the slide (the Studio's overlay): the slide is aria-hidden and
  // its targets leave the tab order, while editing, crop and properties work as before through `beginEdit` and the other calls.
  let targetMode = options.targets ?? "interactive";
  if (targetMode !== "interactive" && targetMode !== "passive")
    throw new RangeError('targets must be "interactive" or "passive".');
  // CE-20: what Escape does in an inline text field: "cancel" (default) drops the draft; "commit" keeps it and leaves (the Studio, as Figma).
  const escapeAction = options.escape ?? "cancel";
  const root = doc.createElement("div"),
    preview = doc.createElement("div"),
    overlay = doc.createElement("div"),
    notice = doc.createElement("div");
  root.className = "opf-canvas";
  root.style.cssText = "position:relative;width:100%;isolation:isolate;touch-action:manipulation";
  preview.className = "opf-canvas-preview";
  overlay.className = "opf-canvas-overlay";
  overlay.style.cssText = "position:absolute;inset:0;pointer-events:none";
  notice.setAttribute("role", "status");
  notice.style.cssText =
    "position:absolute;left:8px;bottom:8px;max-width:calc(100% - 16px);font:12px/1.4 system-ui;background:#fff8ed;color:#875217;border:1px solid #ead5b3;border-radius:5px;padding:6px 10px;z-index:4";
  notice.hidden = true;
  const style = doc.createElement("style");
  style.textContent = canvasCss;
  root.toggleAttribute("data-readonly", readOnly);
  if (readOnly) root.tabIndex = -1;
  root.append(style, preview, overlay, notice);
  container.replaceChildren(root);
  // LH-99: a slide the export continues on further pages (LH-90) is edited as written; the indicator names its pages and previews each
  // one read only (`continuation: false` turns it off). `onPages({ slideIndex, count, page })` hears the count and the preview.
  const pages = options.continuation === false ? null : createCanvasPages(root, {
    labels: options.pageLabels,
    onChange: ({ page }) => options.onPages?.({ slideIndex, count: pages?.count ?? 1, page }),
  });
  let pagesToken = 0;
  // Measured after the draw, from the committed document (never a draft), so typing never waits on the split.
  function updatePages(presentation) {
    if (!pages) return;
    const token = ++pagesToken, index = slideIndex;
    win.setTimeout(() => {
      if (disposed || token !== pagesToken || index !== slideIndex) return;
      const continuation = continuationOf(presentation, { fonts: handle, catalogs: resolveOptions().catalogs, date: renderOptions.date, pictureSizes: resolveOptions().pictureSizes });
      const count = pageCount(continuation, index);
      const before = pages.count;
      pages.update(count, (page) => toSvg(continuation.presentation, continuation.pages[index][page] + 1, drawOptions({ trace: false })));
      if (before !== count) options.onPages?.({ slideIndex: index, count, page: pages.page });
    }, 0);
  }
  const report = (error) => {
    notice.hidden = false;
    notice.textContent = error.message;
    options.onError?.(error);
  };
  const clearNotice = () => {
    notice.hidden = true;
    notice.textContent = "";
  };
  const richToolbar = createRichTextToolbar(root, { editor, report, beforeChange: commit,
    onTyping: beginEdit,
    onProperties(path) { if (commit()) openProperties(path, editor.get(path)); },
    validateChange(path, value) {
      validateRender(draftDocument(current(), path, value));
    },
    onChange(path) { clearNotice(); options.onCommit?.({path, editor}); }
  });
  // RR-25: picture tools. A selected picture shows a "Crop picture" button; `cropImage(path)` opens the same layer.
  const imageCropper = options.imageTools === false ? null : createImageCropper(root, overlay, {
    editor,
    area: options.cropArea,
    beforeOpen: () => commit(),
    getImageElement: (path) => [...preview.querySelectorAll("image[data-opf-path]")].find((node) => node.getAttribute("data-opf-path") === path) ?? null,
    report,
    onCommit: (value) => { clearNotice(); options.onCommit?.({ ...value, editor }); },
    onCancel: () => options.onCancel?.({}),
  });
  const layoutHandles = createLayoutHandles(root, {
    editor, enabled: options.layoutEditing, render: renderFor, beforeEdit: commit,
    slideIndex: () => slideIndex,
    isTextEditing: () => !!active,
    clearError: clearNotice, onError: report,
    onDraft: value => options.onDraft?.(value),
    onCommit: value => options.onCommit?.(value),
    onCancel: value => { clearNotice(); options.onCancel?.(value); },
  });
  // SH-06: the adjust handles of a selected preset shape (the yellow diamonds); each drag is one undoable change.
  const shapeHandles = options.shapeTools === false ? null : createShapeHandles(root, {
    editor, render: renderFor, beforeEdit: commit,
    isTextEditing: () => active?.kind === "text" || active?.kind === "rich-text",
    clearError: clearNotice, onError: report,
    onDraft: value => options.onDraft?.(value),
    onCommit: value => options.onCommit?.(value),
    onCancel: value => { clearNotice(); options.onCancel?.(value); },
  });
  // SH-06 part B: move and resize an overlay shape, and draw a connector between two blocks or overlays.
  const overlayTools = options.shapeTools === false ? null : createOverlayTools(root, {
    editor, render: renderFor, beforeEdit: commit,
    isTextEditing: () => active?.kind === "text" || active?.kind === "rich-text",
    select: path => choose(path),
    clearError: clearNotice, onError: report,
    onDraft: value => options.onDraft?.(value),
    onCommit: value => options.onCommit?.(value),
    onCancel: value => { clearNotice(); options.onCancel?.(value); },
  });
  const blockControls = createBlockControls(root, {
    editor, render: renderFor, beforeEdit: () => {if(!commit())return false;richToolbar.hide();return true;}, enabled: () => layoutHandles.enabled,
    isEditing: () => !!active || !!layoutHandles.editingPath, slideIndex: () => slideIndex,
    validate: presentation => validateRender(presentation),
    clearError: clearNotice, onError: report, pictureSearch: options.pictureSearch,
    ensureFonts: presentation => fonts.ensure(presentation, { renderOptions: resolveOptions() }),
    onMove: path => choose(splitOpfPath(path).join(".")),
    onCommit: value => options.onCommit?.(value),
  });
  function targets() {
    return [...preview.querySelectorAll("[data-canvas-target]")];
  }
  function getTarget(path) {
    return targets().find(
      (node) => node.getAttribute("data-opf-path") === path,
    );
  }
  // A target that holds other targets (a table with its cells, a chart with its labels) is a plain group, so it is never focusable
  // itself (axe nested-interactive); keyboard focus for it lives on its selection handle, the first child. A leaf target takes focus.
  function handleOf(node) {
    return node?.getAttribute("role") === "group" ? node.querySelector(":scope > .opf-selection[tabindex]") : null;
  }
  function focusTarget(node, options = { preventScroll: false }) {
    (handleOf(node) ?? node)?.focus?.(options);
  }
  function choose(path) {
    selectedPath = path;
    imageCropper?.sync(path);
    shapeHandles?.sync(path);
    overlayTools?.sync(path);
    for (const node of targets())
      node.toggleAttribute(
        "data-canvas-selected",
        node.getAttribute("data-opf-path") === path,
      );
    options.onSelect?.({
      path,
      value: editor.get(path),
      element: getTarget(path),
      editor,
    });
  }
  const pendingMessage = "Loading fonts for this document…";
  // A synchronous render or validation of a document whose faces are still loading fails with a clear "fonts-pending"
  // error and starts the load, so the next attempt succeeds. It never draws glyphs the registry cannot provide.
  function requireFonts(presentation, slide) {
    const pending = fonts?.pending(presentation, resolveOptions(), { slide }) ?? [];
    if (!pending.length) return;
    notice.hidden = false;
    notice.textContent = pendingMessage;
    fonts.ensure(presentation, { renderOptions: resolveOptions() }).then(
      () => { if (!disposed && notice.textContent === pendingMessage) clearNotice(); },
      (error) => { if (!disposed) report(error); },
    );
    throw fontsPendingError(pending);
  }
  // Where the canvas draws the variables' values, the text being typed is drawn as it is written, with its `{{blanks}}`: what is edited is what
  // is seen, and the caret stands on the drawn characters. Undefined when there is nothing of that kind to draw.
  function asTyped(presentation) {
    if (renderOptions.variables === false || (active?.kind !== "text" && active?.kind !== "rich-text")) return undefined;
    const value = getValueAtPath(presentation, active.path), text = JSON.stringify(value);
    if (!text?.includes("{{")) return undefined;
    const literal = (entry) => typeof entry === "string" ? entry.replaceAll("{{", "\\{{") : Array.isArray(entry) ? entry.map(literal) : typeof entry?.text === "string" ? { ...entry, text: literal(entry.text) } : entry;
    return draftDocument(presentation, active.path, literal(value));
  }
  // The renderer checks the whole deck before it draws, so a draft is not checked before that as well (a long deck pays for each check on
  // every keystroke). An edit it refuses is reported in the words of its first finding, as every refused edit is.
  function draw(presentation) {
    return drawSlide(asTyped(presentation) ?? presentation, slideIndex + 1, drawOptions({ trace: true }));
  }
  function drawDraft(presentation) {
    try {
      return draw(presentation);
    } catch (error) {
      if (error?.code !== "invalid-opf") throw error;
      throw Object.assign(new Error(firstErrorMessage(error, "This change is not valid OPF.")), { code: error.code, cause: error });
    }
  }
  function validateRender(presentation) {
    requireFonts(presentation);
    return drawDraft(presentation);
  }
  function fontsState(kind, detail) {
    fontsShown = true;
    const size = preview.firstElementChild?.getBoundingClientRect?.().height || 0;
    layoutHandles.hide();
    shapeHandles?.hide();
    overlayTools?.hide();
    blockControls.hide();
    richToolbar.hide();
    const box = doc.createElement("div");
    box.className = "opf-canvas-fonts";
    box.setAttribute("role", kind === "error" ? "alert" : "status");
    box.style.cssText = `box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:${Math.max(160, Math.round(size))}px;padding:16px;text-align:center;font:14px/1.4 system-ui;background:rgba(127,127,127,.12);border-radius:4px`;
    const message = doc.createElement("span");
    message.textContent = kind === "error" ? detail.message : "Loading fonts…";
    box.append(message);
    if (kind === "error") {
      const retry = doc.createElement("button");
      retry.type = "button";
      retry.textContent = "Retry loading fonts";
      retry.addEventListener("click", () => show());
      box.append(retry);
    }
    preview.replaceChildren(box);
    shownGeometry = null;
    if (kind === "error") options.onError?.(detail);
    options.onFonts?.(kind === "error" ? { state: "error", error: detail } : { state: "loading", pending: detail });
  }
  // Render a document the canvas did not draw itself (an editor change, a slide or option change) once its fonts are loaded.
  // `alone`: only the shown slide's faces have to be there (`showSlide`); the host sees to the other slides.
  function show(target, alone = false) {
    if (disposed) return;
    const token = ++showToken;
    return whenFontsReady(fonts, target ?? current(), {
      renderOptions: resolveOptions(),
      ...(alone ? { slide: slideIndex } : {}),
      isCurrent: () => !disposed && token === showToken,
      loading: (pending) => fontsState("loading", pending),
      ready: () => {
        try {
          render(target, undefined, alone ? slideIndex : undefined);
        } catch (error) {
          if (error?.code === FONTS_PENDING) show(target, alone);
          else report(error);
        }
      },
      failed: (error) => fontsState("error", error),
    });
  }
  // Renders now when the document's fonts are loaded (errors throw to the caller), otherwise after loading them.
  function renderFor(presentation) {
    if (fonts?.pending(presentation ?? current(), resolveOptions()).length) show(presentation);
    else render(presentation);
  }
  // The text an editing target draws: its outermost <text> elements, whitespace collapsed (the renderer's <title> and <desc> are not drawn).
  function targetText(node) {
    return [...node.querySelectorAll("text")]
      .filter((text) => !text.parentNode.closest("text"))
      .map((text) => text.textContent)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }
  // LH-76: the other drawn parts of a split "Topic: qualifier" title: the top-level groups with the target's path outside it.
  function splitParts(target, path) {
    const svg = preview.querySelector("svg");
    if (!target || !svg) return [];
    return [...svg.querySelectorAll(`g[data-opf-path="${path}"]`)].filter((node) => node !== target && !target.contains(node) && !node.contains(target) && !node.parentElement?.closest(`[data-opf-path="${path}"]`));
  }
  // The box both parts of a split title cover, or undefined when the path's title is not split.
  function splitBox(geometry, path) {
    const parts = geometry.items.filter((item) => item.path === path && item.titleSplit);
    if (parts.length < 2) return undefined;
    const x = Math.min(...parts.map((part) => part.box.x)), y = Math.min(...parts.map((part) => part.box.y));
    return { x, y, width: Math.max(...parts.map((part) => part.box.x + part.box.width)) - x, height: Math.max(...parts.map((part) => part.box.y + part.box.height)) - y };
  }
  // `drawn` is a drawing of this very document made in the same call, its fonts loaded (a draft, or the check `commit` makes): shown as it is.
  function render(presentation = current(), drawn, slide) {
    if (disposed) return;
    if (!drawn) requireFonts(presentation, slide);
    showToken++;
    const slides = presentation.slides ?? [];
    slideIndex = Math.max(0, Math.min(slideIndex, slides.length - 1));
    // Only the slide on show is bound (CE-20): a long deck is not composed slide by slide for one draw. The markup and the geometry come
    // from one composition.
    const { svg: svgText, geometry } = drawn ?? draw(presentation);
    preview.innerHTML = svgText;
    shownGeometry = geometry;
    pictures?.update(presentation, resolveOptions());
    const svg = preview.querySelector("svg");
    if (!readOnly) {
      svg.setAttribute("role", "group");
      svg.setAttribute("aria-label", "Editable slide");
    }
    if (targetMode === "passive") svg.setAttribute("aria-hidden", "true");
    // FA-30: the renderer labels its slide root a "slide" group named by the title; the canvas is named for editing instead, so it drops
    // the roledescription rather than announce "Editable slide, slide".
    if (!readOnly) {
      svg.removeAttribute("aria-roledescription");
      svg.removeAttribute("aria-labelledby");
    }
    const candidates = readOnly ? [] : [...svg.querySelectorAll("[data-opf-path]")];
    const seen = new Set();
    for (const node of candidates) {
      const path = node.getAttribute("data-opf-path");
      const item = geometry.items.find((item) => item.path === path);
      const value = getValueAtPath(presentation, path);
      // LH-76: the qualifier of a split "Topic: qualifier" title is drawn as a second group with the title's path. It is not a
      // target of its own: presses fall through to the title target's selection box, which covers both parts (splitBox).
      if (seen.has(path) && item?.titleSplit && node.matches("g") && !node.parentElement?.closest(`[data-opf-path="${path}"]`))
        node.setAttribute("pointer-events", "none");
      if (
        seen.has(path) ||
        node.getAttribute('data-opf-generated') === 'true' ||
        node.closest('[data-opf-furniture-generated="true"]') ||
        (node.hasAttribute('data-opf-code-container') && typeof value === 'string') ||
        (node.hasAttribute('data-opf-metric-container') && ['string','number'].includes(typeof value)) ||
        (!item && !node.matches("g") && !node.matches("image")) ||
        value === undefined ||
        path === `slides.${slideIndex}` ||
        (path.includes(".design.")&&!node.closest('[data-opf-furniture-editable="true"]'))
      )
        continue;
      // Prefer the containing group over its duplicate text/shape trace attributes.
      if (
        !node.matches("g,image") ||
        (node.matches("g") && !node.querySelector("text,image,rect,path") && !node.hasAttribute("data-opf-rich-text"))
      )
        continue;
      seen.add(path);
      node.setAttribute("data-canvas-target", "");
      // FA-30: the renderer hides decorative drawing and a picture or chart with an empty alt (aria-hidden), and names a chart with
      // alt as an image group. An editing target is focusable, so neither it nor a group around it may be hidden or presentational:
      // an ancestor image group (the chart's alt) stays named but becomes a plain group so the targets inside it are reachable.
      for (let up = node; up && up !== svg; up = up.parentNode) {
        up.removeAttribute("aria-hidden");
        if (up !== node && up.getAttribute("role") === "img") up.setAttribute("role", "group");
      }
      node.toggleAttribute("data-opf-on-dark", isLightColor((node.matches("text") ? node : node.querySelector("text"))?.getAttribute("fill")));
      node.setAttribute("role", "button");
      node.setAttribute("tabindex", "0");
      // WCAG 2.5.3 (label in name): the name carries every word the target draws, in drawing order, after "Edit <field>:", so the visible
      // text is always part of the name. Content with no drawn text (a picture) falls back to the source text or "content properties".
      const drawn = [node, ...splitParts(node, path)].map(targetText).filter(Boolean).join(" ");
      const embedTitle = node.getAttribute("data-opf-embed-title");
      node.setAttribute(
        "aria-label",
        `Edit ${path.split(".").at(-1)}: ${drawn || embedTitle || (["string", "number"].includes(typeof value) ? String(value) : "content properties")}`,
      );
      if (node.matches("g")) {
        const bounds = splitBox(geometry, path) ?? allocatedSelectionBox(node, item);
        const rect = doc.createElementNS("http://www.w3.org/2000/svg", "rect");
        // RR-25: on a touch screen a text block of a few slide units is a few pixels tall, so the target grows (up to 64 slide units
        // each way) until it is about 44 CSS pixels in each direction. A block LH-48 grew and centered hugs its text, so its box is short.
        // Beside the text there is more room than above and below it, except where the next target is close: the parts of a table, a
        // timeline or code, and a number with its unit.
        const close = /\.(table|timeline|code|chart|diagram)(\.|$)/.test(path) || Boolean(getValueAtPath(presentation, path.replace(/\.[^.]+$/, ".unit")));
        const padX = touchPad(svg, bounds.width, close ? 4 : 8), padY = touchPad(svg, bounds.height);
        for (const [key, value] of Object.entries({
          x: bounds.x - padX,
          y: bounds.y - padY,
          width: Math.max(2 * padX, bounds.width + 2 * padX),
          height: Math.max(2 * padY, bounds.height + 2 * padY),
          rx: 4,
          fill: "transparent",
          stroke: "transparent",
          "stroke-width": 1.5,
          "vector-effect": "non-scaling-stroke",
          "pointer-events": "all",
        }))
          rect.setAttribute(key, value);
        rect.classList.add("opf-selection");
        node.prepend(rect);
      }
      node.addEventListener("pointerdown", (event) => pointerDown(event, path));
      // Some browsers still run mousedown's focus and text-selection defaults after a handled pointerdown.
      node.addEventListener("mousedown", (event) => { if (pointerTaken === path) event.preventDefault(); });
      node.addEventListener("click", (event) => {
        event.stopPropagation();
        if (event.target.closest("a")) event.preventDefault();
        // A mouse or pen press already entered editing on pointerdown; this click only completes that gesture.
        if (pointerTaken === path) { pointerTaken = null; return; }
        if (active && active.path !== path && !commit()) return;
        // A touch tap has no pointerdown entry (a touch press may start a scroll): it enters on the click itself.
        const kind = editKind(path);
        if (textEntry === "click" && event.detail > 0 && (kind === "text" || kind === "rich-text")) startEdit(path, { point: event });
        else {
          choose(path);
          // A press on a container's own drawing (not on a child target) used to focus the container; now it focuses its handle.
          const handle = handleOf(node);
          if (handle && !event.target.closest?.(".opf-selection")) handle.focus({ preventScroll: true });
        }
      });
      node.addEventListener("dblclick", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const kind = editKind(path);
        startEdit(path, kind === "text" || kind === "rich-text" ? { point: event } : undefined);
      });
      node.addEventListener("keydown", (event) => {
        // A focused SVG link has its own Enter action, separate from the edit handle.
        if (event.key === "Enter" && event.target.matches("a[href]")) return;
        // Keyboard entry replaces: all text is selected.
        if (event.key === "Enter" || event.key === " " || event.key === "F2") {
          event.preventDefault();
          event.stopPropagation();
          beginEdit(path);
        }
      });
      if (path === selectedPath) node.setAttribute("data-canvas-selected", "");
    }
    // LH-123: the trend is drawn as an arrow, not typed (LH-53), so it has no text to edit in place. The arrow is a target of its own over
    // core's `trendBox`; a press opens the trend field (the properties form, with the choices up, down and flat), like Enter on it.
    for (const item of readOnly ? [] : geometry.items) {
      const layout = item.metricLayout, part = layout?.parts.find((candidate) => candidate.role === "trend");
      if (!layout?.trendBox || !part || seen.has(part.path) || typeof getValueAtPath(presentation, part.path) !== "string") continue;
      const host = [...svg.querySelectorAll("g[data-canvas-target]")].find((node) => node.getAttribute("data-opf-path") === item.path);
      if (!host) continue;
      const path = part.path, trend = getValueAtPath(presentation, path);
      seen.add(path);
      const node = doc.createElementNS("http://www.w3.org/2000/svg", "g");
      for (const [key, value] of Object.entries({ "data-opf-path": path, "data-canvas-target": "", "data-opf-trend-arrow": "", role: "button", tabindex: "0", "aria-label": `Edit trend: ${trend}` }))
        node.setAttribute(key, value);
      const box = layout.trendBox, rect = doc.createElementNS("http://www.w3.org/2000/svg", "rect");
      // The arrow is a few slide units, so its target is at least 8 units larger each way (a touch screen grows it to about 44 pixels).
      const padX = Math.max(8, touchPad(svg, box.width)), padY = Math.max(8, touchPad(svg, box.height));
      for (const [key, value] of Object.entries({ x: box.x - padX, y: box.y - padY, width: box.width + 2 * padX, height: box.height + 2 * padY, rx: 4, fill: "transparent", stroke: "transparent", "stroke-width": 1.5, "vector-effect": "non-scaling-stroke", "pointer-events": "all" }))
        rect.setAttribute(key, value);
      rect.classList.add("opf-selection");
      node.append(rect);
      host.append(node);
      const open = () => { if (active && active.path !== path && !commit()) return; startEdit(path); };
      node.addEventListener("click", (event) => { event.stopPropagation(); open(); });
      node.addEventListener("dblclick", (event) => { event.preventDefault(); event.stopPropagation(); });
      node.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " " || event.key === "F2") { event.preventDefault(); event.stopPropagation(); open(); }
      });
      if (path === selectedPath) node.setAttribute("data-canvas-selected", "");
    }
    // WCAG 4.1.2 / axe nested-interactive: an interactive element must not contain interactive descendants. A target that holds
    // other targets is a named group; the button and the tab stop move to its selection handle (the transparent rect that already
    // covers it and takes its pointer presses), so the container stays selectable by click, Tab and Enter, and its children stay buttons.
    // Keep diagram descriptions on the group. Its edit handle names each drawn label
    // separately, so adjacent SVG nodes don't collapse into a single word.
    for (const node of svg.querySelectorAll("g[data-canvas-target]")) {
      const diagram = node.hasAttribute("data-opf-diagram");
      if (!diagram && !node.querySelector("[data-canvas-target], a[href]")) continue;
      const handle = node.querySelector(":scope > .opf-selection");
      if (!handle) continue;
      const path = node.getAttribute("data-opf-path");
      const field = path.split(".").at(-1);
      const description = diagram && getValueAtPath(presentation, path)?.alt;
      handle.setAttribute("role", "button");
      handle.setAttribute("tabindex", "0");
      handle.setAttribute("aria-label", node.getAttribute("aria-label"));
      node.setAttribute("role", "group");
      node.removeAttribute("tabindex");
      node.setAttribute("aria-label", description || `${field.charAt(0).toUpperCase()}${field.slice(1)}`);
    }
    if (targetMode === "passive")
      for (const node of svg.querySelectorAll("[tabindex]")) node.setAttribute("tabindex", "-1");
    if (!readOnly) {
      layoutHandles.update(presentation, geometry);
      shapeHandles?.update(presentation, geometry);
      overlayTools?.update(presentation, geometry);
      blockControls.update(presentation, geometry);
      imageCropper?.update();
    }
    if (active?.kind === "text") positionInput();
    if (active?.kind === "rich-text") active.rich?.update();
    if (fontsShown) {
      fontsShown = false;
      options.onFonts?.({ state: "ready" });
    }
    options.onRender?.({
      presentation,
      slideIndex,
      svg,
      geometry,
      draft: !!active || !!layoutHandles.editingPath,
    });
    if (!active && !layoutHandles.editingPath && presentation === current()) updatePages(presentation);
    if (pendingEdit) resumeEdit();
  }
  const coarse = win.matchMedia?.("(pointer: coarse)");
  function touchPad(svg, size, pad = 4) {
    if (!coarse?.matches) return pad;
    const box = svg.getBoundingClientRect(), view = svg.viewBox?.baseVal;
    const scale = box.width && view?.width ? box.width / view.width : 0;
    return scale ? Math.max(4, Math.min(64, (44 / scale - size) / 2)) : 4;
  }
  // An in-progress edit whose text needs faces that are not loaded yet waits for them, then draws again.
  function deferDraft(draft) {
    if (!fonts?.pending(draft, resolveOptions()).length) return false;
    active.valid = false;
    notice.hidden = false;
    notice.textContent = pendingMessage;
    fonts.ensure(draft, { renderOptions: resolveOptions() }).then(
      () => {
        if (disposed) return;
        if (notice.textContent === pendingMessage) clearNotice();
        if (active) queueDraft();
      },
      (error) => { if (!disposed) report(error); },
    );
    return true;
  }
  function queueDraft() {
    if (frame) win.cancelAnimationFrame(frame);
    frame = win.requestAnimationFrame(() => {
      frame = 0;
      if (!active || active.composing) return;
      if (active.kind === "properties") {
        try {
          const draft = propertyDraft(active);
          if (deferDraft(draft)) return;
          clearNotice();
          render(draft);
          options.onDraft?.({
            presentation: draft,
            path: active.path,
            value: undefined,
          });
        } catch (error) {
          report(error);
        }
        return;
      }
      try {
        const value = active.kind === "rich-text" ? active.rich.value : parseCanvasValue(active.input.value, active.type, active.originalValue);
        const draft = draftDocument(current(), active.path, value);
        if (deferDraft(draft)) return;
        const drawn = drawDraft(draft);
        clearNotice();
        active.valid = true;
        active.draft = draft;
        render(draft, drawn);
        options.onDraft?.({ presentation: draft, path: active.path, value });
      } catch (error) {
        active.valid = false;
        report(error);
        // The slide keeps the last valid text: an input over a metric or code then shows what is typed.
        if (active.kind === "text") positionInput();
      }
    });
  }
  function positionInput() {
    if (!active || active.kind !== "text") return;
    const target = getTarget(active.path),
      text = target?.matches("text") ? target : target?.querySelector("text");
    if (!text) return;
    // The box around the text is the target's own SVG rectangle, before, during and after the edit, so nothing changes size when the
    // text opens. Only an input that shows its own text (below) draws the box itself.
    target.setAttribute("data-canvas-editing", "");
    const svg = preview.querySelector("svg"),
      svgRect = svg.getBoundingClientRect(),
      rootRect = root.getBoundingClientRect();
    const viewBox = svg.viewBox.baseVal,
      scale = svgRect.width / viewBox.width;
    const allText = target.querySelectorAll("text");
    // LH-181: a string drawn as runs (LH-63's run-in heading: its first line or "Label:" bold) draws one `text` per run of each line and
    // none for a blank line. The textarea spans every traced line (data-opf-rich-lines) and takes the body's face (the last run; the
    // heading is always the first), so the browser's own word and line hit-testing (a double click, a click on any line) matches the
    // drawn text instead of falling through to the slide below a short textarea.
    const richLines = target.hasAttribute("data-opf-rich-text") ? JSON.parse(target.getAttribute("data-opf-rich-lines") ?? "[]") : [];
    const font = win.getComputedStyle(richLines.length && allText.length ? allText[allText.length - 1] : text),
      fontSize = parseFloat(font.fontSize),
      geometry = shownGeometry;
    const item = geometry.items.find((item) => item.path === active.path);
    // LH-76: a split title is edited as the whole authored title. The textarea shows it, at the title's size, over both parts.
    const split = splitBox(geometry, active.path), parts = split ? splitParts(target, active.path) : [];
    const metricLayout=geometry.items.find(item=>item.metricLayout?.parts.some(part=>part.path===active.path))?.metricLayout;
    const metricPart=metricLayout?.parts.find(part=>part.path===active.path);
    const timelinePart=geometry.items.find(item=>item.timelineLayout?.parts.some(part=>part.path===active.path))?.timelineLayout?.parts.find(part=>part.path===active.path);
    const furniturePart=geometry.furniture?.parts.find(part=>part.type==='text'&&part.path===active.path);
    const internalPart=metricPart??timelinePart??furniturePart;
    const lineHeight = internalPart?.fit?.lineHeight ?? (
      richLines.length > 1 ? richLines[1].y - richLines[0].y
      : richLines.length ? richLines[0].height
      : allText.length > 1
        ? Number(allText[1].getAttribute("y")) - Number(text.getAttribute("y"))
        : fontSize * 1.22);
    const lineCount = richLines.length || allText.length;
    // The traced lines' whole extent, paragraph spacing included, so the textarea reaches the last drawn line.
    const richExtent = richLines.length ? richLines.at(-1).y + richLines.at(-1).height - richLines[0].y : 0;
    const canvas = doc.createElement("canvas"),
      ctx = canvas.getContext("2d");
    ctx.font = `${font.fontStyle} ${font.fontWeight} ${fontSize}px ${font.fontFamily}`;
    const metrics = ctx.measureText("Mg"),
      ascent = metrics.fontBoundingBoxAscent ?? fontSize * 0.9,
      descent = metrics.fontBoundingBoxDescent ?? fontSize * 0.2;
    const baseline = ascent + (lineHeight - ascent - descent) / 2;
    // opf#1322: a tracked display line measured with real faces is start-anchored at its own x; the renderer then names its alignment
    // and anchor point in data-opf-anchor and data-opf-anchor-x.
    const x = Number(text.getAttribute("data-opf-anchor-x") ?? text.getAttribute("x")),
      y = Number(text.getAttribute("y")) - baseline;
    const bounds = target.getBBox(),
      anchor = text.getAttribute("data-opf-anchor") ?? text.getAttribute("text-anchor");
    const tracedWidth = Number(target.getAttribute("data-opf-box-width"));
    const width = split?.width ?? internalPart?.box.width ?? item?.box.width ?? (tracedWidth > 0 ? tracedWidth : Math.max(80, bounds.width + 20));
    const left = internalPart?.box.x ?? (anchor === "middle" ? x - width / 2 : anchor === "end" ? x - width : x);
    // Metric and code text is edited on its drawing like any other text. The input shows its own text only where the drawing says
    // something else than the value: a formatted number ("1.25M" for 1250000) or a draft that is not valid yet.
    const ownText = !!split || ((active.isCode || active.isMetric) && !tracesInput({ target, path: active.path, source: inputSource(active) }));
    Object.assign(active.input.style, {
      fontFamily: font.fontFamily,
      fontSize: `${fontSize * scale}px`,
      fontWeight: font.fontWeight,
      fontStyle: font.fontStyle,
      lineHeight: `${lineHeight * scale}px`,
      caretColor: font.fill,
      textAlign: furniturePart?.alignment ?? timelinePart?.alignment ?? metricLayout?.alignment ?? (anchor === "middle" ? "center" : anchor === "end" ? "right" : "left"),
      width: `${width * scale}px`,
      height: `${Math.max(lineHeight, lineCount * lineHeight, richExtent) * scale + 2}px`,
      minHeight: "0",
      letterSpacing: font.letterSpacing,
      // The drawn text is laid out with geometric precision (no hinted, whole-pixel advances): the input must be too, or its glyphs drift
      // from the drawn ones along a line where a browser rounds each advance (Chromium on Linux), by more than half a narrow glyph.
      textRendering: "geometricPrecision",
      // A right-to-left line is drawn inside a right-to-left embedding. The input takes that direction: with its own left-to-right one the
      // browser puts the caret of a press at the edge of a line at the other end of it, and the arrow keys move the wrong way (opf#1458).
      direction: !active.isCode && /^\u202b/.test(text.textContent) ? "rtl" : "ltr",
    });
    // The engine counts the space at the end of a wrapped line of a metric when it centers or end-aligns the line; a browser hangs it. The
    // input counts it too, or its caret is half a space (or a whole one) beside the drawn characters.
    active.input.style.whiteSpace = active.isMetric && [...allText].some((line) => line.getAttribute("data-opf-line-boundary") === "soft" && / $/.test(line.textContent)) ? "break-spaces" : "pre-wrap";
    // The input's caret, selection and hit testing are the browser's, on the input's own lines: they are on the drawn glyphs only
    // while the input breaks its lines where the slide does. A heading's lines are balanced (WI-4) and the browser wraps greedily, so
    // the input takes the wrap width that gives the drawn breaks, as side padding (its box and outline keep the text box). A draft
    // that is not drawn yet (a composition, an invalid value) keeps the last answer. Once no width gives the drawn breaks (`null`) the
    // input keeps showing its own text until the edit ends: the answer does not flip from one keystroke to the next, so the heading
    // does not jump between the drawing and the browser's wrap while it is typed.
    if (ownText) active.wrap = undefined;
    else if (active.wrap !== null) {
      const fit = inputWrapWidth({ doc, win, input: active.input, target, path: active.path, source: inputSource(active), width: width * scale });
      if (fit !== undefined) active.wrap = fit;
    }
    // No width gives the drawn breaks: the input shows its own text in place of the drawn one, so what is edited is what is seen.
    // A string drawn as runs keeps its drawing: the input has one face and cannot stand in for it.
    const visibleText = active.composing || ownText || (active.wrap === null && !richLines.length);
    const spare = active.wrap ? width * scale - active.wrap.width : 0, slack = Math.max(0, spare), grown = Math.max(0, -spare);
    const side = win.getComputedStyle(active.input), rtl = side.direction === "rtl";
    const aligned = side.textAlign === "center" ? "center" : side.textAlign === "right" || side.textAlign === (rtl ? "start" : "end") ? "right" : "left";
    Object.assign(active.input.style, {
      color: visibleText ? font.fill : "transparent",
      width: `${width * scale + grown}px`,
      paddingLeft: `${aligned === "right" ? slack : aligned === "center" ? slack / 2 : 0}px`,
      paddingRight: `${aligned === "left" ? slack : aligned === "center" ? slack / 2 : 0}px`,
    });
    // The box grows to the right where the text is left aligned and to the left where it is end aligned (centered: both ways).
    active.input.style.left = `${svgRect.left - rootRect.left + (left - viewBox.x) * scale - (aligned === "right" ? grown : aligned === "center" ? grown / 2 : 0)}px`;
    active.input.style.top = `${svgRect.top - rootRect.top + (y - viewBox.y) * scale}px`;
    // The input's own wrap can take more rows than the drawing has: its box grows to hold them (it does not scroll or clip).
    if (active.wrap === null && !ownText) {
      const input = active.input, drawn = parseFloat(input.style.height);
      input.style.height = "0px";
      input.style.height = `${Math.max(drawn, input.scrollHeight)}px`;
    }
    active.input.style.outline = visibleText ? `1.5px solid ${LINE}` : "none";
    active.input.toggleAttribute("data-opf-on-dark", isLightColor(font.fill));
    active.input.style.outlineOffset = `${4 * scale}px`;
    target.toggleAttribute("data-canvas-own-text", visibleText);
    if (active.isCode) active.input.style.background = visibleText ? "#111827" : "transparent";
    if (active.isCode || active.isMetric) active.input.style.overflow = visibleText ? "auto" : "hidden";
    // When the input supplies visible text, its selected text needs the same fill.
    active.input.style.setProperty('--opf-inline-selection-color',visibleText ? font.fill : 'transparent');
    // Other text keeps the canonical SVG visible beneath the transparent input.
    target.style.opacity = visibleText ? "0" : "1";
    for (const part of parts) part.style.opacity = "0";
    if (split) {
      // The whole title is longer than the topic: the input steps its size down (to half the title's) until it fits the box both
      // parts take, so it does not run over the body while it is edited; a longer draft grows the input instead. The input starts at the
      // drawn topic, which stands above the box's first line (opf#1556), and ends where the box ends.
      const room = (split.y + split.height - y) * scale, input = active.input, floor = fontSize * scale / 2;
      input.style.height = `${room}px`;
      for (let size = fontSize * scale; input.scrollHeight > room + 1 && size - 1 >= floor;) {
        size -= 1;
        Object.assign(input.style, { fontSize: `${size}px`, lineHeight: `${size * lineHeight / fontSize}px` });
      }
      input.style.height = `${Math.max(room, input.scrollHeight)}px`;
    }
  }
  // What editing a target opens: inline text ("text"), the rich-text input ("rich-text"), or the properties form.
  function editKind(path) {
    const value = editor.get(path), target = getTarget(path);
    if (value === undefined || !target) return null;
    if ((typeof value === "string" || typeof value === "number") && target.querySelector("text") && !/\.(image|video|embed|model|diagram)$/.test(path))
      return "text";
    if (Array.isArray(value) && target.hasAttribute("data-opf-rich-text")) return "rich-text";
    return "properties";
  }
  // The canonical string an inline input holds: its value with the source's own line endings.
  function inputSource(edit) {
    try {
      if (edit.type === "string") return parseCanvasValue(edit.input.value, "string", edit.originalValue);
    } catch { /* fall back to the raw input text */ }
    return edit.input.value;
  }
  // Textarea offset nearest to a client point, from the traced SVG glyphs (see text-pointer.js).
  function textOffsetAt(edit, clientX, clientY) {
    const source = inputSource(edit);
    return textInputOffsetAtPoint({
      doc, win, target: [getTarget(edit.path), ...splitParts(getTarget(edit.path), edit.path)], path: edit.path, source, input: edit.input, clientX, clientY,
    });
  }
  function setRange(input, anchor, focus) {
    input.setSelectionRange(Math.min(anchor, focus), Math.max(anchor, focus), focus < anchor ? "backward" : "forward");
  }
  // Press-drag in plain text selects from the press point to the pointer, like PowerPoint. The textarea is not under the
  // pointer when the press lands on the SVG glyphs, so the range is tracked here.
  function trackDrag(edit, anchor, event) {
    stopDrag?.();
    const id = event.pointerId;
    const move = (next) => {
      if (next.pointerId !== id) return;
      if (active !== edit || !next.buttons) return stop();
      setRange(edit.input, anchor, textOffsetAt(edit, next.clientX, next.clientY));
    };
    const end = (next) => { if (next.pointerId === id) stop(); };
    const stop = () => {
      win.removeEventListener("pointermove", move);
      win.removeEventListener("pointerup", end);
      win.removeEventListener("pointercancel", end);
      if (stopDrag === stop) stopDrag = null;
      if (active === edit) edit.input.focus({ preventScroll: true });
    };
    win.addEventListener("pointermove", move);
    win.addEventListener("pointerup", end);
    win.addEventListener("pointercancel", end);
    stopDrag = stop;
  }
  // A mouse or pen press on editable text enters editing at that character (touch enters from its click instead).
  function pointerDown(event, path) {
    if (handledPointer === event) return;
    handledPointer = event;
    if (textEntry !== "click" || disposed || event.button !== 0 || event.pointerType === "touch") return;
    const edit = active?.path === path ? active : null;
    if (edit ? edit.kind !== "text" : !["text", "rich-text"].includes(editKind(path))) return;
    // Own the gesture: no native focus change, text selection or drag while the caret is placed.
    event.preventDefault();
    event.stopPropagation();
    pointerTaken = path;
    if (edit) {
      const at = textOffsetAt(edit, event.clientX, event.clientY);
      setRange(edit.input, at, at);
      edit.input.focus({ preventScroll: true });
      trackDrag(edit, at, event);
      return;
    }
    if (active && !commit()) return;
    startEdit(path, { point: event, drag: true });
  }
  // `entry.point` ({ clientX, clientY }) puts the caret there (a double-click in the Studio); without it all text is selected.
  function beginEdit(path, entry) {
    startEdit(path, entry?.point ? { point: entry.point } : undefined);
  }
  // entry: undefined selects all text (keyboard and programmatic entry); {point} places the caret at a client point;
  // {point, drag} also selects while the pressed pointer moves.
  // The edit asked for while the slide's fonts were loading. It is dropped when its content changed or the user went on to something else.
  function resumeEdit() {
    const { path, entry, base, typed } = pendingEdit;
    pendingEdit = null;
    const focused = doc.activeElement;
    if (active || (focused && focused !== doc.body && !root.contains(focused))) return;
    if (JSON.stringify(editor.get(path)) !== base) return;
    startEdit(path, entry);
    if (!typed || active?.kind !== "text") return;
    active.input.setRangeText(typed, active.input.selectionStart, active.input.selectionEnd, "end");
    active.input.dispatchEvent(new win.Event("input", { bubbles: true }));
  }
  function startEdit(path, entry) {
    if (disposed) return;
    pendingEdit = null;
    if (active && active.path === path) return;
    if (active && !commit()) return;
    clearNotice();
    // CE-10: a part the host's rule keeps from being edited says so instead of taking text that could not be saved.
    const permission = editor.canEdit?.(path);
    if (permission && !permission.allowed) {
      report(new OPFEditorError("edit-not-allowed", permission.reason, { path }));
      return;
    }
    layoutHandles.hide();
    blockControls.hide();
    richToolbar.hide();
    choose(path);
    const value = editor.get(path);
    if (value === undefined) {
      report(new Error("This content no longer exists."));
      return;
    }
    // Nothing is drawn while the slide's fonts load, so there is no text to type on yet: the edit opens once the slide is drawn.
    const waiting = preview.querySelector(".opf-canvas-fonts");
    if (waiting) {
      const wait = pendingEdit = { path, entry, base: JSON.stringify(value), typed: "" };
      waiting.tabIndex = -1;
      waiting.style.outline = "none";
      // What is typed meanwhile goes into the text once it opens; Escape gives the edit up.
      waiting.addEventListener("keydown", (event) => {
        if (pendingEdit !== wait || event.target !== waiting || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === "Escape") pendingEdit = null;
        else if (event.key === "Backspace") wait.typed = [...wait.typed].slice(0, -1).join("");
        else if ([...event.key].length === 1) wait.typed += event.key;
        else return;
        event.preventDefault();
        event.stopPropagation();
      });
      waiting.focus({ preventScroll: true });
      return;
    }
    const target = getTarget(path),
      text = target?.querySelector("text");
    // SH-06: a shape's outline is selected, not edited as text: its adjust handles show on it and the shape section of the design controls edits it.
    if (/\.shape$/.test(path) && typeof value === "string") return;
    // An overlay shape or connector of the slide's `shapes` is selected the same way: its tools are the frame and the Selected shape section.
    if (/\.shapes\.\d+$/.test(path) && value && typeof value === "object") return;
    if (
      (typeof value === "string" || typeof value === "number") &&
      text &&
      !/\.(image|video|embed|model|diagram)$/.test(path)
    ) {
      const input = doc.createElement("textarea");
      input.className = "opf-inline-input";
      input.value = String(value);
      input.setAttribute("aria-label", `Edit ${path.split(".").at(-1)} inline`);
      const isCode=text.hasAttribute('data-opf-code-role');
      const isMetric=text.hasAttribute('data-opf-metric-role');
      const isTimeline=!!text.closest('[data-opf-timeline-role]');
      const isFurniture=!!text.closest('[data-opf-furniture-editable="true"]');
      input.spellcheck = !isCode;
      input.style.cssText =
        "position:absolute;pointer-events:auto;resize:none;border:0;outline:none;margin:0;padding:0;background:transparent;overflow:hidden;min-height:0;box-shadow:none;border-radius:1px;white-space:pre-wrap;overflow-wrap:break-word;box-sizing:border-box;z-index:2";
      active = {
        kind: "text",
        path,
        base: JSON.stringify(value),
        originalValue:value,
        isCode,
        isMetric,
        type: typeof value,
        input,
        valid: true,
      };
      overlay.append(input);
      if(isCode||isMetric||isTimeline||isFurniture)input.style.tabSize='4';
      // Only offer rich text where the canonical schema accepts TextRun[].
      if (typeof value === "string") {
        try {
          createCanvasDraft(editor.presentation, path, [value]);
          const format = doc.createElement("button");
          format.type = "button";
          format.textContent = "Format text";
          format.style.cssText = `position:absolute;bottom:8px;left:8px;pointer-events:auto;z-index:4;${CHIP_STYLE}`;
          format.onmousedown = event => event.preventDefault();
          format.onclick = () => {
            if (!commit()) return;
            try {
              editor.set(path, [editor.get(path)], {source:"canvas-rich-text", rejectInvalid:true});
              richToolbar.selectAll(path);
            } catch (error) { report(error); }
          };
          overlay.append(format);
        } catch { /* This scalar field does not accept rich text. */ }
      }
      positionInput();
      input.addEventListener("input", () => {
        // Compare each browser edit with the last canonical draft. Comparing
        // only with the value at focus would normalize untouched mixed line
        // endings between two edits in different parts of the same field.
        if (active?.input===input && active.type==='string')
          active.originalValue=parseCanvasValue(input.value,'string',active.originalValue);
        queueDraft();
      });
      input.addEventListener("compositionstart", () => {
        if (active) {
          active.composing = true;
          positionInput();
        }
      });
      input.addEventListener("compositionend", () => {
        active && (active.composing = false);
        queueDraft();
      });
      input.addEventListener("keydown", (event) => {
        if (event.isComposing) return;
        if (isCode && event.key === 'Tab' && !event.shiftKey) {
          event.preventDefault();input.setRangeText('\t',input.selectionStart,input.selectionEnd,'end');input.dispatchEvent(new win.Event('input',{bubbles:true}));
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          if (escapeAction === "commit") commit(); else cancel();
        } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          commit();
        }
      });
      input.addEventListener("blur", () => {
        if (active?.input === input && !active.composing) commit();
      });
      input.focus({ preventScroll: !!entry?.point });
      if (entry?.point) {
        const at = textOffsetAt(active, entry.point.clientX, entry.point.clientY);
        setRange(input, at, at);
        if (entry.drag) trackDrag(active, at, entry.point);
      } else input.select();
    } else if (Array.isArray(value) && target?.hasAttribute("data-opf-rich-text")) {
      active = {kind:"rich-text",path,base:JSON.stringify(value),valid:true};
      active.rich = createRichTextInput(root, overlay, {
        path: () => active?.path ?? path, value, getTarget, selectAll: !entry?.point,
        onInput: queueDraft, onCommit: commit, onCancel: () => (escapeAction === "commit" ? commit() : cancel()), onError: report,
        onFormat(start,end) {
          if (!commit()) return;
          const at = selectedPath ?? path;
          if(start===end)richToolbar.selectAll(at);else richToolbar.selectRange(at,start,end);
        },
      });
      active.input = active.rich.input;
      if (entry?.point) active.rich.pointerStart(entry.point);
    } else openProperties(path, value);
    if (asTyped(current())) {
      const { selectionStart, selectionEnd } = active.input;
      try { render(); } catch (error) { report(error); }
      if (active?.kind === "text") active.input.setSelectionRange(selectionStart, selectionEnd);
    }

    if (options.titleEnterCommits && /^slides\.\d+\.title$/.test(path) && active?.input) {
      // For screen readers only: nothing is drawn over the slide.
      active.input.setAttribute("aria-description", options.labels?.titleEnterHint ?? "Enter to finish · Shift+Enter for a new line");
      active.input.addEventListener("keydown", event => {
        if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey ||
            event.isComposing || active?.composing || active?.rich?.composing || event.keyCode === 229) return;
        event.preventDefault();
        event.stopPropagation();
        commit();
      });
    }
  }
  function propertyPatches(edit) {
    return edit.inputs.map(({ field, input }) => ({
      op: "replace",
      path: opfPathToJsonPointer(field.path),
      value: parseCanvasValue(
        field.type === "boolean" ? input.checked : input.value,
        field.type,
        field.value,
      ),
    }));
  }
  function propertyDraft(edit) {
    const draft = applyJsonPatch(editor.presentation, propertyPatches(edit)),
      validation = checkFormat(draft);
    if (!validation.valid)
      throw new Error(
        firstErrorMessage(validation, "This change is not valid OPF."),
      );
    return draft;
  }
  function openProperties(path, value) {
    pendingEdit = null;
    const panel = doc.createElement("form");
    panel.setAttribute("aria-label", "Content properties");
    panel.style.cssText =
      "position:absolute;right:10px;top:10px;width:min(330px,calc(100% - 20px));max-height:calc(100% - 20px);overflow:auto;pointer-events:auto;background:#fff;color:#1f2937;border:1px solid #d9dde3;border-radius:8px;padding:16px;box-shadow:0 8px 35px #0f172a22;z-index:3;font:12px/1.5 system-ui";
    const heading = doc.createElement("strong");
    heading.textContent = `Edit ${path.split(".").at(-1)}`;
    panel.append(heading);
    const { fields, arrays } = getEditableFields(value, path),
      inputs = [];
    for (const field of fields) {
      const label = doc.createElement("label");
      label.style.cssText =
        "display:block;margin-top:10px;color:#5b6472;font-size:11px";
      label.textContent = field.label;
      const choices = field.type === "string" ? fieldChoices(field) : undefined;
      const input = doc.createElement(
        choices ? "select" : field.type === "boolean" ? "input" : "textarea",
      );
      if (choices) {
        // A fixed set of values (a timeline event's status) is a menu, not free text.
        for (const choice of choices) {
          const option = doc.createElement("option");
          option.value = choice;
          option.textContent = choice;
          input.append(option);
        }
        input.value = field.value;
      } else if (field.type === "boolean") {
        input.type = "checkbox";
        input.checked = field.value;
      } else {
        // Diagram source (Mermaid, DOT or PlantUML) is several lines of code: more rows, a monospace face and no spell check.
        const source = isDiagramSource(field);
        input.rows = field.type === "number" ? 1 : source ? 8 : 2;
        input.value = field.value === null ? "null" : String(field.value);
        if (source) input.spellcheck = false;
      }
      input.setAttribute("aria-label", label.textContent);
      input.style.cssText =
        "display:block;width:100%;font:12px/1.5 system-ui;padding:6px;min-height:0;box-sizing:border-box;border:1px solid #d9dde3;border-radius:4px;color:#1f2937;background:white";
      if (field.type === "boolean") input.style.width = "auto";
      if (isDiagramSource(field)) input.style.fontFamily = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
      label.append(input);
      panel.append(label);
      inputs.push({ field, input });
      input.addEventListener("input", queueDraft);
    }
    if (/(^|\.)image($|\.)/.test(path)) {
      const upload = doc.createElement("input");
      upload.type = "file";
      upload.accept = "image/png,image/jpeg,image/gif,image/webp";
      upload.setAttribute("aria-label", "Replace image");
      upload.style.cssText = "display:block;max-width:100%;margin-top:12px";
      upload.onchange = async () => {
        const file = upload.files?.[0];
        if (!file) return;
        if (file.size > 20 * 1024 * 1024) {
          report(new Error("Choose an image smaller than 20 MB."));
          return;
        }
        const edit = active;
        const reader = new win.FileReader();
        reader.onload = () => {
          if (active !== edit) return;
          const source = inputs.find(
            ({ field }) =>
              field.path === opfPathToJsonPointer(path) ||
              splitOpfPath(field.path).at(-1) === "src",
          );
          if (source) {
            source.input.value = reader.result;
            queueDraft();
          } else
            report(
              new Error("Select an image source field to replace this image."),
            );
        };
        reader.onerror = () => report(new Error("Could not read the image."));
        reader.readAsDataURL(file);
      };
      panel.append(upload);
    }
    for (const array of arrays) {
      const row = doc.createElement("div");
      row.style.cssText =
        "display:flex;justify-content:space-between;gap:8px;margin-top:10px";
      const label = doc.createElement("span");
      label.textContent = array.label || "Items";
      row.append(label);
      for (const [label, remove] of [
        ["Add", false],
        ["Remove last", true],
      ]) {
        const button = doc.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.setAttribute("aria-label", `${label} ${array.path}`);
        button.disabled = remove && !array.length;
        button.onclick = () => {
          if (!commit()) return;
          try {
            const values = editor.get(array.path);
            const next = remove
              ? values.slice(0, -1)
              : [...values, emptyLike(values.at(-1) ?? "")];
            editor.set(array.path, next, {
              source: "canvas-collection",
              rejectInvalid: true,
            });
            beginEdit(path);
          } catch (error) {
            report(error);
          }
        };
        row.append(button);
      }
      panel.append(row);
    }
    const controls = doc.createElement("div");
    controls.style.cssText =
      "display:flex;gap:8px;justify-content:flex-end;margin-top:14px";
    for (const [title, action] of [
      ["Cancel", () => cancel()],
      ["Apply", () => commit()],
    ]) {
      const button = doc.createElement("button");
      button.type = "button";
      button.textContent = title;
      button.style.cssText =
        "border:1px solid #d9dde3;border-radius:5px;padding:5px 10px;background:#f6f7f9;color:#1f2937;cursor:pointer";
      button.onclick = action;
      controls.append(button);
    }
    panel.append(controls);
    panel.onsubmit = (event) => {
      event.preventDefault();
      commit();
    };
    panel.onkeydown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        cancel();
      }
    };
    active = {
      kind: "properties",
      path,
      base: JSON.stringify(value),
      panel,
      inputs,
      valid: true,
    };
    if (options.propertiesContainer) {
      panel.style.cssText =
        "position:relative;width:100%;font:12px/1.5 system-ui;color:inherit";
      options.propertiesContainer.replaceChildren(panel);
    } else overlay.append(panel);
    inputs[0]?.input.focus();
  }
  function commit() {
    if (blockControls.editingPath) return false;
    if (!committing && layoutHandles.editingPath) return layoutHandles.commit();
    if (committing || !active) return true;
    if (active.composing || active.rich?.composing) return false;
    if (!active.shared && JSON.stringify(editor.get(active.path)) !== active.base) {
      report(
        new Error(
          "This content changed elsewhere. Your draft was canceled to preserve the newer edit.",
        ),
      );
      cancel(false);
      return false;
    }
    const edit = active;
    try {
      let value;
      if (edit.kind === "rich-text") value = edit.rich.value;
      else if (edit.kind === "text")
        value = parseCanvasValue(edit.input.value, edit.type, edit.originalValue);
      else value = propertyDraft(edit);
      if (edit.shared && edit.kind !== "properties") value = withTheirs(edit, value);
      let checked;
      if (edit.kind === "text" || edit.kind === "rich-text") {
        const draft = draftDocument(current(), edit.path, value);
        checked = { draft, slideIndex, renderOptions, catalogs: editor.catalogs, drawn: validateRender(draft), typed: asTyped(draft) !== undefined };
      }
      committing = true;
      if ((edit.kind === "text" || edit.kind === "rich-text") && JSON.stringify(value) !== (edit.shared ? JSON.stringify(editor.get(edit.path)) : edit.base))
        editor.set(edit.path, value, { source: "canvas", rejectInvalid: true });
      if (edit.kind === "properties") {
        // Fields the person left alone keep what someone else gave them meanwhile.
        const patches = propertyPatches(edit).filter(
          (patch, index) =>
            JSON.stringify(editor.get(patch.path)) !==
            JSON.stringify(patch.value) && !(edit.shared && jsonEqual(patch.value, edit.inputs[index].field.value)),
        );
        if (patches.length)
          editor.applyPatch(patches, {
            source: "canvas-properties",
            rejectInvalid: true,
          });
      }
      committing = false;
      active = null;
      edit.rich?.destroy();
      overlay.replaceChildren();
      options.propertiesContainer?.replaceChildren();
      clearNotice();
      // The check above drew the edited document: it is drawn again only when the session holds something else now (it forked a catalog
      // record or renamed the deck, or a listener changed the slide, the catalogs or the options).
      const document = current();
      const same = checked && !checked.typed && checked.slideIndex === slideIndex && checked.renderOptions === renderOptions && checked.catalogs === editor.catalogs && jsonEqual(checked.draft, document);
      render(document, same ? checked.drawn : undefined);
      focusTarget(getTarget(edit.path));
      options.onCommit?.({ path: edit.path, editor });
      return true;
    } catch (error) {
      committing = false;
      report(error);
      return false;
    }
  }
  function cancel(clear = true) {
    pendingEdit = null;
    if (blockControls.editingPath) { blockControls.cancel(); render(); return; }
    blockControls.cancel();
    if (layoutHandles.editingPath) { layoutHandles.cancel(clear); return; }
    const path = active?.path, rich = active?.rich;
    active = null;
    rich?.destroy();
    if (frame) {
      win.cancelAnimationFrame(frame);
      frame = 0;
    }
    overlay.replaceChildren();
    richToolbar.hide();
    options.propertiesContainer?.replaceChildren();
    if (clear) clearNotice();
    render();
    focusTarget(getTarget(path));
    options.onCancel?.({ path });
  }
  function setSlide(index) {
    if (!Number.isInteger(index) || !editor.presentation.slides?.[index])
      throw new RangeError("Slide index is out of range.");
    if (index === slideIndex) {
      if (!active) renderFor();
      return true;
    }
    if (!commit()) return false;
    richToolbar.hide();
    imageCropper?.cancel();
    slideIndex = index;
    pendingEdit = null;
    selectedPath = null;
    imageCropper?.sync(null);
    shapeHandles?.sync(null);
    overlayTools?.sync(null);
    pages?.close();
    renderFor();
    return true;
  }
  // RR-25: select the content at `path`, or the closest enclosing content that is a canvas target (a list item, a table
  // cell or a quote part selects the list, table or quote it belongs to), after showing the slide the path is on. Returns
  // the path that was selected, or null when the path is not on a slide that is drawn yet (fonts still loading) or no
  // enclosing content is selectable (speaker notes, deck fields). It never moves keyboard focus unless `focus` is true.
  function reveal(path, { focus = false } = {}) {
    if (disposed || typeof path !== "string") return null;
    const slide = /^slides\.(\d+)(?:\.|$)/.exec(path);
    if (slide && Number(slide[1]) !== slideIndex && !setSlide(Number(slide[1]))) return null;
    if (active && !commit()) return null;
    const segments = path.split(".");
    for (let length = segments.length; length >= 3; length--) {
      const candidate = segments.slice(0, length).join(".");
      const node = getTarget(candidate);
      if (!node) continue;
      choose(candidate);
      node.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      if (focus) focusTarget(node, { preventScroll: true });
      return candidate;
    }
    return null;
  }
  /**
   * Someone else's edit arrived while the person types. The typing goes on: the edit follows its text to where that is now, and when it is
   * committed what both wrote is put together (`withTheirs`). Only when the text is gone does the edit end. Returns whether it goes on.
   */
  function followEdit(before, after) {
    let path;
    try {
      const pointer = resolveIdPointer(after, toIdPointer(before, opfPathToJsonPointer(active.path)));
      if (readPointer(after, parsePointer(pointer)).found) path = parsePointer(pointer).join(".");
    } catch { /* the slide or block is gone */ }
    if (path === undefined) return false;
    const from = active.path;
    if (active.kind === "properties") for (const { field } of active.inputs) if (field.path === from || field.path.startsWith(`${from}.`)) field.path = path + field.path.slice(from.length);
    active.shared = true;
    active.path = path;
    slideIndex = Number(/^slides\.(\d+)/.exec(path)?.[1] ?? slideIndex);
    if (selectedPath === from) selectedPath = path;
    queueDraft();
    return true;
  }
  /** What the person typed together with what others changed in the same text meanwhile; where they meet, what was typed last (this) stays. */
  function withTheirs(edit, value) {
    const base = JSON.parse(edit.base), now = editor.get(edit.path);
    return jsonEqual(value, base) ? now : jsonEqual(now, base) ? value : mergeText(base, value, now) ?? value;
  }
  let known = editor.snapshot().presentation;
  const unsubscribe = editor.subscribe((event) => {
    const before = known;
    known = event.snapshot.presentation;
    if (committing || layoutHandles.editingPath) return;
    if (active && event.meta?.origin === "remote") {
      if (followEdit(before, known)) return;
      report(new Error("Someone else removed the content you were editing."));
      cancel(false);
      return;
    }
    if (active) {
      if (JSON.stringify(editor.get(active.path)) !== active.base) {
        report(
          new Error(
            "The selected content changed elsewhere; the draft was canceled.",
          ),
        );
        cancel(false);
        return;
      }
      queueDraft();
      return;
    }
    // The workspace draws after an edit made elsewhere itself: such edits can arrive faster than a slide draws (#1966).
    if (event.meta?.origin === "remote" && options.deferRemote?.()) return;
    show();
  });
  const resize = new win.ResizeObserver(() => {
    if (active?.kind === "text") positionInput();
    active?.rich?.update();
  });
  resize.observe(root);
  // The on-screen keyboard shrinks the visual viewport; keep the field being typed in visible above it.
  const keepEditVisible = () => { if (active?.input && coarse?.matches) active.input.scrollIntoView?.({ block: "center", inline: "nearest" }); };
  win.visualViewport?.addEventListener("resize", keepEditVisible);
  root.addEventListener("pointerdown", () => { pointerTaken = null; }, true);
  // FR-03: a link in the slide. A read-only canvas follows it on a click or Enter (a slide link shows its slide, any other link goes to the host's
  // `onLink`); the frame never navigates. An editable canvas keeps plain pointer clicks for editing.
  const followsLink = (event) => readOnly || event.ctrlKey || event.metaKey;
  root.addEventListener("pointerdown", (event) => {
    if (!readOnly && followsLink(event) && linkAt(event.target, root)) { event.stopPropagation(); }
  }, true);
  root.addEventListener("click", (event) => {
    const hit = linkAt(event.target, root);
    if (!hit) return;
    const focusedLink = event.detail === 0 && event.target === hit.anchor && hit.anchor.matches(":focus");
    if (!focusedLink && !followsLink(event)) return;
    event.preventDefault();
    event.stopPropagation();
    // Only a slide link or an http, https, mailto or tel address is handed on; any other address (javascript:, data:, file:) is ignored.
    if (hit.slide !== undefined) options.onLink?.({ slide: hit.slide }, event);
    else if (isOpenableLink(hit.href.trim())) options.onLink?.({ href: hit.href.trim() }, event);
  }, true);
  root.addEventListener("keydown", (event) => {
    if (
      (event.metaKey || event.ctrlKey) &&
      event.key.toLowerCase() === "z" &&
      !event.target.closest("textarea,input")
    ) {
      event.preventDefault();
      event.stopPropagation();
      event.shiftKey ? editor.redo() : editor.undo();
    }
  });
  try {
    renderFor();
  } catch (error) {
    disposed = true;
    stopDrag?.();
    active?.rich?.destroy();
    imageCropper?.destroy();
    unsubscribe();
    resize.disconnect();
    win.visualViewport?.removeEventListener("resize", keepEditVisible);
    richToolbar.destroy();
    layoutHandles.destroy();
    shapeHandles?.destroy();
    overlayTools?.destroy();
    blockControls.destroy();
    if (frame) win.cancelAnimationFrame(frame);
    root.remove();
    throw error;
  }
  const ready = Promise.resolve(doc.fonts?.ready).then(() => {
    if (!disposed && !active) show();
  });
  return {
    editor,
    ready,
    get slideIndex() {
      return slideIndex;
    },
    /** True while text or a field is being typed on the slide; such an edit goes on when someone else's edit arrives. */
    get typing() { return !!active; },
    /** Internal: draw the shown slide again without waiting for the rest of the deck's fonts (`deferRemote`). */
    showSlide() { return active || layoutHandles.editingPath ? undefined : show(undefined, true); },
    get editingPath() {
      return active?.path ?? layoutHandles.editingPath ?? blockControls.editingPath ?? null;
    },
    get layoutEditing() { return layoutHandles.enabled; },
    /** True while the crop layer is open. */
    get cropping() { return !!imageCropper?.isOpen; },
    /** True while the canvas is picking the two ends of a connector. */
    get connecting() { return !!overlayTools?.connecting; },
    /**
     * SH-06: draw a connector between two blocks or overlay shapes: click the start, then the end (Esc cancels). `route` is straight (default), elbow or curved;
     * `stroke` the line (`{ end: { type: "triangle" } }`); `onStatus(message)` hears the prompts. Returns `{ cancel(), done }`, `done` resolving with the change (or null).
     */
    connect(connectOptions) {
      if (!overlayTools) return { cancel() {}, done: Promise.resolve(null) };
      if (!commit()) return { cancel() {}, done: Promise.resolve(null) };
      richToolbar.hide();
      return overlayTools.connect(connectOptions);
    },
    /** Open the crop layer for the picture at `path` (an image block or a slide's `image`). `tool: "focus"` starts with the focal point. */
    cropImage(path, cropOptions) {
      if (!imageCropper) return Promise.resolve(false);
      return imageCropper.open(path, cropOptions);
    },
    setLayoutEditing(enabled) {
      if (!commit()) return false;
      return layoutHandles.setEnabled(enabled);
    },
    openBlockMenu: path => blockControls.open(path),
    openInsertMenu: (containerPath,index) => blockControls.openInsert(containerPath,index),
    select: choose,
    beginEdit,
    editProperties(path) {
      if (active && !commit()) return false;
      richToolbar.hide();
      const value = editor.get(path);
      if (value === undefined) return false;
      choose(path);
      openProperties(path, value);
      return true;
    },
    commit,
    cancel,
    render: (presentation) => render(presentation),
    setSlide,
    reveal,
    get textEntry() { return textEntry; },
    /** CE-20: switch how a pointer enters text editing ("click" or "dblclick") without remounting (the Studio's presets). */
    setTextEntry(mode) {
      if (mode !== "click" && mode !== "dblclick") throw new RangeError('textEntry must be "click" or "dblclick".');
      textEntry = mode;
    },
    /** FR-03: true while the canvas only shows the slide (no editing, working links). */
    get readOnly() { return readOnly; },
    /** FR-03: show the slide read only (links work, nothing edits) or editable again; redraws. */
    setReadOnly(value) {
      const next = Boolean(value);
      if (next === readOnly) return true;
      if (next && !commit()) return false;
      readOnly = next;
      root.toggleAttribute("data-readonly", readOnly);
      if (readOnly) root.tabIndex = -1; else root.removeAttribute("tabindex");
      richToolbar.hide();
      if (!active) renderFor();
      return true;
    },
    /** FR-03: move the focus to the slide itself (a keyboard user follows a slide link and goes on from the slide). */
    focusSlide() { root.focus({ preventScroll: true }); },
    get targets() { return targetMode; },
    /** CE-20: "interactive" targets (buttons in the tab order) or "passive" ones (the host draws selection); redraws. */
    setTargets(mode) {
      if (mode !== "interactive" && mode !== "passive") throw new RangeError('targets must be "interactive" or "passive".');
      if (mode === targetMode) return;
      targetMode = mode;
      if (!active) renderFor();
    },
    /**
     * LH-99: the pages the export draws the showing slide on (`count`, 1 when it does not continue) and the 0-based page previewed (`page`,
     * null while the slide is edited). The slide index does not change.
     */
    get pages() { return { count: pages?.count ?? 1, page: pages?.page ?? null }; },
    /** LH-99: preview export page `page` (from 0) of the showing slide read only, or go back to editing with `null`. */
    previewPage(page) { if (!pages) return false; if (page === null || page === undefined) return pages.close(); if (!commit()) return false; return pages.open(page); },
    setRenderOptions(next) {
      if (!commit()) return false;
      richToolbar.hide();
      renderOptions = { variables: false, ...next };
      renderFor();
      return true;
    },
    destroy() {
      disposed = true;
      stopDrag?.();
      active?.rich?.destroy();
      imageCropper?.destroy();
      richToolbar.destroy();
      layoutHandles.destroy();
      shapeHandles?.destroy();
      overlayTools?.destroy();
      blockControls.destroy();
      pages?.destroy();
      pictures?.dispose();
      unsubscribe();
      resize.disconnect();
      win.visualViewport?.removeEventListener("resize", keepEditVisible);
      if (frame) win.cancelAnimationFrame(frame);
      root.remove();
      options.propertiesContainer?.replaceChildren();
      active = null;
    },
  };
}
