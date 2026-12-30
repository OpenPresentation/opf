# OPF files in Node: `@openpresentation/opf`

`@openpresentation/opf` is one import for every runtime. In Node (and Bun and Deno) it is core plus the file API: it converts,
opens and saves OPF files, and draws them as PDF, PNG, SVG and PPTX through the optional engines. In a browser or a worker the
same import gives the browser-safe build, with the same names, where only the file functions refuse.

```ts
import * as opf from "@openpresentation/opf";

await opf.convert("deck.opf.md", "deck.pdf");
const deck = await opf.open("deck.opf.md");
deck.slides.push({ title: "Q4" });
await opf.save(deck, "deck.opf.md");
const { files } = await opf.convert(deck, { format: "pptx" }); // bytes, nothing written
```

The namespace is all of core (`validate`, `parse`, `stringify`, `paginate`, `parseSlideSelection`, the types and the error
classes), so one import covers an application. The pptx.gallery catalog is the package `@openpresentation/gallery` (`gallery`, a
dependency of core, RR-78); in Node, `open`, `save` and `convert` register it when no `catalogs` are passed. Core and the gallery release together and
`pnpm check:catalog-schema` holds their `CATALOG_SCHEMA` constants equal, so Node does not check it at runtime.

## The CLI's verbs, with the CLI's defaults

OPF 0.18 gives the Node build the verbs of the `opf` command, so a script calls them instead of spawning `opf`:

| Function | Command | In Node, when `catalogs` is omitted |
| --- | --- | --- |
| `validate(deck, options?)` | `opf validate` | the gallery is registered, so `opf validate deck` and `validate(deck)` report the same findings |
| `stats(deck, options?)` | `opf stats` | the gallery |
| `paginate(deck, options?)` | `opf paginate` | the gallery. Pass `fonts` (opf-render's `loadFonts()`) for measured page breaks; without it the result says `layout: "estimated"`. `opf paginate` measures with the office pack, prepared once per process, as `convert` does for an export with `paginate: true` |
| `embed(deck, options?)` | `opf embed` | the gallery |
| `fix(deck, options?)` | `opf fix` | the gallery. Applies each finding's fix marked `safe` (it loses no content and writes valid OPF) of the checks that repair the document (`FIX_REPAIR_CATEGORIES`; the audits' too with `audits: true`), validating again after each round until none is left (at most `maxRounds`, default 10), and returns `{ document, applied, findings, report, rounds, stopped }`: the deck in the 0.35 form, which the 0.35 engine draws; each entry of `applied` says whether it can change how a slide draws (`changesDrawing`). A fix not marked safe, or not a patch (`isSafePatch`), is never applied. Load the deck's icon sets first (`ensureIcons`) so a renamed icon is fixed too |
| `edit(deck, patch, options?)` | `opf edit` | the gallery for the check. Applies a JSON Patch whole or not at all (`OPFPatchError`), checks the result (`OPFValidationError`; `validate: false` skips it) and returns `{ presentation, findings, inverse }` |
| `fill(template, data?, options?)` | `opf fill` | no catalog: `data` is CSV, TSV or JSON text, a record or a list of records; returns `{ decks, complete, unfilled, diagnostics }`, and `presentation` with `combine: true`. `fillRecords(text)` reads the records alone. The decks keep their variables; `flatten: true` writes the values into the slides |
| `refresh(deck, data?, options?)` | `opf refresh` | no catalog: new values for a [filled deck](filled-decks.md), and with `template` and `templateWas` a newer template; returns `{ presentation, changed, kept, notGiven, merge, diagnostics, unfilled, complete }` |
| `diff(a, b)`, `merge(base, ours, theirs)` | `opf diff`, `opf merge` | no catalog |

An explicit `catalogs: []` registers none. The browser build exports the same functions and registers no catalog (FA-21): a
browser host passes `{ catalogs: [gallery] }` itself (`import { gallery } from "@openpresentation/gallery"`). Only `open`, `save` and `convert` are Node only.

A shorter name is available as an npm alias, if you want one: `npm i opf@npm:@openpresentation/opf` installs the same package
as `opf`, so `import * as opf from "opf"` works too. The docs keep the full name.

## One import for every runtime

OPF 0.18 removed the `@openpresentation/opf/node` subpath of 0.17: import `@openpresentation/opf` instead, with the same names
(OPF 0.19 removed `@openpresentation/opf/catalog` and `defaultCatalog`, with no alias: import `gallery` from
`@openpresentation/gallery`).
The package's conditional exports pick the build:

| Condition | Build | `open`, `save`, `convert` |
| --- | --- | --- |
| `bun`, `deno`, `node` | the full build (`dist/index.js`) | work on files, and `convert` also returns bytes |
| `workerd` (Cloudflare), `worker`, `browser`, `default` | the browser-safe build (`dist/browser.js`) | work on what is in memory: `convert(deckOrBytes, { format, engines, fonts })` and `open(bytes)`; a file name, `save`, HTML and MP4 reject with `OPFApiError` code `node-only` |

The condition also decides how `validate` runs the JSON Schemas; see [Edge runtimes](#edge-runtimes-validators-that-never-compile-code).

- **One type surface.** Both builds share `dist/index.d.ts` (the `types` condition, first in the map), so TypeScript sees the
  same declarations under `NodeNext` and `Bundler` resolution; what needs a file system is documented there as Node only. The
  declarations need no Node types.
- **The browser-safe build** imports no Node builtin, no file system and neither engine (`scripts/check-browser-safe.mjs`
  bundles it for the browser and worker conditions). Its `node-only` messages name the alternative: `parse(text, { filename })`
  for `open` and `stringify(deck, { filename })` for `save`. It loads no engine by itself: pass the ones a conversion needs as
  `engines` (see [Exports without a file system](#exports-without-a-file-system)).
- **The Node build** loads its file engine on the first file call, so importing the root costs no more than core.
- **Bundlers** pick the browser build for a browser target and the full build for a Node target. A bundler that sets neither
  condition gets `default`, the browser-safe build: for a Node bundle, add the `node` condition (Rollup's node-resolve
  `exportConditions: ["node"]`, esbuild's `platform: "node"`).

## Edge runtimes: validators that never compile code

`validate` checks a document against the JSON Schemas with Ajv, and Ajv compiles each schema to JavaScript with `new Function` the
first time it is used. That takes several hundred milliseconds in every new process, and Cloudflare Workers, Vercel Edge and a page
under a Content-Security-Policy without `unsafe-eval` refuse code generation from strings (Workers: "Code generation from strings
disallowed for this context", while a request is handled). So the package also ships the same validators compiled at build time (Ajv's standalone code generation, `scripts/validators-codegen.mjs`).
They give the same verdicts and the same findings: `test/precompiled-validators.test.mjs` compares them with Ajv on every example deck,
on catalog records and on random mutants of both, and on every `oneOf` and `anyOf` branch of the schemas.

The choice is made by the package's export conditions, through the internal `#schema-engine` import (package.json `imports`), so a
host needs no alias, no build step and no option:

| Condition | Validators |
| --- | --- |
| `node` (Node, Bun and Deno), `workerd` (Cloudflare Workers), `worker`, `edge-light` (Vercel Edge) | precompiled; no code is generated at runtime |
| `browser`, `default` | Ajv, compiled on the first `validate` of the process |

Wrangler and OpenNext set `workerd`, `worker` and `browser` when they bundle a Worker, and the Edge runtime of Next.js sets `edge-light`,
so a Worker needs nothing from you. Code that runs on a worker but was
bundled for Node (a Next.js route handler that OpenNext packaged) gets them through the `node` condition. One case does not get them by
condition: a browser page under a strict Content-Security-Policy. Import the precompiled validators once, before the first `validate`:

```ts
import "@openpresentation/opf/precompiled"; // installs the build-time validators for this process; it exports nothing
```

The price is size: the precompiled validators add about 78 KB gzipped (1.4 MB minified, mostly generated code) to the browser-safe
build, which is why the browser keeps Ajv by default. In the package they are one minified chunk of `dist/` (1.5 MB, 121 KB gzipped;
the schemas are shared with the rest of the package, not copied), which adds about 125 KB to the tarball. On the first `validate` they save the time Ajv spends compiling the schemas
(several hundred milliseconds in a new Node process, about 10 ms precompiled). A schema you compile yourself with Ajv is not covered: the precompiled build validates the OPF schemas that
ship in the package.

The `workerd` CI lane (`packages/javascript/test/workerd.test.mjs`, in the core job of `ci.yml`) bundles the package the way Wrangler
does, runs it in the real `workerd` runtime from the `workerd` npm package (no Cloudflare account, no login), validates the example
decks, and requires the findings to equal Node's. A control in the same file bundles a Worker without the worker conditions and
requires workerd to refuse it, so the lane fails if the default validators go back to runtime compilation.

## Exports without a file system

On an edge server or in a page, `convert` makes PowerPoint, PDF, PNG and SVG files from a deck or bytes in memory and returns the
bytes. Nothing is read from a disk and no command runs. You pass the engines, so a server that writes only PowerPoint files ships no
PNG engine:

```js
import * as opf from "@openpresentation/opf";
import { gallery } from "@openpresentation/gallery";
import * as pptx from "@openpresentation/opf-pptx";
import * as render from "@openpresentation/opf-render/export-edge";
import raster from "@openpresentation/opf-render/raster.wasm";
import harfbuzz from "harfbuzzjs/dist/harfbuzz.wasm";

let rasterizer, fonts; // kept while the server runs

export default {
  async fetch(request, env) {
    rasterizer ??= await render.loadRasterizer(raster);
    fonts ??= await render.loadPreviewFonts("https://assets.local/opf-fonts/", {
      fetch: (url, init) => env.ASSETS.fetch(url, init),
      registryOptions: { shapeWasm: harfbuzz },
    });
    const { files, findings } = await opf.convert(await request.json(), {
      format: "pdf", // or "pptx", "png", "svg"
      catalogs: [gallery],
      engines: { render, pptx, rasterizer },
      fonts,
      readPicture: async (source) => (await env.PICTURES.get(source))?.bytes(), // optional: bytes, or undefined
    });
    return new Response(files[0].bytes, { headers: { "content-type": files[0].type } });
  },
};
```

- **Fonts** are files your host serves. `npx opf-preview-fonts public/opf-fonts --scripts all` copies them (without `--scripts`, no Japanese, Arabic or other script faces), and each conversion reads only the faces its
  deck draws, checked against their pinned hashes.
- **Pictures** in a data URI need nothing. For any other source `readPicture` is asked; one it does not answer is left out and reported
  in `findings`. Nothing is downloaded otherwise.
- **LibreOffice and Keynote files** take their engine the same way: `engines.odp`, `import * as odp from "@openpresentation/opf-odp"`, and `engines.keyx`, from `@openpresentation/opf-keyx`.
- **Bytes** are read as what `from` says: `"pptx"` (a template too), `"odp"`, `"keyx"` (without `from`, one of these three by its content), `"marp"`, `"slidev"`, `"reveal"`, `"json"`, `"yaml"` or `"markdown"`. `open(bytes, { from, engines: { pptx } })`
  gives the deck. The text of a deck is never guessed.
- **In a page**, pass `import * as render from "@openpresentation/opf-render/export-browser"` and the handle of its `/preview-fonts`; the
  page's canvas draws the PNG, so there is no `rasterizer`.
- **What needs Node**: a file name, `save`, and the `html` and `mp4` formats (`node-only`). A format whose engine is not passed rejects
  with `engine-missing`, and one drawn without `fonts` with `fonts-missing`.
- **Size**: a Worker with every engine and the gallery is about 2.3 MB compressed plus 1 MB for `raster.wasm`, so Cloudflare's paid
  plan (10 MB) holds it and the free plan (3 MB) does not.

`packages/integration/test/edge-exports.test.mjs` makes PNG, PDF and PowerPoint files from five example decks in `workerd` and requires
the bytes to equal Node's.

## The stack

OPF is six packages. **Core** (`@openpresentation/opf`) is the format and its API: schemas, types, `validate`, `parse` and
`stringify`, composition and pagination, and in Node the files. **The gallery** (`@openpresentation/gallery`) is the pptx.gallery
catalog, a dependency of core released on its own version line. **The CLI** (`@openpresentation/cli`) is the `opf` command;
its `convert` command runs core's Node engine (through `@openpresentation/opf/internal/engine`,
which the package exports under the `node` condition for the CLI only; it is not an application API). **opf-render**,
**opf-pptx**, **opf-odp**, **opf-keyx** and **opf-editor** are the engines: drawing (SVG, PNG, PDF), PowerPoint, LibreOffice and Keynote (export and import) and the editor.

## Install

```sh
npm install @openpresentation/opf @openpresentation/opf-render @openpresentation/opf-pptx \
  resvg-napi@0.15.2 sharp pdf-lib \
  @expo-google-fonts/roboto@0.4.3 @expo-google-fonts/roboto-mono@0.4.2 @expo-google-fonts/caladea@0.4.2 \
  @expo-google-fonts/arimo@0.4.3 @expo-google-fonts/tinos@0.4.2 @expo-google-fonts/cousine@0.4.3 \
  @expo-google-fonts/gelasio@0.4.1 @expo-google-fonts/noto-sans@0.4.2
```

`@openpresentation/opf-render`, `@openpresentation/opf-pptx`, `@openpresentation/opf-odp` and `@openpresentation/opf-keyx` are optional peer dependencies of core: npm does not install them
for you, and an application that only reads, validates or converts between deck forms needs none of them. Core loads them the
first time a call needs them, from core's own install location and then from the working directory; a missing one throws
`peer-not-installed` with the install command. What each output needs is listed in [the CLI reference](cli.md#install): PNG
needs `resvg-napi` and `sharp`, raster PDF `pdf-lib`, pictures in a PDF `sharp`, every drawn format the font packages its deck's faces use, and
`.pptx` and `.potx` input or output `@openpresentation/opf-pptx`, `.odp` input or output `@openpresentation/opf-odp`, and `.keyx` input or output `@openpresentation/opf-keyx`.

## `convert(input, output, options?)`

```ts
await opf.convert("deck.opf.md", "deck.pdf");
await opf.convert("deck.opf.md", "deck.pptx");
await opf.convert("deck.opf.md", "slides/deck.png");   // one PNG per slide: slides/deck-1.png, -2, ...
await opf.convert("deck.opf.md", "slides/slide-{n}.png");   // always numbered: slides/slide-1.png, slide-2.png, ...
await opf.convert("deck.pptx", "deck.opf.yaml");       // import
await opf.convert("deck.opf.json", "deck.opf.md");     // change the deck form
await opf.convert("deck.opf.md", "deck.png", { slides: "1-3", scale: 2 });
await opf.convert("deck.opf.md", "slides.zip", { format: "svg" });
```

`input` is a file path, a presentation object or the bytes of a `.pptx`, `.potx`, `.odp` or `.keyx` file (`Uint8Array`). The formats come from the names:

| Input | Read as |
| --- | --- |
| `.pptx`, PPTX bytes | imported through opf-pptx |
| `.odp`, `.otp`, ODP bytes | imported through opf-odp |
| `.potx`, `.potm`, their bytes | a deck that starts from the template, through opf-pptx; `templateSlides: "keep"` keeps its sample slides |
| `.ppsx`, `.pptm`, `.ppsm` | imported as a `.pptx`, without macros |
| `.keyx`, KEYX bytes | imported through opf-keyx (beta) |
| `.marp.md`, `.slidev.md`, `.reveal.html` | a [Marp, Slidev or reveal.js deck](marp-slidev-reveal.md); also a `.md` file whose front matter says `marp: true`, and any `.md` or `.html` with `from: "marp"`, `"slidev"` or `"reveal"` |
| `.opf.md` | a Markdown deck |
| `.yaml`, `.yml` | a YAML deck |
| `.json` | a JSON deck |

| Output | Written as |
| --- | --- |
| `.pdf`, `.pptx`, `.potx`, `.odp`, `.keyx` | one file |
| `.html` | one web page that presents the deck from any disk, without a network: slides, fonts, clips and speaker notes are inside it |
| `.mp4` | a video of the whole deck at the times it sets, with its clips, their sound and captions, and its transitions. A Chrome or Edge that is installed on the computer records it (`OPF_BROWSER` names another one). A slide that waits for a click gets `clickSeconds` (default 5); `height` and `fps` set the size and rate (1080 and 30) |
| `.zip` with `format: "html"` | an offline package: that page as `index.html`, `deck.opf.json`, the pictures and clips in `media/`, and `inventory.json` with the size and SHA-256 of every file |
| `.png`, `.svg` | one file per slide, named after the output: `slides/deck.png` gives `slides/deck-1.png`, `-2`, ... (the numbers are the deck's slide numbers, padded with zeros to the width of the largest number written: `deck-01.png` from ten slides, `deck-001.png` from a hundred; `slides: "2,5"` gives `deck-2.png` and `deck-5.png`). When one slide is selected (or the deck has one), it is written to the output name itself, as `opf convert deck.opf.json slide.png --slides 2` does. With `{n}` in the output (`"slides/slide-{n}.png"`) the files are always numbered, even for one slide, and `{n}` is the slide number padded by the same rule. `{n}` is the only placeholder: any other `{key}`, and `{n}` in a `.pdf`, `.pptx`, `.zip` or deck-form output, rejects with `invalid-option`. |
| `.zip` | one archive of the slides, its entries named as the plain `.png` and `.svg` files above (`slides.zip` holds `slides-1.png`, ...; always numbered; the archive's own name takes no `{n}`). The slides are PNG unless `format: "svg"`. |
| `.marp.md`, `.slidev.md`, `.reveal.html` | the deck for that tool, with its pictures, clips and typefaces in files beside it; `revealPath` names your own copy of reveal.js |
| `.opf.md`, `.yaml`, `.yml`, `.json` | the deck in that form |

Any other extension, and a plain `.md` file, rejects with `invalid-option`, which names the supported extensions. A `format`
that disagrees with the output's extension is refused too; it is only needed for a `.zip`.

**Without an output path**, pass the format in the options: `convert(input, { format })` writes nothing and returns the files
with their names and bytes. `name` sets the base name of the files; without it they follow the deck: its `filename`, else its
slugified `name`, else the input file's stem (`Q4-Review.pdf`, `Q4-Review-1.png`; padded like the files above, `Q4-Review-01.png` from ten slides, `deck.opf.yaml`). `zip: true` returns one archive of
the PNG or SVG slides; with an output path a `.zip` name makes the archive instead.

**Options** are the flags of `opf convert` in camel case: `slides` (`3`, `"1,3-5"` or `[1, 3]`, read by `parseSlideSelection`), `includeHidden`, `paginate`, `scale`
(0.1 to 8, PNG and raster PDF), `raster` (`true` draws a PDF as a picture per page; vector text is the default), `text` (an SVG
carries `"fonts"`, the default, which embeds the faces the slide uses; `"system"`, none, for a page that has the fonts; or
`"paths"`, glyph outlines, so the file needs no font), `charts` (`"auto"`, `"native"` or `"picture"`), `diagrams` (`"shapes"`, the default, or `"picture"`), `provenance` and `images`
(`"compatible"` or `"preserve"`) for PPTX, `date` (`YYYY-MM-DD` for date fields; nothing reads a clock), `catalogs` (the default
catalog when omitted), `fonts` (a prepared `loadFonts()` handle of `@openpresentation/opf-render/fonts-node`, or a folder or a list
of folders of `.ttf`/`.otf` files), `assetDir`, plus `signals` (a `.pptx` input: also return the importer's per-shape
signals), and for output without a path `zip` and `name`, and `overwrite`. An option that does not apply to the pair rejects with
`invalid-option`: `scale` for a deck output, `slides` for a PPTX, ODP or KEYX, `raster` for anything but a PDF, `text` for anything but an SVG,
`zip` or `name` with an output path. The 0.17 names (`pdfMode`, `svgFonts`, `chartex`, `imageFormat`, `fontDirs`, `filename`) were
renamed in 0.18 and are refused with the new name.

**Writing.** Inputs are checked and all results are produced and staged before destination files are published. A preflight,
render or staging failure publishes no destination files, though parent folders may have been created. Each final file is
published atomically from a temporary sibling, so no partial file has the final name. Multiple files are not one transaction:
a later publication I/O failure can leave earlier complete outputs in place. Keep that possibility in your recovery logic.
Existing regular outputs are replaced by default, as `save` and `fs.writeFile` do: running the same `convert` again rebuilds
the file. `overwrite: false` checks for existing outputs during preflight and reports `output-exists`, the rule the `opf`
commands apply without `--force`. A symlink, a directory or another non-regular file is refused (`output-not-file`). The result
is `{ files: [{ name, path, type, bytes, ... }], findings }`, with the slide number, id and size of each picture and the pages of a PDF.

**Images.** When `input` is a path, a deck's relative image paths resolve against the input file's folder, from any working
directory; `assetDir` replaces that folder. Only image, clip and caption files inside it are read. Pictures and clips at
https addresses are downloaded and put into the output, within size limits and never from a private network address; `offline: true`
downloads nothing.

**Chaining.** A `.pptx`, `.odp` or `.keyx` input is imported, checked and then exported or written. `findings` holds both steps: the importer's
diagnostics carry the `import/` rule prefix, the format and references check `opf/`, and the engines `render/`, `pptx/`, `odp/`, `keyx/`,
`pdf/`, `fonts/` and `cli/`.

## `open(pathOrBytes, options?)`

Returns the presentation itself. A `.opf.md`, `.yaml`/`.yml` or `.json` file is read in the form its extension names and
checked for format and references; a `.pptx` path or its bytes are imported. An invalid deck throws `OPFValidationError`,
whose findings are located by line and column in the file; a PowerPoint file that cannot be imported throws `OPFImportError`.
Warnings are not returned: `validate` reports them, and `convert("deck.pptx", "deck.opf.yaml")` returns what an import could
not keep. `catalogs` (default: the default catalog) is where references resolve.

## `save(deck, path, options?)`

Writes the deck in the form the file name names (`.opf.md`, `.yaml`/`.yml` or `.json`), atomically, creating folders and
replacing the file. It checks format and references first and refuses an invalid deck with `OPFValidationError`; `validate:
false` writes work in progress, as an editor's autosave does (the YAML and Markdown writers still refuse a document that is
not well-formed OPF). `schemaComment: true` starts a YAML file with the editor modeline. Returns `{ path, format }`.

## Errors

Every error has a `code`; branch on it, never on the message.

| Class | Codes |
| --- | --- |
| `OPFApiError` (the base class) | `node-only`, `engine-missing` and `fonts-missing` (the browser-safe build), `invalid-option`, `input-not-found`, `input-unreadable`, `invalid-presentation` (a deck written as a deck), `output-exists`, `output-not-file`, `output-unwritable` |
| `OPFExportError` | the export step: `peer-not-installed` (the message carries the install command; `details` the package and range), `peer-too-old`, `peer-load-failed`, `invalid-option`, `invalid-presentation`, `no-slides`, `all-slides-hidden`, `layout-overflow` (strict composition), `export-failed`, a font code |
| `OPFImportError` | the import step and `open` of a PowerPoint file: `peer-not-installed`, `peer-too-old`, `peer-load-failed`, `import-failed`, `invalid-presentation` |
| `OPFValidationError` | `open` and `save` of an invalid deck; also thrown by core's `parse` and `assertValid` |

An engine failure with its own string `code` keeps that code; `export-failed` and `import-failed` are fallbacks for errors without one. For example, strict composition rejects with `OPFExportError` and code `layout-overflow`, retaining the original `OPFCompositionError` and its located `diagnostics` on `error.cause`.

`findings` on an error holds any located findings supplied by the failed step.

## Fonts, determinism and the network

Drawing uses the renderer's bundled open font pack (the office pack with visual substitution) plus the files in the `fonts` folders, never
system fonts. The pack is prepared once per process and reused by every call that passes no `fonts` (with `fonts` folders, once per
list of files); a deck that draws a script beyond Latin, Greek and Cyrillic gets a handle with its script
faces. Concurrent calls share the one preparation and draw one at a time on it. The output is the same bytes as with a handle
of the caller's own. Only the https files the deck names are downloaded (none with `offline: true`) and no clock is read: the same input, files, options and installed versions give the same
bytes on every machine.

## Reading and writing text without files

Core reads and writes deck text in every runtime: `parse(text, { filename?, format?, catalogs? })` returns the
presentation and throws `OPFValidationError` on syntax, schema or reference errors (findings located by line and column);
`stringify(deck, { format? | filename? })` returns text; `validate(text)` returns the full report, warnings included.

## Slide selections

`parseSlideSelection(selection, total, label?)` (both builds) turns a selection into slide numbers, one-based, ascending and
without repeats: `3`, `[1, 3]`, `"1,3-5"`, `"2-"` (to the end) and `"-3"` (from the start). It throws `OPFApiError`
`invalid-option` for a malformed selection, a number that is not a whole number from 1, a reversed range or a slide past the
end, and `no-slides` when `total` is 0. `convert` and the opf CLI's `--slides` read selections with it, and an engine can share it.
