# Schema style: how OPF keys are shaped and named

Normative for every pull request that touches `spec/schemas/`. A schema review cites these rules by number. Where the schema today breaks a rule, the case is either listed under "Recorded exceptions" or is an open item in the format audit.

Terms: a **flat key** holds one plain value. An **object** holds sub-keys. A **part** is something drawn that has a look of its own (a title, an icon, a chip, a rule, an outline, a surface, a label). A **short form** is a word or string that stands for an object. A **reference pixel** (px) is 1/720 of the slide's short edge. A **ColorRef** is a hex color, a color scheme name, a `var:` reference, or a lighter or darker form of one.

## 1. Flat or object

1.1 A fact about the thing a key sits on is a flat key: `hidden`, `fontSize`, `align`.

1.2 A part is one key, and everything about the part is inside it: `design.title.align`, `icon.color`, `stroke.width`.

1.3 The prefix test. A key whose name starts with the name of a key beside it (`iconColor` beside `icon`, `labelPosition` beside `label`) is not added. The setting goes inside that key.

1.4 A part becomes an object when it has two settings, or one setting and a second that is easy to foresee. Until then it may be a plain value.

1.5 A part of a part nests: `design.tag.chip`, `numbering.chip`, `icon.chip`.

1.6 Content is never given settings. `text`, `title` and `items` hold content; their settings are keys beside them, with the names a run uses.

1.7 A second value of the same kind in one object is named by its role: `color` and `mutedColor`, `gap` and `headingGap`. This is not a prefix in the sense of 1.3.

1.8 A table of names that other keys point to (a color scheme, `variables`, `assets`, `datasets`, `icons`) is flat. The key is the name.

## 2. The shape of an object

2.1 Every object is closed (`additionalProperties: false`) and every field is optional unless the object is meaningless without it. An object that a cascade merges (section 6) has no required field.

2.2 A short form is allowed when one setting says most of the part. It is defined as exactly one object, and the description states it: `"below"` is `{ "position": "below" }`; `"lucide:truck"` is `{ "name": "lucide:truck" }`; `"card"` is `{ "preset": "card" }`. Every short form has an object form.

2.3 Off is the string `"none"`. No new key takes `false` or `null` to mean off. Every part that can be inherited accepts `"none"`.

2.4 A yes/no key is only for a fact with no look and no third state: `hidden`, `decorative`, `bold`, `mirror`. A switch that may grow more modes is a word list with one value (`distribute: "between"`), not yes/no.

2.5 Alternatives of different kinds are single-key objects: `plus: 2`, `plus: { "percent": 10 }`, `plus: { "column": "Error" }`.

2.6 An object that is nothing but a line and where it goes writes the line's keys directly (`color`, `width`, `dash`): a rule, a table border. An object that carries more (data, a label, a fill) holds its line under `stroke`: a shape, a surface, a reference line, error bars.

2.7 One definition per part. `Line`, `Stroke`, `Chip`, `Padding`, `Anchor`, `TextStyle`, `ColorRef` and `DesignDefaults` are each defined once in `$defs` of `opf.schema.json`. The layout and theme schemas point to them and never copy them. A use site narrows a shared definition (leaves keys out); it never renames or retypes a key.

2.8 A new setting joins the object it is about (`dataLabels.marks`, not `highlight.labels`). It is a new key only when it is about the host itself.

## 3. Words

One word has one meaning in every schema. A new key takes the existing word; a new meaning takes a new word.

| Word | Meaning | Values or unit |
| --- | --- | --- |
| `color` | The ink of the thing the key sits on | ColorRef |
| `fill` | The area of a shape, chip, cell or surface | ColorRef; a shape's also takes a gradient, a pattern or `"none"` |
| `stroke` | The line of an outline, or of a thing that has a line | `"none"` or `{ color, width, dash, ... }` |
| `width` on a line | How thick it is | px |
| `width`, `height` on a box | Its extent | share of its container; `widthPx`, `heightPx` in px |
| `length` | How long a line is | px, or `"full"` |
| `size` | One number for something square or one-directional | by section 4 |
| `gap` | Room between boxes | share inside `composition`, px elsewhere |
| `padding` | Room between a box's edge and its content | a number, or `{ top, bottom, start, end }` |
| `letterSpacing`, `lineHeight`, `paragraphSpacing` | Room inside text | multiples of the font size |
| `align` | Text side to side | `start`, `center`, `end` |
| `verticalAlign` | Text up and down in its box | `top`, `middle`, `bottom` |
| `anchor` | A box in the room it has | `{ x: start center end stretch, y: top middle bottom stretch }` |
| `position` | Which side of its host a part sits on | `above`, `below`; `top`, `start`; `start`, `end` |
| `edge` | Which side of a box something hugs | `top`, `bottom`, `start`, `end` |
| `chip` | A filled shape behind a small mark (an icon, a number, the tag) | `"none"` or `{ shape, fill, color }` |
| `surface` | The ground a block, group or region is drawn on | `"card"`, `"emphasis"`, `"none"` or an object |
| `rule` | A line beside a title or a block | `"above"`, `"below"`, `"none"` or `{ position, length, width, color, gap }` |
| `highlight` | The data that carries the message | an object that names it (`series`, `nodes`, `rows`, `lines`) |
| `shape` | A PowerPoint preset shape name | |
| `opacity` | 0 (clear) to 1 (solid) | |
| `keywords` | Search words, never drawn | a list of texts |
| `role` | What a person, an organization, a column or a region is there for | a text, or a closed list |

3.1 Sides are logical: `top`, `bottom`, `start`, `end`. `start` is the side a line of text starts on.

3.2 Text style keys are a run's keys, in a run's units, in this order: `fontSize`, `fontWeight`, `color`, `letterSpacing`, `caps`, `align`. A style object may leave keys out and add its own after them.

3.3 "Badge" is not a key word. A badge is a chip behind a number.

3.4 Values with several words are kebab-case (`inside-end`, `roman-upper`). Keys are camelCase.

## 4. Units

4.1 `fontSize` is in points.

4.2 Text spacing and marker sizes are multiples of the font size.

4.3 A drawn length is in reference pixels: a line's `width`, a rule's `length` and `gap`, a chip or icon `size`, a surface's or shape's `padding`, a blur, an offset.

4.4 A position or extent in a container is a share from 0 to 1: `x`, `y`, a box's `width` and `height`, a band's `size`.

4.5 Every length inside `composition` (`gap`, `padding`, `headingGap`) is a share of the container's short edge.

4.6 Angles are degrees. Durations follow the key's description.

4.7 A key in any other unit carries the unit in its name: `widthPx`, `minFontSizePx`, `widthInches`. Two keys for one measure in two units exclude each other in the schema.

4.8 The lengths of one object share one unit, unless 4.7 marks the exception.

## 5. Color

5.1 Every color value is a ColorRef. A definition site (a color scheme's slots, a color variable) is the only place that takes a narrower type.

5.2 Engines pick default colors from the scheme and state the default in the description. A color the author writes is drawn as written.

## 6. Defaults and how they are found

6.1 A key that sets a default for many slides lives in `design`, under the same name and the same definition in a slide's `design`, a layout record's `design`, the deck's `design` and a theme's `design`.

6.2 The order is: slide, layout record, deck, theme, engine default. The nearest level that sets a value wins. One key departs from it, and the exception is recorded below: a title or subtitle `rule` written in a layout record ranks last.

6.3 An object is merged field by field at every depth. A short form is expanded to its object first. `"none"` switches a part off; a nearer level switches it on again by setting the part's main key.

6.4 Lists are replaced whole. So is a value that changes kind (a background that goes from a color to a picture).

6.5 A default for a key that blocks carry has the block's name: `design.align` for a block's `align`, `design.surface` for a block's `surface`. A default for a part of the slide is `design.<part>`: `design.title`, `design.tag`, `design.icon`.

6.6 Inside content, the nearest value wins from the inside out: a run, its block, the groups around it, then `design`.

6.7 Layout geometry (`gap`, `padding`, `headingGap`) is found in the slide's `composition`, then the layout record's.

## 7. Changing a key before 1.0

7.1 A rename or removal lands outright, with no alias and no deprecation marker.

7.2 A key that a release has shipped gets an `opf fix` rewrite and a line in the migration note. A key that no release has shipped gets neither.

7.3 A key that breaks these rules is cheapest to change in the release that adds it. A schema review says so when it sees one.

## Recorded exceptions

These break a rule on purpose. Do not copy them, and do not "fix" them without a decision.

| Key | Rule | Why |
| --- | --- | --- |
| The flat shape and image keys of a block (`fill`, `stroke`, `shadow`, `rotate`, `fit`, `focus`, ...) | 1.2 | Shared by pictures and shapes. The list is closed: no new key that only one content kind uses is added to the block |
| `Stroke.align` | 3 | PowerPoint's word for where a line sits on an outline |
| `legend`, `dataLabels.position`: `left`, `right` | 3.1 | PowerPoint's chart positions do not mirror |
| `textPlacement` on an image background | 3 | One choice among seven pictures |
| `minFontSizePx`, `maxFontSizePx` | 4.1 | Marked by the suffix (4.7) |
| `TextRun.color` accepts any string | 5.1 | Imported decks stay valid; validation warns |
| `padding` and `gap`: shares in `composition`, px elsewhere | 3 | 4.5 |
| A layout record's `type: "titleOnly"` | 3.4 | PowerPoint's layout type name, as `title` and `section` are; the owner's pick (2026-12-19) |
| `design.titleSlide` | 1.3 | A kind of slide, not a setting of the title; the owner's pick (2026-12-19) |
| A title or subtitle `rule` written in a layout record ranks last, after the theme's (2026-12-18) | 6.2 | The owner's FR-18 pick: any rule of the author (the slide's, the deck's, the theme's, `design.titleSlide`'s title or subtitle rule, or `"none"`) replaces a layout's cover bar. Every other key, an opening title's size and color included, keeps the one order |

## Checklist for a schema review

Run every line on each pull request that touches `spec/schemas/`. Quote the rule number in each finding.

1. **Prefix.** Does any new key start with the name of a key beside it, or of a part that exists elsewhere (`icon`, `label`, `title`, `chip`, `rule`, `stroke`)? Move it inside (1.3).
2. **Part or fact.** Is each new key a fact about its host (flat) or a part (one key, settings inside)? Will the part plausibly get a second setting (1.4)?
3. **Join.** Is there already an object this setting is about (2.8)?
4. **Word.** Is every new key name in the word list with this meaning? If the meaning is new, is the word new (3)?
5. **Definition.** Does the new object repeat fields of an existing definition? Point to it instead (2.7). Does a design key appear in all three schemas through one definition?
6. **Short form.** Is each short form equal to exactly one object, and stated (2.2)?
7. **Off.** Can the value be inherited? Then it accepts `"none"`. No `false`, no `null` (2.3).
8. **Required.** Does an object in a cascade have a required field (2.1)?
9. **Units.** Does each number follow section 4? Is the unit in the description, and in the name where it departs (4.7)? One unit per object (4.8)?
10. **Sides.** `start` and `end`, not `left` and `right` (3.1)?
11. **Color.** Is every color a ColorRef (5.1)? Is the default stated?
12. **Cascade.** For a design key: same name at four levels, the order of 6.2 in the description, field-by-field merging (6.3)?
13. **Run names.** Does a text style use a run's key names, units and order (3.2)?
14. **Block.** Does the pull request add a key to the block that only one content kind uses? It goes inside that kind's object.
15. **Migration.** Shipped key: is there an `opf fix` rewrite and a migration line? New key: is it right now, while changing it is free (7)?
16. **Truth.** Does every description state only what core, the renderer and the PPTX export do, and name the finding for each case that is adapted or ignored?
