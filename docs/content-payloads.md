# Content Payloads

Slide content lives directly on a slide as a full-slide payload or in `blocks`; on a slide without a layout, a block can name a cell of the slide's grid with `region`, such as `start`, `center+end`, or `top:start` ([Cells](#cells)).

The slide-level `title`, `subtitle` and `tag` are not payloads, but like `text` and the texts of a quote, metric and timeline they accept a string or `TextRun[]` (colored words, bold, links, `cite`/`footnote` markers); see [Rich text](rich-text.md#rich-headings-and-quotes).

**Run-in headings (LH-63).** A plain `text` whose first line is 40 characters or fewer, ends where the author broke the line and has a body after it that is longer than the line, draws that line as a bold heading over its body ("Option A: focused pilot" over its two sentences), as Claude Design sets the options of a comparison. A text with no such line whose first line opens with a short "Label:" (one to six words, under 40 characters, then a space and a detail) draws the label in bold. A first line that ends a sentence or opens a list entry is body text, and a text written as `TextRun[]` stays as the author formatted it. The document is unchanged: core composes the text as runs of the same characters (`item.runs`), the guarded rule `run-in` keeps them only when no text on the slide reads smaller than as written, and the preview and the PowerPoint export draw them. A text in LH-06's foot band or pill draws as written.

The optional payload `type` can make intent explicit, but OPF should usually infer the content kind from the field present:

| Field | Inferred type | Notes |
| --- | --- | --- |
| `text` | `text` | Plain string or `TextRun[]`. |
| `bullets` | `text` | Prose bullets: plain talking points, usually `string[]`. |
| `list` | `list` | Structured list: entries that share a shape or carry a `description`; `string[]` or `ListItem[]`. See [list versus bullets](#list-versus-bullets). |
| `image` | `image` | Asset string shorthand (see [Pictures](pictures.md) for what it accepts; embedded data goes in `assets`) or an image object with `src`, optional metadata and `callouts` (plain text panels over the picture). |
| `video` | `video` | A recorded clip: an asset string or an object with `src`, `preview`, `captions`, `play`, `trim`, `speed`, `loop` and `muted`. See [Video](#video-references). |
| `views` | `views` | Two or more labelled pictures, clips or diagrams that share one frame; the viewer switches between them. See [Views](#views). |
| `embed` | `embed` | A live web page: an https string or `{ src, title, aspectRatio, preview }`. A web presenter whose host allows the page shows it live; every other output shows a picture of it (the `preview`, else a card) linked to the page. See [Embed](#embed). |
| `model` | `model` | A 3D model from a `.glb` file: an asset string or an object with `src`, `alt`, `view`, `spin`, `labels`, `apart` and `preview`. The viewer turns it in a web presenter and in PowerPoint; every other output shows a still picture. See [3D model](#3d-model). |
| `chart` | `chart` | Chart object with `type` and tabular `data`. |
| `table` | `table` | Table object with optional `columns` and required `rows`. |
| `code` | `code` | String shorthand or `Code` object with `source`, `language`, `filename`, and `highlight`. |
| `metric` | `metric` | String/number shorthand or `Metric` object with `value`, `label`, `description`, `unit`, `delta`, `trend`, and `sentiment`. `label` and `description` are a string or `TextRun[]`. |
| `quote` | `quote` | String shorthand or `Quote` object with `text`, `attribution`, `role`, `photo`, and `source`. The four texts are a string or `TextRun[]`. |
| `timeline` | `timeline` | Array shorthand or `Timeline` object with `name`, `description`, and `events`. `description` and an event's `what` and `description` are a string or `TextRun[]`. |
| `diagram` | `diagram` | Mermaid source string shorthand or `Diagram` object with `source`, `syntax` and `alt`. See [Diagram](#diagram). |
| `math` | `math` | An equation in LaTeX that stands alone, such as `"c = \\frac{1}{50}"`. In a line of text it is the run `{ "math": … }`. See [Equations](math.md). |

## Video references

A `video` is a recorded clip. It is an asset string, or an object:

```json
{
  "title": "The new hinge",
  "video": {
    "src": "./media/hinge.mp4",
    "preview": "./media/hinge.png",
    "trim": { "from": 1, "to": 8.5 },
    "muted": true
  }
}
```

`src` is a path relative to the OPF file, an https address of the file itself, or an `asset:` reference. The address of a YouTube or Vimeo page is not a file: it stays a linked picture. A clip written into the document as a data URI is not played (`opf/video-data-uri`). MP4 (H.264) plays in every output below.

| Output | A clip |
| --- | --- |
| Web viewer, the editor's Present, `deck.html` | Plays, with its captions. `play: "click"` waits for the viewer. |
| Video export (`deck.mp4`) | Plays, with its sound and captions. |
| PowerPoint | A native video inside the file, from `opf convert`, `convert` or a `clipResolver`. `speed` and `captions` are not written, and each is reported. |
| PDF, PNG, SVG and thumbnails | The `preview`, or the placeholder. |

**The placeholder** stands where a clip is not played and has no `preview`: a play badge and a caption. The caption is the video's title, else its source, else "Media"; an `asset:` reference is followed to the registry entry first (a title written on the value wins), so the caption is never the asset id (RR-105). In PowerPoint, a clip that is not embedded exports as the same editable shapes, linked when the source is HTTP(S).

A slide can move on when its clip ends: see `advance` and `transition` in the [schema reference](schema-reference.md).

## Views

`views` puts two or more pictures, clips or diagrams in one frame, such as a moving 3D view and a diagram of the same part. Each has a `label` and one `image`, `video` or `diagram`; labels are unique within the list.

```json
{
  "title": "One hinge, two views",
  "views": [
    { "label": "3D", "video": { "src": "asset:orbit", "preview": "asset:orbit-still" } },
    { "label": "Diagram", "image": "asset:orbit-diagram" }
  ]
}
```

The web viewer and `deck.html` show a switch (key V). Every other output shows the first view.

## Embed

An `embed` is a live web page: a dashboard, a prototype, a map, a form. It is a string (the page's https address) or an object:

```json
{
  "title": "Revenue, live",
  "embed": {
    "src": "https://app.example.com/dashboards/revenue",
    "title": "Revenue dashboard",
    "aspectRatio": 1.6,
    "preview": "asset:revenue-dashboard"
  }
}
```

- **`src`** is an https address (at most 2048 characters); `http:`, `data:`, `javascript:` and relative paths are schema errors. Engines never load it. It is a literal address: variables are not supported in `src`.
- **`title`** is what the page is: its accessible name and the heading of the card. Without it the site name (the address's host without `www.`) stands in.
- **`aspectRatio`** is the frame's width over its height, above 0 and up to 10 (1.6 is 16:10). The frame is the largest box of that ratio inside the block's region, placed by the region's anchor as a video's frame is. Without it, 16:9. The block option `aspectRatio` of an image block is a schema error on an embed: the frame is set here, in one place.
- **`preview`** is a picture of the page (an `asset:` reference, an https address, a data URI or a relative path). It is drawn whole (`contain`) on the scheme's surface color, so a screenshot of data is never cropped. Without it, or when it does not resolve (an unknown asset is the error `opf/asset-reference`; a source nothing resolved draws the card and says so), the embed is a **card**: a rounded panel with a link badge, the title in the heading font (up to three lines, then clipped with an ellipsis) and the site name below it, the whole block centered in the panel with every line centered. The title grows with the card: a tenth of the card's shorter side, between 28 px (the size of a small card) and 40 px at deck scale 1, and the badge, the gaps and the site name grow with it. The card never prints the address, which can be long and carry a query string. Its text is never under the readability floor: a frame too small for the site name keeps the badge and the title, and one too small for a line of the title keeps the badge.

An embed takes a `caption` like an image or a video, and sits in a layout region that accepts `video` (no catalog record lists `embed`; an omitted `accepts` takes every body kind, `embed` included). It has no `alt`: the `title` is its name. It carries none of the image options (`fit`, `focus`, `recolor`, ...).

**What each output draws.**

| Output | Draws |
| --- | --- |
| Web presenter, when its host allows the page | A sandboxed frame of `src` over the static form, which stays under it until the page has loaded. |
| Every other web surface (the editor's canvas and thumbnails, the MCP viewer, the web player by default) | The static form, linked to `src`: a click opens the page in a new tab. |
| PDF | The static form with a link annotation over the frame. |
| PNG, SVG and print | The static form. |
| PowerPoint | The static form as native parts (a picture, or the card as one group of shapes), each linked to `src`. A `OPF_EMBED_V1` tag restores the embed on import while its link and its picture (or the card's title text) are as exported; otherwise the file imports as a linked picture or shapes and reports `embed-provenance-changed`. See [the PPTX round trip](../packages/pptx/docs/document-roundtrip.md). |

**For a host that presents decks.** Nothing is live by default. The editor's presenter (the workspace option `embeds`, or `createPresenter(container, { embeds })`) and the web player (`present(source, { embeds })`) take `embeds(src) => boolean`: return true for the pages you allow, by address, and each such page is shown in an iframe with `sandbox="allow-scripts allow-same-origin allow-popups allow-forms"`, `referrerpolicy="no-referrer"`, `loading="eager"`, the embed's title as its `title` and no `allow` features (camera, microphone and location stay off). A page whose address has the presenting page's own origin is never shown live, whatever `embeds` returns: a sandbox that allows scripts and its own origin does not contain a page of the host's own origin, so it is drawn in the static form. A click on a live frame never changes the slide, the slide keys keep working while the frame does not have focus, and Tab enters a frame only after a click on it. The MCP viewer never shows a live frame, and the deck holds no sandbox policy: which pages are shown live is the host's list, not the author's.

**Choosing one.** Use `embed` for a page people will use during the talk and a picture of it everywhere else; a `video` for a recording (it plays a file, never a page); a link in a text run for a page you only point to. Put the address in `src` and keep secrets out of it: `opf/embed-credentials` warns when it carries a user name and password or a query parameter named like a secret (`key`, `token`, `secret`, `password`, `sig`, `signature`, `auth`), because anyone with the deck can read it.

## 3D model

A `model` is a 3D model from a file. It is a string (the file) or an object:

```json
{
  "title": "What is inside",
  "model": {
    "src": "./media/speaker.glb",
    "alt": "A portable speaker, taken apart",
    "view": { "turn": 36, "tilt": 14 },
    "labels": { "Battery": "20-hour battery", "Grille": "Steel grille" },
    "apart": "click"
  }
}
```

- **`src`** is a `.glb` file (binary glTF 2.0): a path relative to the OPF file, an https address or an `asset:` reference. Another 3D file is the warning `opf/model-file-type`. Files with Draco, Meshopt or Basis compression are not read.
- **`view`** is where the camera stands. `turn` goes around the model (0 is its front, 90 its right side), `tilt` above it, `zoom` 2 shows it twice as large, and `at` names the part it looks at. At zoom 1 the whole model fits its frame from every side.
- **`labels`** pin a name to a part, by the part's name in the file. The label stays on the part as the model turns.
- **`apart`** takes the model apart with the animation named `apart` in the file: `"auto"` when the slide starts, `"click"` when the viewer asks. No other animation of the file is played.
- **`spin`** turns the model slowly until the viewer takes hold of it. It stays still for a viewer who asks for less motion.
- **`preview`** is a picture to show instead wherever the model is not live.

**The camera moves by itself between slides.** When two slides in a row show the same file from different views, the camera flies from one to the other. Nothing has to be set.

**What each output shows.**

| Output | Shows |
| --- | --- |
| Web page (`opf convert deck.opf.json deck.html`), the web player and the editor's presenter with `models` | The live model: drag, pinch or arrow keys turn it, Ctrl and the wheel zoom, and buttons take it apart and reset the view. |
| PowerPoint | A real 3D model that turns by hand, with Morph between two slides that share it (not after a slide that took it apart: there the whole model fades in when the deck asks for `morph`) and the labels as shapes. `apart` plays when each part has a bone of its own in the file; otherwise the slide has a picture of the parts. `spin` is not written. Older programs show the still picture. |
| PDF, PNG, SVG, `.odp`, the editor's canvas and thumbnails | A still picture drawn from the file, from the same side and with the same light. It shows the model taken apart when `apart` is set. A label whose part is out of sight is left out and reported (`model-label-hidden`). |

Without the file, the `preview` or a sign with the model's name stands there (`model-not-drawn`). PowerPoint files come back with the model as it was written, and with what was changed in PowerPoint: the side it is seen from, the words of a label and the description.

## List versus bullets

Both fields draw the same bulleted (or numbered) list: one marker, the same nesting `level`, rich-text entries and `numbering`, fitted by the same list engine. Nothing about the drawing differs. They differ in the kind they infer and in what an entry may carry:

| | `bullets` | `list` |
| --- | --- | --- |
| Inferred kind | `text` | `list` |
| Entry | string, `TextRun[]` or `{ text, level, start }` | string, `TextRun[]` or `{ text, description, level, start, icon, assistant, overlap }` (`assistant`: an org chart's assistant; `overlap`: the label of a Venn's common overlap; see [Trees and set overlap](smartart.md#trees-and-set-overlap-sh-21)) |
| `description` | not allowed (a schema error) | supporting detail drawn under the entry |
| Beside `text` in one block or region | allowed | an error (`list` and `text` are different kinds) |

**The rule.** Use `bullets` for plain talking points: short lines that each stand alone. Use `list` when the entries share a shape (features, steps, options, risks) or any entry needs a `description`; never fold a heading and its detail into one string with a separator, that is what `description` is for. When in doubt, use `list`, because it can grow a `description` later without changing the payload kind. The editor helper `convertListForm` switches a payload between the two; going to `bullets` drops the descriptions.

**How entries draw.** A nested entry steps in by one marker width. The bullets alternate `•` and an en dash `–` by level (`•` at level 0, `–` at 1, `•` at 2), as PowerPoint's default levels do: glyphs every bundled face has (`◦` and `▪` are missing from most of them, Roboto among them, and drew as a missing-glyph box). A description draws under its entry at 0.82 of the list size in the secondary text color. A list of exactly one entry that has a description, with no `numbering`, draws as a heading over its text: the entry bold at 1.25 times the list size with no bullet and no indent, the description at the list size. The preview and the PowerPoint export draw the same.

Do not give one payload both. In a block, `list` next to `bullets` is the error "content payload mixes fields from incompatible content types". At slide root it validates, as the shorthand for two blocks, and composes as two lists side by side; write two blocks on purpose if you want that. `numbering` applies to every list in the payload.

A layout's placeholder kind (`list` or `text`) is what layout pickers match on (`layoutContent`), but composition does not refuse the other field and draws both the same way: the choice states what the content is, it is not a switch for the look.

### Ids on entries (OPF 0.37)

A list item, a bullet, a timeline event and a table row can each carry an optional `id`, so a comment, a patch or a merge can name one entry and find it after the entries move: `{ "id": "win-emea", "text": "Expanded to EMEA" }` (the object form of an item or a bullet), `{ "id": "step-pilot", "what": "Pilot" }` (an event) and `{ "id": "row-emea", "cells": ["EMEA", 8.2] }` (a table row, beside the array rows). A string item stays a string until it needs an id. An id is an opaque string, unique across the whole document with slide, block and overlay ids (one namespace; a duplicate is an error), and a document with no ids is valid and addressed by index (`/slides/0/blocks/1/items/1/text`); with ids the path is `/slides/@kpis/blocks/@wins/items/@win-emea/text`. Dataset rows and chart data rows carry no ids: they are data, replaced by re-import. See [Patch, diff and merge](patch-diff-merge-format.md#ids-on-items-bullets-events-and-rows) for the rules an editor follows and `assignIds(doc, { items: true })`.

## Code highlight

`code.highlight` marks lines of a code block: `lines` lists line numbers and inclusive `[start, end]` ranges, 1-based, for example `{ "lines": [3, [5, 7]] }` (OPF 0.37 wrote the list itself; `opf fix` moves it). Lines are counted by line break in `code.source`; a line that wraps is still one line. The preview and the PPTX export draw a theme-derived band behind the marked lines and dim the others slightly; every line keeps at least 4.5:1 contrast against what it sits on (`codeHighlightColors`). The PPTX export draws one native rectangle per run of marked lines behind the per-line text boxes, and import restores `highlight` from the code provenance tag. A line past the last line, or a range written end before start, is the validation warning `code-highlight-out-of-range` or `code-highlight-range-reversed`, and engines ignore it. Pagination keeps each page's marked lines, renumbered from 1.

## Color references

Every content color field — `TextRun.color`, styled table cell `style.fill` and `style.color`, and table cell border `color` — accepts three forms:

- A literal hex color: `"#0F172A"`, `"#B42318CC"`.
- A color-scheme slot or role name, resolved through the effective color scheme after design resolution: slots `accent1`–`accent6`, `dark1`, `dark2`, `light1`, `light2`, `hyperlink`, `followedHyperlink`; roles `primary`, `secondary`, `accent`, `background`, `surface`, `surfaceAlt`, `text`, `textSecondary`. `surfaceAlt` is the alternate surface for banded table rows: core derives it from `surface` and `text` (`surfaceAltColor`), so it always differs visibly from the `surface` of the plain rows, on light and dark slides, and body text keeps 4.5:1 on it.
- A variable reference `var:<id>` into the top-level `variables` map.

```json
{
  "variables": { "risk": "#B42318" },
  "slides": [
    {
      "title": "What Could Go Wrong",
      "list": [
        ["Two regions at ", { "text": "85% utilization", "color": "var:risk", "bold": true }],
        ["Mitigations ship in ", { "text": "November", "color": "accent2" }]
      ]
    }
  ]
}
```

Prefer names and variables over literal hex: re-theming the deck updates every named reference, while a hex value stays frozen at authoring time. An unknown `var:` id is a validation warning, never an error; engines fall back to their default text color. The styled table cell and border color fields enforce the three forms at the schema level; run colors additionally accept any string so imported decks keep validating — unrecognized values warn, and renderers fall back to the theme color. See [`design-resolution.md`](./design-resolution.md) for the resolution rules.

## Numbered lists

`numbering` on a `list` or `bullets` payload draws numbers instead of bullets: a style name (`numbers`, `roman-upper`, `roman-lower`, `alpha-upper`, `alpha-lower`), a `{ style, start, suffix }` object, or an array with one entry per list level. PowerPoint export writes native auto-numbers and the preview draws the same numbers. See [numbered lists](numbered-lists.md).

```json
{ "list": ["Define", "Build", "Ship"], "numbering": { "style": "roman-lower", "suffix": "paren" } }
```

## Blocks

Use slide-level `blocks` when a slide contains multiple content payloads, but exact placement should be inferred by the renderer. Blocks may contain a concrete content payload or a nested group with its own `blocks` and optional `composition`. Groups cannot mix child blocks with leaf payload fields. See [dynamic composition](dynamic-composition.md) for nesting and inheritance rules.

**Text alignment (OPF 0.38).** One word, `align` (`start`, `center` or `end`), sets where text sits across its box, and the nearest one wins: a text run's (for its paragraph), then the block's, then its group's (the innermost first), then `design.align` (the slide's, the slide's layout record's, the deck's, the theme's), then the engine default: `start` for text and quotes; a metric is centered, or start-aligned beside other blocks. It is taken by a text, quote, metric or shape block, an overlay shape, a group (the default for the blocks inside it) and `design`; in a right-to-left deck `start` is the right edge. A shape block and an overlay shape center their text unless the shape itself sets `align`: a shape takes no group's or design's value. A list and bullets keep their bullets at the start edge: they ignore an inherited `align`, and `align` written on them is the error `opf/align-unsupported-payload` (so is `align` on a picture, chart, table or code block, which have no text of their own). A text run's `align` aligns its own paragraph (the text between two line breaks; the first run in it that sets one decides), so one shape can hold a centered quote over an attribution at the end edge. A run's `align` where it has no effect (a list entry, a title, a quote, a table cell) is the warning `opf/run-align-ignored`, and two different values in one paragraph `opf/run-align-conflict`. OPF 0.38 renamed `design.contentAlignment` to `design.align` (values unchanged); `opf fix` renames it. The PowerPoint export writes `algn` on the paragraphs; the import reads shape and overlay `align` from them, and a group's or a text, quote or metric block's `align` from the slide's stored OPF record. See [`examples/technical/text-align.opf.json`](../examples/technical/text-align.opf.json).

### Surfaces

A surface is the box a block, a group or a layout region is drawn on (OPF 0.38). Set it with `surface`. There are four kinds.

**`"card"`** is the standard box: a quiet fill from the color scheme, a hairline border, small corners and room inside. Use it for parallel things: features, options, team members, tiles. A slide can have any number. What a card looks like is set once with `design.card` (below); without it, the engine's card is drawn. The word is the object `{ "preset": "card" }`, and both draw one card by one rule: a group gets one card around it, in a deck with cards too (where every group is one card, except a row of two or more blocks side by side, whose blocks are a card each; a row that writes `surface: "card"` itself stays one card; a short first line of a card (at most three words, no period at its end, before a longer text or a list) is its small eyebrow label, unless it is written as runs or its group writes `mode`, `columns` or `weights`, and a slide that places its blocks in layout regions draws none); a lone block that fills little of its cell gets a card that hugs its text, grown and centered (the one block on a surface of any kind beside blocks on none too: `{ "fill": "light2" }` on a note beside a paragraph hugs it); a row of tiles keeps equal, full-height cards. A group on a card stacks its blocks unless it writes how to arrange them, and in a deck with cards the bare card on a block is the card the design draws.

**`"emphasis"`** is for the one point the slide is about. The engine draws a contrasting box in a color from the deck's scheme (a dark box on a light slide, an accent box on a dark one) and picks the text color on it: the first of the scheme's candidates whose text reaches 4.5:1 on the box (and whose box stands off the slide at 3:1) is taken, and where no candidate reaches that, the one with the most text contrast is, so 4.5:1 is a target the scheme usually meets, not a guarantee; `opf/text-contrast` reports text that falls short. A slide has one emphasis: a layout region takes it first, then the first block or group in reading order. Any other is drawn without it, and `validate` says so. You do not choose its colors; from `design.card` it takes only the corner (`radius`, else `adjust`) and the room (`padding`), so it matches the cards beside it. For an accent tile of your own, write a surface object. Without an emphasis, a short last text after longer blocks is drawn as a band at the foot of the body, and a very short one after a lone long text as a pill; any other `surface` opts a block out of that. See [Emphasis surface](dynamic-composition.md#emphasis-surface-lh-06).

**`"none"`** is no box here. In a deck that draws cards, the block has no card: `none` does not keep the design's card. The blocks of a group or region of `"none"` have none either, unless one sets a surface of its own. It also keeps the block out of the automatic foot band and pill.

**An object** is a box you describe, in the words of a shape block: `fill`, `stroke`, `shape`, `adjust`, `radius` (the corner of the rounded box in reference pixels, the same on every size; not with `adjust` or another `shape`), `opacity`, `shadow` (or `"none"`), `bar` (a colored bar along one edge: `edge` `start`, `end`, `top` or `bottom`, `width` in reference pixels, `color`; `start` is the right edge in a right-to-left deck), `padding` (the room inside, in reference pixels, a number or `{ top, bottom, start, end }`), a color `variant` (a scheme slot such as `"accent1"`, so the text and the contrast check follow the surface as they follow a slide variant), or a picture (`image`, `fit`, `focus`, `overlay`). It starts from nothing: `{ "stroke": { "color": "accent1" } }` draws only a border; its room and its corner are the card's (`design.card`'s padding and its radius, else its adjust, else the engine's). `"preset": "card"` starts it from the card, `design.card` included, so `{ "preset": "card", "fill": "accent1" }` is the deck's card in the accent color and `{ "preset": "card", "shadow": "none" }` the card without its shadow. With a `variant` and no `fill`, `preset: "card"` is filled with the variant's background, so `{ "preset": "card", "variant": "accent1" }` is the card in the accent color with text that reads on it; a `fill` you write wins. Text on a surface takes a color that reads on its fill, and `validate` measures it. A fill you write is drawn as written. A surface with no fill draws only its stroke or shadow.

A callout with a bar on its start edge is `{ "preset": "card", "bar": { "color": "accent1" } }`; `"design": { "surface": "card", "card": { "bar": { "edge": "top" } } }` gives every card one, and `"bar": "none"` on a card takes it off. The bar follows the rounded corners, and the padding is measured from it. Without a `color` it takes the slide's primary color, or the first accent that stands out from the card.

**`design.card`** says once, on a theme, the deck, a layout record or a slide, what a card looks like: the object's frame fields (`shape`, `adjust`, `radius`, `fill`, `stroke`, `opacity`, `shadow`, `bar`, `padding`, `variant`), without `preset` and without a picture. Each field is resolved on its own, nearest first: the slide's design, the slide's layout record's, the deck's, the theme's, then the engine's card; `padding` side by side; a `stroke`, `shadow` or `bar` object merges with a farther object field by field (`{ "width": 4 }` on a slide keeps the deck's border color), while `"none"`, a shadow preset name or a change of kind replaces it whole, and a nearer `fill` replaces a farther one whole. A `padding` written there is used as written on every card, a small one too; the type on the card shrinks to fit the room that is left. On a card whose `shape` is not a box (an ellipse), it is measured from the shape's text rectangle, so the content stays inside the outline. It styles every `"card"` (and the automatic card of `design.surface: "card"`) and every object with `preset: "card"`; an object without the preset and the emphasis surface take only its room and corner from it. It does not turn cards on: `design.surface` does. A fixed fill such as `"#FFFFFF"` is drawn as written on dark slides too, with text that reads on it; leave `fill` out (the card neutral follows the slide) or name a scheme role to follow the slide.

| To get | Write |
| --- | --- |
| Every body block of a slide or deck on a card | `"design": { "surface": "card" }` |
| What every card looks like | `"design": { "card": { "radius": 16, "stroke": { "color": "accent1", "width": 2 }, "shadow": "soft", "padding": 36 } }` |
| One card around a group | `"surface": "card"` on the group |
| The slide's takeaway on a strong box | `"surface": "emphasis"` |
| An accent tile | `"surface": { "variant": "accent1" }` |
| The card with one thing changed | `"surface": { "preset": "card", "shadow": "soft" }` |
| Text on a picture | `"surface": { "image": "asset:photo", "overlay": { "color": "dark1", "opacity": 0.55 } }` |
| No box on this block | `"surface": "none"` |

`design.surface` takes only `"card"` or `"none"`: it is the default for every body block, and there can be only one emphasis. See [Surfaces](dynamic-composition.md#surfaces-fr-14) and the example `examples/technical/surfaces.opf.json`.

```json
{
  "title": "Customer Feedback Summary",
  "blocks": [
    {
      "table": {
        "columns": ["Theme", "Mentions"],
        "rows": [
          ["Speed", 42],
          ["Ease of use", 31]
        ]
      }
    },
    {
      "quote": {
        "text": "The new workflow cut review time in half.",
        "attribution": "Operations Lead",
        "source": "Customer interview"
      }
    }
  ]
}
```

At slide root only, multiple content payload kinds are accepted as shorthand for the equivalent blocks form when there is no explicit `type` and no `blocks`:

```json
{
  "title": "Habitat & Territory",
  "text": "Jaguars are strongly associated with presence of water and dense cover.",
  "list": [
    "Primary habitats include dense rainforests, swamps, and seasonally flooded wetlands.",
    "Solitary animals that establish and defend large territories."
  ]
}
```

The same shorthand works for other content kinds:

```json
{
  "title": "Evidence Snapshot",
  "chart": {
    "type": "line",
    "data": {
      "columns": ["Quarter", "Sightings"],
      "rows": [
        ["Q1", 12],
        ["Q2", 18]
      ]
    }
  },
  "quote": {
    "text": "Jaguar conservation depends on connected habitat.",
    "attribution": "Field researcher"
  }
}
```

## Chart

Chart-specific fields are grouped under `chart`. Do not put loose chart data directly on a slide or region.

```json
{
  "title": "Revenue Trend",
  "chart": {
    "type": "line",
    "data": {
      "columns": ["Quarter", "Revenue", "Costs"],
      "rows": [
        ["Q1", 12, 8],
        ["Q2", 18, 11],
        ["Q3", 24, 15]
      ]
    }
  }
}
```

Inline chart data is tabular by default. Renderers convert `columns` and `rows` into series, axes, legends, and workbook data internally.

Give every chart an `alt`: one or two sentences that say what the data shows (the point and the key numbers), not "a chart" or "bar chart". The preview names the chart with it (`role="img"`, `aria-label`) and the PowerPoint export writes it as the chart frame's alternative text (`descr`), which `fromPptx` reads back. `"alt": ""` marks a chart decorative, as an empty image `alt` does; `validate` (`opf/chart-text-alternative`) still reports it as info so the choice is reviewed. Without `alt`, text beside the chart (a subtitle, text or table) satisfies the rule. See [chart options](chart-options.md#text-alternative).

Value cells are numbers. A string is read only in strict decimal syntax (`"12"`, `" -3.5 "`, `"1e6"`); anything else (`"12%"`, `"$5"`, `"(5)"`, `"1,234"`, `"Q1"`) is a gap in the preview and the export and a `chart-value-not-numeric` warning, never a guessed value. `null` and `""` are gaps without a warning. Core `chartNumber` is the one rule every engine uses (RR-54; before it the PPTX exporter stripped non-numeric characters, so `"12%"` exported as 12).

A column is a string or a `DataColumn` with a number format, which the data labels, the value axis and the exported workbook use:

```json
{
  "chart": {
    "type": "column",
    "data": {
      "columns": ["Quarter", { "name": "Revenue", "format": "$#,##0.0" }, { "name": "Margin", "format": "0%" }],
      "rows": [["Q1", 12.4, 0.31], ["Q2", 18.1, 0.34]],
      "datasource": { "src": "./data/revenue.csv" },
      "retrieved": "2026-10-05"
    },
    "mapping": { "category": "Quarter", "series": ["Revenue"] }
  }
}
```

Formats use the `NumberVariable.format` syntax (`#,##0`, `0.0%`, `$#,##0.00`, `#,##0 units`; a `%` multiplies by 100). `source` records provenance only; engines never read or refresh it. `mapping` picks the category, the X column of a scatter chart and the plotted series by column name; without it the first column is the category and every other column a series. Shared data lives in the top-level `datasets` map and a chart plots it with `"data": { "dataset": "revenue", "fields": ["Quarter", "Revenue"] }`. The full contract, with validation codes and the engine behavior, is [Chart and table data](chart-table-data.md).

Chart data is inline columns and rows or a dataset. A data source by file or asset (`"data": { "src": "asset:revenue-csv", "columns": [...] }`) is not part of the format: no engine loaded it, and the validator rejects it. Import the data inline (with a `source`) or into a dataset instead.

## Table

Table-specific fields are grouped under `table`. Do not put loose `columns` or `rows` directly on a slide or region.

```json
{
  "title": "Pipeline",
  "table": {
    "columns": ["Stage", "Count", "Value"],
    "rows": [
      ["Qualified", 42, "$1.2M"],
      ["Proposal", 18, "$840K"]
    ]
  }
}
```

A table may instead show a dataset: `"table": { "data": { "dataset": "revenue", "fields": ["Quarter", "Revenue"] } }` (no `rows` or `columns`); it takes its headers, rows and column formats from the dataset, and per-cell styles need an inline table. A column header may be a `DataColumn` (`{ "name": "Revenue", "format": "$#,##0.0" }`) and a styled header or body cell takes a `format`; a number cell displays formatted (the body cell's own format wins over the column's), and `layoutTable` measures the formatted text. See [Chart and table data](chart-table-data.md).

### Row height and column width

Since 0.38 a table can set its own sizes, in reference pixels (the unit of a cell's `padding`; the slide is 1280 wide):

```json
"table": { "rowHeight": 44, "columnWidth": 44, "rows": [ ["", "", ""], ["", "", ""], ["", "", ""] ] }
"table": { "rowHeight": 80, "columnWidth": [null, 160, 160], "columns": ["Plan", "Seats", "Price"], "rows": [["Team", 25, "$99"]] }
```

- `rowHeight` is the height of every row, the header row included. It replaces the default row (54 px). A row whose text and padding need more is taller, so no text is cut off; a cell's `style.padding` of 0 lets a row be as short as its text line.
- `columnWidth` is one number for every column, or a list with one entry per column, where `null` (or a missing entry at the end) leaves a column to be sized from its content. The automatic columns share the width the fixed ones leave.
- When every column has a width, the table is as wide as their total and sits at the start edge of its region (the right edge in a right-to-left deck); a total wider than the region is scaled down. Otherwise the table fills its region as before.
- Together they draw a grid of equal cells, such as a 10 by 10 grid of filled cells that shows 37 of 100. Give each cell a `style.fill`, and `style.borders` in the background color for the gaps.
- A lone table grows its type as the same table without `rowHeight` does. Type never grows so far that a row becomes taller than the set height.

Core's `layoutTable` applies both, so the preview and the PPTX export draw the same sizes. In PowerPoint they are the table's own columns and rows (`a:gridCol w`, `a:tr h`), and the two keys come back on import.

### Table styles, icons and gaps

OPF 0.40 draws a table in one of four looks, for one table (`table.style`) or for every table of a deck, a layout record, a slide or a theme (`design.table`):

| Style | What it draws |
| --- | --- |
| `"lines"` (the default) | A soft gray header and a thin line under every row. |
| `"banded"` | A header in the primary color, every other row shaded from the first, no lines. |
| `"grid"` | A soft gray header and a thin line around every cell. |
| `"plain"` | No fills, one darker line under the header. |

```json
{
  "design": { "table": "banded" },
  "slides": [
    {
      "title": "What each plan includes",
      "table": {
        "style": { "preset": "lines", "header": { "fill": "none" } },
        "highlight": { "columns": ["Pro"] },
        "columns": ["", "Free", "Pro"],
        "rows": [
          ["Slide editor", { "icon": "lucide:check", "alt": "Yes" }, { "icon": "lucide:check", "alt": "Yes" }],
          ["Live data", { "icon": "lucide:minus", "alt": "No" }, { "icon": "lucide:check", "alt": "Yes" }]
        ]
      }
    }
  ]
}
```

- **Colors of its own.** The object form starts from a `preset` and sets the `fill` (a color or `"none"`) and `color` of the `header` and the `body`. In a banded table the body's `fill` colors the shaded rows only. Each field resolves on its own: the table's `style`, then `design.table` of the slide, its layout record, the deck and the theme. A cell's own `style`, its color scale and a highlight win over the look.
- **A highlighted column.** `highlight.columns` names columns by their header text: the header cell takes the highlight color, the cells under it its tint. It works beside `rows`.
- **An icon in a cell.** `{ "icon": "lucide:check", "alt": "Yes" }` is a cell that is only an icon; `alt` says it in words and is required, because the icon is all the cell says. `{ "icon": "lucide:truck", "value": "Shipped" }` puts the icon before the text. An icon that means no (`minus`, `dash`, `x`, `cross`, `close`) is gray, any other takes the primary color where it reads on the cell; `{ "name", "color", "size" }` sets both. A column of icons is centered. An icon draws only when its icon set is registered (see [Icons](icons.md)).
- **Several lines with their own looks.** `{ "paragraphs": [{ "text": "Pro" }, { "text": "$99 a month", "fontSize": 12 }] }` takes the place of `value`: each entry is a line of its own with its own size (in points), color and `align`. In a header cell the first is bold and the others are regular.
- **Room between cells.** `"gap": 8` (reference pixels) makes each cell a tile with no lines; an empty first header cell stays blank, and the columns after the first are centered unless they hold numbers.

In PowerPoint every look but plain `lines` is a real table style of the file ("OPF Banded" and so on), so **Banded Rows** and **Header Row** on the Table Design tab work on it. The icons are shapes in one group with their table. PowerPoint has no room between cells, so a gap is a thick line in the color behind the table; over a picture that line shows, and the export says so. An unchanged table comes back on import as written. An edited cell takes its new text, and a table whose banding was switched off comes back without it.

### Highlighted rows

`table.highlight` names the body rows that carry the message by the text of their first cell, as `chart.highlight` names categories: `"highlight": { "rows": ["Southeast", "Southwest"] }`. The preview and the PPTX export draw those rows on an accent tint of the table surface (15% of the color scheme's `highlight` named color, the primary color unless the scheme names another, mixed less where the cell text would fall under 4.5:1, core `tableHighlightColor`); a cell with its own `style.fill` keeps it. The export writes the tint as each cell's fill, and import restores the list. A name no row has is the validation error `table-highlight-unknown-name`.

`table.colorScale` shades the number cells of the named columns by value between scheme colors (`"colorScale": { "columns": ["Q1", "Q2"], "min": 0, "max": 0.4 }`; three `colors` make a diverging scale, optionally with a `center`). Every engine draws the fills core computes and the PowerPoint export writes them as native cell fills; see [Shading cells by value](chart-table-data.md#shading-cells-by-value).

Without `highlight`, a table highlights the rows its slide names (layout harvest LH-113, core `tableSlideFocus`): the title and subtitle first, else what the slide's other texts, list entries, quotes and chart alts name together ("Engineering and support carry 70% of the new roles" names the Engineering and Support rows; "Prices rise 3%" names the rows whose cells show 3%). The rules are conservative: a range ("from Q1 to Q4"), a list that names a row in two or more entries, a paragraph over 140 characters that names more than one row, and sources that disagree name nothing, and the focus is never every row. An empty `rows` list turns it off, and so does a body cell with its own fill. [Chart options](chart-options.md) describes the same focus for charts.

Table body cells accept strings, numbers, booleans, or `null`. Since core 0.5.0, a cell or column header also accepts the same `TextRun[]` used by rich text:

```json
{
  "table": {
    "columns": [["Quarter ", {"text": "growth", "bold": true}], "Value"],
    "rows": [
      [["Up ", {"text": "12%", "color": "#008800"}], 12]
    ]
  }
}
```

Use the published Node 24 set (`node scripts/registry-plan.mjs`) and the [compatibility matrix](compatibility-matrix.md) for exact pins and evidence. Core measures run styles when checking overflow and keeps each row intact when paginating. The renderer traces rich cells for the editor's existing formatting, typing and undo controls; the exporter emits editable native text runs. PPTX 0.4.0 introduced import of supported native character styles, paragraph defaults, theme fonts/colors, external links and significant whitespace as rich runs. Unstyled body cells remain strings, and cached display text cannot recover original scalar types or live fields. Conditional table styles, merged geometry and cell fills/borders/alignment remain limited; native PowerPoint visual parity is not yet verified.

**Column alignment (LH-117).** A column aligns by how its cells read, not by their JSON type. When at least 75% of its body cells (one column wide, not empty; `TABLE_NUMERIC_SHARE`) read as numbers as they are shown, a number with an optional sign, currency, thousands separators, percent sign, scale or one-word unit (`"$42"`, `"+3%"`, `"14,500"`, `"$1.2M"`, `"50 GB"`, `"(1,200)"`, a JSON number in its format; core `numericText`), every cell of the column, its header too, aligns at the end edge. Every cell of any other column starts at the start edge, a JSON number among words included (`5` beside `"50 GB"` and `"Email"`). Dates, times, fractions and ranges (`"2026-11-02"`, `"10:30"`, `"24/7"`) read as text. A cell's own `style.align` wins, then its header's `style.align` (the column's alignment, for the body cells under it), then the design's `align`. Right to left, the end of a column of numbers is drawn at the physical right, as before. The preview and the PowerPoint export draw the same alignment (core `layoutTable`), and an unchanged export imports without writing it back.

**Table text size and bold.** Table text draws at the body size (about 19 pt, 25 reference pixels) and the whole table shrinks together toward `composition.minFontSize` when its rows do not fit, so a table next to bullets no longer reads smaller than they do. A run's own `fontSize` is drawn as written. `TableCellStyle` takes `bold` to make the whole cell bold (a header cell is bold unless its style says `"bold": false`, in the preview and in PowerPoint); a numeric cell can be bold and still use its number `format` (`{"value": 18.1, "style": {"bold": true}}`), and a cell written as runs in a numeric column keeps the column's alignment.

A table may carry an `alt` (FA-27), the same text alternative as `Chart.alt`: one or two sentences that say what the table shows (the point and the key numbers), not "a table". The preview names the table with it (a `role="group"` with `aria-label`; the cells stay readable) and the PowerPoint export writes it as the table frame's alternative text (`descr`), which `fromPptx` reads back. `"alt": ""` hides a purely decorative table, as an empty image `alt` does. Unlike a chart, a table needs no `alt`: a screen reader reads a native table cell by cell, so `validate` reports nothing when it is missing, and a table beside a chart still counts as that chart's text alternative. The `alt` is a summary read before the cells, which stay readable text (in PowerPoint too, where `descr` on a table frame does not hide its cells), so it is most useful for a large or dense table.

Core 0.6.0 adds `layoutTable` from `@openpresentation/opf/composition`. It measures scalar and rich cells, keeps short rows compact, and gives wrapped or multiline rows the height they need. When space is constrained it reduces spare row height before shrinking text, and reports overflow when the minimum fitting size cannot fit. Pass the same `scale`, font family, measurement provider and effective `minFontSizePx` to each consumer. For a table with a look, a gap, icons or highlighted columns also pass the composed item's `tableLook` as `look` and `tableHighlightColumns` as `highlightColumns`, and take each cell's fill from `tableCellFill`. The returned row boxes, cell text boxes and fits are shared by the coordinated SVG and PPTX implementations; rich table cells use uniform line advances to match native cell paragraph spacing. Native viewer fidelity remains a separate verification boundary.

## Captions

An `image`, `chart`, `table`, `video`, `embed`, `model` or `diagram` payload takes a `caption`: a string, `TextRun[]`, or `{ "text", "position": "below" | "above", "align": "start" | "center" | "end" }` (defaults `below`, `start`). It sits beside the payload field on a block, or on the slide root when the root holds exactly one of those payloads; anywhere else it is a `caption-unsupported-payload` error.

```json
{
  "title": "Pipeline",
  "blocks": [
    { "image": "asset:funnel", "caption": "Figure 1. Pipeline by stage, Q3" },
    { "table": { "columns": ["Stage", "Count"], "rows": [["Qualified", 42]] }, "caption": { "text": "Table 1. Counts", "position": "above", "align": "center" } }
  ]
}
```

Core composition reserves the caption band inside the block's region and shrinks the media by its height (`item.caption` carries the band, `item.box` is the media box); the preview and the PPTX export draw that band in the muted text color at the caption size (0.6 of the body size, never under the readable floor). Captioned blocks are the only ones whose geometry changes. See [footnotes, citations and captions](footnotes-citations-captions.md).

**Name and detail (LH-138).** A picture's caption that is one plain string with a colon and a space after one to six words and a detail after it ("Before: loose boxes, tape and paper") draws the words up to the first colon in bold and the detail in the regular weight, as Claude Design draws a pair of before and after pictures or a gallery of sites. A colon inside a word ("10:30", "https://") never splits, a caption written as `TextRun[]` stays as the author formatted it, and a chart, table, video or diagram caption is not split. The document is unchanged: core composes the caption as runs (`item.caption.text`), and the preview and the PowerPoint export draw them.

## Code

Code-specific fields are grouped under `code`. A string value is shorthand for `code.source`; use object form when syntax highlighting or a file label matters. In object form, `source` is required. `language` colors the code in the preview and the PowerPoint export (comments, strings, numbers, keywords, names and types, in colors from the deck theme); an unknown language stays plain and the text is never changed. See [dynamic composition](dynamic-composition.md#preview-polish-shared-by-preview-and-export-rr-07) for the supported languages.

```json
{
  "title": "Decision Rule",
  "code": {
    "source": "if risk > threshold:\n    escalate(owner)\nelse:\n    approve(change)",
    "language": "python",
    "filename": "decision.py"
  }
}
```

## Metric

Metric-specific fields are grouped under `metric`. A string or number value is shorthand for `metric.value`; numeric values stay numeric and are formatted by renderers at display time (LH-141: a numeric `value` of four integer digits or more prints with its thousands grouped by the deck language, "6,240" or "6.240" in German; LH-106: every numeric `value` and `delta` is in the language's own digits, "٩٩٩" and "١,٠٠٠" in `ar-SA`, or Latin ones with `ar-SA-u-nu-latn`; a string value is printed as written). Use object form when labels, descriptions, units, deltas, trends, or sentiment matter. `label` and `description` are a string or `TextRun[]`, so a word can be bold, a link or a citation; `unit` and `delta` are plain. A `trend` (`up`, `down`, `flat`) draws an arrow before the delta on its line ("↑ +7 pts"), or before the label without a delta, colored with the delta text, in the preview and the PowerPoint export (LH-53); the arrow always points the way the trend does, and its color follows `sentiment` (`positive` green, `negative` red, `neutral` the neutral text color). When `sentiment` is absent up is positive, down is negative and flat is neutral, so set it when the direction is not the verdict: a falling churn, cost or latency is `"trend": "down", "sentiment": "positive"`. Only the trend arrow and the delta text take the color, so `sentiment` has no visible effect on a metric without a `trend`. The trend word is not drawn in any language: it is the arrow's alternative text ("Trend: up") and stays in the source, which is where it is edited (see [dynamic composition](dynamic-composition.md#preview-polish-shared-by-preview-and-export-rr-07)).

The `metrics` v2 layout accepts metric blocks in its body region and flows them as a grid. For several metrics, use separate `{ "metric": ... }` entries in `blocks`; the content kind and payload key are `metric`. Choosing a layout does not reinterpret existing text as numeric data.

```json
{
  "title": "Operating Metric",
  "metric": {
    "value": "42%",
    "label": "Review cycle reduction",
    "description": "Median reduction across customer review workflows.",
    "delta": "+11 pts",
    "trend": "up"
  }
}
```

A falling value that is good news keeps its downward arrow and takes the green:

```json
{
  "title": "Churn",
  "metric": {
    "value": "3.1%",
    "label": "Monthly churn",
    "delta": "-0.6 pts",
    "trend": "down",
    "sentiment": "positive"
  }
}
```

### Gauges (OPF 0.37)

`metric.gauge` draws a metric's number against its range: how full it is, and which band it falls in. It is a way to draw a metric, not a chart type, so a gauge keeps the metric's label, change, trend, number format and data link (see [computed metrics](chart-table-data.md)), and its arc moves when the data does.

```json
{
  "title": "NPS is just above its target",
  "metric": {
    "label": "Net Promoter Score",
    "value": 41,
    "gauge": {
      "min": -100,
      "max": 100,
      "bands": [
        { "to": 0, "label": "Detractors lead", "color": "accent2" },
        { "to": 30 },
        { "to": 100, "label": "Strong", "color": "accent3" }
      ],
      "target": 40
    }
  }
}
```

- **The arc** is a half circle from `min` (the left end, default 0) through the top to `max` (the right end). Its track is the scheme's text mixed lightly into the surface. In a right-to-left deck it still runs from `min` at the left to `max` at the right, as a bar chart's value axis does.
- **Bands** are a chart's bands (`ChartBand`, at most six): each runs from the previous `to` (the first from `min`) to its own `to`, drawn sorted when written out of order (`chart-bands-order` warns). A band without a color is a neutral, darkest lowest; a band with a scheme color is a light tint of it.
- **The value** is an arc from `min` to the value over the track, thinner than it so the bands stay visible, in the primary color, or in the full color of the band it falls in when that band names one: a value in the red band reads red. `sentiment` and `better` color the change and its arrow, not the arc.
- **The target** is a tick across the arc in the text color.
- **The ends** print `min` and `max` under the arc's ends, written as the value is: with its number format (a percent format prints `0%` and `100%`), else by the metric's number rules.
- **The arc sets the text's size.** The value stands in the arc's bowl, centered on the arc's center line, at up to 0.42 of the arc's outer radius as its font size: the largest size at which its line keeps an eighth of the radius from the track and clears the end labels, so a long value shrinks there, down to the readability floor. The label, description, change and trend follow it by the metric's own proportions (never under the floor), centered below. The arc takes the largest size its region allows with that text, so a gauge alone on a slide draws a large arc with a large number, and gauges side by side each take their cell's width. Only a value that does not fit the bowl even at the floor stands under the arc and its end labels, at up to 0.3 of the radius.
- **A value outside the range** keeps printing its real number while its arc stops at the end, so a full arc does not read as "exactly `max`" (`metric-gauge-range` warns). A target outside the range is not drawn; a band end outside it is drawn to the end. A `max` not above `min` draws no gauge.
- **Only a number draws a gauge.** A string value (`"72%"`), or a computed value that is not a number, draws the metric without its gauge (`metric-gauge-value` warns). Write the number and a `format` instead: `{ "value": 0.72, "format": "0%" }`.
- **A region too small** for an arc 96 reference pixels wide with the text at the readability floor draws a plain metric, so dashboards of many small tiles stay readable; composition reports `metric-gauge-dropped`.
- **PowerPoint** draws the track, each band and the value as native block arcs on one center, the target as a line and the ends as text boxes, all editable. Import brings the gauge back while those parts are as exported; an edited arc imports as a shape beside the metric.

**Gauge styles (OPF 0.40).** `gauge.style` draws the same number another way. `arc` is the half circle above and the default.

| `style` | Draws |
| --- | --- |
| `ring` | A full circle that fills clockwise from the top, with the value in its middle and the label under it. It prints no ends. |
| `bar` | A bar with round ends under the value, `min` and `max` under it. With `bands` the bar is square and the value is narrower than the bands. |
| `icons` | A row or block of icons, filled up to the value. `gauge.icon` names the icon, such as `"lucide:user"`; without one they are circles. A whole-number range of up to 50 draws one icon for each unit, any other range ten icons of a tenth each. |

```json
{
  "title": "Seven in ten customers renew",
  "metric": { "value": 7, "label": "of 10 customers renew", "gauge": { "max": 10, "style": "icons", "icon": "lucide:user" } }
}
```

Bands, the target, the number rules and the fall-back to a plain metric are the arc's; icons draw no bands and no target. Metrics side by side whose gauges differ in height set their labels on one line. PowerPoint gets native shapes (a donut and block arcs, rounded rectangles, or one shape for each icon), and import reads the style back.

Use a gauge for one value against its range; for several values against their targets, use a bullet chart (a chart with `type: "bullet"`).

### Color and order (OPF 0.40)

`metric.color` colors the value, a unit on its line and the filled part of its gauge: a color name such as `positive`, `negative` or `text`, a theme color, or a hex color. It says something about this number; `sentiment` says whether its change is good. `metric.order: "label-first"` puts the label over the value, or over its gauge.

```json
{
  "title": "The year in three numbers",
  "blocks": [
    {
      "rule": "between",
      "composition": { "mode": "row" },
      "blocks": [
        { "metric": { "value": "$4.2M", "label": "Revenue", "order": "label-first" } },
        { "metric": { "value": "112%", "label": "Costs against plan", "order": "label-first", "color": "negative" } },
        { "metric": { "value": "38", "label": "New customers", "order": "label-first", "color": "text" } }
      ]
    }
  ]
}
```

A group's `rule: "between"` draws a thin line in each gap between its blocks: upright between blocks side by side, across between rows.

## Quote

Quote-specific fields are grouped under `quote`. A string value is shorthand for `quote.text`; use object form when attribution or citation matters. `text`, `attribution`, `role` and `source` are each a string or `TextRun[]` with inline formatting, such as an italic book title or a link in the source.

```json
{
  "title": "Customer Proof",
  "quote": {
    "text": "The new workflow made exceptions visible before they became escalations.",
    "attribution": "Priya Raman",
    "source": "Customer interview"
  }
}
```

A testimonial attributes the quote to a person with a title and a face. `role` is the person's title and organization, and `photo` is their headshot, an `Asset` (a source string or an object with `src` and `alt`):

```json
{
  "title": "Customer Proof",
  "quote": {
    "text": "The new workflow made exceptions visible before they became escalations.",
    "attribution": "Priya Raman",
    "role": "VP Operations, Acme",
    "photo": { "src": "asset:priya-raman", "alt": "Priya Raman" },
    "source": "Customer interview, March 2026"
  }
}
```

The footer under the quote is the attribution, then the role on its own line, then the source after ` - ` on the last line. Without a `role` it is the single line it always was (`attribution - source`). With a `photo`, the headshot is a circle at the start edge of the footer row (the left in a left-to-right deck, the right in a right-to-left one), three times the footer font size across, and the footer lines sit beside it, centered on it. The photo is cropped to fill the circle, and its size follows the footer's font size when the readability floor shrinks the footer. Without a `photo` nothing else changes. The preview draws it with the circular clip that an image block uses for shape `circle`, and PowerPoint export writes a native picture with the `ellipse` geometry and the alt text as its description; importing that file restores `role` and `photo`. A photo needs alt text (the `opf/missing-alt-text` rule of `validate` checks `quote.photo`); an SVG photo exports as its PNG raster.

**A quote card's mark (LH-78).** A quote beside other blocks on a card draws a decorative quotation mark at the start edge of the card's top (the left in a left-to-right deck, the right in a right-to-left one), in the primary color (the text color where the primary reads under 4.5:1 on the card), bold, up to 1.5 times the size of the quote's text. It is drawn in the card's own padding between the card's top edge and the text, at the largest step (1.5, 1.25, 1 times the text size) whose ink fills at most 70% of that padding, and a card with less padding than that draws none. Nothing moves and no size changes: the mark never takes room from the quote, so the quote keeps the size the size guard gave it. The mark stands for the quote's own opening quotation mark, so where it draws that opening mark is not drawn (in the drawing only: the document text is unchanged, the closing mark stays, and the body is fitted again without the mark at its size, never to more lines); in a language whose opening mark is low („ «, a corner bracket or a right-only mark) the same holds. The cards of one slide draw their marks together or not at all. The mark is the language's opening quotation mark (a low one is drawn as the high English mark), `QuoteLayout.mark` in core; the PowerPoint export writes it as one native text box tagged into the quote's group as decoration, records that the opening mark was hidden (`hiddenOpen` in the quote's manifest), and import consumes the mark and puts the opening mark back, so the authored text returns.

A testimonial with room draws the photo as a tall portrait beside the quote instead (LH-132, as Claude Design sets a customer story): when the quote is at least 640 px wide (a quote alone on its slide, not three side by side or a quote beside other blocks), the picture takes 26% of its width at the start edge, at most 0.7 as wide as tall and never taller than the quote, rounded as a card is and cropped around the upper third, and the quote's text sits beside it, 40 px away and centered against it. The body and the footer keep the size they have beside the avatar (the body may take another line in the empty height); where they would not, the picture takes a narrower share, down to 72 px, and then the quote keeps the avatar. `portrait: "side"` asks for the portrait whatever the width (its text then fits what is left), `portrait: "avatar"` keeps the circle. Both engines draw core's frame (`QuoteLayout.photo` with its `focus`): the preview clips the picture to the rounded outline, PowerPoint writes a `roundRect` picture cropped with `a:srcRect`. A photo with no attribution, role or source still draws, alone in the footer row. The Markdown dialect has no native form for `role` and `photo`: a quote that carries them is written as an `opf` block, which round trips exactly, and a plain `> — Name, Title` line stays an attribution.

**Marks, logo and order (OPF 0.40).** `quote.marks` says how the quotation marks are drawn: `inline` in the text (the default), `none`, or `large`, one big opening mark in the primary color over the text. `quote.logo` is the logo of the organization the person speaks for, an `Asset` drawn whole over the name. `quote.order: "credit-first"` puts the logo, name and role over the quote.

```json
{
  "quote": {
    "text": "We cut the time to build a board deck from two days to one hour.",
    "attribution": "Priya Raman",
    "role": "VP Operations, Acme",
    "logo": { "src": "asset:acme-logo", "alt": "Acme logo" },
    "order": "credit-first"
  }
}
```

Leave the marks out of `text` in every case. A quote whose `marks` is set does not take the card's own mark. PowerPoint gets the mark as a text box and the logo as a picture, and import reads all three keys back. In Markdown such a quote is written as an `opf` block.

## Timeline

Timeline-specific fields are grouped under `timeline`. An array value is shorthand for `timeline.events`; use object form when the timeline needs a name or description. Timeline events use `when`, `what`, `description` and `status`. `what` and `description`, and the timeline's own `description`, are a string or `TextRun[]`; `when` is plain. `status` is `done`, `current` or `planned` and marks progress: `done` is a filled marker with normal text, `current` ("we are here") is a ringed marker with a bold label, and `planned` is a hollow outlined marker with muted text. An event without a status draws as a plain filled marker. The connector is drawn in the primary color up to the current event (to the last done one when none is current), and a deck with a supported localized vocabulary adds a status word under each label when the timeline keeps its size with them. English uses Done, Current and Planned. Regional variants share their language vocabulary; Chinese scripts have distinct words. Unsupported generated translations keep the status markers and progress without inserting English, and authored event text stays intact. See [localized status words](dynamic-composition.md#localized-timeline-status-words). Schedule health (at risk, blocked) is not a status; say it in the event text. See [Dynamic composition](dynamic-composition.md#timeline-internals) for the exact drawing.

```json
{
  "title": "Rollout Plan",
  "timeline": {
    "name": "Regional Rollout",
    "description": "Major milestones for the rollout.",
    "events": [
      {
        "when": "Q1",
        "what": "Pilot",
        "description": "Launch with one operations team."
      },
      {
        "when": "Q2",
        "what": "Rollout",
        "description": "Expand to all regions."
      }
    ]
  }
}
```

A roadmap with progress states:

```json
{
  "title": "Product roadmap",
  "timeline": [
    { "when": "Q1", "what": "Discovery", "status": "done" },
    { "when": "Q2", "what": "Pilot", "status": "current" },
    { "when": "Q3", "what": "Rollout", "status": "planned" }
  ]
}
```

### Timeline styles, markers and phases

OPF 0.40: the object form also says how the timeline looks.

| Key | Values | What it draws |
| --- | --- | --- |
| `style` | `line` (default), `stems`, `gantt` | `stems` stands the labels on stems, in turn above and below the line. `gantt` draws one row and one bar per event. |
| `marker` | `dot` (default), `ring`, `badge` | The mark on the line. A `badge` holds the event's icon, or its number. An event with a `status` keeps the filled, ringed or hollow look of that status. |
| `bleed` | `true` | A horizontal line runs to the slide's edges, unless another block stands on that side. |
| `columns` | a list of names | The heads of the columns of a `gantt`, such as months. |

An event takes `phase` (neighbors with the same phase share one bar with its name), `color` (its marker, stem or bar, and its name), `icon` and, in a `gantt`, `start`: the column where its bar starts, counted from 1. `duration` is the bar's length in columns; without a `start` the bar begins where the one before it ends.

`style` can be left out where the content says it: a timeline with `columns`, or with a `start` on any event, is a `gantt`, and one with an `icon` on any event has badges. A `line` whose events have a `duration` is drawn as [one bar of periods](dynamic-composition.md#proportional-timeline-periods).

```json
{
  "title": "Who works on what, and when",
  "timeline": {
    "columns": ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
    "events": [
      { "what": "Research", "start": 1, "duration": 2, "phase": "Plan" },
      { "what": "Design", "start": 2, "duration": 3, "phase": "Plan" },
      { "what": "Build", "start": 3, "duration": 4, "phase": "Make", "color": "accent2" }
    ]
  }
}
```

`design.timeline` sets `style`, `marker` and `bleed` for the deck, a layout, a theme or one slide; a timeline's own keys win. The exporter writes the shapes as native, editable PowerPoint objects, and a bar moved or resized there comes back as a new `start` and `duration`, in quarters of a column. The example deck [`timeline-options.opf.json`](../examples/technical/timeline-options.opf.json) shows them all.

## Diagram

The [diagrams guide](diagrams.md) covers when to use one, the supported Mermaid families, styling, sizing and export in full; this section is the field reference.

A `diagram` is a diagram written as text: [Mermaid](https://mermaid.js.org) source (Mermaid 12.1 syntax) , a [Graphviz DOT](diagrams.md#graphviz-dot) graph or a [PlantUML](diagrams.md#plantuml) diagram, drawn by the engines in the deck's own fonts and colors. A string is shorthand for `{ "source": value }` (Mermaid); the object form takes `source`, `syntax` (`"mermaid"`, the default, `"dot"` or `"plantuml"`) and `alt`. It is a root payload or a block, and a region of a layout template that accepts `diagram` takes it. The first line of the source names the diagram type; the built-in families are flowchart, sequence, class, state, ER, gantt, pie, quadrant, mindmap, timeline, journey, xychart, sankey, gitGraph, C4, block, architecture, kanban, packet, radar, treemap, venn, ishikawa, requirement, railroad, wardley, cynefin, treeView, eventmodeling, usecase, swimlane, agentflow and info. ZenUML is not supported. The drawing is done by [pele](https://pele.run) (MIT, no runtime dependencies, synchronous and DOM-free), so the preview, the PDF and the PPTX export need no browser. A DOT graph is read by OPF itself and laid out in layers by pele; a `layout` other than `dot` (neato, fdp, circo, twopi, ...) is refused with a finding. A PlantUML diagram is read by OPF too and drawn as the Mermaid family of its kind (sequence, class, state, activity, use case, component, mind map, gantt); other kinds and the preprocessor are refused with a finding.

```json
{
  "title": "Reviews decide what ships",
  "diagram": {
    "source": "flowchart LR\n  A[Brief] --> B{Approved?}\n  B -->|yes| C[Build]\n  B -->|no| A",
    "alt": "A brief goes to review; approved work is built, rejected work returns to the brief."
  },
  "caption": "Figure 1. The review loop"
}
```

- **Engines.** Core lays the diagram out with the deck's measured fonts at the largest size that fits its block (never under the readability floor, else a `text-overflow` finding) and paints it in the slide's colors and fonts; see [sizing](diagrams.md#sizing) and [how the deck styles a diagram](diagrams.md#how-the-deck-styles-a-diagram).
- **`alt`.** The text alternative; without it engines derive one from the diagram type and its labels ([accessibility](diagrams.md#accessibility)). A diagram takes a `caption` like an image, chart, table or video.
- **Errors.** A source that cannot be parsed is a finding with its line and column, and draws a "Diagram unavailable" placeholder ([errors and limits](diagrams.md#errors-and-limits)).
- **PPTX and Markdown.** A native SVG picture over a PNG fallback that re-imports as the diagram ([exports](diagrams.md#exports)); a ```` ```mermaid ````, ```` ```dot ```` or ```` ```plantuml ```` fence in [Markdown](markdown.md).

Choose the payload by what the content is: `chart` for numbers plotted on axes, `timeline` for dated or ordered events with a status, `diagram` for structure and flow (steps, systems, relationships, states, hierarchies) that Mermaid can draw. A Mermaid `pie` or `timeline` diagram is a quick picture; a `chart` or `timeline` payload keeps the data editable and gets the engines' chart and timeline design.

## Cells

On a slide without a layout, a block of the slide's `blocks` names a cell of a 3×3 grid with `region`: rows (`top`, `middle`, `bottom`) and columns (`start`, `center`, `end`). On a slide with a layout, `region` names one of the layout's regions instead ([layout templates](layout-templates.md)); a cell word names none of them (`opf/region-unknown`), and layout region names are never cell words. The columns follow the deck's direction: `start` is the left column in a left-to-right deck and the right column in a right-to-left deck (see [Right-to-left decks](dynamic-composition.md#right-to-left-decks)).

```
                  start                center                  end
         +--------------------+--------------------+--------------------+
   top   |  top:start         |  top:center        |  top:end           |
         +--------------------+--------------------+--------------------+
  middle |  middle:start      |  middle:center     |  middle:end        |
         +--------------------+--------------------+--------------------+
  bottom |  bottom:start      |  bottom:center     |  bottom:end        |
         +--------------------+--------------------+--------------------+
```

- A bare column (`start`) spans all three rows; a bare row (`top`) spans all three columns.
- `+` spans adjacent rows or columns: `center+end`, `top+middle`.
- `row:column` combines the two: `top:start`, `middle+bottom:center+end`.
- A slide places every block in a cell or none: when one block names a cell, every block of the slide's `blocks` names one.
- Blocks that name the same cell stack in it in source order, as a group's blocks would. Two different cells on one slide must not overlap.
- Only a root block names a cell (`slides.N.blocks.I`). A picture placed on a slide edge (`placement`) names the cell along that edge whose side its band takes (`start` for the start edge, `top` for the top, ...): the band is drawn at the edge and the other cells compose beside it ([placement](image-treatments.md#placement)).
- A row or column in which no block begins or ends, with a block wholly on each side of it, takes no space (OPF 0.35.1): `top:start` and `bottom:end` split the body into two rows, `start` and `end` into two columns, `top:start`, `top:end`, `bottom:start` and `bottom:end` into quarters, with no empty band between them. A block that runs through such a row (`start` beside `top:end` and `bottom:end`) still spans the full height. An unnamed row or column at the edge keeps its third, so a lone `bottom:end` block still sits in the bottom end of the body, and so does a row with nothing wholly on one side of it (`start` beside `top:center+end` alone). When the middle row gives its space away this way, a bottom-row block with no top-row block above it (a diagonal, a corner) sits at the foot of its cell, so it stays at the bottom of the body; one under a top-row block keeps the top of its cell and follows that block.
- When the slide names two or more cells and every row they name is full (its cells cover every column that takes space), the rows no cell names give their space away too: a row of blocks alone (`top:start`, `top:center`, `top:end`, or `top:start` and `top:end` around an empty center) takes the whole body, its blocks in the middle of their cells, and full `middle` and `bottom` rows share the body. A lone block keeps its edge (a `bottom:end` note, a `top:start` label, a `top` band), and so does a row that is not full (`top:start` and `top:center` beside an empty end column). A slide drawn over a background picture keeps its rows, since its cells may sit on panels the picture draws.
- On a slide whose cells all run the body's full height (`start` beside `center+end`), a block sits in the middle of its cell: a text, list, quote, metric, table or chart shorter than the column takes the height it needs there, instead of the top of the column over an empty foot. Beside cells of their own rows a full-height block keeps the top of its column, so the slide reads in the order its cells are composed. A slide that draws cards keeps every card filling its cell.
- A deck written for OPF 0.34 named the cells another way: `opf fix deck.opf.json -i` moves its content into blocks with `region` ([updating to 0.35](migrations/0.35.md)).

Spans compose into common slide shapes:

```
  "start" + "center+end"              "top" + "middle+bottom"
  (sidebar + main)                    (headline band + body)
  +----------+------------------+     +-------------------------------+
  |          |                  |     |              top              |
  |          |                  |     +-------------------------------+
  |  start   |   center+end     |     |                               |
  |          |                  |     |         middle+bottom         |
  |          |                  |     |                               |
  +----------+------------------+     +-------------------------------+

  "top" + "middle+bottom:start" + "middle+bottom:center+end"
  (headline band, then sidebar + main)
  +---------------------------------------------+
  |                     top                     |
  +---------------+-----------------------------+
  |               |                             |
  | middle+bottom | middle+bottom:center+end    |
  | :start        |                             |
  |               |                             |
  +---------------+-----------------------------+
```

Any block takes a cell, a group too (its own `blocks` and `composition` arrange it inside the cell) — here, the sidebar-plus-main shape:

```json
{
  "title": "Operating Snapshot",
  "blocks": [
    {
      "region": "start",
      "table": {
        "columns": ["Metric", "Value"],
        "rows": [
          ["Revenue", "$4.2M"],
          ["Gross margin", "68%"]
        ]
      }
    },
    {
      "region": "center+end",
      "chart": {
        "type": "line",
        "data": {
          "columns": ["Month", "Revenue"],
          "rows": [
            ["Jan", 3.4],
            ["Feb", 3.8],
            ["Mar", 4.2]
          ]
        }
      }
    }
  ]
}
```

## Accessibility of the preview

The SVG preview and the PowerPoint export agree on what a reader can reach. The slide root is a labeled container (`role="group"`, `aria-roledescription="slide"`, `aria-label` set to the slide title), never an image: an image makes everything inside it presentational, so a screen reader would hear only the title. Text stays reachable, in the order it is drawn: tag, title and subtitle, the content in layout order, footnotes, then header and footer. That covers body text, list entries, quotes, metric values and labels, table cells, timeline entries, captions and furniture text.

A picture with `alt` is an image with that name. Purely decorative drawing is hidden (`aria-hidden`): the background and its overlay, card frames, table cell fills and borders, dividers, timeline markers, watermarks, list bullets, a picture or chart whose `alt` is `""`, and a header or footer picture without `alt` (a logo repeated on every slide). A chart with `alt` is an image with that name, and its drawn marks are not announced separately. The deck element, the player and `renderDeckHtml` in `@openpresentation/opf-render` put the one slide container (region or figure) around the drawing, so a slide is announced once.

Testing status (opf-render#170): this contract is the DOM and ARIA structure. It is checked with axe-core, the browser's accessibility tree and focus-order assertions, and it is **not tested with assistive technology**: no screen reader (NVDA, JAWS, VoiceOver, TalkBack) has been run against the preview, the deck element or the player (owner decision 2026-10-10). Forced colors are verified with Chromium's emulation only, not the Windows contrast theme (evidence).
