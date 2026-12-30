# @openpresentation/opf-keyx

Opens and saves Keynote files as [OPF](https://openpresentation.org) decks, through the Keynote Interchange Format (`.keyx`) that Apple documents. Plain JavaScript: Keynote and a Mac are not needed. **Beta**, as Apple's format itself is.

```sh
npm install @openpresentation/opf @openpresentation/opf-keyx @openpresentation/opf-render
```

`@openpresentation/opf-render` draws the slides when you save; opening a file does not need it.

With the file API of `@openpresentation/opf` or the `opf` command, the file name is enough:

```js
import { convert, open } from '@openpresentation/opf';

await convert('deck.opf.json', 'deck.keyx');
const deck = await open('talk.keyx');
```

```sh
opf convert deck.opf.json deck.keyx
opf convert talk.keyx talk.opf.json
```

Or call the package itself, in Node, a browser or an edge runtime:

```js
import { fromKeyx, toKeyx } from '@openpresentation/opf-keyx';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';

const bytes = await toKeyx(deck, { fonts: await loadFonts({ pack: 'office', presentation: deck }) });
const again = await fromKeyx(bytes);
```

A Keynote document (`.key`) is another format, which Apple does not publish: `fromKeyx` refuses it with the code `keynote-document`. In Keynote, export it as a Keynote Interchange Format file or as PowerPoint and open that.

## Saving (`toKeyx`)

Keynote opens the file as a presentation whose parts stay editable:

- Titles, subtitles, text and lists are text boxes with their paragraphs, bullets, numbers, levels, web links, links to slides and run formatting. The title fills the slide's title placeholder.
- Tables are tables, with merged cells, fills and borders. Column, bar, line, area, pie, doughnut and scatter charts are charts with their data. A chart Keynote cannot draw the same way is a group of shapes and text, and `chart-drawn-as-shapes` says so; `chartMode: 'shapes'` saves every chart that way.
- Pictures keep their crop, shapes their outline, fill and line. SVG pictures, and the parts of a slide the format has no object for, become PNG pictures.
- Speaker notes carry over. With `clipResolver` (core's `convert` passes one) an MP4 or QuickTime clip goes into the file.

- An equation is a shape that looks the same (`equation-drawn-as-shape`), because the format has no equations. Its description says it in words and in LaTeX, so `fromKeyx` opens it as an equation again. To edit one in Keynote, copy the LaTeX from the description into Insert, Equation.
- A [locked](../../docs/locks.md) slide or block is marked as locked in the file, which `fromKeyx` reads. Keynote itself opens every object unlocked, and a lock on the design alone has no mark (`locks-not-kept`).

The format has no place for click animations (`reveals-dropped`), review comments, transitions and timings (`slide-timing-dropped`), hidden slides (`hidden-slide-shown`), links on shapes and pictures (`object-link-dropped`), and a clip's speed and captions (`keyx-clip-adapted`).

Fonts are named, not embedded: a Mac without the deck's fonts shows Helvetica, which is often wider. One-line texts therefore have room at their sides, and any text shrinks before it would lose words. A code font that no Mac comes with, such as Roboto Mono, is written as Menlo with the deck's font beside it, so that the code stays in line; `fromKeyx` gives the deck its own font back.

In a chart, Keynote sets the width of columns and the gap between them itself. Its axis and grid lines have one color, so these are a group of lines under the chart, with the numbers of a scale that ends between two steps. Columns or bars of one series in several colors are a stacked chart, one series for each color. Keynote writes no value outside a stacked bar, so those values are text over the chart and do not change with its data. Points that stand out on a line are a series of their own, such as `Sales (2)` with its values again, which comes first because Keynote draws the first series on top. `fromKeyx` puts all of this back together. The same deck and options give the same bytes. The options are in [index.d.ts](src/index.d.ts). An invalid deck throws `OPFKeyxError` with code `invalid-opf`; without opf-render the code is `renderer-missing`.

## Opening (`fromKeyx`)

`fromKeyx(bytes, { onDiagnostic })` imports a `.keyx` file as a valid OPF deck, under the same ZIP limits as PPTX import. What an object leaves out comes from the preset it adopts and from its placeholder in the slide layout.

- The title placeholder is the slide's `title`; a body of one or two plain lines under it the `subtitle`, any other body text or a list. Slide numbers are page furniture and are left out.
- Text boxes, lists, tables, pictures and charts become blocks, or overlay objects in their place on a slide that sets them out among shapes and lines, as with an `.odp` file ([opf-odp](../odp/README.md#opening-fromodp)). A picture's crop is kept, and so are a chart's data, colors, number formats, value labels, legend, axis names, target lines and ranges. Large gaps between the paragraphs of one text box are not kept.
- Shapes keep their outline, fill, line and text; connection lines between two objects are connectors.
- An equation that `toKeyx` saved is an equation again, alone or in its line of text. Objects marked as locked are locked blocks.
- Backgrounds, the artwork of the slide layouts, fonts, title style and speaker notes are kept.

`onDiagnostic` reports what is left out or changed: pictures in other formats such as PDF, TIFF or HEIC (`keyx-picture-skipped`), sounds and videos inside the file (`keyx-clip-skipped`, a video's picture is kept), charts OPF cannot draw (`keyx-chart-skipped`), charts that mix other series types than columns and lines (`keyx-chart-combo-flattened`), round background gradients (`keyx-gradient-adapted`), and a file of a newer version of the format (`keyx-newer-version`).

## Working on this package

Files in `src/` whose first line says "Generated" are copies of `packages/odp/src`, where one piece of code reads a drawn slide and makes a deck for both formats. Change them there and run `node scripts/sync-shared.mjs`. See [DEPENDENCY-NOTES.md](DEPENDENCY-NOTES.md) for the format's documentation and terms.
