# Authoring OPF with an LLM

Write a complete JSON document with `name` and `slides`. Put visible words in slide fields, not presentation metadata. Use `*.opf.json` filenames and stable, unique slide `id` values when a deck will be revised repeatedly. Do not add `id` to list items, bullets, timeline events or table rows unless the user or the host asks for it (a host that co-edits asks for it with `assignIds(doc, { items: true })`): the short forms (`list: ["One", "Two"]`, rows as arrays) are the normal shape, and an id there must be unique across the whole document.

```json
{
  "name": "Launch decision",
  "slides": [{
    "id": "recommendation",
    "title": "Launch to the pilot group first",
    "composition": { "mode": "row", "weights": [2, 1] },
    "blocks": [
      { "list": ["Validate onboarding", "Measure activation", "Fix the largest drop-off"] },
      { "metric": { "value": 200, "label": "Pilot customers" } }
    ],
    "notes": "Confirm the rollout owner and checkpoint date."
  }]
}
```

Follow the brief before any default. Write the deck in the person's language, never English by habit, and set `language` to match. Keep the number of slides, the outline, the colors and the fonts they ask for.

Choose one content structure per slide:

- Root payloads for a simple slide: `text`, `list`, `image`, `chart`, `table`, `code`, `metric`, `quote`, `timeline`, or `diagram` (Mermaid, Graphviz DOT or PlantUML source for a flow, sequence, mind map or other structure; give it an `alt` and set `syntax` for DOT or PlantUML). Mark a roadmap's progress with `status` on the timeline events (`done`, `current`, `planned`); the engines draw it, so do not add color or schedule-health words to fake it.
- `blocks` for a sequence that should reflow. Omit `composition` to let the engine choose; set `composition.mode` (`auto`, `grid`, `row`, `column`), `columns` and `weights` only when an arrangement matters, and nest a group (`blocks` with its own `composition`) to keep related blocks together.
- A layout (`layout: "chart-beside"`) for a slide whose shape has a name: its regions (`body`, `aside`, `media`, `first`, ...) take the blocks by kind, and a block's `region` pins it to one.
- On a slide without a layout, blocks that name cells of the slide's 3 x 3 grid with `region` (`start`, `center+end`, `top`, `bottom:end`) for spatially meaningful content. Every block names a cell or none, and different cells must not overlap.

Reference records by id from the pptx.gallery catalog (`gallery` of `@openpresentation/gallery`) or a catalog the host registers (`name:id` for a named group), and put the deck's own records in `catalogs.custom`. Embed what a deck uses before saving it (`embed`, `opf embed`), so it renders the same with no catalog registered. Do not invent an unresolvable layout or assume a network lookup will happen.

A testimonial quote is `{ "quote": { "text": "...", "attribution": "Priya Raman", "role": "VP Operations, Acme", "photo": { "src": "asset:priya", "alt": "Priya Raman" } } }`: the attribution holds the name, `role` the title and organization, and `photo` a circular headshot that needs alt text.

Pick `bullets` for plain talking points and `list` for a list whose entries have the same shape or a supporting `description` (see [content payloads](content-payloads.md#list-versus-bullets)). Mark an inline code span with `{ "text": "pnpm install", "code": true }`, a stretch in another language with `language`, lines of a code block with `code.highlight` (`[3, [5, 7]]`), and stamp a deck with `design.watermark` `{ "text": "DRAFT", "opacity": 0.1 }`.

A headline, quote, metric or timeline may carry inline formatting: `title`, `subtitle`, `tag`, every text of a quote, a metric's `label` and `description`, and a timeline event's `what` and `description` accept a string or `TextRun[]`, for example `"title": ["Revenue grew ", { "text": "28%", "color": "accent1" }]` to color the word that carries the claim, or a `cite` marker on the claim. Use a plain string unless a run needs its own style.

Tables use `{ "columns": ["Category", "Value"], "rows": [["A", 10]] }`, with an optional `alt` sentence for the takeaway of a large table (`""` marks it decorative). Charts put a `type` and the same tabular structure inside `chart.data`, plus an `alt` sentence that says what the data shows. For an amount beside a rate, a `combo` chart draws columns with a line (the last series, or the ones `series` marks: `[{ "name": "Margin", "draw": "line", "axis": "secondary" }]` also puts it on a second axis); see [chart-options.md](chart-options.md#combo-charts). Images use a source string or `{ "src": "...", "alt": "..." }`; use the top-level `assets` registry and `asset:<id>` references for reuse. The local renderer does not fetch remote sources.

## Deck facts: built-in variables

Do not retype the speaker, organization or deck name into slide text. Put them in the root `speaker`, `organization`, `name`, `description` and `author` once and reference them: `{{speaker.name}}`, `{{speaker.role}}`, `{{organization.name}}`, `{{organization.tagline}}`, `{{deck.name}}` inside any string, and `var:speaker.photo` as a whole image field. Logos go on the organization (`"logo": "./assets/acme-logo.svg"`, or `{ "full", "stacked", "icon", "wordmark" }` with `{ "onLight", "onDark" }` files) and are placed with `var:organization.logo.icon` (or `.wordmark`, `.stacked`, the bare full logo, `var:organization.<id>.logo` for a partner); covers draw the full logo by themselves. `{{speakers}}` joins every speaker name, and `speaker.<id>.<field>` / `organization.<id>.<field>` address one entry by id. Nothing about a speaker is drawn unless you reference it (a footer `text` of `{{speaker.name}}, {{speaker.role}}` is a reference too); the organization's tagline, legal name, domain, email and phone are likewise only available this way. A built-in whose source field is missing resolves to nothing and warns; an unknown path is a validation error. Speaker ids and organization ids must each be unique and `Speaker.organization` must name an organization. See [templates and variables](templates-and-variables.md#built-in-variables).

## Pictures and other files

Use a link or a relative path. When the deck must be one self-contained file, write each data URI once in `assets`, make `assets` the last key of the document, and reference it as `asset:<id>` from the slides. Never write base64 inside a slide: it buries the words a person or a model came to read, and it is repeated wherever the picture is used. `opf fix` repairs a deck that does.

## Revision loop

1. Validate with `validate` (or `opf validate`); a deck is done only when `opf validate deck.opf.json --fail-on warning` passes, because an unknown layout id is only a warning. Fix error findings at their returned JSON paths, then read the warnings: references that resolve nowhere (`opf/unresolved-reference`), missing alt text, low contrast, overflow and placeholder text each have a rule id and a suggested fix ([validate](validate.md)).
2. Render with `onDiagnostic` and inspect `text-overflow` / `small-cell` paths. Shorten text, reduce the number of blocks, change composition, or explicitly split the slide. Revalidate after edits.
3. Use `composition.overflow: "error"` for a strict text-layout gate. It does not certify chart readability, font availability, or exact PowerPoint rendering.
4. Inspect the actual preview and exported PPTX. Geometry is shared; font substitution and specialized objects can still differ. Previews draw an open look-alike where the license-restricted font cannot be bundled (metric-compatible where one exists, for example Carlito for Calibri; Intos for Aptos), but the exported PPTX keeps the font name the user selected.
5. Apply focused JSON Patch edits through the editor session and retain undo history. Resolve stable slide IDs to current array indices before constructing patches; indices can change when slides are inserted or moved.

Preserve factual content, sources, notes, and asset descriptions during layout repair. A fit diagnostic is a request to revise the slide; it is not permission to silently drop the end of a paragraph.

See [dynamic composition](dynamic-composition.md), [content payloads](content-payloads.md), and [design precedence](design-resolution.md).

Use nested `blocks` to keep related content together. Put `composition` on the group to arrange its children, for example a column of evidence inside a row of sections. Read `composeSlide().groups` for group bounds and `items[].path` for precise leaf edits. Groups inherit readability constraints; splitting content into more levels does not make text smaller.

Use `paginate(deck)` when a draft exceeds readable space. Review the returned ordinary OPF slides and source mappings before export. Pagination preserves source text exactly; it does not summarize or rewrite it. An atomic item that cannot fit produces a diagnostic for a targeted edit.
