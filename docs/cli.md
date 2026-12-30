# The `opf` CLI

The CLI (`@openpresentation/cli`, binary `opf`, Node 22 or later; verified on Node 24) creates, checks, edits, converts and
inspects decks (see [its README](../packages/cli/README.md)). `opf validate` is the one checker ([validate](validate.md)).
`opf convert` is the one command that changes formats: a deck form, PDF, PPTX, PNG and SVG. Every command runs core's
functions, the ones applications call from [`@openpresentation/opf`](node.md); the commands add the flags, the JSON report and
the exit codes.

Everything is deterministic and local: no network, no model, no telemetry, no system fonts. The same document, options and
installed package versions give the same bytes on every operating system.

## Commands

| Command | What it does |
| --- | --- |
| `opf create [output] [--title <text> [--language <tag>] \| --example <slug>]` | The seven-slide starter deck (language `en-US` unless `--language`), or one of core's bundled examples with the image files it names copied into `assets/` (`opf catalog examples` lists them). |
| `opf validate <file\|dir\|->...` | The one checker: format, references, policy, accessibility, layout, content. Several files, folders and stdin in one run; `--format json\|text\|github`. |
| `opf convert <input> <output>` | Any change of format: `.json`, `.opf.yaml`, `.opf.md` (and a plain `.md` input), `.pptx`, `.potx`, `.odp`, `.keyx`, `.marp.md`, `.slidev.md`, `.reveal.html`, `.pdf`, `.png`, `.svg`, `.html`, `.mp4`, `.zip`, or stdin and stdout. |
| `opf edit <file> [output] --patch <patch>` | A JSON Patch, applied whole or not at all, the result checked. A change to a [locked](locks.md) part is refused; `--unlock` applies it. |
| `opf format <file>... [output]` | Canonical key order and layout, in the form the file has. |
| `opf diff <a> <b>` | What changed between two decks (`--format text\|json\|patch`). |
| `opf merge <base> <ours> <theirs> [output]` | A three-way merge; conflicts are listed. |
| `opf stats <file>` | Neutral facts about a deck (`--format json\|text`). |
| `opf paginate <input> [output]` | Overflowing slides split into continuation slides, measured with the renderer's fonts when it is installed. |
| `opf embed <input> [output]` | The catalog records a deck references, copied into it. |
| `opf fix <input> [output]` | The safe fixes of a deck's findings applied, validating again after each round, until none is left. |
| `opf fill <template> <data> [output]` | A template's variables filled: one deck per record (the output is a name pattern), or `--combine`. The second argument is always the data (`-` for stdin). |
| `opf refresh <deck> [output]` | New data, or a newer template, in a deck that `opf fill` made; every edit of the slides stays ([filled decks](filled-decks.md)). |
| `opf ingest <data> [output] --as table\|chart` | CSV, TSV or JSON rows as a table or chart slide, alone or added `--into` a deck. |
| `opf doctor [deck]` | Which formats this install can write, and the one command that installs what is missing. |
| `opf schemas`, `opf schema [name] [pointer]` | The OPF schemas. `opf schemas` lists the `@openpresentation/opf` version each came from next to its id, and `opf --version` names the schema id ([schema versioning](schema-versioning.md)). |
| `opf catalogs`, `opf catalog <kind> [id]`, `opf catalog examples [slug]` | The pptx.gallery catalog (`@openpresentation/gallery`) and the bundled example decks. |
| `opf skills <install\|update\|status>` | The six bundled agent skills. |
| `opf mcp` | Runs the MCP server of `@openpresentation/mcp` on stdio when that package is installed; otherwise prints `npx -y @openpresentation/mcp` and exits 2. See [the MCP server](mcp.md). |

`opf <command> --help` (or `-h`, or `opf help <command>`) prints a command's flags and examples.

Removed in 0.18 (each is a usage error, exit 2, that names its replacement): `opf render`, `opf export`, `opf import`,
`opf from-md`, `opf to-md`, `opf from-yaml` and `opf to-yaml` (all `opf convert`), `opf create --from` (`opf convert`), and the
flags `--output`, `--out`, `--out-dir` and `--name` (a positional output), `--input-format` (`--from`), `--json` (reports are
JSON), `--dry-run` (stdout), `--data` (fill's second argument) and the deck values of `--format` (`--to`).

## One output convention

Every command that writes a deck takes the same arguments:

| Form | Meaning |
| --- | --- |
| `opf embed deck.opf.json` | No output: the deck goes to stdout, the report to stderr. `-` says the same. |
| `opf embed deck.opf.json out.opf.json` | An output after the inputs: written atomically (a temporary sibling, then a rename); an existing file needs `--force`. |
| `opf embed deck.opf.json -i` | `-i` (`--in-place`) rewrites the input, refusing if it changed since it was read. Not for stdin, and not with an output. |
| `opf embed deck.opf.json --check` | Writes nothing and exits 1 when the command would change something: `format --check` (not canonical), `embed --check` (not self-contained), `fix --check` (a safe fix would apply) and `paginate --check` (a slide overflows). |

The form written is the output's extension (`.json`, `.opf.yaml`/`.yml`, `.opf.md`), else `--to json|yaml|md`, else the form
that was read. An existing output is refused before anything is printed or written.

`opf fill` writes one deck per record through a file name pattern: `{n}` is the record number (padded to the width of the largest, the rule of `opf convert`), `{column}` a slug of that
column's value (`opf fill t.opf.md clients.csv decks/qbr-{client}.opf.md`); `--combine` writes one deck with every record's slides.

## What each flag means

| Flag | Meaning |
| --- | --- |
| `--format json\|text\|github\|patch` | The report format only: `json` (the default), `text`, `github` (validate's workflow annotations) or `patch` (diff's JSON Patch). |
| `--from json\|yaml\|md` | The form of a deck input: stdin, and names that say none. Without it, a name ending `.json`, `.opf.yaml`, `.yaml`, `.yml` or `.opf.md` says the form, and text that starts with `{` or `[` is JSON; anything else is a usage error that asks for `--from yaml\|md`. `opf convert` also takes `--from pptx`, and `marp`, `slidev` and `reveal`. |
| `--to json\|yaml\|md` | The form of a deck output, for stdout and names that say none. `opf convert` also takes `pdf`, `pptx`, `potx`, `odp`, `keyx`, `marp`, `slidev`, `reveal`, `png`, `svg` and `zip`. A `--to` that disagrees with the output's extension is refused. |
| `--data-format csv\|tsv\|json` | The form of the data of `opf fill`, `opf refresh` and `opf ingest` (default: the extension, else JSON when it starts with `{` or `[`, else CSV). |
| `--fail-on error\|warning\|info` | Findings at or above this severity fail the command (exit 1) and nothing is written (default `error`). |
| `--force` | Replace an existing output. |

## Install

**Published set (2026-10-24):** CLI 0.26.1 (core `^0.26.1`, Gallery `^0.26.1`,
optional renderer/PPTX `^0.26.1`) with core, renderer, PPTX, editor and Gallery 0.26.1. Use the complete pinned [quickstart installation](quickstart.md#versions) and its
required font/converter peers.

Deck forms (JSON, YAML, Markdown) need nothing beyond the CLI. PDF, PNG and SVG need `@openpresentation/opf-render`; PPTX output
and `.pptx` input also need `@openpresentation/opf-pptx`; `.odp` files (LibreOffice Impress) need `@openpresentation/opf-odp`, and `.keyx` files (Keynote) `@openpresentation/opf-keyx`. All four are **optional peer dependencies** of the CLI and of core (decision
RR-27, below), loaded the first time a command needs them, from beside the CLI first and from the working directory second.

`opf doctor` says what this install can write and prints the one command that installs the rest:

```sh
opf doctor --format text          # per format: ready, or what is missing; then one install command
opf doctor deck.opf.md            # JSON; with a deck, the answer is that deck's: its font packages, its script fonts, sharp only when it has pictures
```

Font packages are per deck: opf-render loads only the faces a deck's fonts use (Roboto for a Roboto design, Cousine for one that
names Consolas), and each `@expo-google-fonts/*` package is an optional peer. So `opf doctor` without a deck counts only the
renderer and the converters as `ready` and lists the font packages apart (`fontPackages.others`). With a deck it prepares the
deck's faces as `opf convert` does (nothing is drawn) and answers for that deck: a font package its faces need that is not
installed is listed under `deckFonts.missing` with the faces that need it (`deckFonts.faces`), reported as a
`fonts/font-package-not-installed` finding, added to the drawn formats' `missing` and to `install`; the font packages the
deck does not use are listed apart (`fontPackages.others`, with `unusedByDeck: true` once all its faces were prepared) and never
make a format `missing`, so doctor and convert agree. `opf validate` reports the same `fonts/font-package-not-installed`
warning (exit 1 only under `--fail-on warning`) and then estimates the layout instead of measuring it with another face; `opf
convert` of such a deck stops with `font-resource-unavailable`, naming the package, its faces and the install line. Doctor exits
0 whenever its arguments are right, in both formats: it reports, and `ok` (or the text) is the verdict.

The command matches the package manager that runs the CLI (`npm_config_user_agent`: npm, pnpm, yarn or bun) and the way the CLI
is installed: global (`npm install -g ...`), a project (`npm install ...`), or one npx run (`npx -p @openpresentation/cli -p ... opf <command>`).
A conversion that misses a peer exits 2 with `code: "peer-not-installed"` (or `peer-too-old`), and its `install` field and message
carry that one command for the format asked for. What each output needs beside `@openpresentation/opf-render`:

| Output | Also install |
| --- | --- |
| a drawn format, for the font packages the deck's faces use (`opf doctor deck` names them; all of them are) | `@expo-google-fonts/roboto@0.4.3 @expo-google-fonts/roboto-mono@0.4.2 @expo-google-fonts/caladea@0.4.2 @expo-google-fonts/arimo@0.4.3 @expo-google-fonts/tinos@0.4.2 @expo-google-fonts/cousine@0.4.3 @expo-google-fonts/gelasio@0.4.1 @expo-google-fonts/noto-sans@0.4.2` |
| `png` | `resvg-napi@0.15.2 sharp@^0.35.5` |
| `pdf` | nothing for text in the default vector mode; `pdf-lib@^1.17.1` for `--raster`; `sharp@^0.35.5` when the deck has pictures |
| `svg` | the deck's font packages only |
| `pptx`, a `.pptx` input | `@openpresentation/opf-pptx` |
| `odp`, an `.odp` or `.otp` input | `@openpresentation/opf-odp` |
| `keyx`, a `.keyx` input | `@openpresentation/opf-keyx` |

### Fonts for a deck in another script

`opf doctor` with no deck reports what the install can write and says nothing about a deck's scripts. `opf doctor deck.opf.json` also runs the script-font check `opf convert` runs (it prepares the bundled fonts for the deck, so it needs `@openpresentation/opf-render`; nothing is drawn): the script packages the deck's text needs that are not installed are listed with their versions under `scriptFonts.missing` (and as `fonts/script-font-not-installed` findings), are added to `missing` and to the one `install` command, and make `svg`, `png`, `pdf`, `pdf-raster` and `pptx` not `ready`. `scriptFonts.checked` is `false`, with a `reason`, when the check could not run (no renderer, or fonts that cannot be prepared), and the text output then does not say the deck is ready. (Before CLI 0.34.1, doctor listed `svg` and `pdf` as `ready` for a deck with an Arabic slide and the conversion then failed.) The office pack covers Latin, Greek and Cyrillic; each other script (Arabic, Hebrew, Thai, the Indic scripts, Chinese, Japanese, Korean and the rest) is one optional `@expo-google-fonts/noto-*` package, and a deck needs the ones for the scripts it draws. To find them and install them:

1. Ask doctor: `opf validate deck.opf.json` reports the same `fonts/script-font-not-installed` warnings (package and version, with the global, project and npx install forms). `opf doctor deck.opf.json --format text` lists the missing script packages and prints the install command (skip to step 2). Or convert the deck once to a throwaway file: `opf convert deck.opf.json check.svg --force`. A missing script font exits 1 with a `fonts/script-font-not-installed` finding per package, each naming the package and the version, for example `@expo-google-fonts/noto-naskh-arabic@0.4.5` and `@expo-google-fonts/noto-sans-arabic@0.4.3` for Arabic text, followed by a `render/missing-glyph` error. (A slide that sets a Noto font scheme itself, such as `noto-sans-arabic`, gets the same finding for the package of the scheme's font, and the error names it too: "No local font face for 'Noto Naskh Arabic'... install @expo-google-fonts/noto-naskh-arabic@0.4.5". Before 0.34.1 that error said only "load the 'scripts' font pack", and `opf validate` still reports the failed layout as `opf/layout-failed` with that message, not as a `fonts/` finding.)
2. Install what the findings name, at the versions they name, next to the CLI: `npm install @expo-google-fonts/noto-naskh-arabic@0.4.5 @expo-google-fonts/noto-sans-arabic@0.4.3` in the project that holds `@openpresentation/cli` (a global CLI takes `npm install -g`; `pnpm add`, `yarn add` and `bun add` work the same way).
3. Convert again. When it succeeds, the report's `fonts.scripts` lists `detected` (for example `Arab`), `packages` (the ones used) and `notInstalled` (empty when nothing is missing). Check that list for every deck with more than one script, then export the PDF, PNG, SVG or PPTX.

`opf stats deck.opf.json` lists `fonts.families` (the families the deck names, such as `Noto Naskh Arabic`) but not the packages, and not the script of text that has no font of its own. The package versions are pinned by `@openpresentation/opf-render` (its `package.json` lists every `@expo-google-fonts/*` package it uses, including those for Hebrew, Thai, Devanagari, `noto-sans-jp`, `noto-sans-kr`, `noto-sans-sc` and `noto-sans-tc`). The site's starter project ships the eight office-pack fonts only, so a deck with an Arabic slide needs the two Arabic packages above added to it.

## From code

The engine the commands run is core's `@openpresentation/opf` in Node, which an application imports instead of spawning `opf`.
In Node, `validate`, `stats`, `paginate`, `embed`, `fix` and `edit` register the gallery (`@openpresentation/gallery`) when a call names none, as the commands
do, so `opf validate deck` and `validate(deck)` agree:

```ts
import * as opf from "@openpresentation/opf";

await opf.convert("deck.opf.md", "deck.pdf");                         // opf convert deck.opf.md deck.pdf
const deck = await opf.open("deck.pptx");                             // opf convert deck.pptx -
const { files } = await opf.convert(deck, { format: "png", scale: 2 }); // bytes, nothing written
const { presentation } = opf.edit(deck, patch);                       // opf edit deck --patch patch.json
const { document, applied } = opf.fix(deck);                          // opf fix deck -i
const { decks } = opf.fill(template, csvText);                        // opf fill template data.csv out-{n}.opf.json
```

The options are the flags in camel case (`--raster` is `raster: true`, `--fonts` is `fonts` (a folder or a list of folders),
`--asset-dir` is `assetDir`, `--include-hidden` is `includeHidden`). The commands refuse an existing output without `--force`;
`convert` replaces it unless `overwrite: false`. See [OPF files in Node](node.md).

## `opf convert`

```sh
opf convert deck.opf.md deck.pdf
opf convert deck.opf.md slides/deck.png --slides 1,3-5 --scale 2   # slides/deck-1.png, -3, -4, -5
opf convert deck.opf.md "slides/slide-{n}.png"                  # slides/slide-1.png, slide-2.png, ... (always numbered)
opf convert deck.opf.md slides.zip --to svg
opf convert deck.pptx deck.opf.md --signals signals.json
opf convert outline.md deck.opf.yaml                                 # a plain .md input is OPF Markdown
opf convert deck.opf.json deck.opf.yaml --schema-comment
opf convert deck.opf.md deck.html
opf convert deck.opf.md deck.zip --to html
opf convert deck.opf.md deck.mp4 --click-seconds 8
opf convert deck.opf.md - --to pdf > deck.pdf
```

| Output | Written as |
| --- | --- |
| `.pdf`, `.pptx`, `.potx`, `.odp`, `.keyx` | one file |
| `.html` | one web page that presents the deck from any disk, without a network: slides, fonts, clips and speaker notes are inside it |
| `.mp4` | a video of the whole deck at the times it sets, with its clips, their sound and captions, and its transitions. A Chrome or Edge that is installed on the computer records it (`OPF_BROWSER` names another one). A slide that waits for a click gets `--click-seconds` (default 5); `--height` and `--fps` set the size and rate (1080 and 30) |
| `.zip` with `--to html` | an offline package: that page as `index.html`, `deck.opf.json`, the pictures and clips in `media/`, and `inventory.json` with the size and SHA-256 of every file |
| `.png`, `.svg` | one file per slide beside the output, named after it: `slides/deck.png` writes `slides/deck-1.png`, `-2`, ... (the deck's slide numbers). One selected slide, or a one-slide deck, is written to the output itself. The extension is the format: `deck.png` is always PNG. With `{n}` in the output (`"slides/slide-{n}.png"`) the files are always numbered, even for one slide or one selected slide, and `{n}` is the deck's slide number (2 and 5 with `--slides 2,5`). `{n}` is the only placeholder: any other `{key}`, and `{n}` in `.pdf`, `.pptx`, `.zip` or a deck form, is a usage error (exit 2, `invalid-option`). |

Numbers are padded with zeros to the width of the largest number written: `1`...`9` for slides 1 to 9, `01`...`99` up to 99, `001` from 100. With `--slides` the width comes from the largest slide selected (`--slides 2,5` gives `deck-2.png`, `deck-5.png`). The same rule pads `{n}` in `opf fill` (the largest record number) and the zip entries below.
| `.zip` | one archive of the slides, its entries named as the plain `.png` and `.svg` files above (`slides.zip` holds `slides-1.png`, ...; always numbered, and no `{n}` in the archive's own name): PNG, or SVG with `--to svg`. Entries are stored with a fixed timestamp, so the archive is byte-identical everywhere. |
| `.marp.md`, `.slidev.md`, `.reveal.html` | the deck for that tool, with its pictures, clips and typefaces in files beside it ([how](marp-slidev-reveal.md)) |
| `.json`, `.opf.yaml`, `.yml`, `.opf.md` | the deck in that form |
| `-` | stdout, with `--to`: one file (`pdf`, `pptx`, `potx`, `odp`, `keyx`, `zip`, a deck form, or one slide as `png` or `svg`) |

A flag applies only when its format is involved; anywhere else it is a usage error (exit 2, `option-not-applicable`):

| Involved | Flags |
| --- | --- |
| a Markdown input | `--split auto\|rules\|headings` (default `auto`: slides at `---` lines, and an outline with none at its `#` headings), `--title <text>` (the deck name unless the front matter sets one) |
| a YAML input | `--aliases` (expand anchors, aliases and merge keys, at most 100) |
| a `.pptx` input | `--signals <file>` (also write the raw per-shape layout and style signals, `fromPptx` with `signals: true`) |
| a YAML output | `--schema-comment` (the `# yaml-language-server: $schema=...` line) |
| a Markdown output | `--drop-unsupported` (leave out what the dialect has no syntax for and list it as loss, instead of embedding it as YAML in a fence) |
| pdf, png, svg | `--slides 1,3-5` (one-based; `2-` to the end), `--include-hidden` |
| pdf, png, svg, pptx, potx, odp, keyx | `--paginate` or `--keep-slides`, `--date YYYY-MM-DD`, `--fonts <dir>` (repeatable), `--asset-dir <dir>` |
| png, raster pdf, pptx `--as images` | `--scale 0.1-8` (1 draws the 1280 x 720 reference slide at 1280 x 720 pixels; the pictures of `--as images` default to 2) |
| pdf | `--raster` (each page a picture instead of selectable vector text) |
| pptx, odp, pdf, potx with `--template-slides keep` | `--comments` |
| svg | `--text fonts\|system\|paths` (embed the faces the slide uses, none, or draw glyph outlines) |
| pptx | `--charts auto\|native\|picture`, `--diagrams shapes\|picture`, `--images compatible\|preserve`, `--provenance full\|references-only\|none`, `--body-text measured\|native`, `--slide-numbers static\|live`, `--typefaces selected\|safe`, `--embed-fonts open\|none`, `--reader powerpoint\|keynote`, `--as native\|images` |

A `.pptx`, `.odp` or `.keyx` input is imported, checked and then written or drawn; `findings` holds both steps (`import/` rules from the importer).
Per-slide images and the PDF skip slides marked `hidden: true` unless `--include-hidden`; slides named with `--slides` are always
written, and the report lists the slides left out in `skippedHidden`. A PPTX or ODP holds the whole deck and keeps a hidden slide as a hidden slide; a KEYX shows it, and says so.

**LibreOffice files.** `opf convert deck.opf.json deck.odp` saves slides LibreOffice Impress can edit: text, lists, tables, pictures, shapes, notes,
transitions, clips and the common charts with their data. What it saves another way is a finding (`odp/chart-drawn-as-shapes`). `opf convert deck.odp deck.opf.json`
opens one, or an `.otp` template, with its own backgrounds, artwork and fonts. See [opf-odp](../packages/odp/README.md).

**PowerPoint templates.** `opf convert deck.opf.json brand.potx` saves the deck's design as a PowerPoint template: every layout with its background,
logo and footer, one empty title slide, and nothing of the slides. `opf convert brand.potx deck.opf.json` starts a deck from a template: its
design, its layouts and a title slide. `--template-slides keep` keeps the slides, either way. `.ppsx` and `.pptm` files open as a `.pptx` does;
macros stay behind (`import/macros-left-out`). See [opf-pptx](../packages/pptx/README.md#powerpoint-templates-potx-since-0400).

**Keynote files (beta).** `opf convert deck.opf.json deck.keyx` saves a Keynote Interchange Format file, the format Apple documents: Keynote opens it with
text, lists, tables, pictures, shapes, notes and the common charts to edit. `opf convert talk.keyx talk.opf.json` opens one. A Keynote document (`.key`) cannot be
opened: export it from Keynote as `.keyx` or `.pptx`. See [opf-keyx](../packages/keyx/README.md).

**Marp, Slidev and reveal.js.** `opf convert deck.opf.json talk.marp.md`, `talk.slidev.md` or `talk.reveal.html` saves a deck for these tools: words as Markdown
or HTML to edit, charts and diagrams as pictures, and the pictures, clips and typefaces in files beside it. The same names open. A plain `.md` or `.html` takes `--to` or
`--from marp|slidev|reveal`; a `.md` input whose front matter says `marp: true` is read as a Marp deck, unless `--from md` says otherwise. See
[Marp, Slidev and reveal.js decks](marp-slidev-reveal.md).

**Overfull slides (LH-90).** By default a slide of sibling blocks of one kind (eight timelines, five tables; each block may
bring the notes that follow it) that overflows at its readability floor is drawn as several slides of the same layout, split
between whole blocks, in every format, so the preview and the PPTX agree. Each such slide is a `render/slide-continued` or
`pptx/slide-continued` warning and an entry of the report field `continued` (`slide`, the `slides` it became, `kind`, and
`blocks` and `units` per slide); `--slides` and the file names count the slides drawn. `--paginate` splits every overflowing
slide instead (as `opf paginate` does), and `--keep-slides` draws every slide as written, overlapping where it overflows.

### PPTX text (RR-88, RR-91)

By default (`--body-text measured`) a wrapped paragraph becomes one text box per line, laid out exactly as the preview draws it, so editing a line in PowerPoint or Keynote does not reflow the rest. `--body-text native` opts in to whole paragraphs: a text, bullets or numbered-list region is one body that the application re-wraps when edited. In both modes every slide title is the Title placeholder (opf-pptx 0.34.0): a wrapped title is re-wrapped by the application where its line breaks are proven to match the preview, and otherwise keeps the preview's lines as fixed line breaks; on a cover or section slide (any layout that declares one), the subtitle is the Subtitle placeholder by the same rules (OPF 0.38). What native mode cannot carry (groups, cards, nested or described lists, restarted numbering) stays measured and is reported as `native-body-fallback`. A slide recomposed as the automatic grid at the readability floor (LH-83) keeps its native bodies too (LH-91): the first binds to the Body placeholder of a variant of its layout named `<layout> (automatic grid)`. `--slide-numbers` decides a footer such as `{{slide.number}} / {{deck.slideCount}}`: `live` (the default since RR-102) keeps the slide-number field in PowerPoint's Slide Number placeholder, so Insert > Header & Footer shows Slide number checked and PowerPoint renumbers it, and Keynote draws it as the digit alone because it drops the words next to a live number; `static` writes the number as fixed text, so Keynote shows the words around it. A footer that is only `{{slide.number}}` stays a live field in both modes (the total is always fixed text). Both flags need an opf-pptx that reads them (0.22.0 or later); an older one is refused (`peer-too-old`) rather than ignoring them, and they are exit 2 for any other output.

**Which to choose.** Pick `measured` (the default) when the deck is final and the PPTX is a delivery format: every line sits where the preview put it, and the deck is edited in OPF. Pick `native` when people will edit the text in PowerPoint or Keynote: a longer bullet wraps and numbered lists renumber. Native text is re-wrapped by the application's own fonts and engine, so line breaks can differ from the preview; native wrapping is not yet qualified in every application, and anything it cannot carry (see above) stays measured with a `native-body-fallback` finding, so read the findings. `--slide-numbers live` is the default because the PPTX is a PowerPoint file first: the number is PowerPoint's own and follows slides moved, added or deleted there. Choose `static` for a deck that will be opened in Keynote, which replaces any paragraph that holds a live slide-number field with the number alone, so `{{slide.number}} / {{deck.slideCount}}` shows only the digit; the cost is that PowerPoint does not renumber a static number. The total, `{{deck.slideCount}}`, is fixed text in both (PowerPoint has no slide-count field).

### PPTX fonts and pictures (LH-28, LH-20)

A PPTX names its fonts, and since DD-30 it carries the open ones. `--embed-fonts open` (the default) writes each openly licensed face the file names (OFL-1.1, Apache-2.0, MIT or UFL-1.0 in the [font policy](programs/font-fidelity-everywhere/font-licensing.md), embeddable by its own OS/2 permissions) into the file, whole and unchanged, in each style link the fonts hold (regular, bold, italic, bold italic), so PowerPoint shows Figtree, Lora or Red Hat Display on a machine that does not have them, and text typed there keeps the face. The studio default deck of eight slides grows by about 140 KB. A licensed font (Aptos, Calibri, Segoe UI) is never embedded: PowerPoint draws it from the machine or the Microsoft 365 cloud fonts. An open family that could not be embedded is reported once (`pptx/font-not-embedded`, info, with the reason: no face under its own name, not TrueType, an embedding permission that forbids editing, over 2 MB, or no license record). `--embed-fonts none` writes no font file, as earlier releases did; it does not apply to `--as images`. The embedded faces are EOT parts (`ppt/fonts/*.fntdata`), the form PowerPoint and LibreOffice Impress read; whether LibreOffice reads them depends on its build (it needs libeot). For a family that is not embedded, a viewer that lacks it substitutes another one, and its lines can break where the preview's did not. The default (`--typefaces selected`) writes the families the deck chose, and the report notes the ones that are not Office-safe and not embedded (`pptx/typeface-not-office-safe`, info). Office-safe means two things: the family ships with every Windows and macOS machine, and OPF measures it exactly through a metric-compatible open face. The font policy table gives four: Arial, Courier New, Georgia and Times New Roman. `--typefaces safe` writes each Latin text family as one of them and lays the text out with it, so every viewer breaks lines where the file does. A metric twin keeps its exact widths (Arimo and Liberation Sans become Arial, Tinos Times New Roman, Cousine Courier New, Gelasio Georgia). Any other family follows its font scheme's type: sans-serif becomes Arial, serif Georgia, monospace Courier New. The line breaks then follow the safe family, not the preview's. East Asian and complex-script fonts, symbol, emoji and math families keep their names. Each replacement is reported once (`pptx/typeface-replaced`, info).

For a file that will be read in Keynote, `--reader keynote` sets `--typefaces safe`, `--slide-numbers static` and `--smart-art shapes` in one flag (opf-pptx's `readerOptions("keynote")`), and a flag given beside it wins (`--reader keynote --typefaces selected` keeps the brand faces for a Mac that has them). The 0.36.0 Keynote round saw each help there. A bare slide number stays a live field. `--body-text native` is not in the set: Keynote lays a body placeholder out wider than OPF's measured boxes (2 slides worse, 4 better in Keynote 16.0), so add it yourself where that trade suits you. The three-option set itself was not run in Keynote; two passes bracket it. It costs a PowerPoint reader of the same file: Arial, Georgia and Courier New replace the deck's faces, slide numbers with words around them are fixed text that PowerPoint does not renumber, and there is no live SmartArt, so it is not a generally safer export. `--reader powerpoint`, the default, sets nothing. Any other value is exit 2, and so is `--reader` with `--as images` or for any output but `.pptx`; an opf-pptx without `readerOptions` refuses it (`peer-too-old`).

For a file that will be opened in LibreOffice, `--charts picture` writes the chartex types (treemap, waterfall, funnel, box and whisker, ...) as clustered column charts, which LibreOffice draws; with the default `auto` it shows them as unsupported ([LibreOffice interoperability](libreoffice.md#charts)).

A deck's [review comments](comments.md) stay out of every export, which says how many it left out (`comments-omitted`). `--comments` writes them into a PowerPoint, LibreOffice or PDF file that goes to reviewers.

`--as images` is a fidelity fallback: each slide becomes one full-bleed PNG picture, drawn by the same renderer and fonts as the PNG preview (at `--scale`, default 2, which gives 2560 x 1440 for a 16:9 slide). The speaker notes, hidden slides and sections are kept, and each picture's alternative text is the slide's text, so screen readers can read it. The file looks the same in every viewer and needs no fonts, but nothing in it is editable text, and an import gives picture slides, not the deck. The options that shape text, charts and records (`--typefaces`, `--embed-fonts`, `--reader`, `--body-text`, `--charts`, `--diagrams`, `--images`, `--provenance`, `--slide-numbers`) do not apply to it (exit 2).

## The other commands

- **`opf create`** writes the seven-slide starter deck on the default theme (cover, agenda, one idea, numbers, a chart, a statement, closing; its words say what goes where, and its first three slides show free photographs from `media.opf.gallery`, which an offline export leaves out) (`--title` names the deck and its cover slide; `--language`, default `en-US`; core's `starterDeck()` is the same deck, and the [first deck](first-deck/README.md) walks through it) or a bundled example (`--example <slug>`, from `opf catalog examples`) together with the image files it names, copied into `assets/` next to the output (an existing file is refused unless `--force`). Either way the new deck gets its own document `id` (a UUID): core never makes one, so `opf create` does, and `opf fill` gives each filled deck a new one when the template had one.
- **`opf validate`** checks files, folders (their `*.opf.json`, `*.opf.yaml`, `*.opf.yml` and `*.opf.md`, sorted, skipping
  `node_modules` and dot folders) and `-`. One input prints its report; several print `{ command, ok, files: [reports], counts }`.
  The exit status is the worst over every file. `--format github` prints `::error`, `::warning` and `::notice` annotations with the
  file, line and column. `--as-of <date>` (an ISO 8601 date or date-time; the `asOf` key of a `--config` file) is the date to check data
  freshness as of: a dataset whose `retrieved` is older than its data source's `refreshEvery` is an `opf/dataset-stale` warning. The CLI never
  reads the clock for it, so without `--as-of` nothing is reported stale. See [validate](validate.md).
- **`opf paginate`** measures the page breaks with the fonts `opf convert --paginate` draws with when `@openpresentation/opf-render`
  is installed (`layout: "measured"`); without it they are estimated (`layout: "estimated"`) and `hint` names the install command.
- **`opf fix`** validates the deck as `opf validate` does and applies each finding's fix that is marked `safe` (it loses no
  content and writes valid OPF: `use-max-1`, `remove:listColumns`, `rename-layout`, `rename-region`, `remove-layout-auto`,
  `use-current-record` on a stale copy of a built-in layout (`move-title-keys` when only its title keys are old), a renamed icon, `use-datasource` for the nested `source` object of OPF 0.36, ...), one fix per finding, then validates again, because an error
  in the deck's own keys hides the accessibility, layout and content checks. By default only the checks that repair the document
  apply their fixes (`format`, `references`, `policy`, `layout`); `--audits` applies the audits' safe fixes too (accessibility,
  content), which `fix.audits` lists otherwise. The fixes bring the deck to the 0.35 form and the 0.35 engine draws it: a safe fix that can change
  how a slide draws (`rename-layout` from `agenda-split` or `flow`, `use-current-record`, `cells-to-layout-blocks`,
  `remove:contentDirection`, ...) is marked `changesDrawing` in `fix.applied` and "(changes the drawing)" in `--format text`, and
  `fix.changesDrawing` counts them. It stops when no safe fix is
  left, after at most 10 rounds (`fix.stopped`: `stable`, `max-rounds` or `no-progress`). A fix that is not marked safe is never
  applied, nor is a fix you write (`focus-language`), which is never counted: its finding stays in `findings` with its fixes, and
  `fix.unsafe` lists the findings whose only fixes need a choice. The report adds `valid`, `checks` and `fix: { applied: [{ round,
  ruleId, path, fix, title, changesDrawing }], rounds, stopped, changesDrawing, unsafe, audits }`;
  `--format text` prints it as lines. The deck is written with the fixes even when findings remain (an input with nothing to fix is
  not rewritten by `-i`); the exit status is 1 when findings at or above `--fail-on` (default `error`) remain or the rounds ran out.
  `--check` writes nothing and exits 1 when a safe fix would apply. Core's `fix(deck, options)` does the same from code.
- **`opf fill`** reads CSV, TSV or JSON data; a blank cell keeps the variable's declared value; an unfilled required variable fails
  unless `--partial`; `--examples` fills from the declared examples. The second argument is always the data, whatever its name
  (`-` reads it from stdin), and the third is the output; a template alone fills from its own values, to stdout. The deck keeps its
  variables and names its template and data in `madeFrom` ([filled decks](filled-decks.md)); `--row-key <column>` names the column that
  tells the rows apart, and `--flatten` writes the values into the slides instead.
- **`opf refresh`** reads the data file the deck names (or `--data`), finds the deck's row and changes the values, except a variable with
  `"keep": true`. The report has `refresh: { changed, kept, notGiven, merge }`. `--check` writes nothing and exits 1 when a value would
  change. `--template-was <file>` merges in the newer template; places both sides changed stop it (exit 1, `merge-conflict`) until
  `--prefer ours|theirs`. It follows a file name in the deck only when it is relative to the deck.
- **`opf ingest`** gives the same slide id and bytes for the same inputs; `--dataset <id>` stores the rows in the deck's datasets.

## Reports and errors

Every command that reports prints one envelope:

```json
{ "command": "convert", "ok": true, "input": { "file": "/abs/deck.opf.md", "sha256": "…", "bytes": 1234 },
  "outputs": [{ "file": "/abs/deck.pdf", "sha256": "…", "bytes": 56789, "mediaType": "application/pdf" }],
  "findings": [], "counts": { "error": 0, "warning": 0, "info": 0 }, "format": "pdf", "…": "…" }
```

`input` is `null` when nothing was read and a list when several were (diff, merge, fill). The report is on stdout, or on stderr when
stdout carries the document. Findings have the [`opf validate`](validate.md) shape (`ruleId`, `severity`, `category`, JSON Pointer
`path`, `message`, `help`, and `location` when read from text); engine findings carry the prefix `render/`, `pptx/`, `odp/`, `keyx/`, `pdf/`,
`fonts/`, `import/` or `cli/`. The lookup commands (`schemas`, `schema`, `catalogs`, `catalog`, `--version`) print the data asked for.

Errors are `{ command, ok: false, code, error, ... }` on stderr. The message states the fix: a missing argument names it and
prints the usage, an unknown command, option or value suggests the nearest one ("Did you mean --check?"), and a removed command
or flag names its replacement, and a command that refuses a deck (`invalid-document`, `findings-at-fail-on`) names
`opf fix <deck> -i` when some of its findings carry a safe fix, and `opf embed <deck> -i` when it embeds copies of built-in
layouts from before OPF 0.35. Codes include `usage`, `unknown-command`, `unknown-option`, `removed-command`, `removed-option`,
`missing-argument`, `extra-argument`, `missing-value`, `invalid-value`, `option-not-applicable`, `unknown-input-format`,
`input-not-found`, `invalid-json`, `invalid-yaml`, `invalid-markdown`, `invalid-document`, `findings-at-fail-on`,
`output-exists`, `merge-conflict`, `fill-failed`, `peer-not-installed` and `peer-too-old`.

A command that writes files and refuses to write says so (V6). `opf convert` writes nothing to stdout and one error report to
stderr, exits `1`, and leaves every output as it was: an existing output (`output-exists`: "Output already exists: `<file>`.
Nothing was written. Use --force to replace it.", and for per-slide files how many of them exist), an output that is a
directory or a symlink (`output-not-file`, also with `--force`), a document that is not valid (`invalid-document`, with its
findings, among them an embedded layout record the renderer cannot compose), a finding at `--fail-on`, or a deck whose
slides are all hidden (`all-slides-hidden`). A script that must notice a skipped write tests the exit status; `stderr` holds
the reason in its `error` field.

Exit `0`: success (warnings allowed). Exit `1`: an invalid document, a finding at or above `--fail-on`, an existing output, a
merge conflict, or a `--check` that found a change. Exit `2`: usage, a read or I/O problem, text that is not valid JSON, YAML or
Markdown, or a missing or too-old peer. (`opf validate` reports text that does not parse as a finding, exit 1.)

## Fonts

The renderer's bundled open font pack (the office pack: Carlito, Intos for Aptos, the open families font schemes select and the
open replacements the font policy routes proprietary families to) with the visual substitution policy, plus the files from
`--fonts`. **System fonts are never loaded**, and nothing is downloaded. Font substitutions are listed under
`fonts.substitutions` in the report. The PPTX keeps the font names the document chose.

Scripts beyond Latin, Greek and Cyrillic need the optional Noto script packages of the renderer (`@expo-google-fonts/noto-sans-jp`
and so on); install the ones named in the `fonts/script-font-not-installed` diagnostic next to the CLI. A standalone SVG
(`--text fonts`, the default) embeds the faces its text uses; `--text system` omits all font bytes; `--text paths` draws the text
as glyph outlines (the real text kept invisible beside it for selection and search), so the SVG needs no font.

## Images and assets

Prefer a relative path or an https address in a deck. When the file must stand alone, keep each picture's data URI in `assets`, the last key of the file, and name it `asset:<id>` in the slides: `opf validate` warns about embedded data inside slides, and `opf fix` moves it there. `opf convert talk.pptx talk.opf.json` writes the deck this way.

Relative image paths and `file:` paths resolve against the input's folder (or `--asset-dir`). Only `.png`, `.jpg`, `.jpeg`,
`.gif`, `.webp` and `.svg` files whose content matches are read, and only inside that folder (symlinks are resolved first). URLs
at https addresses are downloaded and put into the output, for clips too (at most 32 MB for a picture and 512 MB for a clip, never from
a private network address, with no cookies or credentials); `--offline` downloads nothing. For SVG and PNG an unreadable image draws the renderer's placeholder with an `unresolved-asset` or
`cli/asset-blocked` warning. For PPTX (opf-pptx 0.24.1 and later) an unreadable or blocked local path and an unresolved remote URL
are one case: the deck exports without that image (an unavailable-image placeholder, or the fallback background for a background
picture) and the report carries a `pptx/unresolved-asset` warning. Use `--fail-on warning` to reject that output before any file is
written. Before opf-pptx 0.24.1 an unreadable or blocked local path stopped the export (`pptx/asset-unresolved`, an error).

## Markdown and YAML

JSON stays the canonical form of a deck. YAML (`deck.opf.yaml`) and Markdown (`deck.opf.md`) are authoring forms of the same data,
and every command that reads or writes a deck reads and writes all three:

```sh
opf convert deck.md deck.opf.json                      # Markdown in the OPF dialect (or an outline) to a deck
opf convert deck.opf.json deck.opf.md                  # a deck as Markdown that reads back unchanged
opf convert deck.opf.yaml deck.opf.json --aliases      # strict YAML (--aliases expands anchors)
opf validate deck.opf.yaml deck.opf.md                 # every command reads .yaml, .yml and .opf.md
opf edit deck.opf.md --patch changes.json -i           # the file stays Markdown
opf format deck.opf.md --check                         # canonical Markdown
opf validate - --from yaml < deck.txt                  # stdin and other names: --from
```

See [Markdown and outlines](markdown.md) and [OPF as YAML](yaml.md). A syntax error exits 2 with the line and column (`opf
validate` reports it as a `yaml/<rule>` or `markdown/<rule>` finding and exits 1); a command that rewrites a YAML file does not
keep its comments and says so on stderr, and one that has to put content into an `opf-slide`/`opf-block` fence says so too.

## Runtime choices

- **Peers, not bundled.** opf-render, opf-pptx, opf-odp and opf-keyx are optional peer dependencies loaded lazily. opf-pptx pulls the native `sharp`
  engine, opf-render `resvg`, `fontkit` and the font packs (about 135 MB installed); bundling them would make the small CLI
  impossible to install offline or on a locked-down agent host, and validating or editing a deck would pay for it.
- **JSON reports.** `--format text` gives human-readable output where a command has it; `--format github` gives CI annotations.
- **No clock.** `--date` is explicit so a rerun tomorrow gives the same bytes.
- **Fonts are the bundled pack plus `--fonts`.** Never system fonts (owner font policy).
- **Stored zip entries.** Deflate output differs between zlib builds, which would make archive hashes host-dependent.

## Catalog names

`opf catalogs` lists canonical camelCase names such as `colorSchemes` and `fontSchemes`, and `examples`. `opf catalog` also
accepts the website-style `color-schemes`, `font-schemes` and `chart-types` spellings.
