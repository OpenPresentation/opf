import { rule } from './rule-info.js';
import { validationCategories, type ValidationRuleInfo, type ValidationThresholds } from './validation-types.js';

/**
 * The rule metadata: every rule `validate` can report, with its category, default severity, cost, rationale and the
 * standard it follows, and nothing that runs a check. Light on purpose: `explain`, `describeFinding` and the source entry
 * (`@openpresentation/opf/source`) read it without the rule implementations (`rules-*.ts`: composition, contrast, language tags),
 * which import their infos from here. `validation-rules.ts` adds the implementations and re-exports this module; a test builds
 * the registry from the implementations and requires it to equal `validationRules`, so the two cannot drift.
 *
 * The format, references and policy rules are produced by the schema and reference checks; the accessibility, layout and
 * content rules are implemented in `rules-*.ts`. Each rule has a stable `opf/<name>` id.
 */

export const DEFAULT_VALIDATION_THRESHOLDS: Readonly<ValidationThresholds> = Object.freeze({
	contrastNormal: 4.5,
	contrastLarge: 3,
	minFontSizePt: 11,
	minImagePpi: 96,
	minSeriesColorDifference: 10,
});

const SCHEMA = 'spec/schemas/opf.schema.json (JSON Schema 2020-12) and the semantic rules of OPF';

const formatRules: ValidationRuleInfo[] = [
	rule(
		'json-syntax',
		'format',
		'error',
		'The text is not strict JSON.',
		'Every OPF tool reads JSON. A misplaced comma, quote, comment or trailing comma makes the file unreadable, and the range says where.',
		{ cost: 'syntax', standard: 'RFC 8259 (strict JSON: no comments, no trailing commas)', approximations: 'Only text input is checked. A string is always read as JSON. One finding per root cause, in position order and at most five (a key with no value, a missing comma, a bracket never closed; not the damage each one causes further on): `message` says what is wrong, `help` what to do next and `location` is the range to underline. A text that looks like YAML or Markdown gets one finding with a hint to use fromYaml or fromMarkdown first. Source editors get the same causes with their quick fixes from analyzeJsonSyntax (@openpresentation/opf/source).' },
	),
	rule(
		'duplicate-key',
		'format',
		'error',
		'A JSON object repeats a key.',
		'JSON.parse keeps only the last value of a repeated key, so the earlier one disappears without a trace. The check compares escaped and literal spellings of the same key.',
		{ cost: 'syntax', standard: 'RFC 8259 section 4 (names within an object should be unique)' },
	),
	rule(
		'schema',
		'format',
		'error',
		'The document breaks the OPF schema or a structural rule the schema cannot express.',
		'The schema is the contract every engine, exporter and editor relies on. A field of the wrong type, a missing required field, an unknown property or content fields that cannot be mixed make the document ambiguous or undrawable.',
		{ standard: SCHEMA, approximations: 'All alternatives of a union are reported, with the failing schema location in `validation`. A required variable with no value is reported by `opf/variable-unfilled`, in the same category. A chart written in the Chart.js or ECharts shape (`categories` and `series`, or `labels` and `datasets`, and no `data`) is one finding on the chart whose hint shows its own values as `data: { columns, rows }`, with a patch fix; the additional-property findings that repeat it are dropped.' },
	),
	rule('reference-id-duplicate', 'format', 'error', 'Two references share an id.', 'A citation names a reference by id; a repeated id makes it ambiguous which entry is cited.', { standard: SCHEMA }),
	rule('cite-unknown-reference', 'format', 'error', 'A citation names a reference that does not exist.', 'A cited id with no entry in `references` has nothing to show in the footnote area.', { standard: SCHEMA }),
	rule('cite-unsupported-location', 'format', 'error', 'A citation or footnote sits where no engine draws it.', '`cite` and `footnote` apply to runs in text, bullets and list items; table cells, captions, and reference and footnote texts have no marker.', { standard: SCHEMA }),
	rule('embed-credentials', 'content', 'warning', 'An embed address carries what looks like a credential.', 'An embed `src` is stored in the deck and linked from every export, so anyone who has the deck can read a user name and password in it, or a query parameter named like a secret (`key`, `token`, `secret`, `password`, `sig`, `signature`, `auth`, alone or in a longer name such as `api_key`). Put the secret where the host that shows the page holds it.', { standard: SCHEMA, approximations: 'Matches the parameter names by word, not by letters: `api_key` and `accessToken` match, `monkey` does not. The value is never read, and nothing is fetched.' }),
	rule('view-label-duplicate', 'format', 'error', 'Two views of one frame share a label.', 'The label is the name on the view switch and how an export selects a view, so two views with one label cannot be told apart.', { standard: SCHEMA }),
	rule('video-trim-order', 'format', 'error', "A clip's trim stops before it starts.", 'A trim plays the clip from `from` to `to`; when `to` is not after `from`, nothing is left to play.', { standard: SCHEMA }),
	rule('video-data-uri', 'content', 'warning', 'A clip is written into the document as a data URI.', 'A clip in the document makes it large and slow to open, compare and send, so no engine plays it: the slide shows its `preview`. Keep the clip as a file beside the document or at an https address.', { standard: SCHEMA }),
	rule('model-file-type', 'content', 'warning', 'A 3D model is not a .glb file.', 'Engines read binary glTF (`.glb`) and no other 3D file, so the slide shows a placeholder, or the `preview`, in its place. Most 3D programs export `.glb`.', { standard: SCHEMA, approximations: 'Reads the ending of the address only; the file is not opened.' }),
	rule('slide-link-unknown', 'format', 'error', 'A link names a slide the document does not have.', 'A `slide:<id>` link jumps to the slide with that `id`; an id no slide has leaves the link with nowhere to go in the preview, in PDF and in PowerPoint. A slide with no `id` cannot be linked to; `assignIds` gives every slide one.', { standard: SCHEMA }),
	rule('caption-unsupported-payload', 'format', 'error', 'A caption is on a payload that cannot carry one.', 'A caption belongs to exactly one image, chart, table, video or diagram; a group, text or code block has no place to draw it.', { standard: SCHEMA }),
	rule('image-option-unsupported-payload', 'format', 'error', 'A picture or shape option is on a payload that takes none.', '`size` is only valid on an image or shape block, and `shape` makes a block a shape: beside another payload, or on a group, it is a mistake. To cut a picture to an outline, write the outline inside the picture (`image.shape`).', { standard: SCHEMA }),
	rule('chip-unsupported-payload', 'format', 'error', 'An icon look with no icon is on a block that draws no icons.', 'An `icon` with no name sets the look (color, size, chip) of the icons of a list, a metric or a group; another block has none to style, and a shape\'s icon has no chip (its color is `icon.color`).', { standard: SCHEMA }),
	rule('text-option-unsupported-payload', 'format', 'error', 'A typography option is on a payload that has no text.', "`fontWeight`, `letterSpacing` and `caps` set the look of a block's text, its list entries or a shape's text, and `lineHeight` and `paragraphSpacing` the spacing of its text; an image, chart, table or metric block, or a group, has no text for them to apply to.", { standard: SCHEMA }),
	rule('align-unsupported-payload', 'format', 'error', 'An align option is on a block that has no text alignment.', '`align` sets the horizontal alignment of the text of a text, quote, metric or shape block, and on a group it is the default for the group\'s blocks. A list and bullets keep their bullets at the start edge (they ignore an inherited align too), and a picture, chart, table or code block has no paragraph to align.', { standard: SCHEMA }),
	rule('shape-option-unsupported-payload', 'format', 'error', '`hidden` is on a block that is not a shape.', '`hidden` keeps a shape block in the file without drawing it; a text, chart or image block, or a group, has no such switch. Everything else about a shape is written inside `shape`.', { standard: SCHEMA }),
	rule('shape-adjust-unknown', 'format', 'warning', 'An adjust value names a guide the preset does not have.', 'Each preset has its own adjust handles (DrawingML\'s avLst guides: `adj`, `adj1`, `adj2`, ...); a name the preset does not have changes nothing, and an outline of your own (`shape.path`) has none. The preset\'s default is drawn.', { standard: 'ECMA-376 Part 1, 20.1.10.56 (ST_ShapeType) and presetShapeDefinitions.xml' }),
	rule('shape-adjust-range', 'format', 'warning', 'An adjust value is outside the range of the preset\'s handle.', 'An adjust value outside the range its handle allows is pinned by the preset\'s own formulas, so the shape is not drawn as the value says; core draws the preset\'s default instead and both engines agree.', { standard: 'ECMA-376 Part 1, 20.1.10.56 (ST_ShapeType) and presetShapeDefinitions.xml', approximations: 'Ranges are checked at a square shape of the default size; a handle whose range depends on the shape\'s proportions is checked at those proportions when the shape is drawn.' }),
	rule('surface-ignored', 'format', 'warning', 'A surface is written where it cannot be drawn.', 'The `surface` of a block is not drawn inside a block or group on the emphasis surface (`none` there is not reported; one in a layout region on it is reported by composition as opf/unresolved-content), on a shape block (it draws its own fill and outline) or on a placed block (drawn at a slide edge); the `opacity` of a surface with no fill, variant or preset, or with `fill: "none"`, changes nothing. A card\'s corner `radius` (in `design.card` or on a `preset: "card"` surface) changes nothing where the card\'s shape, read from the slide, its layout record, the deck or the theme, is not `roundedRectangle`.', { standard: SCHEMA }),
	rule('shape-link-hidden', 'format', 'warning', 'A hidden shape carries a link.', 'A hidden shape (`hidden: true`) is not drawn, so its `link` can never be clicked in a slide show.', { standard: SCHEMA }),
	rule('shape-path-units', 'format', 'warning', 'A custom path is written on a grid far larger than the 0 to 1 box.', 'A custom `shape.path` without a `viewBox` is drawn in a 0 to 1 box stretched to the frame. Coordinates from 0 to 100 (or an icon\'s 0 to 24) put the outline far outside the frame, so it floods the slide or is not seen, with no other sign. Give the path a `viewBox` for its own grid, or write it from 0 to 1.', { standard: SCHEMA, approximations: 'The extent is read from the path\'s end points and control points (an arc by its end point). A path whose width or height is at most three times the box is taken as a deliberate overshoot and not reported.' }),
	rule('shape-anchor-missing', 'format', 'error', 'An overlay shape has no resolvable block or qualified plotted chart point.', 'An overlay shape placed with `at` sits against a composed block of its slide, named by the block\'s `id`. A chart point also requires a unique plotted category and series in a qualified shared plot. When an identity or geometry is missing, the shape is not drawn.', { standard: SCHEMA }),
	rule('shape-anchor-size-unit', 'format', 'warning', 'A pixel size is under a fraction key.', 'In `at`, `width` and `height` are fractions of the block (up to 8); pixels are `widthPx` and `heightPx`. A value above 4 and up to 8 is reported here; above 8 it is a schema error that offers the same rename.', { standard: SCHEMA }),
	rule('connector-end-missing', 'format', 'error', 'A connector end names no block or overlay shape on the slide.', 'A connector joins two shapes of its slide, each named by the `id` of a block or an overlay shape. With an end that names nothing (or names a connector) there is nothing to glue it to, so it is not drawn.', { standard: SCHEMA }),
	rule('image-placement-invalid', 'format', 'error', 'An image placement cannot be honored.', 'A placed image bleeds to a slide edge and the rest of the slide composes beside it. Only a top-level block (slides.N.blocks.I) can do that, and a slide edge holds one placed image; a block in a group, or a second block on the same edge, has nowhere to go. On a slide whose blocks are in cells, the cell of the placed picture says which side its band takes: it must lie along the edge, run its whole length and leave a column or row for the other cells, which compose beside the band; a cell that does not conflicts with the band. A placed picture takes no `size`: its band is its frame; nor does a person\'s `portrait`, which its card sizes.', { standard: SCHEMA }),
	rule('layout-placeholder-group', 'format', 'error', 'A layout record\'s placeholder group breaks a nesting rule.', 'A placeholder group arranges body regions inside one cell of its layout record. Groups nest at most three levels inside a record, and a group holds body regions and groups only: the headings (title, subtitle, tag) stay at the record\'s top level, where the engine places them. Composition cannot use a record that breaks either rule.', { standard: SCHEMA }),
	rule('dataset-unknown', 'format', 'error', 'A chart or table names a dataset that does not exist.', 'The data cannot be drawn without the dataset it refers to.', { standard: SCHEMA }),
	rule('datasource-unknown', 'format', 'error', 'A dataset or chart data names a data source that does not exist.', 'A string `datasource` is the id of an entry in the top-level `datasources` map. An id that is not there says nothing about where the data came from. A file or a URL is written as an inline data source object, `{ "src": "./revenue.csv" }`.', { standard: SCHEMA }),
	rule('dataset-field-unknown', 'format', 'error', 'A table asks a dataset for a column it does not have.', 'The column cannot be shown when the dataset has no column of that name.', { standard: SCHEMA }),
	rule('data-column-duplicate', 'format', 'error', 'A dataset or table has two columns with the same name.', 'Series, mappings and fields address columns by name, so a repeated name makes them ambiguous.', { standard: SCHEMA }),
	rule('chart-mapping-unknown-column', 'format', 'error', 'A chart mapping names a column the data does not have.', 'The series cannot be built from a column that is not there.', { standard: SCHEMA }),
	rule('chart-stock-series', 'format', 'error', 'A stock chart has fewer than three value columns.', 'A stock chart draws each period from four value columns, open, high, low and close in that order, or from three, high, low and close; with fewer there is no range to draw.', { standard: SCHEMA }),
	rule('chart-reference-axis-unavailable', 'format', 'error', 'A reference names a value axis the chart does not have.', 'Secondary references require an actual secondary line series on a combo chart.', {standard: SCHEMA}),
	rule('chart-reference-unsupported-type', 'format', 'error', 'A chart has reference lines but its type has no single value axis to draw them on.', 'An explicit reference line is never dropped silently, so a chart type that cannot draw it is an error. Column, bar, line and area charts, their stacked and 100% stacked forms, and combo charts draw references; other types (a pie, a scatter, a radar chart) do not.', {standard: SCHEMA}),
	rule('number-format-invalid', 'format', 'error', 'A number format cannot be read.', 'A format code that no engine can parse is drawn as the plain number or fails to export.', { standard: 'Excel number format codes, as far as OPF supports them' }),
	rule('variable-invalid-value', 'format', 'error', 'A variable value does not match its declared type.', 'A number variable given text, or a date given a non-date, cannot be filled into the deck.', { standard: SCHEMA }),
	rule('variable-unknown-builtin', 'format', 'error', 'A token names a built-in variable that does not exist.', 'The `deck.`, `speaker.`, `organization.` and `slide.` names (and `speakers`) are reserved for built-in variables; a name under them that is not a built-in can never be filled, so the token would show literally. The slide-scoped `slide.number`, `slide.section` and `deck.slideCount` are inline tokens only, so `var:slide.*` and `var:deck.slideCount` are reported too; organization logos are whole-field references only (`var:organization.logo.icon`), so a `{{organization.logo}}` token, an unknown logo shape or an unknown organization id is reported.', { standard: SCHEMA }),
	rule('table-highlight-unknown-name', 'format', 'error', 'A table highlight names a row or column the table does not have.', '`table.highlight` emphasizes body rows by their first-column text and columns by their header text; a name that matches none highlights nothing, so the table is not drawn as authored.', { standard: SCHEMA }),
	rule('table-color-scale-unknown-column', 'format', 'error', 'A table color scale names a column the table does not have.', '`table.colorScale.columns` names the columns to shade by header text (a dataset-backed table by dataset column name after `fields`); a name that matches no column shades nothing, so the table is not drawn as authored.', { standard: SCHEMA }),
	rule('chart-highlight-unknown-name', 'format', 'error', 'A chart highlight names a series or category the chart does not have.', '`chart.highlight` emphasizes marks by name; a name that matches no series or category in the chart data highlights nothing, so the chart is not drawn as authored.', { standard: SCHEMA }),
	rule('diagram-highlight-unknown-name', 'format', 'error', 'A diagram highlight names a node, set or link the diagram does not have.', "`diagram.highlight` emphasizes parts by name, as `chart.highlight` does marks: a node or set by its id, else by its label as drawn (an id wins over a label), and a link by its two ends. A name that matches no part, or a link the diagram does not draw, highlights nothing, which is nearly always a typo or a renamed node; reported at its entry, as `opf/chart-highlight-unknown-name` is for a chart. The check reads the diagram's ids and labels as the engines draw them, without a slide layout. A highlight that names nothing the diagram has is drawn as if there were none.", { standard: SCHEMA }),
	rule('variable-format', 'format', 'error', 'A variable cannot be formatted.', 'A number or date format that does not apply to the value leaves the token unreadable.', { standard: SCHEMA }),
	rule('variable-formula', 'format', 'error', 'A variable has a formula that cannot be worked out.', 'A `formula` names a variable, table, chart or column that does not exist, depends on itself, or is not written as a formula. No value makes it right, so every place that shows the variable would show its token.', { standard: SCHEMA }),
	rule('variable-formula-result', 'format', 'warning', 'A formula has no answer, or leaves cells out.', 'With the values the deck has now the formula divides by zero or averages nothing, and a dash is shown, or a total leaves out cells that are not plain numbers. New values can clear it.', { standard: SCHEMA }),
	rule(
		'variable-unfilled',
		'format',
		'error',
		'A required template variable has no value.',
		'A variable a deck declares as required, with no value, is template scaffolding: `{{name}}` tokens show up literally and color variables fall back to a default. A normal deck must be filled, so this is an error and the deck is not valid; a template (`template: true`) is incomplete on purpose, so it is a warning.',
		{
			approximations:
				'Required variables are those the variable machinery reports as unfilled for the document (declared, no value, not `required: false`, not given by the `values` option). For a document that declares no content variables, `{{id}}` / `{{id|format}}` tokens (`{{` escapes) left in any string outside `variables`, `extensions`, `catalogs` and `assets` are reported as warnings. `var:` color references with no declaration are reported as `opf/variable-reference-unknown`. Fill a template with `opf fill` or `resolveVariables` to clear the findings.',
		},
	),
	rule('run-color-unrecognized', 'format', 'warning', 'A text run color is none of the documented forms.', 'Run colors are open strings so imported decks stay valid, but a value that is not a hex color, a color-scheme name or a `var:` reference falls back to the theme color.', { standard: SCHEMA }),
	rule('run-align-ignored', 'format', 'warning', 'A run sets align where no paragraph is aligned by a run.', 'A run\'s `align` aligns its paragraph in the text of a text block, a shape block or an overlay shape. In a list entry, a title or subtitle, a caption, a quote or a table cell it has no effect; a table cell is aligned by `style.align`.', { standard: SCHEMA }),
	rule('run-align-conflict', 'format', 'warning', 'Two runs of one paragraph set different align values.', 'Alignment belongs to a paragraph, and the first run in it that sets `align` decides; a later run of the same paragraph with another value is ignored. Set it on the first run of the paragraph.', { standard: SCHEMA }),
	rule('numbering-start-ignored', 'format', 'warning', 'A list entry sets `start` where nothing is numbered.', 'A start value only restarts an auto-number; without `numbering` on the payload it has no effect.', { standard: SCHEMA }),
	rule('anchor-ignored', 'format', 'warning', 'A block sets `anchor` where it has no effect.', 'A picture with `placement` bleeds to a slide edge outside the cells, so the `anchor` that places a block in its cell has nothing to move. A container that sets `distribute` places its blocks in that direction (up and down a column, side to side in a single row), and `distribute` wins: an `anchor` in the same direction, the container\'s or one of its blocks\', is reported and changes nothing. Composition also reports an `anchor` on a shape block whose box fills its cell (no size or aspectRatio smaller than the cell), which has no room to move: its text goes up and down by `verticalAlign`. It also reports an anchor it cannot honor: an `anchor.x` on a block that keeps the whole width of its cell (text, a list, a table, a chart, a group; the message names it), an `anchor.y` on a block that takes the whole height of its cell (a chart), an anchor on a block that shares a layout region with others, which the anchor of the region places together, and a `stretch` on a picture or shape whose size or fixed proportions keep it smaller than its space, so it cannot fill it (the block is placed as if the stretch were not written). The document is valid; the key is reported so it is not left in by mistake.', { standard: SCHEMA }),
	rule('distribute-ignored', 'format', 'warning', 'A composition sets `distribute` where it has no effect.', 'A column with `weights` takes its heights from the weights, and a grid of several rows and columns keeps its cells, so `distribute` places nothing there. Composition also reports a column whose blocks take the room they are given (a chart, a video, a covering picture) or need more than it. The document is valid; the key is reported so it is not left in by mistake.', { standard: SCHEMA }),
	rule('tracks-ignored', 'format', 'warning', 'A composition sets `tracks: shared` without child groups.', 'Shared tracks line up the blocks of groups that sit side by side; a container without child groups has nothing to line up, and composition reports groups of which no two of two or more blocks share a row. The document is valid; the key is reported so it is not left in by mistake.', { standard: SCHEMA }),
	rule(
		'slide-size-out-of-range',
		'format',
		'warning',
		"The slide size is outside PowerPoint's 1 to 56 inch range.",
		"The schema accepts any positive custom `widthInches` and `heightInches`, but a PPTX stores the size as `p:sldSz` with each side between 914400 and 51206400 EMU, which is 1 to 56 inches. A custom size outside that range exports a file that does not conform to the standard, which PowerPoint may reject or clamp. It is a warning because the document is still correct OPF and the preview draws it.",
		{
			standard: 'ECMA-376 / ISO/IEC 29500-1 section 19.2.1.39 (p:sldSz) and section 19.7.17 (ST_SlideSizeCoordinate): 914400 to 51206400 EMU',
			approximations: "Checks the deck's resolved size: `design.dimensions`, else the resolved theme's `dimensions`. Inches are converted to EMU as the PPTX exporter does (`Math.round(inches * 914400)`), so a side of exactly 1 in or 56 in passes. A slide-level theme with another size is `opf/slide-theme-dimensions`. Presets are always in range. PowerPoint's own behavior at the limits was not measured.",
		},
	),
];

const referenceRules: ValidationRuleInfo[] = [
	rule(
		'asset-reference',
		'references',
		'error',
		'An `asset:` reference names an asset that is not in the registry.',
		'An image, logo or video that points at a missing asset cannot be drawn or exported. The check reads the document\'s own registry only; no file or URL is fetched.',
		{ standard: SCHEMA },
	),
	rule('asset-cycle', 'references', 'error', 'Asset references form a cycle.', 'An asset whose source points back at itself never resolves to a file.', { standard: SCHEMA }),
	rule('asset-drawing', 'references', 'warning', 'The `drawing` of an asset cannot be drawn in the deck\'s colors.', 'A drawing follows the color scheme and the background of each slide only when every color in it is the name of a scheme color and every element has a native PowerPoint shape that looks the same. With anything else in it the asset\'s `src` is drawn, in its own colors.', { standard: SCHEMA }),
	rule('embedded-data-inline', 'references', 'warning', 'An embedded file is written inside a slide instead of in `assets`.', 'A picture written into the document as a data URI is thousands of characters nobody can read, in the middle of the words people and tools came for, and it is written again wherever it is used. In `assets`, the last key of the file, it stands once and out of the way. The safe fix moves every embedded file of the document in one step and changes nothing in the drawing.', { standard: SCHEMA, approximations: 'Reports data URIs over 1,000 characters (EMBEDDED_DATA_LIMIT) where an `asset:<id>` reference may stand; `assets`, `icons`, `datasources`, `catalogs` and `extensions` are not checked. One finding for the document, at the first file. The fix names an asset after the first words of its alt text, else after its use (logo, background), else picture-1.' }),
	rule('assets-not-last', 'references', 'info', '`assets` is not the last key of the document.', 'Files that keep `assets` at the end read from the top: name, design, slides. The order of the keys has no meaning, so this is a note about reading, never about the drawing. The safe fix moves `assets` to the end; `opf format` does too.', { standard: SCHEMA }),
	rule(
		'catalog-record',
		'references',
		'error',
		'An embedded or registered catalog record is invalid.',
		'A record that fails its companion schema cannot be resolved. Invalid records are left out of the lookup, so the references to them are reported too.',
		{ standard: 'spec/schemas/<kind>.schema.json' },
	),
	rule(
		'layout-template',
		'references',
		'error',
		"A layout template's region list is malformed.",
		'A layout is one ordered list of regions, nested through splits for two dimensions. Engines cannot compose a list that is not 1 to 12 entries, an entry that is neither a region nor a split, a direction or size that is not valid, an "auto" size anywhere but in a column, lists nested too deep, or regions that compile to a grid larger than 12 x 12. Region lists nest at most four levels: the record\'s own list is level 1, so splits nest at most three deep. composeSlide refuses such a record, so a slide that names it composes automatically.',
		{ standard: 'spec/schemas/layout.schema.json and the region list rules (docs/layout-templates.md)', approximations: 'Checked on every layout record the document embeds and every registered record it uses. A record the schema refuses reports the size, direction or nesting finding at its exact path in place of the schema union error above it. Rendering and conversion refuse an embedded layout record with this finding instead of failing in composition.' },
	),
	rule(
		'layout-region',
		'references',
		'error',
		"A layout template's regions are not valid.",
		"Region names are unique across the whole record and may not be tag, auto or a cell word of the slide grid (start, center, end, top, middle, bottom), so a block's region (and a Markdown block's region=) stays unambiguous; title and subtitle name the heading regions, which take only a size, an anchor and (the title) a rule; a subtitle region needs a title region; a region accepts at least one content kind; overflowRegion must name a body region. composeSlide refuses such a record.",
		{ standard: 'spec/schemas/layout.schema.json and the region rules (docs/layout-templates.md)' },
	),
	rule(
		'unresolved-reference',
		'references',
		'warning',
		'A content reference resolves nowhere.',
		'A layout, theme, color scheme, font scheme, narrative, audience, purpose or tone reference that neither the document embeds nor a registered catalog defines falls back: a slide composes automatically, a design uses the engine default. A strict export fails instead. A slide with no layout is automatic composition and is never reported. A layout id that OPF has removed is reported with the safe fix that writes its replacement or deletes the key.',
		{ standard: SCHEMA, approximations: 'Resolved like every engine resolves it: catalogs.custom, then the records embedded under catalogs.default, then the catalog registered for its source (the first registered catalog when `default` is omitted); `name:id` in catalogs.<name>, then the catalog registered for its source. Nothing is fetched. Free-form audience and purpose text is not a reference. It is a warning, not an error, because catalogs are open and a host may register the id; `--fail-on warning` is the check that a deck is done. With a catalog registered, the hint names the nearest records that exist ("Did you mean `two-column`?").' },
	),
	rule(
		'catalog-record-not-in-source',
		'references',
		'warning',
		'A record embedded under a catalog group is not in that catalog.',
		'A record under catalogs.default or a named group says it came from the catalog its source names. When the catalog the host registered for that source has no record of that kind and id, the record is the document\'s own and belongs in catalogs.custom, where an update from the catalog never looks for it. Rendering is unchanged: the embedded record still wins.',
		{ standard: SCHEMA, approximations: 'Checked only against a catalog the host registered for the group\'s source (the first registered catalog for an omitted default.source); with none registered for it the check is silent. A record the catalog has with different content is an update difference (updateFromCatalog), not this finding. catalogs.custom is never checked.' },
	),
	rule('newer-version', 'format', 'warning', 'The file is written for a later version of OPF and holds a part this version does not know.', 'The file names its version in `opf`. A tool of an earlier version of the same line draws what it knows: a setting it does not know is left out, a value it does not know takes the default, and content it does not know becomes a labeled box. The file itself keeps every part. Without a later version in the file an unknown key is an error, so a typo is still caught.', { standard: SCHEMA, approximations: 'A mistake in a file for a later version cannot be told from something new, so it is this warning too.' }),
	rule('unsupported-version', 'format', 'error', 'The file is written for a later line of OPF.', 'A new major version may change what a key means, so a tool of an earlier line refuses the file and names the version it needs instead of drawing something else.', { standard: SCHEMA }),
	rule('undeclared-catalog', 'format', 'error', 'A reference names a catalog group the document does not declare.', 'The prefix of a `name:id` reference names the group of `catalogs` it resolves in. A prefix with no group can never resolve, whatever the host registers, so it is a format error: engines reject the document at their format check instead of drawing a fallback.', { standard: SCHEMA }),
	rule('unused-reference', 'references', 'warning', 'A reference is never cited.', 'A listed reference that no run cites is not drawn anywhere.', { standard: SCHEMA }),
	rule('chip-unused', 'references', 'warning', 'A list\'s or group\'s icon look has no icon under it.', 'With no named `icon` under it, the nameless `icon` (a look) of a list, metric block or group styles nothing.', { standard: SCHEMA }),
	rule('unused-dataset', 'references', 'warning', 'A dataset is never used.', 'A dataset no chart or table references is not drawn anywhere.', { standard: SCHEMA }),
	rule('extends-chain', 'references', 'error', 'A theme, color scheme or font scheme builds on itself, or on a chain of more than eight others.', 'A record with `extends` takes what it does not write from the record it names. A chain that comes back to a record it already has, or goes on past eight, never reaches a record that is whole. The slides draw with what the chain gives before that point.', { standard: SCHEMA }),
	rule('comment-target-unknown', 'references', 'warning', 'A comment is about a block or slide the document does not have.', 'A comment names its block or slide by `id`. When nothing has that id, a tool cannot show where the comment belongs. The slides draw the same.', { standard: SCHEMA }),
	rule('icon-unknown', 'references', 'warning', 'An icon names a set or an icon that does not exist.', 'An `icon` is "<set>:<name>" (a set the document embeds or a registered catalog defines, such as lucide, tabler and material-symbols of the gallery), a name of the `icons` of the deck, or an SVG source. One that resolves nowhere is not drawn: the entry, metric or group keeps its text and has no chip.', { standard: SCHEMA, approximations: 'A set a host registers as a loader is checked once it is loaded (ensureIcons): the CLI, the MCP and the Node file API load the sets a deck names before they validate it; the synchronous validate alone checks only the set ids and the sets the document embeds. Suggestions are the nearest names of the set (or of the icons of the deck).' }),
	rule('icon-invalid', 'references', 'warning', 'The SVG of an icon cannot be drawn as an icon.', 'The SVG of an icon is read, never run: a script, an event handler, an external reference (an href or url() that is not a fragment) or a raster image makes it unusable, as does SVG text that is not well formed or has no size. It is not drawn.', { standard: SCHEMA }),
	rule('unknown-beat', 'references', 'warning', 'A slide names a beat its narrative does not define.', '`slides[].beat` links a slide to a step of the narrative plan. A beat id the narrative does not have links to nothing; nothing is drawn from a beat.', { standard: SCHEMA, approximations: 'The narrative resolves like every content reference: the document\'s catalogs groups, then the registered catalogs. A narrative that resolves nowhere is not checked.' }),
	rule('slide-theme-dimensions', 'references', 'warning', 'A slide theme sets a slide size that differs from the deck.', 'A PPTX has one slide size. The size a slide-level theme carries is never used: design.dimensions of the deck (or of its theme) wins in every engine, and without them the exporter stops with mixed slide sizes.', { standard: SCHEMA }),
	rule('variable-unknown', 'references', 'warning', 'A `{{token}}` names a variable that is not declared.', 'An undeclared token is shown literally.', { standard: SCHEMA }),
	rule('variable-unknown-value', 'references', 'warning', 'A value was supplied for a variable that is not declared.', 'The value is never used.', { standard: SCHEMA }),
	rule('variable-unused', 'references', 'warning', 'A variable is declared but never used.', 'A declaration nothing refers to has no effect.', { standard: SCHEMA }),
	rule('variable-translation-duplicate', 'references', 'warning', 'Two translations of a variable have the same language tag.', "Language tags compare without regard to case, so 'de-AT' and 'de-at' name one language. The first in document order is used; the other is never drawn.", { standard: SCHEMA }),
	rule('variable-translation-unused', 'references', 'warning', 'A translation of a variable is never drawn.', "A translation is drawn on a slide whose declared language (else the deck's) selects it. When no slide and not the deck declares a language that selects it, it has no effect. A language read from the text does not select a translation.", { standard: SCHEMA, approximations: 'Reads the declared language of the deck and of each slide, not where the variable is used.' }),
	rule('variable-reference-unknown', 'references', 'warning', 'A `var:` color names a variable that is not declared.', 'An undeclared color variable falls back to a default color.', { standard: SCHEMA }),
];

/** FR-13: the typography checks of a document (check-document): runs, text options and the tag's size. */
const typographyRules: ValidationRuleInfo[] = [
	rule('run-weight-bold', 'content', 'warning', "A run's bold and fontWeight disagree.", "A run's `fontWeight` (100 to 900) decides its face, and `bold` true is weight 700. A run that sets both, with bold true under 600 or bold false from 600, says two weights; the fontWeight wins.", { standard: SCHEMA }),
	rule('text-option-ignored', 'content', 'warning', 'A text option has nothing to act on.', "An overlay shape's text keys (anchor, padding, textDirection, textCurve, fontWeight, letterSpacing, caps, lineHeight, paragraphSpacing) set its text, and a slide's design.tag sets its tag; without the text or the tag they do nothing. An author's letterSpacing is dropped on stacked text, which sets one letter a line, and on text of a script the engine's own letter spacing leaves alone (a joined script such as Arabic, whose joining it would break, or full-width text).", { standard: SCHEMA }),
	rule('header-footer-size-raised', 'content', 'warning', "The header's or footer's size is under the readability floor.", "design.footer.fontSize and design.header.fontSize are in points; a size under the slide's readability floor (composition.minFontSize, 12 points by default) is drawn at the floor, so the text is larger than written.", { standard: SCHEMA, approximations: "Checks the slide's and the deck's design.header and design.footer on the slides that draw them against the slide's own composition.minFontSize; a size a theme or layout record sets, and a floor they set, are not checked." }),
	rule('tag-size-raised', 'content', 'warning', "The tag's size is under the readability floor.", "design.tag.fontSize is in points; a size under the slide's readability floor (composition.minFontSize, 12 points by default) is drawn at the floor, so the tag is larger than written.", { standard: SCHEMA, approximations: "Checks the slide's and the deck's design.tag against the slide's own composition.minFontSize; a size a theme or layout record sets, and a floor they set, are not checked." }),
];

const policyRules: ValidationRuleInfo[] = [
	rule(
		'contract',
		'policy',
		'warning',
		'A field is outside the values a host policy allows.',
		'A host that needs brand layouts, fonts or other fixed choices states them as contracts. The default severity is warning, since the deck is still valid OPF; a contract can set its own. Document metadata never installs policy.',
		{ approximations: 'Only the `contracts` option supplies policy, and it checks existing fields: a contract does not require an omitted field or insert a default.' },
	),
];

const dataRules: ValidationRuleInfo[] = [
	rule('chart-option-adapted', 'layout', 'warning', 'A chart option cannot be shown by the chart type.', 'An axis title or end, legend, data label, highlight or colorBy option the chart type (or the rest of the chart) does not support is adapted by every engine, so the chart is not drawn exactly as authored.', { standard: SCHEMA }),
	rule(
		'chart-value-not-numeric',
		'content',
		'warning',
		'A chart value is text, not a number.',
		'A chart plots numbers. A text cell such as "12%" is plotted as a gap. When every text value of a column is written in one display style the finding carries the fix that stores the numbers and gives the column the matching format.',
		{ standard: SCHEMA },
	),
	rule('data-cell-type', 'content', 'warning', 'A data cell does not match its column\'s declared type.', 'A dataset or chart data column may declare what its cells hold (`type`: text, number, date or boolean). A cell of another kind is reported; null is a gap in any type. A number is a finite number, so the string "12" is not one (the safe fix stores it as 12), and a date is any time label the time-order rule reads (2026-03, Q1 2026, Jan). Nothing is drawn differently: it is advice that the column says one thing and holds another. More than five mismatches in a column are one finding for the column.', { standard: SCHEMA }),
	rule('metric-data-stale', 'content', 'warning', "A metric's written value or change differs from the one its data computes.", "A metric linked to data draws the computed number, and keeps the last computed number as its written value and delta for readers that do not compute. When the two differ, those readers show a number the data no longer gives. The safe fix writes the computed number.", { standard: SCHEMA }),
	rule('metric-data-aggregate', 'content', 'warning', "A metric asks an aggregate that its column refuses.", "Sum, mean, minimum and maximum read numbers, and a column typed text or boolean has none. The written value is drawn instead.", { standard: SCHEMA }),
	rule('metric-data-empty', 'content', 'warning', "A metric's data link gives no value.", "No row of the dataset meets the filter, or none of the kept cells is usable for the aggregate. The written value is drawn instead.", { standard: SCHEMA }),
	rule('metric-data-delta', 'content', 'warning', "A metric's change cannot be computed.", "A previous row needs two kept rows, a baseline needs a row that meets its filter, a percent needs a comparison value other than 0, and the value must be a number. The value is still drawn, with no change.", { standard: SCHEMA }),
	rule('metric-unit-repeated', 'content', 'warning', "A metric's unit is already printed by its number format.", "The unit is printed after the value, so a format that already writes the same text as a prefix or suffix draws it twice.", { standard: SCHEMA }),
	rule('number-format-scale', 'content', 'warning', 'A number format ends its digits with commas that do not scale the number.', 'In Excel each comma after the last digit divides the number by 1,000, so `0.0,,"M"` shows 1284500 as 1.3M. OPF does not scale a number by its format: the commas are printed or dropped and the full number is drawn beside the letter.', { standard: 'Excel number format codes, as far as OPF supports them' }),
	rule('metric-format-unscaled', 'content', 'warning', "A metric's number format prints K, M or B without scaling the number.", "A letter in a number format is text, so $#,##0.0M draws 1250000 as $1,250,000.0M, a million times too much. Excel's scaling commas are not read either. The format `short` scales the number and writes the letter.", { standard: SCHEMA }),
	rule('datasource-credentials', 'content', 'warning', 'A data source holds a credential.', 'A data source says where data lives and never holds credentials. A `src` with a user and password, or a query parameter named like a key or a token, writes a secret into a document that is shared, versioned and exported. Keep the secret in the host\'s own store and name the connection in `kind` or `extensions`.', { standard: SCHEMA }),
	rule('dataset-stale', 'content', 'warning', 'A dataset is older than its data source says it should be.', 'A data source may say how often it is meant to be taken again (`refreshEvery`, an ISO 8601 duration). Given a date to check as of, a dataset whose `retrieved` is older than that is reported. Core has no clock, so without a date nothing is reported, and no engine takes the data again.', { standard: SCHEMA }),
	rule('chart-mapping-adapted', 'content', 'warning', 'A chart mapping entry is ignored.', 'A mapping that names a column the chart type cannot use is left out of the chart.', { standard: SCHEMA }),
	rule('chart-highlight-adapted', 'content', 'warning', 'A chart highlight is adapted by the chart type.', 'A highlight the chart type cannot show as authored (a category highlight on a chart without categories, for example) is adapted by every engine, so the emphasis is not exactly what was written.', { standard: SCHEMA }),
	rule('table-color-scale-no-data', 'content', 'warning', 'A table color scale has no numbers to shade.', 'None of the named columns holds a number cell, so no cell is shaded. A dataset-backed table can lose its numbers on a refresh; the scale returns when they do.', { standard: SCHEMA }),
	rule('table-color-scale-range', 'content', 'warning', 'A table color scale has an empty range or a center outside it.', 'A pinned `min` that is not below `max`, or a `center` outside the range, leaves part of the scale unused: every value draws in one end color.', { standard: SCHEMA }),
	rule('chart-bands-order', 'content', 'warning', 'Chart bands are not in increasing order.', 'Each band runs from the previous band\'s `to` to its own, so the `to` values must increase. Every engine draws unordered bands sorted by `to`; the warning says the list does not read as it draws.', { standard: SCHEMA }),
	rule('metric-gauge-range', 'content', 'warning', 'A metric gauge has an empty range, or a value, target or band outside it.', 'A gauge draws its value on an arc from `min` to `max`. A `max` not above `min` draws no gauge; a value outside the range keeps its real number while its arc stops at the end, a target outside it is not drawn, and a band end outside it is drawn to the end of the range.', { standard: SCHEMA }),
	rule('metric-gauge-value', 'content', 'warning', 'A metric with a gauge has no number to draw.', 'A gauge draws a number on its arc. A metric whose drawn value is text (a string literal, or a computed value that is not a number) is drawn without its gauge.', { standard: SCHEMA }),
	rule('chart-bands-unsupported', 'content', 'warning', 'A chart has bands but its type does not draw them.', 'Bands shade ranges of a value axis behind the data: bar, column, line and area charts (and their stacked forms) and the bullet chart draw them. On a pie, doughnut, scatter, radar, combo or Office 2016 construct they are ignored by every engine.', { standard: SCHEMA }),
	rule('chart-map-unknown-place', 'content', 'warning', 'A map chart row names a place that is not on the map.', 'A world chart whose labels are mostly US states draws the states map, and one whose labels are mostly countries the world map (chartMapPlan). A row whose label is not a region of that map (a city, a continent, a country too small for the 1:110m outlines, or a state on the world map) has no shape to shade, so every engine leaves it out and the warning names it.', { standard: SCHEMA }),
	rule('chart-series-dropped', 'content', 'warning', 'A chart series is not drawn by the chart type.', 'A treemap, histogram, one-series Pareto, waterfall, funnel, map or single-series pie plots one value series, and a scatter plots no X column without numbers. Every engine leaves the same columns out (LH-60), so the warning names them instead of losing them silently.', { standard: SCHEMA, approximations: 'Read from the drawn chart (chartDrawPlan): a world chart over categories that are mostly not places and a Pareto chart of several series are drawn as columns, a box-and-whisker chart with one value per category as one box per series and a pie or doughnut of several series as nested rings, and none of those drops a series.' }),
	rule('code-highlight-out-of-range', 'content', 'warning', 'A code highlight marks a line the code does not have.', 'Marked lines count from 1 by line break in code.source; an entry past the last line marks nothing.', { standard: SCHEMA }),
	rule('code-highlight-range-reversed', 'content', 'warning', 'A code highlight range ends before it starts.', 'A range written end before start marks nothing; write the smaller line number first.', { standard: SCHEMA }),
	rule('variable-builtin-missing', 'content', 'warning', 'A built-in variable has no value in this document.', 'A `{{deck.*}}`, `{{speaker.*}}` or `{{organization.*}}` token whose field the document does not set resolves to nothing, so the text shows a gap; a `var:organization.logo` reference to an organization without a logo draws no image. `{{slide.section}}` is checked per slide: a slide without a `section` that uses it, in its own text or in the header or footer it inherits, is reported at that slide.', { standard: SCHEMA }),
	rule('variable-group-omitted', 'content', 'info', 'A group is drawn only when one of its optional variables has a value.', 'A group (a block with `blocks`) whose content variables are all optional (`required: false`) and all unfilled is left out whole when the deck is filled: its pictures, cards and other text go with the fields the variables would fill, so a slide never draws a card around a picture with no text. Validation fills every variable with its example or a sample, so it reports the group here instead.', { standard: SCHEMA, approximations: 'Counts the declared text, number, date, image, url and list variables the group uses as `{{id}}` or `var:id`, at any depth; color variables and built-ins do not count. A group that uses none, or any required or filled one, is kept and not reported.' }),
	rule('duration-outside-narrative', 'content', 'warning', 'The target duration is outside the range the narrative suits.', 'A narrative records the talk lengths it suits. A deck whose duration is outside that range probably needs a different narrative or a different length; nothing is drawn or exported differently.', { standard: SCHEMA }),
	rule('narrative-duration-range', 'content', 'warning', 'An inline narrative duration range has min greater than max.', 'A range with its bounds swapped matches no duration, so the duration check cannot help.', { standard: 'spec/schemas/narrative.schema.json' }),
];

// rules-accessibility.ts
export const contrastRule = rule(
	'text-contrast',
	'accessibility',
	'warning',
	'Text color has too little contrast against the background it sits on.',
	'Low-contrast text is hard or impossible to read for people with low vision, color-vision differences, glare on a projector or a poor display. WCAG sets 4.5:1 for normal text and 3:1 for large text.',
	{
		standard: 'WCAG 2.2 SC 1.4.3 Contrast (Minimum), level AA',
		thresholds: ['contrastNormal', 'contrastLarge'],
		cost: 'composition',
		approximations:
			'Computed on sRGB colors with the WCAG relative-luminance formula, against the background the preview draws: a solid or theme color, the card surface, a table cell fill, every color a gradient takes under the text box (sampled on a 5x5 grid, angle respected), or both colors of a pattern. Anti-aliasing, text shadows and font weight are not modeled. Text color is the preview\'s (the scheme\'s text role or dark1 on a light background and light1 on a dark one, chosen from the background luminance, where a gradient or picture background uses the scheme\'s default background color), so a default can fail on a dark gradient. A link with no color of its own is measured in the scheme\'s hyperlink color. A chart\'s axis labels, axis titles and legend are measured in the chart text color the engines draw, and its data labels outside the marks (a small chart\'s default value labels included) in the text color, against every color under the chart box. The engines choose each against every color the chart stands on: the chart-text neutral, else the text color, else black or white, the first that reaches 4.5:1 on all of them (each stop of a gradient and the blends between, both colors of a pattern, a whole-frame overlay over white and over black), else the one whose weakest contrast is highest. Labels inside a mark are colored against the mark by the engines and not measured. A chart on a picture without a whole-frame overlay keeps the color chosen for its fill, and its text gets one note under opf/text-on-image that it cannot be checked (FR-20).',
	},
);
export const onImageRule = rule(
	'text-on-image',
	'accessibility',
	'info',
	'Text sits on a background picture: a note when core draws its automatic scrim behind it, a warning when the text is too faint over every color the picture can show, otherwise its contrast cannot be guaranteed.',
	'Contrast over a photograph depends on the photograph. Core draws an automatic scrim behind text on a picture background that has no overlay, at the lowest opacity that keeps it at 4.5:1 over any picture, and this note names it. With an edge-band overlay, or the scrim turned off (overlay: "none"), only a full-frame overlay that guarantees readability for every possible image certifies the result from the document. Text that stays below the threshold over every color the picture can show (a duotone in dark colors under dark text, for one) is a warning: it is low contrast whatever the picture. A chart\'s text on a picture without an overlay, text on a surface whose picture has none, and a chip whose color was chosen for the slide\'s background color while a picture without an overlay covers it, each get a note of their own.',
	{
		standard: 'WCAG 2.2 SC 1.4.3 Contrast (Minimum), level AA',
		thresholds: ['contrastNormal', 'contrastLarge'],
		cost: 'composition',
		approximations:
			'Core reads picture pixels only through a host that measures them (ComposeSlideOptions.pictureLuminance). Otherwise the picture is bounded by a gray ramp from black to white, composited through the image opacity and a full-frame design.background overlay or the automatic scrim over the text it covers; the text passes only when every step of that ramp passes. A duotone recolor bounds the ramp to its own two colors, and an edge-banded overlay counts over the text it reaches, beside the uncovered picture where the text reaches past it.',
	},
);
export const altRule = rule(
	'missing-alt-text',
	'accessibility',
	'warning',
	'A picture has no alt text and is not marked decorative.',
	'People using a screen reader get nothing for a picture without alternative text. A picture that is purely decorative should say so with an empty alt (alt: ""), which is an explicit, reviewed choice instead of an omission.',
	{
		standard: 'WCAG 2.2 SC 1.1.1 Non-text Content, level A',
		approximations:
			'Checks the alt field of images (image blocks, Slide.image and region images, placed or not, and pictures among the shapes of a slide that have no alt of their own), video, organization logos (each shape and background), header/footer images (a logo reference such as var:organization.logo.icon is checked on the organization), quote photos and speaker photos, following asset: references to the assets registry and image variables (var:<id>, RR-105) to their value (a template\'s unfilled variable to its example). Whether the text describes the picture well is not judged here (see opf/poor-alt-text). Charts carry `chart.alt` and are checked by opf/chart-text-alternative. Picture backgrounds are decorative unless they carry their own alt, and watermarks are decorative, so neither is checked.',
	},
);
export const poorAltRule = rule(
	'poor-alt-text',
	'accessibility',
	'info',
	'Alt text is a file name, a URL, a generic word or very long.',
	'Alt text such as "image", "IMG_2041.png" or a 400-character paragraph does not do the job of describing a picture: it is read out and adds noise without information.',
	{ standard: 'WCAG 2.2 SC 1.1.1 Non-text Content, level A', approximations: 'Pattern checks only: file extensions and camera-style names, a bare generic word, a URL, a leading "image of", and more than 250 characters. Chart alt text (chart.alt) is checked too: a bare chart word, a URL, a leading "chart of" or more than 250 characters. It cannot tell whether a plausible sentence is accurate.' },
);
export const missingTitleRule = rule(
	'missing-slide-title',
	'accessibility',
	'warning',
	'A slide has no title.',
	'Slide titles are how people using a screen reader, an outline view or keyboard navigation find and tell slides apart; PowerPoint\'s own accessibility checker reports a missing title too.',
	{ standard: 'WCAG 2.2 SC 2.4.2 Page Titled and SC 2.4.6 Headings and Labels, level AA (PowerPoint: "Missing slide title")', approximations: 'Only the slide-level title field counts. Text that merely looks like a heading inside a block does not.' },
);
export const duplicateTitleRule = rule(
	'duplicate-slide-title',
	'accessibility',
	'info',
	'Two slides have the same title.',
	'Identical titles make slides indistinguishable in an outline or a screen reader\'s slide list.',
	{ approximations: 'Titles are compared case-insensitively with whitespace collapsed. Slides that continue one another are not exempt; give a continuation a distinct title such as "(continued)".' },
);
export const readingOrderRule = rule(
	'reading-order',
	'accessibility',
	'warning',
	'The order content is read differs from the order it appears on the slide.',
	'Screen readers, keyboard focus and PowerPoint\'s selection pane follow the composed order. When it differs from the visual order (top to bottom, then start to end of the reading direction), the slide is read out of sequence.',
	{
		standard: 'WCAG 2.2 SC 1.3.2 Meaningful Sequence, level A (PowerPoint: "Check reading order")',
		cost: 'composition',
		approximations:
			'Compares the composed content order with a visual order recomputed from the composed boxes: items whose vertical centers fall in the same row are ordered along the reading direction (a right-to-left deck is checked by rows only), rows from top to bottom. A block is one unit (RR-105): blocks are ordered by the boxes that hold them, and a group\'s own items are read, in their own visual order, before the next block, so cards side by side (a picture over a name) read card by card. Headings are expected first. Content drawn entirely above the title, over the columns of the title, is reported, except a picture across the top edge of a slide taller than it is wide, where the picture of a cover goes; content in a column beside the title is read after it. Free-form overlap is not analyzed. On a slide with a template layout (OPF 0.19) the expected order is the binding order instead (the regions in reading order, then the blocks of each region), and items outside a region (placed images, the row below the grid) are not compared.',
	},
);
export const linkRule = rule(
	'link-text',
	'accessibility',
	'warning',
	'Link text does not say where the link goes.',
	'People who scan links out of context (a screen reader\'s links list, a link tab order) hear only the text. "click here", "read more" or a long raw URL tells them nothing about the destination.',
	{ standard: 'WCAG 2.2 SC 2.4.4 Link Purpose (In Context), level A; PowerPoint: "Hyperlink text is not meaningful"', approximations: 'Matches a short list of generic phrases in English (after lower-casing and removing punctuation), blank link text, and raw URLs longer than 40 characters. Adjacent runs sharing one link are read as one link.' },
);
export const chartColorRule = rule(
	'chart-color-only',
	'accessibility',
	'info',
	'Chart series may be indistinguishable without color vision.',
	'OPF charts have no data labels or patterns, so series are told apart by color alone (and legend order). Colors that look alike to someone with color-vision deficiency, or when printed in grayscale, make series impossible to tell apart.',
	{
		standard: 'WCAG 2.2 SC 1.4.1 Use of Color, level A',
		thresholds: ['minSeriesColorDifference'],
		approximations:
			'Uses the engine\'s series palette (ValidateOptions.chartPalette; default chartSeriesPalette of each slide color scheme (accent1 to accent6, then their tints), adjusted for the slide background and softened like the engines draw them, LH-105) in series order: series i takes color i, pie/doughnut/treemap/funnel slices take colors per category. Pairs are compared by CIE76 distance after simulating protanopia, deuteranopia, tritanopia (Machado 2009, severity 1) and grayscale. Neighboring series (and neighboring slices, on a pie or doughnut the last beside the first, which the engines move off the first by at most 20 L* or, where that is not enough, separate with a surface-colored slice border that this rule accepts, LH-161) must also differ by at least 11 in CIE L* (the lightness step the engines keep when they adjust a palette), since lightness is the cue left without hue (LH-35); a pair under it is reported as a lightness pair. Single-series charts and chart types without a series legend are skipped.',
	},
);
export const chartAltRule = rule(
	'chart-text-alternative',
	'accessibility',
	'info',
	'A chart has no text alternative, or is marked decorative.',
	'A chart conveys a message; people who cannot see it need the message and ideally the numbers in text. The chart\'s alt field is that text alternative (the preview exposes it as the chart\'s accessible name and the PowerPoint export writes it as the frame\'s alternative text); a sentence or table beside the chart also serves. An empty alt marks a chart decorative, which is reported as info so the choice is reviewed: a chart rarely carries no message.',
	{ standard: 'WCAG 2.2 SC 1.1.1 Non-text Content, level A', approximations: 'A chart passes when chart.alt has text. Without alt, it passes when the slide has any other text, list, table, quote or metric content besides title and tag, or a subtitle. It does not judge whether alt or that text states the chart\'s point (see opf/poor-alt-text for generic alt text). alt: "" is reported as a decorative chart, whatever else is on the slide.' },
);
export const chartColorsRule = rule(
	'chart-color-contrast',
	'accessibility',
	'info',
	'An authored chart color has little contrast against what the chart stands on.',
	'`chart.colors` sets the color of series 1, 2, 3 and so on, and `chart.highlight.color` the color of the highlighted marks. A color with under 3:1 contrast against what the chart stands on is drawn as written, so its marks may be hard to see; with `chart.colorContrast: "adjust"` it is kept for its hue but drawn lighter or darker to reach 3:1 against every color the chart stands on, on a surface or on the slide, so the chart does not show the color that was written. It stays as written where no shade reaches 3:1 on all of them, where the shades would draw two series closer together than they were written (so the series stay apart), and on a picture without a whole-frame overlay. As written, the finding is reported for the written color; under `adjust` for the color the engines draw, only where it is still under 3:1 somewhere (a backdrop that runs from light to dark, where no shade holds everywhere and the color is drawn as written). In both modes a chart on a picture without a whole-frame overlay gets one finding that its colors cannot be checked. `chart.highlight.mutedColor` is meant to be quiet, so it is held to the 1.6:1 the default muted color keeps, not to 3:1. The finding is information (owner, 2026-12-19): the author chose the color, and the engines draw it.',
	{
		standard: 'WCAG 2.2 SC 1.4.11 Non-text Contrast, level AA',
		cost: 'composition',
		approximations: 'Resolves each entry like any color reference (hex, color-scheme slot or role, `var:` variable) against the slide\'s scheme and compares it by WCAG contrast with the backdrop of the chart box, as opf/text-contrast finds it: the card fill for a chart in a card, else the slide background under the chart (every color a gradient takes under the box, sampled on a 5x5 grid, the worst one counting) with the back-layer shapes over it. No chart has a panel. 3:1 is the threshold of a graphical object, which the engines enforce only with `colorContrast: "adjust"`: they shade against every color the chart stands on, of its block, group or region surface, else of the slide background (each gradient stop, and on the slide the blends between them, both pattern colors, a translucent fill over what is behind it, a whole-frame overlay over white and over black), and leave the color as written where no shade reaches 3:1 on all of them, where the shades would bring two series closer together than they were written, and on a picture without a whole-frame overlay; in a card or on a solid background against that one color. Under adjust the shaded color is measured, on a slide picture with a whole-frame overlay against that overlay over white and over black. Translucent colors and an unreadable back-layer fill are not measured; a picture is reported once as not measurable. Colors that look alike to color-vision deficiency are reported by opf/chart-color-only, which judges the authored colors.',
	},
);
export const chartColorUnresolvedRule = rule(
	'chart-color-unresolved',
	'content',
	'warning',
	'An authored chart color cannot be resolved.',
	'`chart.colors`, `chart.highlight.color`, `chart.highlight.mutedColor` and the `stroke` of a reference line or error bars take a color reference. One that cannot be resolved (a `var:` color variable the deck does not define, or a name that is not a color) is ignored: the palette color of that position, the primary color, the default muted color or the default line color is drawn instead of what was written.',
	{ approximations: 'Resolves each entry like any color reference (hex, color-scheme slot or role, `var:` variable, a lighter or darker transform) against the slide\'s scheme and variables.' },
);
export const languageRule = rule(
	'missing-language',
	'accessibility',
	'info',
	'The presentation does not declare its language.',
	'Screen readers and text-to-speech choose pronunciation and hyphenation from the declared language; spell checkers and translation tools use it too.',
	{ standard: 'WCAG 2.2 SC 3.1.1 Language of Page, level A', approximations: 'Only the presentation-level `language` is checked, not the language of individual runs (`TextRun.language`; opf/language-tag checks how those tags are written). With no language set, a slide whose letters are mostly Arabic-script or Hebrew is laid out as Arabic or Hebrew, right to left (OPF 0.35); the message names those slides.' },
);

// rules-layout-content.ts

/** A header or footer zone is a band at the slide edge; text past this many lines grows upward into the content. */
export const MAX_FURNITURE_LINES = 2;

export const overflowRule = rule(
	'text-overflow',
	'layout',
	'warning',
	'Text or a table does not fit its space at the smallest allowed size.',
	'Core composition changes the arrangement (columns, the automatic grid, another design) before it sets text smaller, fits dense content that no arrangement holds down the type scale to the readable minimum, never below it, and then reports what still does not fit. Overflowing text is clipped or runs over other content in the preview and in PowerPoint.',
	{
		cost: 'composition',
		approximations:
			'Uses composeSlide at the deck\'s slide size with the fonts of the resolved font scheme. Without a host-supplied text measurement (ValidateOptions.fonts.textMeasurement) widths are core\'s portable estimate, which can differ from the real font by a few percent; pass the renderer\'s measurement for font-exact results. A composition that sets overflow: "error" is reported as a warning here, so that `valid` never depends on font metrics; rendering and export still refuse such a slide when it does not fit.',
	},
);
export const unresolvedRule = rule(
	'unresolved-content',
	'layout',
	'warning',
	'Content cannot be drawn as authored.',
	'composeSlide reports content it cannot place or an effect it does not support (for example a picture bullet without a logo, a date field without a date, or an unsupported image treatment). The preview and the export fall back.',
	{ cost: 'composition' },
);
export const layoutFailedRule = rule(
	'layout-failed',
	'layout',
	'warning',
	'The slide layout could not be computed.',
	'Composition threw for a slide that passed schema validation, so geometry-based rules (contrast, overflow, reading order, resolution) were skipped for it.',
	{ cost: 'composition' },
);
export const minFontRule = rule(
	'min-font-size',
	'layout',
	'warning',
	'Text is drawn smaller than the readable minimum.',
	'Small type is unreadable from the back of a room and on a phone. The engine\'s own default floor is 12 pt (16 px); anything much below that was lowered on purpose or by a composition that could not fit the text.',
	{
		cost: 'composition',
		standard: 'Common presentation guidance (12 pt minimum for body text; 18 pt or more is easier to read from a distance).',
		thresholds: ['minFontSizePt'],
		approximations: 'Sizes are those composeSlide fitted, expressed on the 13.33 x 7.5 in reference slide (96 px per inch, so 1 px is 0.75 pt; a smaller canvas scales type down with it) and explicit run fontSize values in points. Per payload, the smallest part (a metric label or a quote attribution) is reported. Table cell text (default 11.25 pt), code and header/footer furniture are not checked.',
	},
);
export const regionUnknownRule = rule(
	'region-unknown',
	'layout',
	'warning',
	'A block is pinned to a region the layout does not have.',
	'A region pin (`region` on a root block) names a region of the slide\'s layout. A name the layout does not have is ignored: the block is placed by its kind, which may not be where the author meant.',
	{ cost: 'composition' },
);
export const regionKindRule = rule(
	'region-kind',
	'layout',
	'warning',
	'A block is pinned to a region that does not accept its kind.',
	'A region says which content kinds it takes. A pin to a region that does not take the block\'s kind is ignored and the block is placed by its kind.',
	{ cost: 'composition' },
);
export const regionFullRule = rule(
	'region-full',
	'layout',
	'warning',
	'A block is pinned to a region that is already full.',
	'A region holds at most `max` blocks on one slide. A pin to a full region is ignored and the block is placed by its kind.',
	{ cost: 'composition' },
);
export const iconDroppedRule = rule(
	'icon-dropped',
	'layout',
	'warning',
	'An icon is not drawn.',
	'An icon is decoration: where the slide is tight its chips shrink, down to the floor chip (0.9 of a line of its text), at a cost of at most one step of the type scale. Past that the slide is drawn without its icons, and an icon on something icons do not mark (a nested or numbered list entry) is not drawn either. The text is always drawn.',
	{ cost: 'composition' },
);
export const ruleNotDrawnRule = rule(
	'rule-not-drawn',
	'layout',
	'info',
	'A rule the slide asks for is not drawn.',
	"A slide's own `design.title.rule` (or `design.titleSlide.title.rule`) draws with its title, so on a slide without a title it draws nothing, and a rule above the title gives way to the slide's tag, which stands in its place. A block's `rule` draws beside the block, so a block that is not drawn on the slide takes its rule with it. A layout record's, the deck's or the theme's title rule is a default and is not reported on a slide that does not take it.",
	{ cost: 'composition' },
);
export const iconChipAdaptedRule = rule(
	'icon-chip-adapted',
	'layout',
	'info',
	'An icon chip is drawn otherwise than written.',
	"An icon's `size` shrinks where the slide has no room; a fill or glyph color not in the deck is drawn in its default; a multicolor icon draws without a chip. The icon is drawn.",
	{ cost: 'composition' },
);
export const headingGapIgnoredRule = rule(
	'heading-gap-ignored',
	'layout',
	'warning',
	'A composition.headingGap moves nothing.',
	"`composition.headingGap` is the space between a slide's heading group and the body under it. It has no effect in a group's composition, beside a title placed at the start (`design.title.position: \"start\"`), with a hidden title (`design.title.hidden: true`), on a slide with no tag, title or subtitle, on a cover (a slide with no body), and on a layout whose rows beside the title hold other regions or that has no title region. The first two are found from the document alone, the others when the slide is composed.",
	{ cost: 'composition' },
);
export const arrangementAdaptedRule = rule(
	'arrangement-adapted',
	'layout',
	'info',
	'A diagram arrangement (a pyramid, matrix, cycle, row of chevrons, process, tree, Venn or another list diagram) is drawn another way.',
	"A region whose `arrangement` is `pyramid`, `inverted-pyramid`, `matrix`, `cycle`, `chevrons`, `process`, `vertical-process`, `org-chart`, `hierarchy`, `venn`, `stairs`, `hub`, `nested-circles`, `linked-rings`, `converging`, `honeycomb`, `path` or `funnel` draws a list of one level of short entries as that diagram (docs/smartart.md). A matrix needs exactly four entries for its quadrants; with another count its entries are drawn as a grid of cards. A list the arrangement does not draw (nested entries, numbering, too few or too many entries), or whose entries fit neither PowerPoint's design nor OPF's at the list's size (a little smaller with descriptions, icons or pictures), is drawn as a list.",
	{ cost: 'composition' },
);
export const diagramHighlightAdaptedRule = rule(
	'diagram-highlight-adapted',
	'layout',
	'warning',
	'A diagram highlight is drawn other than written.',
	"`diagram.highlight` draws the nodes, links and sets it names in the highlight color and the rest of the diagram muted. A diagram of a family that takes no highlight (anything but a Mermaid flowchart or graph, a DOT graph, a sankey, venn, chord, circle packing, arc or tile map diagram, and any PlantUML diagram) is drawn without it, reported at `highlight`; a link in a family without links (a venn, a circle packing, a tile map) highlights nothing, reported at its entry. Every engine draws it so. A name the diagram does not have is the error `opf/diagram-highlight-unknown-name`.",
	{ cost: 'composition' },
);
export const shapeOffSlideRule = rule(
	'shape-off-slide',
	'layout',
	'warning',
	'A shape or image callout lies wholly outside the slide.',
	'Overlay shapes and image callouts may straddle or leave the slide on purpose, so a position outside it is valid. One with no part on the slide draws nothing, which is nearly always a percent or a pixel written where a fraction belongs.',
	{ cost: 'composition' },
);
export const blockSizeClampedRule = rule(
	'block-size-clamped',
	'layout',
	'warning',
	"A block's size does not fit its cell.",
	"An image or shape block's `size` in pixels (`widthPx`, `heightPx`) does not fit the cell composition gives the block: it is larger than the cell, or the block's proportions would carry the other side past the cell. The block is drawn at the largest size that fits; nothing overflows, so a strict composition (`overflow: \"error\"`) does not refuse the slide.",
	{ cost: 'composition' },
);
export const chartLabelCollisionRule = rule(
	'chart-label-collision',
	'layout',
	'warning',
	'A reference label meets another label, a data line or a mark at both ends of its line.',
	'A reference label is tried above and below its line (beside it on a bar chart), at its own end and then at the other end of the line. When all four places meet another reference label, a data line, a bar or an area, it is drawn at the first and reported; its text and value are kept, and on a bar or an area it stands on a plate of the chart background.',
	{ cost: 'composition' },
);
export const timelinePeriodShortRule = rule(
	'timeline-period-short',
	'layout',
	'warning',
	'A timeline period is too short to read.',
	'A timeline period keeps the proportion its `duration` gives it, whatever the size. A period shorter than two pixels is drawn as it is and reported; it is not text overflow, so a strict composition (`overflow: "error"`) does not refuse the slide.',
	{ cost: 'composition' },
);
export const unplacedRule = rule(
	'layout-unplaced',
	'layout',
	'warning',
	'No region of the layout has room for a block.',
	'Content is never dropped: a block no region has room for is drawn in the layout\'s overflow region beyond its max (or below the grid), where it crowds the others. Paginate moves it to a continuation slide with the same layout.',
	{ cost: 'composition' },
);
export const furnitureWrapsRule = rule(
	'furniture-wraps',
	'layout',
	'warning',
	`A header or footer zone wraps onto more than ${MAX_FURNITURE_LINES} lines.`,
	'Header and footer text repeats on every slide in a band at the slide edge. A zone that wraps onto three or more lines grows into the body, and long source lines read poorly at footer size. Footers carry short repeated text (a title, a date, a page number); sources belong in a caption or the speaker notes.',
	{
		cost: 'composition',
		approximations: 'Uses the lines core composed for the zone at the deck\'s slide size; without a host-supplied text measurement (ValidateOptions.fonts.textMeasurement) widths are core\'s portable estimates. A deck-level header or footer is reported once.',
	},
);
export const outsideRule = rule(
	'font-outside-scheme',
	'layout',
	'warning',
	'Text uses a font family that is not in the deck\'s font scheme.',
	'The font scheme is the deck\'s font choice. A run that names another family will not follow a font-scheme change, may be missing on the viewer\'s machine, and breaks the deck\'s typographic consistency.',
	{ approximations: 'Compares the run\'s fontFamily (case-insensitively) with the heading, body, code and accent families of the slide\'s resolved font scheme. Families that the host substitutes are still different names here.' },
);
export const resolutionRule = rule(
	'image-resolution',
	'layout',
	'warning',
	'An image has too few pixels for the size it is shown at.',
	'An image stretched beyond its pixel size looks blurry or blocky on a projector or a high-density screen.',
	{
		cost: 'composition',
		thresholds: ['minImagePpi'],
		approximations:
			'Only embedded data: images (and asset: references to them) have readable pixel sizes; URLs and files are never fetched, so they are not checked. The displayed size is the composed frame (cover and stretch are measured as the cover scale, contain as the contain scale). Effective ppi is the image pixels per inch of the 96 px/inch reference slide. SVG is vector and exempt.',
	},
);
export const placeholderRule = rule(
	'placeholder-text',
	'content',
	'warning',
	'Placeholder text was left in the deck.',
	'"Lorem ipsum", "Click to add title", "TBD" and bracketed prompts are scaffolding. Shipping them reads as unfinished work.',
	{ approximations: 'Case-insensitive patterns for lorem ipsum, template prompts ("Click to add...", "Your title here", "[Insert ...]", a bare "Title" or "Text"), and the markers TBD, TBC, TODO, FIXME and XXX in capitals. A deliberate use of the words is flagged too; disable the rule for that slide with ignorePaths.' },
);
export const emptyTextRule = rule(
	'empty-text',
	'content',
	'info',
	'A text field is present but empty.',
	'An empty title, text block or list item draws nothing, and leaves a hole in the outline and for assistive technology.',
);
export const emptySlideRule = rule(
	'empty-slide',
	'content',
	'warning',
	'A slide has no content at all.',
	'A slide with no title, no content and no picture is almost always an accident of editing. (A deliberately blank slide can use the blank layout.)',
);
export const unusedBeatRule = rule(
	'unused-beat',
	'content',
	'info',
	'A beat of the narrative has no slide that references it.',
	'The narrative is the plan and the slides are the product. When some slides name a beat (slides[].beat) and a beat of the plan has none, the deck skips a step of the story or the plan is out of date.',
	{
		approximations:
			'Resolved like every content reference: the document\'s catalogs groups, then the registered catalogs. A narrative that resolves nowhere is not checked. A deck in which no slide references any beat is not checked either, because it has not linked its slides to the plan. A slide that lists several beats covers each of them.',
	},
);

// rules-language.ts
export const languageTagRule = rule(
	'language-tag',
	'content',
	'warning',
	'A language tag is malformed, uses an unassigned region, is not in canonical case or names a numbering system OPF does not draw.',
	'Engines read the deck and slide language and each run\'s `language` as BCP 47 tags to choose script fonts, text direction, proofing language and the PowerPoint `lang` attribute. A tag such as `en-a`, or a region that does not exist (`en-UK`; the United Kingdom is `GB`), is guessed at or dropped, and a wrong-case tag (`EN-us`) is not what a locale lookup expects.',
	{
		standard: 'BCP 47 (RFC 5646, section 2.1) and the platform locale data (Intl.getCanonicalLocales, Intl.DisplayNames)',
		approximations:
			'Checks the root and slide `language` (a tag string, or the `bcp47` of an inline Language object) and `language` on the TextRun objects of titles, subtitles, tags, text, lists, tables, quotes, metrics and timelines. A region is assigned when the runtime\'s CLDR data names it (ISO 3166-1 codes and UN M.49 areas such as 419); private-use regions (`AA`, `QM`-`QZ`, `XA`-`XZ`) and `ZZ` are accepted, as are private-use (`x-...`) tags. Only the spelling of a tag is checked, not whether the language subtag is assigned or whether the language suits the text. The schema rejects tags with characters other than letters, digits and hyphens (`en_US` is a schema error, with no suggestion), and `en-UK` as the deck language is already an error of the schema rule, so those are not reported twice.',
	},
);

// rules-layout-findings.ts (LH-19, LH-31): info findings that read the composed geometry and the slide sequence.

/** `opf/text-shrunk`: a fitted size at or below this fraction of its role's starting size. A list at 32 px that is drawn at 24 px (75%) is reported. */
export const SHRUNK_RATIO = 0.85;
/** `opf/centered-body`: a centered paragraph or list is reported past this many lines or characters. */
export const CENTERED_BODY_LINES = 2, CENTERED_BODY_CHARACTERS = 120;
/** `opf/centered-body`: a text of at most this many characters is a short note, whatever it wraps to in a narrow cell. */
export const CENTERED_NOTE_CHARACTERS = 80;
/** `opf/tight-spacing`: sibling blocks closer than this, in inches of the reference slide, where the author set the gap (the slide's default gap is 1/30 of the short side, 0.25 in). */
export const TIGHT_GAP_INCHES = 0.25;
/** `opf/tight-spacing`: a block closer than this to the slide edge (the engine's default padding is 0.6 in). */
export const TIGHT_MARGIN_INCHES = 0.5;
/** `opf/layout-monotony`: this many content slides in a row with one layout record. */
export const MONOTONY_RUN = 4;

export const textShrunkRule = rule(
	'text-shrunk',
	'layout',
	'info',
	`Text is fitted well below its role's starting size (${SHRUNK_RATIO * 100}% or less).`,
	'Composition starts each type role at a size meant to be read across a room (prose 28 px, a list 32 px, a table 25 px, a quote 40 px, code 22 px on the 720 px reference slide) and shrinks text that does not fit. Text that ends well below that size still fits, but the slide carries more than it can show at a comfortable size; it is usually two slides.',
	{
		cost: 'composition',
		standard: `The type roles of composition (docs/dynamic-composition.md); the fitted size composeSlide computed, compared with ${SHRUNK_RATIO} of the role size.`,
		approximations: 'Reads the fitted size of text and list blocks, the quote body, the code body and the smallest body cell of a table, on the 720 px reference slide. Metrics and timelines have their own scales and are not checked, nor are headings that request no size. A block whose runs set `fontSize` is the author\'s choice and is skipped; text that overflows is opf/text-overflow. The rule reports two shapes. Body text: one finding per slide, at the block shrunk the most, in reference pixels (`measured.sizePx`, `rolePx`, `ratio`, `minimumRatio`, and `blocks`, the count of shrunk blocks). Headings (FR-19): a title, subtitle or tag that requests a size (a run\'s `fontSize`, or `design.title.fontSize`, `design.titleSlide.title.fontSize` or `design.subtitle.fontSize`) is honored, its box growing to hold it; one drawn smaller because the slide cannot hold it is one finding per heading, at the run or the design key that requested the size, in points (`measured.requestedPt`, `drawnPt`, `ratio`).',
	},
);
export const wordSplitRule = rule(
	'word-split',
	'layout',
	'warning',
	'A word or a number does not fit on one line and is split in the middle.',
	'Text wraps between words. A word wider than its column is cut between two letters instead, which reads as a mistake ("Bottleneck" over "s", "27" over "%"). It happens where blocks stand side by side in narrow columns, most of all on a slide taller than it is wide.',
	{
		cost: 'composition',
		standard: 'The line breaks composeSlide computed: a soft break between two letters or digits of one word, or inside a figure or between a figure and its sign.',
		approximations: 'Reads titles, text, lists and the parts of metrics, quotes and timelines, with the fonts the check measures with. Code, tables, charts and diagrams are not read. A break after a hyphen, an at sign or a full stop inside a long address is not reported, nor is text in a script written without spaces (Chinese, Japanese, Thai). One finding per slide, at the first split word (`measured.splits` counts the texts with one).',
	},
);
export const titleSlideStyleIgnoredRule = rule(
	'title-slide-style-ignored',
	'layout',
	'info',
	'A slide sets its own `design.titleSlide` but is no title slide, so its title and subtitle take `design.title` and `design.subtitle`.',
	'`design.titleSlide` styles the title and subtitle of a title slide: a slide whose layout record\'s `type` is `title` or `section` (the gallery\'s covers and closing, and its sections). Set on any other slide, it changes nothing, even on a `titleOnly` slide (the statement) or a slide without body content; `design.title` and `design.subtitle` style that slide.',
	{
		cost: 'composition',
		standard: 'OPF 0.38 (docs/dynamic-composition.md): the slide\'s own `design.titleSlide` is set and composeSlide resolved the slide as no title slide (`SlideComposition.design.titleSlide`).',
		approximations: 'Reported only for the key on the slide itself. Set on the deck, a theme or a layout record, `titleSlide` is meant to apply to only some slides, and it stays silent there.',
	},
);
export const slideTimingRule = rule(
	'slide-timing',
	'content',
	'error',
	'A slide that moves on by time has no length.',
	"`design.advance` with `on: \"time\"` or `\"click-or-time\"` moves on after `after`: a number of seconds, or `\"video\"` for the length of the slide's first clip. Without a length, or waiting for a clip the slide does not have or one that loops, no engine can say when the slide ends, and none makes a length up.",
	{
		standard: "opf#1865: the slide's effective design.advance (slide, layout record, deck, theme), its clips in source order.",
		approximations: 'The length of the clip file itself is not read: a player or a recording reports a clip it cannot measure.',
	},
);
export const revealEmptyRule = rule(
	'reveal-empty',
	'content',
	'warning',
	'A reveal has no parts to show one at a time.',
	"`reveal: \"items\"` needs a list, bullets or a timeline, `\"blocks\"` needs blocks, and `\"series\"` or `\"categories\"` need a chart that can be shown in parts. Without them the slide shows everything at once, or the block appears as a whole, which is seldom what was meant.",
	{
		standard: 'opf#250: `slideReveal`, the steps every engine plays.',
		approximations: 'A chart whose data does not resolve is not reported here.',
	},
);
export const mathInvalidRule = rule(
	'math-invalid',
	'content',
	'error',
	'An equation holds LaTeX that OPF cannot draw.',
	'`math` reads the part of LaTeX that slides need: fractions, roots, powers, sums, integrals, Greek letters, functions, brackets, accents, matrices, cases and aligned lines. The finding names the first character OPF cannot read. Until it is fixed the slide shows the LaTeX as it is written, so nothing goes missing silently.',
	{
		standard: 'opf#509: the reader every engine draws and exports equations from (docs/math.md lists what it knows).',
		approximations: 'Only the first mistake of an equation is named.',
	},
);
export const designPrecedenceRule = rule(
	'design-precedence',
	'layout',
	'info',
	"A deck's or theme's design value does not reach some slides, because their layout record sets the key itself.",
	"Since OPF 0.38 every shared design key resolves slide, layout record, deck, theme, as PowerPoint reads a slide, its layout and its master: a layout record's value of any key a deck can also set beats the deck's and the theme's: `align`, `surface`, `image.fit`, `list.bullet`, `list.style`, `mirror`, `variant` and each field of `design.title`, `design.subtitle`, `design.titleSlide.title`, `design.titleSlide.subtitle` and `design.tag` (its chip by field), except the title's and subtitle's `rule`: a record's rule is a default that the deck's and the theme's replace, so it is never reported. A deck-wide value that does nothing on some slides is otherwise silent, so this names the record, the key and the slides, with the fix (not marked safe) that writes the deck's value on those slides. Until 0.37 the deck and the theme beat the record for the flat keys, `design.title.align` and `design.title.position`: a deck written for OPF 0.37 or earlier keeps those with `opf fix --written-for 0.37`, and `opf fix` does it by itself when the deck carries a key only 0.37 wrote. A record's `variant` beat the deck's before 0.38 too (LH-01; title slides keep their own ground, DD-05).",
	{
		standard: "OPF 0.38 design order (docs/layout-templates.md#design-keys, docs/migrations/0.38.md): the value the slide's layout record gives against the deck's or theme's.",
		approximations: "One finding per key, value and layout record (`measured.key`, `from`, `slides`, `layouts`), listing the record's slides, at the deck's key or the theme reference. A chip field's fix writes the deck's whole chip, which resolves as one value. A slide whose layout or theme does not resolve cannot be decided offline and is not reported here: `opf fix` lists it in `manual` when it keeps a 0.37 deck's values (a theme's with no patch: its values are unknown). Info: a 0.38 deck may mean the record's value.",
	},
);
export const centeredBodyRule = rule(
	'centered-body',
	'layout',
	'info',
	`A paragraph or list of more than ${CENTERED_BODY_LINES} lines or ${CENTERED_BODY_CHARACTERS} characters is centered.`,
	'Each line of centered text starts at a different place, so the eye has to search for the next line. Centering suits a title, a metric or a statement of a line or two; a paragraph or a list reads faster from a straight start edge.',
	{
		cost: 'composition',
		standard: `Typographic convention for running text: a straight start edge. The alignment and the line count are those composeSlide computed; more than ${CENTERED_BODY_LINES} lines or ${CENTERED_BODY_CHARACTERS} characters.`,
		approximations: 'Checks text and list blocks whose composed alignment is center. Titles, subtitles, tags, metrics, quotes and timelines are not checked, nor a short note of at most 80 characters, whatever it wraps to in a narrow cell. A text block alone on the slide or alone in its layout region (a statement, or the note of the metrics layout) is reported only past 3 lines, and on a cover, section or closing layout not at all. One finding per slide, at the longest block; `measured.blocks` counts the long centered blocks.',
	},
);
export const tightSpacingRule = rule(
	'tight-spacing',
	'layout',
	'info',
	`Blocks are closer than ${TIGHT_GAP_INCHES} in to each other or ${TIGHT_MARGIN_INCHES} in to the slide edge.`,
	'Space between blocks tells the audience which things belong together, and a margin keeps content clear of the edge that projectors, screen-sharing and printing crop. Blocks closer together than the engine\'s own default gap read as one crowded block.',
	{
		cost: 'composition',
		standard: `Measured on the composed boxes (the card frame, the picture frame, else the cell) of sibling blocks and groups, on the 13.33 x 7.5 in reference slide: a gap under ${TIGHT_GAP_INCHES} in (the default gap is 1/30 of the short side, 0.25 in) or a margin under ${TIGHT_MARGIN_INCHES} in (the default padding is 0.6 in).`,
		approximations: 'Only a gap the author set is checked: `composition.gap` on the slide, its layout record or a group. Without one the default gap of the engine applies (1/30 of the shorter side of the container: 0.25 in on the slide, less in a short nested group) and is not reported. Only blocks of one parent are compared, and only when they face each other across one axis. Headings, header and footer furniture, pictures placed on a slide edge and blocks in a bleed region are exempt. A cell is measured, not the ink inside it, so text that does not fill its cell looks further apart than reported. At most one gap and one margin finding per slide, the tightest of each.',
	},
);
export const layoutMonotonyRule = rule(
	'layout-monotony',
	'layout',
	'info',
	`${MONOTONY_RUN} or more content slides in a row use the same layout record.`,
	'A run of slides with one arrangement looks the same from slide to slide, so the audience stops noticing that the content changed. The structure of the content (a comparison, a sequence, a number, a picture) usually asks for different layouts.',
	{
		standard: `Counted on the slide sequence: ${MONOTONY_RUN} or more consecutive visible slides with body content and the same \`layout\`.`,
		approximations: 'Compares the layout reference of each slide (a catalog prefix is ignored). Cover, section and closing slides, slides with no body content and slides without a layout record (automatic composition) break a run and are not counted; hidden slides are skipped. One finding per run, at its first slide.',
	},
);
// rules-rhythm-findings.ts (DD-27): info findings on the rhythm of the slide sequence (design defaults, Report 2).

/** `opf/background-monotony`: this many visible slides in a row on one background tone. */
export const ONE_TONE_RUN = 8;
/** `opf/background-monotony`: two grounds within this CIE76 difference of the run's first are one tone. */
export const ONE_TONE_DELTA_E = 5;
/** `opf/background-monotony`: a picture covering at least this share of the slide is a ground of its own. */
export const PICTURE_GROUND_SHARE = 0.5;
/** `opf/many-words`: a slide with more visible words than this. */
export const DENSE_SLIDE_WORDS = 40;

export const backgroundMonotonyRule = rule(
	'background-monotony',
	'layout',
	'info',
	`${ONE_TONE_RUN} or more slides in a row are drawn on one background tone.`,
	'A change of ground tells the audience that the story has turned: a new part, a statement, a picture. Designed decks change it every few slides; a long run on one tone flattens the deck into one continuous page.',
	{
		cost: 'composition',
		standard: `Counted on the slide sequence: ${ONE_TONE_RUN} or more consecutive visible slides whose composed ground is within a CIE76 color difference of ${ONE_TONE_DELTA_E} of the run's first slide (about twice the just-noticeable difference of two flat fields, so a white and a near white, or two near blacks, are one tone, and a tint or dark variant is another). The run length is the design-defaults study's: its designed decks change the ground at least every seven slides.`,
		approximations: `The ground is the slide background after the theme, the deck, the layout record's variant and a message slide's accent surface resolve: a solid color, the mean of a gradient's stops, the ground color of a pattern. A picture is a ground of its own (it ends a run and starts none): a background picture, or a picture block that covers at least ${PICTURE_GROUND_SHARE * 100}% of the slide. Cards and shapes on the slide do not change its ground. Hidden slides are skipped. One finding per run, at its first slide; \`measured.deltaE\` is the largest difference within the run.`,
	},
);
export const manyWordsRule = rule(
	'many-words',
	'content',
	'info',
	`A slide carries more than ${DENSE_SLIDE_WORDS} words.`,
	'An audience cannot read and listen at once: a slide of many words is read instead of heard, and the speaker competes with it. The designed decks of the design-defaults study keep most slides to a few dozen words; detail belongs in the speaker notes or on a slide of its own.',
	{
		standard: `Words a reader counts on the slide (more than ${DENSE_SLIDE_WORDS}): the visible text of the title, subtitle, tag, body, lists, table cells, quotes, metrics, timelines and picture callouts, never the speaker notes.`,
		approximations: "A word is a run of characters between spaces that holds a letter or a digit, so a hyphenated word or a number is one word and a dash or a bullet character is none. Text in Chinese, Japanese, Thai, Lao, Khmer or Burmese, written without spaces, is counted with the platform's word segmenter (Intl.Segmenter). Chart and diagram labels and header and footer furniture are not counted; a variable is counted as written. Hidden slides are skipped. One finding per slide.",
	},
);
// rules-variable-overflow.ts (FR-09): a variable's value is longer than its declaration allows.
export const variableOverflowRule = rule(
	'variable-overflow',
	'layout',
	'warning',
	"A variable's value is longer than the room its declaration allows.",
	"A template slot is sized for a short value. A value over the declaration's maxLength, a list over its maxItems, or text that takes more lines than maxLines where it is drawn still draws, but not as the template was designed; the finding is raised before the deck is exported, not found on one slide of a batch.",
	{
		cost: 'composition',
		standard: "The variable declaration's maxLength, maxLines and maxItems (spec/schemas/opf.schema.json, TextVariable and ListVariable).",
		approximations: "maxLength counts characters as a reader sees them (grapheme clusters, Intl.Segmenter), not code units, and maxItems counts entries; both are read on the value (the declared value, or the value given to the check with `values`) and reported once at the declaration. maxLines is read from composition at each place the variable is drawn, with the fonts and measurement of the check: a title, a subtitle, a tag, a text block or a list entry, on its own or inside longer text (then the lines are those the variable's own characters occupy). One finding per place, naming the slide. A place composition does not break into lines (a table cell, a chart label, text in a shape) and a value the layout reshapes are not measured. A variable with no value or example is not measured, and neither is a type sample.",
	},
);

// rules-chart-findings.ts (LH-105): info findings for charts that Few's principles advise against; nothing drawn changes.

/** `opf/chart-pie-many-slices`: a pie or doughnut of more than this many categories. */
export const PIE_MAX_SLICES = 5;

export const chartDualAxisRule = rule(
	'chart-dual-axis',
	'content',
	'info',
	'A combo chart plots a series on a secondary value axis.',
	'Two value scales in one plot invite the reader to compare heights that are not comparable: where the lines cross, and which is higher, depends only on how each axis was scaled. Two charts side by side, each with its own axis, read more truly than one chart with two scales (Few, Show Me the Numbers).',
	{
		standard: 'Stephen Few, Show Me the Numbers (2012), on dual-scaled graphs.',
		approximations: 'Reports a `combo` chart with at least one plotted line series on `axis` "secondary" (the axis core resolves). A combo chart on one axis is not reported.',
	},
);
export const chartPieManySlicesRule = rule(
	'chart-pie-many-slices',
	'content',
	'info',
	`A pie or doughnut chart has more than ${PIE_MAX_SLICES} slices.`,
	'People compare angles and areas poorly, and past a few slices the small ones cannot be told apart or labeled. Bars along one axis show the same parts of a whole and let them be compared and ranked (Few, Show Me the Numbers).',
	{
		standard: `Stephen Few, Show Me the Numbers (2012), on pie charts; more than ${PIE_MAX_SLICES} categories.`,
		approximations: 'Counts the rows (categories) of a `pie` or `doughnut` chart as its data resolves; a doughnut of several series (nested rings) counts the categories of a ring. Treemaps and funnels are not checked.',
	},
);

/**
 * The infos of the implemented rules in the order their implementations report: the order of `ruleImplementations` (accessibility,
 * layout, content), each rule followed by the further rules it can report (`also`).
 */
const implementedRules: ValidationRuleInfo[] = [
	contrastRule,
	onImageRule,
	altRule,
	poorAltRule,
	missingTitleRule,
	duplicateTitleRule,
	readingOrderRule,
	linkRule,
	chartColorRule,
	chartColorsRule,
	chartColorUnresolvedRule,
	chartAltRule,
	languageRule,
	overflowRule,
	unresolvedRule,
	layoutFailedRule,
	minFontRule,
	regionUnknownRule,
	regionKindRule,
	regionFullRule,
	unplacedRule,
	iconDroppedRule,
	ruleNotDrawnRule,
	iconChipAdaptedRule,
	headingGapIgnoredRule,
	arrangementAdaptedRule,
	chartLabelCollisionRule,
	timelinePeriodShortRule,
	shapeOffSlideRule,
	blockSizeClampedRule,
	diagramHighlightAdaptedRule,
	furnitureWrapsRule,
	outsideRule,
	resolutionRule,
	placeholderRule,
	emptyTextRule,
	unusedBeatRule,
	emptySlideRule,
	languageTagRule,
	textShrunkRule,
	wordSplitRule,
	titleSlideStyleIgnoredRule,
	slideTimingRule,
	revealEmptyRule,
	mathInvalidRule,
	designPrecedenceRule,
	centeredBodyRule,
	tightSpacingRule,
	layoutMonotonyRule,
	backgroundMonotonyRule,
	manyWordsRule,
	variableOverflowRule,
	chartDualAxisRule,
	chartPieManySlicesRule,
];

const infos: ValidationRuleInfo[] = [...formatRules, ...referenceRules, ...typographyRules, ...policyRules, ...dataRules, ...implementedRules];

/**
 * Every rule `validate` can report, with its category, default severity, cost, rationale and approximations, ordered by
 * category (format, references, policy, accessibility, layout, content) and, within one, in report order.
 */
export const validationRules: readonly ValidationRuleInfo[] = Object.freeze(
	infos
		.map((info, index) => ({ info, index }))
		.sort((a, b) => validationCategories.indexOf(a.info.category) - validationCategories.indexOf(b.info.category) || a.index - b.index)
		.map(({ info }) => Object.freeze({ ...info })),
);

const byName = new Map<string, ValidationRuleInfo>();
for (const info of validationRules) {
	if (byName.has(info.id) || byName.has(info.name)) throw new Error(`Duplicate validation rule ${info.id}.`);
	byName.set(info.id, info);
	byName.set(info.name, info);
}

/** The rule a full id (`opf/text-contrast`) or bare name (`text-contrast`) names, or undefined. */
export function findValidationRule(name: string): ValidationRuleInfo | undefined {
	return byName.get(name);
}

/** The registered rule of an id a check is about to report. A missing one is a bug in core, not in the document. */
export function ruleInfo(id: string): ValidationRuleInfo {
	const found = byName.get(id);
	if (!found) throw new Error(`Validation rule ${JSON.stringify(id)} is not registered.`);
	return found;
}

const VALIDATE_DOCS = 'https://github.com/OpenPresentation/opf/blob/main/docs/validate.md';

/** The documentation link of a rule: docs/validate.md at the rule's heading. It is the `definition` of the rule's findings and the `docs` of `explain`. */
export function ruleDocumentation(id: string): string {
	return `${VALIDATE_DOCS}#${id.replace('/', '')}`;
}
