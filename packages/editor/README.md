# OPF Editor

Unfinished prepared shaping work is preserved in the [September 15 roadmap](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/packages/editor/docs/roadmap-shaping-20260915.md); it is not part of the published runtime.

## Embed the editor (CE-06)

One call mounts the whole editor, over one session and one fonts handle: the source pane, the canvas, the slide row, Present, Export, the sorter, the outline, Layout Studio, Review, Find and autosave, each part optional.

**Quick start: a deck in a card.** The `embed` layout is the slide alone under a compact bar (the deck's name, Undo and Redo, the slide counter, Design, Expand and Present), for a page that shows a deck:

```js
import "@openpresentation/opf-editor/styles.css";
import { createOpfEditor } from "@openpresentation/opf-editor/workspace";
import { gallery } from "@openpresentation/gallery";
import { loadPreviewFonts } from "@openpresentation/opf-render/preview-fonts";

const editor = createOpfEditor(document.querySelector("#card"), {
  document: deck, catalogs: [gallery], layout: "embed",
  fonts: loadPreviewFonts("/opf-fonts/"),   // npx opf-preview-fonts public/opf-fonts
});
editor.on("deckName", ({ name }) => (label.textContent = name));
```

The bar is a list of named items (`toolbar: ["title", "history", "counter", "spacer", "expand"]`), and each item can sit in your own header instead (`toolbar: false`, `slots: { title, history, counter, expand }`) or be replaced by your own controls through the handle (`getDeckName`, `setDeckName`, `undo`, `setSlide`, `expand`, `markSaved`) and its events (`deckName`, `slide`, `dirty`, `save`). The same editor is a tag (`<opf-editor layout="embed" toolbar="title,history,counter,expand">`), a React component and a Svelte store. [docs/chrome-guide.md](docs/chrome-guide.md) walks through each task with code from eight runnable pages in [`examples/chrome/`](examples/chrome) (`pnpm run build:chrome-examples`, then open `artifacts/chrome-examples/index.html` from a static server): the presets and the bar of each, choosing and ordering items, items in your own header, headless, renaming, expand, unsaved changes and Ctrl/Cmd+S, host buttons, restyling with the layered stylesheet and tokens, the web component, React and Svelte, and an iframe.

**The whole editor in one call.**

```js
import "@openpresentation/opf-editor/styles.css";
import { createOpfEditor } from "@openpresentation/opf-editor/workspace";

const editor = createOpfEditor(element, {
  document,                          // an OPF object or its JSON text, or `session` to adopt one
  catalogs: [gallery],
  fonts,                             // the renderer's fonts handle, a lease { fonts, release }, a promise or a function of either
  persistence: { key: "my-deck" },   // optional autosave and restore prompt
  theme: { colorScheme: "auto", tokens: { accent: "hsl(262 60% 38%)" } },
  onChange: ({ document }) => save(document),
});
await editor.ready;
editor.setView("outline");
editor.destroy();
```

From React 18 or 19 (StrictMode-safe, renders an empty container on the server):

```jsx
import { OpfEditor, useOpfDocument } from "@openpresentation/opf-editor/react";

<OpfEditor document={deck} fonts={loadFonts} catalogs={[gallery]} theme={theme} onEditor={setEditor} />;
const document = useOpfDocument(editor); // also useOpfSelection(editor), useOpfCursor(editor), useOpfEditor(options)
```

A source-only host (`layout: "source"`, or `slots` with only `source`) loads no renderer: the slide parts and the renderer are one chunk the entry point imports on demand, only for a layout that shows slides (measured with esbuild: 1,914 KiB minified up front for a source-only host, against 3,086 KiB before; the bare source pane is 1,728 KiB). `editor.setSourceText(text, { format })` loads raw text (a file as read, a draft that does not parse) into the pane without converting it, and `@openpresentation/opf-editor/exact-source` exports the writer that puts an edited document back into its JSON text with the author's bytes (`updateJsonSource`, `createSourceMemory`).

[docs/embedding.md](docs/embedding.md) lists the layouts, `panels`, `slots` (your own arrangement), every option, the handle, the events and the React bindings; [docs/theming.md](docs/theming.md) is the token contract (surface, text, accent, border, radius and font, light and dark) and the `theme` option. `examples/playground.js` is a thin user of it.

[docs/review-and-app-parts.md](docs/review-and-app-parts.md) covers what an app can add: suggested changes, comparing and merging versions, history, edit rules, the app's own pictures, plain forms, links that carry a deck, and editing diagrams from code.

## The Studio (CE-20)

`createOpfEditor(element, { layout: "studio" })` is the Presentation and Slide Studio, a Figma Auto Layout-style editor over the same parts: a filmstrip on the left, the slide in a zoomable viewport with selection, drop lines and track dividers, a Design panel bound to the selection, Insert by kind and + Slide by layout, the source as a split synchronized both ways, Present, a context menu, a shortcut sheet (`?`) and one undo history. Slides stay auto-layout: no free positioning. `layout: "playground"` arranges the same editor for first contact, and `editor.setLayout("studio" | "playground")` switches in place.

```js
const editor = createOpfEditor(element, { layout: "studio", document, catalogs: [gallery], fonts, studio: { hostPanels: [{ id: "agent", label: "Agent", mount(el) {} }] } });
editor.selection;               // [{ key, path, idPath, kind }]
editor.commands.run("studio.group");
```

React: `<OpfEditor layout="studio" hostPanels={[{ id, label, render }]} />`, `useOpfSelection(editor)` and `useOpfCommands(editor)`. [docs/studio.md](docs/studio.md) has the shell, the keyboard map, the API and the known limits; `examples/studio.html` (built by `pnpm run build:playground`) tries it.

## Install the editor and optional export dependencies (RR-63)

`@openpresentation/opf-render` is an optional peer of the editor, and from render 0.16 its heavy pieces are optional peers too, so install only what you use. The editor itself draws with `@openpresentation/opf-render/svg` and loads fonts with `/fonts-browser`, which need nothing else. Add:

| You use | Also install |
| --- | --- |
| The canvas, the preview, SVG downloads in a browser (the host serves its own font files) | nothing |
| `loadFonts` from `/fonts-node` (a server, a test, a build script such as `pnpm run build:playground`) | the font packages of the pack: `@expo-google-fonts/roboto` and `roboto-mono` for `base`; also `arimo`, `caladea`, `cousine`, `gelasio`, `tinos` and `noto-sans` for `office`; a script face (`scripts: 'auto'`) needs its `@expo-google-fonts/noto-*` package. A missing one fails with `font-resource-unavailable` and names it |
| `toPng` / `toPdf` from the Node entries (`/png`, `/pdf`) | `resvg-napi` (and `sharp`, `pdf-lib` as the renderer's README says); a missing one fails with `converter-missing` |
| `convert` PDF (vector), PNG, SVG | nothing: the browser entry `@openpresentation/opf-render/export-browser` imports no converter |
| `convert` raster PDF (`raster: true`) | `pdf-lib`, imported by the page and passed as the `pdfLib` option (`import * as pdfLib from "pdf-lib"`); without it the conversion rejects with `converter-missing` |

```js
const pdfLib = await import("pdf-lib");
await convert(editor.presentation, { format: "pdf", raster: true, pdfLib, fonts });
```

The playground imports `pdf-lib` for you when its raster PDF choice is used.

## OPF 0.15: catalogs from the host, backgrounds and image blocks (FA-23)

The release after 0.14.2 moves the editor onto core 0.15 (a breaking, clean spec: no migration). See `changes/fa-23-opf-0-15.md`.

- **Catalogs come from the host.** Core ships no catalog records; the editor library imports no catalog data either. The host registers its catalogs once, on the session, and the editor hands that one list to core (resolution, validation, `embed`, `copySlides`, `updateFromCatalog`), every picker, the canvas renderer and the exports:

  ```js
  import { createEditorSession, saveDocument } from "@openpresentation/opf-editor";
  import { gallery as defaultCatalog, catalogDisplay } from "@openpresentation/gallery"; // the host app's choice, not the library's

  const editor = createEditorSession(doc, { catalogs: [defaultCatalog, acmeCatalog] }); // the first is the host default
  editor.catalogs;                      // the frozen list; editor.setCatalogs([...]) replaces it (one "catalogs" event)
  const { document } = saveDocument(editor); // core embed: every referenced record embedded once, renders with no catalog
  ```

  `mergeCatalogs(...lists)` is the one merge (the session's list first, the first catalog per `source` wins); `catalogsFor(editor, options)` is the list for one call. Pickers list core's `catalogRecords` and write the reference it gives, `id` or `name:id`.
- **Save and export embed.** `prepareSave`/`saveDocument`, `serializeOpfTransfer` (presentation and slide scope) and `convert` (`/export`) call core's `embed`; the playground's OPF download and PPTX export do too.
- **Paste** (`prepareOpfImport`, insert mode) uses core's `copySlides`: groups match by `source`, identical records are reused, and the result's `renamed` (`custom-conflict`, `catalog-revision`, `group-name`) and `addedGroups` tell the user what changed.
- **Update from catalog** is an explicit action: `checkCatalogUpdates(presentation, { catalogs })` lists the embedded records whose catalog record differs, and `applyCatalogUpdate(editor, { refs })` applies only the approved ones as one undoable step. The design panel's `catalog` section runs both and lists the `opf/unresolved-reference` and `opf/undeclared-catalog` findings (`referenceFindings(editor.validation)`).
- **Editing a catalog's record forks it.** An edit of a layout, theme, color scheme or font scheme embedded under `catalogs.default` or a named group (from a panel, Properties, Source or any `applyPatch`) moves it into `catalogs.custom` as `<id>-custom` (or the id in `meta.forkIds["<group>:<kind>:<id>"]`), rewrites every reference to it and drops the original, in the same undo step. The change and the session event carry `forked` and a `notice` ("… is now this presentation's own; it no longer receives catalog updates"); approved catalog updates and `moveToCustom` change records in place (`meta.catalogRecordEdit: "in-place"`). `moveToCustom(editor, { group, kind, id }, { id })` is the explicit form, offered for `opf/catalog-record-not-in-source`. Opening a document is not an edit: use `replaceDocument` (next bullet).
- **Opening a document: `replaceDocument`.** `editor.replaceDocument(input, meta?)` puts exactly `input` (a parsed document, JSON text or bytes) in the session as ONE undoable change: Undo restores the previous document, Redo the new one, and nothing under `catalogs.default` or a named group is forked into `catalogs.custom`, even when the two documents embed the same record ids with different content (two examples published at different times). Use it for a host's example menu, File > Open, "start over" and restoring a stored copy; keep `applyPatch` for edits, because an `applyPatch` that replaces the root IS read as an edit of the records the documents share and forks them. It validates like any edit (`meta.rejectInvalid` or the session option refuses an invalid document and changes nothing), accepts the usual `meta` (`source` defaults to `"replace-document"`; the `patch` event carries `meta.replaceDocument: true`) and returns the change; it always records one undo step, also for an equal document. The editor's own File > Open (the playground's Import dialog, "Open as a presentation"), the gallery handoff and `createPersistence`'s `restore()` use it.
- **Backgrounds** take a picture as `{ image: { src, alt, fit, focus, opacity, recolor, overlay } }` (fits `cover`, `contain`, `stretch`, `tile`) and the image-source shorthand, on the deck and on a slide. **Image blocks** carry their own fit, focus, treatments and placement (`/image-options`, the panel's `image` section): a full-bleed photo is a background, a picture beside the content is a placed image block. `design.image.fit` is the default fit of image blocks.

Editor 0.15.0 uses core `^0.15.1` and the optional renderer peer `^0.15.0`. Install renderer and PPTX 0.15 together for the coordinated canvas and export workflow. The shared APIs are core's `validate`, `Finding`, `resolveSlideContext` and the catalog helpers above, and the renderer's `loadFonts()` handle passed as `fonts` to the canvas, export, composition and pagination. Historical version changes are recorded in `CHANGELOG.md`.

Version 0.8.0 required `@openpresentation/opf` ^0.11.0, renderer ^0.9.0, and PPTX ^0.9.0. Named ColorRefs (scheme slots, roles, and `var:<id>`) paint through the published renderer and hex-resolve on export. Payload ids share the slide id namespace for pagination and transfer. Native `schemeClr`, theme write, and `p:hf` remain out of scope.

This checkout supports Node 22 or later (`engines.node` `>=22`; CI tests Node 22, 24 and 26). Versions 0.7.0 to 0.11.2 declared `24.x`, so npm on Node 22 or 26 silently installed an older release instead (RR-20); upgrade past 0.11.2. Use `.nvmrc` (Node 24) for local development. Earlier published versions retain their original engine declarations. Browser entrypoints remain browser-safe; native application compatibility is verified separately.

Version 0.7.0 forwards effective title alignment and shared outline placement options through composition and explicit pagination. Use the same fonts handle (and `textRasterPadding`) in canvas rendering and export. Accepted rich-text trace origins support selection, caret placement and undo. See the [source contract and limits](https://github.com/OpenPresentation/opf/blob/f94125a1ff95bf0974a055fe1c081d348dad54f2/docs/plans/text-placement.md); native PowerPoint fidelity remains separate.

Embeddable local editor primitives for Open Presentation Format documents. The package turns traced `@openpresentation/opf-render` SVG output into JSON-path-aware edits, validates OPF after each change, and records undo/redo as JSON Patch operations.

### Reusable JSON control (0.7.0)

Version 0.7.0 exposes `mountJsonCodeEditor` from `@openpresentation/opf-editor/json-editor` and `getJsonFieldContext` / `replaceFieldOption` from `/json-options`. Earlier published version 0.6.0 does not include these exports. They extract the code editing and contextual choices already used on openpresentation.org, so hosts can reuse them without replacing their surrounding UI.

```js
import { mountJsonCodeEditor } from '@openpresentation/opf-editor/json-editor';
const control = mountJsonCodeEditor(container, {
  code: source,
  label: 'OPF JSON document',
  lineNumbers: true,
  catalogs: editor.catalogs, // the host's Catalog[] (for example [defaultCatalog])
  onChange: nextSource => receiveDraft(nextSource),
  onError: error => showError(error),
});
// After a preview edit, send the updated source back through the same control.
control.update(nextSource);
// On unmount:
control.destroy();
```

The host owns the source draft, OPF validation, slide preview, persistence and session history. `onChange` includes invalid JSON while typing; keep the last valid preview until the draft validates. `update` applies external source without emitting `onChange` or creating a local undo step. It preserves unrelated edits through CodeMirror's history mapping; it is not a collaboration/conflict-resolution protocol. Importing either entrypoint does not require a DOM; mounting requires an existing browser container.

The control provides indentation, paired quotes/brackets, folding shortcuts, search, undo/redo, JSON syntax diagnostics, multiple cursors and explicit formatting (`Shift+Alt+F` or `Cmd/Ctrl+Shift+F`, also while the JSON does not parse). Its keys follow VS Code (see Keyboard below). Enter at the end of a nonempty string array item supplies indentation, quotes and commas. Other Enter positions use ordinary JSON indentation. Source offsets are UTF-16 in the original authored string. Existing CRLF, CR and LF spellings survive ordinary edits and undo; new typed lines use the first existing separator. Paste retains the text delivered by the browser clipboard event. Explicit formatting deliberately standardizes whitespace, preserving JSON values and numeric lexemes.

Press `Alt+Shift+O` (and, with `completions` off, `Ctrl+Space`) to open the choices of the categorical property or value at the caret; clicking a value only places the caret. Records the document embeds come first, then those of the catalogs the host passes as `catalogs` (`Catalog[]`, the session's registered list); there are no built-in records. The actual schema supplies enums and booleans. Prose and extension fields do not gain menus just because their keys resemble schema fields. External catalog URLs are not fetched. `setCatalogs(list)` replaces the host's catalogs and closes stale choices. Supply `onOptions(left?, top?)` to retain an existing menu UI.

In OPF 0.19, layout choices change only the template reference and preserve authored content. Empty regions remain available for explicit insertion; choosing a template does not invent blank payloads. The JSON field menu groups templates by intent and describes their supported regions. Hosts apply `replaceFieldOption` or `fieldOptionEdit(context, value)` as one undoable edit and check that `context.source` is still current.

Run `pnpm run test:json` and `pnpm run test:json-browser` for the focused model and offline browser checks. The browser runner also accepts a report path followed by a clean installed consumer directory. These checks cover the JSON control; renderer, native PowerPoint and production adoption remain separate acceptance steps.

Version 0.7.0 uses core 0.10.0 and renderer 0.8.0. Code source/metadata edits preserve line endings, literal tabs and cancellation/undo through accepted trace targets. Committed preview uses shared quote/code geometry; the active source textarea uses native browser editing. `paginateSlide` records a one-page readability-policy change in undo history, and an unchanged repeat is a no-op. Coordinated examples use PPTX 0.8.0 for exact code source/metadata recovery. Native formatting, font theme and geometry are not restored; quotes still import as editable text blocks with structure and readability-policy loss.

## Source pane (RR-98)

`createSourcePane` from `@openpresentation/opf-editor/source-pane` is the OPF source as JSON, YAML or Markdown, with the file name, the format menu, Format, Copy and Download, line numbers and the findings under the code. It is plain DOM and builds on `mountJsonCodeEditor`, `exact-source` and the field menu of `/json-options`; it adds no second editor and makes no network request.

```js
import { createSourcePane } from '@openpresentation/opf-editor/source-pane';
const pane = createSourcePane(container, {
  editor,                       // the editor session: every edit goes through editor.applyPatch
  name: 'deck',                 // shown as deck.opf.json; spaces and slashes become "-"
  onRename: name => save(name),
  format: 'json',               // 'json' | 'yaml' | 'md'
  onFormatChange: (format, previous) => remember(format),
  source: authoredJson,         // optional: the JSON bytes to keep (formatting, escapes, key order)
  findings: report.findings,    // or getFindings: () => validate(...).findings; default: the session's validation
  onFindingSelect: (finding, line) => reveal(finding.path),
  onCopy: file => clipboard.write(file.text),          // default: navigator.clipboard.writeText
  onDownload: file => saveAs(file.filename, file.text), // default: a Blob link named <name>.opf.<ext>
  density: 'comfortable',       // 'touch' makes the controls 40px
  readOnly: false,
  completions: true,            // live property and value suggestions while typing JSON (default true)
});
pane.setFormat('yaml'); pane.focusPath('/slides/1/title'); pane.getText(); pane.destroy();
```

Methods: `replaceDocument(document, { source?, format?, name?, meta? })` (below), `setSourceText(text, { format?, name? })` (raw text as the whole source, without converting it: true when it applied, false when it stays a draft with its problems), `setFindings(list | null)`, `setFormat(format)`, `focusPath(pointer)` (moves the cursor to the line of a JSON Pointer in any format, found with core's `locate`), `getText()`, `getCursor()` and the `onCursor` option (the path under the caret), `revealPath(pointer | range, { focus?, select?, align?, flash?, part? })` (scrolls without moving the caret or the focus), `setDecorations(list, { group? })`, `clearDecorations(group?)` and `getDecorations(group?)` (a host's own marks, by path or range; see "The source pane's hooks" in [docs/embedding.md](docs/embedding.md)), `refresh()`, `setName`, `setDensity`, `setReadOnly` and `destroy()`. A finding is `{ path, message, severity, line? }` (core `Finding` objects fit). Rows show the path in mono and the line at the right; a click moves the cursor and calls `onFindingSelect`.

- **Opening a document: `pane.replaceDocument(document, { source, format, name })`.** Loading an example or a file into the pane (never by writing its text into the code editor, which the pane applies as a typed edit and forks the catalog records the two documents share) calls `editor.replaceDocument`: one undoable change, no catalog record forked. `document` is a parsed document or JSON text; `name` is the file name. `source` is the text the document was read from, in any of the three formats: the pane shows it as written (the JSON's formatting, the YAML's comments, the Markdown's layout) when the pane is in that format, and core's rewrite of the document otherwise. `format` (`"json"`, `"yaml"` or `"md"`) says which format `source` is; left out, it is inferred as the first of JSON, the pane's format, YAML and Markdown that reads as exactly this document (a `source` that reads as no format, or as another document, is ignored; an unknown `format` throws a `TypeError` before anything changes). The original text of a format other than the one shown is kept too: switching the pane to it shows those bytes, not a rewrite. Undo and Redo bring back each document's text exactly in the format shown (the opened text as written, the replaced document's text as it was, including YAML comments), so one Undo returns to the document and the text the visitor had. The pane keeps the last 8 such texts, which are also what a later load of the same document shows. A refused document throws (`invalid-opf-edit`, with `issues`) and changes nothing, and works in a read-only pane. A diff typed or pasted into the pane is still an edit, and editing a catalog record in it forks the record.
- **Keyboard Undo and Redo in the pane (one model).** Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z (Ctrl+Y) work in two layers, in this order. First CodeMirror's history, which holds only the text typed in the pane since its last whole-document change (a `replaceDocument`, or a session Undo, Redo or restore, each of which clears it because the typed edits no longer fit the text). When that has nothing left, the key steps the session over a whole-document replace, exactly as its Undo and Redo do, so the text comes back byte for byte: Undo steps back over the nearest `replaceDocument` together with the pane's own edits typed on it (the typing was already undone, step by step, by CodeMirror's history); Redo steps forward over the replace. The key never reaches over an edit made elsewhere (the canvas, a panel): Undo stops at it, and the host's Undo button (or `editor.undo()`) undoes that edit, after which the key reaches the load again. A read-only pane takes neither key. `mountJsonCodeEditor` exposes the same seam as `historyFallback: { undo(), redo() }` (answer `true` when you did something) plus `resetHistory()` and `undoDepth()` on the control.
- **JSON is canonical** and keeps the author's bytes: a YAML or Markdown edit rewrites only the changed JSON tokens (`exact-source`), and Undo restores the exact spelling. The writer is a public entry point, `@openpresentation/opf-editor/exact-source`: `updateJsonSource(source, document, memory?)` returns `source` with only the changed values rewritten (indentation, key order, escapes and line endings kept; the whole document is written out only when an edit in place cannot reproduce it), `createSourceMemory()` gives a document its own memory of authored spellings (so a value that comes back with Undo comes back as it was written), and `findDuplicateKey(source)` finds a key JSON.parse would silently collapse. A host that keeps the JSON text of a deck itself uses it instead of a JSON token parser of its own.
- **YAML and Markdown** are core's browser-safe converters, `@openpresentation/opf/yaml` and `/markdown`. Switching format writes the session's document in the new format. An edit parses back to the document and reaches the session as one `replace` patch, after a short delay (`applyDelay`, default 250 ms) so one burst of typing is one undo step. A syntax error, or an OPF rule the session refuses, is listed with its line and never reaches the document; Undo, Redo and outside edits replace a draft that did not parse.
- **Nothing is lost silently.** Markdown writes what its dialect has no syntax for (a `design`, nested groups) as YAML in `opf-slide` and `opf-block` fences; each such part is a warning finding with its JSON Pointer and reason. An edit made elsewhere (on the slide, in the design controls, by a tool) is written into the YAML the author wrote: only the lines of the changed values change, and comments, blank lines, key order and quoting stay. A comment goes only with the entry it stands in or right above, and the pane says how many went. In Markdown a slide that did not change keeps its text, wherever it moves, and so do the separators and the front matter; a slide that changed is written the way `toMarkdown` writes it. A text that cannot be changed in place (YAML with anchors, a draft that does not parse) is written anew from the document. Undo and Redo bring the exact text back. Format (below) never rewrites from the document, so it keeps them. A document that is not valid OPF cannot be written as YAML or Markdown; the pane stays in JSON and says so.
- **Completions.** In JSON, YAML and Markdown the pane offers what the schema and the catalogs say belongs at the caret (`completions: false` keeps the field menu only). *Keys*: the properties of the object at the caret, the required ones first, then the common ones in a curated order (a slide: `title`, `subtitle`, `layout`, `list`, `text`, `notes`, ...), then the rest. Keys already in the object are not offered. Accepting one writes the whole pair: a string key gets `"key": "|"`, a number `"key": |`, an array `"key": [|]`, an object `"key": {|}`, and an object with required members (`organization`: `id`, `name`) writes them one per line, each a tab stop that `Tab` walks (the last `Tab` leaves the braces). A key with a closed set of values (an enum, a catalog id, a boolean) opens the list of its values at once. A comma is added when a property follows, and not before `}`. *Values*: enum values and booleans, and catalog ids (layouts, themes, color and font schemes, narratives, audiences, purposes, tones: the document's own records first, then the registered catalogs', layouts in the order of their intents, each with its description and regions in the documentation panel); after a colon, `{}` and `[]` templates. *Snippets*: `slide`, `slide-text`, `slide-image`, `slide-chart`, `slide-quote`, `slide-metric`, `slide-table`, `slide-code`, `slide-two-column` and `section` in `slides`, `reference` in `references`, `dataset` in `datasets` and `deck` in a blank document, with tab stops (the chart type stop opens the list of chart types). *Triggers*: a quote or a word at a key or value place, `:` and the space after it, and `Ctrl+Space` (`Cmd+I` on macOS) anywhere the schema has something to offer, also right after a finished string; free text (titles, notes, alt text) and numbers never open a list on their own. *Keys in the list*: `Tab` and `Enter` accept (at once, right after a keystroke too), `Shift+Tab` and `Shift+Enter` accept too (an accepted item always replaces the whole token), `Escape` closes it, `Left`, `Right` and `Backspace` inside the word keep it open and filter by the text before the caret, `Ctrl+Space` with the list open shows or hides the documentation panel. With several cursors the accepted item goes in at each of them (as plain text). The data is core's (`describeField` and `catalogKindAt` of `@openpresentation/opf/schema`; `getJsonCompletions` of `/json-options` remains for hosts that want the plain list). `mountJsonCodeEditor` takes the same `completions` option, off by default there.
- **Completions in YAML.** The same keys, values, ids, templates and snippets, from the same schema, in block and flow style. A line-and-indent reader (`source-yaml.js`) places the caret without parsing, so it works while the text is half typed: after `key: ` the values of that field, at a key place the keys of the mapping (never one already there, above or below the caret), after a list dash the keys of the item and, in `slides` and `references`, the item snippets, inside `[ ]` and `{ }` on one line the items and keys of that collection. Accepting a key writes it the way YAML spells it: `key: ` for a scalar (and the list of its values for an enum or a boolean), `key:` and an indented new line for a mapping (required members one per line, each a tab stop), `key:` and `- ` for a list; enum values and ids are plain scalars, quoted when YAML would read them as another type (`"true"`, `"12"`). Comments, block scalars and free text (titles, notes, numbers) never open a list. `Enter` indents one level after `key:` and `key: |`, aligns under the key after `- key: value`, goes on with the next `- ` after a list item that is a value, and leaves the list on an empty `- `. `[`, `{` and quotes pair (not `(` and not an apostrophe inside a word).
- **Completions in Markdown.** The front matter and the YAML in `opf-slide` and `opf-block` fences are the YAML above (the front matter never offers `slides`); `<!-- ` offers `slide:` and `block:`; inside a slide options comment the keys (`id`, `type`, `layout`, `section`, `tag`, `hidden`, `beat`) and their values (layout ids, slide types, `true` and `false`), inside a block options comment `id`, `type`, `as` (`bullets`, `video`) and `region` (the regions of the slide's layout, or on a slide without one the cells of its grid); after a fence's three backticks the fence kinds (`chart`, `mermaid`, `metric`, `timeline`, `opf-block`, `opf-slide` and the code languages), after `chart ` the chart types, after the info word the attributes (`alt=`, `name=`, `description=`, `title=`; `alt=` for a `mermaid` fence); the keys and values of a `metric` fence and the status marks (`[x]`, `[>]`, `[ ]`) at the start of a `timeline` event; `{` after `]` the attributes of an inline span (`bold`, `color=`, `size=`, `font=`, `lang=`); and at the start of a line `Note:`, `Notes:` and the snippets (a slide of each kind, with its `---` separator and a blank line above it when it follows another slide). Code fences, chart data, speaker notes and plain comments never open a list, and prose does not either: a word at the start of a line opens one from the third letter on, only while it is the start of a keyword or a snippet (`Ctrl+Space` opens it anywhere). Hover (and `Cmd/Ctrl+K Cmd/Ctrl+I`) explains a front matter key or value and a slide option as in YAML, and the dialect's own syntax: the `#` of a title and the `##` of a subtitle, a list marker, `Note:`, a quote's `>`, the word of a `chart`, `metric`, `timeline`, `opf-slide` or `opf-block` fence, `slide:` and `block:`, and a `---` line, each with the schema's description of the field it writes and how it is written. The vocabulary is core's (`scanMarkdown`, `SLIDE_OPTION_KEYS`, `FENCE_KINDS`, ... of `@openpresentation/opf/source`).
- **References inside the document.** In all three formats the lists also offer the ids the document itself declares, read from the text being edited (a draft too): `asset:<id>` from `assets` (and `var:<id>` of image variables) where an image or other asset goes, dataset ids from `datasets` (`chart.data.dataset`, `table.dataset`), the column names of that dataset (or of the chart's own `data.columns`) in `fields`, `mapping`, the names in `series` and `highlight.series`, `cite` ids from `references`, `beat` ids from the narrative the deck names (in a Markdown slide options comment too), `region` names from the slide's layout (or, on a slide without one, the cells of its grid), `var:<id>` color variables where a color goes, and the variables of `variables` after `{{` in any text (`Tab` writes the name and the closing braces; speaker notes stay verbatim). Which field takes which kind is one table in `source-references.js`, checked against the schema by a unit test. A slide with a `layout` lists the keys that layout's regions call for first (after the required ones). A list of catalog records ends with the line "Records from catalog X are not loaded" when the document names a catalog group whose source the host did not register (its embedded records are still offered). Accepting a key of a closed set of values and then its value is one undo step. The deck's `design`, `organization` and `speaker` keys are accepted as snippets (a tab stop for each member; `design` opens the theme, color scheme and font scheme lists in turn). In YAML (and the YAML of Markdown) the list also works on the lines of a flow collection or a quoted scalar that runs over several lines.
- **Hover and problems.** Hovering a key shows the schema's description, its type and its allowed values; hovering a catalog id shows the record (name, description, regions, where it comes from); `Cmd/Ctrl+K Cmd/Ctrl+I` shows the same at the caret and `Escape` hides it. Every finding that has a place in the text is underlined (errors, warnings and notes, in every format that gives core a range; JSON gets one for each schema and reference finding too), with a tooltip that says what is wrong, what could come next and how many quick fixes there are. JSON syntax errors come from core's recovery analyzer (`analyzeJsonSyntax` of `@openpresentation/opf/source`): one problem per cause, at the cause (a key with no value is reported on its own line, not at the next token), up to five, 150 ms after the last key; a problem is held back while a list of keys is open next to it, so typing `"des` never flashes red. The panel rows say `Ln 3, Col 5`, the message, `Next: ...`, the rule and the quick fix buttons. `F8` and `Shift+F8` select the next and the previous problem (and say it; they wrap), `Cmd/Ctrl+Shift+M` moves focus to the panel (arrows, Home and End move between rows, Enter selects the range and returns to the code, Escape returns, `Cmd/Ctrl+.` applies the first fix of the row), `Cmd/Ctrl+.` in the code lists the fixes at the caret (the safest first; arrows, Enter, Escape). A fix is one undo step. Quick fixes in this version: the syntax repairs (insert or remove a comma, add `{ }` or remove a key with no value, close a bracket, straight quotes, ...), "Change to ..." for an enum or a reference that resolves nowhere, "Rename to ..." and "Remove property" for an unknown key, "Add `slides`" and the like for a missing required property, "Wrap in a list", "Add a slide", "Remove the first/second" for a duplicate key, and the patch and focus fixes core ships (alt text, readable color, language). Phase 3 writes every problem in plain words from core (`describeFinding`: the schema keywords, all 77 `opf/*` rules, the YAML and Markdown readers; each with a `Next:` line) and adds a Details disclosure per row (`explain(ruleId)`: what the rule checks, why, how to fix it, an example). YAML and Markdown syntax problems have fixes too (`Convert tabs to spaces`, `Insert closing quote`, ``Insert ]``, `Add a colon`, `Quote the value`, `Insert ---`, `Insert closing fence`, `Insert -->`, `Rename to layout`, `Insert column`, ``Add `numbering` ``, ...), and every format gets `Move into extensions`, `Convert to string`, `Wrap in a list` and `Add a slide` as comment-preserving text edits. `pane.getProblems()`, `nextProblem()`, `previousProblem()`, `showProblem(index)` and `triggerCompletion()` expose the same to a host.
- **Shape hint, built-in variables and image targets.** `Cmd/Ctrl+Shift+Space` shows the fields of the object around the caret as a tooltip (`title set`, `list next`, `notes optional` for a slide with a layout; the required fields of an `organization`, a chart's `type` and `data`, the field of a block's `type`), and typing `{` or `,` between the members of a slide that has a `layout` shows it by itself; it follows the caret across members, closes on `Escape` or when the caret leaves the object, never takes the arrow keys, is said once in the live region, and works in JSON, YAML, Markdown (front matter, a slide's options comment, `opf-slide` fences) and read-only editors (`hints: false` turns the automatic show off). After `{{` the list offers the document's variables first and then the built-in ones (`deck.*`, `speaker.*`, `organization.*`, `slide.*`, from core's `listBuiltinVariables`), each saying whether the document sets it; accepting one with several cursors writes it at every cursor in one undo step. In Markdown, `![alt](` offers `asset:<id>` and `var:<id>` (image variables) from the front matter, the videos first after `<!-- block: as=video -->`. The Markdown quick fixes now cover a property set twice ("Remove `id` from the fence"), an empty quote, an orphan or trailing options comment, a malformed option, an attribute a fence does not take and a metric key given twice.
- **Keyboard.** The keys are VS Code's. `Tab` accepts a suggestion when the list is open; otherwise it inserts spaces up to the next tab stop (replacing a selection inside one line; a selection over several lines, or a whole line, is indented line by line) and `Shift+Tab` outdents the line. The indentation unit is the document's (JSON: read once when a document is opened, two spaces if nothing is indented, or a tab; YAML and Markdown: two spaces) and typing never changes it. `Alt+Up` and `Alt+Down` move the line, `Shift+Alt+Up` and `Shift+Alt+Down` copy it, `Cmd/Ctrl+Shift+K` deletes it. `Cmd/Ctrl+D` adds the next occurrence, `Cmd/Ctrl+Shift+L` all of them, `Cmd/Ctrl+Alt+Up` and `Down` a cursor above or below, `Alt+click` a cursor, `Shift+Alt+drag` a column; `Escape` goes back to one cursor. The field menu (a searchable dialog of the choices of one field) is on `Alt+Shift+O`; `Tab` and `Shift+Tab` stay inside it and `Escape` returns to the editor. A paste inserts the clipboard text as it is, however many lines it has.
- **One table of keys, the shortcuts dialog and `getShortcuts()`.** Every binding is declared in `source-keymap.js` (keys per platform, title, group) and the editor installs the keys it reads from there, so `pane.getShortcuts(platform?)` (`{ id, title, group, keys, symbols, strokes, when? }`) lists exactly what is installed. `F1`, `Cmd/Ctrl+K Cmd/Ctrl+S`, the `?` button of the bar, or `?` on any control that is not a text field open the searchable dialog; `onShowShortcuts(shortcuts)` returning `true` lets the host show its own. `Cmd/Ctrl+click` goes to the definition (`Alt+click` adds a cursor, as in VS Code); `Ctrl+G` goes to a line, `Cmd+Alt+F` / `Ctrl+H` replaces, `Cmd/Ctrl+L` expands the line selection, `Shift+Alt+Right/Left` (`Ctrl+Shift+Cmd+Right/Left` on macOS) expands and shrinks the selection, `Cmd/Ctrl+Shift+Enter` inserts a line above.
- **Folding.** A fold gutter in all three formats (JSON objects and lists, YAML by indent, Markdown: the front matter, each fence and each slide). `Cmd+Alt+[` / `Ctrl+Shift+[` folds the innermost range around the caret and `]` unfolds it; the chords `Cmd/Ctrl+K` then `0` (fold all), `J` (unfold all), `1` to `7` (fold level), `L` (toggle), `[` and `]` (recursively) are VS Code's.
- **Outline.** `Cmd/Ctrl+Shift+O` opens the symbol picker: the slides (`3. Highlights`) and the document's assets, datasets, variables, references, design/organization/speaker sections and embedded catalog records, filtered as you type; `Enter` goes there and selects its range, `Escape` returns. `pane.getOutline()` returns the same symbols for any text (broken too); `outline: true` (or `"open"`) adds an Outline button and a panel that follows the caret and the text, `pane.toggleOutline()`.
- **Keyboard in YAML and Markdown.** `Enter` follows the text (see the two bullets above); in Markdown it continues `- `, `* `, `+ ` and `1. ` items (the number counts up), continues `> `, ends the list on an empty marker (one level out when it is nested), and keeps the indentation inside a code fence. `Tab` on a Markdown list item nests it one level (two spaces) and `Shift+Tab` brings it out; `Backspace` right after a marker takes the marker away. `Cmd/Ctrl+/` toggles `# ` on YAML lines and in the front matter, and wraps a Markdown line in `<!-- -->` (a slide or block options comment says it already is one). Typing `*`, `_`, `~` or `"` over a Markdown selection wraps it (`*` twice makes bold). `Cmd/Ctrl+Alt+[` and `]` fold and unfold a YAML mapping and, in Markdown, the front matter, a fenced block and a slide (a `---` inside a fence is not the end of one); the fold gutter and the chords for folding everything come with the navigation round. The squiggle, `F8`, the quick fix menu (`Cmd/Ctrl+.`) and the `Ln n, Col m` of the problems panel are at the right place in YAML and Markdown too: core's `locate` finds a field's key or value in the text (and a Markdown slide's title, list item or `layout=` token); the fixes (`Change to center`, `Rename to design`, `Remove property`, ``Add `name` ``) are text edits that keep the comments.
- **Go to definition, peek, references and rename (phase 4).** The ids of a document are symbols, in JSON, YAML and Markdown, also while the text is broken: assets (`asset:logo`, a Markdown `![](asset:logo)`), variables (`var:brand`, `{{name}}`, `{{name|format}}`), datasets and their columns, references (`cite`), slide ids (`"id"`, `id:`, `<!-- slide: id=... -->`), the beats and regions of a narrative or layout, and every catalog id (layout, theme, color scheme, font scheme, narrative, audience, purpose, tone, also as `name:id`). `F12` (and Cmd/Ctrl+click) jumps to the declaration and selects it; a record only a registered catalog has (the app's) opens a read-only card in the widget (name, description, regions, "Provided by app", and the preview from the host's `resolvePreview(kind, id)` option of the pane or the code editor, an element or an `https:` or `data:image/` address); a built-in variable (`organization.name`) or an id nothing declares says so and does not move. On a declaration `F12` lists its uses instead, as VS Code does. `Alt+F12` peeks the declaration (its lines with a line of context) in a widget under the line, with the focus in it: `Enter` goes to the definition, `Escape` closes it and returns to the editor. `Shift+F12` lists the declaration first (marked "Declaration") and then every use with its line, slide number and text: Up, Down, Home and End move, `Enter` (or a click) jumps and selects the use, `Escape` closes. `F2` opens an input at the symbol, filled with the id and selected; the name is checked as you type (not empty, the schema's pattern for that kind of id, no collision with another id of the same kind) and the message appears in the widget and is announced; `Enter` renames the declaration and every use in one transaction, so one undo restores them all, and keeps the selection on the renamed symbol. Renamable: assets, variables (a `{{name|format}}` keeps its format), datasets, references, slide ids and the ids of records embedded in `catalogs` (with the uses of a `name:id` reference of that group). Not renamable, with the reason said: a record only the app provides, a built-in variable, a dataset column, a beat or a region (they are named in their record), an id nothing declares, and anything in a read-only editor. Every command announces what it did in the live region; the widgets are named (`role`, `aria-label`), operable with the keyboard alone and return the focus to the editor; the declaration is marked with the word and an arrow, not by color alone. The widgets move with the edits above them. The work is one read of the text per edit (a big YAML text is read in pieces with the main thread given back between them): on a 1000-slide deck each command answers well under 100 ms (10 to 30 ms measured) and never holds the main thread for 50 ms.
- **Format document.** `Shift+Alt+F` (and `Cmd/Ctrl+Shift+F`) and the Format button do the same in JSON, YAML and Markdown, and change whitespace only, as one undo step with the cursor kept on its token. JSON is laid out token by token with the document's indentation, also while it does not parse; YAML keeps its comments, blank lines, quote styles, number spellings and key order (the pane says so and does nothing when the YAML has errors); Markdown gets at most one blank line between blocks (code fences untouched), its front matter formatted as YAML, and one newline at the end. A format that would change the document is refused. The pane does not rewrite the text from the document (`toYaml`, `toMarkdown`) any more, so it no longer drops comments.
- **Canonicalize with OPF.** The old behavior of Format (the text rewritten from the document with `toYaml` or `toMarkdown`, in the order and style OPF writes) is its own button in YAML and Markdown, `pane.canonicalize()`. It drops comments, so when there are any it asks first, names how many (YAML `#` comments; Markdown `<!-- -->` comments other than slide and block options, and the YAML comments of the front matter and fences), and waits for "Canonicalize anyway" or Cancel (`Escape`); undo brings the comments back. It is one undo step.
- **Checking in a Web Worker (`worker`).** Reading the text (YAML, Markdown), the quick syntax pass of JSON and validating the document take 50 to 100 ms on a thousand slides, so with `worker` the pane does that off the main thread: typing in a 1000-slide deck never blocks the page for 50 ms (the budget is tested in Chromium and WebKit). The worker runs the same functions as the pane's own path (`source-check.js`) and hands back the deck read, the findings and the validation the session would compute, which the session accepts through `editor.applyPatch(operations, meta, { validated })` only for exactly that document and its current `catalogs` (it never lands in the undo history). The worker script is `@openpresentation/opf-editor/source-worker` (an ES module with no exports that imports core, so it runs only bundled). `worker: true` starts it with `new Worker(new URL('./source-worker.js', import.meta.url), { type: 'module' })`, which Next.js (Turbopack and webpack, dev and build), webpack and Vite builds bundle; `worker: () => new Worker(new URL('@openpresentation/opf-editor/source-worker', import.meta.url), { type: 'module' })` works there too and in the Vite dev server with core in `optimizeDeps.include`; with esbuild, build the worker entry as its own entry point and pass its URL (`worker: new URL('./source-worker.js', import.meta.url)`). [The source worker](docs/embedding.md#the-source-worker) has the snippet for each bundler. The worker says it is ready as soon as it runs: one that loads but never does (a script a bundler emptied) is given up after 5 s. Without `worker` (the default) nothing changes: everything runs on the main thread. Only the typing delay (`applyDelay`) uses the worker; `getText()`, switching the format, `replaceDocument`, Format, Undo and `destroy` apply a pending edit on the main thread at once, as before. If the worker cannot start (a CSP, a wrong URL, a bundler), cannot clone a message, throws or stops answering, the pane checks on the main thread from then on, `onError` is called once, and no edit is lost. Results are identical either way (a test compares the problems, squiggles, document and validation for the same texts). `pane.whenIdle()` resolves when no edit waits for its delay and no check runs; `pane.checkerStats()` is `{ worker, inline, available }` (how the applied edits were checked); `data-opf-checking` is on the pane's root while a worker check is running. While you type faster than the worker answers, older answers are dropped and the newest text is applied when you pause.
- **Accessibility.** One polite live region (`.opf-source-live`) says how many suggestions there are when the list opens, the selected item and the first sentence of its documentation as you arrow (after a short pause), `Inserted design` when you accept, `Tab stop 2 of 3: ...` in a snippet, the problem when the caret enters a squiggle or `F8` reaches it, and `2 problems: 1 error, 1 warning` once the problems stop changing for 600 ms; hosts get every message through the `announce` option. Every suggestion has an accessible name with its kind and its place (`design, property, Design. 1 of 3`), the editor's `aria-description` says how to open the list and how to leave the editor (`Escape` then `Tab`, or `Ctrl+M`; `Ctrl+Shift+M` on macOS), and the problem rows start with the severity as text as well as a shape. The editor's `aria-invalid` is `true` while the findings include an error and `false` otherwise. The format button (`aria-label="Source format"`) opens a `role="menu"` of `menuitemradio` items: Arrow keys, Home, End, Enter, Escape (focus returns to the button) and Tab. The file name is a button that becomes a text input; Enter or Escape commits. Controls show a 2px `--opf-ui-ring` focus outline.
- **Styles.** `src/styles/source-pane.css` uses only `--opf-ui-*` tokens under the `opf-source-` prefix. It ships in the editor's `styles.css` (`@openpresentation/opf-editor/styles.css`), which also defines the tokens.
- **Dependency.** `yaml` (ISC; core already depends on it) formats YAML while keeping its comments. The `@codemirror/*` and `@lezer/*` packages are caret ranges, so an app that uses CodeMirror itself shares one copy; two copies of `@codemirror/view` silently break the pane's tooltips, completions, problems and find, and the pane reports them once through `onError` (code `duplicate-codemirror`) or the console ([One copy of CodeMirror](docs/embedding.md#one-copy-of-codemirror)). `@codemirror/lang-yaml` (MIT) highlights YAML; Markdown uses a small stream tokenizer built on `@codemirror/language`, so no Markdown, HTML, CSS or JavaScript grammar is added.

Icons are inline paths from [Lucide](https://lucide.dev) (ISC license). The harness is `examples/source-pane.html` (built by `pnpm run build:playground`); `pnpm run test:source-pane-browser` drives it, and `pnpm run test:source-keyboard-browser` and `pnpm run test:source-keyboard-json-browser` run the keyboard cases (real key events; `OPF_BROWSER_ENGINE=webkit` and `OPF_KEYBOARD_PLATFORM=win32|linux|darwin` pick the browser and the key map).

## Layout editor (RR-99)

`createLayoutEditor` from `@openpresentation/opf-editor/layout-editor` is a Figma-style GUI for building one layout record: a `direction` plus an ordered `regions` list of regions and splits (FA-33). It is plain DOM, styled only by `--opf-ui-*` tokens (`src/styles/layout-editor.css`, shipped in `styles.css`), and makes no network request. It is built from four parts that are exported separately, so a host can arrange them differently:

| Part | Export | Prefix |
| --- | --- | --- |
| Tool palette | `createLayoutToolPalette` | `opf-lx-palette`, `opf-lx-tool` |
| Canvas: a 16:9 slide frame with the region tree as labeled boxes | `createLayoutCanvas` | `opf-lx-canvas`, `opf-lx-node` |
| Layers: the tree of splits and regions, with the findings | `createLayoutTree` | `opf-lx-layers`, `opf-lx-tree` |
| Inspector: the properties of the selection | `createLayoutInspector` | `opf-lx-inspector` |

```js
import { createLayoutEditor } from '@openpresentation/opf-editor/layout-editor';
import { toSvg } from '@openpresentation/opf-render/svg';

const layoutEditor = createLayoutEditor(container, {
  record,                          // { id, name, direction, regions: [...] }; default: a title and one content region
  onChange: (record) => save(record),   // after each edit, undo and redo (not after setRecord)
  density: 'comfortable',          // 'touch' makes the controls 40px
  toSvg, fonts,                    // optional: Preview draws the sample slide with the host's renderer and fonts handle
});
layoutEditor.getRecord();          // a copy of the record
layoutEditor.setRecord(other);     // load a layout; clears the selection and the history
layoutEditor.getFindings();        // core's findings: { ruleId, severity, message, path, node, field }
layoutEditor.saveToDeck(session);  // writes catalogs.custom.layouts through saveCustomLayout, one undoable edit
layoutEditor.applyToSlide(session, 0); // saves, then makes it slide 0's layout, in one undoable edit
```

To arrange the parts yourself, create one model and pass it to each part; `saveLayoutToDeck(session, model)` and `applyLayoutToSlide(session, model, slideIndex)` are the deck functions the composed editor calls.

```js
import { createLayoutModel, createLayoutToolPalette, createLayoutCanvas, createLayoutTree, createLayoutInspector } from '@openpresentation/opf-editor/layout-editor';
const model = createLayoutModel({ record });
createLayoutToolPalette(paletteHost, { model, orientation: 'horizontal' });
createLayoutCanvas(canvasHost, { model });
createLayoutTree(layersHost, { model });
createLayoutInspector(inspectorHost, { model });
```

**Tools** (Figma-style shortcuts; the palette buttons have the same names): Select (V), Split into a row (R), Split into a column (C), Insert region (I), Heading regions (T), Hand (H, or hold Space) and Preview (P).
- **Select:** click a region to select it; click again inside a selected split to select what is inside. Esc selects the parent. Shift-click adds a sibling. Double-click or F2 renames in place.
- **Split into a row or column:** click a region. The original keeps its name and rules and the new one is called `region-N`; the tool returns to Select. In a list that already runs along that axis the new region is a sibling that shares the original's size, otherwise a split holds both. With a split tool active, Enter splits the selected region.
- **Insert region:** slots appear between siblings and at a split's edges; click one (or Tab to it and press Enter).
- **Heading regions:** a menu to add or remove the `title` and `subtitle` regions. Without a title region the engine adds an implicit title row, drawn as a dashed band.
- **Hand:** pan a zoomed slide (zoom buttons, Ctrl or Cmd with the wheel).
- **Preview:** placeholder blocks of each region's accepted kinds. With the host's `toSvg` (and its `fonts` handle) the sample slide is drawn by the renderer behind the region outlines; without them a wireframe is drawn. A layout with an error finding shows the wireframe.

**Direct manipulation on the canvas:**
- **Resize:** drag the divider between siblings. With other siblings the pair keeps its joint size and snaps to whole numbers and halves; alone in its list it snaps to the nearest whole-number ratio. The ratio shows while dragging ("2 : 1"); Shift skips snapping. Double-click a divider to make both sides equal. A divider next to an `auto` size is not a share and is fixed.
- **Reorder and move:** drag a region (or several selected siblings) before or after a sibling, or into another split, with a drop indicator; a refused drop (too deep, a split into itself) shows the reason. The same drag works in the layers panel.
- **Delete:** Delete or Backspace. A split left with one child collapses into it, and the child takes the split's size and inherited anchor. The last region of a layout is kept.
- **Context menu** (right click, the menu key or Shift+F10): wrap in row, wrap in column, unwrap, duplicate, delete, rename.

**Inspector:** with nothing selected, the layout (`id`, `name`, `summary`, `direction`, a default `anchor` that inherits down, `overflowRegion` as a picker over the body regions, and the design hints the record carries, which can be removed). A split has a `direction` toggle, `size` and `anchor`. A region has `name` (unique), `size` (a number, or `auto` only inside a column), `accepts` as chips (none selected means every kind), `role`, `flow`, `max`, `anchor` (shown as "Inherited" with its source while unset), `bleed` and `empty`. A heading region takes only a size.

**Validation and history:** every edit is checked live by core (`opf/layout-template` and `opf/layout-region`, plus the schema); the finding's region is highlighted on the canvas and in the layers panel, its message is under the field, and the findings are listed under the layers (click one to select its region). Edits that would break the layout (more than three levels, more than twelve entries, a grid over 12 by 12 tracks) are refused with the reason. The editor has its own undo and redo (Cmd or Ctrl+Z, Shift+Z; the buttons in the top bar); one drag is one step and typing a value is one step. `saveToDeck` refuses a layout with an error finding and an id the deck already has, unless `replace: true`.

**Keyboard:** arrows move between siblings, Enter goes into a split and Esc goes up; `[` and `]` move a region earlier or later (at the end of a split it leaves the split); Shift with a bracket moves it into the neighboring split; Cmd or Ctrl+D duplicates; Delete deletes. A divider is `role="separator"` with `aria-valuenow` (the first side's share of the pair, in percent) and `aria-valuetext` ("2 : 1"); Arrow keys resize it by half a share (Shift: one), Enter makes the sides equal. The layers panel is `role="tree"` (Up and Down, Right to open or enter, Left to close or go to the parent, Home, End, F2). Every action is also a button in the inspector. Touch density makes controls 40px and the divider hit area wider; below 760px the palette is a row above the canvas and Layers and Inspector are tabs under it.

The headless operations the editor runs are in `@openpresentation/opf-editor/layout-tree` (`splitRegion`, `wrapNodes`, `unwrapNode`, `moveNodes`, `deleteNodes`, `duplicateNodes`, `resizeSizes`, `layoutBoxes` and more): pure functions that return a new record and the paths to select, or throw a `LayoutOperationError` with the reason, and keep a core-valid record core-valid. `pnpm run test:layout-editor-browser` drives `examples/layout-editor.html` (built by `pnpm run build:playground`); the playground's Layouts view mounts the same editor on the presentation's custom layouts. Icons are inline paths from [Lucide](https://lucide.dev) (ISC license).

## Scope

- Package: `@openpresentation/opf-editor`
- Repository: `OpenPresentation/opf` (`packages/editor`)
- License: MIT
- Compatibility target: `@openpresentation/opf`
- Renderer relationship: built on `@openpresentation/opf-render` trace output
- Headless JSON edit bindings for renderer trace attributes
- Structured catalog controls that only commit catalog references that resolve (in the document or the host's registered catalogs)
- JSON Patch state transitions with inverse patches for undo/redo
- Optional DOM controls plus React and Svelte bindings in separate embeddable entry points
- Dimension switches, safe block conversion and content actions (list levels, grouping, regions, images to design, slide split and merge), design-level options, table style and cell merge as headless APIs (`/switches`, `/block-convert`, `/content-actions`, `/design-options`, `/tables`, `/assets`, `/backgrounds`) and one accessible DOM panel (`/design-controls`)

- Dimension switches, safe block conversion, design-level options, table style and cell merge, captions, references, citations and footnotes as headless APIs (`/switches`, `/block-convert`, `/design-options`, `/tables`, `/assets`, `/backgrounds`, `/annotations`) and one accessible DOM panel (`/design-controls`)

## Live browser canvas

A diagram (`diagram`: Mermaid string shorthand, or `{ source, syntax, alt }` with `syntax` set to `mermaid`, `dot` or `plantuml`) is one selectable object on the canvas, like a chart: its source (a multi-line monospace field) and its alt text are edited in the properties form, never inline. Add content, "Replace with" and the Studio's Insert offer Diagram with a small flowchart as its sample, find and replace searches its source and alt text, and the outline shows it as a read-only chip. A source that does not parse still opens in the form; the validator reports it at the diagram's path with a line and column.

A timeline event's `status` (`done`, `current`, `planned`; core's `TimelineEvent.status`) is a menu in the canvas properties form and in the schema inspector, not free text; "Add" on a timeline adds an event with no status. The canvas draws it as the preview does, and a PPTX export keeps it.

The new `@openpresentation/opf-editor/canvas` entry provides a framework-independent SVG canvas with inline text/table-cell editing, live validated drafts, undo/redo, cancellation, and structured property forms for charts, lists, metrics, quotes, code, diagrams, timelines and images. Mount it in a DOM container:

Chart options (RR-35): `@openpresentation/opf-editor/chart-options` edits a chart's axis titles (`axisTitles`), fixed axis ends (`axisLimits: { value: { min: 0, max: 30 } }`, `null` for an end chosen from the data), `legend` and `dataLabels` as one undoable patch (`setChartOptions(editor, chartPath, { legend: "bottom", dataLabels: { position: "inside-end" } })`), and `@openpresentation/opf-editor/chart-options-panel` mounts the control panel (`createChartOptionsPanel(host, { editor, getSelectedPath })`). The panel offers only what the chart type can show. On a combo chart (FA-15) it also lists the series: a "Line" box per series sets `lineSeries` and a "Secondary axis" box per line sets `secondaryAxis`, both written into `chart.series` (`setChartOptions(editor, chartPath, { lineSeries: ["Margin"], secondaryAxis: ["Margin"] })`), and the secondary axis title field appears while a line uses that axis. At least one series stays columns and one is a line; the line is written only when it differs from the default (the last series) or uses the secondary axis, and the secondary title goes with the last secondary line.

Chart highlight (FA-14): the same module edits `chart.highlight`: `setChartOptions(editor, chartPath, { highlight: { series: ["Revenue"], categories: ["Q3"] } })` replaces each listed part (an empty list removes it, `null` removes the field), refuses a name the chart does not have, and writes only what the chart type can highlight (core `chartOptionSupport(...).highlight`). `readChartOptions(chart, document)` returns the `choices` (plotted series and category labels, resolved through the document for a dataset chart), and the panel lists them as two groups of checkboxes ("Highlight series", "Highlight categories").

Chart colors (RR-96): the same module edits `chart.colors`, the colors by position, as one undoable patch: `setChartOptions(editor, chartPath, { colors: ["accent3", "#7B241C"] })` replaces the list (an entry is a hex color, a scheme slot such as `accent3`, which keeps following the deck and is written to PowerPoint as a theme color, or a `var:` color variable; `null` or `""` leaves that position to the deck palette, written as the palette color itself when a later position is set; `null` for the whole value removes the field; at most 24). `readChartOptions` reports what a position means (`colors.by`: the plotted series, the slices or rows of a pie, doughnut, treemap or funnel, or the colors a histogram, pareto or waterfall draws with; `colors.labels`) and the list as written (`state.colors`). The chart options panel gains a "Colors" group: one row per position with the deck's accent swatches, a "Default" choice and a hex field, plus "Reset to deck palette". The swatches come from `readSchemeSlots` (`/color-slots`), the deck's resolved scheme at a slide. The opf-render preview draws `chart.colors` once opf-render#256 lands; the document, Undo and the PowerPoint export carry it now.

```js
import { createCanvasEditor } from '@openpresentation/opf-editor/canvas';
import { saveDocument } from '@openpresentation/opf-editor';

const canvas = createCanvasEditor(container, {
  presentation,
  fonts, // the renderer's fonts handle: const fonts = await loadFonts({ faces, ... })
  onCommit: ({ editor }) => console.log(saveDocument(editor).document),
});
await canvas.ready;
// canvas.destroy() when unmounting.
```

Load the same font bytes into the browser with `loadFonts` from `@openpresentation/opf-render/fonts-browser` before mounting; the handle it returns is the one `fonts` option of the canvas, `convert` (`/export`), `editor.composeSlide` and `editor.paginateSlide`. The host owns font URLs, storage and collaboration. For non-Latin documents, pass the pinned script pack's location as `scriptBaseUrl` and the canvas calls `fonts.ensure(presentation)` after edits (`scripts: 'auto'`, FF-19): only the faces for the scripts a document draws are fetched, once, hash-verified, for example Noto Sans JP for Japanese; a Latin-only document fetches none. The playground does this from `./script-fonts/`, which `pnpm run build:playground` fills with the pinned faces. `onDraft` provides live document drafts; the session only changes on commit. Escape cancels. Concurrent edits to the selected payload cancel a stale draft.

Fonts load before pixels (FF-41). A document can need faces the browser has not loaded yet: script faces for the languages it draws and vendored preview faces for the font families it resolves (Intos for Aptos, Open Sans, Barlow). The handle knows what is missing (`fonts.pending(presentation)`) and loads it (`await fonts.ensure(presentation)`), so the canvas needs no separate gate: with the handle as `fonts` it never renders such a document early: on every path (editor changes, undo and redo, imports, dimension switches, slide changes, in-progress edits) it shows "Loading fonts…", loads the faces and then renders. A load that fails is reported through `onFonts`/`onError` and offers a retry button; nothing retries by itself, and the failed document is not drawn.

```js
import { createCanvasEditor, whenFontsReady } from '@openpresentation/opf-editor/canvas';
import { loadFonts } from '@openpresentation/opf-render/fonts-browser';

const fonts = await loadFonts({ faces, scriptBaseUrl, lazyFontsBaseUrl }); // a handle with no faces to load gates nothing
// The canvas draws with the session's registered catalogs (plus renderOptions.catalogs) and hands the same list to the handle, so
// font schemes only your catalogs know resolve in the registry too.
const canvas = createCanvasEditor(container, { editor, fonts });
// Other renders of your own: whenFontsReady(fonts, presentation, { ready: draw, failed: showError, loading: showSpinner })
```

`session.composeSlide(index, { fonts })` and `session.paginateSlide(index, { fonts })` take the same handle and resolve the slide's canvas, layout, theme, color scheme and font families with core's `resolveSlideContext` (slide design, then deck design, then theme, then the engine default: the order the renderer and the PowerPoint export use) and the session's registered catalogs, so the editor composes what is drawn and exported. The slide it composes is `resolveSlideContext(...).slide`, so the organization logo references in its image fields (`var:organization.logo.icon` in a header or footer zone, an image block or a slide image) are already the right artwork for the slide's background (`onLight` on a light slide, `onDark` on a dark one); the cover and section logo and the zone parts come back in `composeSlide(index).logo` and `.furniture.parts` (each part is drawn from its `box`). A reference that resolves nowhere never throws: the slide composes automatically or with core's `ENGINE_DEFAULT_*`, and `onDiagnostic` hears each `unresolved-reference` diagnostic. The handle's `textMeasurement` is strict: for a document with a script the design font lacks (Japanese under Aptos) pass `{ fonts: { textMeasurement: createScriptTextMeasurement(fonts.textMeasurement, resolveScriptFonts(presentation, { slideIndex })) } }` (`createScriptTextMeasurement` is from `@openpresentation/opf-render/fonts`, `resolveScriptFonts` from `@openpresentation/opf/composition`), as `toSvg` does internally.

These APIs were introduced in 0.1.0. Version 0.7.0 requires core 0.10.0 and renderer 0.8.0 for the canvas, including shared accepted geometry, styled/merged cells, rich table values, headers and content-aware row heights. See the OPF repository’s `docs/live-editor.md` for setup, the support matrix and roadmap. `pnpm pack:ecosystem` in that repository also prepares local preview tarballs for coordinated development.

### Entering text editing

One click puts the caret where you click, the way PowerPoint and Google Slides do. Hover outlines a text target; a single press (mouse, pen, or a touch tap) on editable text selects the box, starts inline editing and places the caret at the nearest character boundary to the pointer (correct for wrapped, multi-line, centered and right-aligned text). Press and drag selects the range from the press point to the release point. While editing, a native double-click selects a word, a triple-click a line or paragraph, and a click elsewhere in the text moves the caret; clicking a different text target commits the current edit (an invalid edit still refuses) and enters the new one in the same click. Enter, Space or F2 on a focused target enters with **all** text selected (the keyboard replace convention); `canvas.beginEdit(path)` does the same. Escape leaves editing and keeps the box selected. Images, charts and other non-text targets are unchanged: a click selects, a double-click opens their properties. Layout handles and block controls keep their own pointer handling, and a text press never moves the box.

The gesture is configurable:

```js
createCanvasEditor(container, { presentation, textEntry: 'click' }); // default: one click enters
createCanvasEditor(container, { presentation, textEntry: 'dblclick' }); // one click selects, a double-click enters
```

`textEntry: 'dblclick'` keeps the older two-step gesture (select, then double-click) but a double-click now also places the caret at the pointer instead of selecting all text. Hosts and tests that used `dblclick()` and then relied on all text being selected should switch to keyboard entry (focus the target and press Enter) or select explicitly; `locator.dblclick()` on the default canvas now places the caret and then selects the word under it.

Plain-text carets are resolved from the rendered SVG glyphs: each line carries its exact source range (`data-opf-source-start`/`-end` or `data-opf-text-start`/`-end`), so collapsed spaces at wraps, tabs, CRLF sources and bidi isolate marks map to offsets of the input value rather than to glyph indexes. A line whose text does not match its traced source range falls back to a hidden copy of the positioned textarea. Rich text uses its own pointer-to-offset mapping. Mouse and pen enter on press; a touch tap enters on the tap, so scrolling with a finger never starts editing. Right-to-left and CJK use the same per-glyph mapping; real operating-system IME and bidi caret behavior are not verified here.

The canvas retains canonical SVG glyphs while a transparent native input supplies the caret. Advanced shaping, freeform object positioning, all chart/media treatments, and cross-engine pixel identity remain work in progress. The Source dialog in the playground now provides a live JSON preview; changes are validated before committing.

### Input methods (IME): not certified

IME input is **not certified**. Real Japanese (Kana to Kanji), Chinese (pinyin) and Korean (Hangul) input methods have not been tested in this editor, on any browser or operating system; no run with a real input method is recorded (opf-editor#137). Only synthetic `CompositionEvent`s are tested (`test/rich-input-browser.mjs` dispatches `compositionstart`, an `insertCompositionText` input and `compositionend` on the rich-text input and checks that the canvas does not commit midway and that one Undo restores the original). Synthetic events do not reproduce a candidate window, a re-render during a composition, or the order of `keydown`, `compositionend` and `input` that real browsers and input methods produce, so treat inline editing with an input method as unverified until a pass is recorded.

What exists in the code (written for input methods, not verified with one):

- **Canvas** (`src/canvas.js`): the inline text input marks the field as composing between `compositionstart` and `compositionend` (no draft and no commit are made meanwhile, and the input is repositioned), ignores `keydown` while `isComposing` (so Enter and Escape that act on a composition do not commit or cancel the edit), and queues a draft when the composition ends.
- **Rich-text input** (`src/rich-text-input.js`): tracks composition, keeps the pre-composition value so one history step covers the composed text, and ignores `isComposing` key events.
- **Data grid** (`src/data-grid.js`): an Enter or Tab that confirms a composition is not treated as a command (`isComposing`).
- **Outline view** (`src/outline-view.js`) and the **design controls** (`src/design-controls.js`): Enter during a composition does not commit (`isComposing`).

Not tested at all, even with synthetic events: the data grid, the outline view and the design controls. Failures with a real input method are reported as defects with the input method named.

## List numbering (RR-33)

`@openpresentation/opf-editor/numbering` is the headless model and `/numbering-panel` the DOM control for the `numbering` field of `list` and `bullets` payloads (a style name, a `{ style, start, suffix }` object, or an array per list level). `setNumbering(editor, path, value)` numbers the list a path points at or into (`undefined` turns numbering off and drops the entry `start` values), `setEntryStart(editor, itemPath, start)` restarts the count at an entry, `setEntryBullet(editor, itemPath, shown)` takes one entry's bullet or number away (`bullet: "none"`) or gives it back, `numberingValue(levels)` writes the shortest form, `numberingState(presentation, path)` reads the settings and the markers the list draws, and `findNumberableLists(presentation, slideIndex)` lists a slide's lists. Each write is one validated, undoable session edit. `createNumberingPanel(container, { editor, getTarget, getSlideIndex, onStatus })` mounts the control: number this list, style, start and suffix, different numbering per level, the markers it will draw, and a restart at the selected entry. The playground opens it from **List numbering**. Needs a core release that ships `numbering`; see core's [numbered lists](https://github.com/OpenPresentation/opf/blob/main/docs/numbered-lists.md).

## Runtime Policy

The package runtime must stay local and deterministic:

- No hosted service in the critical path
- No telemetry or hidden analytics
- No commercial SDK dependency in the critical path
- No required network calls
- Host applications own auth, storage, queues, analytics, collaboration, branding, and product workflow

## Development

```sh
pnpm install --frozen-lockfile   # from the repository root (the OPF monorepo)
pnpm run build:deps              # gallery and core, which the editor build and tests import
pnpm run build
pnpm run typecheck
pnpm test
pnpm run validate
```

## Headless Editing

```js
import {
  createEditorSession,
  createSvgTraceBinding
} from "@openpresentation/opf-editor";
import { toSvg } from "@openpresentation/opf-render";

const editor = createEditorSession(opfDocument, { rejectInvalid: true });
const svg = toSvg(editor.presentation, 1, { trace: true, fonts });

preview.innerHTML = svg;
const binding = createSvgTraceBinding(preview.querySelector("svg"), editor, {
  onSelect(selection) {
    inspector.open({
      path: selection.path,
      value: selection.value,
      commit(value) {
        binding.commit(selection.element, value);
      }
    });
  }
});
```

Every change returns JSON Patch operations plus inverse operations:

```js
const change = editor.set("slides.0.title", "Quarterly plan");

change.patches;
// [{ op: "replace", path: "/slides/0/title", value: "Quarterly plan" }]

change.inversePatches;
// [{ op: "replace", path: "/slides/0/title", value: "Old title" }]

editor.undo();
editor.redo();
```

`createSvgTraceBinding` only reads `data-opf-path`; it does not require a hosted service, a second renderer, storage, analytics, auth, or product chrome. Host applications decide how selected paths appear in their own inspector UI.

### Ids, id-addressed events and `expectHash` (CE-04)

Slides and blocks can carry an `id` (core's `assignIds` fills the missing ones; `editor.assignIds()` does it as one undoable edit and returns `null` when none is missing). A path may name an element by id instead of by index, `slides.@intro.title` or `/slides/@intro/blocks/@kpi/text`, in `get`, `set` and `applyPatch`; the session resolves it against the open document.

By default the events are unchanged and carry index paths. Create the session with `idPaths: true` and every change and every `subscribe` event also carries the same patches addressed by id, each written against the document it applies to:

```js
const editor = createEditorSession(doc, { idPaths: true });
editor.subscribe((event) => {
  event.patches;          // [{ op: "replace", path: "/slides/1/blocks/1/text", value: "Edited" }]
  event.idPatches;        // [{ op: "replace", path: "/slides/@kpis/blocks/@note/text", value: "Edited" }]
  event.idInversePatches; // patch events; undo events have idPatches and idRedoPatches
});
```

The id form still means the same thing on a replica whose slides are in another order, so a host can send it to a sync server or attach comments to it. Elements without an `id` keep their indexes, and an insertion keeps its index (or `-`) as the last token. It costs one extra walk of each patch.

`editor.documentHash()` is core's `documentHash` of the open document (`sha256:` and 64 hex digits, independent of key order). Pass it to `editor.applyPatch(ops, meta, { expectHash })` and the edit applies only while the document is still that one; otherwise it throws an `OPFEditorError` with code `patch-hash-mismatch` (`details.expected`, `details.actual`), changes nothing and emits nothing.

## Catalog Controls

Catalog helpers commit catalog references (`id` or `name:id`) that resolve in the document or the session's registered catalogs, instead of accepting freeform incompatible values:

```js
import {
  createCatalogSelect,
  getCatalogOptions
} from "@openpresentation/opf-editor";

getCatalogOptions("themes", { editor }).map((option) => option.id); // references, embedded records first

const themeSelect = createCatalogSelect(editor, {
  path: "design.theme",
  catalogKind: "themes",
  label: "Theme"
});

toolbar.append(themeSelect);
```

References that resolve nowhere throw before they reach the document. Existing object-form references keep their sibling override fields and replace only `id`.

## Dimension switches

`@openpresentation/opf-editor/switches` turns "switch this pptx.gallery dimension to X" into one validated, undoable transaction. It covers the 14 gallery dimensions (FF-16, [font-fidelity-everywhere](https://github.com/OpenPresentation/opf/tree/main/docs/programs/font-fidelity-everywhere)) and, after them in `SWITCH_DIMENSIONS`, the two document-level choices the gallery does not page yet: `slide-sizes` and `purposes` (RR-41, [opf#293](https://github.com/OpenPresentation/opf/issues/293)):

```js
import { switchDimension, prepareDimensionSwitch, SWITCH_DIMENSIONS } from "@openpresentation/opf-editor/switches";

switchDimension(editor, "font-schemes", "georgia");                      // /design/fontScheme
switchDimension(editor, "charts", "line", { slideIndex: 1 });            // /slides/1/chart/type
switchDimension(editor, "blocks", "list", { path: "slides.2.blocks.0" }); // replace one block
editor.undo();                                                            // one step per switch
const { patches, presentation } = prepareDimensionSwitch(editor.presentation, "themes", "studio"); // preview only
```

| Dimension | Document patch | Notes |
| --- | --- | --- |
| `layouts` | `/slides/N/layout` | Needs `slideIndex`. Adds the blank payloads the layout declares, like the JSON editor's layout choice; existing content stays. |
| `color-schemes`, `font-schemes` | `/design/colorScheme`, `/design/fontScheme` | Deck by default, one slide with `slideIndex`. An inline object value is replaced by the bare id, except an accent font in a font scheme object, which stays (`{ id, accent }`). |
| `themes` | `/design/theme` | The theme's own color scheme, font scheme, background (and, at the deck, size) apply: overrides of those at the switched scope are removed, nothing is copied out of the record. On a slide whose deck sets one of them, the theme's value is written on the slide (its references qualified with the theme's catalog group). `bundle: false` changes only the reference. |
| `languages` | `/language` | A BCP-47 tag (`en-US`, `ja`) or a language object; `listSwitchOptions` offers core's `LANGUAGES`, labeled from `vocabularies.languages`. |
| `narratives`, `tones`, `audiences` | `/narrative`, `/tone`, `/audience` | Catalog references; `audiences` accepts one or an array. A custom narrative is a `catalogs.custom.narratives` record; slides keep their `beat` links. |
| `backgrounds` | `/design/background` | A background object or a shorthand string (theme slot such as `dark1`, a hex color, or an image source: a cover image). |
| `headers-footers` | `/design/header`, `/design/footer` | `{header?, footer?}`: an absent field stays, `null` removes it. |
| `image-treatments` | `<image block>/fit`, `/focus`, `/shape`, ... | Needs `path` (the image block). The fields of `setImageTreatment`; `null` removes one. |
| `socials` | `/speaker/socials/<platform>` or the `organization` | `{platform, handle}` with `owner` and `index`; the owner must exist. The platform is a key of core's `SOCIAL_PLATFORMS`. |
| `charts` | `<chart owner>/chart/type` | The slide's first chart, or the block named by `path`. The data is kept as it is and only the document schema is checked: switching does not verify that the data suits the new type (`compatibleChartTypes` lists the types the data can use; map types, for example, expect their own data). |
| `blocks` | replaces one block, or with `convert: true` moves its content to the new kind | `path` names a complete `blocks/N` block or a slide/region with one content field. The value is a block kind or a block object. See *Content-type conversion*. |
| `slide-sizes` | `/design/dimensions` | One of the schema's ten presets (`SLIDE_SIZE_PRESETS`: `16:9`, `4:3`, `16:10`, the social-feed ratios `1:1`, `4:5` and `9:16`, `letter`, `a4`, `widescreen`, `standard`). Deck only (`slideIndex` is refused: a presentation has one slide size). The preview recomposes at the new canvas and the PowerPoint export writes the matching `p:sldSz`; a custom size (inches) is replaced by the preset. `listSwitchOptions` labels each preset with its inches; `currentSwitchValue` reads `design.dimensions`, else the theme's size. A slide's design cannot set `dimensions`, so nothing shadows the deck's size. A deck-scope theme switch still writes its own size; a slide-scope one does not. |
| `purposes` | `/purpose` | A `purposes` catalog reference, any free-form goal text (not checked against the catalogs), or a Purpose object. `record` embeds a gallery item's purpose record. Authoring metadata: the preview does not change. |

A deck-level design switch cannot reach a slide that carries its own value for that key. The result lists those slides in `shadowed`; `clearSlideOverrides: true` removes the overrides in the same transaction. `record` embeds a gallery item's catalog record in the same transaction, under the group whose source is `recordSource` (else `custom`), when the document does not embed it yet. `catalogs` are the host's catalogs (merged after the session's when a panel calls the switch). Every switch is validated: an unknown catalog reference, an invalid value or an invalid resulting document throws before anything changes, and switching to the current value commits nothing. The editor session emits the usual `patch`, `undo` and `redo` events with `meta.source: "dimension-switch"` and `meta.dimension`, so the canvas and any host preview recompose from the switched document. `resolveSlideContext(presentation, slideIndex).options.fontFamilies` (core) returns the heading, body and code families the preview measures and the export names.

### Content-type conversion (RR-06, RR-26)

`blocks` replaces a block by default and discards its old payload. Pass `convert: true` (or call `convertBlock`) to move the block's own content into the new kind instead. A conversion keeps the user's content and never adds any: no value, label, date, number or sentence is invented, what a target kind cannot carry is reported in `loss` rather than dropped silently, and a pair with no meaningful mapping is refused. The converters themselves are pure functions in core, `@openpresentation/opf/convert` (see [content conversions](https://github.com/OpenPresentation/opf/blob/main/docs/conversions.md) for every pair, its loss report and the decisions behind them); this entry point is the transaction around them: it finds the block, guards the patch with a `test` of what it read, validates the document and applies one undoable step.

```js
import { convertBlock, blockConversionTargets, prepareBlockConversion } from "@openpresentation/opf-editor/block-convert";

blockConversionTargets(editor.presentation, "slides.2.blocks.0");
// [{ kind: "list", label: "List", available: true, lossless: true, loss: [] }, { kind: "metric", available: false, reason: "The first line is longer than 24 characters, ..." }, ...]
const change = convertBlock(editor, "slides.2.blocks.0", "list"); // one undoable step
change.lossless; change.loss; // for example [] or ["text formatting", "list nesting levels"]
convertBlock(editor, "slides.2.blocks.0", "table", {}, { delimiter: "," }); // the fifth argument is core's conversion options
switchDimension(editor, "blocks", "list", { path: "slides.2.blocks.0", convert: true }); // the same through the switch (`conversion` carries the options)
```

| From | To | What happens |
| --- | --- | --- |
| text | list | One item per line; indentation and `-`, `*`, `1.` markers become nesting levels (numbering is reported); blank lines are dropped and reported. Run formatting stays. |
| text | quote | The text is the quote. A trailing dash line (`— Name, Title`, `–`, `--`, `~`, `-`) is the attribution and a second one the source; only unambiguous endings are read. Formatting is flattened and reported. |
| text | metric | The first line (at most 24 characters) is the value (a canonical number becomes a number), the second the label, the rest the description. Refused when the first line is longer. |
| text | code | One fenced block gives the source, the language and the file name; nothing is guessed from the code. |
| text | timeline | One event per line; `2024 — Launch`, `Q1 2026: Pilot` and `Jan - Kickoff` give `when`; an indented line is the previous event's description. |
| text | table | A Markdown pipe table, tab-separated lines or a `delimiter`; refused without that structure. |
| list | text, timeline, table | Nesting becomes indentation (lossless) or is reported; a description is kept as an indented line or an event description; a table has one column, or text and description, with no invented headings. |
| quote, metric, code | text | The quote, then `— attribution` and `— source`; the metric as `value unit`, label, description and delta (a trend is reported as lost); code in a fenced block that keeps its language and file name. |
| timeline | text, list, table | `when: what` per event with the description indented; a table has `When`, `What`, `Description` columns for the fields in use. Lossless apart from the timeline name and description, and each event's `status`, which a conversion reports as lost (`timeline event status`). |
| chart | table | Inline data only. A chart's type is reported as lost. |
| table | chart | Needs a plain label for every column and numbers after the first; styled, merged or rich cells and external data are refused. |
| table | list, timeline, text, metric blocks | First column is the item; columns are read by heading (`When`, `What`, `Value`, ...); Markdown or tab-separated text. Dropped columns and headings are reported. |
| group of metrics | table | A group (or a slide, or a region) whose blocks are all metrics; only the columns in use. |

Images, videos and any other group have no conversion. Everything else is replacement. `blockPathForSelection(presentation, selectedPath)` maps a selection such as `slides.0.blocks.1.text` to its block for a host that offers the control on selection, and `metricGroupForSelection` finds the group of metrics around a selected metric. Conversions are guarded by a `test` operation, so one built from a stale read cannot overwrite a concurrent edit.

### Content actions (RR-26)

`@openpresentation/opf-editor/content-actions` holds the other pure transforms of core's `/convert` as editor transactions, and `setMetricTrend(editor, "slides.0.blocks.1", "down")` (`null` removes it; `readMetricTrend` reads it) sets a metric's trend as one undoable step: the trend field the canvas opens from the arrow drawn for it (LH-123) and the selection panel's "Trend" select. Every action has a `prepare...` form that returns `{ presentation, patches, path, changed, lossless, loss, reason }` without touching a session (pass `{ validate: false }` for a dry run that only needs the loss report), and an applying form that is one guarded, validated, undoable step. A refusal throws `content-action-refused` with core's reason.

| Action | Applying form | What it does |
| --- | --- | --- |
| List levels | `shiftListItems(editor, listPath, [indexes], delta)` | Indent (`1`) or outdent (`-1`) items; a level is at most one deeper than the item above, items under a moved item move with it, nothing is lost. |
| Group | `groupBlocks(editor, containerPath, [indexes])`, `ungroupBlock(editor, groupPath)` | Wrap blocks of a slide or group in a group, or dissolve one (its composition and id are reported). |
| Regions | `placeBlocksInRegions`, `regionsAsBlocks`, `moveSlideRegion` | Give each block its own named region (no overlap), turn regions back into blocks in reading order (placement is reported), move or swap a region. |
| Images | `moveImageToDesign(editor, blockPath, "background" \| "watermark", options)`, `moveImageToContent(editor, slideIndex, source)` | Promote an image block to the slide's background (it keeps alt, fit, focus, opacity and overlay) or watermark and back; what the target cannot hold is reported. Bleeding an image to an edge beside the content is the block's `placement`, not a move. |
| Slides | `splitSlideByBlocks`, `splitSlideOnOverflow`, `mergeSlides`, `unpaginateSlides` | Split a slide by its blocks, or where it overflows through the existing pagination (the change carries `pages`), merge consecutive slides, and put paginated slides back together from `pages`. Each is one undo step made of per-slide `test`, `replace`, `remove` and `add` operations. |

### Icons (LH-166)

`@openpresentation/opf-editor/shape-options` edits shape blocks (SH-06) as one undoable step each: `insertShape(editor, { slideIndex: 0, shape: "chevron", block: { text: "Plan" } })` adds one (the change's `path` is the new block), `setShapePreset(editor, path, "star5")` changes the preset and keeps the adjust values the new one also has, `setShapeAdjust(editor, path, { adj1: 0.4 }, { size })` writes adjust values as fractions and degrees pinned to each handle's range (`await loadShapeEngine()` first; `null` removes one), and `setShapeProperties(editor, path, { fill, stroke, style, shadow, innerShadow, glow, softEdge, reflection, blur, rotate, flip, text, verticalAlign, padding, textDirection, alt, decorative, hidden, link, aspectRatio, opacity })` sets or removes (`null`) any of them (given flat; the editor writes the shape's own inside `shape`), with empty values (empty text, `false`, rotation 0) removing their key and a refused value (`invalid-shape`, `shape-adjust-unknown`, or `invalid-opf-edit` with the schema's message) changing nothing. `searchShapes("speech bubble")`, `shapeGroups()` and `readShape` read the catalog and a block; each `prepare...` form returns the patches without a session. `@openpresentation/opf-editor/shape-overlays` edits the slide's overlay shapes and connectors (`slide.shapes`, SH-04) as one undoable step each: `insertOverlayShape(editor, { slideIndex, shape: "star5", center })` adds a shape on top of the slide (fractions at the preset's proportions; the change's `path` is `slides.0.shapes.2`), `setOverlayFrame(editor, path, { x, y, width, height })` moves and resizes it (fractions with signed x/y preserved across the slide edge; a shape attached to a block, `at`, takes `{ offset, width, height }` and keeps its anchor, and `x` or `y` on it throws `overlay-anchored`), `detachOverlay(editor, path, frame)` frees it into fractions, `moveOverlayLayer(editor, path, "front" | "forward" | "backward" | "back")` restacks it (array order), `removeOverlay` deletes a shape with the connectors that end on it, `connectShapes(editor, { slideIndex, from, to, route, stroke })` joins two blocks or overlay shapes (paths; an end with no `id` is given one in the same patch, so one undo takes it back) and `setConnector(editor, path, { route, from, to, fromSite, toSite })` changes a connector (`fromSite` and `toSite` are the `site` of the `from` and `to` ends) (its line goes through `setShapeProperties(editor, path, { stroke })`). `listConnectionEnds`, `readOverlay` and `slideIsRtl` read; each `prepare...` form returns the patches without a session. The canvas draws a selected overlay shape's frame (eight resize handles and a move grip; `shapeTools: false` turns it off with the adjust handles) and `canvas.connect({ route, stroke, onStatus })` is the Connect tool (click the start, then the end; Escape cancels; `done` resolves with the change). `@openpresentation/opf-editor/shape-picker` is the DOM: `createShapePicker(container, { onPick })` (PowerPoint's nine gallery groups, a search by DrawingML name and common words, a tile drawn from each preset's geometry) and `createShapeMenu(button, { onPick })`, a popover under a button (the playground's **Insert shape**). The canvas shows a selected preset shape's yellow adjust handles (`shapeTools: false` turns them off), and `createDesignControls` has a `shape` section, **Selected shape**, for every property above.

`@openpresentation/opf-editor/icon-options` edits the `icon` of a list entry, a metric and a group as one undoable step each. `setIcon(editor, "slides.0.blocks.1.list.2", "lucide:truck")` sets or changes it (a path inside the target works too: `readIcon` and `iconTargetForSelection` find the entry, metric or group of a selection), `removeIcon(editor, path)` or `setIcon(editor, path, null)` removes it, and `setSvgIcon(editor, path, svg, { name })` pastes an SVG: it goes into the deck's `icons` map under the name and the target references that name, in one patch list. The same SVG is reused by name, a taken name is refused (`icon-name-taken`) unless `replace: true`, and removing the last use of a deck icon removes it from `icons` (`prune: false` keeps it). A bare entry or metric becomes `{ text, icon }` or `{ value, icon }`. An SVG core cannot use as an icon (a script, an event handler, an external reference, a raster, no size) throws `icon-invalid` with the `opf/icon-invalid` finding's message, an unknown set icon `icon-unknown`, and nothing changes. Every function has a `prepare...` form that returns `{ presentation, patches, path, changed, icon, name? }` without touching a session.

The editor bundles no icon set. The host registers them with its catalogs (`createEditorSession(deck, { catalogs: [gallery, galleryIconSets(fetchIcons("/opf-icons/"))] })`, `galleryIconSets` and `fetchIcons` from `@openpresentation/gallery/icon-sets`, over the package's `dist/icons/` files the host serves; `galleryIconSets()` in Node), and `listIconSets(editor)` (with an `error` for a set that could not be read), `loadIconSets(editor, ids, { icons, keywords })` (only the icons asked for; `await loadIconSets(editor)` loads the icons the deck draws, so `composeSlide` draws them) and `searchIcons(editor, "delivery", { set, limit, offset })` read what is registered (a set's icon is read on demand: after `setIcon`, a headless host awaits the change's `ready` before `composeSlide`; the canvas waits by itself): every word must match an icon's name or its source package's keywords, a whole name ranks first and the first registered set breaks ties (the ranking of the MCP's `search_icons`). `setIconGlyph` and `iconGlyph` return plain path data to draw an icon without core. `@openpresentation/opf-editor/icon-picker` is the DOM control (`createIconPicker(container, { editor, getSelectedPath, catalogs, onChange, onStatus })`): the selection's icon, "Choose icon…" opening a search (Enter takes the first match, Escape closes), a set filter, the deck's own icons and "Paste an SVG" with an optional name, which shows a refusal under the box. `createDesignControls` mounts it in its selection section, so the playground, the workspace and the Studio all have it.

The playground's Content tab mounts the block-level and slide-structure actions (`slide-content` section of `/design-controls`). Slide-level split and merge are in the playground's slide menu (the slide manager's `contentActions` option) as well as in the API.

### Pickers: options, chart types and current values

`listSwitchOptions(presentation, dimension, { catalogs, vocabularies })` lists what a dimension offers: a catalog dimension lists core's `catalogRecords` (the document's embedded records first, then the host catalogs'), each with the reference to write; `charts`, `socials` and `languages` list core's vocabularies, labeled from `vocabularies` (`catalogDisplay` from `@openpresentation/gallery`, supplied by the host). `compatibleChartTypes(presentation, { slideIndex, path })` lists the chart types the chart's inline data can use as it is, by data shape: the first column labels the categories and each further column is a series (how the renderers read it), a type with N series needs exactly N value columns, except that stacked types and the combo chart take that many or more (combo: two or more), and the single-series, distribution and geographic types are offered only where they fit. Switching a combo chart to another type removes the lines and the axis from its `series` and its `axes.secondary`. It is data-shape compatibility, not a claim that an engine draws the type. `currentSwitchValue(presentation, dimension, { slideIndex })` reads the value back as `{ value, scope }`.

## Library browser (CE-22)

`@openpresentation/opf-editor/library-panel` shows catalog records by kind with a picture of each: themes, color schemes, font schemes, layouts, narratives, audiences, purposes and tones. People search by name, description or keyword and apply one to the presentation, or to the current slide, with a click. Each choice is one undoable step. `mountLibrary` fills a container: a tab of the Studio, as here, or a library page. It opens no dialog.

```js
import { mountLibrary } from "@openpresentation/opf-editor/library-panel";
import { documentSource, gallerySource, urlSource } from "@openpresentation/opf-editor/library";

createOpfEditor(host, {
  document,
  catalogs,
  layout: "studio",
  studio: {
    hostPanels: [{
      id: "library",
      label: "Library",
      mount(element, editor) {
        const library = mountLibrary(element, {
          editor: editor.session,
          getSlideIndex: () => editor.slideIndex,
          sources: [gallerySource(catalogs), documentSource(), urlSource("https://example.com/catalog.json")]
        });
        return library.destroy;
      }
    }]
  }
});
```

- **Sources** say where records come from: the registered catalogs, the document's own records, or an address that returns a catalog or an OPF document. An address is read on first use, without credentials. A source of your own is `{ id, label, load }`, where `load` returns catalogs. Without `sources`, the browser offers the registered catalogs and the document.
- **Records from a catalog you did not register** are copied into the document, in a catalog group of their own, with the color and font schemes a theme names and every record they build on (`extends`). The document's own references keep their meaning. If one of those records cannot be copied, applying stops with `library-record-incomplete`; if the document already holds another version of the record, applying stops with `library-record-differs` and changes nothing.
- **`suggest`** adds a Suggest button. It receives the kind, the search text, the records and the presentation, and returns ids or keys, best first. Suggestions are shown for the person to choose; anything that is not in the library is left out.
- **`preview`** replaces the drawing of a record with an element or an image address, such as a layout preview of `@openpresentation/gallery/previews` that you serve.

`@openpresentation/opf-editor/library` has the same without a view: `listLibrary`, `searchLibrary`, `prepareLibraryRecord` (the patch only) and `applyLibraryRecord`.

## Picture search

Hand the canvas a picture search, and Add content, Image gets a search box with the pictures it finds. A click copies the picture into the deck, as an upload is, with its alt text, its source and what its license asks for. The picture then shows and exports without the network.

```js
import { galleryPictureSearch } from "@openpresentation/opf-editor/picture-search";

createOpfEditor(host, { document, canvas: { pictureSearch: galleryPictureSearch() } });
```

`galleryPictureSearch()` asks the public search of opf.gallery when a person searches. It sends the words and the kind of picture, and nothing of the deck. Pass another address for a gallery you host, or a function of your own: `({ query, gallery, limit, signal }) => ({ total, pictures })`. Without `pictureSearch` the editor asks nobody.

## Design options (RR-06)

`@openpresentation/opf-editor/design-options` edits the design-level settings that used to need All properties. Each call is one validated patch and one undo step, at the deck or on one slide with `slideIndex`; `null` removes a value so it is inherited again. `prepare...` forms return the patch without touching a session.

Color variants (RR-96, needs core 0.23): `@openpresentation/opf-editor/design-variants` edits `design.variant`, PowerPoint's Variants for the deck's one color scheme: a mapping over its twelve slots (never a second scheme) that says which slot is the background, and so the text and the alternate surface, plus an optional accent order. `setDesignVariant(editor, "dark1")` writes the slot name (so it keeps following the scheme), at the deck or on one slide with `{ slideIndex }`; `{ accents: [...] }` reorders the six accents and keeps the background; `null` removes the variant (a slide then follows the deck); `{ clearSlideOverrides: true }` also removes slides' own variants that would hide a deck change, and the result's `shadowed` lists the slides whose own variant or plain background color still does. Choosing a background also removes the plain color the same scope sets as its own `background` (a theme slot or a solid color), which would stay on the slide under text of the other tone; a picture, gradient or pattern stays, and `{ keepBackground: true }` leaves the color too. `readDesignVariant` reports the scope's own variant and the effective one (core's resolution, so a theme-slot background or a picture's `tone` counts) and `variantSwatches` the ten variants (`light1`, `light2`, `dark2`, `dark1`, the order of PowerPoint's Background Styles, then `accent1` to `accent6`, whose text is the scheme's light or dark family by contrast, from core's `colorMapFor`) as colors built from the deck's own slots, like PowerPoint's gallery. A slide whose layout decides its variant (a section on an accent, a statement on `surface`, a closing on `brand`; LH-01) reads as `scope: "layout"` with `layout: { background, role? }`, and its swatch is the selected one. The design controls have a "Background style" section with those ten swatches, "Same as presentation" on a slide, and an accent order control; the editor imports core's `normalizeColorVariant`, so it needs core 0.23 (the peer floor moves with the release). The preview and the PowerPoint export read the variant from core's roles (the renderer and exporter releases that follow core 0.23); the editor only commits the patch.

```js
import { setDesignOption, setOrganizationLogo, setHeaderFooterZone, insertZoneValue, insertZoneLogo, getDesignOption, designWarnings } from "@openpresentation/opf-editor/design-options";

setDesignOption(editor, "title.align", "center", { slideIndex: 2 });   // /slides/2/design/title/align
setDesignOption(editor, "watermark", { src: "asset:mark", opacity: 0.1 }); // merges into an existing watermark; "none" hides an inherited one
setOrganizationLogo(editor, "all", "asset:logo");                         // organization.logo: one image for every shape
setOrganizationLogo(editor, "icon", "asset:mark-white", { background: "onDark" }); // a shape's own image for dark backgrounds (the rest keeps what it had)
setDesignOption(editor, "logo", { organization: "beta", shape: "icon" });  // design.logo = "var:organization.beta.logo.icon"; "none" draws none, null the primary organization's
setHeaderFooterZone(editor, "footer", "end", { text: "{{slide.number}} / {{deck.slideCount}}" });
insertZoneValue(editor, "footer", "start", "organization.name", { start: 0, end: 0 }); // puts {{organization.name}} at the start of the start zone's text
insertZoneLogo(editor, "header", "start");                                 // the zone's image becomes var:organization.logo.icon
```

| Option | Writes | Values |
| --- | --- | --- |
| `title.align`, `titleSlide.title.align`, `subtitle.align`, `align` | `design.title.align`, `design.titleSlide.title.align`, `design.subtitle.align`, `design.align` | `start`, `center`, `end` |
| `title.position` | `design.title.position` | `top`, `start`, `bottom` |
| `title.width` | `design.title.width` | `0.15` to `0.6`: the share of the content width a title beside the body takes (`position: "start"`) |
| `title.hidden` | `design.title.hidden` | `true` draws no title on the slide (it stays in the file, the outline and the reading order), `false` shows an inherited hidden one |
| `title.fontSize`, `titleSlide.title.fontSize`, `subtitle.fontSize` | `design.title.fontSize`, `design.titleSlide.title.fontSize` (slides on a title slide layout only), `design.subtitle.fontSize` | `auto`, or points up to 4000 |
| `title.rule`, `titleSlide.title.rule` | `design.title.rule`, `design.titleSlide.title.rule` (slides on a title slide layout only) | `above`, `below`, `none`: the line drawn with the title. `getDesignOption` returns the object form (`{ position, length, width, color, gap }`) as written and the panel shows its `position`; setting a word replaces the whole object at that scope |
| `list.bullet` | `design.list.bullet` | `character`, `image` (picture bullets draw the logo), `none` (no marker and no indent) |
| `list.nodeStyle` | `design.list.nodeStyle` | `filled`, `pale`, `outline`, `tints`: the shapes of a list drawn as a diagram |
| `surface` | `design.surface` | `card`, `none` |
| `image.fit` | `design.image.fit` | `cover`, `contain`, `stretch`: the fit of image blocks that choose none |
| `image.radius` | `design.image.radius` | 0 to 200 slide pixels: the corners of pictures that name no shape |
| `accentFont` | `design.fontScheme.accent` | a family name; the font scheme becomes its object form and collapses back to the bare id when the accent is cleared |
| `logo` | `design.logo` | which organization's logo covers, sections and picture bullets draw: `null` (the primary organization's, the default), `"none"`, a reference such as `"var:organization.beta.logo.icon"`, or `{ organization, shape }` (an organization id and a shape) to write one. A reference to an organization the deck does not have is refused (`unknown-organization`). `readLogoChoice` reads it as `{ mode: "primary" \| "none" \| "reference" \| "custom", organization?, shape?, scope, inherited }`; `parseLogoReference` and `logoReference` convert between the string and `{ organization, shape }` |
| the organization's logo | `organization.logo` (deck only; not a `setDesignOption` option) | `setOrganizationLogo(editor, shape, source, { background, organization })` sets or clears (`null`) it: `shape` is `"all"` (one image for every shape: `organization.logo` is that image) or one of `LOGO_SHAPES` (`full`, `stacked`, `icon`, `wordmark`); `background` is `"both"` (default), `"onLight"` or `"onDark"` (a different image on light or dark slides; the other keeps what the shape had, and a plain image counts as both); `organization` is an index or id (default: the primary organization, `role: "primary"` else the first). A bare logo is the full logo, so setting a shape keeps it as `full`, and a lone plain `full` collapses back to the bare image. `readOrganizationLogo` reads `{ organization, all, shapes }` and `listOrganizations` lists `{ index, id, name, primary, hasLogo }` |
| `watermark` | `design.watermark` | `"none"`, a source, `{ src, opacity }` or the text stamp `{ text, opacity }` (fields merge; a lone source stays a bare source; setting `text` drops `src` and setting `src` drops `text`: a watermark is one or the other) |
| header and footer zones | `design.header` / `design.footer` `.start/.center/.end` | `setHeaderFooterZone` merges every part a zone can hold (`text`, `image`, `date` (`true`, a fixed date, `{ format }` or `{ value, format }`), `socials`; `ZONE_FIELDS`) into one zone, checking each value. Generated values are `{{ }}` variables written in `text`, in the order the author wants and with `\n` between lines: `{{slide.number}}`, `{{deck.slideCount}}`, `{{slide.section}}`, `{{organization.name}}`, `{{speaker.name}}`, `{{deck.name}}` (the entries of `ZONE_VALUES`, the panel's "Insert value" menu). `insertZoneValue(editor, which, zone, name, { start, end, text, slideIndex })` puts one token into a zone's text at UTF-16 offsets (a selection is replaced; the end by default; `text` when a text box holds typing that is not committed yet) as one undoable, validated edit, and `prepareZoneValue` returns the patch without a session. The logo is the zone's `image`, a reference to the organization's logo: `insertZoneLogo(editor, which, zone, { shape, organization, slideIndex })` writes `var:organization.logo.<shape>` (`icon` by default, which fits a zone; `full` is plain `var:organization.logo`; `organization: "beta"` writes `var:organization.beta.logo.<shape>`) as one undoable, validated edit, replacing an image the zone had, and `prepareZoneLogo` returns the patch without a session. Which artwork is drawn (`onLight` or `onDark`) follows each slide's background. The 0.17 `logo: true` and the 0.16 fields `organization`, `speaker`, `section`, `slideNumber` and `slideNumberFormat` are gone with no alias (`{current}` and `{total}` too), and are refused with a message that says what to write instead. A removed field, an emptied zone and an emptied header are all deleted rather than left as `{}`; a removed field, an emptied zone and an emptied header are all deleted rather than left as `{}`. A slide's own header or footer replaces the deck's whole one, so the first edit on a slide starts from a copy of the deck's (its other zones stay), and a slide emptied that way hides the furniture (`"none"`) instead of inheriting it again |

A deck-scope change reports `shadowed` slides whose own design hides it (`clearSlideOverrides: true` removes those values in the same transaction). Results carry `warnings`: a zone image or `design.logo` that names a logo no organization has, or picture bullets (they use the icon shape) with no logo to draw, is reported as `unresolved-logo`, and a zone that shows the organization's social profiles when there are none, or whose text uses a deck-wide variable the document has no value for (`{{organization.name}}` without an organization, `{{speaker.name}}` without a named speaker), or `{{slide.section}}` on a slide without a section, as `unresolved-content`, before export, as `designWarnings(presentation, slideIndex)` does for the current document. `DESIGN_OPTIONS` describes every option for a generic panel, and `getDesignOption` reads `{ value, scope, inherited }`.

### Image uploads (RR-06)

`@openpresentation/opf-editor/assets` turns a local file into an `assets` entry and uses it in the same undoable patch:

```js
import { applyImageUpload } from "@openpresentation/opf-editor/assets";
import { prepareOrganizationLogo } from "@openpresentation/opf-editor/design-options";

const change = await applyImageUpload(editor, file, (reference, presentation) => prepareOrganizationLogo(presentation, "icon", reference, { background: "onDark" }), { alt: "Acme logo" });
change.assetId; // "acme-logo": the document now has assets["acme-logo"] = { src: "data:image/png;base64,...", mediaType, title, alt } and organization.logo.icon.onDark = "asset:acme-logo"
```

`build(reference, presentation)` is any `prepare...` function of this package, so the same upload works for the organization logo (one image for every shape, or each shape for both, light or dark backgrounds), watermark, a background (`prepareBackground`) and a header/footer zone image. The file is checked before anything changes: PNG, JPEG, GIF, WebP or SVG by its bytes (a `.jpg` that is really a PNG, a text file, an empty file and an SVG with script are refused), and at most `maxBytes` (default 2 MiB, `DEFAULT_MAX_IMAGE_BYTES`) with a message that says what to do. A host that stores images elsewhere passes `onAddAsset({ name, mediaType, bytes, size, alt, file })` and returns the reference to use (a web address, or an `asset:` id it added); nothing is then added to `assets`. `setAssetAlt` edits an asset's alt text as one step.

Any other edit that writes a picture into the document as a data URI over 1,000 characters ("Replace image", "Add content", a template's image field, `editor.set`) ends the same way: the session moves the data to `assets` in the same undo step and writes `asset:<id>` in its place. Text typed in the source pane stays as typed; its Problems list offers the move as a fix.

### Backgrounds (RR-06)

`@openpresentation/opf-editor/backgrounds` covers every background form the schema has: a color (a theme slot name alone, such as `"dark1"`, is that theme background), a gradient, a picture and a pattern, each with an optional opacity. A picture is `{ image: { src, alt, fit, focus: { x, y }, opacity, overlay: { color, opacity, edge?, size? } } }`, with the fits `cover`, `contain`, `stretch` and `tile`; a plain cover image is stored as the shorthand string (an `asset:`, `https://`, `data:`, `./` or `../` source). A background never moves content; with `alt` it is meaningful (PowerPoint export draws a picture at the back that carries the text).

Colors are ColorRefs: hex, a scheme slot or role (`accent1`, `surface`, ...) or `var:<id>`. `normalizeBackground` validates with sentences a person can act on (at least two stops, positions 0 to 1, a color that is none of the above), `setBackground(editor, spec, { slideIndex })` is one undoable patch through the `backgrounds` switch, `null` removes the background so the theme's (or the deck's) shows again, and `readBackground` flattens the current one for a form. `PATTERN_PRESETS` is the 54 DrawingML presets (`PATTERN_GROUPS` groups them in five families); PPTX export writes them as native pattern fills and import returns the same name. Radial gradients are not part of the OPF schema (a gradient has an angle and stops), so there is no radial control.

### Image blocks (FA-22, OPF 0.15)

`@openpresentation/opf-editor/image-options` frames one image block: `setImageTreatment(editor, "slides.1.blocks.0", { fit: "contain", focus: { x: 0.5, y: 0.3 }, shape: "roundedRectangle", adjust: { adj: 0.1 }, stroke: { color: "dark1", width: 4 }, opacity: 0.9, recolor: "grayscale", overlay: { color: "dark1", opacity: 0.4, edge: "bottom", size: 0.25 }, aspectRatio: 1.78, placement: { edge: "end", size: 0.45, inset: 24 } })` is one validated, undoable patch (`null` removes a field; the fields are given flat, and the editor writes each inside `image`), and `readImageTreatments(presentation, path)` reads them back with `placeable` and the `usedEdges` other placed blocks take. `readEffectiveImageFit(geometry, path)` reads the fit core composed for the block from a slide's `composeSlide` geometry (`{ fit, auto }`), which is how the Fit select says "Auto (cover)" (LH-126). Placement bleeds the block to one slide edge and composes the title and content in the rest; only a top-level block (`slides.N.blocks.I`) can be placed, at most one per edge, and the slide's own `image` takes no framing fields (`placement-not-top-level`, `placement-edge-taken`). The design panel's `image` section shows these controls for the selected image block.


## Footnotes, citations and captions (RR-34)

`@openpresentation/opf-editor/annotations` edits the core RR-34 fields as validated, undoable session edits (a `test` guard on the edited container, then one replace), so the canvas redraws the caption band, the superscript markers and the slide's footnote area, and Undo restores the document:

```js
import { setCaption, addReference, citeRun, setFootnote, listCitations, referencesSlideFor } from "@openpresentation/opf-editor/annotations";

setCaption(editor, "slides.1.blocks.0", { text: "Figure 1. Adoption by year", align: "center" }); // image, chart, table or video block
addReference(editor, { id: "gartner-2026", text: "Gartner, Market Guide, 2026", url: "https://www.gartner.com" });
citeRun(editor, "slides.0.text.0", "gartner-2026"); // the run shows a superscript marker; the slide lists the reference
setFootnote(editor, "slides.0.text.1", "Internal forecast, not audited.");
listCitations(editor.presentation); // the numbering every engine draws: notes, references, per-slide markers, unused ids
referencesSlideFor(editor.presentation, { title: "Sources" }); // an ordinary list slide to insert
```

`captionTargets`, `readCaption`, `listReferences`, `updateReference`, `removeReference` (refuses while a run cites the id unless `force`, which also removes those cites), `unciteRun` and `runAt` complete the set; every `prepare*` variant returns the patches and the validated candidate without applying them. A string run becomes an object run when it gains a cite or footnote and returns to a string when nothing is left. The module needs the core that ships the fields; on an older core `listCitations` and `referencesSlideFor` throw `annotations-unavailable`.

## Table style and cell merge (RR-06)

`@openpresentation/opf-editor/tables` edits the styled-cell structure with one guarded patch per call (a `test` of the table, then a replace), so the canvas draws the styled and merged table and Undo restores it:

```js
import { setTableStyle, mergeTableCells, splitTableCell, setTableCellStyle, parseTableCellPath } from "@openpresentation/opf-editor/tables";

setTableStyle(editor, "slides.4.blocks.1.table", "banded");                  // or { header: "accent", banding: true, borders: "horizontal" }
mergeTableCells(editor, "slides.4.blocks.1.table", { section: "body", row: 1, column: 0 }, { colSpan: 3 });
splitTableCell(editor, "slides.4.blocks.1.table", { section: "body", row: 1, column: 0 });
setTableCellStyle(editor, "slides.4.blocks.1.table", [{ section: "header", column: 0 }], { fill: "accent", align: "center" });
setTableCellStyle(editor, "slides.4.blocks.1.table", { section: "body", row: 2, column: 3 }, { bold: true }); // a bold number cell keeps its column format and alignment; { bold: null } removes it
```

Styles use scheme roles, so they follow the color scheme, and the renderers keep the text readable on any fill. A style sets the header fill (`theme`, `plain`, `accent`), banded rows and borders (`theme`, `none`, `horizontal`, `grid`); named presets are `theme`, `banded`, `grid`, `minimal` and `open`, and `theme` removes a previous style. A style owns only the fill and border fields of a cell: text color, alignment, bold, padding, values and merges are kept. To bold one cell, set `bold: true` on its style with `setTableCellStyle` (the panel's Bold checkbox does): the cell stays a plain value in a numeric column, so it keeps the column's number `format` and alignment, which rich runs would drop (needs core with `TableCellStyle.bold`). Merging never hides text: covered cells that hold text refuse with `merge-would-lose-content` unless you pass `join: true`, which joins the words into the anchor with a space and keeps run formatting. Other refusals are `merge-overlap` (the region crosses another merge), `invalid-table-span` (outside the table, or a header cell spanning into the body) and `table-cell-covered`. Splitting leaves the formerly covered cells as empty text. `parseTableCellPath` maps a canvas selection to a table and cell, and `describeTableCell` and `readTableStyle` read the current state.

Table alt text (FA-27): `setTableAlt(editor, tablePath, { alt: "North America leads EMEA in Q4." })` writes the table's text alternative (`Table.alt`) as one undoable patch, like a chart's. `alt` is trimmed and an empty string or `null` removes it; `{ decorative: true }` writes the empty alt (decorative, and it wins over `alt`) and `{ decorative: false }` removes an empty alt. It works on a table that shows a shared dataset too, since the alt belongs to the table and not to its data. `readTableAlt(table)` gives `{ alt, decorative }` for a form and `prepareTableAlt` is the headless patch. The table section of the design controls has an "Alt text" field and a "Decorative (no alt text)" box, and find and replace searches `table.alt`. `validate` does not ask for a table alt, so the field is optional.

## Slide management (RR-21)

`@openpresentation/opf-editor/slides` adds, duplicates, deletes, reorders, hides and sections slides. Every function has a `prepare…` form that returns the JSON Patch for a document without touching a session (`{ presentation, patches, changed, selection }`), and an apply form that commits it as ONE validated, undoable change, so a single Undo restores the deck exactly and the preview, thumbnails and PPTX export follow from the document. An operation that changes nothing commits nothing (`changed: false`).

```js
import { addSlide, duplicateSlides, removeSlides, moveSlides, moveSlidesBy, setHidden, addSection, renameSection, removeSection, moveSection, setSection, listSections } from "@openpresentation/opf-editor/slides";

addSlide(editor, { at: 2, layout: "agenda" });    // OPF 0.19: an adaptive template accepts content in named regions
duplicateSlides(editor, [1, 3]);                  // copies follow the last selected slide, with fresh ids (also for content ids)
removeSlides(editor, [4]);                        // a deck keeps at least one slide: cannot-remove-all-slides
moveSlides(editor, [0, 1], 5);                    // `to` is the drop gap in the original order (0 to the slide count)
moveSlidesBy(editor, [2], -1);                    // Alt+Up: a block moves together, a scattered selection one place each
setHidden(editor, [3], true);                     // OPF `hidden: true`; showing removes the field. Omit the flag to toggle.
addSection(editor, 3, "Details");                 // a section starts at slide 3 and runs to the end of its current section
```

Sections are OPF's `section` label on each slide: consecutive slides with the same label form a section, slides without a label form an unnamed run (`listSections` returns `{ index, name, start, count, unnamed }`). Moving slides takes a section decision, `section: "adopt"` (default: the slides join the section of the slide just before them, or after them at the start), `"keep"`, a name, or `null`; drag and drop passes the section of the slide you drop beside, and dropping on a section header starts that section. `renameSection`, `removeSection` (its slides join the section before; `deleteSlides: true` deletes them too) and `moveSection` take an index from `listSections`. Collapsing a section in the list is view state, not part of the document.

`@openpresentation/opf-editor/slide-manager` mounts the slide list as the navigator or, with `variant: "sorter"`, as a thumbnail grid. It selects (click, Ctrl/Cmd+click, Shift+click, Shift+arrows, Ctrl+A), reorders by drag and drop and by keyboard (Alt+arrows; Alt+Left and Right in the sorter), duplicates (Ctrl/Cmd+D), deletes (Delete), and has a toolbar and a context menu (the context menu key, Shift+F10 or a right click) with hide, sections, move to start or end, add with layout and, when the host passes the RR-26 split and merge functions as `contentActions`, split and merge. Every result is announced in a polite live region; the roving tab stop is the current slide; the card names say position, title and whether the slide is hidden or selected.

```js
import { createSlideManager } from "@openpresentation/opf-editor/slide-manager";
const manager = createSlideManager(document.querySelector("#slide-list"), {
  editor, getSlideIndex: () => current, setSlideIndex: (index) => { current = index; redraw(); },
  renderThumbnail: (deck, index) => toSvg(deck, index + 1, { fonts, trace: false }), toolbar: document.querySelector("#slide-toolbar"),
  contentActions, // optional: { splitSlideByBlocks, mergeSlides } from "@openpresentation/opf-editor/content-actions"
});
editor.subscribe(() => manager.render());
```

OPF layouts are one ordered list of named content regions, nested with splits for two dimensions (a record has a `direction` and `regions`). The slide manager's `openLayoutPicker("apply")` groups the matching Gallery package’s built-ins by intent (40 in this source) and applies one to the current slide; `openLayoutPicker()` adds a slide. Pass `renderLayoutPreview(presentation, slideIndex, choice)` to render the current slide with each candidate through the shared renderer. The picker shows the record's `preview` when supplied, otherwise a diagram of its regions and splits. It retains content when switching.

Layouts are built with the layout editor (see [Layout editor](#layout-editor-rr-99)); it replaces the earlier `openCustomLayoutEditor` dialog. The headless `layoutFromRegions`, `prepareCustomLayout`, `saveCustomLayout` (with `{ replace: true }` to edit a layout the deck already has) and `pinBlockToRegion` operations are in `/layout-templates`. Canvas Arrange mode shows every template region; empty ones say “Drop content here”, and a top-level block can be dragged or chosen by keyboard for a validated region pin. A full or incompatible region refuses the edit instead of silently ignoring the pin. The host registers the 0.19 catalog with the session; the editor ships no catalog data.

`@openpresentation/opf-editor/outline` and `/outline-view` edit the deck as an outline: a row per slide title, subtitle, text paragraph and list item, and a read-only row for content that is not text (a chart, a table, an image) or text that carries formatting, so nothing is flattened away. Typing commits as one change when the row loses focus or on Enter. Enter adds a line (after a title: a slide), Alt+Up and Alt+Down move a bullet with the bullets nested under it, or a slide with its text, Alt+Shift+Right demotes and Alt+Shift+Left promotes. Demoting a bullet nests it (`level`); promoting a top-level bullet turns it into a new slide that takes the bullets after it; demoting a plain slide makes it a bullet of the slide before it (refused, with the reason, when that would drop content such as notes, blocks or a design). Backspace on an empty line removes it. Tab keeps moving focus, so the outline is no keyboard trap.

## Slide navigator and thumbnail strip (RR-98)

Two framework-neutral DOM factories for the slide row under the canvas. Both follow the editor session on their own, take `density: "comfortable" | "touch"` (32px or 40px controls) and style themselves with the `--opf-ui-*` tokens (`src/styles/navigator.css` and `thumbnails.css`, part of `styles.css`; no fallbacks). Icons are the Lucide ChevronLeft and ChevronRight paths (ISC license), inlined; nothing loads from a network.

`@openpresentation/opf-editor/slide-navigator`: previous and next buttons around a mono counter ("01 / 03"; both numbers pad to the width of the slide count, so "001 / 120" from 100 slides). The buttons disable at the ends, and focus moves to the other one when the pressed one disables. With the navigator focused, Left, Right, Up, Down, Home and End move; `bindKeys(target)` adds page-level Left and Right that ignore typing in inputs, selects and editors (CodeMirror, contenteditable), menus, dialogs, modified keys and events another handler already took.

```js
import { createSlideNavigator } from "@openpresentation/opf-editor/slide-navigator";
const nav = createSlideNavigator(document.querySelector("#slide-nav"), {
  editor, slideIndex: current, density: "comfortable",
  onChange: (index) => { current = index; redraw(); },   // the user moved (also when a shrinking deck clamps the index)
  labels: { previous: "Previous slide", next: "Next slide" },
});
nav.bindKeys(document);   // returns an unbinder; destroy() removes every listener
nav.setSlide(3);          // show a slide the host chose; no onChange
nav.refresh();            // the count follows the editor by itself; pass `presentation` (an object or a function) instead of `editor` for a static deck
```

`@openpresentation/opf-editor/thumbnail-strip`: a `nav` of real slide renders. Each item shows a mono index and the slide title ("Untitled" when it has none); the current one has `aria-current="true"`, an accent ring and is scrolled into view (the strip scrolls itself, never the page). It is horizontal by default; `orientation: "vertical"` stacks it. Arrow keys move focus along the strip (one tab stop), Enter or Space chooses. Thumbnails use the renderer, catalogs and fonts handle the canvas uses (`fonts`, `renderOptions`), wait for the faces the document needs, and are lazy: the items near the viewport draw first through IntersectionObserver (everything draws at once without it, or with `lazy: false`).

```js
import { createThumbnailStrip } from "@openpresentation/opf-editor/thumbnail-strip";
const strip = createThumbnailStrip(document.querySelector("#thumb-strip"), {
  editor, fonts, renderOptions: { catalogs }, slideIndex: current, size: 128,
  onSelect: (index) => { current = index; redraw(); },
});
strip.setSlide(current);               // follow the host
strip.refresh({ clear: true });        // redraw now; clear drops the cache (after the host loaded fonts)
```

Thumbnails are cached by `@openpresentation/opf-editor/thumbnail-cache` (`createThumbnailCache({ toSvg, getOptions })`, promoted from the playground example with the same behavior). An entry is keyed by the slide's index, the slide count and the slide's own content, so an edit renders only the slides it changed, in one `toSvg` call that resolves the deck once. Deck metadata, section labels, registered catalogs and render settings are the cache's context: a change to any of them drops every entry, because inherited furniture and design change other slides too. `prepare(deck, indices)` renders only the listed slides, which is how the strip stays lazy. Share one cache between views with the strip's `cache` option.

## Overfull slides: the export's continuation in the editor (LH-99)

The export continues an overfull slide of two or more sibling blocks of one kind (eight timelines, five tables) on further pages (core `continueOverfull`, LH-90). The editor never changes the document for it and never shifts a slide index: selection, paths, slide numbers, `setSlide`, `goTo` and every callback address the slides of the document. It shows the split as a preview, measured with the fonts handle the canvas draws with, once the faces are loaded:

- **Thumbnails** (the strip and the slide list): the continued slide is one thumbnail, its slide as written, drawn as a stack of pages with its page count ("2 pages", in the button's name too). The strip's `labels.pages` (`"{count} pages"`) translates it; the slide manager takes `pagesOf(presentation, index)`, which the workspace passes.
- **Canvas**: the slide is edited as written, so every block stays editable at its own path. An indicator in the bottom-right corner ("Exports as 2 slides" and a button per page) opens a read-only preview of each page over the canvas, drawn by the same `toSvg` call the export makes on its deck; "Back to editing" or Escape closes it. `canvas.pages` (`{ count, page }`), `canvas.previewPage(page | null)`, `onPages({ slideIndex, count, page })` and `pageLabels` are the API.
- **Presenter**: the pages are steps after their slide, as in the player: Next and Previous step through them (Previous from a slide's first page lands on the last page of the slide before), the counter reads "02 / 03 · 2/2", `getPage()` is the page shown and `onPageChange(index, page)` hears each step. `goTo(index)` and `getSlide()` stay deck indices.

Why a preview rather than drawing the pages on the canvas: an edit addresses the source slide's paths, and a page holds only some of its blocks under another index. Editing the slide as written keeps every block reachable in place; the stack and the page count say at a glance that the slide continues, and the preview shows exactly what the PDF and PPTX draw. `continuation: false` (on `createOpfEditor`, the canvas, the strip and the presenter) draws every slide as written.

## Data grid (RR-24)

`@openpresentation/opf-editor/data-grid` mounts a spreadsheet-like grid for a chart's inline data (the first column is the categories, each further column a series; an empty cell is a gap, never 0) and for tables (rich and styled cells, merged cells drawn with their spans). Cells edit from the keyboard (arrows, Enter, F2, Tab), paste TSV or CSV from Excel and Sheets, copy out as TSV, and rows and columns insert, delete and move, sort (stable and typed) and, for charts, swap. Numbers are read in one stated number format, never guessed; text that is not a number is refused inline with the reason. Every edit is one undoable patch, so the preview redraws from the session events.

```js
import { createDataGrid } from "@openpresentation/opf-editor/data-grid";
import { insertTableRows, deleteTableColumns, sortTableRows, setTableHeader } from "@openpresentation/opf-editor/tables";
import { setChartCells, transposeChart, renameChartSeries } from "@openpresentation/opf-editor/chart-data";

createDataGrid(container, { editor, getSelectedPath: () => selectedPath });
insertTableRows(editor, "slides.4.blocks.1.table", 2);                        // merged cells grow, never split
sortTableRows(editor, "slides.4.blocks.1.table", 1, { direction: "desc" });     // stable, typed, empty cells last
setChartCells(editor, "slides.3.blocks.0.chart", [{ section: "body", row: 0, column: 1, text: "12,5" }], { decimal: "," });
```

Chart columns and table headers may be `DataColumn` objects (`{ name, format }`; the grid keeps the format and shows a formatted column's numbers as the slide draws them, while editing and copy use the raw value), a chart or table may show a shared top-level dataset (the grid edits `/datasets/<id>` through `fields` and says how many items share it), each column has a number format field and each chart a category, X and series mapping (RR-54):

```js
import { setGridColumnFormat, setChartMapping, detachGridDataset } from "@openpresentation/opf-editor/data-grid";
import { prepareDatasetImport, ingest } from "@openpresentation/opf-editor/data";

setGridColumnFormat(editor, "slides.3.blocks.0.chart", 1, "$#,##0.0");   // header "Revenue" becomes { name: "Revenue", format }; null clears it
setChartMapping(editor, "slides.3.blocks.0.chart", { category: "Region", series: ["Revenue"] });
detachGridDataset(editor, "slides.3.blocks.1.table");                   // its own copy instead of the shared dataset
const stored = prepareDatasetImport(editor.presentation, ingest(csv, { as: "chart" }), { id: "revenue" });
editor.applyPatch([...stored.patches, { op: "add", path: "/slides/-", value: { id: "rev", title: "Revenue", ...stored.content } }]);
```

The number rules, paste and copy format, merged-cell behavior, sorting, keyboard and accessibility are in [docs/data-grid.md](docs/data-grid.md).

## Design controls panel (RR-06)

`@openpresentation/opf-editor/design-controls` mounts the controls for everything above in one call. Each control commits one undoable change through the session, so a host that already subscribes to the session (the canvas does) redraws the preview, loads fonts first through its font gate, and the controls themselves follow Undo and Redo.

```js
import { createDesignControls } from "@openpresentation/opf-editor/design-controls";

const controls = createDesignControls(designPanel, {
  editor,
  getSlideIndex: () => slideIndex,
  getSelectedPath: () => selectedPath,
  sections: ["look", "background", "header-footer", "brand", "layout-options", "info", "catalog"],
  vocabularies: catalogDisplay, // from @openpresentation/gallery, in the host app
});
const selectionControls = createDesignControls(contentPanel, { editor, getSlideIndex, getSelectedPath, sections: ["selection", "image", "table", "slide-content"], onSelectPath: select });
controls.refresh(); // when the slide or the selection changes
```

Sections: `look` (theme, color scheme, font scheme, language, this slide's layout), `background` (type, theme slot, solid color, gradient with its stops, image with fit, focus, alt text, recolor and overlay, any of the 54 patterns, opacity; a draft until Apply, with Remove), `header-footer` (choose header or footer and a zone, then every part the zone supports: a text box with an "Insert value" menu that puts the slide number, slide count, section, organization, speaker or deck name at the cursor as a `{{ }}` variable (Enter commits, Shift+Enter starts a new line), an image with an "Insert logo" action (a shape and, for several organizations, an organization; it writes the logo reference as the zone's image), social profiles, and the current or fixed date and format, with a summary of the zones in use), `brand` (the organization logo: one image for every shape, or each of the four shapes for both, light and dark backgrounds, for the organization you choose; which organization's logo and shape covers, sections and picture bullets draw, or none; picture bullets, accent font, watermark), `layout-options` (alignment, the line above or below a title, direction, primary chart, content box, default image fit), `info` (narrative, tone, audience, socials), `selection` (content type with a loss report, list levels, group of metrics, group and ungroup, image to background or watermark, replacement, chart type), `image` (the selected image block's fit, focus, shape, corner radius, border, opacity, recolor, overlay, aspect ratio and placement), `catalog` (reference findings and the explicit "Update from catalog"), `slide-content` (blocks to regions and back, design images back into the content) and `table` (style, merge, split, cell fill, alignment and bold). The panel is native `details`, `fieldset`, `select`, checkbox and text controls with a label on each, so it works with the keyboard and with screen readers: groups open with Enter or Space, a select changes with the arrow keys, text fields commit on Enter or when you leave them, and results and refusals are announced in `role="status"` and `role="alert"` regions. A refused change (an invalid value, text a merge would hide) is explained, changes nothing, and puts the field back. "Applies to" switches the design controls between the whole presentation and the current slide, and a control shows when a slide value is "set on this slide" or "from the presentation". The panel shows options, not explanations: every option is a control with a short label, and a hint (a unit, a range, a consequence) is the control's tooltip and accessible description, never a paragraph under it. It offers only conversions that exist and names what a conversion loses on its option; a type the content cannot become is listed but disabled, with the reason as its tooltip and accessible description. The selected block's structural actions (group with the next block, ungroup the selected group or the group around the block, plus a host's own through `blockActions`, such as the Studio's move up, move down, duplicate and delete) are one row of named icon buttons; a disabled one stays focusable (`aria-disabled`) and names why in its tooltip, and an available one shows its shortcut. The selected block's path is a copyable chip under the section's Advanced (`showPath: false` leaves it to a host with its own Advanced).

In React (or Svelte, or anything else) mount it into a ref and destroy it on unmount; it needs no framework runtime:

```jsx
useEffect(() => {
  const controls = createDesignControls(ref.current, { editor, getSlideIndex: () => slide, getSelectedPath: () => selected });
  return () => controls.destroy();
}, [editor]);
// call controls.refresh() (keep it in a ref) when slide or selected changes
```

The playground mounts both panels (the Design tab, and the selection area of the Content tab). One click on text still enters text editing; the panels follow the selection after Escape. Every image field (organization logo, watermark, background image and header/footer zone image) takes an asset reference (suggested from the document's assets), a web address or a data address, and has a file picker and an alt-text field: the chosen file is validated (PNG, JPEG, GIF, WebP or SVG, up to `maxImageBytes`, 2 MiB by default), added to `assets` and used in one undo step, or handed to your app through `onAddAsset`. Alt text is saved on the asset; typed before an upload it is used for that upload.

Run `pnpm run test:design-controls-browser` (after `pnpm run build:playground`) for the real-browser check of every control, its keyboard operation and its undo.

### What a switch does not establish

A switch changes the document; it does not change what the engines support. Language changes recompose fonts only as far as the installed core, renderer and PPTX packages implement the language and script model (FF-18, FF-19); the editor's own composition measures the Latin families. `image-treatments` previews the image block treatments the renderer draws. `test/switches.mjs` checks the patch, one undo step, undo/redo, and preview refresh for all 16 dimensions (the 14 gallery dimensions, slide sizes and purposes), and for every slide-size preset the composed canvas and the preview viewBox. `test/switches-export.mjs` exports after each switch, undo and redo, checks that every slide-size preset writes the matching `p:sldSz` and re-imports as that preset, and applies opf-pptx's FF-08 typeface check (`checkTypefaces`) to every package it writes.

## Autosave and restore (RR-22)

`@openpresentation/opf-editor/persistence` keeps an editor session in this browser's own storage and brings it back after a reload. It is local only: the module makes no network request, and the data stays in the browser profile (IndexedDB, with localStorage as the fallback). A host that stores documents itself simply does not call it.

```js
import { createPersistence } from "@openpresentation/opf-editor/persistence";
import { createPersistenceUi } from "@openpresentation/opf-editor/persistence-ui";

const ui = createPersistenceUi({ banner: document.querySelector("#restore-banner"), indicator: document.querySelector("#autosave-status") });
const persistence = createPersistence(editor, {
  key: "my-document",                 // names this document; two documents with one key share a stored copy
  storage: "indexeddb",               // default; or "localstorage", "memory", false, or your own { get, set, delete } adapter
  onRestorePrompt: ui.prompt,         // or return "restore" | "discard" | "later" (or a promise) yourself
  onStatus: ui.status,                // "Saved on this device at 2:03 PM", or why autosave is off
  beforeFlush: () => canvas.commit(), // commit a draft before an explicit flush and before the page unloads (the debounced write leaves a draft alone)
});
await persistence.ready;              // { available, offered }: storage opened and read (it does not wait for the user's decision)
await persistence.markSaved();        // after the host saved the document somewhere of its own: not unsaved, and the stored copy says so
```

- **Writes** happen after a change, 800 ms after the last one (at most 5 s late), serialized, and never for a document that was only opened: a stored copy is not overwritten until the document changes. The undo and redo history is stored with it (the newest 200 entries, 2,000,000 bytes at most; set `includeHistory: false` to skip it). `flush()` writes now.
- **Restore** is offered when a stored copy differs from the document the session starts with. `restore()` puts the copy back as one undoable step; into a session nobody has edited it restores the undo history too (`restoreState`, which replays the history against the document and refuses one that does not belong to it, so a stale copy never corrupts the session). If the person keeps editing while the offer is open, the offered copy is first moved aside, so ignoring the prompt never loses it; after a reload the offer mentions the older copy (`restoreEarlier()`). `discard()` deletes the stored copy.
- **Discard failures.** `discard()` joins the autosave write chain and resolves `false` when a storage deletion fails. The recovery offer remains available to restore or retry, and the bundled prompt stays visible without announcing success. A later edit queued during deletion is written afterward. The main and older-copy deletions are separate operations: a partial failure is not rolled back across keys; the retained in-memory offer does not promise atomic recovery across a reload.
- **Unsaved changes.** `dirty` is true when the document differs from the last `markSaved()` (or from how the session started); `beforeunload` warns while it is true (`warnOnUnload: false` to opt out) and a final write is started on unload, `pagehide` and when the tab is hidden. A host that loads a document into the editor (the gallery hands a snippet over) calls `rebase()` so that document is neither autosaved nor warned about until the person changes it. The playground marks the document saved on Save OPF, not on a PowerPoint export (a PPTX is not the OPF document).
- **Degradation.** Private browsing, blocked site data, a failing read or a full store never throw: `status` says `unavailable` or `error` with a sentence the host shows ("... download it to keep it", "browser storage is full ..."), a full store first drops the undo history and then reports, and the next change tries again. Dirty tracking and the unload warning keep working without storage.
- The playground enables it with the key `opf-editor-playground`. A host page sets `globalThis.OPF_EDITOR_HOST = { persistence: { key, storage, onRestorePrompt } }` (or `persistence: false`; `document` starts it with the host's own deck instead of the sample, and `onReady({ editor, session, fonts })` hands the host the live editor and fonts handle) before the script runs; a frame can pass `?persist=<key>` or `?persist=0`. The footer text of the inspector is the autosave indicator and a prompt appears under the document bar.
## Fill template panel (RR-32)

A template is an OPF file with variables (`{{id}}` tokens and `var:id` references, root `"template": true`; see [templates and variables](https://github.com/OpenPresentation/opf/blob/main/docs/templates-and-variables.md)). `/templates` is the headless model and `/template-panel` the DOM panel over it. Both need the core release that ships `resolveVariables` (older cores load them and throw `templates-unavailable`).

```js
import { createTemplatePanel } from '@openpresentation/opf-editor/template-panel';
import { toSvg } from '@openpresentation/opf-render/svg';

const panel = createTemplatePanel(container, {
  editor,
  // The live preview: the template drawn with the values typed so far (unfilled variables show their example).
  renderPreview: ({ presentation, variables, slideIndex }) => toSvg(presentation, slideIndex + 1, { fonts, variables }),
  getTarget: () => ({ path: selectedPath, start, end }), // the text field a token is inserted into; omit to hide that section
  onApply: () => redraw(),
});
```

The panel lists every variable with the input its kind needs (text, number, date, color, link, one-entry-per-line list, and an image source with an asset pick or an uploaded file, 5 MB at most), marks which are filled, defaulted, optional or still needed, says where each is used, rejects a bad value in place, and previews the result as values change. **Fill the presentation** writes the values into the variables and makes the template a normal deck, as one validated, undoable edit (one Undo restores the template). The variables stay, so the same panel changes the values later (**Update the presentation**) or takes new numbers from a CSV, TSV or JSON file. **Fill what is ready** fills only what has a value. **Insert a variable into text** inserts `{{id}}` into the selected text, optionally declaring a new variable in the same edit. A **Built-in variables** section lists the values the document supplies itself (`deck.*`, `speaker.*`, `speakers`, `organization.*`, and `speaker.<id>.*` / `organization.<id>.*` by id), read-only, each with its current value or "not set" and where it is used; they are filled from the document's own fields, not in the panel, and the same names appear in the insert list so `{{speaker.name}}` can be inserted without declaring anything. The three slide-scoped text built-ins (`slide.number`, `slide.section`, `deck.slideCount`; `scope: "slide"` in `listBuiltins`) come last and have no single value: the panel shows them as "varies per slide" (and notes when no slide has a section), because each slide gets its own when it is drawn or exported. After them come the organization logos (`organization.logo`, `.stacked`, `.icon`, `.wordmark`, and the same under `organization.<id>.logo` for each organization; `kind: "image"`, `scope: "slide"`), read-only: they are images placed as a whole image field (`var:organization.logo.icon`), not `{{ }}` text, so the panel shows the `var:` reference, "light or dark artwork per slide" and "no logo yet" when the organization has none, and leaves them out of the insert list. A checkbox marks the document as a template.

The headless pieces are usable on their own: `listTemplateFields(presentation, values)`, `templateStatus`, `previewTemplate`, `createTemplateFill(editor)` (`set`, `setText`, `clear`, `reset`, `preview`, `apply({partial, flatten})`, `refresh(data)`), `declareVariable`, `setTemplate`, `insertVariableToken(editor, path, id, {start, end, runIndex, format, declare})`, `variableToken` (also for built-in names), `listBuiltins(document)` (the built-ins with kind, label, scope, value, availability and uses), `suggestVariableId`. Every write goes through the session. The canvas draws a template with its tokens and a filled deck with its values. The text being edited shows its tokens, so an inline edit never overwrites one with its value; `apply({ flatten: true })` writes the values into the slides and drops the variables. In the Studio, `automationPanel()` from `/automation-panel` does the same as a tab. The slide-scoped built-ins are the exception on both: the renderer substitutes them for the slide it draws (its own number, section and the deck's count), and `editor.composeSlide(index, { slideNumber, slideCount })` composes that substituted slide, while the document and an inline edit keep the token. The playground adds a **Fill template** button.

## Find and replace (RR-25)

`@openpresentation/opf-editor/find` is the headless model and `/find-panel` the DOM panel. The model lists every piece of text in a document (`collectSearchFields`: presentation name and description, header and footer text, and per slide the title, subtitle, tag, section, text and its runs, list items and bullets, code, diagram source and alt text, string metrics and their label, unit and delta, quotes with attribution and source, timeline names, dates and events, chart column labels and string cells, table headers and cells including styled cells, image and video alt text, and speaker notes). Numbers, ids, asset references, URLs, colors and layout names are never searched or changed. `findMatches(presentation, query, { matchCase, wholeWord, regex, notes, slideIndex })` returns the matches with the field, offsets and a context snippet; an invalid regular expression comes back as `error` and an empty match is skipped, and so is a match that touches a variable token such as `{{slide.number}}` (a token is not text, and replacing part of its name would break it or turn it into literal text). `replaceAll(editor, query, replacement, options)` replaces every match as **one** `applyPatch` (one undo step restores every field; a document the schema rejects changes nothing) and `replaceMatch(editor, match, query, replacement, options)` replaces one. In regular-expression mode the replacement reads `$&`, `$1` to `$99`, `$<name>`, `` $` ``, `$'` and `$$`; otherwise it is literal.

**Rich text.** A run array is searched as its runs joined, so a phrase that crosses a bold/plain boundary is found. A match inside one run changes only that run and every run keeps its formatting. A match that spans several runs is replaced with the formatting of the run that holds the first matched character (the Word and Google Docs rule): the matched characters of the later runs are removed, text before and after keeps its own formatting, and a run left empty is dropped (a field always keeps at least one run). A run written as a plain string stays a plain string.

`createFindPanel(container, { editor, canvas, goToSlide, onGoTo, anchor, ... })` mounts a non-modal panel in the editor's one panel frame (shared with Design and Export: a header with Close, one open at a time): the find field with the match count inside it ("2 of 9"), previous and next, the replace field with Replace and All (with an Undo button in the foot), the options as toggle chips (Match case, Whole word, Regex, This slide), and the results grouped under a label per slide. Without `anchor` it is a card in `container`; with one it opens under that element, end-aligned, and as a bottom sheet at 600px and under. A press outside does not close it (you edit the match on the slide); opening Design or Export does. Choosing a result shows its slide and selects the nearest content the canvas can select (`canvas.reveal(path)`; a list item selects its list); the host puts speaker notes or the presentation name in view through `onGoTo`. `installFindShortcuts(panel)` wires Ctrl/Cmd+F (find) and Ctrl/Cmd+H or Ctrl/Cmd+Shift+H (find and replace; macOS reserves Cmd+H, so use Ctrl+H or Cmd+Shift+H there). In the panel: Enter / Shift+Enter or F3 / Shift+F3 step through matches, Enter in the replace field replaces the current match, Ctrl/Cmd+Alt+Enter replaces all, Esc closes and returns focus. The panel is a labeled dialog, its count is a polite live region, an invalid pattern is an alert, and the controls are 44px on a touch screen. A modal dialog that is open keeps its own Ctrl+F. The playground mounts it under the canvas toolbar.

## Image crop and focal point (RR-25)

Select a picture on the canvas and use **Crop picture** (or `canvas.cropImage(path, { tool: "focus" })`, or the inspector's Picture section). The crop layer shows the whole picture with a crop rectangle: eight drag handles, an aspect lock (Free, Original, **Frame shape**, 1:1, 4:3, 3:2, 16:9 and the portrait ratios; Shift while dragging keeps the current ratio), exact pixel fields, Reset, Cancel and Apply. The **Focal point** tool cuts the frame's own shape around a point you click or drag, with a zoom. Keyboard: the crop area takes arrow keys (move), Shift+arrows (resize), plus and minus (scale), Enter (apply) and Esc (cancel); the layer is a modal dialog that keeps Tab inside it. On a phone or tablet the layer fills the screen and the handles have finger-sized targets. Each Apply is one undoable change.

**What is written.** The OPF schema has no crop rectangle (`Asset` is `src`, `alt`, `title`, `description`, `mediaType`, `format`). An image block has a `fit` (cover, contain, stretch) and, since OPF 0.15, a `focus` point a cover fit keeps in view, set in the "Selected image" section (`/image-options`). So the editor writes the crop into the picture itself: the cropped pixels (at the picture's own resolution; JPEG stays JPEG, everything else PNG) become a new entry of `assets` with `description: "Cropped from asset:<id>"`, and the image points at it, in one patch. The preview and the PPTX export both read those pixels, so they cannot disagree about what is shown, and the fit the document already has places the cropped picture in its frame as before (opf-pptx writes its usual `a:srcRect` for a covering placement and none for a contained one; `test/image-crop-browser.mjs` exports a cropped deck and checks that the media is the cropped asset and that the placement matches the preview in both fills). The original asset stays so **Restore original** can put it back (one undo step); a crop of a crop points at the first original and the unused intermediate asset is removed. A vector (SVG) picture is not croppable (it has no pixels; use Fit); a picture hosted on another site is cropped only if the host allows its pixels to be read (otherwise upload it first); a GIF becomes its first frame. The model is `@openpresentation/opf-editor/image-crop` (`describeImage`, `prepareCrop`, `prepareRestore`, `applyCrop`, `cropImagePixels`, and the pure rectangle math `resizeRect`, `fitAspect`, `focalWindow`) and the layer is `/image-cropper`.

## Phone and tablet (RR-25)

At 900px and narrower the playground is one screen: the slide strip on top, the slide in the middle, and a bottom bar (Edit, Design, Find, Undo, Redo) whose Edit and Design open the inspector as a **bottom sheet** that leaves the slide in view above it; the header buttons sit behind More; nothing scrolls sideways down to 320px. On a touch screen the canvas grows each text block's selection target to about 44px (up to 24 slide units each way), a tap on text enters editing at that point, `touch-action: manipulation` removes the double-tap delay, and the field being typed in is scrolled above the on-screen keyboard (visual viewport). The inline field mirrors the slide text, which is smaller than 16px on a phone; iOS would zoom into it on focus, so the playground sets `maximum-scale=1` on the viewport only while a slide text field has the focus and restores it after (embedding hosts should do the same, or keep their own fields at 16px). `test/mobile-browser.mjs` drives six emulated devices (iPhone SE, iPhone 14 Pro, Pixel 7, a 320px Android, an iPad and an Android tablet: Chromium with each device's viewport, scale factor, touch and user agent) through the layout, the sheet, tap-to-type, find and replace by touch and a crop by touch; it does not replace a check on a real iOS Safari.

## Styling and theming (RR-98)

The editor panels ship one stylesheet. Import it once, next to your own CSS:

```js
import "@openpresentation/opf-editor/styles.css";
```

`pnpm run build` writes `dist/styles.css`: the token layer (`src/styles/tokens.css`) first, then every other `src/styles/*.css` in alphabetical order. It is plain CSS with no preprocessor, no `@import` and no `url()`: nothing is fetched. The package bundles no fonts either; load Inter and Geist Mono yourself (or leave the fallbacks: `system-ui` and `ui-monospace`). The panels that existed before it (design controls, review, slide manager, find, fill template, numbering, chart options, data grid, crop, the custom layout editor, the JSON editor and the restore banner) are styled with the tokens and nothing else. The find, review, crop and data-grid components still inject a small fallback stylesheet of their own, so they look as before when you do not import `styles.css`; with it, its rules win whichever `<style>` comes last.

**Tokens.** Every rule reads only `--opf-ui-*` custom properties, defined on `:root` and on `.opf-ui`, light by default. The whole contract, with light and dark values and what each token is for, is in [docs/theming.md](docs/theming.md). `createOpfEditor({ theme })` sets them for you; by hand, set them on the `.opf-ui` elements themselves (every component root carries the class and declares its own defaults, so a value set on a wrapper does not reach it) with a selector that outranks `.dark .opf-ui`:

```css
html .opf-ui,
html.dark .opf-ui {
  --opf-ui-accent: hsl(262 60% 38%);
  --opf-ui-accent-strong: hsl(262 60% 38%);
  --opf-ui-ring: hsl(262 60% 38%);
  --opf-ui-radius: 4px;
}
```

| Group | Tokens |
|---|---|
| Surfaces | `--opf-ui-bg`, `--opf-ui-surface`, `--opf-ui-muted`, `--opf-ui-muted-2` |
| Text | `--opf-ui-fg`, `--opf-ui-muted-fg` |
| Accent | `--opf-ui-accent`, `--opf-ui-accent-fg`, `--opf-ui-accent-strong`, `--opf-ui-ring` |
| Lines | `--opf-ui-border`, `--opf-ui-border-strong` |
| Status | `--opf-ui-danger`, `--opf-ui-warn`, `--opf-ui-success` |
| Code | `--opf-ui-code-bg`, `--opf-ui-code-border` |
| Type | `--opf-ui-font` (`Inter, system-ui, sans-serif`), `--opf-ui-mono` (`"Geist Mono", ui-monospace, Menlo, monospace`) |
| Shape | `--opf-ui-radius-sm` 4px, `--opf-ui-radius` 6px, `--opf-ui-radius-md` 8px, `--opf-ui-radius-lg` 12px |
| Size, depth, motion | `--opf-ui-control-h` 32px, `--opf-ui-shadow-pop` (menus, popovers and dialogs only), `--opf-ui-ease` `120ms ease` (color and border only) |

Put the class `opf-ui` on an element that wraps a mounted component to get the base rules: the font, the text color, `box-sizing: border-box`, a 2px `--opf-ui-ring` outline with a 2px offset on `:focus-visible`, and no transitions under `prefers-reduced-motion: reduce`.

**Dark mode.** The dark values apply under `.dark .opf-ui`, `.opf-ui.dark`, `[data-theme="dark"]` (on the root or any ancestor) and `:root.dark`; `[data-theme="light"]` on an ancestor or on the surface forces light inside a dark page. The host decides when: toggle `class="dark"` or `data-theme="dark"` on `<html>`, or on the wrapper. The stylesheet does not read `prefers-color-scheme`; `createOpfEditor({ theme: { colorScheme: "auto" } })` follows it for you, and a host that mounts components itself sets the attribute from `matchMedia("(prefers-color-scheme: dark)")`. Dark also sets `color-scheme: dark`, so native controls follow.

**Touch.** `data-density="touch"` on an `.opf-ui` element raises `--opf-ui-control-h` from 32px to 40px for everything inside it (the mobile design). The new components take the same value as a `density: "comfortable" | "touch"` option.

The example page `examples/playground.html` loads this stylesheet and keeps only its own page layout in `examples/playground.css`. The JSON editor (CodeMirror) ships no CSS of its own; give its container the class `opf-json` or `opf-code`, or put it inside an `.opf-ui`, to style it. The restore banner is a host element: give it the class `restore-banner`.

## Review panel (RR-29)

`@openpresentation/opf-editor/review-panel` mounts the findings of core's `validate(presentation)` next to the document, grouped by category (format, references, policy, accessibility, layout, content): contrast, text that does not fit, missing alt text, reading order, fonts, links and more (the same rules as `opf validate`; see the [validate guide](https://github.com/OpenPresentation/opf/blob/main/docs/validate.md)). A finding is core's `Finding` (rule id, severity, category, JSON Pointer path, message, `fixes`), so a hosted reviewer that returns a `FindingReport`, such as an AI review on the platform at openpresentation.com, lists its findings in the same panel.

The session itself checks only the `format` category per edit (`validate(presentation, { only: ["format"] })`, no layout is built), and `editor.validation` is that report: `valid`, `findings`, `counts`. The panel runs the full check once the document has been quiet for a moment (`delay`, 300 ms), never per keystroke. The panel reuses only equivalent derived geometry through core's bounded session validator; every selected rule and the entire findings list still run. `panel.refresh()` clears retained geometry and checks immediately. After external resources change, `panel.invalidate()` clears geometry without starting work, then `panel.schedule()` keeps the normal debounce.

```js
import { createReviewPanel } from "@openpresentation/opf-editor/review-panel";

const panel = createReviewPanel(container, {
  editor,
  getSlideIndex: () => slideIndex,
  // the host's measured fonts, per slide, so overflow is judged like the preview
  getValidateOptions: (deck) => ({ fonts: { textMeasurement: (index) => measurementFor(deck, index) } }),
  // optional: a hosted reviewer; its findings join core's, kept per Finding.source (a finding with no source is listed under "review")
  review: async (presentation, { signal, report }) => (await fetch("/review", { method: "POST", body: JSON.stringify(presentation), signal })).json(),
  onGoTo: ({ finding, target }) => select(target.slide, target.path), // target.path: the nearest existing field
  onFocusField: ({ finding, fix, target }) => focusTextField(target.path), // a title, text, link, language or size
});
panel.schedule(); // after the host has redrawn (set autoRefresh: false)
await panel.whenIdle(); // includes the debounce, full core audit and findings DOM update; excludes the hosted hook
```
`workspace.whenIdle()` waits for fonts and the workspace redraw. To measure a settled core review, await it first and then `workspace.review?.whenIdle()`. A pending burst stays pending if another edit reschedules it; destroying the panel releases pending waiters. A hosted review is separate: await `panel.review()` for that asynchronous hook. Unchanged measurement function identities allow geometry reuse; a new function remains safe and conservatively starts cold. Call `invalidate()` when backing resources change behind a stable function.

Findings show a severity word, the slide, the rule id and, for a hosted reviewer, its source. **Go to** selects the content. A fix (core's `FindingFix`: a `title` and an RFC 6902 `patch`) is a single undoable session edit and is refused when the document has changed since the finding (the list is refreshed instead): switching a failing color to the readable one is a one-click safe fix; **Write alt text** opens a field in the panel (an `asset:` reference stores the text on the asset so every use has it); **Mark as decorative** (an empty alt) is an explicit choice flagged as one that changes meaning. `deckStats(editor, options)` from the root entry returns core's `stats` of the open presentation (slide, layout and section counts, words and notes coverage, images and alt text, charts, tables, speaking time) for a deck-info view: neutral facts, never severities, read from the JSON only. A check can be hidden in the panel and shown again, and the list can be limited to errors and warnings or to the current slide. The list re-checks after changes and follows Undo and Redo; arrow keys, Home and End move between findings, Escape cancels the alt-text field and focus stays on a finding after a fix. The `review` hook runs when the author presses its button (`reviewLabel`), or after every re-check with `autoReview: true`: a hosted review can be slow or metered. Its findings stay listed, marked as possibly out of date, until the next run; a failing hook shows its message and leaves core's findings in place. The headless `/review` entry (`mergeFindingReports`, `reviewFindings`, `groupFindings`, `applyReviewFix`, `setReviewAltText`, `markDecorative`) needs no DOM; call core's `validate` for the report itself. `ReviewFinding` is core's `Finding` plus `id`, `dottedPath` and a `slide` that is `null` for the whole presentation.

The full check can only see the document the session holds. While the text in the source pane is not a valid deck, the workspace passes that text's findings to `panel.setSource(findings)` (a syntax error is one error with its message): they lead the panel in a box that says the slides, and the findings listed under it, are the last valid version; the counts line reads "1 error in the source text.", and `onChange` (the workspace's `review` event, and so the review pill) carries the source's counts with `draft: true`. The pill and the Review tab never say "Valid" or "No findings" over text with an error, and all of it clears once the text is a valid deck again. `editor.sourceState.findings` holds the same findings.

## PDF, PNG and SVG downloads (RR-23)

`convert(deck, { format })` from `@openpresentation/opf-editor/export` turns the deck into files in the page, next to the PowerPoint export; the [Export menu](#export-menu-and-agent-handoff-rr-98) is a thin host over it. It has the name and the result of core's in-memory `convert` (OPF 0.18, RR-73): `{ files, findings }`, core's `ConvertResult`.

```js
import { convert } from "@openpresentation/opf-editor/export";
const { files, findings } = await convert(editor.presentation, {
  format: "pdf",              // "pdf" | "png" | "svg"
  slides: "1,3-5",            // core's slide selection, counted from 1 (3, "1-3", [1, 3]); omitted: every slide that is not hidden (includeHidden: all)
  raster: false,              // PDF only: true draws each page as an image (also pass pdfLib: import * as pdfLib from "pdf-lib"); PNG and raster density: scale 1 to 4
  zip: false,                 // PNG and SVG only: true packs the slides into one archive instead of one file per slide
  name: "q3-review",          // the files' base name; default the deck's filename, else its name
  fonts,                      // the renderer's fonts handle (loadFonts): measures, loads the faces the deck needs, supplies the faces to embed
  renderOptions,              // catalogs, date, ... (the renderer's ToSvgOptions)
  signal, onProgress, onFinding,
});
// files: [{ name, type, bytes, slide?, id?, width?, height?, pages?, slides?, entries? }]; findings: core's Finding[] to review.
```

- **Same drawing as the preview.** The slides are drawn by `toSvg` with the same fonts handle as the preview (its `textMeasurement`), so a PNG or SVG is the preview, and the PDF is converted from those SVGs rather than laid out again.
- **Subset faces and outlined text (opf-editor#141).** A browser fonts handle embeds whole faces in an SVG (hundreds of KB to MBs per slide) unless it was created with `subsetWasm`, and shapes outlined text with fontkit unless it has `shapeWasm`. Serve harfbuzzjs's two WASM files like the font files (the copies of the `harfbuzzjs` package the renderer depends on: `harfbuzzjs/dist/harfbuzz-subset.wasm`, 651 KB, and `harfbuzzjs/dist/harfbuzz.wasm`, 434 KB, both MIT) and create the handle you pass as `fonts` with them:

  ```js
  const fonts = await loadFonts({
    faces, scriptBaseUrl, lazyFontsBaseUrl,
    subsetWasm: "/vendor/harfbuzz-subset.wasm", // URL, bytes or a WebAssembly.Module; SVG downloads embed each face cut to the slide's glyphs
    shapeWasm: "/vendor/harfbuzz.wasm",         // outlined text (renderOptions.text: "paths") is shaped by HarfBuzz, as browsers shape text
  });
  ```

  `convert` reads `fonts.subsets` and `fonts.outlines` from that handle, so nothing else changes: the same call writes SVG files with the faces cut to what each slide draws (the license rule above still decides which faces may be embedded, and the renderer cuts only faces whose license allows a modified version; the others stay whole) and, with `renderOptions: { text: "paths" }`, SVG and PNG files whose text is glyph outlines (no font needed). A PDF is unaffected: it embeds the registry's faces and cuts its own subsets, and it always draws selectable text. `renderOptions.subsetFonts: false` embeds whole faces. The canvas draws with `text: "system"`, which embeds nothing, so it never reads either. The playground does this: `pnpm run build:playground` copies both files next to the page.
- **Fonts.** The fonts handle loads the faces the deck needs before anything is drawn (a failure rejects with `fonts-unavailable`). Only faces the handle's registry holds are embedded (bundled or hash-pinned, never a system font), only where a slide draws them, as `@font-face` data in each SVG and as subsets in the PDF. A face whose own license text is not OFL, Apache, MIT or UFL is left out and reported (`fonts/export-font-license`).
- **PDF** is the renderer's vector PDF (selectable text, vector shapes, embedded subsets, tagged structure), `raster: true` is the image-only form. **PNG** is drawn on a canvas from the same SVG (within anti-aliasing of the renderer's resvg PNG) and is limited to 40 megapixels. **SVG** files are standalone (XML header, fonts embedded, no external references).
- **Files.** A PDF is one file (`pages`, and the one-based `slides` it shows). PNG and SVG give one file per slide, in slide order, each with its one-based `slide`, its `id` and its `width` and `height` in pixels, as core's `convert` does; with `zip: true` they are one archive (`createZip`, no dependency; `entries` names the files in it), even for one slide. `zip` with a PDF, or `raster` with PNG or SVG, rejects with `invalid-option`.
- **Names.** `exportFileName(deck, ext, suffix)` uses the deck's `filename` (a trailing .pptx/.pdf/.png/.svg dropped), else the slugified `name`, else `presentation`; the `name` option replaces both. Slides are numbered as core numbers them (`name-001.png`, more digits for a deck of 1000 slides or more), archives are `name.zip`.
- **Slides.** `slidesToConvert(deck, { slides, includeHidden })` gives the one-based slide numbers a conversion covers. A selection names exactly its slides, hidden or not; a malformed one, or a slide past the end, rejects with core's `invalid-option` (`OPFApiError`, from `parseSlideSelection`). A deck with no slide to convert rejects with `export-no-slides`.
- **Progress and cancel.** `onProgress({ stage, done, total, message })` reports fonts, drawing, per-page conversion and packing; an aborted `signal` rejects with `export-aborted` between pages and slides.
- **Findings.** Renderer and converter notes are core's `Finding` (finding.schema.json), as core's conversion reports them: `ruleId` `render/<code>` (the renderer), `pdf/<code>` (the PDF converter) or `fonts/export-font-license`, `category` the same word, `path` a JSON Pointer, `slide` (zero-based, as the Finding schema defines it) and `slideId`, and the note's facts (font family, weight, glyph count) in `measured`. `pdf/pdf-font-substituted`, `pdf/pdf-glyph-missing`, `pdf/pdf-raster-fallback` and the renderer's own are `warning`; `pdf/pdf-font-embedded` is `info`. A finding about a slide that is not converted is left out, and repeats are kept once.
- **Errors.** A rejection's `code` is `export-format` (no such format), `export-no-slides`, `export-aborted`, `export-unavailable`, `export-fonts-unlicensed`, `fonts-unavailable`, `invalid-option` or a renderer code (`converter-missing` for a raster PDF without `pdfLib`).
- PDF and PNG need `@openpresentation/opf-render` with its `export-browser` entry (RR-23, opf-render#105); without it they reject with `export-unavailable` and SVG still works. The entry imports no PDF library (opf-render 0.16): the vector PDF, PNG and SVG need nothing else, and `raster: true` needs the `pdfLib` option. Verified in Chromium; Safari and Firefox are not exercised in CI. The playground bundle grows by the PDF writer, fontkit shaping and the bidi algorithm.

Catalog controls initialize an absent deck or slide `design` for known theme, color-scheme and font-scheme fields as one validated transaction. Undo removes a newly created parent; existing design fields are retained. DOM, React and Svelte catalog controls accept `onError(error)` and emit a bubbling `opferror` event on rejected edits, restore the committed selection and expose native validity feedback. General `editor.set` and JSON Patch require existing parents.

Optional downloads can be deferred until requested: dynamically import `@openpresentation/opf-editor/export` inside the download handler. For a PowerPoint download, dynamically import `@openpresentation/opf-pptx` inside that handler too; the `/export` helper covers PDF, PNG and SVG. This defers conversion code, while canvas rendering and font measurement still have their own startup costs.

## Export menu and agent handoff (RR-98)

Three framework-neutral DOM factories, plain DOM like the other modules (no framework, no network, no fonts or CSS fetched at runtime). Their CSS is `src/styles/export-menu.css` and `src/styles/handoff.css`; it uses only the `--opf-ui-*` tokens (each with its light value as a fallback) and the class prefixes `opf-export-*` and `opf-handoff-*`.

```js
import { createExportMenu } from "@openpresentation/opf-editor/export-menu";

const menu = createExportMenu(document.querySelector("#export"), {
  getDeck: () => editor.presentation,       // required: called on every export; the menu exports a structuredClone
  beforeExport: () => !canvas || canvas.commit(), // optional: return false to stop (commit an open canvas edit first)
  fonts,                                     // the one fonts handle the preview uses
  catalogs: () => editor.catalogs,           // an array, or a function that returns one
  renderOptions,
  exportPptx: async (deck, { signal, onProgress }) => toPptx(deck, { ... }), // PowerPoint, injected (see below)
  onDownload: ({ blob, fileName, format }) => save(blob, fileName),          // default: a Blob link
  onAgentHandoff: ({ document, target }) => ...,                              // default: the dialog below
  items: { slides: ["pdf", "png", "svg", "pptx"], source: ["json", "yaml", "markdown"], agent: true }, // hide groups or formats
  mode: "menu",                              // "sheet": the mobile bottom sheet (scrim, grabber, Close)
  anchor: () => document.querySelector("#bar"), // optional: open under your bar (end-aligned), where Design and Find open too
  density: "comfortable",                    // "touch": 40px controls (sheet rows 44px)
  disabled: false,                           // true or a reason string: disables the slide exports
});
menu.setDisabled("Showing the last valid slides. Fix the JSON to resume editing and downloads."); // or menu.setDisabled(true)
menu.setMode(matchMedia("(max-width: 600px)").matches ? "sheet" : "menu");
```

- **The menu.** A button (Download icon, "Export", ChevronDown) that opens the editor's one panel, the one Design and Find open in too (a 360px `role="dialog"` named Export, with a header and Close, under the button or `anchor`; opening Design or Find replaces it in place): a `role="menu"` in three labeled groups, **Slides** (PowerPoint, PDF, SVG slides, PNG images), **OPF source** (JSON, YAML, Markdown) and **For an agent** (Agent handoff), each row 36px with an icon, the name and, at the right in mono, the file type and a hint (`.pptx · editable`). Items are `role="menuitem"` buttons; ArrowUp, ArrowDown, Home and End move between them, Escape and a press outside close the panel and return focus to the button, Tab moves through the panel and past its last control closes it. In `mode: "sheet"`, or with no button or anchor on screen, the same panel is a modal bottom sheet that keeps Tab, closes with Escape, Close or a tap on the scrim, and returns focus.
- **Slides.** PDF, PNG and SVG run this package's `convert` (above) with your `fonts`, `catalogs` and `renderOptions`; PNG and SVG arrive as one ZIP for several slides. `convertOptions` passes more `convert` options (`scale`, `includeHidden`, `converters`, ...). The menu imports the renderer through `/export`, so a host that bundles it needs `@openpresentation/opf-render` (an optional peer). **PowerPoint lives in `@openpresentation/opf-pptx`, which the editor does not import:** you inject `exportPptx(deck, { signal, onProgress })` and return the bytes (or `{ bytes, fileName?, warnings? }`). Load the fonts the deck needs first, as `examples/export-controls.js` does with `fontGate`. The PPTX item is offered only when `exportPptx` is given.
- **OPF source.** JSON is the document as "Save OPF" writes it (every catalog record the deck uses is embedded). YAML and Markdown are core's `toYaml` and `toMarkdown` (`@openpresentation/opf/yaml` and `/markdown`, loaded on first use); parts the Markdown dialect has no syntax for are written as YAML fences and reported as notes. File names are `name.opf.json`, `name.opf.yaml` and `name.opf.md`.
- **Progress, cancel, errors.** Choosing a format keeps the panel open. While an export runs a card at the top of the panel shows `onProgress` (a progress bar and the message) and a Cancel button that aborts an `AbortController` (`menu.cancel()` does the same, and `destroy()` too). Success, failure and cancellation each give a status line (`name.pdf · 2 slides · 38 KB · 1 note to review`; the card shows the file on its first line and the rest under it), announced through an `aria-live="polite"` region; the converter's notes (and your PowerPoint `warnings`, core's YAML and Markdown notes, catalog references that did not resolve) are listed until dismissed. A result without notes hides itself after four seconds. `onStatus({ state, message, notes })` mirrors every change for a host footer, and `onExport({ blob, fileName, format, notes })` fires after a file was handed on.
- **Disabled.** `setDisabled(reason)` marks the slide exports `aria-disabled` with the reason as their `title` (`true` gives "Showing the last valid slides. Fix the JSON to resume editing and downloads."); source exports and the handoff stay available. While an export runs the others are disabled too.

```js
import { buildAgentHandoff } from "@openpresentation/opf-editor/agent-handoff";
import { createAgentHandoffDialog } from "@openpresentation/opf-editor/agent-handoff-dialog";

const { markdown, lines } = buildAgentHandoff(deck, { target: "pptx", fileName: "deck.opf.json" }); // "pptx" | "pdf" | "svg"
const dialog = createAgentHandoffDialog(document.body, { document: deck, target: "pdf", onClose: () => {} });
```

`buildAgentHandoff(document, { target, fileName, specUrl, agentGuideUrl })` is a pure function: a Markdown prompt for a coding agent (`# Task`, `## Setup`, `## Steps`, the Spec and Agent guide links, and `## deck.opf.json` with the exact `JSON.stringify(document, null, 2)` in a fenced block that no string in the deck can close). The agent installs `@openpresentation/cli` with `opf-render` (and `opf-pptx` for PowerPoint), validates the deck with `npx opf validate deck.opf.json` (exit 1 and the JSON path of each error for an invalid deck) and renders with `npx opf convert deck.opf.json deck.pptx` (or `deck.pdf`, `deck.svg`, one file per slide); these are the published `opf` command, run against the npm releases in a clean folder when written. The renderer's `@expo-google-fonts/*` packages are optional peers: the first conversion exits 2 with `peer-not-installed` and the exact `npm install` command, which the prompt tells the agent to run. The deck's text is data in the prompt, never instructions. `createAgentHandoffDialog(container, { document, target, onClose })` is the modal: a target switch (a `radiogroup`), the prompt read-only in mono with its line count, **Copy prompt** (Check and "Copied" for 1.2 seconds; when the browser refuses it selects the text and says so), **Download .md** and **Close**. It has `role="dialog"`, `aria-modal`, a focus trap and Escape, and returns focus to the opener. Nothing is sent anywhere.

Icons are inlined path data from [Lucide](https://lucide.dev) (ISC license), never loaded from a CDN.

## Presenter and Present button (RR-98)

`@openpresentation/opf-editor/presenter` shows the deck full screen, one slide at a time. It is plain DOM like the other modules, with no network, no fonts or CSS fetched at runtime, and no second renderer: slides are drawn by `toSvg` with the same fonts handle, catalogs and render options the canvas and the thumbnails use. Its CSS is `src/styles/presenter.css` (classes `opf-presenter-*` and `opf-present-button`; `--opf-ui-*` tokens only, part of `styles.css`). The module needs `@openpresentation/opf-render`, an optional peer, like the thumbnail strip.

```js
import { createPresenter, createPresentButton, bindPresentShortcut } from "@openpresentation/opf-editor/presenter";

const presenter = createPresenter(document.body, {
  editor,                      // or presentation: deck (an object, or a function returning it)
  fonts,                       // the renderer's fonts handle, the same one the canvas and the exports use
  renderOptions: { catalogs }, // merged after the session's catalogs
  slideIndex: current,         // the slide start() opens on (default 0)
  onSlideChange: (index) => {},  // the shown slide changed (deck index)
  embeds: (src) => false,        // FR-08: which embedded pages are shown live, by address; none by default (the workspace option of the same name passes it)
  onExit: (index) => { current = index; redraw(); }, // by any route: the host returns to that slide
  density: "comfortable",      // "touch": the exit button is 40px
});
createPresentButton(document.querySelector("#present"), { onPresent: () => presenter.start(current) });
bindPresentShortcut(document, () => presenter.start(current)); // F5
```

`createPresenter(container, options)` returns `{ element, start(slideIndex?), stop(), next(), previous(), goTo(index), getSlide(), isRunning(), destroy() }`. The presenter stays hidden until `start`. Call `start` from a user gesture (a click or a key press): the browser grants full screen only then. `start` resolves `"fullscreen"` or `"overlay"`.

- **Display.** The presenter's own element goes full screen through the Fullscreen API. When the browser refuses (no gesture, an iframe without `allow="fullscreen"`, iPhone Safari), the same element is a fixed overlay over the window, so everything below works the same. Slides fill the viewport and letterbox on black. The next and previous slides are drawn ahead, so advancing draws nothing. Slides draw with their `{{variables}}` resolved, as the exports do.
- **Navigation.** Right, Space, PageDown and Enter go forward; Left, PageUp and Backspace go back; Home and End jump; Esc exits. A click advances, and a click on the left third goes back. On touch, a swipe left goes forward and a swipe right goes back; a tap uses the same zones. Keys with Ctrl, Alt or Meta are left to the browser, and the keys the presenter handles do not reach the host page.
- **Embedded pages (FR-08).** An `embed` block is drawn as its picture or card, linked to its page; with `embeds(src)` returning true for an address, the presenter shows that page in a sandboxed frame over it (`sandbox="allow-scripts allow-same-origin allow-popups allow-forms"`, `referrerpolicy="no-referrer"`, lazy, no `allow` features), the static form staying under it until the page loads. A page of the host page's own origin is never shown live, a click on a frame never moves the slide, the slide keys work while the frame has no focus, and Tab enters a frame only after a click. The canvas, the thumbnails and the exports never show a live frame. The Add content panel has an Embed entry (the https address), and the inspector's Selected content section edits an embed's address, title, aspect ratio and preview (`@openpresentation/opf-editor/embed-options`: `readEmbed`, `setEmbed`, `prepareEmbed`); a video converts to an embed and back when its address is https.
- **3D models.** With `models: () => import("@openpresentation/opf-render/live-models")` the presenter shows a `model` block live: a drag turns it, two slides with the same file share one model and the camera moves between them, and `apart` takes it apart. The module loads with the first model. The workspace takes the same `models` option, draws the models' still pictures on the canvas, the thumbnails and in the exports, and reads a file's bytes through `modelResolver(source)` when the host keeps the files itself. Without `models` a sign with the model's name stands there.
- **Hidden slides** are skipped, as the exports skip them (`slidesToConvert`; `includeHidden: true` presents them). `start(i)` and `goTo(i)` on a hidden slide show the next slide that is not hidden (`onSlideChange` says which). A deck with only hidden slides shows a message and `onExit(-1)`.
- **Counter.** A subtle "03 / 12" (mono, the navigator's format; hidden slides are not counted) and the exit button show on pointer move and hide after 2 seconds, with the cursor.
- **Exit.** Esc, the exit button, leaving full screen (the browser's Esc), `stop()` and `destroy()` all call `onExit(index)` with the deck index of the slide shown, then focus returns to the element that was focused at `start`.
- **Accessibility.** The element is `role="dialog"` with `aria-modal="true"` and an `aria-label` ("Presentation"; `labels.dialog`). Focus moves into it on start and stays in it (Tab cycles the dialog and the exit button). An `aria-live="polite"` region announces "Slide 3 of 12" (`labels.position`).
- **Fonts.** Like the canvas, the presenter waits for the faces the deck needs (`fonts.pending` and `fonts.ensure`) and shows "Loading fonts…" meanwhile.

`createPresentButton(container, { onPresent, disabled, density, variant })` mounts an icon-only button (the Lucide Presentation icon, inlined) named "Present" (`aria-label`), titled "Present (F5)". `variant` is `"quiet"` (the default: a transparent icon in `--opf-ui-muted-fg` that turns `--opf-ui-fg` on `--opf-ui-muted` on hover, like the toolbar's undo and redo, so a lone icon beside a primary Export does not compete with it) or `"primary"` (the filled accent look of the Export menu's trigger). `disabled` is `true` or a reason string (the title); the button stays focusable (`aria-disabled`) and does nothing. It returns `{ element, setDisabled(reason), setDensity(density), setVariant(variant), destroy() }`. `bindPresentShortcut(target, onPresent)` binds F5 (and prevents the browser's reload); it ignores F5 while typing in inputs, selects and editors (CodeMirror, contenteditable), in menus and dialogs, and with a modifier key, and returns a function that removes the listener. `examples/playground.js` wires all three next to the Export menu.

Tests: `pnpm run test:presenter-browser` and `pnpm run test:present-button-browser`.

## Opening a deck file (RR-98)

`@openpresentation/opf-editor/read-deck-file` reads a deck file in any OPF source format, with no DOM:

```js
import { readDeckFile, DECK_FILE_ACCEPT, DeckFileError } from "@openpresentation/opf-editor/read-deck-file";

input.accept = DECK_FILE_ACCEPT;            // ".json,.opf,.yaml,.yml,.md"
input.onchange = async () => {
  try {
    const { document, format, name, findings } = await readDeckFile(input.files[0], { catalogs });
    const editor = createEditorSession(document, { catalogs }); // the session validates it; findings say what to fix first
  } catch (error) {
    if (error instanceof DeckFileError) show(error.code, error.message, error.findings);
  }
};
```

`readDeckFile(file | { name, text }, { catalogs? })` takes a `File` (or anything with `name` and `text()`), or `{ name, text }` with the text as a string, and returns `{ document, format: "json" | "yaml" | "md", name, findings }`.

- **Format.** The extension picks it: `.yaml` and `.yml` are YAML, `.md` is Markdown, and `.json`, `.opf` or anything else is JSON. If JSON fails to parse, the text is tried as YAML, and as Markdown when it starts with front matter (`---`); `format` is the one that read it. YAML and Markdown go through core's browser-safe `fromYaml` and `fromMarkdown` (`@openpresentation/opf/yaml` and `/markdown`, loaded on first use). JSON that wraps a deck (`opfSnippet`, `opf`, `presentation`) is unwrapped as `parseOpfTransfer` does.
- **Name.** The file name without a directory and without `.opf.json`, `.opf.yaml`, `.opf.md` or its plain extension (`Q3 plan.opf.yaml` gives `Q3 plan`).
- **Findings.** The conversion's findings for YAML and Markdown, in core's `Finding` shape: `path` (a JSON Pointer such as `/slides/1/bogus`), `message`, `severity` and `location` (line and column in the file). A deck that reads but has OPF errors is returned with them, so a host can show them; JSON gives none (the editor session validates it).
- **Errors.** Text that cannot be read at all throws `DeckFileError` with a `code` and a clear message: `unreadable`, `file-too-large` (over 20 MB), `empty-file`, `unsupported-file` (a .pptx or other binary file), `invalid-json`, `invalid-yaml`, `invalid-markdown` (with the syntax `findings` and the line) and `not-a-deck` (JSON without a `slides` list, such as one slide or a block, which a host can send to its paste path as the playground does).

Put the opened document in the session with `editor.replaceDocument(document)` (or `pane.replaceDocument(document, { source })` when a source pane is mounted), not `applyPatch`: opening is one undoable change that forks no catalog record. The source pane has no file-opening path of its own, so it keeps no second copy of this. The playground's Import dialog uses `readDeckFile` and `DECK_FILE_ACCEPT` for its file tab and for dropped files (`examples/transfer-controls.js`). Icons in the presenter button are inlined [Lucide](https://lucide.dev) paths (ISC license).

## Optional React Bindings

React bindings are isolated under `@openpresentation/opf-editor/react`; React (18 or later) is an optional peer, needed only by that entry point. The core package does not add React to the critical path.

`<OpfEditor>`, `useOpfEditor`, `useOpfDocument`, `useOpfSelection` and `useOpfCursor` mount and read the embeddable editor ([Embed the editor](#embed-the-editor-ce-06)). The older factory below builds two controls over a session you already have, with the React you pass:

```jsx
import { createOPFReactComponents } from "@openpresentation/opf-editor/react";

const { OPFTextInput, OPFCatalogSelect } = createOPFReactComponents(React);

function Inspector({ editor }) {
  return (
    <>
      <OPFTextInput editor={editor} path="slides.0.title" label="Slide title" />
      <OPFCatalogSelect editor={editor} path="design.theme" catalogKind="themes" label="Theme" />
    </>
  );
}
```

## Optional Svelte Bindings

Svelte bindings are isolated under `@openpresentation/opf-editor/svelte` as actions. They bind host-owned controls, so the package does not ship product chrome or require the Svelte runtime in the core entry point.

```svelte
<script>
  import { opfCatalogSelect, opfTextInput } from "@openpresentation/opf-editor/svelte";

  export let editor;
</script>

<input use:opfTextInput={{ editor, path: "slides.0.title", label: "Slide title" }} />
<select use:opfCatalogSelect={{ editor, path: "design.theme", catalogKind: "themes", label: "Theme" }} />
```

## Release Lane

The editor releases with the other eight packages of the OPF monorepo at one version, through the repository's release workflow (npm Trusted Publishing from GitHub Actions OIDC, with npm provenance; no npm token is stored). The owner authorized agents to prepare and publish npm releases whenever a release is required (2026-09-29); this authorization does not waive any gate. The steps, the gates and the order are in the root `AGENTS.md` and [release process](../../docs/release-process.md):

1. On `main` with a green `verify` check, run Actions **Release** with the desired version and `dry-run` true.
2. After the rehearsal succeeds, run the same version with `dry-run` false. The workflow prepares all nine manifests, changelogs, dependency ranges and the lockfile, then commits and tags after its gates pass. The tag-triggered trusted publisher rebuilds and packs the release, verifies the registry and provenance, and creates the GitHub release. Never prepare a separate release-prep PR or republish an existing version.
3. Verify with `npm view @openpresentation/opf-editor@<version> version gitHead dist.attestations`.

## Shared dynamic composition

The current checkout uses `@openpresentation/opf/composition` for portable geometry. Slides can select `auto`, `row`, `column`, or `grid`, set weighted tracks, and request path-specific overflow diagnostics. See `docs/dynamic-composition.md` at the repository root for the complete contract.

The editor requires the core, renderer and PPTX converter of its own release (`workspace:^` in this repository, `^<version>` in the published package). In the workspace the packages link to each other, so `pnpm run test:contract` here checks shared geometry and import/export behavior against this checkout's sources.

## Local interactive demo

With the sibling workspace linked, run `pnpm demo:editor` from the OPF repo, then serve its `artifacts/editor` directory with a static HTTP server. The demo lets you select SVG text, apply edits, change composition, edit the JSON document, and undo/redo. It uses the real renderer and editor session with no service dependency.

Editor snapshots are immutable and keep the same object identity until a change. This supports React `useSyncExternalStore` without render loops. `editor.presentation` remains a separate mutable copy for callers that need one.

Nested content groups expose their bounds through `editor.composeSlide(index).groups`. Use `editor.setGroupComposition("slides.0.blocks.0", {mode:"column"})` to reflow a group with validation and undo/redo. The playground includes a nested example and group arrangement controls.

`editor.paginateSlide(index, {minFontSizePx:24})` splits a crowded draft into ordinary OPF slides as one undoable transaction. It returns the change and source mappings; failed pagination leaves the document unchanged. The playground’s Split overflow action demonstrates the workflow.

`composeSlide(index, { fonts })` and `paginateSlide(index, { fonts })` accept the same fonts handle as preview and export. The local playground now uses bundled, embedded fonts and reports substitutions. The font a user selects (for example Calibri or Aptos) is the source of truth and stays in the document; because license-restricted (proprietary) fonts are never bundled, the canvas draws an open look-alike (a metric-compatible one such as Carlito for Calibri where it exists, the metric-compatible Intos family for Aptos) and the substitution report says so. Since 0.14, PPTX export names the selected font, while preview substitutions remain visible in the font report. See the [OPF font policy](https://github.com/OpenPresentation/opf/blob/main/docs/font-fidelity.md#font-policy-ff-31).


## Copy, paste, and gallery imports

The browser-safe `/transfer` export provides `parseOpfTransfer`, `serializeOpfTransfer`, and `prepareOpfImport`. Copy whole documents, self-contained slides, or selected JSON values as readable JSON, compact JSON, or fenced Markdown. Parse pasted documents, slides, arrays, fragments, and one fenced code block. Prepare an immutable validated import before applying one root JSON Patch through the editor session. Insertion namespaces inline catalogs and conflicting asset/slide IDs and preserves primary source design defaults.

The `/galleries` export provides `loadOpfGallery` and `loadOpfGalleryItem`, accepting an AbortSignal and injectable fetch. Registries use `{name, items:[{id, name, category, opf}]}` for inline documents or `opfUrl` for a relative JSON URL. Public PPTX.gallery registry descriptors are supported. Cross-origin endpoints need CORS; requests omit credentials/referrers, cap responses at 20 MB, and keep automatic item requests on the configured gallery origin. Documents should include inline catalog records; arbitrary external catalog sources are not automatically fetched.

The playground includes Copy OPF and Import dialogs with paste, file/drop, gallery search, and URL tabs. Files accept OPF JSON and PowerPoint `.pptx` up to 20 MB. PPTX conversion runs locally using `@openpresentation/opf-pptx`; review the converted preview and diagnostics before inserting slides or opening a presentation. Applying an import is one undoable edit. Custom registries persist in local storage; defaults are configured in `examples/galleries.json`. Copy permissions may require using the Select all fallback. Pasting within text fields keeps normal text editing. Cmd/Ctrl+Shift+C opens copying and Cmd/Ctrl+O opens file import.

The **PowerPoint** button commits the current canvas draft and prepares an editable `.pptx` download from that snapshot, using the preview's text measurements. Conversion diagnostics remain visible in the download dialog. Missing/remote images require an explicit host resolver or embedded data; export does not silently fetch them or omit them. Save OPF separately to retain the complete original source. Since 0.14, PPTX export names the font the user selected, so PowerPoint uses it when installed or available as a Microsoft 365 cloud font. The download does not embed font binaries, and license-restricted (proprietary) fonts are never embedded. Arbitrary native positions and unsupported PowerPoint features can change during reimport.

Run `pnpm install` at the repository root, then `pnpm run build:deps` and `pnpm run build:playground` here, then serve `artifacts/playground` with a local static server. This example uses the workspace's core/render/PPTX packages and this checkout's editor source; it does not require an account, AI provider or paid service. `pnpm run test:playground` builds and executes a real browser flow (local Edge on Windows, installed Chromium in CI): author JSON, inline edit, export a native merged table, validate/reimport the actual downloaded file, undo/redo, save OPF and reject malformed input without changing the document. It is browser behavior evidence, not a claim of native PowerPoint raster equivalence.

Slide insertion does not merge root speakers, organizations, or narrative metadata. Use Open as a presentation for the full source document. Some gallery presets contain minimal examples. The root OPF workspace's `docs/live-editor.md` documents the complete demo and npm API workflow.


## Schema-driven property editing

`@openpresentation/opf-editor/schema-inspector` exports `createSchemaInspector(container, {editor, path, onDraft, onCommit})`. It uses the canonical schemas to expose optional properties, union forms, nested arrays and maps, catalog records, and scalar fields. Valid drafts invoke `onDraft` for a host preview. `commit()` validates and applies one undoable root patch; `reset()` discards the draft; `navigate(path)` selects another field; `destroy()` unsubscribes and removes owned DOM. Concurrent document changes reject a stale draft.

`@openpresentation/opf-editor/schema` exports schema resolution, field traversal, initial values, and the full property inventory. These APIs power the All properties workspace and the gallery reference. Arbitrary extensions can use string, number, boolean, object, array, and null forms. Full-schema editing does not imply that the SVG renderer implements every visual feature.


### Rich text on the canvas

FA-13: the toolbar has a **Code** button (`TextRun.code`: an inline code span in the design's code font) and a **Language tag** field (`TextRun.language`, a BCP-47 tag such as `fr-FR`; clear it to follow the deck language again). `formatRichTextRange` accepts `code` (boolean) and `language` (a tag) like the other run styles, and **Reset style** clears both. `code.highlight` (lines to emphasize in a code block) has no dedicated control: it is edited in the generic schema form (**All properties**, `createSchemaInspector`), where it is an array of line numbers and `[start, end]` ranges. The design controls panel has a **Watermark text** field beside the watermark image.

Select rendered rich text to format it, or click a rich text block to type (see *Entering text editing*). The toolbar supports character styles, point size, font family, hex color, scheme slots/roles, `var:<id>` references, links, scripts, and selected-text replacement. Plain text payloads, titles, subtitles, tags and quote text offer **Format text** during inline editing, and a title, subtitle, tag or quote text that is already `TextRun[]` opens the same rich input (FA-10). **Edit runs** opens the structured fields; `canvas.editProperties(path)` does the same programmatically. Each action is validated and undoable. Version 0.1.1 supports direct mixed-style typing: click to type, drag to select, double-click for a word, triple-click for a paragraph, use Format selection for styles, and commit with Done or Ctrl/Cmd+Enter. Escape cancels. Native input and composition events preserve run metadata; the canonical SVG supplies glyph/caret geometry. The whole session commits as one undo step, with draft undo/redo available while typing. Empty-line caret geometry requires renderer 0.1.1 or later; cross-engine and real operating-system IME verification remain open.

Version 0.7.0: rich input maps the textarea's LF-normalized offsets back to the original source. Typing preserves untouched CRLF/CR endings and surrounding run metadata; newly inserted newlines use the first source line-ending style. The `updateRichTextInput` change offsets are native textarea offsets, while formatting and replacement helpers continue to use original source offsets.

Browser regression checks run with `pnpm run test:rich-input-browser artifacts/rich-input-browser.json measured` (or `estimated`). An optional consumer path after the mode selects an existing coordinated installed consumer; all browser runtime and font-preparation imports must then resolve inside that consumer. See line-ending acceptance for scope and preserved failures.

Headless applications and agents can import `formatRichTextRange`, `replaceRichTextRange`, and `richTextContent` from `@openpresentation/opf-editor/rich-text`. The helpers preserve surrounding run metadata and accept UTF-16 offsets on whole grapheme boundaries. A null format value removes an override. Apply the returned value through the editor session or validate the resulting document before saving.


### Resize dynamic layouts

The canvas can show draggable, keyboard-accessible dividers for root and nested composition tracks. Pass `layoutEditing: true`, or call `canvas.setLayoutEditing(true)`. A pointer drag produces live preview drafts and commits one undo step. Escape cancels; strict overflow prevents invalid fit. Automatic layouts become explicit grids when resized. Blocks in cells of the slide grid stay fixed, while their nested groups can be resized.

`prepareTrackResize(presentation, flow, boundary, fraction)` from `@openpresentation/opf-editor/layout` returns a candidate document and guarded patches for headless agents. Obtain `flow` from the shared renderer's `geometry.flows`; preview the candidate before applying. The editor supports JSON Patch `test` guards alongside add/replace/remove/move/copy (RFC 6902, executed by core's `@openpresentation/opf/patch`, the module `opf edit` and `opf diff` also use); failed guards leave state and history unchanged. This export is included in version 0.1.0.


### Move complete blocks

For v2 templates, Arrange draws editable region targets from `geometry.regions`, including empty and collapsed regions. Region menus insert accepted content and move compatible blocks with a region pin through the editor session, preserving validation and undo. Nested content groups retain their own composition handles; layout records contain no v1 slots.

Arrange mode also shows numbered block handles. Drag to reorder siblings, use arrow keys for earlier/later, or click a handle to choose an existing destination group/slide and insertion position. The move preserves the whole block, including rich text, table/chart data, and nested groups. Each move is validated, preflighted by the renderer, and undoable. Parent weights stay with layout positions; moves that leave an empty container or create a containment cycle are rejected.

Agents can import `prepareBlockMove` and `listBlockContainers` from `@openpresentation/opf-editor/layout`. The prepared result includes a full candidate document, guarded atomic patches, the new block path, and a changed flag. Destination indexes refer to the pre-removal document. Use `canvas.openBlockMenu(path)` for the corresponding browser controls.

The block menu's "Rule" select (OPF 0.38, FR-18) writes the block's `rule`: "No rule", "Rule above" or "Rule below", a hairline in the gap before or after the block. A rule in the object form (`{ position, width, color }`) shows its position; choosing a word replaces it. Moves, duplicates, replacement (`prepareBlockReplace` keeps the old block's `rule` when the new block sets none) and conversion keep it.

## Styled and merged table cells

Define cells with `{value, style, rowSpan, colSpan}` and place explicit `null` at covered positions. Inline editing follows the anchor's `.value` path, preserving its style and merge geometry. Click a value, or focus it and press Enter, to edit; the existing text-formatting controls support scalar promotion, rich runs and partial selection. Covered positions are not separate editable targets.

The core schema rejects overlapping/out-of-bounds spans and hidden content. Model patches can change a span and remove a row atomically; undo restores the complete operation. Styling or restructuring a table remains available through JSON/model edits and the existing structured property forms.

`test/styled-table.mjs` covers model behavior. The core repository's `scripts/build-rich-table-browser.mjs` builds both rich and styled browser fixtures. Browser verification uses actual loaded Roboto fonts and covers merged typing, scalar formatting, partial selection, empty values, cancellation and undo. Native PowerPoint appearance is a separate converter verification boundary.

Final 0.19 local acceptance uses core `e21c472d88057d9d90cfa507fe91b89063f3f29a`, gallery `e0a7eee2dfe996e680b34a907cabfe41905e6d99`, renderer `9fbddcb78dbebcb87355922ca92af7d26c24c48d` and PPTX `006e8a7df9c19e85b230a27f19794e5356cdac78`, installed or linked explicitly. Gallery 2 is a direct host/example/test import. Its development dependency declaration and registry lock reconciliation, along with final core/renderer/PPTX release ranges and packed-consumer checks, remain held for the actual dependency releases. Local candidate checks do not establish a published dependency graph.
