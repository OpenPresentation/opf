# Placing things on a slide

This page shows how to put a block where you want it: at the bottom, in the middle, spread apart, smaller, or lined up with its neighbors. It starts with recipes and ends with the reference. Every example is a slide you can paste into a deck's `slides`.

## 1. The model in one minute

1. A slide's body is made of **blocks**. A **group** is a block that holds blocks and arranges them in a row, a column or a grid.
2. A block fills the space its group gives it. A `size` (pictures and shapes) or an `anchor` makes it take only what it needs, and `anchor` says where it then sits.
3. A key on a block is about that block. A key inside its `composition` is about the blocks inside it. Words are moved by `align` and `verticalAlign`, never by `anchor`.

Leave a key out and the engine decides: short blocks often sit in the middle of their space already, so many slides need no placement key at all.
![A slide with a title and a row of three cards, each card as tall as the row](images/placement/d01-model.png)

*A group of three blocks: each block fills the space its group gives it.*


## 2. Five recipes

### Put this at the bottom

A list beside a portrait, with the list at the foot of its space.

```json
{
  "title": "Before the morning bake",
  "composition": { "mode": "row" },
  "blocks": [
    { "image": { "src": "https://example.com/baker.jpg", "alt": "The baker at the oven", "aspectRatio": 0.75 } },
    { "list": ["Tune the oven", "Bake the test batch"], "anchor": { "y": "bottom" } }
  ]
}
```

In PowerPoint: Arrange, Align, Align Bottom.
![Two slides side by side: a list beside a portrait sits in the middle, then at the foot of its space](images/placement/d02-bottom.png)

*Put this at the bottom: the list moves to the foot of its space with `anchor` `y` `bottom`.*


### Center these three

Three lines in the middle of the body, each line centered.

```json
{
  "title": "How an order moves",
  "design": { "align": "center" },
  "composition": { "mode": "column", "anchor": { "y": "middle" } },
  "blocks": [{ "text": "Orders arrive" }, { "text": "Batches bake" }, { "text": "Boxes go out" }]
}
```

`anchor` moves the blocks; `align` centers the words in each of them. In PowerPoint: Arrange, Align, Align Middle for the boxes, and Home, Center for the text.
![Two slides side by side: three left-aligned lines, then the same three lines centered](images/placement/d03-center.png)

*Center these three: the engine already puts short blocks in the middle of their space, so what the keys add here is `align` `center` for the words.*


### Spread these apart

The first block at the top, the last at the foot, and equal gaps between them.

```json
{
  "title": "How an order moves",
  "composition": { "mode": "column", "distribute": "between" },
  "blocks": [{ "text": "Orders arrive" }, { "text": "Batches bake" }, { "text": "Boxes go out" }]
}
```

In PowerPoint: Arrange, Align, Distribute Vertically.
![Two slides side by side: three lines grouped together, then the first at the top and the last at the foot with equal gaps](images/placement/d04-spread.png)

*Spread these apart: `distribute` `between` puts the first block at the top, the last at the foot and equal gaps between.*


### Make this picture smaller and centered

A picture at 60% of the width it would have, in the middle of its space.

```json
{
  "title": "The new oven",
  "blocks": [
    { "image": { "src": "https://example.com/oven.jpg", "alt": "A stone oven" }, "size": { "width": 0.6 }, "anchor": { "y": "middle" } }
  ]
}
```

Side to side a sized picture is centered already; up and down it needs the anchor. In PowerPoint: Format Picture, Size, then Arrange, Align, Align Center and Align Middle.
![Two slides side by side: a wide picture filling its space, then the same picture at 0.6 of its width, centered](images/placement/d05-picture.png)

*Make this picture smaller and centered: `size` `width` 0.6, and `anchor` `y` `middle` for up and down.*


### Line up the parts of cards in a row

Two cards side by side, each with a name and a price. With `tracks: "shared"` each card's price starts at the same height, even when one name wraps onto two lines.

```json
{
  "title": "Plans",
  "composition": { "mode": "row", "tracks": "shared" },
  "blocks": [
    { "surface": "card", "blocks": [{ "text": "Starter" }, { "text": "$40 a month" }] },
    { "surface": "card", "blocks": [{ "text": "Neighborhood bakery with two shops" }, { "text": "$120 a month" }] }
  ]
}
```

In PowerPoint there is no single command: you would drag each price to a guide.
![Two slides side by side: two cards whose prices start at different heights, then at the same height](images/placement/d06-tracks.png)

*Line up the parts of cards in a row: with `tracks` `shared` the two prices start at the same height, though one name wraps.*


## 3. Arrange blocks

New word: **arrangement**, the `composition` of a slide or group.

- `mode` is `row` (side by side), `column` (stacked), `grid` (rows of `columns` blocks) or `auto` (the engine picks; the default).
- `columns` is the number of blocks in each row of a grid.
- `weights` share a row's width (or a column's height) unevenly: `[2, 1]` gives the first block two thirds.

```json
{
  "title": "Three ovens",
  "composition": { "mode": "grid", "columns": 2 },
  "blocks": [{ "text": "Stone oven" }, { "text": "Deck oven" }, { "text": "Convection oven" }, { "text": "Proofing box" }]
}
```

```json
{
  "title": "Where the dough goes",
  "composition": { "mode": "row", "weights": [2, 1] },
  "blocks": [{ "text": "The main room holds the mixers, the benches and the stone oven." }, { "text": "The cold room." }]
}
```
![Three slides side by side: the same four blocks as a row, as a column and as a grid of two columns](images/placement/d07-modes.png)

*The same four blocks with `mode` `row`, `column` and `grid` (`columns` 2).*


## 4. Move one block

New word: **its space**, the room a group gives one block. A block fills its space unless something makes it smaller.

`anchor` on a block moves that block in its space:

- `y` is up and down: `top`, `middle`, `bottom`. With one of these the block takes the height it needs and sits there.
- `x` is side to side: `start`, `center`, `end` (`start` is the left in a left-to-right deck and the right in a right-to-left one). Only a picture or shape that is narrower than its space can move side to side. Text always fills the width; its lines are set by `align`.
- `stretch` fills the space in that direction. A picture or shape whose size or proportions keep it smaller cannot fill, and `validate` says so.

```json
{
  "title": "Opening hours",
  "composition": { "mode": "row" },
  "blocks": [
    { "shape": { "name": "ellipse", "aspectRatio": 1, "fill": "accent1" }, "size": { "widthPx": 120 }, "anchor": { "x": "end", "y": "top" } },
    { "text": "Open every day from six until two." }
  ]
}
```

A chart takes all the height it is given, so `y` cannot move it; give it less height with the group's `weights` instead.
![A slide with nine cards in three rows of three, each holding a small round shape in a different place](images/placement/d08-nine.png)

*Its space: each card is the space a group gives one block, and the small shape sits at one of nine places, `x` `start`, `center` or `end` by `y` `top`, `middle` or `bottom`.*


## 5. Move all the blocks of a group

New word: **on or in**. A key on a block is about that block. A key inside its `composition` is about the blocks inside it.

`anchor` in a `composition` moves all the blocks of that slide or group toward one side. Up and down, the blocks of a column move together and the blocks of a row each move in their own space. Side to side it is the other way round. A block's own `anchor` wins for that block.

On a card the difference shows. Here the first card keeps its full height and its words sit at its foot (the key is **in** the card's `composition`); the second card shrinks to its words and sits at the foot of its space (the key is **on** the card).

```json
{
  "title": "Two ways to say bottom",
  "composition": { "mode": "row" },
  "blocks": [
    { "surface": "card", "composition": { "anchor": { "y": "bottom" } }, "blocks": [{ "text": "Starter" }, { "text": "$40" }] },
    { "surface": "card", "anchor": { "y": "bottom" }, "blocks": [{ "text": "Bakery" }, { "text": "$120" }] }
  ]
}
```

A group's `anchor` is not passed on to the groups inside it.
![A slide with two cards: the left card is full height with its words at its foot, the right card is short and sits at the foot of its space](images/placement/d09-on-or-in.png)

*On or in: in the left card the key is in its `composition` (the card keeps its height, its words go to the foot); on the right card the key is on the card (the card shrinks to its words and sits at the foot of its space).*


## 6. Size

New word: **size**, on pictures and shapes only.

- `width` and `height` are shares of the space the block would fill, up to 1: `{ "width": 0.6 }`.
- `widthPx` and `heightPx` are pixels. A pixel is 1/720 of the slide's short edge, so a 16:9 slide is 1280 by 720 pixels at any real size.
- A block with a pixel width takes that width, and the blocks beside it share the rest. A share does not change what its neighbors get.
- `aspectRatio` (width over height) keeps a picture's or shape's proportions.

```json
{
  "title": "A badge beside the text",
  "composition": { "mode": "row" },
  "blocks": [
    { "shape": { "name": "roundedRectangle", "fill": "accent2" }, "size": { "widthPx": 160, "heightPx": 64 }, "text": "New" },
    { "text": "Sourdough every Saturday from March." }
  ]
}
```
![Two slides side by side: a badge half the width of its space beside text, then a badge 160 pixels wide beside the same text](images/placement/d10-size.png)

*Size: `width` 0.5 is a share of the space the block would fill; `widthPx` 160 is pixels and the text beside it takes the rest.*


## 7. Cards

New word: **card**, a block or group drawn on a surface (`"surface": "card"`).

- A group on a card fills its space: cards in a row are as tall as the row.
- A card hugs its content when the block has an `anchor` (it takes the height it needs and sits where the anchor says) or a `size`.
- A text block on a card of its own takes the height its text needs today, without any key.
- A card's `padding` (in the surface object, in pixels) is the room between its edge and its content.

```json
{
  "title": "Cards that fill and cards that hug",
  "composition": { "mode": "row" },
  "blocks": [
    { "surface": "card", "blocks": [{ "text": "Fills the row" }, { "text": "No key" }] },
    { "surface": "card", "anchor": { "y": "top" }, "blocks": [{ "text": "Hugs at the top" }, { "text": "anchor y top" }] },
    { "surface": "card", "anchor": { "y": "bottom" }, "blocks": [{ "text": "Hugs at the foot" }, { "text": "anchor y bottom" }] }
  ]
}
```
![A slide with three cards in a row: one as tall as the row, one short at the top, one short at the foot](images/placement/d11-cards.png)

*Cards: the first fills the row, the second hugs its content at the top of its space, the third at the foot.*


## 8. Words in a box

New word: **verticalAlign**. `anchor` moves the box; `verticalAlign` moves the words in the box.

- `align` sets a text's lines: `start`, `center`, `end` or `justify`.
- `verticalAlign` sets where the words sit up and down inside a shape, an overlay shape or a table cell: `top`, `middle` (the default) or `bottom`.
- A shape's `padding` is the room between its edge and its words.

```json
{
  "title": "Words at the foot of a shape",
  "composition": { "mode": "row" },
  "blocks": [
    { "shape": { "name": "rectangle", "fill": "accent1", "verticalAlign": "bottom" }, "text": "Fresh today", "align": "center" },
    { "text": "The shape keeps its place; its words go to its foot." }
  ]
}
```

In PowerPoint: Format Shape, Text Box, Vertical alignment.
![Three slides side by side: a shape with its words in the middle, the whole shape moved to the foot, and the words alone moved to the foot](images/placement/d12-vertical-align.png)

*`anchor` moves the box; `verticalAlign` moves the words in the box.*


## 9. Spacing

New word: **gap**, the distance between blocks.

- `gap` is the distance between the blocks of a slide or group, as a share of its short edge (0.25 in at 16:9 on a slide by default).
- `padding` is the room inside a slide's body or a group, as a share of its short edge (0.08 on a slide, 0 in a group).
- `headingGap` is the distance between the title and the body, as a share of the slide's short edge. A wider one moves a short list or text down and keeps its size while it fits.
- A card's `padding` is in pixels (section 7).

```json
{
  "title": "More room between the steps",
  "composition": { "mode": "column", "gap": 0.06, "headingGap": 0.08 },
  "blocks": [{ "text": "Mix" }, { "text": "Rest" }, { "text": "Bake" }]
}
```

![Two slides side by side: two cards with the default distances, then the same slide with wider gap, padding, heading gap and card padding](images/placement/d13-spacing.png)

*The four distances: `gap` between the cards, `padding` around the body, `headingGap` under the title and the card `padding` inside each card (here 0.08, 0.14, 0.12 and 40 pixels).*

## 10. Layouts

New word: **region**, a named part of a layout.

- A layout record, one of its splits or one of its regions can carry an `anchor`. It places the content of its regions, and each direction is passed down by itself. `stretch` fills the region: a lone block takes its whole height, and a stack of blocks shares it.
- What you write on the slide wins for the only block of a region: its own `anchor` replaces the region's. In a region that holds several blocks the region's anchor places them together.
- `region` pins a block to a region by name: `"region": "aside"`.
- On a slide without a layout, `region` names a cell of the slide's 3 x 3 grid under the headings (`"top:start"`), a band of it (`"center+end"`) or a run of rows (`"middle+bottom"`).

```json
{
  "title": "Pinned to the grid",
  "blocks": [
    { "text": "The main point of the slide, in the larger part.", "region": "start+center" },
    { "text": "A side note.", "region": "end", "anchor": { "y": "bottom" } }
  ]
}
```

A layout whose body region says `bottom` places a lone block there, and the block's own `anchor` replaces it (the layout is the `note-low` record, `"anchor": { "y": "bottom" }` on its `main` region, embedded under `catalogs.custom.layouts`):

![Two slides side by side: a note at the foot of its region because the layout says bottom, then at the top because the slide says top](images/placement/d14-layout.png)

*A layout that says bottom, and a slide that overrides it.*

More about layouts: [Layouts and named regions](layout-templates.md).

## 11. When a key does nothing

`validate` warns when a placement key has no effect, and the message names what to write instead. The slide draws as if the key were not there.

| Finding | When | What to write instead |
| --- | --- | --- |
| `opf/anchor-ignored` | `anchor.x` on text, a list, a table, a chart or a group (they fill the width) | `align` for the lines of text |
| `opf/anchor-ignored` | `anchor.y` on a chart (it takes the whole height) | the group's `weights` |
| `opf/anchor-ignored` | `stretch` on a picture or shape whose `size` or proportions keep it smaller | `start`, `center` or `end`, or remove the `size` |
| `opf/anchor-ignored` | an anchor in the direction the group's `distribute` places its blocks (`y` in a column, `x` in a row): `distribute` wins | remove one of the two |
| `opf/anchor-ignored` | a shape whose box fills its space (no room to move) | a `size` or an `aspectRatio`, or `verticalAlign` for its words |
| `opf/anchor-ignored` | a block's anchor in a layout region that holds several blocks | pin the block to a region of its own |
| `opf/anchor-ignored` | a picture with `placement` (it bleeds to a slide edge) | remove `placement` or `anchor` |
| `opf/distribute-ignored` | `distribute` in a column with `weights`, in a grid of several rows, or where the blocks need more than the column | remove `weights`, use a column or a row, or give the blocks room |
| `opf/tracks-ignored` | `tracks: "shared"` without groups side by side | put each card's blocks in a group |

```json
{
  "title": "distribute wins",
  "composition": { "mode": "column", "distribute": "between", "anchor": { "y": "middle" } },
  "blocks": [{ "text": "Mix" }, { "text": "Rest" }, { "text": "Bake" }]
}
```

This slide is valid and draws as without the anchor; `validate` reports `opf/anchor-ignored` at `composition.anchor.y`.

## 12. Every key

| Key | Written on | Values | When left out |
| --- | --- | --- | --- |
| `anchor` | a block or group | `{ "x": start, center, end, stretch, "y": top, middle, bottom, stretch }` | the group's anchor, else the engine's place |
| `composition.anchor` | a slide or group | the same | the engine's place |
| `anchor` | a layout record, split or region | the same | the top; a short body that grows sits in the middle |
| `composition.distribute` | a slide or group | `between` | the blocks keep the gap |
| `composition.tracks` | a slide or group | `shared`, `none` | a row of cards that hold the same kinds of blocks in the same order shares its lines, unless one heading is three or more lines longer than another; any other row stacks each card by itself (`none` turns the shared lines off) |
| `composition.mode` | a slide or group | `auto`, `row`, `column`, `grid` | `auto` |
| `composition.columns` | a slide or group | a number | the engine's count |
| `composition.weights` | a slide or group | numbers | equal shares |
| `composition.gap` | a slide or group | a share of the short edge | 0.25 in at 16:9 |
| `composition.padding` | a slide or group | a share of the short edge, or `{ top, bottom, start, end }` | 0.08 on a slide, 0 in a group |
| `composition.headingGap` | a slide | a share of the short edge | the slide's gap |
| `size` | a picture or shape | `width`, `height` (shares), `widthPx`, `heightPx` (pixels) | the block fills its space |
| `aspectRatio` | a picture or shape | width over height | the picture's own, or none |
| `align` | text, a quote, a metric, a shape's words | `start`, `center`, `end`, `justify` | the design's |
| `verticalAlign` | a shape, an overlay shape, a table cell | `top`, `middle`, `bottom` | `middle` |
| `region` | a block of the slide | a region name, or a 3 x 3 grid name | placed by kind and reading order |

## 13. Coming from 0.37

When neighboring regions in a row use `{ "y": "middle" }`, the row centers as a group. Its columns start at the same height, even if one has fewer lines. A block with its own vertical anchor still follows that anchor.

In OPF 0.37 `anchor` on a shape was a string that placed the shape's words (`"anchor": "middle"`). In 0.38 that is `verticalAlign`, and `anchor` places the shape itself. On a layout record, a split and a region the 0.37 string placed the content, so it becomes `{ "y": "middle" }`. `opf fix` rewrites both, and a fixed deck draws as it did.

## 14. How the engine places blocks

The details behind the rules above, for when a slide does not do what you expect.

- An anchor moves boxes and never changes the type size: the text keeps the size it has without the anchor. The PowerPoint export writes the same geometry as native shapes and text boxes.
- Without any anchor the engine decides. Short blocks in tall spaces, text beside a chart or picture, and the blocks of a grid you asked for sit in the middle of their space. An explicit direction replaces that choice for the blocks it places; a direction you leave out stays automatic.
- In a column with `anchor.y` `top`, `middle` or `bottom`, the blocks take the height they need and the rest of the column goes below, around or above them. With `stretch` they share the whole height. A chart, a video or a picture that covers its space takes whatever room it is given, so a column that holds one stays as the engine arranges it.
- In a single row with `anchor.x`, a picture or shape of fixed proportions takes only the width its height allows and text takes the rest; `x` moves the row only when no block is text.
- In a grid of several rows, an explicit `y` of `top`, `middle` or `bottom` moves the rows together: each row takes the height its tallest block needs, the rows keep the grid's gap, and the rest goes below, around or above them. A grid whose rows already fill the space does not change.
- A group with one block places that block at the size the engine gives it (a short lone text keeps its display size).
- `distribute: "between"` adds the height a column's blocks leave equally between them, on top of the gap, which stays the least distance; in a single row it does the same with the width.
- `tracks: "shared"` lines up the stacked groups side by side in one row: each group's n-th block starts at the height of the tallest n-th block, and the last block takes the rest of its group. The groups keep every block as written (no automatic eyebrow or person card).
- Without `tracks`, groups that each sit on a card of their own and hold the same kinds of blocks in the same order line up as `shared` does, at the same type size, unless that would need smaller type; any other row stacks each group by itself. A block with its own `anchor` or size sits out of the shared lines. So does a card that arranges its blocks with `composition.anchor`, `distribute`, `weights`, or a `mode` of `row` or `grid`. The remaining cards can still line up. `tracks: "none"` turns the automatic lining up off.
- A group with its own `anchor` or `distribute`, or on shared tracks, is arranged as written and is not turned into an automatic person card.
- None of the composition keys is passed on to nested groups. A layout's own `composition` takes only `gap`, `padding`, `minFontSize`, `maxFontSize` and `overflow`; a layout places its regions with the record's, a split's and a region's `anchor`.
- `anchor` is not the picture key `placement`, which bleeds a picture to a slide edge outside the arrangement.
