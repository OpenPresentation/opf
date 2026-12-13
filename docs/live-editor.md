# Browser preview and live editing

The editor (`@openpresentation/opf-editor`) provides an embeddable SVG canvas in `@openpresentation/opf-editor/canvas`. OPF JSON remains the document; the canvas writes validated JSON Patch operations through an `EditorSession`. Draft edits render with the same SVG engine used for standalone previews. Completed edits produce one undoable change.

The published canvas covers the interactions below; complete PowerPoint feature coverage remains separate work. “Pixel perfect” is a fidelity target with specific prerequisites and remaining gaps described below.


## The whole editor in one call

`@openpresentation/opf-editor/workspace` mounts everything the sections below build by hand (the canvas, the source pane, the slide navigator and thumbnails, Present, Export, the sorter, the outline, Layout Studio, Review, Find and autosave) over one session and one fonts handle: `createOpfEditor(element, { document, catalogs, fonts })`. `@openpresentation/opf-editor/react` has `<OpfEditor>` and the hooks `useOpfEditor`, `useOpfDocument`, `useOpfSelection` and `useOpfCursor` for React 18 and 19. The chrome reads `--opf-ui-*` tokens that a `theme` option sets. The source pane tells the host where the caret is (`cursor` event: pointer, id path, selection), reveals a field without taking focus (`sourcePane.revealPath`) and draws the host's own marks (`sourcePane.setDecorations`). See [Embedding the editor](../packages/editor/docs/embedding.md) and [Theming the editor chrome](../packages/editor/docs/theming.md).

## Toolbar, presets and the web component

The editor's title bar is a toolbar of named items. `layout` picks the preset: `"embed"` is the slide alone under a compact bar (the deck's name, Undo and Redo, the slide counter, Design, Expand and Present) for a page that shows a deck, `"viewer"` is the same read-only, `"canvas"` adds the slide row, and `"full"` is the whole editor with the source pane. `toolbar: ["title", "history", "spacer", "expand"]` replaces a preset's items and order, `actions` adds the host's own buttons (Save, Share, Download), and `guardUnload`, `editor.dirty`, the `save` event (Ctrl/Cmd+S) and `editor.markSaved()` connect the editor to the host's storage. Each item can instead sit in the page's own header (`toolbar: false`, `slots: { title, history, counter, expand }`), or the host builds its own controls from the handle (`getDeckName`, `setDeckName`, `undo`, `setSlide`, `expand`) and its events (`deckName`, `slide`, `dirty`, `expand`). The bar and its parts are plain DOM with stable classes, state attributes and `--opf-ui-*` tokens for plain CSS, and an `icons` option.

The same editor is one HTML tag, `<opf-editor layout="embed" toolbar="title,history,counter,expand">` with an inline or fetched deck and `opf-deck-name`, `opf-dirty` and `opf-save` events, and a React component with `useOpfDeckName` and `useOpfDirty`. The [chrome guide](../packages/editor/docs/chrome-guide.md) walks through each task with code from runnable pages (embed, viewer, full, your own header, headless, React, the web component and styling), [Embedding the editor](../packages/editor/docs/embedding.md#toolbar-and-presets) lists every item and priority, [Styling the chrome](../packages/editor/docs/styling.md) is the contract of its classes and icons, and [The web component](../packages/editor/docs/web-component.md) covers the tag.

## Install the published packages

Use Node 24. Core, editor, PPTX, renderer and Gallery are released together at one shared version, so install them in one command and keep them on the same version (pin it with `--save-exact` once you have one). The toolbar, the presets, the save contract and the web component above are in the releases after 0.29.1. The [quickstart](quickstart.md) is the shared command-line first run:

```sh
npm install @openpresentation/opf @openpresentation/opf-render @openpresentation/opf-editor @openpresentation/opf-pptx @openpresentation/gallery
```

No paid service or provider account is required. The agent skills install with `npx @openpresentation/cli skills install`. See the [quickstart](quickstart.md) for an installed-package workflow and the [compatibility matrix](compatibility-matrix.md) for separately scoped browser and native evidence.

The editor exports in the browser (SVG through the renderer's browser entries, PPTX through opf-pptx). To export a saved presentation on a server, call `convert("deck.opf.json", "deck.pdf")` (or `convert(presentation, { format: "pdf" | "png" | "svg" | "pptx" })` for the bytes) from `@openpresentation/opf` in Node, which draws with the same engines and the bundled fonts; `open("deck.pptx")` reads a PowerPoint file back into a presentation for the editor ([OPF files in Node](node.md)).

For source builds and the Gallery host bundle, see [ecosystem development](ecosystem-development.md#editor-host-bundle-and-font-provenance).

## Embed in any browser application

Mount after the host DOM exists. The container controls width; the slide retains its aspect ratio. React and Svelte applications can mount this framework-independent API in their normal client lifecycle and destroy it on unmount.

```js
import { createCanvasEditor } from '@openpresentation/opf-editor/canvas';
import { saveDocument } from '@openpresentation/opf-editor';
import { loadFonts } from '@openpresentation/opf-render/fonts-browser';
import { gallery } from '@openpresentation/gallery';

// Copy these licensed font files into your application's static assets first.
// Use pinned, static faces; include every weight/style required by your deck.
const fonts = await loadFonts({ faces: [
  { url: '/fonts/Roboto-Regular.ttf', family: 'Roboto', weight: 400 },
  { url: '/fonts/Roboto-Bold.ttf', family: 'Roboto', weight: 700 },
  { url: '/fonts/RobotoMono-Regular.ttf', family: 'Roboto Mono', weight: 400 },
] });

const container = document.querySelector('#slide');
if (!(container instanceof HTMLElement)) throw new Error('Missing slide container.');
const canvas = createCanvasEditor(container, {
  presentation: {
    design: { theme: 'studio', fontScheme: 'roboto' },
    slides: [{ title: 'An editable presentation', text: 'Click to edit.' }],
  },
  catalogs: [gallery], // core ships no records: register the catalog the theme and font scheme above come from
  fonts,
  onCommit: ({ editor }) => {
    const { document: updatedOPF, unresolved } = saveDocument(editor);
    // Host owns storage. Surface unresolved catalog references before saving.
    if (unresolved.length) console.warn(unresolved);
    console.log(updatedOPF);
  },
  onError: error => console.error(error.message),
});
await canvas.ready;

// JSON or LLM patches also update the slide automatically.
canvas.editor.set('slides.0.title', 'Changes from another control');
canvas.editor.undo();

// On unmount:
// canvas.destroy();
// fonts.dispose();
```

`loadFonts` accepts explicit font-file URLs or `Uint8Array` data (`faces`). It uses the same bytes for Fontkit measurement and browser `FontFace` registration, awaits loading, reports failures, and exposes `dispose()` for its owned font faces; the handle's `pending` and `ensure` load the script and vendored faces a document needs, and the canvas waits for them before it renders. Cross-origin font URLs need CORS access. Load fonts once and share the handle between canvases. The canvas does not fetch fonts or catalog sources itself.

For standalone SVG export, pass the handle as `{ fonts }` to `toSvg` (`toSvg(deck, n, ...)` is slide n, `toSvg(deck, ...)` every slide); the export carries the font bytes and supplied license metadata. In a running browser canvas the registered fonts are already available, so embedding those bytes into every draft is unnecessary.

```js
import { toSvg } from '@openpresentation/opf-render/svg';
const svg = toSvg(canvas.editor.presentation, 1, { fonts, catalogs: canvas.editor.catalogs }); // slide 1: slides count from 1
```

The explicit `/svg` entry is browser safe. Browser-aware bundlers also select it for the renderer's root import. The Node root entry additionally supplies `toPng` and `toPdf`; those functions are not browser APIs.

## Save, undo and host state

Before saving, exporting, importing or navigating, call `canvas.commit()`. A `false` result means the active draft could not be committed: keep it visible, show the error and stop that action. `canvas.editor.presentation` is the committed document, not necessarily the text currently being edited. A source editor must preserve invalid raw text separately instead of silently replacing it with the last valid preview.

```js
function documentForDownload() {
  if (!canvas.commit()) throw new Error('Finish or cancel the current edit first.');
  const result = saveDocument(canvas.editor);
  if (result.unresolved.length) throw new Error('Resolve catalog references before sharing.');
  return result.document; // Referenced catalog records are embedded; the session is unchanged.
}
const unsubscribe = canvas.editor.subscribe(({ type, snapshot }) => {
  // Runs for patch, undo, redo, restore and catalog changes, not just canvas commits.
  console.log(type, snapshot.canUndo, snapshot.canRedo, snapshot.validation);
});
// Host teardown: unsubscribe(); canvas.destroy(); fonts.dispose();
```

Undo and redo belong to that same session (`canvas.editor.undo()` / `redo()`). Subscribe when synchronizing another control or a save indicator; `onCommit` alone does not cover external edits, undo or restore. Dispose subscriptions and canvases on unmount, and dispose a shared fonts handle only after its last consumer is gone.

Local persistence is optional. [`createPersistence` from `/persistence`](https://github.com/OpenPresentation/opf-editor/blob/opf-editor-v0.20.3/README.md#autosave-and-restore-rr-22) supports restore offers and explicit `flush()`. Commit the canvas yourself before an explicit save or flush; persistence stores the session, not an invalid raw source draft. Show unavailable-storage errors and retain a download path. Call `markSaved()` only after a real host save or OPF download; a preview or PowerPoint export does not preserve the complete OPF source. Destroy the persistence controller on teardown. It is not a server or collaboration service.

### Check a handoff in a fresh browser

Use the public [Playground](https://www.openpresentation.org/playground) to check that an edited slide can travel with its source file. Change a slide title, confirm **Valid OPF**, and select **Download source** in the source pane. In a fresh profile or a [separate browser desktop](https://cloudbrowser.tv/browser-in-browser), open the Playground and use **Open** to select the downloaded OPF file. Check the edited title in the preview. For an embedded editor, run the same check with the file your save handler writes.

## Export results and diagnostics

In a browser, `toSvg` returns SVG strings and `toPptx` returns bytes; pass the same `fonts` and `catalogs`, surface `onDiagnostic` notifications and catch rejected conversions. When importing with `fromPptx(bytes, { signals: true })`, inspect both `presentation` and `signals` before replacing the session. Native conversion can change unsupported features. In Node, Core `convert` instead returns `{ files, findings }`; [the Node guide](node.md) explains findings, errors and file publication. Do not treat a successful conversion as a claim of complete native fidelity.

## Exact package references

- [Editor session types](https://github.com/OpenPresentation/opf-editor/blob/opf-editor-v0.20.3/src/index.d.ts), [canvas lifecycle](https://github.com/OpenPresentation/opf-editor/blob/opf-editor-v0.20.3/src/canvas.d.ts), [portable saving](https://github.com/OpenPresentation/opf-editor/blob/opf-editor-v0.20.3/src/catalogs.d.ts).
- [Renderer entries and optional peers](https://github.com/OpenPresentation/opf-render/blob/opf-render-v0.20.2/README.md#install-what-to-add-for-what-rr-63).
- [PowerPoint export/import types](https://github.com/OpenPresentation/opf-pptx/blob/opf-pptx-v0.20.3/src/index.d.ts).

## Editing behavior

| Content or action | Current behavior |
| --- | --- |
| Titles, subtitles, plain text, simple numeric values | One click enters editing with the caret at the clicked character (editor 0.10.2); press-drag selects a range; while editing, double-click selects a word and triple-click a paragraph. Focus a target and press Enter, Space or F2 to edit with all text selected. See *Text entry gestures* below. |
| Table headers and string/number cells | Inline editing; numeric cells keep their numeric type. |
| Lists, charts, metrics, quotes, code, timelines, rich text payloads | Select the object and edit its existing scalar fields in a floating form; valid drafts render immediately. A timeline event's `status` (`done`, `current`, `planned`) is a menu, not free text. |
| Images | Edit source/alt fields; replace with a local PNG/JPEG/GIF/WebP file up to 20 MB. External sources still require a host image resolver. |
| Shapes | **Insert shape** (or **Add content > Shape**) opens PowerPoint's gallery with a search by name and common words; a selected preset shape shows its yellow adjust handles on the slide (drag, arrow keys, Escape) and a **Selected shape** section edits its preset, fill, line, style, effects, rotation, text and alt text. A shape can be placed in the layout or **On the slide** as an overlay, which has a frame to move and resize, stacking and Delete, and **Connect** draws a connector between two blocks or shapes (route, ends, sites and arrowheads in the section). Each edit is one undoable change. See [shapes](shapes.md#editing-shapes). |
| Icons | Select a list entry, a metric or a group (in the Studio, a selected group block) and open **Choose icon…** in its Content panel: search the registered icon sets by name and keyword (all sets or one), pick the deck's own icons, or paste an SVG (stored in the deck's `icons` under a name, refused with the validator's message when it cannot be an icon), or **Remove**. Each choice is one undoable change. A host registers the sets (`galleryIconSets(fetchIcons(url))` of `@openpresentation/gallery/icon-sets`, over the package's `dist/icons/` files it serves); the editor bundles none, and the picker reads the path data of the icons on the page it shows. |
| Collections | Add or remove the last item, subject to OPF schema validation. Empty structured collections may need authoring through source. |
| Dynamic layout | Text edits recompose the slide through shared geometry; row/column/grid controls remain in the demo inspector. |
| Undo and cancellation | Blur or Ctrl/Cmd+Enter commits plain text; Escape cancels; property forms have Apply/Cancel. |
| Changes elsewhere | Unrelated edits are preserved; a changed selected payload cancels the stale local draft instead of overwriting it. This is conflict protection, not a distributed collaboration protocol. |
| JSON editing | The demo Source view previews valid JSON beside the source; Apply records the document replacement. Invalid drafts retain the last valid preview. |

`createCanvasEditor` accepts an existing `editor` session or a `presentation`, plus `slideIndex`, `fonts` (the renderer's fonts handle), `renderOptions`, `textEntry` (`'click'` by default, or `'dblclick'`), an optional empty `propertiesContainer` to dock forms outside the slide, and callbacks `onSelect`, `onDraft`, `onCommit`, `onCancel`, `onRender`, and `onError`. The returned object exposes `editor`, `ready`, `select`, `beginEdit`, `editProperties`, `commit`, `cancel`, `setSlide`, `setRenderOptions`, `setLayoutEditing`, `render`, and `destroy`. `commit()` and setters return false if a draft cannot be committed. Avoid using public `render(presentation)` as a second source of truth; normal document changes should flow through the session.

## Text entry gestures

Editor 0.10.2 follows the PowerPoint and Google Slides convention. Hover outlines a text target. A single press (mouse, pen, or a touch tap) on editable text selects the box, starts inline editing and puts the caret at the nearest character boundary to the pointer, including in wrapped, multi-line, centered, right-aligned, right-to-left and CJK text. Press and drag selects the range from the press point to the release point and never moves the box. While editing, a native double-click selects a word, a triple-click a line or paragraph, and a click elsewhere moves the caret. Clicking a different text target commits the current edit (an invalid edit still refuses) and enters the new target in the same click. Rich text uses the same gestures through its own pointer mapping.

Keyboard entry keeps the replace convention: focus a target and press Enter, Space or F2 to edit with **all** text selected; `canvas.beginEdit(path)` does the same. Escape leaves editing and keeps the box selected. Images, video, charts and other non-text targets are unchanged: a click selects and a double-click opens their properties. Layout handles and block controls keep their own pointer handling.

`createCanvasEditor(container, { textEntry: 'dblclick' })` keeps the older two-step gesture (a click selects, a double-click enters), but the double-click now places the caret at the pointer instead of selecting everything. Tests and hosts that used `dblclick()` and then relied on all text being selected should enter with the keyboard (focus the target, press Enter) or select explicitly; on the default canvas `dblclick()` now places the caret and selects the word under it. Carets are resolved from the traced SVG glyphs (each rendered line carries its source range) and converted to offsets in the input value, so CRLF sources, tabs and wrapped whitespace map exactly; real operating-system IME and bidi caret behavior are not verified.

## Fidelity contract and remaining work

The same document, renderer version, dimensions, font bytes, and measurement provider produce the same SVG geometry in read and edit modes. Inline editing retains the actual SVG glyphs beneath a transparent native input; the input supplies the caret and selection. Browser regression checks compare draft text positions to standalone SVG rendering.

That is not a promise of identical raster pixels across browser engines, operating systems, or PowerPoint. Native caret/selection wrapping can differ from shaped SVG text, especially for mixed scripts, rich text, or unusual font features. Browser anti-aliasing and native PowerPoint typography also differ. Without a measurement provider the renderer uses deterministic estimates, which are not sufficient for a high-fidelity claim.

Still needed for the requested complete editor:

1. Continuous mixed-style typing and calibrated caret positioning, bidi/IME/vertical-script coverage. Rich text selection, formatting, links, and selected-text replacement are available through the [SVG formatting toolbar and range API](rich-text.md).
2. More placement constraints and specialized interactions for blocks in fixed cells and individual object geometry. **Add content** and **Arrange** already support the insertion, duplication and deletion described below, track resizing, sibling block dragging, and moving complete blocks between existing groups or slides.
3. Full visual implementations for specialized charts, media playback, image crops/effects, theme chrome, and every catalog preset. Generic property editing does not imply complete renderer support.
4. Approved screenshot baselines across representative fonts/layouts/browsers, vertical metric tests, and native PPTX comparison/embedding work.
5. Broader font-family/script coverage and independently loadable font packs; the current base and Office substitute packs do not cover every requested font. Published packages, documentation examples and installed-package browser CI already exist.

Google Fonts supports browser loading through its CSS API, and its repository permits self-hosting subject to each font's license. The OPF fidelity path uses pinned files for reproducibility instead of depending on whichever variant a hosted stylesheet returns. Keep the font's accompanying license. Sources: [Google Fonts CSS API](https://developers.google.com/fonts/docs/css2), [Google Fonts files and licenses](https://github.com/google/fonts/blob/main/README.md).

The [font roadmap](plans/font-roadmap.md) covers the starter Office substitutes and remaining families.

## Verification

`pnpm demo:editor` builds the playground and `/canvas-tests.html`. The browser harness exercises real font registration, live drafts, text-position parity, one-step undo, cancellation, external edit conflicts, number validation, table cells, structured payloads, collection changes, and cleanup. Node tests cover escaped field paths, typed values, immutable drafts, font loader failures and aborts. The renderer's 126-deck corpus and the coordinated CI's pinned furniture PNG baseline are separate checks. Current installed-package and browser results are recorded in the [compatibility matrix](compatibility-matrix.md); neither those checks nor historical rasters establish general native Office parity.

## Copy, paste, files, and galleries

The demo's **Copy OPF** dialog exports the whole presentation, the current slide with its design/catalogs/assets, or the selected JSON value. Choose readable JSON, compact JSON, or a Markdown code block for an LLM. The slide toolbar and selection inspector offer direct shortcuts. If clipboard permission is unavailable, **Select all** provides a manual copy fallback.

**Add OPF** accepts a document, one slide, a slide array, a JSON value, or a single fenced JSON/OPF block. Paste into its text box, choose a `.opf`/`.json` file, drop a file on the editor, or load a public JSON URL. Preview first, then insert after the current slide, open a presentation, or replace selected content. Imports are validated and create one undo step. Normal copy/paste inside text fields remains native. Outside text fields, Cmd/Ctrl+V opens import review; Cmd/Ctrl+Shift+C opens Copy OPF; Cmd/Ctrl+O opens file import.

**Browse galleries** includes 854 examples generated from the sibling PPTX.gallery checkout and a separate live PPTX.gallery registry. Search by name, category, or description. Select an entry to preview, copy its OPF, or insert it. **Manage galleries** adds/removes custom registry URLs; custom sources persist in this browser's local storage. Host defaults are defined in `opf-editor/examples/galleries.json`. The bundled snapshot is regenerated by `pnpm demo:editor`; it does not update in the background. Some presets are minimal definition examples rather than completed presentation slides.

Public PPTX.gallery detail links for layouts, colors, typography, themes, charts, backgrounds, narratives, blocks, and image treatments can be entered in the URL tab. Other sites should expose a direct OPF document or a registry JSON endpoint. Cross-origin servers must enable CORS. Requests omit credentials and referrers, are cancelable, and cap responses at 20 MB. A registry item's URL must stay on the configured origin; explicitly load another origin's URL when intended. The editor does not scrape arbitrary HTML pages or automatically load external fonts/catalog sources.

A custom registry can mix inline OPF and relative document URLs:

```json
{
  "name": "Team slides",
  "items": [
    { "id": "intro", "name": "Introduction", "category": "Team", "opf": { "slides": [{ "title": "Hello" }] } },
    { "id": "metrics", "name": "Metrics", "opfUrl": "./metrics.opf.json" }
  ]
}
```

Imported documents should embed the catalog records and assets they use. Inserting slides copies their records with core `copySlides`: groups match by `source`, an identical record is reused, a differing `custom` record is renamed `<id>-2` and a differing catalog revision moves into `custom` as `<id>-2`, so the inserted slides look the same and the existing slides stay intact. It does not merge presentation-level speakers, organizations, or narrative metadata into the current deck. Open as a presentation to retain the complete source document.

The reusable npm APIs are browser-safe and independent of the demo UI:

```js
import { parseOpfTransfer, serializeOpfTransfer, prepareOpfImport } from '@openpresentation/opf-editor/transfer';
import { loadOpfGallery, loadOpfGalleryItem } from '@openpresentation/opf-editor/galleries';

const markdown = serializeOpfTransfer(editor.presentation, {
  scope: 'slide', slideIndex: 0, format: 'markdown',
});
const parsed = parseOpfTransfer(markdown);
const result = prepareOpfImport(editor.presentation, parsed, {
  mode: 'insert', slideIndex: 0,
});
// Host previews result.presentation before applying this single undoable change.
editor.applyPatch([{ op: 'replace', path: '', value: result.presentation }], {
  source: 'import', rejectInvalid: true,
});

const gallery = await loadOpfGallery('https://example.com/registry.json');
const presentation = await loadOpfGalleryItem(gallery.items[0], { gallery: gallery.url });
```

Both gallery functions accept an `AbortSignal` and an injected `fetch` for host integrations and tests. Import/copy tests cover format round trips, invalid inputs, conflicting IDs and references, source isolation, and one-step undo; the generated 854-example snapshot is checked through insertion and SVG rendering.

## All OPF properties

**All properties** opens the schema-driven workspace beside a live SVG preview. Use Presentation, Current slide, Selection, or Design to navigate; add optional fields, select structured value forms, edit arrays/maps, and Apply a validated change with one undo step. Click content in the preview to locate its field. Nonvisual metadata remains part of the OPF document. A dirty draft must be applied or discarded before closing.

The `/schema` and `/schema-inspector` npm exports provide the reusable model and DOM inspector. `createSchemaInspector(container, {editor, path, onDraft})` exposes `navigate`, `commit`, `reset`, `destroy`, and read-only `presentation`/`dirty` getters. Use `onDraft` to render valid previews. The companion gallery `/spec` reference indexes the same 604 property definitions, and `/editor` embeds the shared browser build.

See [spec coverage](plans/spec-editor-coverage.md) for the distinction between complete field discovery and the remaining WYSIWYG rendering work.

## Create, duplicate and delete content

Use **Add content** in the editor toolbar, or the canvas button in Arrange mode. Choose a content kind, destination and insertion position. Starter content covers text, lists, charts, tables, metrics, quotes, code, timelines and groups. Image insertion accepts a local PNG/JPEG/WebP file or a source; local files are embedded as data URLs. Video insertion stores a source, but playback and native video export remain separate work. Source URLs and asset references still need the host's supported asset-resolution behavior.

Arrange handles also offer **Duplicate**, **Delete**, **Add after** and, for groups, **Add inside**. Duplication copies the complete content subtree while retaining asset references. Deletion prunes empty ancestor groups or their named region, preserving the slide and its metadata. Removing the last root block leaves a valid empty slide. Every operation preflights the complete candidate with the shared renderer and commits one undo step; stale forms are dismissed and strict overflow fails before mutation.

Adding to implicit root content or a named-region leaf converts existing payloads into explicit blocks in the renderer's canonical field order. Headings, notes, design, metadata and neighboring regions stay intact. Named regions are kept in their existing positions; choose one as the destination. Existing composition weights remain attached to positions, so insertion/deletion can change which content occupies a weighted slot.

```js
import {
  prepareBlockInsert, prepareBlockDuplicate, prepareBlockRemove, createContentBlock,
  listBlockContainers,
} from '@openpresentation/opf-editor/layout';
const containers = listBlockContainers(editor.presentation, {includeImplicit: true});
const prepared = prepareBlockInsert(editor.presentation, containers[0].path,
  createContentBlock('table')); // omit index to append
// Render prepared.presentation with your intended fonts before applying.
editor.applyPatch(prepared.patches, {rejectInvalid: true});
// Duplicate/remove take complete paths such as /slides/0/blocks/1.
// canvas.openInsertMenu(containerPath?, index?) opens the browser palette.
```

The headless helpers return `{presentation, patches, path, changed}` and include expected-value guards. Preserve those guards when applying patches. They need no browser, AI provider, account or hosted service. These helpers are published in editor 0.8.0; use the coordinated versions above and check installed exports when working with older packages. `/create-tests.html` and its installed-package equivalent exercise creation, image bytes, regions, duplication, deletion, strict-fit rejection, keyboard focus and undo.
