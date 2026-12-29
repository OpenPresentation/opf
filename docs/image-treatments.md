# Images: backgrounds, image blocks and treatments

OPF 0.15 has two places for a picture, with one fit vocabulary:

- A **background** is the slide's canvas fill. A picture background fills the whole slide behind everything and never moves content.
- An **image block** holds every content picture. It carries fit, focus, the treatment vocabulary below, and an optional placement that bleeds it to one slide edge.

opf-render draws both as SVG and opf-pptx exports them as native PowerPoint DrawingML, from the same core geometry. This page also maps each of the 15 [pptx.gallery image treatments](https://www.pptx.gallery/image-treatments) to OPF, with its support status and the reason. The reference deck [`fixtures/image-treatments.opf.json`](fixtures/image-treatments.opf.json) has one slide per gallery treatment. Core's `test/image-blocks.test.mjs` checks it against core 0.14's frozen picture geometry, and `pnpm test:image-treatments` checks it across core, SVG and PPTX.

## Editable labels on an image

An image payload accepts `callouts`, plain text panels over its visible frame. This is supported on a root `image` or a block's `image` object, not on logos, videos, reusable asset records or backgrounds. For example:

```json
{
  "slides": [{
    "image": {
      "src": "./images/pump.png",
      "alt": "Pump housing with the inlet at the left.",
      "callouts": [{"text": "Inlet", "x": -0.08, "y": 0.1, "width": 0.4, "height": 0.25}]
    }
  }]
}
```

Coordinates are fractions of the displayed image frame, from its physical top-left, including in RTL. `x` and `y` are finite signed origins and may be negative or greater than 1; `width` and `height` are greater than 0 and at most 1. All four and a plain string `text` are required. Empty text is retained. Nonfinite origins, nonpositive or oversized dimensions, unknown fields and rich text are invalid. A panel may intentionally straddle or sit outside the image frame: it keeps its authored position without clipping to the image, shrinking or moving content. The fixed slide viewport crops any off-slide portion. Crossing an image or slide edge alone is not text overflow; unrepresentable derived coordinates are refused.

The frame follows `cover`, focus, aspect ratio and placement. With `contain` and known source dimensions it is the visible contained picture, excluding letterbox padding. When composition cannot read the source dimensions, it uses the available composed frame; resolve external/local assets to embedded bytes before composition to anchor inside the contained pixels. Labels refer to the visible frame, not original source pixels: changing a crop changes the pixels under them. A mask, pixel recolor, opacity or overlay affects the picture beneath the labels. Callout panels and text are above those effects, including outside a nonrectangular mask. An unavailable image keeps its labels over the placeholder.

Panels use the theme background and text colors. Text starts at the body's role size (or a larger inherited minimum), grows up to twice that size within the authored maximum, and centers in its panel. It never shrinks below that role; a small panel reports overflow. The text measure is capped at 32 em, about 70 ordinary Latin characters, and text is not clipped to its panel or image mask. Slide canvas bounds still apply to the visible output. Enlarge the panel or shorten the label when it overflows.

SVG keeps real text. PPTX writes native panel rectangles and editable measured line boxes: editing a line does not reflow into the next line. An unchanged picture owner and panel geometry import with fractional coordinates and **current** native text, including cleared lines. Missing or changed panel/picture geometry falls back to ordinary current native content with a finding rather than resurrecting old labels. Text edits and measured size/position changes report reflow; other native styling is not reconstructed. With unavailable pixels, labels import as ordinary text because there is no trustworthy picture owner. Markdown preserves callouts losslessly in an embedded block; promoting an image to a background/watermark reports the dropped callouts.

Runnable deck: [image callouts](../examples/technical/image-callouts.opf.json).

## Backgrounds

```json
{
  "design": {
    "background": {
      "image": {
        "src": "./images/harbour.jpg",
        "alt": "Container ships at dawn",
        "fit": "cover",
        "focus": { "x": 0.5, "y": 0.7 },
        "overlay": { "color": "dark1", "opacity": 0.4 }
      }
    }
  }
}
```

The effective background is the slide's `design.background`, then the deck's, then the theme's. A picture background is `{ image: ... }`: the source alone, or an object with `src` and the settings of the picture. `appearance` and `textPlacement` say how the slide stands on it and are written beside `image`.

| Property | Meaning |
|---|---|
| `src` | The picture: `asset:<id>`, a library's picture (`opf-backgrounds:dune`, see [Pictures](pictures.md)), an HTTPS URL, a data URI or a file path. |
| `alt` | Alternative text. With `alt` the picture is meaningful, and PPTX export draws it as a full-slide picture at the back that carries the text. Without `alt` it is decorative and exports as the native slide background. A referenced asset's alt text does not count. In the preview a picture with `alt` is an image with that name, and one with `alt: ""` is hidden from assistive technology. |
| `fit` | `cover` (the default) fills the slide and crops around `focus`. `contain` shows the whole picture over the color scheme's default background. `stretch` scales it to the slide. `tile` repeats it at its own size from the top-left corner. |
| `focus` | `{ x, y }` in 0 to 1: the point of the picture that a `cover` crop keeps in view. The default is the center. |
| `opacity` | Picture opacity. The overlay keeps its own. |
| `recolor` | `"grayscale"`, or `{ dark, light }` for duotone, as on an image block. Recolor and opacity apply to the picture's pixels; the overlay is drawn above them. |
| `overlay` | A scrim over the whole picture, or a band along one edge (`edge`, `size`; see [Overlay](#overlay)). Without one, core draws an [automatic scrim](#automatic-scrim) behind text on the picture; `"none"` turns it off. |
| `appearance` | `dark` or `light` (`tone` through 0.36): the variant the slide takes (`dark1` or `light1`) so text and lines read on the picture. Absent: the appearance the recolor, opacity and overlay imply, else the deck's variant, else light. |
| `textPlacement` | Where a cover's or section's heading group goes on the picture: `top-start`, `top-center`, `middle-start`, `middle-center`, `bottom-start`, `bottom-center` or `panel` (see [Text on a picture](#text-on-a-picture)). Absent: core picks it when the host measured the picture. |

A picture or gradient background can carry `appearance: "dark"` or `"light"` (from core 0.23.0). The appearance picks the color map (`dark1` or `light1`, see `design.variant` in [design resolution](design-resolution.md#color-variants)) so the slide's text, borders and chart furniture are chosen to read on the picture. Without one a gradient takes the appearance its stops imply, by the same rule as below, and (from core 0.34.0) the picture takes the appearance its recolor, opacity and overlay imply: the colors the picture can show are the ramp of a duotone (else any gray), through its opacity and under an overlay of the author's (a band adds its colors beside the uncovered ones), and the picture is `dark` when the light text of `dark1` reads at least 1.2 times better than the dark text of `light1` over the worst of those colors, `light` the other way round. A duotone in dark colors or a dark overlay strong enough makes the picture dark, so the text turns light. A photograph with nothing over it implies no tone (either text reads through the [automatic scrim](#automatic-scrim)): it takes the deck's variant, else counts as light, as before. Core reads no pixels for this choice, so validate, the preview and the PPTX export always agree on it; an explicit `tone` always wins.

The string shorthand `"asset:hero"` (or any picture source: an `asset:` reference, a library's picture, an HTTPS URL, a data URI or a file path such as `photos/harbour.jpg`) is a cover picture background. Theme slots (`light1`) and hex colors keep their meaning, and any other string is invalid. An asset or a library's picture with a `drawing` is drawn in the deck's colors ([Drawings in the deck's colors](pictures.md#drawings-in-the-decks-colors)); `backgroundImage.drawing` then holds the version for this slide and its colors.

`composeSlide` reports the picture as `SlideComposition.backgroundImage`: the canvas `box`, `fit`, `focus`, `opacity`, `recolor`, the overlay box, the [automatic scrim](#automatic-scrim) (`scrim`), and the fit placement when core can read the picture's proportions. The headings and the body compose exactly as on a slide without the background. A slide with only a title over a picture background is a cover, and its title centers like any cover's.

## Image blocks

```json
{ "image": { "src": "asset:hero", "alt": "Harbour", "shape": "roundedRectangle", "fit": "cover", "focus": { "x": 0.3, "y": 0.5 }, "stroke": { "color": "accent5", "width": 1 } } }
```

`Slide.image` is shorthand for one image block, with the effective `design.image.fit`. Every setting of a picture is written inside `image`, on the slide as in a block; only `placement` and `portrait` need a block in `blocks`. `size` and `hidden` are the block's, beside `image`. Every property below is optional.

| Property | Meaning | Native PPTX | SVG preview |
|---|---|---|---|
| `fit` | `cover` fills the frame and crops around `focus`. `contain` shows the whole picture. `stretch` scales it to the frame. `auto` (LH-104) covers when the crop keeps at least 85% of the picture's width or height (at most 7.5% off each edge; the proportions read from the file with its EXIF orientation applied, against the frame) and contains otherwise; an SVG, or a picture whose size nothing read, is always contained. Core reads an embedded picture itself; a file's or a web address's size comes from the host ([picture sizes](#picture-sizes)). In an automatic picture track (LH-80), a frame the engine chose to crop into, `auto` covers. Core decides it, so both engines draw the same fit, and `ComposedItem.image.fit` is the fit it took, with `autoFit: true`. Default: the effective `design.image.fit` (the slide's, the deck's, then the layout's), else `cover` in a layout and `contain` on a slide with no layout. A contained picture has a frame of its own proportions at the region's anchor (top by default). | `a:srcRect`: positive insets crop, negative insets pad | the shared placement (`fitImage`) |
| `focus` | `{ x, y }`: the point a `cover` crop keeps in view. | `a:srcRect` | the same placement |
| `aspectRatio` | The largest frame with this width/height ratio (`ellipse` uses 1). It is centered across its region. Beside other blocks it sits at the region's anchor (top by default), level with the text next to it; a picture alone on its slide is centered. | frame geometry | frame geometry |
| `shape` | Any of the 187 DrawingML presets ([shapes](shapes.md#presets)): `rectangle` (the default), `roundedRectangle`, `ellipse`, `hexagon`, `chevron`, `star5` and the rest: its name, or `{ name, adjust }` to set its adjust values. | `a:prstGeom` with the block's adjust values | `clipPath` with core's evaluated outline of the same preset (SH-01) |
| `shape.adjust` | The preset's adjust values ([shapes](shapes.md#adjust-values)): a rounded frame is `{ "name": "roundedRectangle", "adjust": { "adj": 0.05 } }`, the corner a share of the shorter side (default 0.16667). | `a:avLst` | the evaluated outline |
| `stroke` | The line along the outline, renamed from `border` in 0.33: `{ color, width }` plus every stroke property of a shape ([stroke](shapes.md#stroke)): dash, cap, join, compound, alignment. Width in reference pixels (default 2); without a color the slide's neutral line. A picture's line is centered with a miter join unless it says otherwise. | `a:ln` | `stroke` on the same outline |
| `opacity` | Opacity of the picture's pixels only. | `a:alphaModFix` | `opacity` on the image only |
| `recolor` | `"grayscale"`, or `{ dark, light }` for duotone. Luminance uses Rec. 601 weights on sRGB. | `a:grayscl` / `a:duotone` | `feColorMatrix` in sRGB |
| `overlay` | A scrim in the frame's shape, or an edge band on a rectangle frame. | one `p:sp` directly above the picture | `path` with `fill-opacity` |
| `placement` | `{ edge, size, inset }`: bleed the block to one slide edge (see below). | frame geometry | frame geometry |
| `size` | The block's size in its cell (FR-21): `width` and `height` as fractions of the cell (above 0, at most 1), or `widthPx` and `heightPx` in reference pixels (at most 1280), one of the two for each side. The frame is drawn at that size where the block's `anchor`, else its container's `composition.anchor`, else its region's `anchor` (each direction by itself) puts it; with none, up and down where a block without a size would sit (the top, or the middle of a row that centers its short text; alone on a slide without a layout, the middle of the body), and side to side at the start edge of start-aligned text it is stacked with in one column (in a layout region too), else centered across the cell. The rest of the cell stays empty. In a row or a grid a column of blocks with a width in pixels (`widthPx`, or a height with known proportions) is only as wide as they are drawn, or as their captions need at their size, and the other columns share the rest; a `width` fraction, `weights`, a layout record's regions and named grid cells narrow nothing. A side it leaves out follows the picture's known proportions (`aspectRatio`, a round picture's, or a contained picture's own), else the cell's; both sides are the frame unless `aspectRatio` is set (see [Sizing a block](shapes.md#sizing-a-block)). A sized picture is not a team portrait and takes no automatic picture track. Not with `placement`, whose band is the frame, or `portrait`, whose card sizes it. | frame geometry | frame geometry |
| `portrait` | A person's picture in a team (LH-132): `top` across the top of the card, `side` beside the text, `avatar` the small picture over the name. See [Team portraits](#team-portraits). | frame geometry | frame geometry |

`design.image.radius` (OPF 0.40, on a deck, slide, theme or layout) rounds the corners of every picture block that names no `shape`, in reference pixels, as `design.card.radius` does for cards: `{"design": {"image": {"radius": 16}}}`. A corner on the slide's edge stays square, and so does an SVG shown whole. `"shape": "rectangle"` on a picture keeps that one square.

Colors accept the usual `ColorRef` forms: hex, scheme slot or role, `var:<id>`, or a lighter or darker color (`{ "color": "accent1", "lighten": 0.4 }`, [shapes](shapes.md#lighter-and-darker-colors)). Eight-digit hex alpha is kept as native `a:alpha` and SVG opacity. Alt text comes from the image's asset.

`composeSlide` reports every image item's picture as `ComposedItem.image`: the `region` (the cell, or the placement band), the frame `box`, `fit`, `focus`, the `shape` with its DrawingML preset and SVG outline, `stroke`, `opacity`, `recolor`, `overlay` and `placement`. Both engines draw exactly that. The paint order is the same in both: the picture with its recolor and opacity, clipped to the shape, then the line, then the overlay.

### Shadow

`image.shadow` (OPF 0.40) is the picture's shadow, along the outline of its mask, in the words of a shape's [`shadow`](shapes.md#effects): `soft`, `hard`, `perspective`, or its own values. It belongs to the image object, beside `src`, so a picture in `shapes` takes it too.

```json
{ "image": { "src": "asset:hero", "alt": "Harbour", "shadow": "soft", "shape": "roundedRectangle" } }
{ "image": { "src": "asset:hero", "alt": "Harbour", "shadow": { "blur": 32, "distance": 13, "opacity": 0.45 } } }
```

It is a native `a:outerShdw` on the picture, and any picture shadow PowerPoint wrote imports as `image.shadow`. The preview's blur approximates PowerPoint's, as a shape's shadow does. A background, a card's or panel's picture and a picture in a list diagram take no shadow (`opf/schema`).

### Team portraits

A person is a group of a picture followed by a name: a list of one entry whose `description` holds the role and a line (`"Chief executive\nFounded the company in 2016."`), or a short text. A slide whose body is only people is a team, and core draws each person as one card with a portrait (LH-132):

- **2 to 4 people** in one row, each picture across the top of its card at the card's inner width (Claude Design's leadership slide). A card too wide for that (two people) draws the picture beside the text where that reads well (below).
- **5 or 6 people** in a grid (3 + 2, 3 + 3, the short row at the same card width), each picture beside the text at 40% of the card's inner width (35% or 30% where the wider column sets the text larger), on the logical start side (the right in a right-to-left deck). LH-187: each card takes its whole cell, so the rows fill the body; the picture and the text sit in the middle of the card, and the portrait grows with it up to `PORTRAIT_SIDE_FILL` (0.6) tall for its width.
- **Beside the text** only where the column keeps every name on one line (bold, at 1.25 times the list size, as a one-entry described list draws it) and holds at least 20 characters a line of the role and line, measured at their size. Otherwise a top portrait is tried (down to 4:3), and failing that the slide keeps its arrangement without portraits exactly: the avatars on the card tops.
- **More people**, or a card too narrow for a portrait (under 160 px across the top, a picture under 72 px or a text column under 150 px beside it), keep the avatar: the picture over the name, as before.

The text comes first: the team's names, roles and lines take the largest size of the type scale at which the tallest of them fits under a square portrait (down to 21 px, then under a 4:3 one) or in the card's height beside it, and the portrait takes the room left, at most 4:5 across the top or 0.7 beside the text, never flatter than 4:3 (then the avatar). Every card reserves the team's tallest text, so the cards are equal and the portraits align; each card holds its portrait and text and sits in the middle of its cell. The automatic choice is a guarded rule (`portraits`): a slide keeps it only when no name, role or line is smaller than with the avatars, no picture covers less area than the picture the slide draws without the rule, and every person of the team has a portrait. Otherwise the slide is composed again with the rule off, so it is exactly the slide without it.

The picture keeps its `fit` and `focus`; without them it covers its frame around the upper third (`{x: 0.5, y: 0.3}`, where a face is), so it never distorts. An `ellipse` (or unshaped) picture is drawn in a frame rounded as a card is (8 px); another `shape` is kept. The engines draw core's frame: the preview clips the picture to it, PowerPoint writes a native picture with `a:srcRect` and the `roundRect` preset, so a raster portrait is not re-encoded.

`portrait` on a person's picture overrides the choice: `top`, `side` or `avatar`. An authored `avatar` (from core 0.34.0) is the small circle over the name. The team's text grows as a card row's does: from a list's display size (37 px) down the type scale, the largest size at which each card (circle, gap and text) fills at most 60% of its cell, else the largest that fits, never under the size it starts at. The circle scales with the name: twice the name's line height (`TEAM_AVATAR.lineRatio`), at least 56 px and at most half the card's width. Up to four people share one row, more a grid, and each card sits in the middle of its cell. The first person's value in reading order applies to the whole team, so the cards stay equal; an authored `top` that does not fit gives way to `side`, and either gives way to the avatar where the card has no room. A quote's `portrait` does the same for its `photo` ([content payloads](content-payloads.md#quote)).

### Placement

`placement: { edge: "start" | "end" | "top" | "bottom", size: 0.1–0.9 (default 0.5), inset: 0 }` gives the image a band along that edge of the slide, edge to edge, and the headings and other content compose in the rest of the slide at the normal padding. `size` is the band's share of the slide width (start, end) or height (top, bottom). `inset` leaves room around the frame inside the band, like a card's: reference pixels (0 to 200) for every side, or one for each side as `padding` takes them. The slide padding is 57.6. Header and footer bands keep their full-width placement.

- Only a top-level block (`slides.N.blocks.I`) can be placed, and each slide edge takes at most one placed image. A placed block inside a group, or a second block on the same edge, is an `opf/image-placement-invalid` error.
- On a slide whose blocks name cells of its grid (`region` on a slide without a layout), a placed picture names the cell its band takes the side of (E9): a cell along its edge that runs the edge's whole length and leaves a column or row for the others (`start` or `start+center` for the start edge, `end` or `center+end` for the end edge, `top` or `top+middle` for the top, `middle+bottom` or `bottom` for the bottom). The band is drawn as on any slide, the headings and the other cells compose in the free area beside it, and the band's columns (or rows) give their space away, so `{ "region": "start", "image":{ "src": , "placement": { "edge": "start", "size": 0.4 } } ... }` beside `{ "region": "center+end", "list": [...] }` sets the list across the rest of the slide. A cell that does not lie along the edge (`end` on the start edge), runs along only part of it (`top:start`) or covers the whole grid conflicts with the band and is an `opf/image-placement-invalid` error that names both.
- Bands are taken in block order. Each spans the free area left by the earlier ones.
- A rounded frame (`shape: "roundedRectangle"`) that reaches the slide's edge, a band without `inset` or a picture in a bled cell, is square on every edge it touches and keeps its rounded corners inside the slide (E7). A band edge to edge has every corner on an edge of the slide, so it is drawn square (`rectangle`). A frame that touches fewer edges, a picture in a bled layout region under the title for instance, keeps the corners off them: core reports `round2SameRect` (`roundedSameSide`) when the top or the bottom pair is left, otherwise `custom` with the outline in `path`, which PowerPoint gets as `a:custGeom`. An `inset` on every side keeps every corner.
- Placement belongs to a top-level image block. Current v2 layout records do not have image-placeholder placement; write a block in `blocks` to place a picture rather than using the root `Slide.image` shorthand.
- A slide whose only body is placed images is composed like a cover: its headings center in the free area beside the image.
- `start` and `end` follow the deck's direction: `start` is the left edge in a left-to-right deck and the right edge in a right-to-left deck. Edge overlays follow the same rule.

Placement is the only mechanism that moves content aside. A background never does.

## Overlay

`{ color, opacity, edge?, size? }` is shared by backgrounds and image blocks. Without `edge` it covers the whole frame in the frame's shape. With `edge` (`top`, `bottom`, `start` or `end`) it covers a band of `size` (default 0.3) of the frame along that edge, for example a caption strip. An edge overlay on a non-rectangle image frame reports `unsupported-image-treatment` at `...overlay.edge`, and neither engine draws it. That diagnostic never fails strict layout. Text over a picture background is certified readable (`opf/text-on-image`) through a full-frame overlay strong enough for every possible pixel, or core's [automatic scrim](#automatic-scrim) when there is no overlay; an edge band does not count.

An unchanged export imports back as the same OPF: the background and the image blocks with their treatments, plus a data URI of each embedded picture. The `OPF_IMAGE_V1` and `OPF_IMAGE_OVERLAY_V1` shape tags record the native geometry of an image block. A picture that was moved, re-cropped or recolored stays an ordinary image and reports its provenance diagnostic. An edited overlay drops only the overlay.

## Automatic scrim

Text over a photograph reads only as well as the photograph allows (LH-02). When text sits on a picture background and the background has no `overlay` key, core adds a scrim behind the text in the slide's background color (`bg1` of the slide's variant, the color the text was chosen for: dark under light text, light under dark text). `SlideComposition.backgroundImage.scrim` reports it, and both engines draw it directly above the picture, beneath furniture and content: the preview as a rectangle with an SVG linear gradient, the PPTX export as one native rectangle with a gradient fill (`a:gradFill` of `bg1` with `a:alpha` stops), or a plain alpha fill for a band of one opacity. It is never baked into the picture, and it moves and resizes nothing.

- **What it covers.** Every item drawn straight on the picture (not a picture, video, code panel or table, which draw on fills of their own, nor an item on a card or the emphasis surface, nor, from E7, text that sits wholly on an opaque, unrotated rectangle of the slide's `shapes` behind the content), every caption, and the header and footer text, each by the part of its box its lines cover, plus a margin of 24 reference pixels. A right-to-left slide covers whole boxes.
- **Its form.** A gradient from the bottom edge when the text sits in the lower part of the slide (or, centered, a little below the middle), from the top when it sits in the upper part, or from the side when it is a column at the left or right: solid from the edge to just past the text, then fading out over a fifth of the slide. Otherwise a band across the text: solid over the text and about half a line above and below it only, fading out over one and a half times the text's height on each side (at least a quarter of the slide). Every fade is eased (smoothstep, six stops), so neither form has a visible edge. The scrim keeps the background color itself in every stop, so it never fades through gray; over a light picture a dark color at partial opacity still reads lighter than the color. `form`, `edge`, `box`, `axis` and `stops` describe it.
- **Its opacity.** The lowest, in hundredths, at which the slide's text color reads at 4.5:1 over every pixel the picture could have under the text: the gray ramp from black to white, through the picture's `opacity`. The muted color of header, footer and attribution text reaches 4.5:1 too, and the primary color of a metric value or timeline 3:1. `contrast` is the worst ratio reached and `basis` is `worst-case`.
- **Measured pictures.** Core reads no pixels itself. A host that can (`ComposeSlideOptions.pictureLuminance`, also an option of the preview and the PPTX export) returns a luminance grid of the picture, which core's `luminanceGrid(pixels, width, height)` builds from decoded RGBA (each cell keeps its darkest and lightest pixel), and the scrim is then sized for the grays under the text (`basis: 'sampled'`, `grays`): none at all on a dark photo under light text. A recolored picture is not the one measured and keeps the worst case. The same grid may carry a host's `busy` and `salient` weights, which place a heading group ([Text on a picture](#text-on-a-picture)). Give the preview and the export the same function, or neither, so they draw the same scrim. `measurePictures(deck)` of `@openpresentation/opf-render` is that function: it decodes each picture background (data URI, `asset:` reference or the file a host `imageResolver` reads) once, lazily (sharp in Node, a canvas in a browser), and returns the sampler. `opf convert` and `convert()` call it for every format (`measurePictures: false` turns it off, and a machine without the optional `sharp` peer sizes every scrim for any picture, with a `render/picture-not-measured` note), and the editor's canvas, `convert` and Export menu call it in the page and give `exportPptx` the sampler as `pictureLuminance`. A picture that cannot be decoded keeps the worst case.
<a id="picture-sizes"></a>
- **Picture sizes.** Core reads the proportions of a picture embedded in the deck, and nothing else. For a picture at a file path or a web address the host gives them (`ComposeSlideOptions.pictureSizes`, also an option of the preview, the PPTX export and pagination): a function from the source to `{ width, height, svg? }` in pixels, upright. The picture is then placed exactly as the same picture embedded in the deck: a contained one has a frame of its own proportions, its card and its line hug it, a side `size` leaves out follows it, `auto` chooses its fit and a portrait keeps its heads. `pictureSizesFrom(imageResolver)` of `@openpresentation/opf/composition` makes that function from a host's resolver. `opf convert`, `convert()` and the editor pass it to every engine. A picture nothing could read (a missing file, an address the host did not download) keeps its whole cell. Give the preview and the export the same function, or neither.
- **The author decides.** Any `overlay` of the author's, full-frame or an edge band, replaces the scrim, and `overlay: "none"` turns it off: the picture shows as it is, and `opf/text-on-image` says contrast cannot be guaranteed. A picture that names its `appearance` gets the same scrim in its variant's background color (it replaces the 40% scrim of RR-96).

- **Charts.** The axis, legend and data labels of a chart on the scrim take the first color that reads at 4.5:1 through it: the muted chart text color, else the slide's text color.
- **Gradients.** A chart on a gradient background that runs from light to dark, where no text color reads at 4.5:1, gets the same scrim over the gradient (`SlideComposition.backgroundScrims`, `basis: 'known'`), sized for the gradient's own colors; the headings on it read as well. A gradient that some text color reads on is drawn as it is. A chart that writes `colorContrast: "as-written"`, or stands on a card or a surface, gets none.

`opf/text-on-image` notes the scrim (its opacity and form) as an info finding, and the contrast rules count it over the text it covers. An unchanged export imports back as the same background: the scrim shape is no content.

## Text on a picture

A cover's or section's heading group over a picture (LH-158) may sit at the top, middle or bottom of its area, start-aligned or centered, in its area or a narrower column; on the scrim; or on a `panel`, a start-side column of 40% of the slide on the background color (no `overlay` key, headings only). Core scores each on the host's grid under the text: it reads at 4.5:1 with grays spanning at most 48 levels and no busy or salient cell. Core keeps the layout's place when it reads, else the best that reads, else the lightest scrim, else (scrim above 50%) the panel. `SlideComposition.pictureText` lists every candidate and its score; `textPlacement` picks one. A closing's stack anchored low (title, rule and contact lines) is placed by the same scores at the top, middle or foot of the content box, keeping its alignment, with no panel; `textPlacement` picks its anchor. A vision model adds `busy` or `salient` grids (`{ columns, rows, values }`, 0 to 1) to what `pictureLuminance` returns: `src => ({ ...luminance(src), salient: saliency.get(src) })`.

## pptx.gallery treatments

| Gallery treatment | OPF | Status | Reason or gap |
|---|---|---|---|
| full-bleed | background `{image: {src, overlay: {color: dark1, opacity: 0.2}}}` | supported | |
| text-overlay | background with `overlay: {color: dark1, opacity: 0.55}` | supported | Heading color still follows the theme background. Use a dark theme or background for light text over photos. |
| side-by-side | image block, `placement: {edge: start, size: 0.46}` | supported | |
| caption-overlay | image block, `overlay: {color: dark1, opacity: 0.75, edge: bottom, size: 0.25}` | supported | Square corners. An edge band cannot follow a rounded mask as one native shape. The gallery's card sits inside the slide padding, which a background cannot do, so the picture is content below the headings. Without the inset it is a background with the same edge-band overlay. |
| masked-shape | image block, `shape: hexagon, aspectRatio: 1.1547, placement: {edge: end, inset: 57.6}` | supported | Any of the 187 presets is a mask (0.33). A custom-geometry mask is not in the vocabulary. |
| circular-crop | image block, `shape: ellipse, placement: {edge: start, size: 0.4, inset: 57.6}` | supported | The gallery's small shadow is `image.shadow: "soft"` (see [Shadow](#shadow)). |
| rounded-card | image block, `shape: {name: roundedRectangle, adjust: {adj: 0.05}}, stroke: {color: accent5, width: 1}` | supported | The optional card shadow is `image.shadow` (see [Shadow](#shadow)). |
| duotone | background with `recolor: {dark: accent1, light: light1}` | supported | Native raster parity of PowerPoint's luminance weights is unverified (see fidelity). |
| background-blur | background with `overlay: {color: light1, opacity: 0.4}`, plus `surface: card` | **unsupported: blur** | Blur is not expressible. The mapping keeps the light scrim and the sharp card, without the blur. |
| image-strip | image block, `placement: {edge: bottom, size: 0.3}` | partial | A placed block is one picture. A strip of several images is content: image blocks in a row composition. |
| collage-grid | 4 image blocks, `composition: {mode: grid, columns: 2}`, `design.image.fit: cover` | supported via content blocks | A collage is content composition, not a single-image treatment. |
| device-frame | image block, `aspectRatio: 0.5, shape: {name: roundedRectangle, adjust: {adj: 0.12}}, stroke: {color: dark1, width: 12}, placement: {edge: end, inset: 57.6}` | partial | The bezel is a thick line on a rounded portrait frame. Device artwork (notch, buttons, device-specific screens) is not expressible. |
| cutout-subject | image block, `fit: contain, placement: {edge: end}`, with a transparent PNG | partial | **Background removal is unsupported.** PowerPoint's Remove Background produces an edited bitmap, not a declarative effect. Supply a pre-cut transparent PNG, and both engines keep its alpha. The grounding shadow is unsupported (see shadows). |
| watermark | image block, `fit: contain, opacity: 0.1, recolor: grayscale` | supported | `design.watermark` remains a separate, preview-only feature. |
| cinematic-crop | image block, `aspectRatio: 2.39`, with `design.background: dark1` | supported | |

The frames of full-bleed, text-overlay, background-blur, duotone, side-by-side, masked-shape, circular-crop, image-strip, device-frame, cutout-subject and collage-grid are those of core 0.14. Caption-overlay, rounded-card, watermark and cinematic-crop were 0.14 slide images behind the headings that need an inset, a mask, a line or an aspect ratio, which a background does not have. In 0.15 they are image blocks below the headings, and their treatment geometry within the frame is unchanged. The gallery snippets themselves live in pptx.gallery (FF-30).

## Unsupported effects

These effects are left out of the vocabulary on purpose. A value that both engines cannot draw identically would break the preview/export contract.

- **Blur** (`a:blur` inside a blip, or the Office 2010 `a14:imgEffect` artistic blur): PowerPoint's blur kernel and radius scale are not specified. There is also no native evidence that PowerPoint renders a blip `a:blur` on pictures. An SVG `feGaussianBlur` cannot be shown to match. background-blur is therefore unsupported.
- **Soft edges** (`a:softEdge` in `a:effectLst`): native, but PowerPoint's blur kernel for them is unspecified.
- **Background removal**: this is a bitmap edit, not an effect. Use a transparent source.
- **Device artwork and arbitrary masks**: these would need custom geometry and composed artwork. The treatment vocabulary is limited to preset masks and a line.
- **Tint, brightness and contrast** (`a:lum`, `a:clrChange`, `a:tint`): no gallery treatment needs them. They are left out until they have the same luminance-formula verification as grayscale and duotone.
- **Frame treatments on backgrounds**: a background has fit, focus, opacity, recolor and an overlay (with edge bands). A masked, bordered, inset or aspect-ratio picture is an image block.

## Fidelity boundary

These checks prove the shared contract: geometry, preset guides and outlines, line width and color, recolor endpoints, alpha, overlay and round trip (`pnpm test:image-treatments`, plus the tests in each engine). They do not prove PowerPoint raster parity. Office runs are root-only, and the following are still unverified in native PowerPoint:

- negative `a:srcRect` insets for `contain`;
- the luminance weights PowerPoint uses for `a:grayscl` and `a:duotone`. The preview uses Rec. 601 on sRGB, as LibreOffice does.
- line joins on the hexagon outline.
