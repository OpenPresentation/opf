# @openpresentation/opf-odp

Opens and saves LibreOffice Impress files (`.odp`, OpenDocument Presentation) as [OPF](https://openpresentation.org) decks. Plain JavaScript: LibreOffice is not needed.

```sh
npm install @openpresentation/opf @openpresentation/opf-odp @openpresentation/opf-render
```

`@openpresentation/opf-render` draws the slides when you save; opening a file does not need it.

With the file API of `@openpresentation/opf` or the `opf` command, the file name is enough:

```js
import { convert, open } from '@openpresentation/opf';

await convert('deck.opf.json', 'deck.odp');
const deck = await open('deck.odp');
```

```sh
opf convert deck.opf.json deck.odp
opf convert deck.odp deck.opf.json
```

Or call the package itself, in Node, a browser or an edge runtime:

```js
import { fromOdp, toOdp } from '@openpresentation/opf-odp';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';

const bytes = await toOdp(deck, { fonts: await loadFonts({ pack: 'office', presentation: deck }) });
const again = await fromOdp(bytes);
```

## Saving (`toOdp`)

A saved slide looks as OPF's preview draws it, and its parts stay editable:

- Titles, subtitles, text and lists are text frames with their paragraphs, bullets, numbers, levels, links and run formatting. The title is the slide's title, so the outline view and screen readers find it.
- Tables are tables, with merged cells, fills and borders.
- Column, bar, line, area, pie, doughnut and scatter charts, stacked ones and columns with a line on a second axis included, are charts with their data table. A chart LibreOffice cannot draw the same way (waterfall, funnel, treemap, sunburst, radar, bubble, stock, box plot, histogram, map, bullet, and a chart whose look it cannot repeat) is a group of shapes and text, and `chart-drawn-as-shapes` says so. `chartMode: 'shapes'` saves every chart that way.
- Pictures keep their crop, shapes their outline, fill and line. Only the part of a slide OpenDocument has no object for, such as a blurred shadow, becomes a picture.
- Speaker notes, hidden slides, web links and links between slides, transitions and automatic advance carry over (a `morph` as a fade). With `clipResolver` (core's `convert` passes one) a clip goes into the file and plays there; its trim, speed and captions have no place in the format (`odp-clip-adapted`).
- Click animations (`reveal`) are LibreOffice's own, on the same clicks. LibreOffice shows a chart only whole, so a chart that arrives by series or category is shapes and text; with `chartMode: 'native'` it stays a chart and arrives at once (`odp-reveal-adapted`).
- Equations (`math`) are LibreOffice Math objects, in the text or alone, with their LaTeX kept beside them.
- Locks (`locked`) protect the position and size of an object, and its content with `true`.
- Comments are left out and counted (`comments-omitted`) unless `comments: true` asks for them. They are then LibreOffice's own, each reply after the comment it answers.

Fonts are named, not embedded: a computer without the deck's fonts shows others. The same deck and options give the same bytes. The options are in [index.d.ts](src/index.d.ts). An invalid deck throws `OPFOdpError` with code `invalid-opf`; without opf-render the code is `renderer-missing`.

## Opening (`fromOdp`)

`fromOdp(bytes, { onDiagnostic })` imports an `.odp` file, or an `.otp` template, as a valid OPF deck. It applies the same ZIP and XML limits as PPTX import, and refuses DTDs.

What it maps:

- `presentation:class` title and subtitle frames to the slide's `title` and `subtitle`; the slide number, date, header and footer frames are page furniture and are left out.
- Text frames and text in shapes to `list` blocks (bullets and numbers with their `level`; adjacent one-line lists join) or `text` blocks, each run with its bold, italic, underline, strikethrough, color, size, font, superscript, subscript and web link, taken from its span, paragraph and frame style chain.
- Tables to `table` blocks (header rows become `columns`), pictures (PNG, JPEG, GIF, WebP, SVG, BMP) to `image` blocks with their alt text, and embedded charts to `chart` blocks with their data table (ODF's bar class is a column chart unless `chart:vertical`; stacked and percent stacking, markers, axis titles, series colors, number formats, value labels, columns with lines and a second axis carry over; the chart title becomes its `alt`). A legend, axis names, names at the ends of lines, target lines and ranges that stand beside or across a chart as loose text and shapes, as `toOdp` writes them, become the chart's own `legend`, `axisTitles`, `referenceLines` and `bands` again. Large gaps between the paragraphs of one text box are not kept.
- Shapes with a preset outline and a fill or line to overlay `shapes` (position, rotation, fill, line, text); shapes with no fill or line are text.
- The look of the file: slide and master backgrounds (color, linear gradient or picture), the artwork of the master page as the deck's `design.decoration`, the fonts and the title style. What most slides share is set once for the deck.
- Entrance animations to `reveal` (what OPF has no form for is `animation-adapted`), equations to `math`, comments with their replies to `comments`, and protected objects to `locked`. An equation changed in LibreOffice is read from its MathML.
- Speaker notes (without the notes page's slide number), hidden slides, transitions (fade, push, cover, wipe) and automatic advance, the slide size, and the title, author, description and language from `meta.xml`.

Diagrams keep their drawing: on a slide with lines or connectors, every text frame that is not a placeholder and every shape is an overlay shape where it was (with the frame's fill and outline), in the order the file stacks them. A straight connector glued to the middle of a side of two of them is an OPF `connector` between them (it follows them when they move); a bent or curved connector is an open `path` along the route it was drawn on, a loose line a `line` shape, each with its arrowheads; a connector's own text is a small text box beside its middle. Polylines, polygons and paths are `path` shapes. A slide that lays its text on shapes or pictures, sets text boxes out among them, or has several title or outline frames, also keeps every object in its place. A cover, or a slide whose title is not at the top, keeps its words in place through a layout record of its own (`catalogs.custom.layouts.arrangement-N`), and they stay the slide's title, subtitle and text. Beside a drawing or a chart that takes back its pieces, text, lists, tables and charts keep their place the same way. On other slides, blocks follow reading order (top to bottom, then left to right) and composition places them; the source positions of their text, tables, pictures and charts are not kept. Text in overlay shapes keeps its horizontal alignment as `align` (`start`, `center` or `end`): the paragraph's `fo:text-align`, else the frame's or shape's text style and graphic style chain, else where its text area sits (`draw:textarea-horizontal-align`), else `start`, the OpenDocument default; justified text starts at the start edge, left and right are logical in right-to-left text, and a paragraph that differs from the shape's most common alignment carries its own `align` on its first run. `onDiagnostic` reports what is left out: dimension lines and lines with no ends (`odp-line-skipped`), custom shapes drawn from formulas (`odp-custom-shape-skipped`, their text is kept), embedded objects that are not charts (`odp-object-skipped`), pictures in other formats such as WMF, EMF or SVM (`odp-picture-skipped`), charts OPF cannot draw (`odp-chart-skipped`), charts that mix other series types than columns and lines (`odp-chart-combo-flattened`), background gradients that are not linear (`odp-gradient-adapted`), and sounds and videos inside the file (`odp-clip-skipped`, their picture is kept). A file that is not a readable presentation throws `OPFOdpError` with code `invalid-odp`. The reader is adapted from officeParser (MIT); see [DEPENDENCY-NOTES.md](DEPENDENCY-NOTES.md#officeparser-fromodp).
