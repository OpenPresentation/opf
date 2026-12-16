# Technical OPF Examples

This folder contains focused fixtures that isolate OPF schema behavior. They are intentionally smaller and more mechanical than the scenario decks in `examples/gallery/`.

Use these examples when testing validators, renderers, catalog resolution, region semantics, asset source handling, design overrides, metadata forms, and individual content payloads.

Start with [`full-feature-tour.opf.json`](./full-feature-tour.opf.json): a single self-contained deck (every image is an embedded data URI) that exercises every major schema surface — intent metadata, organizations and speakers, a custom narrative record, design with slide-level overrides, assets, inline catalog records, all ten content payload kinds, blocks, regions, hidden slides, and extensions.

The relative image paths these fixtures name (`./assets/logo.svg`, `./assets/cover.png`) exist in [`assets/`](./assets/): original abstract artwork, MIT licensed with this repository, written by `scripts/generate-technical-example-assets.mjs`, so `opf convert` of every fixture finds its images. The fixtures' `./media/demo.mp4` and `./data/pipeline.csv` references stay authoring examples: no conversion reads a video or a data file.

[`layout-sampler.opf.json`](./layout-sampler.opf.json) has one slide for each of the 44 default layouts and 14 dynamic compositions (one of them puts its title beside its list with `design.title.position: "start"`), on one fictional pilot story. Use it to review a layout change: `node scripts/render-layout-sampler.mjs <dir>` renders it against this checkout's gallery (ignoring the records it embeds), one PNG per slide, and `node scripts/layout-sampler-sheet.mjs <dir> <sheet.png>` tiles the PNGs into a labeled contact sheet.

## Coverage Areas

- Root slide payloads and explicit content `type` values.
- `blocks` composition.
- Blocks in the cells of the slide grid (`region`) and span combinations.
- Rich text runs in text, bullet, and list payloads.
- Asset shorthand and object forms.
- Inline and asset-backed chart data.
- Chart emphasis: `chart.highlight` ([`chart-highlight.opf.json`](./chart-highlight.opf.json)).
- Chart series colors: the deck palette, `chart.colors` by position (a color-scheme slot or a hex color, on a column chart and on a pie) and `highlight` winning over it ([`chart-colors.opf.json`](./chart-colors.opf.json)).
- Styled tables: `bold` on a cell style (a bold cell keeps its number `format`), a rich cell in a numeric column, and a `padding` object ([`table-cell-types.opf.json`](./table-cell-types.opf.json)).
- Color variants: `design.variant`, per slide, `appearance` on a picture background, and the neutrals that follow ([`color-variants.opf.json`](./color-variants.opf.json), from core 0.23.0).
- Diagrams: Mermaid `diagram` payloads (a full-slide flowchart, a sequence diagram beside text, a mind map, a timeline-family diagram, a pie diagram, a diagram with `alt`, and a diagram on a dark variant) drawn in the deck's fonts and colors ([`diagrams.opf.json`](./diagrams.opf.json)).
- Icons from the gallery's icon sets, the pyramid, matrix, cycle, chevrons, process and vertical-process layouts (live SmartArt in PowerPoint) and shapes joined by connectors ([`icons-and-arrangements.opf.json`](./icons-and-arrangements.opf.json), from core 0.33.0). The shape fixtures are [`shapes`](./shapes.opf.json), [`shape-effects`](./shape-effects.opf.json), [`shape-overlays`](./shape-overlays.opf.json) and [`shape-text-fit`](./shape-text-fit.opf.json) (E3: sizes written on shape, overlay and table runs are kept: 12 pt labels in thin pills, an 11 pt caption under the floor, a row of chevrons at one size, a table at its written 15 pt).
- DOT diagrams: Graphviz DOT `diagram` payloads (`syntax: "dot"`): a release pipeline with a cluster and a decision, an undirected service graph beside text, an architecture with a database cylinder, a state graph on a dark variant, and a graph with `alt` ([`dot-diagrams.opf.json`](./dot-diagrams.opf.json)).
- PlantUML diagrams: PlantUML `diagram` payloads (`syntax: "plantuml"`), one slide per kind OPF draws: sequence, class, state, activity, use case, component, mind map and gantt ([`plantuml-diagrams.opf.json`](./plantuml-diagrams.opf.json)).
- Design backgrounds, logo sets, headers, footers, watermarks, and slide-level overrides (including `design.listBullet: "none"` for a label with its description, [`slide-design-overrides.opf.json`](./slide-design-overrides.opf.json)).
- Metadata array forms for organizations, speakers, authors, and takeaways.
- Custom narrative records, slide beat links and catalog override surfaces.
- Limits on a template's variables: `maxLength` and `maxLines` on text variables and `maxItems` on a list variable, with values inside them ([`variable-limits.opf.json`](./variable-limits.opf.json), from core 0.37.0).
- One deck in two languages: variables with `translations` (a text, a list and a date pattern per language), German and French slides drawing their own ([`variable-translations.opf.json`](./variable-translations.opf.json), from core 0.37.0).
- Headings at the size they request: a cover title run at 96 pt on two lines, a statement with `design.opener.title.fontSize: 56.25`, a section title at 110 pt, a lone numeral at 200 pt, a content slide whose title requests 48 pt with `design.title.fontSize: 48`, a title beside its list at 54 pt and a row of figures at 72 pt ([`display-titles.opf.json`](./display-titles.opf.json), from core 0.38.0).
- The heading style objects (OPF 0.38): the deck sets every title in semibold (`design.title`), the opener titles at 54 pt in the second accent color (`design.opener.title`) and the subtitles in semibold (`design.subtitle`); a layout record of the deck's own sets its title at the end edge over a full-width rule, one slide sets its title centered in small capitals in the primary color, and the closing slide turns off the rule its gallery record draws (slide over layout record over deck) ([`title-keys.opf.json`](./title-keys.opf.json), from core 0.38.0).
- Links to a slide of the same deck: `slide:<id>` on a text run, a shape and a table cell, one of them to a hidden slide ([`slide-links.opf.json`](./slide-links.opf.json)).
- Surfaces (OPF 0.38): a row of groups on surfaces of their own (a fill with a stroke, and a dashed outline), a metric tile in the accent variant, a picture tile with a scrim, a layout region drawn on a surface, the `card` and `none` presets beside a shaped surface with a shadow and a variant of its own, and picture tiles in each fit ([`surfaces.opf.json`](./surfaces.opf.json)).
- Embedded pages: an `embed` with a preview picture (a screenshot-like dashboard drawn by OPF itself), an `embed` beside text, and an `embed` with no picture, drawn as a card with its title and its site name; the pages are never loaded, and every output but a presenter whose host allows the page shows the picture or the card, linked to the page ([`embed.opf.json`](./embed.opf.json)).

- `multilingual-slides.opf.json`: English, Arabic, Japanese and French slides in one deck, with a selected Arabic script font and locale-aware numbers.

- Localized timeline status words: a French roadmap keeps its authored labels and adds Terminé, En cours and Prévu ([`localized-timeline.opf.json`](./localized-timeline.opf.json)).


- Trees and set overlap: single-root reporting lines, a nested hierarchy, and Basic Venn with semantic entry depths and short labels ([`trees-and-sets.opf.json`](./trees-and-sets.opf.json)); regenerate with `node tools/shapes/sh-21/build-examples.mjs`.
- [Inverted pyramids](inverted-pyramids.opf.json): wide-first selections, narrative labels and grouped workstreams, exported as editable native shapes.

The exhaustive [layout sampler](./layout-sampler.opf.json) has all 44 default layouts and 14 dynamic compositions (58 slides). Regenerate its referenced current records and append new layouts with `node scripts/update-layout-sampler.mjs`; existing slide identities, words and ordinals remain unchanged.

When reviewing dense grouped examples, use the default whole-block continuation path from convert, or call continueOverfull first for slide-by-slide rendering. It retains settled sizes for comparable automatic body roles before choosing the page count; explicit rich sizes and author minima/maxima keep their own constraints. Later pages cap actual arrangement text to the first page. No fixed minimum is added. Inspect the returned pages and continued/source mappings; an indivisible unfit block preserves the original fit refusal and content. Use explicit paginate for splits inside a block.

- `item-ids.opf.json`: ids on list items, bullets, timeline events and table rows (a row is an array or `{ "id", "cells" }`), one namespace with slide and block ids; every id is optional.
- `bands-and-bullet.opf.json`: `chart.bands` shades ranges of a value axis behind the data (a column chart with labeled bands, one in a scheme color, and a legend; a line chart with bands and a reference line; a stacked column chart), and a `bullet` chart of five KPIs against their targets over three bands, from a dataset.
- `block-size.opf.json`: pictures and shapes drawn smaller than their cells with `size`: a round portrait 150 reference pixels across over its bio, arrows at 0.6 of their column, a contained product picture at half its cell with its caption under it, and a badge of fixed size beside a paragraph.
- `chart-colors-as-written.opf.json`: chart colors drawn as written (FR-20): pastel columns colored by category (`colorBy`), a highlighted bar in a scheme color with the rest in a muted color of the author's (`highlight.color`, `highlight.mutedColor`), colors shaded to 3:1 with `colorContrast: "adjust"`, and authored line colors on a dark gradient.
- `gauges.opf.json`: metrics drawn as gauges (`metric.gauge`): utilization against its capacity, a Net Promoter Score with colored bands and a target, a gauge computed from a dataset (with its change and arrow), and three site gauges side by side.
- `table-color-scale.opf.json`: `table.colorScale` shades the number cells of named columns by value in scheme colors: a sequential scale over a pinned range, a diverging scale centered on zero, a dataset-backed table, and a six-by-six scorecard with a highlighted row, and five small slides that name every color-scheme color a scale may use.
- The document id: a root `id`, an opaque string kept on save, export, import and publish, and a claim rather than a credential ([`document-id.opf.json`](./document-id.opf.json)).
- Metrics computed from data: the value and the change come from a dataset of the deck (the last row, a change against the previous row, a baseline, a fixed plan or a column), the arrow and its color follow the computed change, `better` says which direction is good, and `format` writes a number value ([`computed-metrics.opf.json`](./computed-metrics.opf.json)).
- `typography.opf.json`: the typography keys (FR-13): a light title (`fontWeight: 300`), a sentence-case slide tag in a muted color for the whole deck (`design.tag`), small tracked capitals for labels and list items (`caps`, `letterSpacing`), and body text at `lineSpacing: 1.3` with `paragraphSpacing` between paragraphs, in Raleway and Source Sans 3, which ship every weight it uses. See [docs/rich-text.md](../../docs/rich-text.md#typography).
- `text-align.opf.json`: `align` (start, center, end) on shape blocks, metrics and overlay shapes, and on a run for its own paragraph: a label at the start of a right arrow, a start-aligned metric, and a centered quote over an end-aligned attribution in one shape.
- Heading placement ([`heading-placement.opf.json`](./heading-placement.opf.json)): `composition.padding` with one inset per side, logical `start` and `end` sides, a small bottom side that lets content cards run close to the slide edge, `composition.headingGap` (the space between the headings and the body, in an automatic slide and in the `two-column` layout), and a slide `icon`, the mark at the top of the heading group, from an icon set and from the deck's own two-color SVG.
