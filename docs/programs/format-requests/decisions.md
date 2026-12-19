# Format requests: decisions
| FR-14: row alignment (surface q4) | Cards in a row line up from the top by default, and the shared lines never change a type size; `tracks: "none"` turns them off for a row (opf#1784, batch 3) | Owner, 2026-12-19, "Go with your recommendations" in the release thread |
| FR-14: side-by-side blocks (surface q5) | Blocks side by side in a row each get their own card, with the row's gap between them, and the row draws no strip of its own (opf#1802) | Owner, 2026-12-19, "Go with your recommendations" in the release thread |
| FR-14: the small label (surface q6) | A short first line in a card gets its small label back (opf#1802). The build keeps a first line written as runs a heading, and puts no label on a slide that pins blocks to layout regions | Owner for the label, 2026-12-19, "Go with your recommendations"; the two exceptions are the build's, vetoable |
| FR-14: the accent bar (surface q3) | Not in 0.38.0; filed for 0.39 as opf#1782 | Owner, 2026-12-19 (round 3, surface q3) |
| FR-14: card padding of a hugging card (opf#1793) | A card that hugs its content keeps the inset its cell would give it (`design.card.padding`, else the card inset), not a sixteenth of the hugged box's shorter side | Fix of opf#1793 in batch 2 (opf#1802), an output-changing fix; no owner decision recorded |

Read from the review page (rounds 1, 2 and 3) and the owner's saved answers of 2026-11-24 and 2026-11-25. Both are private and outside this repository
(the answers are in `C:\opf-work\t\review-answers.md` on the supervisor's Windows computer), so this page is the record. Program:
[README.md](README.md); items: [burndown.md](burndown.md).

Who decided:

- **Owner, 2026-11-24**: the owner picked this option (or, for a change, made this call) on the review page.
- **Owner, 2026-11-25**: the owner answered this question on the review page between 16:05 and 16:17 UTC, after the supervisor had taken
  the recommended option. Every one of these answers is the option already taken, except the release question R1, where he chose
  "nothing may be cut".
- **Supervisor, 2026-11-25, on the owner's delegation; he can overrule**: the owner had not answered, so the option the review marks as
  recommended is taken. On 2026-11-25 the owner said to start now and that the supervisor "can make good decisions for open items too".
- **Owner, 2026-11-25, said in the analysis session**: the owner gave this answer in the session that wrote the review and the design
  notes, and that session passed it on. The supervisor did not hear it at the source; the owner's words are quoted as that session
  quoted them.
- **Owner, 2026-11-25, to the supervisor**: the owner said this in the supervisor's own session. His words are quoted exactly.

An overruled decision changes its row here and the item that depends on it. Where a later round replaced a decision of an earlier round,
only the later one is kept, with a line saying what it replaced. The review page numbered its release as 0.36; it is 0.37.0 here (see the
README). Option labels are the review's, shortened.

## Calls on changes

| Change | Owner's call, 2026-11-24 | Item |
| --- | --- | --- |
| CR 7, document id | Keep | FR-01 |
| CR 6, item and row ids | Keep | FR-02 |
| opf#1297, links to a slide | Keep (kept as `slide:<id>`) | FR-03 |
| CR 1, data sources | Change, twice (round 3 is the result) | FR-04 |
| CR 3, trace a number to its source | Keep | FR-04 |
| CR 2, typed columns | Keep | FR-05 |
| CR 4, computed metric | Change (round 2 is the result) | FR-06 |
| CR 5, gauge, bullet, heatmap | Change (round 2 is the result) | FR-07 |
| CR 11, embed | Change (round 2 is the result) | FR-08 |
| CR 14, variable limits | Change (answered: it belongs to variables) | FR-09 |
| CR 15, translations | Keep | FR-10 |
| CR 8 (slide templates and brand kits), CR 10, CR 13, CR 17 | Change, each moved to a study | Not in 0.37.0 |
| CR 9, CR 12, CR 16 | Cut, each to an issue (opf#1433, opf#1434, opf#1435) | Not in 0.37.0 |

## FR-01: CR 7, the document id

Owner's call: Keep, with every recommended answer. No note.

| Question | Options | Answer | Who |
| --- | --- | --- | --- |
| `cr7-form`: What is the id, and who mints it? | Opaque string, hosts and `opf create` mint (recommended); a UUID; a URL | Opaque string; core never mints one | Owner, 2026-11-24 |
| `cr7-copy`: When does a copy get a new id? | Same deck keeps it, a new deck gets a new one (recommended); never changes | Keep on save, export, import and publish; new on duplicate, fork and fill | Owner, 2026-11-24 |
| `cr7-trust`: May a host trust the id of an imported file? | No, the docs call it a claim (recommended); say nothing | Claim, not a credential | Owner, 2026-11-24 |

## FR-02: CR 6, ids on items, bullets, events and rows

Owner's call: Keep, with every recommended answer. No note.

| Question | Options | Answer | Who |
| --- | --- | --- | --- |
| `cr6-row`: Where does a table row's id go? | A row object `{ id, cells }` beside the array form (recommended); a parallel `rowIds` array; a key column | Row object | Owner, 2026-11-24 |
| `cr6-scope`: Is an id unique in its list or the whole deck? | The whole deck, one namespace with slides and blocks (recommended); its own list | Whole deck | Owner, 2026-11-24 |
| `cr6-assign`: Does `assignIds` turn every string item into an object? | Only when asked, `{ items: true }` (recommended); always | Only when asked | Owner, 2026-11-24 |
| `cr6-mint`: How are ids minted? | Ordered by default, random where people co-edit (recommended); always random | Ordered by default; a host passes `generate` | Owner, 2026-11-24 |
| `cr6-extra`: Which arrays get ids beyond the three asked for? | Timeline events too, not dataset or chart rows (recommended); only what was asked; dataset and chart rows as well | Timeline events too | Owner, 2026-11-24 |

## FR-03: opf#1297, links to a slide

Owner's call: Keep (answered as `slide:<id>`). Owner's note, quoted exactly: "does our opf editor and viewer components support the links
too?" Answered in round 2: web, mail and phone links work in the preview, PDF, PowerPoint and the editor; `slide:` links need work on
every surface, listed in FR-03; the presenter has a bug where a click on a link also changes slides.

| Question | Options | Answer | Who |
| --- | --- | --- | --- |
| `links-in`: Is it in, and how is the target spelled? | In, `slide:<id>` (recommended); in, `#<id>`; not in 0.37.0 | In, spelled `slide:<id>` | Owner, 2026-11-24 |
| `links-comments`: Does exporting comments to PowerPoint come with it? | No, it waits for comment anchors (recommended); yes | No | Owner, 2026-11-24 |
| Round 2: When is the presenter's double action fixed? | Now, as its own small pull request (recommended); with `slide:` links | Done before the question was answered: the editor's presenter was fixed in 0.36.0 (opf#1449). The web player had the same defect and is fixed inside FR-03, in the click handling the slide links use. The owner then answered `links-presenter` with the same option | Owner, 2026-11-25 |
| Built: is a link to a hidden slide valid? | Yes; an error | Yes. PowerPoint and the editor's presenter follow it, the web player does not | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: may a slide that others link to be deleted? | The slide manager refuses; it deletes and leaves dead links | The editor's slide manager refuses and names the linking slides | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Owner's note of 2026-11-25, quoted exactly: "do the links work in our preview/viewer components in the opf repo? ideally yes" | Follow links in the viewers' read-only slide view; leave it to Present | They do in the preview, PDF, PowerPoint, the editor's presenter and the web player. The read-only slide view of the MCP viewer and of the editor gets it as a follow-up under FR-03 | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |

## FR-04: CR 1 with CR 3, data sources and a flat dataset

Owner's call on CR 1: Change, twice. Owner's notes, quoted exactly. First (round 1 card):

> so I'd rather have an official datasources key with an object of datasource connector objects than an 'extensions' object. The datasets can have a key named 'source' that is a datasource object or one of the reusable sources defined in datasources. Something like that... try it again... or pitch me on extensions if that's better. Also retrieved should accept datetime or date. Also I don't know what rev is.

Second (round 2 card):

> I don't like source.src... like under datasets.revenue.source.src...
> can we try:
> datasets.revenue.columns
> datasets.revenue.datasource = {} || ""
> datasets.revenue.query = ""
> datasets.revenue.retrieved =
>
> whatever something like that think it through again

Owner's call on CR 3: Keep, with every recommended answer. No note. CR 3's five keys land on the dataset and the data source as round 3
says (`license` moves to the data source; `queryLanguage` is dropped because the connector already says it).

Round 2 decisions the owner answered (the card was then replaced by round 3, which keeps their outcomes):

| Question | Answer | Who |
| --- | --- | --- |
| `ds-official`: An official `datasources` key, not `extensions` | Official root `datasources` map; connector settings a host owns go in the data source's `extensions` | Owner, 2026-11-24 |
| `ds-name`: the key that names the place | `src` (stays a key on the data source, no longer under `source`) | Owner, 2026-11-24 |
| `ds-rev`: what `rev` is called | `version`, a free string the source system gives its snapshot; it sits on the dataset | Owner, 2026-11-24 |
| `ds-split`: how the keys divide | Split: where and the terms on the data source; what, when and by whom on the dataset | Owner, 2026-11-24 |

The option texts of the four round 2 decisions are not on the saved page (round 3 replaced the card); the answers above are read from
their keys and from the round 3 card, which says it follows them ("`rev` stays, as `version`, as you chose").

Replaced, not kept: round 1's "Add `Dataset.id` as asked?" (recommended: no, put `id` and `rev` on the source) and the `datasource:`
prefix of round 2 (the owner's second note wins: a string is a bare id, as `"dataset": "revenue"` is in a chart).

Round 3 decisions:

| Question | Options | Answer | Who |
| --- | --- | --- | --- |
| What does a string `datasource` mean? | Only an id in `datasources` (recommended); an id if one matches, else a path or URL | Only an id; a file or URL is an object, `{ "src": "./revenue.csv" }` | Owner, 2026-11-25 (`ds3-string`) |
| Do `sheet` and `range` stay as their own keys? | No, a workbook's `query` is the sheet and range (recommended); yes | No; `"query": "FY26!A1:C13"`, `opf fix` rewrites | Owner, 2026-11-25, said in the analysis session ("go with your recommendations for the four open details"); taken by the supervisor before that |
| What happens to `source.fields`? | Drop it (recommended); move it to each column as `field` | Drop it | Owner, 2026-11-25, said in the analysis session (the same sentence); taken by the supervisor before that |
| Can a chart's inline data name a data source too? | Yes, with the same keys (recommended); no, it must be a dataset | Yes, same keys | Owner, 2026-11-25 (`ds3-inline`) |
| Owner's note of 2026-11-25, quoted exactly: "will we always have a query? what about if there's a CSV or data in the JSON" | `query` optional; `query` required | Optional. A CSV file, or rows typed into the deck, need none; `query` is only what was asked of a source that takes a question (SQL, a sheet and range, an API call) | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |

CR 3 decisions:

| Question | Options | Answer | Who |
| --- | --- | --- | --- |
| `cr3-hash`: What does `sha256` cover? | The source file's bytes as retrieved (recommended); the rows in the deck | The source file's bytes | Owner, 2026-11-24 |
| `cr3-transform`: A separate hash of the transform? | No, `query` holds the text (recommended); yes | No | Owner, 2026-11-24 |
| `cr3-generator`: What shape is `generator`? | `{ type: "human" \| "model", name }` (recommended); the bare word | The object; the key is `type` (the owner, 2026-11-25, said in the analysis session; it was `kind`) | Owner, 2026-11-24 |
| `cr3-refresh-every`: What is the key for how often a data source is meant to be refreshed? | `refreshEvery` (recommended); keep `refresh` | `refreshEvery`, an ISO 8601 duration as before (the owner, 2026-11-25, said in the analysis session; the key-names study, finding A5) | Owner, 2026-11-25 |

## FR-05: CR 2, typed columns

Owner's call: Keep, with every recommended answer. No note.

| Question | Options | Answer | Who |
| --- | --- | --- | --- |
| `cr2-role`: Does `role` have the value `temporal`? | No, `dimension` and `measure` (recommended); yes, three values | No; time is `type: "date"` with `role: "dimension"` | Owner, 2026-11-24 |
| `cr2-unit`: What does `unit` do? | A label engines never print (recommended); engines print it | A label; `format` alone draws the number | Owner, 2026-11-24 |
| Built: which category is the cell rule in, and what may its fix do? | A format error; a content warning with a safe fix | `opf/data-cell-type` is a warning in `content`: at most five findings per column, then one for the column. Its fix stores a strict decimal string as a number and a number in a text column as text, never changes the declared type, and runs only with `opf fix --audits` | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: what counts as a number, and as a date? | Anything a chart can plot; a strict kind | A `number` cell is a finite number, so `"12"` warns. A `date` cell is an ISO 8601 date or date-time. A `date` category column is time ordered when its labels run forward; `text` and `boolean` never are | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: where do the three keys live in a PowerPoint file? | In the data records, as authored; in a side record an older importer skips | In the data records, as authored. An importer of an older release does not restore such a record and imports the values the charts and tables show (the owner on 2026-11-25: no compatibility work for older importers) | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: does `opf ingest --dataset` declare columns? | Yes, from the cells; no | Yes: it declares what it can tell from the cells and stores typed cells as that type; a column it cannot tell stays a plain string, and a column that already exists keeps its declaration | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |

## FR-06: CR 4, a metric computed from data

Owner's call: Change. Owner's note, quoted exactly: "delta is intrinsically tied to the metric try to redo this metric schema with that
in mind. also delta is optional". Round 2 is the result: one data link computes the value and the change.

Round 1 answers that still stand, restated on the round 2 card:

| Question | Answer | Who |
| --- | --- | --- |
| `cr4-shape`: One binding shape for metric and variable, or two? | One shape for both (`{ dataset, field, aggregate, filter }`) | Owner, 2026-11-24 |
| `cr4-filter`: What is a filter? | A list of `{ field, op, value }`; no expression string | Owner, 2026-11-24 |
| `cr4-literal`: Does a bound metric keep its literal? | Yes, as the last computed value | Owner, 2026-11-24 |

Replaced: `cr4-delta` (owner: "a second binding on the metric"; recommended was a bound variable). The note moved the change inside the
metric's one data link, so the round 2 `delta` key inside `data` replaces both options.

Round 2 decisions:

| Question | Options | Answer | Who |
| --- | --- | --- | --- |
| What is the link called? | `data` (recommended); `bind` | `data` (a chart already names its rows `data`) | Owner, 2026-11-25 (`m-key`) |
| Which ways of computing the change? | All three: previous row, baseline filter, column (recommended); only previous; only a column | All three, and a fourth from his note, quoted exactly: "all three, but fixed value/constant too?" The change can also compare with a fixed number, `compare: { value }` | Owner, 2026-11-25 (`m-delta`); the key's name by the supervisor |
| When a refresh flips the sign, who decides good or bad? | `better: "up" \| "down"` (recommended); keep only `sentiment` | `better`; an explicit `sentiment` still wins | Owner, 2026-11-25 (`m-better`) |
| Does the arrow follow the computed change? | Yes, when `trend` is not typed (recommended); no | Yes | Owner, 2026-11-25 (`m-trend`) |
| Built: a number format on the metric | Only the linked column's format; a `format` on the metric too | `metric.format`, for any metric whose `value` is a number, with or without a link. The metric's format wins over the linked column's, which wins over today's number rules | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: which rows are "first", "last" and "previous"? | Dataset order; sorted by a date column | Dataset order: the rows as the deck holds them. `min` and `max` in a column typed `date` read time labels by their time order | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: when the link does not give a number | An error; a warning, and the written number is drawn | Warnings, and the written number is drawn: `opf/metric-data-aggregate` (the column refuses the aggregate), `opf/metric-data-empty` (no row or no usable cell), `opf/metric-data-delta` (the change cannot be computed; the value is still drawn). An unknown dataset or column stays an error | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: a unit printed twice | Nothing; a warning | The warning `opf/metric-unit-repeated` when the number format already writes the unit as a prefix or suffix | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: the stored numbers | Full precision; rounded | `value` and `delta` are stored with 12 significant digits, so a computed 2/9 is 0.222222222222. They are a cache for readers that do not compute; the link recomputes them | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: what PowerPoint holds | Only the drawn text; a record of the link | Native text for the value and the change, and a record that restores the link on import while both are as written. A retyped value or change imports as typed with `metric-data-dropped`, which names what was edited; a retyped label or title keeps the link. Measured in PowerPoint on 2026-11-26 | Supervisor, 2026-11-26, on the owner's delegation; he can overrule |
| Built: the MCP package's bundled documentation passed its size limit | Raise the limit to 3% above the measured size; cut documentation | Raised to 1,542,000 bytes (measured 1,496,616 with the computed metric documented; the limit was 1,482,000). Every 0.37.0 item documents a new part of the format | Supervisor, 2026-11-26, on the owner's delegation; he can overrule |

## FR-07: CR 5, table color scale, bands and bullet, gauge

Owner's call: Change. Owner's note, in short (it names the tool that sent the request, which is left out here): he has not built or
reviewed that tool yet, so go with what is best for OPF, ignore the tool's own shapes and borrow any good ideas it has. Round 2 is the
result.

Round 1 answers, and what became of them:

| Question | Answer | What round 2 did | Who |
| --- | --- | --- | --- |
| `cr5-export`: What does each type become in PowerPoint? | Native parts, editable | Kept and made exact: the color scale is a native table with cell fills, the bullet a native bar chart with a target marker series, the gauge native `blockArc` shapes plus text (not a doughnut) | Owner, 2026-11-24 |
| `cr5-which`: Which of the three are in 0.37.0? | All three, built in order and cut from the end | Kept: built heatmap (color scale), bullet, gauge. The cutting half no longer applies: on 2026-11-25 the owner chose "nothing may be cut" (R1) | Owner, 2026-11-24 and 2026-11-25 |
| `cr5-contract`: Whose data shape wins? | "Use the shapes shown here" (the requesting tool adapts) | Replaced by the note: take what is best for OPF; no question to the requesting tool first | Owner, 2026-11-24 |

Round 2 decisions:

| Question | Options | Answer | Who |
| --- | --- | --- | --- |
| Is a heatmap a chart type or a table option? | A table option, `colorScale` (recommended); a chart type that exports as a table | Table option | Owner, 2026-11-25 (`c-heatmap`) |
| Are bands a bullet feature or a feature of every value axis? | Every bar, column, line and area chart (recommended); bullet only | Every bar, column, line and area chart. The owner first asked for the question to be explained ("I don't understand the question. Explain it and make a great recommendation"), then answered it: "go with any chart for bands" | Owner, 2026-11-25, said in the analysis session; taken by the supervisor before that |
| Is "bullet" its own type? | Yes, `type: "bullet"` (recommended); no, authors compose it | Yes | Owner, 2026-11-25 (`c-bullet`) |
| Is a gauge a chart type or a way to draw a metric? | A metric with a `scale`, drawn on an arc (recommended); a chart type | A metric with a scale | Owner, 2026-11-25 (`c-gauge`) |
| Built, color scale: which text color on a shaded cell? | The design's rule (the scheme's text color, or its inverse past a lightness limit); the engines' existing rule for text on a filled cell | The scheme's text color when it reaches 4.5:1 on the fill, else the scheme's background color when it does, else black or white. The design's rule fell below 4.5:1 on the strongest fill in four color schemes; the background step lets the PowerPoint export write the text as a theme color. Lowest ratio over every theme, scheme and variant: 4.58:1 | Supervisor, 2026-11-25, on the owner's delegation, shown to the owner as pictures on 2026-11-26; he can overrule |
| Built, color scale: what range does a diverging scale span when no end is pinned? | Each side its own span; one span, symmetric around the center | Symmetric: equal distances from the center get equal strength, so a lone -1% beside +12% is pale. A pinned `min` or `max` still fixes that end | Supervisor, 2026-11-25, on the owner's delegation, shown to the owner as pictures on 2026-11-26 (own span against symmetric); he can overrule |
| Built, color scale: how are the scale's colors written? | `from`, `mid` and `to`; one list `colors` of two or three scheme names, low to high | `colors`: two names make a sequential scale, three a diverging one through the middle name; default `["surface", "primary"]`; `center` is valid only with three. `from`, `mid` and `to` are gone, with no alias (key-names study, decision `k-colors`) | Supervisor, 2026-11-25, on the owner's delegation, shown to the owner as pictures on 2026-11-26; he can overrule |
| Built, bands: where do band labels go when they do not fit inside their bands? | The legend (as built); beside the plot first (a gutter past a stripe chart's end, a row above a strip chart), then the legend | Beside the plot first, then the legend when another part of the chart uses that side, two labels would overlap, a strip's label is wider than its strip, or the gutter (row) would take more than 22% of the width (12% of the height). With it, a stacked chart's series names start past the plot's end, so the bands end before them. PowerPoint keeps the labels where the file puts them (native check 2026-11-26). Shown to the owner as pictures | Supervisor, 2026-11-26, on the owner's delegation; he can overrule |
| Built, bands: how do marks stay apart from the bands? (replaces round 2's check that a band keeps 80% of a mark's contrast against the surface, which the neutrals at 1.75, 1.45 and 1.25 cannot meet) | (3a) a highlight's muted color at 1.5:1 from the chart's strongest band, away from the surface; (3b) colored marks told from the neutral bands by their color, every default series color at least 0.05 from every default band in OKLab distance; keep the 80% rule | (3a) and (3b). The muted color of a highlighted chart with bands is the scheme's text mixed into the surface (OKLab) to 1.5:1 from its strongest band (about 2.6:1 against the surface with default bands; core `chartBandMutedColor`, both engines); a chart without bands keeps its muted color. Checks (1), bands 1.15:1 apart, and (2), a band label 4.5:1 on its band, stand | Supervisor, 2026-11-26, on the owner's delegation; he can overrule |
| Built, gauge: how is the value arc told from the track and the bands? (replaces the check that the value arc keeps 3:1 luminance contrast against them, which 126 of 168 theme, scheme and variant combinations miss) | 3:1 luminance; color distance | By its color: the value arc at least 0.08 from the track and every default band in OKLab distance, over every theme, scheme and variant (lowest 0.076, forest-green dark2 over its darkest neutral, in all three themes: reported, colors left as they are); the lowest luminance contrast is printed as information; the target line keeps 3:1 against the surface (lowest 7.09:1) | Supervisor, 2026-11-26, on the owner's delegation; he can overrule |
| Built, gauge: where does the value stand, and how near the arc? | In the bowl when it fits at the size it has under the arc, else under the arc | In the bowl when every line above the arc's center line keeps an eighth of the radius from the track's inner edge (round 1 had a twelfth) and nothing below the center line meets an end's label; else under the arc and its end labels | Supervisor, 2026-11-26 (the eighth); the rest analysis, confirmed |
| Built, gauge: what sets the text's size? The owner on the merged gauge (2026-11-26): "The gauges text looks too small with one gauge and maybe too big and located a little low when there are three gauges" | The metric's own size, placed against the arc (as merged); the arc's size | The arc: the value at up to 0.42 of the arc's outer radius in its bowl (the largest size that fits there, shrinking for a long value down to the floor), the label, description, change and trend by the metric's proportions, and the arc as large as its region allows with that text; under the arc only as the last resort, at up to 0.3 of the radius. One gauge now draws a 134 px value in a 640 px arc; three side by side keep their cell-wide arcs with each value in its bowl | Owner's feedback, the supervisor's rule; built and shown to the owner as pictures, approved by him on 2026-11-26 |
| Built, gauge: the target's native form | A connector (`p:cxnSp`); a straight line shape | A straight line shape (`p:sp`, preset `line`): it is drawn the same, the metric's tags and import read shapes, and nothing is glued to it | Builder, 2026-11-26; he can overrule |
| Built, gauge: right to left | Follow the bar chart's value axis | The arc runs from `min` at the left to `max` at the right in a right-to-left deck, as a bar chart's value axis does (only column, line and area charts reverse their category axis) | Analysis, confirmed by the build |

## FR-08: CR 11, embed

Owner's call: Change. Owner's note, quoted exactly: "work on the schema a bit, I like embed and src and title and aspectRatio I don't get
poster". Round 2 is the result (`poster` becomes an optional `preview`).

| Question | Options | Answer | Who |
| --- | --- | --- | --- |
| `cr11-video`: How does it differ from an online video? | A separate kind (recommended); one kind for both | Separate: video plays media, embed shows a page | Owner, 2026-11-24 |
| Round 2: What about the picture for static outputs? | Optional, named `preview` (recommended); drop it; keep the name `poster` | Optional `preview`; without it a generated card | Owner, 2026-11-25 (`e-preview`) |
| Round 2: Build it in 0.37 without waiting for the request text? | Yes, with this schema (recommended); wait for the text | Yes, with this schema | Owner, 2026-11-25 (`e-release`) |
| Built: a secret in an embed's address | A rule of its own with its own test; the test a data source's `src` takes | The warning `opf/embed-credentials` (category `content`), with the one test core has (`credentialInSrc`): a user name with a password, or a query parameter named like a secret. A user name alone is not a secret, as for a data source | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: a `preview` that names no asset | A new rule; the existing one | The existing error `opf/asset-reference` | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: where may a page go live? | Wherever the presenter runs; only where the host says so | Only where a host passes `embeds` to the presenter or the workspace, and never for a page of the host's own origin. The MCP viewer passes nothing, so it never loads a page | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: what PowerPoint holds | One linked picture always; a picture or native shapes | The preview as a linked picture, or without one the card as a group of native shapes and text, every part linked to `src`. A record beside it restores the embed while the link, the picture and the card's title text are unchanged; after such an edit the slide imports what is there, with `embed-provenance-changed` | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: the card | Badge, title and site name at the top left, at fixed sizes; centered and growing with the card | As built: at the top left. The supervisor finds it empty on a large frame; a centered version that grows with the card follows as its own change and the owner picks from pictures | Supervisor, 2026-11-25; the owner decides from the pictures |
| Built: the MCP viewer went under its headroom floor (983,918 bytes under the 10 MiB message limit; the floor is 1,000,000) | Make the viewer smaller first and hold every remaining change; lower the floor for good; lower it while the changes land and make the viewer smaller before the release | The third: the floor is 800,000 from this change on, opf#1516 makes the viewer smaller, and 0.37.0 is not released until the floor is 1,000,000 again. Every remaining format change passes the old floor by itself (the table color scale alone: 992,838) | Supervisor, 2026-11-26, on the owner's delegation; he can overrule |
| Built: the floor after opf#1516 | Keep 800,000; 1,000,000 again | 1,000,000 again since opf#1516: its build-time changes, each proven identical, took `main` at a0421001c from 9,501,842 frame bytes (983,918 of headroom) to 9,216,573 (1,269,187) | Supervisor, 2026-11-26 |

Replaced: round 1's `cr11-in` (owner: "only if the request text arrives before the schema work starts"). Round 2 asks the question again
because the owner has now reviewed the schema himself. The supervisor took its recommended answer, which took embed from "wait" to
"build"; the owner confirmed it on 2026-11-25, with the optional `preview`.

## FR-09: CR 14, limits on a variable's value

Owner's call: Change. Owner's note, quoted exactly: "is this part of slideTemplates? or layouts? or variables? I like the idea I'm just
confused". Answered in round 2: it is variables (`maxLength`, `maxLines` and `maxItems` sit on a variable's declaration); layouts only
matter because `maxLines` is measured where the variable is drawn.

| Question | Options | Answer | Who |
| --- | --- | --- | --- |
| `cr14-count`: What does `maxLength` count? | Characters as a reader sees them (recommended); code units | Characters as a reader sees them (grapheme clusters) | Owner, 2026-11-24 |
| `cr14-lines`: Where is `maxLines` checked? | By composition, at each place the variable is drawn (recommended); by validate | Composition | Owner, 2026-11-24 |
| Round 2: Does it ship in 0.37, ahead of slide templates? | Yes, it works with today's deck templates (recommended); no, move it with slide templates | Yes (the review's option key for this answer is `036`, the old release number) | Owner, 2026-11-25 (`c14-release`) |
| Built: which category is the rule in? | One rule in `layout`; two rules, one in `format` | One rule, `opf/variable-overflow`, in `layout`: `validate({ only: ['format'] })` does not report it | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: which value is measured? | The value given, else the declared value, else the example; the example never | The value given to the check, else the declared `value`, else the `example`; a type sample is never measured | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: where is `maxLines` measured? | Titles, subtitles, tags, text blocks and list entries; every text | A title, a subtitle, a tag, a text block or a list entry; inside longer text, the lines the variable's own characters occupy; not a table cell, a chart label or text in a shape | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: does `opf fill` refuse an overflowing value? | Warn and write; refuse | It warns per record (stderr and `fill.overflow`) and still writes, because the finding is a warning. The review's example said a template "refuses" a long headline | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: a limit on the wrong kind of variable | A schema error; a warning | A schema error, with one invalid conformance case | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: the lean MCP Worker passed its unminified size ceiling | Raise both byte ceilings to 3% above the measured size; cut code from the bundle | Raised: 7,791,000 unminified and 4,953,000 minified (measured 7,563,294 and 4,808,255; gzip 1,267,042 under its 1,300,000). Every 0.37.0 item adds validator code; an item that passes a ceiling reports its sizes first | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |

## FR-10: CR 15, translations and localized date names

Owner's call: Keep, with every recommended answer. No note.

| Question | Options | Answer | Who |
| --- | --- | --- | --- |
| `cr15-locale`: Add a `locale` field as asked? | No, a subtag on `language` says it (recommended); yes | No | Owner, 2026-11-24 |
| `cr15-pick`: Which language selects a translation? | The language where the variable is drawn, slide else deck (recommended); always the deck's | Where it is drawn | Owner, 2026-11-24 |
| `cr15-names`: Where do month and weekday names come from? | A generated table, measured before it is committed (recommended); the runtime's own data | A generated table | Owner, 2026-11-24 |
| Built: which language does a deck's header or footer take? | The deck's on every slide; the slide's | The slide's: a slide in another language than the deck's draws the deck's header and footer resolved in its own language, so a translated call to action and a date read in the language of the slide they stand on | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: how far does a translation fall back? | Only by removing subtags (`zh-TW` uses `zh`); also to a related language | Only by removing subtags, ignoring case. A language read from the text selects nothing; only a declared language does | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: what does `opf fill` do with translations? | Keep them; remove them when a value is given | A value given without translations removes them and the report says so; a date's formats stay; a record may give `{ value, translations }` | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: a date with no format | Always `MMMM d, yyyy`; the language's own long pattern | The language's long pattern ("5. März 2026", "5 March 2026" in British English). United States English and a deck with no language keep `MMMM d, yyyy`; a footer date with no `dateFormat` keeps `M/d/yyyy` | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: a current date in PowerPoint | A field in the deck's language; a field in the language of its slide, else fixed text | A native field only where PowerPoint shows what OPF draws in the language of that slide; otherwise the date is fixed text with `furniture-date-fixed`. An English field is no longer used for a pattern with names in a deck whose names are not English | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: what does PowerPoint hold of a translation? | Nothing stored; a record of every translation | Nothing. Measured on 2026-11-25: content variables do not come back from PowerPoint; the export holds each slide's resolved text, and import returns that text. A translated deck exports the text of each slide's language | Supervisor, 2026-11-25, on the owner's delegation; he can overrule |
| Built: the lean MCP Worker passed its minified size ceiling | Raise the three ceilings to 3% above the measured size; keep the date table out of the hosted server | Raised: 7,994,000 unminified, 5,115,000 minified and 1,339,000 gzip (measured 7,760,793, 4,965,191 and 1,299,800). The hosted server draws slides, so it draws dates and needs the table | Supervisor, 2026-11-26, on the owner's delegation; he can overrule |

## Not in 0.37.0: the owner's notes, for the record

Quoted exactly; none of these is built here.

- CR 8, slide templates (study, 0.38): "we need to reconcile this with narrative/beats in addition to the layouts. I'm not saying no I'm
  just not sure yet. create a standalone artifact analyzing all of this with pros/cons then this review decision thing in that. "
- CR 8, brand kits (study, 0.38): "create a standalone artifact analyzing all of this with pros/cons then this review decision thing in
  that.  I'm not sure we need brand-kit in the opf since we have all the components. Maybe just I'm not deciding here."
- CR 10 (study, 0.38): "create a standalone artifact analyzing all of this with pros/cons then this review decision thing in that. combine it with
  slideTemplate artifact. i'm not sure I want this in 0.36 yet help me decide". Its round 1 answers were `cr10-count` range,
  `cr10-evidence` both, `cr10-where` fields.
- CR 13 (study, 0.38): "this is good but it needs it's own artifact that I can study before I consider it final." Its round 1 answers were
  `cr13-stale` pass and `cr13-tokens` unbound.
- CR 17 (study, folded into the brand study): "i mean this is a great idea but it's part of the brand-kit proposal not a standalone issue, add
  it in over there"
- CR 9 (cut, opf#1433): "cut from v0.36... move this into an open issue as an idea"
- CR 12 (cut, opf#1434): "put this into an issue to study further for if support in OPF is necessary. cut from 0.36 for now"
- CR 16 (cut, opf#1435): "put this into an issue for future consideration beyond 0.36"

## The release itself: eight decisions

Round 1 left these unanswered. The owner's decisions of 2026-11-24 settled two (R3 and R5), as the plan page says. On 2026-11-25 he
answered R1, R2, R6 and R7 on the review page and confirmed R3 and R5; R4 and R8 are still the supervisor's.

| # | Question | Options | Answer | Who |
| --- | --- | --- | --- | --- |
| R1 | How does one release stay shippable? | One release with a cut order agreed now (recommended); one release, nothing may be cut; back to three releases | One release, nothing may be cut: 0.37.0 ships when every item is done, and a change PowerPoint does not accept is fixed before the release. This replaces the supervisor's answer of the same day (one release with a cut order) | Owner, 2026-11-25 (`r-one`) |
| R2 | Where does the work land while it is built? | On `main`, each change whole, in order (recommended); on an integration branch | On `main`, each change whole, in the order of the README | Owner, 2026-11-25 (`r-land`) |
| R3 | Do the layout sweep's drawing changes ride with the format changes? | Yes, they ride along (recommended in the review); no, they take a minor of their own first | No: the sweep and the other post-0.35.1 fixes ship first as 0.36.0, and the format changes are 0.37.0 | Owner, 2026-11-24 |
| R4 | Do the breaking proposals that wait for a minor ride along? | No, apart from CR 1's flat dataset, 0.37.0 only adds (recommended); take the six-column grid; take both | No. Decide the fill vocabulary (opf#1275) and the six-column grid (opf#1281) later, build neither here. Later the same day the owner added one more breaking set: the renames of released keys from the key-name study ([below](#key-names-the-study-of-2026-11-25)), each with an `opf fix` rewrite | Owner, 2026-11-25, said in the analysis session (one of "the four open details"); the renames: Owner, 2026-11-25, to the supervisor |
| R5 | Do the schema identifiers move to openpresentation.com? | Move, with a safe fix; keep them on openpresentation.org (recommended); accept both | They stay on openpresentation.org. No `$schema` fix, no document changes | Owner, 2026-11-24 (his product split) |
| R6 | STORYD's launch also expects editor features. Are they part of 0.37.0? | A parallel track, comment anchors designed alongside CR 6 (recommended); all in 0.37.0; none | A parallel track in the cloud-editor program; only the anchor design rides with FR-02 | Owner, 2026-11-25 (`r-wave`) |
| R7 | Merge the governance and conformance branch before any of this? | Yes, first (recommended); later | Yes, first. Already merged as opf#1419 on 2026-11-24, with the sentence that Data Advantage holds the names and neither is a registered trademark. Every item adds its cases to that suite | Supervisor, on the owner's go-ahead of 2026-11-24 for good pull requests in the plan; done |
| R8 | What does a 0.36 reader say about a 0.37 document? | The validator names the release a field needs (recommended); a version field in documents; nothing | Changed while planning the build: a released validator cannot know the keys of a later release, so from 0.37.0 the unknown-key finding names the validator's own version and says a later release may define the key (FR-11). A table of the keys 0.37.0 adds, shipped in a 0.36.x patch, only if the owner asks for it. No version field | Owner, 2026-11-25, said in the analysis session (one of "the four open details"); taken by the supervisor before that |

R8 is item FR-11 in the burndown. With the answers given in the analysis session, no question of the review is open.

## Key names: the study of 2026-11-25

On 2026-11-25 the owner asked the analysis session to study the key names and value types of OPF as 0.37.0 plans it, and to have what is
worth fixing fixed at once. His words, as that session passed them on: "yeah this is still pre-v1 so we can update any even niggling
things without penalizing users yet" and "i like all you ideas, give me one more idea set here" (for the background key, which he then
settled with "ok go with appearance"; the font scheme key with "ok go with scriptGroup"). The study's page is private; this table is the
record. Every row is the study's recommended option unless it says otherwise.

Keys that no release has shipped (they cost nothing to change):

| Pick | Change | Lands with |
| --- | --- | --- |
| `k-generator` | A dataset's `generator.kind` is `generator.type` | A pull request of its own, right after FR-04 |
| `k-refresh` | A data source's `refresh` is `refreshEvery` | The same pull request |
| `k-colors` | A table color scale takes one list, `colors`, of two or three colors | FR-07, part 1 |
| `k-gauge` | The key that draws a metric on an arc is `gauge` (the design called it `scale`) | FR-07, part 3 |
| `k-metric-format` | A metric gets a number `format` of its own, and a rule that finds a unit typed both in the value and in `unit` | FR-06 |

Keys that 0.36.0 ships. These renames are breaking; `opf fix` rewrites every one, and no slide draws differently:

| Pick | Change |
| --- | --- |
| `k-family` | A font scheme's `languageFamily` is `scriptGroup`, with the values `latin`, `eastAsian` and `complexScript`; the short `ea` and `cs` go |
| `k-anchor` | A table cell style's `verticalAlign` is `anchor`, with the same values. Reversed in 0.38.0: text up and down is `verticalAlign` again, on shapes and overlays too ([FR-15](#fr-15-one-anchor-for-placement-verticalalign-for-text)) |
| `k-org` | A speaker's `organizationId` is `organization`; it still names an organization of the deck |
| `k-fontsize` | A composition's `minFontSize` and `maxFontSize` are `minFontSizePx` and `maxFontSizePx` |
| `k-reflink` | A reference's `url` is `link`, checked as a web, mail or phone link |
| `n-tone` | A picture or gradient background's `tone` is `appearance`; the deck's own `tone` (its voice) stays |
| `n-line` | A combo chart's `line` is `lineSeries` |
| `n-dash` | A chart reference line's `dash` takes the eleven preset names a stroke's `dash` takes. This one only adds values |

Who: Owner, 2026-11-25, said in the analysis session, for every pick. The renames of released keys went against his answer to R4 of the
same day, so the supervisor asked him. Owner, 2026-11-25, to the supervisor: "Yes do the renames I asked the analysis agent to send over
the final details". They are one pull request and land late in 0.37.0, after the items that touch the same files.

## Calls outside the review

| Subject | Call | Who |
| --- | --- | --- |
| Files written by 0.37.0 and importers of an older release | No compatibility work. A PowerPoint file stores the current form of every record and key, and nothing is shaped so that a released 0.36 importer can read it. `opf fix` rewrites stay, because they are how OPF's own examples, gallery records, documents and sites move to the new names | Owner, 2026-11-25, to the supervisor: "We don't need to worry about backwards compatibility since we don't have existing users just yet all our stuff updated", and "Like all our docs and examples and tutorials and we pages etc" |
| The rule `opf/straight-quotes` | Removed outright (opf#1483), not switched off: it was the only rule that questioned valid characters in an author's text. The owner asked what the note meant and then said: "it seems like it's overfunctioning to question valid characters in the content of opf text value strings" | The remark: Owner, 2026-11-25, to the supervisor. Removing the rule, not making it an option: Supervisor, 2026-11-25; he can overrule |

## 0.38.0

Decisions about where the items of Report 1 of the decks study are built and tracked.

| Subject | Call | Who |
| --- | --- | --- |
| Where F3, F8 and F19 are built | The study files F3, F8 and F19 under "DD + FR". They are built and tracked here (FR-19, FR-20, FR-16), and the engine items E2, E3, E4, E8, E11, V1 and V2 as ordinary issues and pull requests, so the burndown of the design defaults program stays that program's | Supervisor, 2026-12-04, on the owner's delegation; he can overrule |
| F5's weights | They land in phase 1 (the study put them in phase 2). `fontWeight` draws the nearest face the pack has and reports a substitution, so the pack's new cuts (design defaults DD-03) work with no further change | Supervisor, 2026-12-04, on the owner's delegation; he can overrule |
| F5's `chip` on the eyebrow | It is left to the title PR (opf#1690), which adds `chip` (`$ref IconChip`) to `TagStyle` (`design.tag.chip`). This replaced the call of 2026-12-04 that put it in FR-12, which did not build it | FR-12 agent, 2026-12-05, on the schema review's recommendation (opf#1626); the owner can overrule |
| FR-13: the weight key's name | `fontWeight`, as `fontSize` and `fontFamily` beside it on a run (the design called it `weight`). Markdown keeps the short span attribute `weight=300` | FR-13 agent, 2026-12-05, as the schema review (opf#1635) recommended; the owner can overrule |
| FR-13: the letter spacing key's name | `letterSpacing` (em of the size, -0.1 to 0.5), on runs, as a block, shape and overlay default and in `design.tag`, beside `lineSpacing` and `paragraphSpacing`, as the schema review (opf#1635) recommended; the definition is `LetterSpacing`. The working name `tracking` was renamed before merge with no alias and no `opf fix` rule, because no release carried it (0.37.1 on npm has no `tracking` key). Markdown writes the span attribute `letterSpacing=0.12` | Codex, on the owner's delegation (not the owner's sign-off), 2026-12-16: "per the recommendations, with letterSpacing"; the owner can overrule |
| FR-13: small capitals | Synthesized: the lower-case letters drawn as capitals at 0.8 of the size, in the preview and in the fit; PowerPoint draws its own (`cap="small"`). The schema review asked that this be recorded; the 0.8 is the agent's call | FR-13 agent, 2026-12-05; the owner can overrule |
| FR-13: `design.tag` size | `fontSize` in points, a run's unit and bounds (any positive size, default 16.5, which is the engine's 22 reference pixels); the design had `size` in reference pixels. A size under the slide's smallest text size is raised to it with the warning `opf/tag-size-raised` | FR-13 agent, 2026-12-05, as the schema review (opf#1635) recommended; the owner can overrule |
| FR-13: `design.tag` resolution | Per field: each of `fontSize`, `fontWeight`, `color`, `letterSpacing` and `caps` takes the first level that sets it (slide, deck, theme, layout record, engine default); a tag run's own keys win | FR-13 agent, 2026-12-05, as the schema review (opf#1635) recommended; the owner can overrule |
| FR-13: letter spacing on joining scripts and stacked text | Dropped with the warning `opf/text-option-ignored` only on text that holds a letter of a joining script (Arabic, Syriac, N'Ko, Mongolian and the like), whose joins letter spacing breaks, and on stacked text; line breaks, symbols, emoji and scripts that do not join (Hebrew, CJK, Thai) keep it. `design.tag.letterSpacing` over a tag in a joining script is dropped the same way; the same rule reports the text keys of an overlay with no text and a slide `design.tag` on a slide with no tag | FR-13 agent, 2026-12-05, as the schema review (opf#1635) recommended; the owner can overrule |
| FR-13: a weight PowerPoint cannot draw | The PPTX writes the family's regular or bold and reports it once per family and weight as `export-lossy` (`feature: "font-weight"`); a named face (the font policy's, or a bundled open family's such as Raleway Light) keeps the weight and is not reported | FR-13 agent, 2026-12-05, as the schema review (opf#1635) recommended; the owner can overrule |
| FR-13: the native Body placeholder | A text block with `lineSpacing`, `paragraphSpacing`, capitals or a weight of its own is exported as positioned text boxes, not into the layout's Body placeholder (`native-body-fallback`), because PowerPoint would rewrap the placeholder and lose them | FR-13 agent, 2026-12-05, as the schema review (opf#1635) recommended; the owner can overrule |
| FR-13: the deck's title weight | Not part of FR-13: a deck-wide title weight belongs with an eventual `design.title` style, which is an open question; a title run's `fontWeight` is the way today. The schema review left it open and asked that it be noted | FR-13 agent, 2026-12-05; the owner can overrule |
| FR-15's names | `composition.place` and a block's `place` (cross axis) and `composition.distribute` (main axis), not the study's `composition.align`: `align` stays the word for text alignment (FR-17), so a block's box and the text inside it are never named alike. `tracks: shared` keeps its name | FR-15 agent, 2026-12-04, from the schema review of opf#1609, on the owner's delegation; he can overrule |
| No FR-15 keys on a layout's composition | A layout's `composition` keeps `gap`, `padding`, `minFontSizePx`, `maxFontSizePx` and `overflow`; it places its regions by their `anchor`. `place`, `distribute` and `tracks` are slide and group keys, and a block's `place` places the only block of a region. A layout key can come later without a break | FR-15 agent, 2026-12-04, from the schema review of opf#1609, on the owner's delegation; he can overrule |
| FR-20: the names | `chart.colorContrast`: `as-written` or `adjust` (not `keep`, which the same descriptions use for "hold 3:1"), and the warning `opf/chart-colors-adjusted` renamed `opf/chart-color-contrast` with no alias, since it names a color drawn as written as well as one adjusted. An unresolved color is its own warning, `opf/chart-color-unresolved` | Supervisor, 2026-12-05, taking the recommendation of the schema review of opf#1627 on the owner's delegation; he can overrule |
| FR-20: colors as written by default | An authored chart color is drawn as written, and `adjust` is the opt-in. No `opf fix` offers `adjust` for older decks and there is no deck-level switch for now (a possible later item); the contrast finding stays a warning | Supervisor, 2026-12-05, taking the recommendation of the schema review of opf#1627 on the owner's delegation; he can overrule |
| FR-20: two tightened rules | A `highlight` must name `series` or `categories` (colors alone are a schema error), and a number format's quotes are strict: an unclosed quote is `number-format-invalid`, which `opf fix` repairs safely by escaping it. The fragment calls the second breaking | Supervisor, 2026-12-05, taking the recommendation of the schema review of opf#1627 on the owner's delegation; he can overrule |
| FR-20: E5 #8 | The reference line of the study's E5 is left out of FR-20: it moves sealed native-acceptance archives and needs its own review. It is opf#1630 | Supervisor, 2026-12-05, taking the recommendation of the schema review of opf#1627 on the owner's delegation; he can overrule |
| FR-20: the contrast backdrop | `opf/chart-color-contrast` measures through the backdrop sources of DD-26 (the card, else the slide background under the chart, a gradient at its least contrasting point); `adjust` still shades against one color. A surface of FR-14 is measured in whichever of opf#1627 and opf#1622 lands second | Supervisor, 2026-12-05, taking the recommendation of the schema review of opf#1627 on the owner's delegation; he can overrule |
| FR-16: the sides of `composition.padding` | Logical: `{ top, bottom, start, end }`, with `start` and `end` mirrored in a right-to-left deck (start is the right side there), as every other layout word is, so a layout record with unequal side insets works in both directions. `left` and `right` are not sides, with no alias. Table cell and shape paddings keep their physical sides | Supervisor, 2026-12-04, on the owner's delegation (the schema review of opf#1611); he can overrule |
| FR-16: the slide's mark | No chip and a fixed size (48 reference pixels) until FR-12. When FR-12 adds `chip`, a slide's chip defaults to none (a group's stays a chip), so this picture does not change | Supervisor, 2026-12-04, on the owner's delegation (the schema review of opf#1611); he can overrule |
| FR-16: `opf/tight-spacing` and 0 | 0 is a choice in either form: neither `padding: 0` nor a side at 0 is reported; a small nonzero inset keeps the warning | Supervisor, 2026-12-04, on the owner's delegation (the schema review of opf#1611); he can overrule |
| FR-16: the organization's logo as the mark | `slide.icon` takes `var:organization.logo.icon` (and the other logo references), its onLight or onDark file chosen for the slide's background. An SVG logo only: a raster logo is `opf/icon-invalid` | Supervisor, 2026-12-04, on the owner's delegation (the schema review of opf#1611); he can overrule |
| FR-16: a deck-wide `headingGap` | None in 0.38.0: it is set per slide or in a layout record, as `gap` and `padding` are. A deck-wide spacing default is one decision for all three keys | Supervisor, 2026-12-04, on the owner's delegation (the schema review of opf#1611); he can overrule |
| Other programs' items | F17 (title-less slides) is the format audit program's item; L3 (and L1, L2, L4, L5) the layout harvest's; I1, I2, I7, X1, X2, F24 and D2 the shapes program's; I3 to I6 and P1 to P7 native testing's. Each is a row in that program's burndown | Supervisor, 2026-12-04, on the owner's delegation; he can overrule |
| The MCP viewer frame's headroom floor | 800,000 bytes while the 0.38.0 format changes land (main at 1559d1777 had 1,059,222 of headroom; FR-13 alone takes about 60 KB), as for 0.37.0. Before the 0.38.0 release the viewer is made smaller with the options in `docs/programs/release-readiness/mcp-viewer-size.md` and the floor goes back to 1,000,000 (opf#1633); the release does not ship under 1,000,000 | Report 1 coordinator, 2026-12-05, on the owner's delegation; he can overrule |
| The floor after opf#1633 | 1,000,000 again: the viewer packs its data tables (build-time, each step proven identical), taking `main` at 61666026e from 9,453,136 frame bytes (1,032,624 of headroom) to 8,805,471 (1,680,289), and `main` with all ten 0.38.0 format pull requests to about 9,137,900 (about 1,347,800 of headroom; `docs/programs/release-readiness/mcp-viewer-size.md`) | opf#1633, 2026-12-16, as the row above asks |

### FR-12: F4, icon chips, number chips and numbering per level

Where the built item departs from the burndown's acceptance, and the calls the schema review (2026-12-05) and the picture review of opf#1626 left to the item. Each is taken as the review recommended; the owner can overrule any of them.

| Subject | Call | Who |
| --- | --- | --- |
| No `type` in the object form of `design.listBullet` | The object is `{ character, color, size }`: `image` and `none` take no character, color or size, so their string forms say them, and a `type` would only repeat `"character"` | FR-12 agent, 2026-12-04; schema review 2026-12-05 agreed; the owner can overrule |
| `chip` beyond lists and groups | `chip` is also a metric's own (its icon stands above the metric), and the slide-wide default is `design.chip` on the slide, a layout record, the deck and the theme, resolved field by field in that order (slide, layout record, deck, theme: the single cascade of Codex's decision of 2026-12-16, on the owner's delegation, not the owner's sign-off). The first build had `chip` on the slide's root; the schema review moved it to `design` | FR-12 agent, 2026-12-05, on the schema review's recommendation; the owner can overrule |
| `numbering[].marker` renamed `chip` | The number's chip is `chip` (`NumberChip`), the same word as the icon's, kept a separate definition: a number chip holds a number, has no `size` and takes no `"none"` | FR-12 agent, 2026-12-05, on the schema review's recommendation; the owner can overrule |
| The bullet's size is `a:buSzPts`, not `a:buSzPct` | The export already writes every measured bullet and auto-number at the size core drew, as `a:buSzPts` (RR-33); a styled bullet's `size` is part of that size, so it takes the same element. A percentage would be applied by PowerPoint to the run's size, which the export does not always write | FR-12 agent, 2026-12-04; the owner can overrule |
| E4 (the floor chip) is built in this item | The study filed E4 as an engine item. It is built here because the floor is a size of the chip FR-12 defines: before dropping icons, a slide draws them on chips 0.9 of a line high, and the icons may cost the text at most one step of the type scale (30 to 28 px), never more. The owner's pictures: `C:/opf-work/038/fr-12/owner/` (30 px, 0 of 11 icons against 28 px, 11 of 11 icons) | FR-12 agent, 2026-12-05; the picture review recommends keeping the icons; the owner decides |
| The eyebrow's chip (F5) | Not built here; left to the title PR (opf#1690) (see "0.38.0" above) | FR-12 agent, 2026-12-05, on the schema review's recommendation; the owner can overrule |
| Step badges of a `steps` or `numbered` region | A flat numbered list in such a region keeps the region's own step badges; a level's `chip` or `color` there is not drawn, and the notice `numbering-adapted` says so. The badges draw plain digits, so `suffix: "none"` holds. Restyling the region's badges from the level's chip was the other option; it changes the layout records' drawing, which belongs to the layout harvest | FR-12 agent, 2026-12-05; the owner can overrule |
| Ground-aware default chip colors (opf#1626) | One core helper, `groundChipColors` (packages/javascript/src/icons.ts): a solid chip whose default fill is the primary (a number chip; an icon chip on a dark slide, on an icon card or as a slide's mark chip) takes the primary where it reads 3:1 against its ground (the slide's background, or the card), else the ground's text color; without a written color its number or glyph is the primary at 4.5:1, else the scheme's color that reads best. Defaults are scheme slots, never literals; an explicit `fill` or `color`, a level's `color` included, is drawn as written at any contrast. Measured against the ground's color, not a picture. Option B of the tag-chip evidence; the tag chip (opf#1690) reuses the helper. A light slide's tinted icon chip and a chip on the emphasis surface keep LH-14's pair | Release operator, 2026-12-16, on the Fable evidence for the tag chip; vetoable |
| `■` in the example | The example and the coverage slide use `▪` (U+25AA) at `size: 1.5`, a character Aptos and its bundled replacement Intos draw alike. `■` (U+25A0) is in Intos and not in Aptos, so PowerPoint draws it from a fallback face 7 px smaller at 1280 than the preview. Choosing the bullet's face from the selected family's coverage in both engines is a follow-up issue, not this item | FR-12 agent, 2026-12-05, on the picture review's third option; the owner can overrule |

### FR-21: a size on picture and shape blocks (F25)

The calls of opf#1613. Each was taken as the schema review of opf#1613 (Fable 5.2, 2026-12-04) recommends, while the merge waits for the owner. He can overrule any of them.

| Subject | Call | Who |
| --- | --- | --- |
| Where a sized block sits | By its own `anchor`, else its container's `composition.anchor`, else its region's `anchor`, each direction by itself; with none, it lines up with the text it belongs to (the owner's answer to Q3: "top beside top-packed text, middle beside centered text, the same left edge as left-aligned text it's stacked with"): at the start edge of start-aligned text stacked with it in one column (a layout region's too, after the schema review of 2026-12-18), else centered across its cell, and up and down where a block without a size would sit (the top of a row whose blocks start at the top, the middle of an automatic row that centers short text). In a layout region of several blocks its own `anchor` places it, with no `opf/anchor-ignored`. One function (`sizedBlockOffset`) places it from that anchor | Codex, 2026-12-16, on the owner's delegation ("anchor in place of place"); the top default by the 0.38.0 release operator after the final schema review of opf#1613 (centered was the alternative); replaced 2026-12-18 by the 0.38.0 release operator after the FR-21 round-2 review (Q3): the container's anchor reaches a sized block, a region's `anchor.x` places it across, and the fallback lines it up with its row instead of the top; the start edge across from the owner's answer to Q3. He can overrule |
| Both sides given | The sized box is the frame (a `rect` at 320 by 180 is 320 by 180, a round picture an oval), unless the block sets `aspectRatio`, which still wins inside the box | Builder, 2026-12-04, as the review recommends (its question 2) |
| A side left out | It follows the block's known proportions (`aspectRatio`, a round picture's, a preset's, an embedded contained picture's); a picture whose proportions core cannot read keeps the cell's side, and the docs say to give it `aspectRatio` | Builder, 2026-12-04 |
| Fractions | `width` and `height` are at most 1, the image callout's limit; 1 draws the block as without a size, with no finding | Builder, 2026-12-04 |
| A pixel size that does not fit the cell | Drawn at the largest size that fits with the warning `opf/block-size-clamped`, not an error, so a strict slide is not refused for it; also when the block's proportions shrink a pixel side to keep the other side in the cell | Builder, 2026-12-04; the second case after the final schema review, 2026-12-16 |
| `size` with `placement` or `portrait` | An error, `opf/image-placement-invalid` at the size: a placed picture's band is its frame and a portrait's card sizes it. The schema states both (`not` in the size's dependent schema) | Builder, 2026-12-04, as the review recommends (its question 4) |
| Team portraits and the picture track | A sized picture is never a team portrait and never takes the automatic picture track; one sized picture turns the automatic team off for every card. The docs say so and a test pins it; there is no warning | Builder, 2026-12-04 |
| Where the cell gives room back | In a column (a size that fixes the height), and in every row and grid column (a width in pixels: `widthPx`, or a height with known proportions; a `width` fraction narrows nothing): the column takes the width its blocks are drawn at when every block in it has one, and the blocks beside it share the rest, in an automatic slide's row or grid, a group's, and a layout region whose blocks share it side by side (`flow` row or grid). A caption is content that needs width: the column narrows only while every caption in it still fits its band at its size (the lead's rule, 0.38), and not at all when one does not fit even before. Authored `weights`, a block's own `anchor.x`, a column that also holds a block without a fixed width, the regions of a layout record and a slide's named grid cells keep their widths | Builder, 2026-12-04, as the review recommends (its question 5); widened to every row and grid column by the owner's answer to Q5 ("A fixed pixel width narrows its cell in every row and grid column. A block with a pixel width claims that width and no more; the text beside it gets the rest."), the exceptions by the 0.38.0 release operator. He can overrule |
| The name | `size`, an object, on the block; no flat `width` or `widthPx` keys | Builder, 2026-12-04, as the review recommends (its question 1) |

### Title keys (opf#1690: FR-13, FR-18's title rule, FR-19)

| Subject | Call | Who |
| --- | --- | --- |
| The design | `design.title` and `design.subtitle` style every slide; `design.titleSlide.{title, subtitle}` styles title slides only and wins there; `displayTitle` is gone. The title rule is the `rule` field of the style objects (no flat `titleRule`). `design.title.fontSize` never reaches a title slide; `fontWeight`, `color`, `letterSpacing`, `caps`, `align` and `rule` flow to it. An auto subtitle keeps its size while the slide has room. A title slide is a slide whose layout record says `titleSlide: true` (the six gallery title slides; custom records may set it); no engine name list. One order for every design key: slide, layout record, deck, theme. This supersedes the FR-13 row on `design.tag` resolution (slide, deck, theme, layout record) | Codex, 2026-12-16, on the owner's delegation (not the owner's sign-off) |
| `design.title.position` | Kept on the one cascade (`top` or `start`, one enum `TITLE_POSITIONS`); `design.titleSlide.title` takes no `position` (the schema refuses it). "Arranges the heading group beside the body (start) or above it (top); for text alignment use align". A deck `top` no longer overrides `matrix`, `cycle` and `vertical-process` (a behavior change) | operator call (Report 1), 2026-12-16, vetoable |
| The migration | `opf fix` moves `titleAlignment` and `titlePosition` (`move-to-title`, safe) and keeps a 0.37 deck's or theme's value (the old effective value: slide, deck, theme, record) on the slides whose record sets another, never changing a slide's own value; `title.align` and `title.position` take the same keep step as every other key (no separate position path) | Codex, 2026-12-16, on the owner's delegation, not the owner's sign-off |
| The gating (replaces the legacy fix and `opf/title-position-unresolved`) | One info rule, `opf/design-precedence` (`title.position` one more key), reports on every run, once per deck key and value, a deck or theme value that does not reach slides because their layout record sets the key; its fix is not safe, and its 0.37 wording and patches come only with the request. Plain `opf fix` keeps the 0.37 values (`keep-design-keys`, `changesDrawing: true`, one line per slide and key) only for a deck that carries a key on an explicit list of keys only 0.37 wrote (`titleAlignment`, `titlePosition`, `contentAlignment`, FR-19's `displayTitle`, `titleSize`, `titleRule`, a `tracking` key, a title region's `rule`; a string region `anchor` once FR-15 removes it; never a cell's `verticalAlign` nor every renamed key); `opf fix --written-for 0.37` (`fix(deck, { writtenFor: "0.37" })`) does it for any deck and replaces `--legacy`. An unresolved layout or theme is listed in `fix.manual` under the same condition, not reported by validation | Release operator, 2026-12-16, vetoable; Fable review of opf#1690 |
| The merge with FR-14 (`surface`) | `surface` is one of the shared design keys in the one order (slide, layout record, deck, theme), in place of `contentBox`. FR-14's 0.37 keys join the markers: a design's `contentBox` and a block's or group's boolean `emphasis`. The keep step reads a 0.37 `contentBox` as the surface it became (`true` is `card`, `false` is `none`). The gallery records keep no `surface: "none"` (`comparison`, `process`, `faq`, `dashboard`), since a record's value now beats the deck's | Title-keys agent, 2026-12-16, merging FR-14 (opf#1622); vetoable |
| Gallery record defaults | Records drop only values that restate an engine default (`imageFit: "cover"` on the bled `cover-split` and `section-picture`, `contentBox: false`, `surface: "none"` since FR-14); `align: "start"` (FR-17's name for `contentAlignment`) and `listBullet: "none"` stay, since a metric centers and a list draws markers by default. `agenda-beside` keeps `imageFit: "cover"`: without it the engine contains its picture (the golden run of opf#1690 letterboxed it), so it was no default there. `packages/render/test/layout-record-defaults.mjs` draws every record's template slides with each dropped value added back and requires byte-identical SVG | Title-keys agent, 2026-12-16, measured; agenda-beside corrected after the golden A/B, 2026-12-16; vetoable |
| The four records' cards (`comparison`, `process`, `faq`, `dashboard`) | They carried `contentBox: false` since RR-20 (fc2185de3, 2026-10-13, "editorial gallery defaults"; `true` before), which FR-14 renamed to `surface: "none"`. No FR-14 decision or burndown row says these layouts must never get cards. Under 0.37's order a deck's `contentBox: true` reached them, and an unset design surface draws as `none` (composition reads only `surface === 'card'`). Under the single order a record value would block the deck, so the records drop it, which keeps the reviewed drawing; `title-keys.test.mjs` composes each with a deck's `surface: "card"` (cards) and with no surface (none) | Release operator, 2026-12-16, vetoable; checked on the lead's request |
| The merge with FR-17 (`align`) | `align` is one of the shared design keys in the one order (slide, layout record, deck, theme), in place of `contentAlignment`; FR-17's own layout-record step for `align` is folded into that order (one path). A design's `contentAlignment` is a 0.37 marker (it is on the gating row's list), and the keep step reads it as the `align` it became, so plain `opf fix` keeps a 0.37 deck's `contentAlignment` on the slides whose record sets another `align`, as `--written-for 0.37` does; a deck that writes `align` (0.38) gets the `opf/design-precedence` info and the new order | Title-keys agent, 2026-12-16, merging FR-17 (opf#1601); vetoable |
| The eyebrow's chip (F5) | `design.tag.chip`, inside `TagStyle`, modeled on `NumberChip` (shape, a preset, default roundRect; fill, default the primary; color), not `IconChip`. Supersedes the row above that named `IconChip` | Lead's final review of FR-12 (note 6), 2026-12-16, on the owner's delegation, not the owner's sign-off |
| `verticalAlign` under title objects | The 0.37 rename rule `verticalAlign` to `anchor` stays as on main in #1690; FR-15 (#1693) removes it. Whichever of the two lands second makes sure no fix turns `verticalAlign` into `anchor` | Lead, 2026-12-16 |
| A long title beside the body | No new rule: it follows the fit rules of any title (shrinks to the floor, then `opf/text-overflow`). `opf/text-shrunk` for auto-sized headings stays out of #1690 | Lead, 2026-12-16 |
| The title rule's keys | `length` (reference pixels or `"full"`) and `thickness`, no `width`, as FR-18 (#1617) has them. A rule is one value: the nearest level that sets it replaces a farther level's rule whole; its measures are not merged | Release operator, 2026-12-16, vetoable; Fable review of opf#1690 |

### FR-18: block rules (opf#1617)

The title rule is in the title keys above. These rows are the block rule's, from the schema review of opf#1617 (2026-12-04). Each is vetoable.

| Subject | Call | Who |
| --- | --- | --- |
| The block rule's object form | `rule` on a block or group is `above`, `below` or `{ position, thickness, color }` (`$defs/BlockRule`), with the title rule's thickness bound. No `length` (always the cell's width), no `gap` (always centered in the gap that is there) and no `"none"` (a block rule inherits nothing) | Schema review (question 6), taken by the supervisor on the owner's delegation; he can overrule |
| The block rule in PowerPoint | A native line tagged `OPF_BLOCK_RULE_V1`; import consumes the line and restores the block's `rule` | Supervisor, 2026-12-04, on the owner's delegation; he can overrule |
| Rules that are not drawn | An info finding, `opf/rule-not-drawn`: a slide's own `design.title.rule` (or `design.titleSlide.title.rule`) on a slide with no title, or `above` where the slide's tag stands, and a block rule on a block composition places nowhere. A deck's, theme's or layout record's title rule is a default and is not reported | Schema review of opf#1617, carried onto the title keys' names in the refresh on main 23e930a90; release operator, 2026-12-17, on the owner's delegation (not the owner's sign-off) |

### FR-17: one align

| Subject | Call | Who |
| --- | --- | --- |
| The key | One word, `align` (`start`, `center`, `end`), on design, group, block and run; the nearest wins (run, block, group, `design.align`). `design.contentAlignment` is renamed `design.align`, with no alias and an `opf fix` rewrite. Quotes and groups take it; a list's own `align` stays an error and a list ignores an inherited one | Owner, 2026-12-13: "Yes, just align" |
| Where design.align comes from | Every design field resolves on its own: the slide's `design`, then the slide's layout record's, then the deck's, then the theme's. `design.align` follows exactly that order, so a layout record that sets `align` wins over the deck and the theme, and the slide over all three; inside a slide the nearest wins (a run's, the block's, its group's). Before this call `align` took the order of the other shared keys (slide, deck, theme, layout record) | Codex, 2026-12-16, on the owner's delegation (not the owner's sign-off) |
| The name stored in PowerPoint files | The document and slide tags and a layout tag's record hash store the current form (`align`), not the 0.37 name `contentAlignment`; a 0.37 file's stored name is renamed on read. The exports and layout hashes this moves are resealed before the merge | Coordinator, 2026-12-16, after the final schema review, on the owner's rule of 2026-11-25 (no compatibility layer: store the current form); he can overrule |

### FR-14

| Subject | Call | Who |
| --- | --- | --- |
| FR-14: what `surface: "none"` means (review Q1) | One meaning at every level: no surface here. A block, group or region of `"none"` draws no card even where the design draws cards, and no automatic surface; the blocks of a group or region of `"none"` take no cards either, unless one has a surface of its own. `opf fix` rewrites 0.37's `emphasis: false` to what drew the same: `"card"` where the slide's, deck's, theme's or layout record's design draws cards, else `"none"` | Working assumption: the coordinator, 2026-12-05, taking the schema review's recommendation. Open for the owner, with pictures |
| FR-14: a theme-level card style (review Q2) | `design.surface` stays `card | none`. The object form gains `preset: "card"` (the card's fill, border, radius and inset; the other keys replace what they name). A theme or deck that defines what `card` looks like is a follow-up item, not this pull request | Coordinator, 2026-12-05, taking the recommendation of the schema review of opf#1622 (Fable 5.2); the owner can overrule |
| FR-14: padding sides (review Q3) | Logical sides: a surface's `padding` is a number or `{ top, bottom, start, end }` (the new `$def` `BoxPadding`, reference pixels at a 720-pixel short edge), `start` on the right in a right-to-left deck, and a side left out keeps the card's inset. FR-16's slide padding (`CompositionPadding`) is a separate definition with the same side names and the same rule for a side left out, but its unit is a fraction of the container's short edge, as `composition.padding` is; each description states its unit. `ShapePadding` stays the shape block's text insets (DrawingML's physical sides) | Coordinator, 2026-12-05, taking the recommendation of the schema review of opf#1622 (Fable 5.2); the owner can overrule |
| FR-14: translucent fills and scrims (review Q4) | Blend and measure. A translucent fill (`opacity`, or an alpha byte below FF) is blended over what is behind it: the fill of the surface it lies on (a block's surface in a group's or a region's, core `blockSurfaceLayers`), else the slide's background; every stop of a gradient and both colors of a pattern are read; a picture's whole-frame scrim is blended over white and over black, the worst cases. Text colors are chosen to read on every one of those colors, and `opf/text-contrast` measures against them. A picture without a whole-frame scrim, and a color that does not resolve, cannot be measured (DD-26's unmeasurable backdrop) | Coordinator, 2026-12-05, taking the recommendation of the schema review of opf#1622 (Fable 5.2); the owner can overrule |
| FR-14: a region of `surface: "emphasis"` (review Q5) | Allowed, and it is the slide's one emphasis surface: the first such region of the record takes it before any block or group, and every other is drawn without it and reported as `emphasis-ignored` | Coordinator, 2026-12-05, taking the recommendation of the schema review of opf#1622 (Fable 5.2); the owner can overrule |
| FR-14: the shapes a surface takes (review Q6) | The full shape enum, as a shape block. The review recommended insetting the content by the shape's text rectangle, and documenting the limit only if that was too much for 0.38. The PR took that fallback: content is inset from the frame's box, as in a box, and the schema and docs say that text on a shape that is not a box needs padding. Insetting by the shape's text rectangle is opf#1638 | Coordinator, 2026-12-05, taking the fallback of the schema review of opf#1622 (Fable 5.2), not its recommendation; the owner can overrule |
| FR-14: a surface on a placed or sized block (review Q7) | The surface takes the block's own box (the box FR-15 `anchor` or FR-21 `size` gives it), not the whole cell, as LH-48's card hugs a lone block. Until those land, a surface on a block with `placement` is reported as `opf/surface-ignored`. Implemented on 2026-12-16 when FR-15 was merged with FR-14: a block or group on a surface of its own (or `surface: card`) that its anchor places takes the height it needs and its surface hugs it there (a lone block at the type size it has without the anchor), a sized picture's surface is its sized box with the surface's padding around it, `stretch` on both axes gives the block and its surface the cell, and neither `opf/surface-ignored` nor `opf/anchor-ignored` is reported for them; a block with `placement` still is. Condition: equal-height tiles with centered content (picture A of the owner sheet) stay expressible with a key separate from the group's own `anchor`. That key is FR-15's `composition.anchor` on the group (`{ y: middle }`), which centers the group's blocks inside its own box, the surface; a group without its own `anchor` keeps its surface the height of the cell. Written: `{ "surface": { "fill": "light2", "padding": 20 }, "composition": { "anchor": { "y": "middle" } }, "blocks": [...] }` | Working assumption: the coordinator, 2026-12-05, taking the schema review's recommendation. Open for the owner, with pictures |
| FR-14: a picture tile (review Q8) | No callouts (the schema rejects them) and no `recolor`; `recolor` comes later only if a deck needs a duotone tile | Coordinator, 2026-12-05, taking the recommendation of the schema review of opf#1622 (Fable 5.2); the owner can overrule |
| FR-14: the card preset's colors (replaced by "a card in a variant" below, 2026-12-19, for a `variant` with no `fill`) | `{ preset: "card" }` resolves the same fill and border as `surface: "card"`, the slide's card neutrals; only the keys it states differ | Coordinator, 2026-12-05, from the picture review of opf#1622 (Fable); the owner can overrule |
| FR-14: text on a picture without a whole-frame scrim | Its text colors come from the surface's fill (else the variant's or the slide's), and `opf/text-contrast` measures them on that fill when the picture is drawn with `fit: "contain"`, where the fill shows around it. A picture that covers its fill without a scrim stays unmeasurable | Coordinator, 2026-12-05, from the picture review of opf#1622 (Fable); the owner can overrule |
| FR-14: padding on a shape that is not a box | The padding stays measured from the frame's box in 0.38. Measuring it from the shape's text rectangle (as DrawingML insets text) is an engine item of its own (opf#1638); the example gives its rounded tile a padding of 44, which keeps the content inside the curve | Coordinator, 2026-12-05, from the picture review of opf#1622 (Fable); the owner can overrule |
| FR-14: `preset` values | `preset` takes only `card`. The emphasis surface stays the one string preset `"emphasis"`, one per slide on its own path, not a style to start from | Coordinator, 2026-12-05, narrowing the review's `card | emphasis` suggestion; the owner can overrule |
| FR-14: surfaces that cannot be drawn (review finding 3) | The schema rejects `surface: {}` (`minProperties: 1`), a surface on a region with `bleed: true`, and a surface picture with callouts. One finding, `opf/surface-ignored` with a reason, reports a surface inside the emphasis block or group (not `none` there, which asks for nothing; one in a layout region on the emphasis surface is not drawn either, and composition reports it as `opf/unresolved-content`, since the format rule reads the document alone), on a shape block, on a placed block, and an `opacity` with no fill (none, or `fill: "none"`). A heading region already rejects `surface` (`layout-region`). A surface's `adjust` is checked as a shape block's is (`opf/shape-adjust-unknown`, `opf/shape-adjust-range`) on the surface's shape, default `roundRect`. An edge-band `overlay` needs `shape: "rect"`, and the schema says so. The adjust check on a layout record region's surface is not added | Coordinator, 2026-12-05, taking the recommendation of the schema review of opf#1622 (Fable 5.2); the owner can overrule |
| FR-14: chart colors on a surface (review finding 6) | The chart color rule (`opf/chart-color-contrast`, FR-20's name for the former `opf/chart-colors-adjusted`) judges a chart on a block's, group's or region's surface against the surface's fill and roles, as the export draws it | Coordinator, 2026-12-05, taking the recommendation of the schema review of opf#1622 (Fable 5.2); the owner can overrule |
| FR-14: the word and the object draw one card (surface q1) | `"surface": "card"` is `{ "preset": "card" }`, drawn by one rule on a block and a group, in a deck with cards and without: a group gets one card (in a deck with `design.surface: "card"` every authored group too; a short first line is its small label, see surface q6); a lone block that fills little of its cell gets a card that hugs its text, grown and centered (LH-48's rule); a row of tiles keeps equal, full-height cards | Owner, 2026-12-19 (round 3, surface q1) |
| FR-14: a card in a variant (surface q2) | With `preset: "card"`, a `variant` and no `fill` of its own, the card's fill is the variant's background (its text then reads in the variant's roles); a fill the author writes wins and is drawn as written. Replaces the 2026-12-05 row "the card preset's colors" for that case, where the card kept its neutral fill and light text sat on it at 1.14:1 | Owner, 2026-12-19 (round 3, surface q2) |

### FR-15: one anchor for placement, verticalAlign for text

Option C of the FR-15 decision pictures (three rounds of sheets on codex/fr-15-anchor). They replace the row "FR-15's names" above:
`place` and `distribute` `start`, `center` and `end` never shipped; `anchor` does their work.

| Subject | Call | Who |
| --- | --- | --- |
| The keys | `anchor: { x, y }` is object placement only, everywhere: compositions, blocks and groups (a shape block included, placed in its cell like a picture), layout records, splits and regions. A heading region keeps `anchor: { y }` for where its heading group sits. Text up and down inside a box is one plain string key, `verticalAlign: top \| middle \| bottom`, on a shape block, an overlay shape and a table cell's `style` (PowerPoint's `a:bodyPr` and `a:tcPr` `anchor`); `align` is text side to side (FR-17). The schema's `TextAnchor` goes | Codex, 2026-12-16, on the owner's delegation; he can overrule |
| `k-anchor` reversed | The 0.37 rename of a table cell's `verticalAlign` to `anchor` is undone: `KEY_RENAMES` loses that entry, so `verticalAlign` is valid again and `opf fix` no longer rewrites it | Codex, 2026-12-16, on the owner's delegation; he can overrule |
| `opf fix` by context | A 0.37 string `anchor` on a shape block, an overlay shape or a table cell's style becomes `verticalAlign` (it placed the text); on a layout record, a split, a region or a heading region it becomes `{ y }` (it placed the content). Both are safe: each of six 0.37 fixtures (shape, overlay, cell, record, split, region) draws the same after the fix, in SVG and PPTX, and fixing twice equals fixing once. The synonym fixes (`{ y: center }`, `{ x: middle }`) stay. The PowerPoint import writes `verticalAlign` for shapes, table cells and SmartArt text. A 0.37-era PPTX that stored a cell's `anchor` in its OPF tags is not converted on import (no compatibility work, 2026-11-25): `opf fix` rewrites the imported deck | Codex, 2026-12-16, on the owner's delegation; he can overrule |
| A shape that cannot move | An `anchor` on a shape block whose box fills its cell (no `size` or `aspectRatio` smaller than the cell, or `y: stretch`) is `opf/anchor-ignored`, a warning naming the shape and pointing to `verticalAlign` for its text and to `size` or `aspectRatio` for the shape | Codex, 2026-12-16, on the owner's delegation; he can overrule |
| Grids | An explicit grid `y` `top`, `middle` or `bottom` moves the rows together: each row at the height its blocks need, the grid's gap between rows, the room left over on the other side. A grid without an explicit `y` and one whose rows already fill the space do not change. The type size stays the one the grid draws at without the anchor (the type cap stays) | Codex, 2026-12-16, on the owner's delegation; he can overrule |
| A PowerPoint file written by 0.37 | Import stores the record as written; `opf validate` points to `opf fix`. A 0.37 file's stored OPF document keeps its string `anchor` on a shape or a cell (no rewrite on import, under the owner's no-compatibility rule of 2026-11-25); the finding's message names `opf fix`, which rewrites it and draws the same | Release operator, 2026-12-16, applying the owner's no-backward-compat rule of 2026-11-25 (from the #1693 Fable review); vetoable |
| What #1609 keeps | `composition.tracks: "shared"`, `composition.distribute: "between"`, their warnings, conformance cases, the editor's composition panel (Anchor x, Anchor y, Distribute, Tracks) and the example `technical/block-place-distribute` (on `anchor`, name kept: it still shows placing and distributing). `place` and `distribute` `start`, `center` and `end` are dropped: `anchor.x` and `anchor.y` do the same with one key | Codex, 2026-12-16, on the owner's delegation; he can overrule |
| A short body under a written anchor (round 2, "lone") | Answer B2: a short body still grows (LH-48, LH-102), and where the layout writes an anchor `y` (the region's own, a split's or the record's) that anchor places it, each direction by itself; with none written it stays in the middle under the headings, and a written `middle` draws as before. A region's only table stays in the middle either way. In a row of numbers that hugs its content, the row moves when the regions that hold blocks agree on a written `y`; regions that write nothing follow, and different ones keep the middle. Other regions side by side are each placed by their own written `y`. The `numbers` layout drops its `top` so its row keeps today's centered look, and its summary says so. A slide's own `composition.anchor` already placed a short body; a sized block in a short column did not (#1761, fixed with it) | Owner, 2026-12-18 ("fix the engine so a written anchor always wins, and remove the top from the numbers layout so it keeps today's centered look") |

### Round 3 of the 0.38 decisions page (2026-12-19)

The owner's answers, first-hand on the page "OPF 0.38 decisions, round 3" and in the release thread. Every answer took the recommendation. The surface answers are in the FR-14 rows above.

| Subject | Call | Who |
| --- | --- | --- |
| Merging | The hold covered only the card test. Reviewed, green pull requests merge one at a time in the release operator's order | Owner, 2026-12-19 (round 3, merge) |
| Sealed test PowerPoints | A standing yes for every sealed test file that an intended, reviewed change moves, when only the intended lines differ; script-logic changes and observations that do not reproduce still go to him. opf#1773 writes the rule into the runbook | Owner, 2026-12-19 (round 3, sealed q1, q2) |
| The layout record's kind | A layout record carries `type` (`title`, `section`, `titleOnly`, `content`), in PowerPoint's words, in place of the unreleased `titleSlide: true` | Owner, 2026-12-19 (round 3, title) |
| Style exceptions | `titleOnly` and `design.titleSlide` keep their names and are recorded as style exceptions (batch 3) | Owner, 2026-12-19, "Go with your recommendations" |
| Placement words | Keep the keys; teach block, group, "its space" and on-or-in in the docs; all four fixes ship in 0.38.0 | Owner, 2026-12-19 (round 3, placement q1, q2) |
| A chart on a card | The whole fix ships in 0.38.0; a translucent band behind charts follows as a before/after set after 0.38.0 | Owner, 2026-12-19 (round 3, chartcard q1, q2) |
| Line height | `lineSpacing` is `lineHeight` before 0.38.0 (never released, so no `opf fix` rule) | Owner, 2026-12-19 (round 3, lineheight) |
| Drafts in 0.38.0 | opf#1739, opf#1710, opf#1756, opf#1749 and opf#1754 go in (opf#1754 after a security review before the candidate); opf#1748 only if green at the candidate | Owner, 2026-12-19 (round 3, drafts) |
| A lone short body | Under the heading is right; a split at the bottom is fine | Owner, 2026-12-19 (round 3, lonebody) |
| The release go | No separate final go: the release goes out when every gate passes on one commit | Owner, 2026-12-19 (round 3, smaller q1) |
| PowerPoint's own body box as the default export | After 0.38.0; 0.38.0 has it behind its switch | Owner, 2026-12-19 (round 3, smaller q2) |
| The default photographs | Not in 0.38.0; pointers kept in the gallery; the npm draft (opf#1675) stays parked | Owner, 2026-12-19 (round 3, smaller q3) |
| Sibling regions that write `middle` (opf#1769, after 0.38.0) | Siblings that write the same place share one top | Owner, 2026-12-19 (round 3, smaller q4) |
