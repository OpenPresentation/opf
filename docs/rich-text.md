# Rich text measurement and output

OPF text arrays preserve run formatting in the document. Text payloads now use a shared mixed-style layout for composition, SVG preview, and native PPTX export. Plain string text keeps its existing layout path.

The shared fit accounts for each run's font family, weight, italic style, and requested point size. Run point sizes are converted to pixels at 96 DPI; default text sizes and composition minimum sizes remain canvas-relative. Fitting can shrink the run sizes together, preserving their relative sizes. A heading's run sizes are the author's (FR-19): the title, subtitle or tag box grows to hold them, and they shrink only when the slide cannot hold them ([dynamic composition](dynamic-composition.md)). Superscripts and subscripts use smaller glyphs and explicit baseline offsets. Line height accounts for the largest ascent/descent. Long tokens wrap at grapheme boundaries; spaces and explicit empty lines are retained.

SVG displays bold, italic, underline, strikethrough, color, font family, size, superscript, subscript, and HTTP(S), mailto, tel and slide hyperlinks (see Links below). Other link schemes are not valid. Use the same loaded font files and measurement provider for SVG and PPTX.

## Links

A `link` on a run (and on a shape block or overlay shape, and so on a table cell, whose text is runs) is an `https://` or `http://` address, a `mailto:` address, a `tel:` number, or `slide:<id>`, a jump to the slide of the same deck with that `id`. `slide:<id>` is spelled like `asset:<id>` and `var:<id>`: a kind, a colon, an id.

```json
{ "id": "agenda", "title": "Agenda", "text": [{ "text": "Pricing", "link": "slide:pricing" }] },
{ "id": "pricing", "title": "Pricing", "text": "Plans" }
```

- **Ids.** A slide is linked to by its `id`, so the slide needs one; `assignIds` (core, and `assignIds()` on an editor session) gives every slide an id without changing an existing one. The link follows the slide when slides are reordered (it names an id, not a position). The editor's slide manager does not delete a slide other slides link to: it names the links so they can be changed first; a patch that removes the slide anyway leaves `opf/slide-link-unknown` findings.
- **Validate.** A link to a slide id no slide has is the error `opf/slide-link-unknown`, at the path of the link. A link to a hidden slide is valid.
- **Preview and player.** The SVG draws a slide link as a link (underlined, in the hyperlink color, like any link) that opens no tab: the anchor carries `data-opf-slide-link` with the id. The slideshow player (`present()`), the page element (`<opf-deck>`), the editor's presenter and the MCP viewer's Present go to that slide when it is clicked or activated with Enter, and leave every other link to the browser (a click on a link no longer moves the player's show by zone). The editor's canvas is for editing: a plain click edits the text, and Ctrl or Cmd with the click follows the link. Where the slide is only read (the editor's `viewer` layout, a read-only editor, the MCP viewer once a newer viewer replaced it) a click or Enter on a slide link shows that slide, a hidden one included, with the focus on the slide; a web, mail or phone link goes to the host's `onOpenLink(href)` (the MCP viewer asks its host with `ui/open-link`), else opens a new tab with `noopener` and `noreferrer`, and any other address is ignored. A hidden slide is not part of the player's sequence, so a link to it goes nowhere there; the editor's presenter follows a link to a hidden slide (the way PowerPoint does) and continues with the next slide that plays.
- **PDF.** A link on text becomes a go-to-page link to the first page of the target slide. A slide that is not in the PDF (a selection, or a hidden slide the export skips) has no page: the text stays and is not linked, and the export reports `pdf-link-skipped`.
- **PowerPoint.** Export writes PowerPoint's own slide jump (`a:hlinkClick` with `ppaction://hlinksldjump` and a relationship to the target slide part) on a text run, a shape and a table cell; a hidden slide is still a slide in the file, so the jump to it works. Import returns `slide:<id>`: the stored id of the target slide, or `slide-<number>` (given to the slides a jump names, and only those) for a deck PowerPoint wrote.
- **Markdown and YAML.** `[Pricing](slide:pricing)` in Markdown, `link: slide:pricing` in YAML.
- **Editor.** The formatting toolbar and the shape panel have a slide picker beside the link field; a slide with no id is listed and cannot be picked. A part of a deck checked on its own (a slide paginated by itself) is judged against the deck's other slides: `validate` takes `slideLinks` (`false`, or the ids of the other slides) for that.

An underline, link or strikethrough ends with a line's last visible character (RR-105): the space a decorated run ends a wrapped line with is drawn undecorated, and natively it is a run of its own without the hyperlink or underline (PowerPoint underlines hyperlink text), which import joins back into its run when the run goes on in the next line.

Native PPTX output preserves these run styles and shared wrapping. **Each fitted line is its own text box**, so text you edit in PowerPoint or Keynote does not reflow, and a title that wraps is not the Title placeholder. Each box is editable, which retains measured vertical placement but is not a single continuous PowerPoint paragraph. Arbitrary PPTX import is still not a lossless rich-text round trip. Visual equality across browser and PowerPoint is not established by XML formatting checks.

The canvas supports native SVG text selection with a formatting toolbar for bold, italic, underline, strikethrough, color, font family, point size, links, and scripts. Double-click a rich text block (or focus it and press Enter) to select its full contents. For a plain text payload, start an inline edit and choose **Format text**. **Selected text** and **Replace text** replace the selected range; **Edit runs** opens structured controls. Each action validates and creates one undo step. Direct mixed-style typing preserves selection, caret and draft history, with commit, cancel and undo controls. The browser harness exercises synthetic composition events; real OS IME behavior remains unverified. List entries and descriptions use the same formatting controls at their own source paths. Complex-script shaping, bidi layout, and font-feature parity remain additional work.

## Inline code and run language

A run with `code: true` is an inline code span. It is set in the design's code font (the font scheme's `code` family, else Roboto Mono) unless the run names its own `fontFamily`. Only the font changes: a PPTX run cannot carry a background, so neither engine draws one. Composition measures the run in the code font (`RichTextOptions.codeFontFamily`, `TableLayoutOptions.codeFontFamily`; `composeSlide` passes `fonts.code`). Markdown backticks read and write code runs (see [Markdown](markdown.md)).

A run with `language` (a BCP-47 tag such as `fr-FR` or `ja-JP`) overrides the language it would follow (the slide's, or the deck's when the slide sets none) for that run. It reaches the layout as `style.lang` on the run's fragments, the preview writes it as the `lang` of the run's text, and PPTX export writes `a:rPr/@lang` (with the run's own East Asian and complex-script theme fonts for that language). PPTX import reads `language` back only when it differs from the language the run would follow without it. Without `language` a run follows the slide language, or the deck language when the slide sets none.

```js
import {fitRichText} from '@openpresentation/opf/composition';
const fit = fitRichText(
  ['A ', {text:'larger word', fontSize:28, bold:true}],
  {x:0,y:0,width:400,height:200},
  25, 16,
  {style:{fontFamily:'Roboto',fontWeight:400},textMeasurement},
);
// textMeasurement is the host's loaded-font measurement provider.
// richLines contains positioned fragments, resolved styles, and baselines.
```

A run's `fontSize` is absolute, in points. Where a short body grows to fill its slide ([a body that fills too little](layout-templates.md#a-body-that-fills-too-little-lh-48)), the runs without a `fontSize` grow and a run with one keeps the size it asks for, so it can end up smaller than the text around it.

Verification: `node packages/javascript/test/rich-text.mjs`, composition/pagination regressions, and `pnpm test:rich-text`. The latter produces SVG, OPF, and PPTX specimens under `artifacts/rich-text/`. The SVG specimen has been visually inspected in the browser; PPTX verification currently inspects native run XML, not a PowerPoint raster comparison.

## Rich headings and quotes

`title`, `subtitle`, `tag` and `quote.text` accept a string or `TextRun[]` (FA-10), and since OPF 0.40 so do a quote's `attribution`, `role` and `source`, a metric's `label` and `description`, and a timeline's `description` and its events' `what` and `description`, with the same `TextRun` definition as body text, including `color` (a hex value, scheme slot or role, or `var:<id>`), links, `superscript`/`subscript`, `cite` and `footnote`. A string keeps exactly the layout it always had.

- **Composition.** A `TextRun[]` heading fits through the same rich-text layouter as body text (`composeSlide` reports a `RichTextFit` with `richLines` on the item), with the heading's own size, shrink floor and box rules. The heading font weight (700 for the title) is the default for every run, so `bold: false` on a run is the way to lighten a word. `layoutQuote` accepts a `TextRun[]` quote text and fits the body the same way: the quotation marks join the first and last run (so run indexes and marker paths never shift) and the part reports `runs` and a `RichTextFit`; a footer with a formatted attribution, role or source does too, and `runPaths` names the field each of its runs came from. A formatted metric or timeline part reports `runs` and a fit that holds `richLines` beside `sourceLines`.
- **Citations.** A marked heading run draws its marker after the run, and its note joins the slide's footnote area. Numbering follows reading order, with the heading group first: `tag`, `title`, `subtitle`, then regions, blocks and the root payload (see [footnotes-citations-captions.md](footnotes-citations-captions.md)).
- **Variables.** A whole-field `var:<id>` whose text variable holds `TextRun[]` keeps the runs in a heading; `{{id}}` inside a run's text resolves as in body text.
- **Markdown.** `# Title`, `## Subtitle` and a quote's text, attribution and source keep [inline formatting](markdown.md#inline-text) both ways.
- **Validate.** Contrast is checked for each run color; a title of runs counts as a title (`missing-slide-title`, `duplicate-slide-title` compare plain text); link text in a heading is checked like body link text.
- **Pagination.** A long rich quote splits by text offset like body text, each piece keeping its run formatting; the heading group repeats on every page.

```json
{ "title": ["Revenue grew ", { "text": "28%", "color": "accent1", "cite": "annual-report" }], "quote": { "text": ["Cut review time by ", { "text": "40%", "bold": true }, " in a quarter"], "attribution": "VP Operations" } }
```

## Typography

Five keys (FR-13) set the weight, letter spacing, capitals and spacing of text. A deck without them draws and exports exactly as before.

| Key | Where | Value |
| --- | --- | --- |
| `fontWeight` | a `TextRun`; as the default of a text block's `text` or list, a shape block's text and an overlay's text | 100 to 900 in steps of 100 |
| `letterSpacing` | the same | letter spacing in em of the size, -0.1 to 0.5 |
| `caps` | the same | `all` (capitals), `small` (small capitals), `none` (as written) |
| `lineHeight` | a text block with `text`, a shape block, an overlay | a multiple of the size, 0.7 to 3 |
| `paragraphSpacing` | the same | space before each paragraph after the first, a multiple of the size, 0 to 4 |

- **Where runs take them.** The three run keys work on every `TextRun`: the tag, title and subtitle, a slide's or block's text, list entries and their descriptions, bullets, a quote, footnotes, references, captions, table header and body cells, and a text variable used whole (`var:id`, which keeps its runs' keys). A `{{ }}` token inside a string takes its variable as plain text, so the keys of the run that holds the token apply to it. The block keys belong to blocks and overlays: a slide's own `text` takes the run keys on its runs but not `lineHeight` or `paragraphSpacing`.
- **Weight and bold.** `bold: true` is 700 and `bold: false` 400. When a run sets both, `fontWeight` wins, and validation warns (`run-weight-bold`) when they disagree (`fontWeight: 300` with `bold: true`), in the slides, the deck's `design`, references and variables. A run's own key wins over its block's default.
- **Drawing.** The preview draws a weight with the nearest face the loaded fonts hold and reports each family and weight it could not draw exactly once per deck (`font-weight-substituted`, naming the family and both weights). Arial at 900 is the face Arial Black, which the PPTX names: the preview draws Arial Black where it is loaded (a system font, or `loadFonts({faces})`), else Montserrat Black, the open face of about its width that the font policy names for it, and that warning then names both (`weightFace: "Arial Black"`, `standIn: "Montserrat"`). A font pack that adds a cut is picked up without a change; the open families of the font policy (Raleway, Source Sans 3, Roboto and others) ship their Light, Medium and SemiBold faces. Small capitals are capitals drawn at 0.8 of the size for the lower-case letters, which is how PowerPoint draws them (`cap="small"`); the font's own small-capital glyphs (OpenType `smcp`) are not used, even where a font has them, so the preview and PowerPoint draw the same letters. Letter spacing is applied as authored and measured in the fit, including the space PowerPoint adds after the last letter, so tracked or capitalized text that no longer fits shrinks like any other text; so does text whose line or paragraph spacing grows.
- **Line spacing.** `lineHeight` is a multiple of the font size, so `1` sets the lines as tight as the size itself. It is not PowerPoint's "single" spacing, which is about 1.2 times the size for most fonts; `1.2` is close to it.
- **Letter spacing dropped.** Text that holds a letter of a script whose letters join (Arabic, Syriac, N'Ko, Mongolian and the like) and stacked text (`textDirection: "stacked"`) are drawn without the author's letter spacing, because spacing breaks the joins and the stack; so is a tag in such a script under `design.tag.letterSpacing`. Everything else keeps it: line breaks, tabs, arrows and other symbols, emoji, and scripts that do not join (Hebrew, Chinese, Japanese, Thai). Validation warns when an author's `letterSpacing` is dropped (`text-option-ignored`).
- **Lists.** `lineHeight` and `paragraphSpacing` belong to a block with `text`; a list keeps its own item spacing (`text-option-unsupported-payload` otherwise). `fontWeight`, `letterSpacing` and `caps` apply to a list's items.
- **Overlays.** An overlay with no text takes none of the five keys (nor `anchor` or `padding`); validation reports them in one `text-option-ignored` warning.
- **PowerPoint.** `caps` is `cap`, `letterSpacing` is `spc`, a weight from 600 is bold, and a weight with a named face is that face: the faces the font policy names (Segoe UI Light and Semibold, Calibri Light, Franklin Gothic Medium, Arial Black) and the weight faces of the bundled open families (Raleway Light, Roboto Medium, Source Sans 3 Semibold and others). A title or other heading with a weight under 600 writes `b="0"`, so PowerPoint does not draw it in the layout's bold. Any other weight is written as the family's regular or bold, and the export reports it once per family and weight (`export-lossy`, feature `font-weight`); its lines can be wider or narrower in PowerPoint than in the preview. A shape's or overlay's text writes its line pitch (`a:lnSpc`) and paragraph spacing (`a:spcBef`); a text block's lines are placed one by one, so they need neither. With the native body on (`bodyText: "native"`), a text block or simple list with these keys is still the layout's Body placeholder (OPF 0.38): its line pitch is the exact `a:lnSpc`, its `paragraphSpacing` is `a:spcBef` on each later paragraph, and its runs carry the face, `cap` and `spc` the line boxes write. PowerPoint wraps that body itself, so where a line break is too close to call with these settings applied, the block keeps its positioned text boxes (`native-body-fallback`, reason `tight-wrap`). Details and what import restores: [document round trips](../packages/pptx/docs/document-roundtrip.md#typography-keys-fr-13).
- **Markdown.** `[label]{weight=300 letterSpacing=0.12 caps=small}` ([inline text](markdown.md#inline-text)) sets `fontWeight`, `letterSpacing` and `caps`; block and overlay keys go in the block's attributes like any other key, and YAML writes them as written.

### The eyebrow style: `design.tag`

`design.tag` styles the slide's `tag` (the eyebrow over the title) with a run's keys and units: `fontSize` (points, any positive size as a run's; the default is 16.5, which is 22 px), `fontWeight`, `color` (a hex value, scheme slot or role), `letterSpacing` and `caps`. Each field is resolved on its own, like the heading style objects (OPF 0.38, [design keys](layout-templates.md#design-keys)): it takes the first level that sets it, from the slide's `design.tag` to the layout record's, the deck's, the theme's and then the engine default (16.5 pt, bold, the primary color with a contrast fallback, capitals with 0.08 em letter spacing; the letter spacing applies only while the tag is in capitals). A tag run's own keys win over `design.tag`. Nothing else uses it. A size under the slide's smallest text size (12 points, or `composition.minFontSize`) is raised to it, and validation warns (`tag-size-raised`); a slide's `design.tag` on a slide with no tag is reported as `text-option-ignored`.

`design.header` and `design.footer` take the same five fields beside their zones (OPF 0.38), resolved the same way, with the engine default of the furniture (12 pt at the default floor, weight 400, the muted text color, no letter spacing, no capitals); see [dynamic composition](dynamic-composition.md#shared-headers-and-footers).

**The tag's chip (OPF 0.38, F5).** `design.tag.chip` sets the tag on a chip, a [Chip](schema-reference.md#chip) as behind a list number or an icon, with the same fields: `shape` (a preset, default `roundedRectangle`), `fill` (default the primary) and `color` (the tag's text on it; default `design.tag.color` where it reads 4.5:1 on the fill, else the scheme's light or dark color that reads better). `{}` is the default chip, and `"none"` switches it off. Each field is taken from the nearest level that sets it (slide, layout record, deck, theme); a nearer level draws a chip again under a farther `"none"` only by setting `shape`. The chip is the tag's text inset by half the tag's size at each side and a fifth of it above and below, at the side the tag is aligned to: the text moves in, so the chip's edge, not the text, lines up with the title, and the heading group grows by the inset. Composition reports it as `SlideComposition.tagChip` (its box and the preset's outline); the preview draws that outline and the PPTX export the native preset under the tag's text box, which import consumes as the heading's drawing.

```json
{
  "design": { "tag": { "fontSize": 15, "fontWeight": 500, "color": "textSecondary", "caps": "none", "letterSpacing": 0 } },
  "slides": [
    {
      "tag": "Quarterly review",
      "title": [{ "text": "A quieter quarter", "fontWeight": 300 }],
      "blocks": [
        { "text": "Orders held steady.\nMargins rose by two points.", "lineHeight": 1.3, "paragraphSpacing": 0.6 },
        { "list": ["North", "South"], "caps": "small", "letterSpacing": 0.08 }
      ]
    }
  ]
}
```

## Paragraph alignment

A run's `align` (`start`, `center` or `end`) aligns the paragraph it is in: the text between two line breaks. The first run in a paragraph that sets `align` decides for the whole paragraph; paragraphs without one follow the nearest `align` around them: the block's, then its group's, then `design.align`. It applies to the text of a text block, a shape block and an overlay shape. In a list entry, a title, a quote or a table cell it has no effect and is the warning `opf/run-align-ignored` (a quote is aligned with the quote block's own `align`, a table cell with `style.align`). Two runs of one paragraph that set different values are the warning `opf/run-align-conflict` at the later run, which is ignored: set `align` on the first run of the paragraph. In a right-to-left deck `start` is the right edge.

## Headless range editing

Any agent or application can use the same immutable helpers, without a browser or AI service:

```js
import {formatRichTextRange, replaceRichTextRange} from '@openpresentation/opf-editor/rich-text';
const path = 'slides.0.text';
const next = formatRichTextRange(editor.get(path), 0, 5, {bold: true});
editor.set(path, next, {rejectInvalid: true});
// Other helpers: replaceRichTextRange(value, start, end, replacement), richTextContent(value).
```

Offsets are UTF-16 offsets, matching DOM Selection. They must fall on whole grapheme boundaries; ranges that split surrogate pairs, combining sequences, or emoji sequences are rejected. Formatting preserves unselected text, run metadata, and links. A `null` style removes an override, while `false` explicitly disables a boolean style. Superscript and subscript are mutually exclusive when applying a new script style. Text replacement inherits the first selected run's style; insertion at a boundary inherits the preceding run. Pass the result through whole-document validation before saving.

These helpers are published through `@openpresentation/opf-editor/rich-text` in editor 0.8.0. Use the coordinated package set in the [compatibility matrix](compatibility-matrix.md) on Node 24. The [compatibility matrix](compatibility-matrix.md) separates shipped APIs from remaining canvas, font and native Office gates; package availability does not establish arbitrary PPTX round-trip or pixel parity.

Browser verification: `pnpm demo:editor`, then open `/rich-text-tests.html` on the demo server. The harness covers forward/reverse cross-run selection, shared-renderer source offsets, selection restoration after reflow, styles, links, replacement, undo, stale selection invalidation, plain-text entry, structured controls, and disposal.

## Lists and descriptions

`list` and `bullets` use the shared `fitList` API, including payloads explicitly marked `type: "text"` with a `bullets` field. Entries accept strings, run arrays, or objects with `text` and `level`; `list` objects also accept `description`. Rich text is measured without flattening styles. Descriptions default to 82% of the body size. Explicit run point sizes stay absolute until fitting shrinks the whole list uniformly.

```js
import {fitList} from '@openpresentation/opf/composition';
const fit = fitList([
  {text: ['A ', {text: 'recommendation', bold: true}],
   description: [{text: 'Supporting evidence', italic: true}], level: 1},
], {x: 0, y: 0, width: 500, height: 300}, 25, 16,
{style: {fontFamily: 'Roboto', fontWeight: 400, path: 'slides.0.list'}, textMeasurement});
// listEntries contains text/description boxes, rich lines, markers and source paths.
```

Each nesting level adds an indent of 1.1 times the fitted body font size. Wrapped lines and descriptions align with the entry text, while character markers cycle through three shapes. Levels are not silently capped at three; excessive indentation reports overflow. Composition scoring and pagination use the measured list height, splitting only between complete entries and preserving descriptions, levels and runs.

The canvas edits strings inline and rich arrays through selection and formatting. List containers still expose structural properties for adding, removing and reordering entries. Native PPTX uses one editable box per fitted line, with a native bullet only on the first body line. Bullet font, size and color are explicit. PowerPoint paragraph levels stop at eight; deeper OPF levels retain their measured visual offset. Reimport uses heuristics for adjacent bullet boxes and is not a lossless reconstruction of descriptions or rich list structure.

Image bullets use `design.list.bullet: "image"` and the organization logo; a missing logo keeps the character marker and reports `unresolved-content`. This is not arbitrary per-item image-bullet editing. Direct rich typing is supported, while real OS IME behavior remains unverified. Native PowerPoint raster comparison is still needed before claiming pixel parity. Verification: `pnpm test:lists` writes OPF/SVG/PPTX specimens to `artifacts/lists/` and checks native paragraph validity, bullet properties, text and indent coordinates. `/list-tests.html` and its packed-package equivalent cover 19 canvas editing/undo checks.

## Citations and footnotes

A run that cites a source or carries an inline note gets a superscript marker directly after it (core 0.11.5 and later; RR-34): `{"text": "doubled", "cite": "gartner-2026"}` cites an entry of the deck's top-level `references` list (`{id, text, url?}`), `cite: ["a", "b"]` shows `1,2`, and `{"text": "grew", "footnote": "Unaudited."}` lists an inline note. Markers are numbered per deck in reading order of first use; the same reference id keeps its number, every footnote takes a new one. The slide then carries a footnote area above its footer band listing `<n> <text>` for the notes it uses, and the content area shrinks by that height. Markers are supported in slide `title`, `subtitle`, `tag`, `text`, `bullets`, list item and `quote.text` runs (`cite-unsupported-location` elsewhere); an unknown id is `cite-unknown-reference`, an uncited reference the lint warning `opf/unused-reference`.

In the shared layout a marker is a fragment `{kind: "marker"}` after the run's last fragment with zero source length, 2/3 of the run's nominal size and a raise of 0.3 of that nominal size, so run indexes, `data-opf-text-*` offsets and wrapping stay those of the authored runs and the exporter writes a native superscript run (`baseline="30000"`). `referencesSlide(presentation, {title})` builds an ordinary list slide of the cited references. Details and the engine mapping: [footnotes, citations and captions](footnotes-citations-captions.md).
