# OPF 0.37.0: what the format can and cannot express

Reference for the decks study. Written 2026-11-27 from the repository at the 0.37.0 release commit (`e6aa9c9ce`, REPO =
`<opf-checkout>`) and the published 0.37.0 CLI in `opf037/`.

How to read it:

- **Schema** gives the key path and the JSON pointer. `opf#/…` means `spec/schemas/opf.schema.json#/…`; `layout#/…`,
  `theme#/…`, `color-scheme#/…`, `font-scheme#/…` the other schema files in `spec/schemas/`. `P` stands for
  `opf#/$defs/ContentPayload/properties` (a block) and `O` for `opf#/$defs/OverlayShape/properties` (a slide-level shape).
- **Renderer** is the SVG/PNG/PDF engine (`@openpresentation/opf-render`), **PPTX** the export (`@openpresentation/opf-pptx`),
  **Editor** the headless editor and playground (`@openpresentation/opf-editor`, `packages/editor/README.md`).
- Each claim is marked **measured** (a probe deck run through the 0.37.0 CLI: `probe/p1.opf.json`, `probe/p2.opf.json`, output in
  `probe/out/`), **seen** (I looked at the probe PNG), **doc** (stated in the schema description, docs or skills; not re-checked),
  or **inferred**.
- Gap causes as in the brief: **F** (the format has no way to say it), **R** (said but not drawn right), **X** (drawn but the PPTX
  export does not write it natively). **I** (import) is out of scope.

Probe summary (all measured with `opf validate` and `opf convert … .png|.pptx`, findings read from the JSON report):

| Probe | What it showed |
| --- | --- |
| p1 s1 | Linear gradient background, a back-layer overlay ellipse with a radial alpha gradient bleeding off the top right, a thin overlay circle bleeding off the bottom left, an overlay text box holding a 72 pt bold numeral, a small ellipse with `glow`. All drawn (seen). PPTX: background `a:gradFill a:lin`, overlay `a:gradFill a:path circle` with `a:alpha`, `a:glow` (measured, XML). The overlay text box centers its text horizontally even when that is not wanted (seen). |
| p1 s2 | An image block with `shape: "ellipse"`, `stroke`, `opacity`; a shape block card with `shadow: "soft"`; an overlay card placed `at` the picture with a negative offset so it overlaps it. All drawn (seen). On a slide without a layout the default fit is `contain`, so the circular mask shows empty bands above and below the photo unless `fit: "cover"` is written (seen; doc `P/fit`). PPTX: one `p:pic` with `prst="ellipse"` (measured). |
| p1 s3 | Doughnut with `highlight.categories`, column chart with `highlight.categories` and `dataLabels`. Highlight draws primary vs a gray; the hole stays empty (seen). PPTX: two native `c:chart` parts (measured). |
| p1 s4 | Image block with `placement: { edge: "start", size: 0.5 }` (a split picture half) beside a metric with `gauge`: half-circle gauge (seen). PPTX: picture plus two native `blockArc` shapes (measured). |
| p2 s1 | Three groups in a grid, each with a back-layer overlay `roundRect` placed `at: { block, edge: "center", width: 1, height: 1 }` to give each card its own fill. The fills land exactly behind the groups, but the text colors do not follow the fill: an accent numeral and black label on a dark card, no contrast finding (seen, measured: no finding). |
| p2 s2-3 | Mermaid `gantt` and `quadrantChart` diagram blocks: drawn in deck colors (seen); two diagrams did not fit one slide and the export continued the slide onto a second slide (`render/slide-continued`, measured). PPTX: each diagram a native group `OPF diagram N` of `p:sp` shapes, no picture (measured). |
| p2 s4 | Layout `agenda` with four items: numbered accent badges on a connector line (seen). |
| p2 (font) | An inline font scheme naming Georgia/Arial fails to render in the study install: optional font packages (`@expo-google-fonts/gelasio`, `@expo-google-fonts/arimo`) are not installed (`font-resource-unavailable`, measured). Inter is not in OPF's font policy table at all (`render/font-unavailable`, error, measured). Serif rendering was therefore not probed. |

---

## 1. The slide model

### What a slide contains

- **Headings.** `slides[].title`, `subtitle`, `tag` (string or `TextRun[]`): `opf#/$defs/Slide/properties/title|subtitle|tag`. The
  tag is the eyebrow (see §4).
- **Body, one of three shapes** (`opf#/$defs/Slide`):
  1. a root payload: one of `text`, `items`, `bullets`, `image`, `video`, `embed`, `chart`, `table`, `code`, `metric`, `quote`,
     `timeline`, `diagram` directly on the slide (several root kinds without `blocks` are shorthand for blocks side by side; doc
     `opf#/$defs/Slide/properties/items`);
  2. `blocks`: an ordered list of `ContentPayload` (`opf#/$defs/Slide/properties/blocks`);
  3. groups: a block with `blocks` (and optional `composition`) is a group, `type: "group"`; groups nest up to 32 levels
     (`opf#/$defs/ContentPayload`, description). A group cannot mix children with leaf fields.
- **Content kinds of a block**: `P/type` enum `text, list, image, video, embed, chart, table, code, metric, quote, timeline,
  diagram, shape, group`. A block with `shape` and no `image`, or with `path`, is a shape block.
- **Overlay layer**: `slides[].shapes` (`opf#/$defs/Slide/properties/shapes`), entries of `OverlayShape`: shapes and connectors
  drawn over (or, `layer: "back"`, behind) the composed slide. They never move content.
- **Furniture**: `design.header`, `design.footer` (`opf#/$defs/Design/properties/header|footer`, three zones `start|center|end`),
  `design.watermark`, `design.logo`, footnote area (from `TextRun.cite`/`footnote`).
- **Other**: `notes`, `section`, `hidden`, `id`, `language`, `beat`, `extensions`.
- Renderer/PPTX/editor: all drawn and exported (doc, and measured for blocks, groups, overlays). Editor: slide management, block
  moves, group composition (`setGroupComposition`), content conversion (`packages/editor/README.md` §Content actions).

### How position and size are decided

- **Composition decides, not the author.** Blocks are placed by automatic composition (`opf#/$defs/Composition`: `mode`
  `auto|grid|row|column`, `columns`, `gap`, `padding`, `weights`, `minFontSizePx`, `maxFontSizePx`, `overflow`) or by a layout
  record's regions (`layout#/properties/regions`, `layout#/$defs/Region`). There is **no x, y, width, height, z-order or rotation on
  a block** (`opf#/$defs/ContentPayload` has none; `docs/content-item-design-overrides.md` lists `position`, `size`, `zIndex`,
  `rotation` as deliberately deferred). Doc.
- **Coarse pinning**: on a slide without a layout, `P/region` names cells of a 3 x 3 grid under the headings (`start`,
  `center+end`, `top:start`, …); all blocks of the slide must then name a cell. On a layout, `region` names a layout region.
- **Track sizes**: `composition.weights` (relative column/row sizes), layout `Region.size` (share or `auto`), `Split` nesting
  (three levels, `layout#/$defs/Split`).
- **Image bands**: `P/placement` `{ edge, size, inset }` bleeds one top-level image block to one slide edge and composes the rest
  beside it, at most one per edge (`opf#/$defs/ImagePlacement`). Layout regions can bleed too (`layout#/$defs/Region/properties/bleed`).
  This is the only way content touches the slide edge.
- **Free placement exists only for overlay shapes** (`O/x`, `O/y`, `O/width`, `O/height`: signed fractions of the slide, `x`/`y`
  may be negative or above 1, width/height up to 8, so a shape may bleed off any edge; the slide crops it). Or `O/at`
  (`opf#/$defs/OverlayAnchor`): against a block's composed box (`edge` `top|bottom|start|end|center`, `offset`, `width`/`height`
  as fractions of the block, `widthPx`/`heightPx`), or against one chart data point (`point`, `series`).
  - Overlay shapes can hold text (`O/text`, string or runs), fill, stroke, effects, rotation, flip, link.
  - Overlay shapes **cannot hold a picture, chart, table, list or icon**: `ShapeFill` (`opf#/$defs/ShapeFill`) is `none |
    ColorRef | {gradient} | {pattern}`, no picture fill. (F)
  - Layering: `O/layer` `front` (default, above content and furniture) or `back` (above background/watermark/logo, below
    content); array order stacks within a layer. Connectors always in front. No interleaving between content blocks. (doc,
    measured)
  - Overlay shapes cannot be grouped (no group entry in `shapes`). (F, inferred from schema)
- **Overlap of content blocks**: not possible by composition; only overlays overlap content (measured p1 s2).
- **Rotation**: shape blocks and overlays (`P/rotate`, `O/rotate`, −360..360). Composition keeps the unrotated box. Pictures,
  text blocks, charts and tables cannot rotate. (doc; F for pictures and text)
- **Bleed**: overlays (any edge, any amount), image placement bands and bled layout regions (whole edge only). A picture that
  bleeds off one corner, or a circle photo half off the slide, is not expressible. (F)
- **Never-shrink rule**: text is fitted from its role size down to `minFontSizePx` (default 16 reference px at a 720 px short edge,
  12 pt) and never below; content that does not fit is reported (`opf/text-overflow`) or continued on another slide (measured p2:
  `render/slide-continued`). Doc `opf#/$defs/Composition/properties/minFontSizePx`.
- PPTX: overlays are native `p:sp` named `OPF shape slides.N.shapes.I`; connectors native `p:cxnSp` glued with `a:stCxn`/`a:endCxn`
  (doc, `docs/shapes.md` §Connectors; overlays measured). Editor: overlays can be inserted "On the slide", dragged, resized, layered
  (Bring to front, Send to back), attached/detached; connectors via Connect (doc `docs/shapes.md` §Editing shapes).

### Slide sizes

- `design.dimensions` (`opf#/$defs/Dimensions`): preset `16:9|widescreen` (13.333 x 7.5 in = 960 x 540 pt, the dataset's size),
  `4:3|standard`, `16:10`, `1:1`, `4:5`, `9:16`, `letter`, `a4` (`opf#/$defs/DimensionPreset`), or `widthInches`/`heightInches`.
  One size per deck: a slide's design cannot set it (`opf#/$defs/SlideDesign`). Doc.

---

## 2. Backgrounds

All under `design.background` (deck) or `slides[].design.background` (slide), `opf#/$defs/Background`, string shorthand
`opf#/$defs/BackgroundShortcut`.

| Treatment | Schema | Renderer | PPTX | Notes |
| --- | --- | --- | --- | --- |
| Theme slot | `{type:"theme", slot: light1|light2|dark1|dark2, opacity}` `opf#/$defs/ThemeBackground` | yes | native, theme-aware | doc |
| Solid | `{type:"solid", color: ColorRef, opacity}` `opf#/$defs/SolidBackground` | yes | native | doc |
| Linear gradient | `{type:"gradient", gradient:{angle, stops[{color, position}]}, appearance, opacity}` `opf#/$defs/GradientBackground` | yes | native `a:gradFill a:lin` | measured p1 s1 |
| Radial / path gradient | not on a background: "A shape fill's Gradient also takes radial and path types; a background does not" (`opf#/$defs/GradientBackground/properties/gradient`) | — | — | F; workaround: a back-layer overlay `rect` at 0,0,1,1 with `fill.gradient.type: "radial"` (measured p1 s1, native in PPTX) |
| Pattern | `{type:"pattern", pattern:{preset, foregroundColor, backgroundColor}}` `opf#/$defs/PatternBackground` | yes | native `a:pattFill` | doc |
| Picture | `{type:"image", src, alt, fit: cover|contain|stretch|tile, focus, opacity, recolor, overlay, textPlacement, appearance}` `opf#/$defs/ImageBackground` | yes | native slide background (or a full-slide picture when `alt` is set) | doc |
| Picture with tint / scrim | `ImageBackground.overlay` `{color, opacity, edge?, size?}` (`opf#/$defs/Overlay`); `false` turns the automatic scrim off | yes; automatic scrim when no overlay | one native shape over the picture | doc |
| Duotone / grayscale picture | `ImageBackground.recolor` (`opf#/$defs/ImageRecolor`) | yes | native `a:duotone`/`a:grayscl` | doc; PowerPoint luminance weights unverified (`docs/image-treatments.md` §Fidelity boundary) |
| Blurred picture | not expressible (`docs/image-treatments.md` §Unsupported effects) | — | — | F, deliberate |
| Split background (two colors, or color + photo half) | no key. Workarounds: image block `placement` (photo half, measured p1 s4); a back-layer overlay `rect` covering half the slide (inferred, same mechanism as p1 s1) | — | — | F for a split color background as such; approximately expressible |
| Glow / blob decoration | no background key; back-layer overlay ellipses with radial alpha gradients, `softEdge` or `blur` | yes (seen) | native | measured p1 s1 |
| Per-slide vs theme | deck `design.background`, slide `design.background`; the theme record's `background` is only a theme slot (`theme#/properties/background` → `ThemeBackground`) | | | doc. A theme cannot carry a gradient, picture or pattern background (F at theme level) |
| Color variant | `design.variant` (`opf#/$defs/Design/properties/variant`, `opf#/$defs/ColorVariant`): which slot is the background, accent order; dark/light per slide | yes | color map | doc |
| Text tone on a busy background | `appearance: dark|light` on gradient and picture backgrounds | yes | | doc |

Editor: backgrounds switch (`switchDimension … "backgrounds"`), image backgrounds with fit/focus/recolor/overlay, promote an image
block to background (`moveImageToDesign`) (doc, `packages/editor/README.md` §Backgrounds, §Dimension switches, §Content actions).

---

## 3. Pictures

An image block is a block with `image` (`P/image`, `opf#/$defs/ImagePayload`: `src`, `alt`, `title`, `mediaType`, `callouts`).
`Slide.image` is a shorthand that takes no treatment keys. Options valid only on image blocks are enforced by
`opf#/$defs/ImageBlockOption`, `ImageOrShapeBlockOption`.

| Feature | Schema | Renderer | PPTX | Editor |
| --- | --- | --- | --- | --- |
| Fit | `P/fit` `cover|contain|stretch|auto`; default `design.imageFit`, else `cover` in a layout and `contain` without one | yes | `a:srcRect` crop | crop and focal point (README §Image crop) |
| Focal point | `P/focus` `{x, y}` (`opf#/$defs/ImageFocus`) | yes | `a:srcRect` | yes |
| Frame proportions | `P/aspectRatio` (0..10) | yes | geometry | — |
| Rounded corners | `P/shape: "roundRect"` + `P/adjust: {adj: 0.05}` | yes | native `a:prstGeom roundRect` | `setImageTreatment` |
| Circle | `P/shape: "ellipse"` (frame becomes square) | yes (measured p1 s2) | native (measured) | yes |
| Any preset mask | `P/shape`: any of the 187 presets (`opf#/$defs/ShapePreset`): hexagon, chevron, star5, teardrop, … | yes | native | yes |
| Custom-path mask | not allowed: `P/path` is refused with `image` (`opf#/$defs/ContentPayload/dependentSchemas/path`) | — | — | F (documented as deliberate, `docs/image-treatments.md`) |
| Border | `P/stroke` (`opf#/$defs/Stroke`: color, gradient, width, dash, cap, join, compound, align) | yes | native `a:ln` | yes |
| Shadow, glow, soft edge, reflection, blur | not on pictures: effects are shape-block-only (`opf#/$defs/ShapeBlockOption`) | — | — | F, deliberate (`docs/image-treatments.md` §Unsupported effects). Workaround: a shape block or back-layer overlay with a shadow `at` the picture (inferred) |
| Opacity | `P/opacity` | yes | native `a:alphaModFix` | yes |
| Grayscale, duotone | `P/recolor` `"grayscale"` or `{dark, light}` | yes | native | yes |
| Tint, brightness, contrast | not expressible (`docs/image-treatments.md`) | — | — | F |
| Overlay / scrim | `P/overlay` `{color, opacity, edge, size}`: whole frame in the frame's shape, or an edge band on a rectangle frame only | yes | one native shape | yes |
| Text labels on a picture | `ImagePayload.callouts[] {text, x, y, width, height}` (`opf#/$defs/ImageCallout`), fractions of the frame, may sit outside it | yes | text boxes | LH-34 still "review" in the burndown |
| Bleed to a slide edge | `P/placement` `{edge, size, inset}` | yes (measured p1 s4) | geometry | doc |
| Free position, size, rotation, layering, partial bleed | no key | — | — | F |
| Picture as fill of a shape | not expressible as a fill (`ShapeFill` has no picture). A masked image block is the only "picture in a shape" (`docs/shapes.md` property map) | | | F for overlays and text-bearing shapes |
| Device frame (phone, laptop) | none. Approximation: `aspectRatio: 0.5`, `shape: roundRect`, thick `stroke` (`docs/image-treatments.md` "device-frame: partial"), or an overlay `roundRect` with no fill placed `at` the picture (inferred) | | | F for device artwork |
| Picture grids / collage | several image blocks in a grid composition, layout `gallery` | yes | native pictures | doc |
| Team portraits | `P/portrait` `avatar|side|top`, layout `team` | yes | native | doc |
| Quote photo | `opf#/$defs/Quote/properties/photo`, `portrait` | yes | native | doc |
| Logos | `organization.logo` (`opf#/$defs/OrganizationLogo`), layout `logos`, `design.logo` | yes | native | doc |

Renderer default worth knowing for recreation: an image block on a slide **without** a layout defaults to `contain`, so a
circular mask leaves empty bands (seen p1 s2). Write `fit: "cover"`.

---

## 4. Text

### Runs (`opf#/$defs/TextRun`, object form `/oneOf/1/properties`)

| Mark | Key | Renderer | PPTX |
| --- | --- | --- | --- |
| Bold | `bold` | yes | yes |
| Italic | `italic` | yes | yes |
| Underline, strikethrough | `underline`, `strikethrough` | yes | yes |
| Super/subscript | `superscript`, `subscript` | yes | yes |
| Color | `color` (ColorRef: hex incl. alpha, slot, role, `var:`, `{color, lighten|darken}`) | yes | yes |
| Size override | `fontSize` (points) | yes (measured: 72 pt numeral, p1 s1) | yes |
| Font family | `fontFamily` | yes if the font is available (measured: Inter fails, Georgia/Arial need optional packages) | names the family |
| Inline code | `code` | code font, no background | doc |
| Link | `link` (`https:`, `mailto:`, `tel:`, `slide:<id>`) | yes | native hyperlink / slide jump | doc |
| Citation, footnote | `cite`, `footnote` | marker + footnote area | doc |
| Language | `language` | proofing, script fonts | doc |
| **Weight other than bold** (light, medium, black) | none; only via a font family name such as "Segoe UI Light" | | | F |
| **Letter spacing (tracking)** | none for authors. Only the engine: the tag is tracked +0.08 em automatically, display text gets automatic tracking (LH-189 in progress) | | | F |
| **Case transform (all caps)** | none for authors; the tag is drawn in capitals automatically | | | F |
| **Text highlight (background behind a run)** | none ("a PPTX run cannot have one", `TextRun.code` description) | | | F |
| Line spacing, paragraph spacing | none | | | F |

### Paragraphs and blocks

- **Paragraphs**: `text` is one paragraph per line break; run-in headings are inferred (doc `docs/content-payloads.md` LH-63).
- **Levels**: `items[].level`, `bullets[].level` (`opf#/$defs/ListItem`, `BulletItem`); `numbering` (`opf#/$defs/NumberingSpec`:
  arabic, roman, alpha, start, suffix); `items[].description` (supporting line); `design.listBullet` `character|image|none`;
  `design.listStyle` `stack|rows`.
- **Columns**: lists only, `P/columns` `auto|1|2|3`. No columns for a paragraph. (F for prose columns)
- **Horizontal alignment**: per slide or deck only: `design.titleAlignment`, `design.contentAlignment` `start|center|end`
  (`opf#/$defs/Design/properties/…`); table cells `TableCellStyle.align`; captions `Caption.align`. **No per-block or
  per-paragraph alignment** (F, deferred in `docs/content-item-design-overrides.md`). **Text in shape blocks and overlay shapes is
  always centered** (`docs/shapes.md` §Text inside: "The text is centered"; seen p1 s1: a "free text box" cannot be start-aligned).
  (F)
- **Vertical alignment**: shape text `P/anchor`, `O/anchor` `top|middle|bottom`; layout regions `Region.anchor`; table cells
  `TableCellStyle.anchor`. No vertical alignment on a free block on a slide without a layout. (F, partial)
- **Rotation of text**: only inside shapes, `textDirection` `horizontal|vertical|vertical270|stacked`, and `rotate` of the shape.
  (F for rotated text blocks)
- **Autofit and overflow**: OPF fits text itself (measured fonts, role size → `minFontSizePx`), grows short bodies (LH-48), never
  shrinks below the floor, reports overflow; PowerPoint's autofit is never written (`docs/shapes.md` §Excluded; LH-192 proposes an
  opt-in). No author key to fix a text size other than `TextRun.fontSize` and `composition.maxFontSizePx`/`minFontSizePx`.
- **Eyebrow / kicker**: `slides[].tag`: 22 px, bold, primary color, capitals, +0.08 em tracking (doc
  `opf#/$defs/Slide/properties/tag`; seen p1 s1, p2 s1). Optional accent rule above the title in layout records
  (`layout#/$defs/HeadingRegion/properties/rule`). Group eyebrows: a group's first short text is drawn as its eyebrow (seen p2 s1:
  "CARD ONE"). The tag's font can be the font scheme's `accent` role (`opf#/$defs/FontScheme/properties/accent`). Position: always
  before the title in the heading group; an eyebrow elsewhere on the slide is not expressible except as overlay text (F, partial).
- **Big numerals**: `metric` (`opf#/$defs/Metric`: `value`, `unit`, `label`, `description`, `delta`, `trend`, `sentiment`, `format`,
  `icon`, `data`, `better`, `gauge`), role size 76 px, grows when alone (LH-101), `Region.metrics: tile` for KPI tiles; or a run
  with `fontSize` in a text block or overlay. The value's color is the primary by default; there is no key to set the metric
  value's color or font (use a text block with runs instead). Doc, seen.
- **Footers and slide numbers**: `design.header` / `design.footer` with `start|center|end` items (`opf#/$defs/HeaderFooterItem`:
  `text`, `image`, `date`, `dateFormat`, `socials`); variables `{{slide.number}}`, `{{deck.slideCount}}`, `{{slide.section}}`,
  `{{organization.name}}`. `{{slide.number}}` exports as a native slide-number field. A slide number at the top left is
  `design.header.start.text: "{{slide.number}}"` (doc; footer variant seen p2). Size, color and weight of furniture text are not
  settable (F, minor).
- **Links**: `TextRun.link`, `P/link` and `O/link` on shapes; `slide:<id>` jumps (new in 0.37.0, FR-03).

### Fonts

- `design.fontScheme` (`opf#/$defs/FontScheme`): `major`/`minor` (OOXML) or roles `heading`, `body`, `accent`, `code`; script
  slots `eastAsian`, `complexScript`. A serif heading over a sans body is one inline object, e.g. `{ "heading": "<serif>",
  "body": "<sans>" }` (doc). Rendering it needs the font files: bundled packs or `--fonts` (measured: the study install lacks the
  optional packages for Georgia/Arial stand-ins; Inter has no policy entry). PPTX writes the names; PowerPoint uses them where
  installed (doc).

Editor: inline rich text on the canvas (bold, italic, color …, README §Rich text on the canvas), not verified in detail.

---

## 5. Shapes and decoration

Docs: `docs/shapes.md`, `docs/shape-effects.md`. Program SH-01..SH-27 all done.

| Feature | Schema | Renderer | PPTX | Editor |
| --- | --- | --- | --- | --- |
| 187 preset shapes | `P/shape`, `O/shape` (`opf#/$defs/ShapePreset`) with `adjust` (`P/adjust`, fractions/degrees) | yes, from PowerPoint's geometry | native `a:prstGeom` + `a:avLst` | picker, adjust handles |
| Custom outline / freeform | `P/path`, `O/path` (`opf#/$defs/ShapePath`): SVG path data in a 0..1 box or `{d, viewBox}`; open subpaths take arrowheads | yes | native `a:custGeom` | doc |
| Lines | preset `line`, a `path` without Z, or a shape with `width: 0`/`height: 0` overlay; arrowheads `stroke.start/end` (`opf#/$defs/Arrowhead`) | yes | native | yes |
| Connectors | overlay entry with `connector: {from, to, route: straight|elbow|curved, fromSite, toSite}` (`opf#/$defs/Connector`) | yes | native `p:cxnSp`, glued | Connect tool |
| Fills | `fill`: `none`, ColorRef (8-digit hex alpha), `{gradient: {type: linear|radial|rectangle|shape, angle, stops}}`, `{pattern: {preset, foregroundColor, backgroundColor}}`; `opacity` | yes | native | yes |
| Picture fill | none | | | F |
| Strokes | `stroke`: `none` or `{color|gradient, width, dash (preset or array), cap, join, miterLimit, compound, align, start, end, sketch}` | yes | native `a:ln`, sketch extension | yes |
| Theme style | `style` `none|subtle|moderate|intense` (default moderate = solid accent1 with darker line) | yes | `p:style` | yes |
| Effects | `shadow` (preset `soft|hard|perspective` or object), `innerShadow`, `glow`, `softEdge`, `reflection`, `blur` | yes (glow measured p1 s1) | native `a:effectLst` (glow measured) | yes |
| Transparency | `opacity` (fill only; stroke and text keep theirs), alpha in hex | yes | `a:alpha` | yes |
| Rotation, flip | `rotate`, `flip` | yes | `a:xfrm` | yes |
| Text in shapes | `text`, `anchor`, `padding`, `textDirection`; centered, fitted, grows to 43 px max (SH-10) | yes | native text in the shape | yes |
| 3-D, bevel | excluded on purpose (`docs/shapes.md` §Excluded) | | | F, deliberate |
| Grouping | shape blocks group via content groups (composition); overlays cannot be grouped | | | F for free decorative groups |
| Decoration on a slide | overlays, front or back layer (measured) | yes | native | yes |
| Decoration on a theme or master level (repeat on every slide) | none: a theme record has no shapes; the deck has `watermark` (one image or text in a fixed frame, `opf#/$defs/Watermark`: "There is no option to move, scale, rotate or tile"), `logo`, `header`, `footer`. Repeated decorations must be copied onto each slide's `shapes` | | | F |

Note for decorative thin circles, dots and lines: overlays with `fill: "none"`, `stroke: {width: 1}` (or a small filled ellipse),
`decorative: true`, partly off-slide, are exact and native (measured p1 s1).

---

## 6. First-class content kinds for cards, grids, metrics, lists, agendas, quotes, team, pricing, comparison, logos

Kinds are the 14 block types; most designer "components" are layouts (38 records in the default catalog:
`cover, section, agenda, statement, closing, text, list, quote, two-column, three-column, pillars, comparison, process, timeline,
faq, pyramid, inverted-pyramid, matrix, cycle, chevrons, vertical-process, org-chart, hierarchy, venn, metrics, scorecard, image,
image-beside, gallery, chart, chart-beside, table, table-beside, code, hero, dashboard, team, logos`, measured with `opf catalog
layouts`) plus automatic composition rules (`docs/dynamic-composition.md`).

| Component | How OPF says it | Per-item styling the author controls |
| --- | --- | --- |
| Cards | A group, or `design.contentBox: true` (every body block on a card), layouts `pillars`, `three-column`, `scorecard`, `dashboard`; icon cards for a lone list with icons (LH-165); check-mark tiles (LH-137) | None per card: card fill, border, radius and inset come from the theme neutrals. One `emphasis: true` per slide draws one contrasting card (`P/emphasis`). Workaround for per-card fills: back-layer overlays `at` each group (measured p2 s1), but text colors do not follow (R/F, see below) |
| Free/bento grids | `composition: {mode: grid, columns, weights}` (equal rows; no row/column spans, no mixed card sizes except via nested groups and weights) | No per-cell fill, no span. F for spans and per-card fills |
| Metrics / KPIs | `metric` block, layouts `metrics`, `scorecard`, `dashboard`; `Region.metrics: tile`; `gauge`; `trend`/`sentiment` | `icon` per metric, `format`, `sentiment`; no per-metric color or size |
| Lists | `items` (`description`, `level`, `icon`, `id`), `bullets`, `numbering`, `columns`, `listStyle: rows`, `listBullet` | `icon` per entry (color fixed: chip tint of the primary) |
| Agendas with numbered badges | layout `agenda` (`Region.arrangement: numbered`): accent circle badges with numerals on a connector (seen p2 s4); with descriptions: ruled rows with "01" numerals; with icons: icon cards with numerals | Badge shape, color and size not settable |
| Steps | `Region.arrangement: steps` (layout `process`), timelines | as above |
| Quotes | `quote` (`text`, `attribution`, `role`, `photo`, `portrait`, `source`), layout `quote` | engine draws the quotation marks |
| Team | layout `team`, person = group of picture + name; `portrait` | doc |
| Pricing | no pricing kind. Groups side by side; a tier marked "recommended"/"most popular" in its label becomes the featured card (LH-131, `docs/dynamic-composition.md` §Emphasis surface) | One featured card, drawn on the emphasis color. **A raised column (taller, offset, overlapping the row) is not expressible** (F) |
| Comparison | layout `comparison`; before/after pairs featured with an arrow (LH-131) | doc |
| Logos | layout `logos`, `organization.logo`, header/footer `image` | doc |
| FAQ | layout `faq` | doc |
| Icons in colored circles | icon chips (`items[].icon`, `metric.icon`, group `icon`), always a light tint of the primary with the glyph in the primary (dark slide: inverse) (`docs/icons.md` §Colors). Free placement: overlay `ellipse` + overlay `path` of the glyph's SVG path with `viewBox` (inferred from `opf#/$defs/ShapePath/anyOf/1`) | Chip color per icon not settable (F); overlay workaround approximate |

**Text contrast on author-colored surfaces (R or F).** Composition computes text colors against the slide background and its one
emphasis surface. A back-layer overlay used as a card fill is invisible to that logic: dark fill, dark text, and no contrast finding
(measured p2 s1). The format has no way to say "this group's surface is dark" (no per-group `variant`), so it is F for the
declaration and R for the missing warning.

---

## 7. Charts

Schema `opf#/$defs/Chart`; docs `docs/chart-options.md`, `docs/chart-table-data.md`. Every type is a native PowerPoint chart
(measured p1 s3: `c:chart` parts); Office 2016 types (histogram, pareto, waterfall, funnel, treemap, box-and-whisker) have
documented native/fallback caveats.

Types (`Chart.type`, 28): `column, bar, line, line-with-markers, area, pie, doughnut, scatter, radar, radar-with-markers,
filled-radar, stacked-column, stacked-bar, stacked-area, stacked-line, stacked-line-with-markers, 100pct-stacked-column,
100pct-stacked-bar, 100pct-stacked-area, combo, bullet, funnel, histogram, pareto, waterfall, treemap, box-and-whisker, world`.

| Feature | Schema | Renderer | PPTX | Notes |
| --- | --- | --- | --- | --- |
| Highlight one series / category | `Chart.highlight {series[], categories[]}` | primary vs muted gray (seen p1 s3) | native per-point fills | "there is no color field": the highlight color is always the primary and the rest gray (doc). Keynote shows legend issues (opf#1494) |
| Per-series colors | `Chart.colors[]` (ColorRef by position); on pie/doughnut/treemap/funnel per slice/category | yes | theme colors | doc |
| Per-point colors in one series (each bar its own color) | none outside pie/doughnut/funnel/treemap; `colors` index is the series | | | F |
| Data labels | `Chart.dataLabels` `true|false|{content: value|percent|category, position, separator}` | yes (seen) | native | per-series overrides not available (doc §Not in this change) |
| Callout on a point | overlay shape with `at: {block, point, series, edge, offset, widthPx, heightPx}` (`opf#/$defs/OverlayAnchor`) | yes | native shape over the native chart | doc; native position qualification noted as required (`docs/shapes.md` §Chart point anchors) |
| Legend | `Chart.legend` `none|top|bottom|left|right`; engine defaults (direct line-end labels, header row) | yes | native | legend overlaying the plot not available |
| Axis titles | `Chart.axisTitles {category, value, secondary}` | yes | native | |
| Reference lines | `Chart.referenceLines[] {value, axis, label, labelPosition, stroke}` (column, bar, line, area, combo) | yes | native | stacked types not supported (opf#1276) |
| Bands | `Chart.bands[] {to, label, color}` | yes | native series behind data | opf#1523, opf#1527 (contrast on dark), opf#1541 (Keynote) |
| Bullet chart | `type: "bullet"` + `mapping.target` + `bands` | yes | native bar chart + marker series | new in 0.37 (FR-07) |
| Gauge | `metric.gauge {min, max, bands, target}`: half-circle arc | yes (seen p1 s4) | native `blockArc` shapes (measured) | not a chart type |
| Progress ring (full circle) | none. Approximation: a two-slice `doughnut` with `highlight` and `colors` (seen p1 s3), center text via overlay `at {edge: center}` | | | F for the ring and its thickness |
| Doughnut with center label | engine-only: the hole shows the focus slice's value when a value list is drawn and the title names one slice (LH-125, doc). No author key | | | F; workaround overlay `at` center |
| Doughnut hole size | fixed at half the radius (doc) | | | F |
| Rounded bars | none | | | F |
| Combo, secondary axis | `type: "combo"`, `lineSeries`, `secondaryAxis` | yes | native | secondary axis only on combo |
| Small multiples | none as a kind; several chart blocks in a grid; sibling charts share axis and plot height automatically (LH-33, LH-93) | yes | native charts | F as one construct; approximately expressible |
| Chart title | none (headings carry it; header row caption is generated) | | | F (minor) |
| Gridline, axis styling, bar gap | engine-decided (gap width 150/50, LH-176) | | | F |
| Data from datasets | `Chart.data {dataset, fields}` (`opf#/$defs/DatasetRef`), `mapping` | yes | native workbook | new in 0.37 |

Editor: `setChartOptions` edits `axisTitles`, `legend`, `dataLabels`, `highlight`, `colors`; chart type switch; data grid (doc,
README §Chart options, §Data grid).

---

## 8. Tables

Schema `opf#/$defs/Table`, `StyledTableCell`, `TableCellStyle`, `TableColorScale`.

| Feature | Schema | Renderer / PPTX | Notes |
| --- | --- | --- | --- |
| Header row | `Table.columns` (strings, runs, styled cells, DataColumn with `format`) | native table | doc |
| Zebra / banded rows | no table-level key; the editor's `setTableStyle("banded")` writes per-cell fills (README §Table style) | per-cell fills | approximate (per-cell) |
| Cell fills, text color, bold, align, anchor, padding, borders | `StyledTableCell.style` (`opf#/$defs/TableCellStyle`) | yes / native | doc |
| Row highlight | `Table.highlight.rows` (key texts) | accent tint | doc |
| Color scale (heatmap) | `Table.colorScale {columns, colors (2 or 3 scheme names), center, min, max}` | yes / native fills | new in 0.37 (FR-07 part 1) |
| Merged cells | `colSpan`, `rowSpan` with `null` placeholders | yes / native | doc |
| Number formats | `format` on header (column) or cell | yes | doc |
| Icons or pictures in cells | none (`opf#/$defs/TableCellValue`: string, number, boolean, null, runs) | | F |
| Column emphasis | no column key; per-cell styles in that column | approximate | F as a one-key feature |
| Dataset tables | `Table.dataset`, `fields` (no per-cell styles then) | | doc |

---

## 9. Diagrams

Three routes, from most native to least:

1. **Arrangements of a layout region** (`layout#/$defs/Region/properties/arrangement`): `steps, numbered, pyramid,
   inverted-pyramid, matrix, cycle, chevrons, process, vertical-process, org-chart, hierarchy, venn`. Used through the default
   layouts of the same names. One flat list of 1 to 8 short entries (no descriptions, icons or numbering; else the list stays a list
   with `opf/arrangement-adapted`). Node colors fixed: primary fill, background-colored outline (`docs/smartart.md`).
   PPTX: **live SmartArt** for pyramid, matrix, cycle, chevrons, process, vertical-process inside a measured domain (with an SVG
   fallback), else native shapes; org-chart, hierarchy, venn, inverted pyramid as native shapes (doc `docs/smartart.md`;
   opf#1482 notes slides that 0.36 wrote as shapes instead of live SmartArt).
2. **`diagram` blocks** (`opf#/$defs/Diagram`: `source`, `syntax: mermaid|dot|plantuml`, `alt`): 32 Mermaid families including
   flowchart, sequence, state, gantt, timeline, quadrantChart, sankey, block, mindmap, treemap, venn-beta, ishikawa, radar,
   kanban, swimlane (`docs/diagrams.md`). Deck fonts and colors; Mermaid themes ignored. PPTX: native shapes + glued connectors in
   one group for all 32 families (measured gantt and quadrant: `OPF diagram N` groups, no picture).
3. **Hand-drawn** with shape blocks, overlays and connectors (exact geometry possible with overlays, manual coordinates).

| Family | OPF 0.37.0 | Native in PPTX |
| --- | --- | --- |
| Pyramid | layout `pyramid` / `inverted-pyramid` | live SmartArt (Basic Pyramid) or shapes |
| 2x2 matrix | layout `matrix` (4 entries); Mermaid `quadrantChart` (axes + points, measured) | live SmartArt / shapes |
| SWOT | layout `matrix` with 4 one-level entries (no descriptions inside the quadrants); or four groups in a 2-column grid with `emphasis` on none | approximate: quadrants cannot carry a heading plus a bullet list in the SmartArt form; list blocks as entries draw as cards (`docs/smartart.md` §List blocks as entries) |
| Cycle | layout `cycle` | live SmartArt (Basic Cycle) |
| Venn | layout `venn` (1–7 sets, overlap label) | native shapes |
| Interlocking rings (Olympic-style, linked circles) | none; overlays (ellipses, no fill, thick stroke) | native shapes via overlays; F as a construct |
| Funnel | chart `funnel`; no funnel diagram arrangement; preset `funnel` shape | native chart |
| Org chart / hierarchy | layouts `org-chart`, `hierarchy`; Mermaid flowchart/mindmap/treeView | native shapes |
| Flow / process | layouts `process`, `chevrons`, `vertical-process`; Mermaid `flowchart`; DOT | live SmartArt / native shapes |
| Merge flow (several into one) | Mermaid `flowchart` or DOT; or overlays + connectors | native shapes |
| Timeline (horizontal) | `timeline` block (`opf#/$defs/Timeline`, events with `when`, `what`, `description`, `status`, `duration`); layout `timeline`; Mermaid `timeline` | native shapes |
| Gantt / roadmap | Mermaid `gantt` (measured, native); `timeline` with `duration` gives proportional ranges (one lane) | native shapes |
| Hexagon cluster | none; overlays with `hexagon` preset at manual coordinates, or image blocks with `shape: hexagon` in a grid (not tessellated) | F as a construct |
| Hub and spoke | none; Mermaid flowchart/architecture or overlays + connectors | F as a construct |
| Sankey | Mermaid `sankey` | native shapes |

Diagram node styling (per-node color, icon in node) follows the deck; per-node colors from Mermaid `classDef`/`style` are ignored
(doc `docs/diagrams.md` §How the deck styles a diagram, inferred from "Mermaid themes, colors in themeVariables … are ignored").

---

## 10. Icons

- Source: `icon` = `"<set>:<name>"` (bundled Lucide, about 2,000, default; Tabler outline, about 5,200), a bare name from the deck's
  `icons` map (`opf#/$defs/Icons`, SVG text or source), or an SVG source (`opf#/$defs/IconReference`). Never invented by the engine.
- Where: `items[].icon` (`opf#/$defs/ListItem/oneOf/2/properties/icon`), `metric.icon`, group `icon` (`P/icon`, groups only). Not
  in headings, tables, charts, diagrams or overlays.
- Coloring: one-color SVG = recolorable glyph in the accent on a chip (light tint of primary; inverse on dark/emphasis). Multicolor
  SVG = picture. No per-icon color, chip shape, chip size or chip color key (`docs/icons.md` §Colors, §Size). Dropped when there is
  no room without shrinking text (`opf/icon-dropped`).
- PPTX: chip `ellipse` + glyph `a:custGeom`, theme-colored (doc).
- In-shape icons at arbitrary places: overlay `path` with the icon's path data and `viewBox` (inferred; no `icon` key on overlays).

---

## 11. Themes, color schemes, font schemes

What each record can set:

| Record | Can set | Cannot set |
| --- | --- | --- |
| Theme (`theme.schema.json`) | `colorScheme`, `fontScheme`, `background` (a theme slot only), `dimensions`, `variants` (named `design.variant` values), `design` defaults: `titleAlignment`, `titlePosition`, `contentAlignment`, `contentBox`, `imageFit`, `listBullet`, `listStyle` (`theme#/properties/design`) | type scale, font sizes, weights, letter spacing, line spacing, corner radii, card fill/border/shadow, decoration shapes, gradient or picture backgrounds, chart palette beyond the accents, icon style, picture treatments (opf#1288 asks for theme-level picture corner and matte; opf#1422 for theme-level type and picture options) |
| Color scheme (`color-scheme.schema.json`, inline `opf#/$defs/ColorScheme`) | 12 OOXML slots (`accent1..6`, `dark1/2`, `light1/2`, `hyperlink`, `followedHyperlink`); inline also roles `primary, secondary, accent, background, surface, text, textSecondary` | a separate chart palette, gradient tokens, more than six accents |
| Font scheme (`font-scheme.schema.json`, inline `opf#/$defs/FontScheme`) | `major`/`minor`, `eastAsian`, `complexScript`, inline roles `heading`, `body`, `accent` (tag and quote), `code` | weights per role, sizes, tracking, case |
| Layout record (`layout.schema.json`) | regions, splits, sizes, accepts, role, flow, max, bleed, metrics, arrangement, anchor, empty; `design` hints (incl. `variant`, `mirror`) | absolute positions, decoration, per-region fill |

Deck and slide overrides: `design.theme`, `colorScheme` (reference or object with overrides), `fontScheme`, `background`,
`variant`, `logo`, `watermark`, `header`, `footer`, `titleAlignment`, `titlePosition`, `contentAlignment`, `contentBox`,
`imageFit`, `listBullet`, `listStyle`, `mirror` (`opf#/$defs/Design`); a slide's `design` takes all but `dimensions`
(`opf#/$defs/SlideDesign`). `composition.minFontSizePx`/`maxFontSizePx` bound text size per slide or group.

Not themeable at all (F): the type scale (role sizes are engine constants, e.g. tag 22 px, metric 76 px), font weights, card
radius and style, shadows on cards, decoration repeated on every slide, the emphasis surface's look, icon chip style, badge style.

Default catalog counts (measured, `opf catalogs`): **3 themes** (`minimal`: cool-horizon + aptos, background dark2 slot;
`classic`: cool-horizon + tenorite; `bold`: burnt-orange + impact; each with light/dark variants), **14 color schemes**
(black-and-white, bold-red, boost, burnt-orange, cool-horizon, corporate-blue, deep-purple, forest-green, golden-yellow, luxury,
pastel-red, slate-gray, steel-blue, vibes), **93 font schemes** (75 sans-serif, 16 serif, 2 monospace; 12 have different
`major` and `minor` names, almost all the display and text cuts of one family, e.g. Aptos Display / Aptos; none is a Latin serif
heading over a sans body), **38 layouts**, 28 chart types, 50 narratives,
16 audiences, 9 purposes, 7 tones, 93 languages, 10 social platforms, 161 examples.

---

## 12. Other (brief)

- **Variables** (`opf#/$defs/Variables`): typed `color`, `text`, `number`, `date`, `image`, `url`, `list`; `{{id}}` inline and
  `var:<id>` whole; limits `maxLength`, `maxLines`, `maxItems` (FR-09); `translations` (FR-10).
- **Data** (new in 0.37.0): top-level `datasets` and `datasources` (`opf#/$defs/Dataset`, `DataSource`), typed columns (FR-05),
  `metric.data` computing a value and change (FR-06), `chart.data.dataset`, `table.dataset`.
- **Embed** (`opf#/$defs/EmbedPayload`): live web page in a web presenter, a linked picture or card everywhere else (FR-08).
- **Ids and links**: `id` on the document, slides, blocks, overlays, list items, bullets, timeline events, table rows (FR-01, FR-02);
  `slide:<id>` links (FR-03).
- **Video**: placeholder only, no playback (`opf#/$defs/Slide/properties/video`).
- **Motion**: no transitions or animations (`docs/BACKLOG.md`).
- **PPTX body text**: by default every wrapped line is its own text box ("measured" mode); `--body-text native` opts in to whole
  paragraphs (CLI help, measured). Relevant to editability, not to looks (opf#1292).

---

## Dataset device → OPF 0.37.0

Legend: **Exact** = expressible as designed, renderer and PPTX native. **Approx** = close, with the stated workaround.
**No** = not expressible. Cause: F, R or X (blank where exact).

| Dataset device | OPF 0.37.0 | How / what is missing | Cause |
| --- | --- | --- | --- |
| Full-bleed photo background | Exact | `design.background {type: image, fit: cover, focus, overlay}` | |
| Split photo background (photo half, content half) | Exact | image block `placement {edge, size}` (measured p1 s4) | |
| Split two-color background | Approx | back-layer overlay `rect` over half the slide; no background key | F |
| Photo in a rounded rectangle | Exact | image block `shape: roundRect`, `adjust.adj`, `fit: cover` | |
| Photo in a circle | Exact | `shape: ellipse` (write `fit: cover`; default `contain` leaves bands, seen) | |
| Photo in another preset mask (hexagon, arch-like `round2SameRect`) | Exact | any of 187 presets | |
| Photo in a custom-path mask (blob, arch, organic) | No | `path` is refused on image blocks | F |
| Photo overlapping a card (photo on top of the card) | No | pictures cannot be overlays or layered | F |
| Card overlapping a photo | Approx | overlay shape `at` the picture with negative offset (measured p1 s2); text only, no list inside | F (overlay has text only) |
| Photo bleeding off a slide edge (partly outside) | No (Approx for a full edge band) | `placement` bleeds a whole band; no partial bleed or free position for pictures | F |
| Photo with shadow / soft edge | No | effects are shape-block-only | F (deliberate) |
| Gradient background | Exact (linear) | `GradientBackground` | |
| Radial gradient / glow background | Approx | back-layer overlay with radial alpha gradient, `softEdge`, `blur` (measured p1 s1) | F (no radial background) |
| Decorative thin circles, dots, lines | Exact | overlays, `fill: none`, thin `stroke`, off-slide allowed (measured) | |
| Same decoration on every slide (master-level) | Approx | copy overlays onto every slide; no theme/master decoration | F |
| Cards in a free grid, different fill per card (bento) | Approx | groups in a grid + back-layer overlays `at` each group for the fill (measured); text colors do not adapt and no contrast finding; no row/column spans | F (per-card fill, spans), R (contrast) |
| Very large numerals for metrics | Exact / Approx | `metric` (76 px role, grows alone) or a run with `fontSize` (measured 72 pt) | |
| Eyebrow label above the title | Exact | `tag` (caps, tracked, primary) | |
| Eyebrow elsewhere / with custom style | Approx | group's first short text becomes an eyebrow; else overlay text (always centered) | F |
| Slide number top left | Exact | `design.header.start.text: "{{slide.number}}"`, native field | |
| Serif heading + sans body | Exact in the format; Approx in rendering | inline `fontScheme {heading, body}`; needs font files; default catalog has no such pairing (opf#1422) | |
| Text start-aligned in a free text box | No | overlay/shape text is always centered | F |
| Letter-spaced caps labels, light weights | No (author) | no tracking, case or weight keys (tag only, automatic) | F |
| Device mockup holding a screenshot | Approx | image block `aspectRatio` + `roundRect` + thick `stroke`, or overlay frame `at` the picture; no device artwork | F |
| Column / bar / line / pie / donut chart | Exact | native charts | |
| One highlighted series or bar | Exact (primary vs gray) / Approx (any other color) | `highlight` colors are fixed; `colors` for whole series | F (highlight color) |
| Each bar its own color (single series) | No | `colors` indexes series, not points (except pie/doughnut/funnel/treemap) | F |
| Callout on a chart point | Exact (preview) | overlay `at {point, series}`; native placement qualification pending | |
| Rounded progress ring | Approx | two-slice doughnut + highlight + overlay center text; ring thickness and round caps not settable; gauge is a half arc | F |
| Donut with a center label | Approx | overlay `at {edge: center}`; engine label only in a narrow automatic case | F |
| Rounded bar ends | No | no key | F |
| Pyramid | Exact | layout `pyramid` (live SmartArt) | |
| 2x2 matrix | Exact | layout `matrix`, or Mermaid `quadrantChart` (measured) | |
| SWOT (four quadrants with heading + bullets) | Approx | four groups in a 2-column grid; matrix arrangement draws list blocks as cards; quadrant-specific colors not settable | F (per-card fill) |
| Interlocking rings | Approx | overlay ellipses at manual coordinates | F (no construct) |
| Hexagon cluster | Approx | overlay `hexagon` shapes at manual coordinates; text centered only | F (no construct) |
| Flow / merge diagram | Exact / Approx | Mermaid `flowchart` or DOT (native shapes); styling follows the deck | |
| Gantt-style roadmap | Exact / Approx | Mermaid `gantt` (measured, native); look fixed by the deck (bar color, lane fill) | |
| Horizontal timeline | Exact | `timeline` block / layout, `status`, `duration` | |
| Pricing columns with one raised column | Approx | groups in a row; "recommended" tier becomes the featured card (color only); raise/offset not expressible | F |
| Agenda with numbered badges | Exact | layout `agenda` (measured) | |
| Icons in colored circles | Exact (fixed chip colors) / Approx (custom colors or positions) | `items[].icon`, `metric.icon`, group `icon`; overlay ellipse + path for anything else | F (chip color) |

### Not verified

- Native rendering in PowerPoint, Keynote or LibreOffice of any probe (no desktop app was run, by the brief's rules). PPTX claims
  are XML-level (measured) or doc.
- Serif fonts and any non-bundled family in the study install (optional font packages missing; not installed to keep the clean
  install unchanged).
- Editor behavior: taken from `packages/editor/README.md` and `docs/shapes.md`, not exercised.
- Chart-point overlay placement in native PowerPoint (doc says qualification is required).
