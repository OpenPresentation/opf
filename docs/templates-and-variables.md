# Templates and variables

> A template is just an incomplete OPF file. (Owner intent, 2026-10-01.)

This is the design and the reference for OPF variables and templates (release readiness item RR-32). A variable is a typed, named value a deck declares once and uses in many places. A template is an ordinary OPF document that declares variables, references them from its content, and leaves some of them unfilled. Filling a template (a function call, `opf fill`, or the editor's Fill template panel) returns a normal deck. A template plus its values previews and exports exactly like the hand-written deck it stands for, because every engine resolves variables with one core function before it composes anything.

Decisions in this document are vetoable. They are collected in [Decisions](#decisions); each says what was chosen and what the alternative would cost.

## At a glance

```json
{
  "template": true,
  "name": "Quarterly review for {{client}}",
  "variables": {
    "client":  { "type": "text",   "label": "Client", "example": "Acme Corp" },
    "revenue": { "type": "number", "format": "$#,##0", "example": 1250000 },
    "kickoff": { "type": "date",   "example": "2026-10-01" },
    "wins":    { "type": "list",   "example": ["Faster onboarding", "Lower churn"] },
    "logo":    { "type": "image",  "required": false },
    "risk":    "#B42318"
  },
  "slides": [
    { "id": "cover", "title": "Quarterly review: {{client}}", "subtitle": "Kickoff {{kickoff}}", "image": "var:logo" },
    { "id": "wins", "title": "Wins", "bullets": ["Revenue {{revenue}}", "var:wins"] },
    { "id": "chart", "title": "Revenue", "chart": { "type": "column", "data": { "columns": ["Quarter", "Revenue"], "rows": [["This quarter", "var:revenue"]] } } }
  ]
}
```

```sh
opf fill quarterly.opf.json clients.csv decks/deck-{n}.opf.json     # one deck per CSV row
opf fill quarterly.opf.json one.json globex.opf.json
```

```js
import { resolveVariables, validate } from '@openpresentation/opf';

validate(template);                      // valid: { template: true, unfilledVariables: [...] }
const { presentation, diagnostics } = resolveVariables(template, { client: 'Globex', revenue: 1250000, kickoff: '2026-10-01', wins: ['Shipped v2'] });
// presentation is a concrete deck: validate(presentation).valid === true
```

A fuller template (rich text, an optional image, a link, a percentage) with matching values is in [fixtures/template-quarterly-review.opf.json](fixtures/template-quarterly-review.opf.json) and [fixtures/template-quarterly-review.values.json](fixtures/template-quarterly-review.values.json); a test fills it, validates the result and previews it from its examples.

## Variable kinds

A variable is declared in the root `variables` map, keyed by a kebab-case id (`^[a-z][a-z0-9-]*$`). The value is a hex string (shorthand for a color variable, unchanged from before) or an object whose `type` selects the kind.

| Kind | `value` / `example` | Inline `{{id}}` | Whole field `var:id` |
| --- | --- | --- | --- |
| `color` | hex color | the hex text | the existing color path (see below) |
| `text` | string, or `TextRun[]` for rich text | the text (rich text is flattened) | the string or the runs |
| `number` | finite number | formatted with `format` | the number itself |
| `date` | ISO `YYYY-MM-DD` | formatted with `format` (default `MMMM d, yyyy`) | the ISO string |
| `image` | any [Asset](schema-reference.md#asset): `asset:<id>`, HTTPS URL, data URI, path, or `{src, alt, ...}` | the source string | the string or the Asset object |
| `url` | `http`, `https`, `mailto` or `tel` link | the link | the link |
| `list` | array of strings | entries joined with `, ` (or `{{id\|sep}}`) | the array; as an array element it splices |

Every object variable may also carry `label` (short form label), `description`, `required` (default `true`), and `example`.

- `value` is the current value. A variable with a `value` is filled; supplying a value to `resolveVariables` or `opf fill` overrides it.
- `example` only illustrates the slot. Fill forms show it as a placeholder, and previews of a template use it (see [Previews](#previews-and-export)). It never reaches a filled deck.
- `required: false` makes a variable optional. An unfilled optional variable resolves to empty text inline, and a field that references it as `var:id` is omitted.
- `format` (number and date only) is the display pattern used by `{{id}}`.
- `maxLength`, `maxLines` (a text variable) and `maxItems` (a list variable) say how much room the slot has; see [Limits on a value](#limits-on-a-value).
- `formula` (a number or text variable) works the value out from other variables; see [Formulas](#formulas).
- `translations` (a text, list, url, image or date variable) gives the value, or a date's format, in other languages; see [Translations](#translations).

Color variables are unchanged: `"risk": "#B42318"` or `{ "type": "color", "value": "#B42318" }`, referenced as `var:risk` in color fields, resolved at render time by `resolveColorRef`. The only addition is that a color variable can now be filled or overridden like the others.

### Number formats

A pattern is an optional literal prefix, a numeric part of `#`, `0`, `,` and `.`, and an optional literal suffix. `0` pads digits, `#` is optional, a comma groups thousands, the digits after the point fix the decimals (`0` required, `#` optional), and a `%` in the prefix or suffix scales by 100. Literal text may be quoted as in Excel (FR-20): text inside double quotes (`$#,##0"m"` shows `$12m`) and one character after a backslash (`0\k` shows `12k`) print as themselves, without the quotes or the backslash, and a quoted or escaped `%`, `#`, `0`, `,`, `.` or `;` is text (it does not scale, read as a placeholder or start a section). A quote that is not closed or a backslash at the end is a `number-format-invalid` error. A comma after the last digit does not scale the number as it does in Excel (`0.0,,"M"`): it is a warning (`variable-format` here, `number-format-scale` in a table, chart or metric); store the value in the unit to show, or use a metric's `short`. Rounding is half away from zero in decimal (`1.005` with `0.00` is `1.01`). Separators are English. With no pattern a number prints in its shortest decimal form.

| Pattern | Value | Result |
| --- | --- | --- |
| `#,##0` | `1234567` | `1,234,567` |
| `$#,##0.00` | `-1234.5` | `-$1,234.50` |
| `0.#%` | `0.256` | `25.6%` |
| `#,##0.0M` | `12.34` | `12.3M` |

### Formulas

A number or text variable can be worked out instead of filled in. `formula` stands in place of `value`:

```json
"variables": {
  "saved":     { "type": "number", "value": 61500, "format": "$#,##0" },
  "last":      { "type": "number", "value": 48200 },
  "stores":    { "type": "number", "value": 15 },
  "per-store": { "type": "number", "formula": "{{saved}} / {{stores}}", "format": "$#,##0" },
  "growth":    { "type": "number", "formula": "{{saved}} / {{last}} - 1", "format": "0%;0%" },
  "direction": { "type": "text", "formula": "if({{growth}} < 0, 'down', 'up')" },
  "total":     { "type": "number", "formula": "sum('regions', 'Saved')", "format": "$#,##0" }
}
```

The slide uses them like any variable: `"{{saved}} saved, {{direction}} {{growth}}"`, or `"var:total"` in a table cell. When a value changes, by hand or with `opf refresh`, everything worked out from it follows. Exports hold the finished text and numbers.

| In a formula | Meaning |
| --- | --- |
| `{{id}}` | another number or text variable of the deck, also one with a formula |
| `12.5`, `'words'` | a number, words (single or double quotes) |
| `+` `-` `*` `/` `( )` | math, in the usual order |
| `<` `>` `=` `<=` `>=` `<>` | a comparison, for `if`; words only with `=` and `<>` |
| `sum('id', 'column')`, `average`, `min`, `max`, `count` | over one column of the table or chart whose block has that `id`, named by its header. Cells are plain numbers, as in a chart; empty cells and the cell that shows this very total are left out |
| `round(number, decimals)`, `abs(number)` | `decimals` is 0 when left out |
| `if(comparison, then, otherwise)` | one of two values |

There is nothing else on purpose: no dates, no lookups, nothing that gives another answer tomorrow or on another computer.

- A formula that cannot be right is the error `opf/variable-formula`: a name that does not exist, a circle, a type that does not fit, a `value` beside it.
- A formula without an answer for the values of now, such as a division by zero, is the warning `opf/variable-formula-result`, and a dash is drawn (a gap in a chart). The same warning says how many cells a total left out because they are not plain numbers (`"$24,000"`): write `24000` and give the column a `format`.
- A data file never writes over a formula. A column with that name is reported and not used.
- In a template a formula waits until the values it reads are filled.
- `format: "0%;0%"` shows a fall without its minus, for a sentence that says "down" already.

### Date formats

Dates are calendar dates, never instants: no clock, no time zone. The pattern uses the same LDML-style tokens as the header and footer date's `format` (`yyyy`, `yy`, `MMMM`, `MMM`, `MM`, `M`, `dd`, `d`, `EEEE`, `EEE`, quoted literals). The names are those of the language where the date is drawn; see [Dates in other languages](#dates-in-other-languages). `2026-10-01` with `dd MMM yyyy` is `01 Oct 2026` in English.

## Using a variable

Two forms, one rule each.

**Inline token `{{id}}`.** Inside any string of the document. The string keeps its other characters, so `"Revenue {{revenue}} for {{client}}"` is one string with two substitutions. A token may name a one-off format after a pipe: `{{kickoff|dd MMM yyyy}}`, `{{revenue|0.0}}`, `{{wins|; }}` (the list separator). Whitespace inside the braces is ignored (`{{ client }}`). The result is always text.

**Whole-field reference `var:id`.** A string that is exactly `var:<id>` is replaced by the variable's typed value: a number in a chart cell, an Asset object in `image`, the runs of a rich text variable in a `text` field, the entries of a list variable in `bullets`. Inside an array, a list variable splices its entries in place (`["first", "var:wins", "last"]`). Color variables keep their existing meaning in color fields.

Which fields can use variables is decided by the schema of the *resolved* deck, not by a field list: any string value of the document, wherever it sits (titles, notes, run text and links, table cells, chart data, metric values, image sources, asset registry entries, even code), can carry a token or a reference. If the substituted value does not fit the field (a list in a title), validation of the resolved deck reports it with the field's path.

**Escaping.** Write `\{{` for a literal `{{` (in JSON, `"\\{{"`). Only that sequence is special. A token whose id is not declared is left as written, and the validator warns when the deck uses variables (`'{{ghost}}' names no declared variable`).

**Rich text.** A `text` variable whose value is `TextRun[]` keeps its runs through a whole-field reference in any field that accepts string or `TextRun[]`: `"text": "var:greeting"`, and the slide `"title"`, `"subtitle"`, `"tag"` and a quote's `"text"` (FA-10). A `{{id}}` token inside a heading run resolves like one in a body run. Inside a larger string it is flattened to plain text with an informational `variable-rich-flattened` diagnostic. To style an inline value, put the token in a run: `{ "text": "{{client}}", "bold": true }`.

**Untouched content.** `extensions`, inline `catalogs`, `$schema`, and the declarations themselves are never searched.

**Compatibility.** A deck that declares no content variable, uses no built-in variable (the slide-scoped ones included) and is not a template is resolved by identity: nothing is searched, `{{` and `\{{` in its text keep their meaning (a Handlebars snippet in a code block is safe), and its color variables behave as before. Escapes are only processed in a deck that uses content or built-in variables.

### Dates in other languages

`MMMM` and `MMM` print the month's long and short name and `EEEE` and `EEE` the weekday's **in the language where the date is drawn**: the slide's declared `language`, else the deck's, as for [translations](#translations). With no declared language, or a language the table has no data for, the names are English, as every date was drawn before. The same rule draws a header or footer date (`dateFormat`), on the slide it is on.

- **Format and stand-alone forms.** In a pattern with a day token (`d`, `dd`) `MMMM` and `MMM` print the form that follows a day (`d MMMM` is "5 марта" in Russian, "5 marca" in Polish); without one, the stand-alone form ("март 2026", "marzec"). A language that does not inflect its months prints the same either way. A language that writes its months as numbers with a counter (Japanese, Chinese, Korean) prints the whole label ("3月", "3월").
- **The default pattern.** A date variable with no `format` (and no translated `format`) uses the language's long date pattern: `d. MMMM yyyy` in German ("5. März 2026"), `d MMMM yyyy` in French and British English, `yyyy年M月d日` in Japanese, `d' de 'MMMM' de 'yyyy` in Spanish. US English and a deck that declares no language keep `MMMM d, yyyy`, so an English deck draws as before. A footer date with no `dateFormat` keeps PowerPoint's `M/d/yyyy`.
- **Digits** are the numerals table's, as for every number: `ar-SA` draws Arabic-Indic digits, `fa-IR` Persian ones. A deck with no language draws Latin digits.
- **The data.** The names come from a table in the engine (`src/date-name-data.ts`, read from the runtime's `Intl` data once by `scripts/build-date-names.mjs`: ICU 78.3, CLDR 48.0), never from the runtime that draws, so every runtime draws the same text. It holds the 88 languages of the gallery the runtime has data for. `ay` (Aymara), `ber-Latn` (Berber) and `ctg` (Chittagonian) have none and draw English names. The lookup is the one of translations: the exact tag, then the tag without its last subtag (`pt-BR` uses `pt`; `sr-Latn` and `sr-Cyrl` are separate entries); it only removes subtags, so `zh-TW` uses `zh`, not `zh-Hant`.
- **PowerPoint.** A fixed date is exported as the text OPF draws. A current date (`date: true`) stays a native field only where PowerPoint's field shows the same words: a pattern with month or weekday names is a native English field only in a deck whose names are English, and fixed text in another language.

## Limits on a value

A slot is sized for a short value, and a longer one is found only on one slide of a batch. A variable's declaration can say how much room it has, in any deck that declares variables (a deck template, `template: true`, filled by `opf fill`, uses them today):

```json
"variables": {
  "headline": { "type": "text", "maxLength": 48, "maxLines": 2 },
  "agenda":   { "type": "list", "maxItems": 5 }
}
```

| Key | On | Counts | Checked |
| --- | --- | --- | --- |
| `maxLength` | a text variable | characters as a reader sees them (grapheme clusters, `Intl.Segmenter`): "Café" is four however it is encoded, and an emoji counts once | on the value, once |
| `maxItems` | a list variable | entries | on the value, once |
| `maxLines` | a text variable | lines where the variable is drawn | by composition, at each place the variable is drawn |

A limit on any other kind of variable, or a limit below 1, is a schema error. A value over a limit is the warning `opf/variable-overflow` (the deck still draws; a warning, so it has no invalid conformance case). It is reported:

- by `validate` (and `opf validate`, and the MCP `validate_deck`) on the declared value, and on a value given to `validate` with its `values` option, at `/variables/<id>` for `maxLength` and `maxItems`;
- for `maxLines`, at every place the variable is drawn, naming the slide (`slide`, `slideId`) and the path of the text, with `measured: { lines, maxLines }`. A variable drawn on three slides is up to three findings. The line count depends on the width of the box, so only composition can say it: one variable fits two lines in a cover title and takes three in a narrow column. It is checked with the fonts and text measurement of the check, in a title, a subtitle, a tag, a text block or a list entry. When the variable is drawn inside longer text (`"Intro: {{headline}} and more"`), the lines are the ones the variable's own characters occupy, not the whole block. A place composition does not break into lines (a table cell, a chart label, text inside a shape), and a variable with no `value` or `example`, are not measured;
- by `fill()` and `resolveVariables` for `maxLength` and `maxItems`, as a `variable-overflow` diagnostic (severity `warning`) on the value given, and by `opf fill` for all three: a warning on stderr with the record and the slide, and `fill.overflow` in the report, before anything is written. The decks are still written.

Fill forms and models read the limits before they write: `listVariables` and the editor's `listTemplateFields` return `maxLength`, `maxLines` and `maxItems` with each variable; the Fill template panel shows the count ("12 of 48 characters", "at most 2 lines where it is drawn", "3 of 5 items"); a model reads them in the declaration of the template it fills (`get_schema` documents the keys; this page is `search_docs` `templates-and-variables`) and learns of an overflow from `validate_deck`.

Limits change nothing that is drawn or exported: a deck without limits, and a deck within them, validates, previews and exports exactly as before. The PowerPoint export holds the resolved deck (see [Previews and export](#previews-and-export)), so a limit is not written to the file, like the declaration that carries it; the Markdown and YAML forms keep the keys.

## Translations

A template for a German team needs German text in its blanks. A text, list, url or image variable may carry `translations`, a map from a language tag to `{ "value": ... }` in the same form as the variable's own value; a date variable's entries are `{ "format": ... }`, because the date is the same in every language and how it is written is not. A number and a color variable have none: numbers already follow the language, and a color does not change with it. The built-in variables (`deck.name`, `speaker.name`, ...) take none.

```json
{
  "language": "de",
  "variables": {
    "cta": { "type": "text", "value": "Book a demo",
             "translations": { "de": { "value": "Demo buchen" }, "fr": { "value": "Réserver une démo" } } },
    "event-date": { "type": "date", "value": "2026-03-05",
                    "translations": { "fr": { "format": "EEEE d MMMM yyyy" } } }
  },
  "slides": [
    { "title": "Am {{event-date}} in Berlin", "text": "{{cta}}" },
    { "language": "fr", "title": "Le {{event-date}} à Paris", "text": "{{cta}}" }
  ]
}
```

**Which entry is drawn.** The language of the place where the variable is drawn selects it: the slide's declared `language`, else the deck's. The lookup takes the exact tag, then the tag with its last subtag removed, and so on (`zh-Hant-TW`, `zh-Hant`, `zh`), without regard to case, then the plain `value`. A slide in `de-CH` with translations for `de` draws `de`; an extension such as `-u-nu-latn` is not part of the language. The rule is the same for an inline `{{id}}` and a whole `var:id` field, in titles, text, notes, captions, alt text and links. Only a *declared* language selects a translation: a language the engines read from the text (for a deck that declares none) does not, because the reading is made from the text the translation would replace, so a deck with no declared language always draws `value`. The lookup only removes subtags (`zh-TW` falls back to `zh`, never to `zh-Hant`). A deck's header and footer are drawn on every slide, so a variable in them takes the language of the slide it is drawn on: where a slide declares another language than the deck's and does not set that header or footer itself, the resolved deck carries a copy of the deck's furniture on that slide, in its language (only for furniture that uses a variable with translations or a date).

**Other rules.**

- A template may hold translations without a `value`. The variable is filled where the language selects a translation; a place that selects none is unfilled, with the rule every unfilled variable has (a required one is an error in a deck and information in a template, and its token stays; an optional one is empty).
- `maxLength`, `maxLines` and `maxItems` apply to every translation as to `value`; a translation over its limit is the warning `opf/variable-overflow` at the translation's path (`/variables/cta/translations/de/value`), and `maxLines` is measured on the slide that draws it.
- A key is a language tag (as `language` takes one); two keys that differ only in case are the warning `opf/variable-translation-duplicate` and the first in document order is used. A translation that no slide (and not the deck) declares a language for is the warning `opf/variable-translation-unused`.
- **`opf fill`.** A record that gives a value and no translations *removes* the variable's translations in the filled deck, so a German slide cannot keep the template's German text beside a new English value; `opf fill` and `fill()` report each removal (`translationsRemoved`). A date's formats are not removed. A record may give translations itself, as `{ "cta": { "value": "Join us", "translations": { "de": { "value": "Mach mit" } } } }` (with `translations` and no `value`, the template's value stays). The Fill template panel does the same: a value typed there replaces the translations.
- **PowerPoint.** Variables resolve before export, so each slide's text is in that slide's language. Content variables are not stored in the PPTX, so the translations stay in the OPF file; import returns each slide's resolved text.
- **Editor.** The Fill template panel lists a variable's translations as rows (language, value) with **Add translation**, offering the languages the deck and its slides declare first; each change is one undoable edit. The panel's preview, and a canvas that draws variables resolved, draw each slide in its language.

## Built-in variables

Built-ins are read-only variables that come from the deck's own metadata, so a cover can say `{{speaker.name}}, {{speaker.role}} · {{organization.name}}` without declaring anything. Their names are dotted. A user-defined id matches `^[a-z][a-z0-9-]*` and never contains a dot, so a built-in can never collide with a user variable. (The one built-in without a dot, `speakers`, is a reserved id: declaring a variable named `speakers` is a validation error.)

| Built-in | Kind | Source |
| --- | --- | --- |
| `deck.name`, `deck.description` | text | root `name`, `description` |
| `deck.author` | text | root `author` (an array is joined with `, `) |
| `speaker.name`, `.role`, `.email`, `.phone`, `.bio` | text | the first speaker |
| `speaker.photo` | image | the first speaker |
| `speakers` | list | every speaker's name, in order |
| `speaker.<id>.<field>` | as above | the speaker with that id |
| `organization.name`, `.legalName`, `.tagline`, `.domain`, `.email`, `.phone` | text | the primary organization |
| `organization.<id>.<field>` | as above | the organization with that id |
| `organization.logo`, `organization.logo.<shape>` | image, slide-scoped | the primary organization's logo, `full` or the named shape (`stacked`, `icon`, `wordmark`), for the slide's background ([below](#organization-logos)) |
| `organization.<id>.logo`, `organization.<id>.logo.<shape>` | image, slide-scoped | the logo of the organization with that id |
| `slide.number` | text, slide-scoped | the displayed number of this slide in the rendered or exported deck, after pagination (a slide split in two shows two numbers) |
| `slide.section` | text, slide-scoped | this slide's `section`; a slide without one resolves to empty text |
| `deck.slideCount` | text, slide-scoped | the number of slides in the rendered or exported deck, after pagination |

The primary organization is the one with `role: 'primary'`, else the first (the rule the cover logo and the `socials` furniture field use). The speaker and organization fields may be an object or an array. A two-segment name (`speaker.name`) always means the first speaker or the primary organization; a three-segment name (`speaker.ada.name`) addresses an entry by its `id`.

They use the two forms above and work wherever the same kind of user variable works: `{{speaker.name}}` inside any string (`{{speakers|; }}` takes a separator, like any list), and `var:speaker.photo` as a whole field. `var:speakers` splices every name into an array.

```json
{
  "speaker": { "id": "ada", "name": "Ada Lovelace", "role": "CTO", "photo": "asset:ada" },
  "assets": { "ada": { "src": "./photos/ada.jpg", "mediaType": "image/jpeg" } },
  "organization": { "id": "acme", "name": "Acme Corp", "tagline": "Build the future", "logo": { "full": "./assets/acme-logo.svg", "icon": "./assets/acme-mark.svg" } },
  "design": { "footer": { "start": { "image": "var:organization.logo.icon", "text": "{{organization.tagline}}" } } },
  "slides": [{ "id": "cover", "title": "Quarterly review", "subtitle": "{{speaker.name}}, {{speaker.role}} · {{organization.name}}", "image": "var:speaker.photo" }]
}
```

- **Unknown path.** `{{speaker.nickname}}`, `var:organization.nobody.name`, `{{deck.owner}}` or `{{slide.title}}` is a validation error (`variable-unknown-builtin`) and stays as written in a resolved deck. A `speaker.<id>` or `organization.<id>` path whose id does not exist is the same error.
- **Known path, no source value.** The built-in resolves to an empty string (a whole-field reference is omitted) and validation warns (`variable-builtin-missing`), as for an unfilled optional variable.
- **Templates.** A template preview (`examples: true`) uses the document's real metadata for built-ins. When the document has none, the token or reference stays visible, the way an unfilled variable with no example does. Filling the template for real resolves a missing built-in to nothing.
- **Nested tokens.** A built-in text that itself carries a token (`"name": "Review for {{client}}"`) is resolved once; a built-in that refers back to itself stays as written.
- **Not overridable.** `values` cannot set a built-in; change the document field instead.
- **Resolved before composition,** like user variables, so every engine draws the same text (the slide-scoped three are the exception, below). `listBuiltinVariables(presentation)` returns each built-in with its kind, label, `scope` (`deck` or `slide`), current value, whether the document has a source value, and where it is used (pickers and agents; the editor's Fill template panel lists them read-only, the slide-scoped ones as "varies per slide").
- The speaker and organization fields that are *not* built-ins are never drawn automatically: a speaker appears only through these variables, and `Organization.tagline`, `legalName`, `domain`, `email` and `phone` appear only through their built-ins.

### Slide-scoped built-ins

`{{slide.number}}`, `{{slide.section}}` and `{{deck.slideCount}}` (FA-31) depend on the slide being drawn and on the deck after pagination, so they resolve per output slide, at composition time, instead of in the deck-wide pass:

- They work in any string of a slide (title, body text, runs, table cells, chart data, notes) and in header and footer `text`. (The organization logos, [below](#organization-logos), are slide-scoped too, as whole image fields.) They are inline tokens only: `var:slide.number`, any `var:slide.*` and `var:deck.slideCount` are `variable-unknown-builtin`, because every field that would take them is a string. `slide.` is a reserved prefix, so `{{slide.anything-else}}` is `variable-unknown-builtin`.
- `resolveVariables` leaves them as written, also on a complete pass, and never reports them (`variable-unfilled` and `variable-unknown` do not apply). An escaped `\{{slide.number}}` keeps its escape through that pass and draws as the literal text `{{slide.number}}`.
- `resolveSlideVariables(slide, { slideNumber, slideCount })` returns a copy of one slide with the three substituted in every string, with the same walk and exclusions as `resolveVariables` (`extensions` is never searched; code follows the same rule as user tokens). `slide.section` reads the slide's own `section`. The slide's own `design.header` and `design.footer` are left to `layoutFurniture`.
- Engines (renderer, PPTX exporter, editor preview) compose and draw `context.slide` from `resolveSlideContext(deck, index, { slideNumber, slideCount })`, which is that substituted slide for the same numbers `context.options` carries; an engine that builds its own options calls `resolveSlideVariables` per output slide with the `slideNumber` and `slideCount` it gives `composeSlide`. Text is therefore measured with the real value.
- `layoutFurniture` substitutes them in each zone's `text` for the slide it lays out, and every `{{slide.number}}` adds a `slideNumber` entry to `FurnitureTextPart.fields`, so the PPTX exporter writes it as a native slide-number field. `{{deck.slideCount}}` and `{{slide.section}}` are fixed text (PowerPoint has no slide-count field). In body text every slide token is fixed text.
- `paginate` measures with the substituted values but returns slides with the tokens kept, so its output stays a source document, and runs its slide-count fixed point whenever `{{deck.slideCount}}` appears in the deck.
- Validation warns `variable-builtin-missing` at each slide that has no `section` but uses `{{slide.section}}`, in its own strings or in the header or footer it inherits from `design`.

### Organization logos

Logos live on the organization (RR-71, OPF 0.18). `Organization.logo` is one path or Asset for every shape, or up to four shapes, each a path or Asset or `{ "onLight", "onDark" }`:

```json
"organization": [
  { "id": "acme", "name": "Acme", "role": "primary",
    "logo": { "full": { "onLight": "./assets/acme-logo.svg", "onDark": "./assets/acme-logo-white.svg" }, "icon": "./assets/acme-mark.svg" } },
  { "id": "beta", "name": "Beta", "role": "partner", "logo": "./assets/beta.svg" }
]
```

`onLight` is the artwork for light backgrounds (usually dark ink) and `onDark` the one for dark backgrounds. Plain file paths are the simplest source; an HTTPS URL, a data URI or an `asset:<id>` registry entry works too.

- **Placing a logo.** A whole-field reference in any image field: `var:organization.logo` (the full logo), `var:organization.logo.full|stacked|icon|wordmark`, `var:organization.<id>.logo` and `var:organization.<id>.logo.<shape>` for another organization. A header or footer zone writes `"image": "var:organization.logo.icon"`; an image block or a slide `image` works the same way.
- **Fallbacks.** A missing shape falls back to `full`, and `full` to the first defined of `wordmark`, `stacked` and `icon`. Within a shape a missing `onLight` or `onDark` uses the other.
- **Slide-scoped.** The `onLight` or `onDark` asset follows each slide's background, so these references resolve per output slide, like `{{slide.number}}`: `resolveVariables` leaves them as written wherever a slide reaches them (slides, the deck's header and footer, `design.logo`), `resolveSlideVariables(slide, { slideNumber, slideCount, presentation, darkBackground })` and `resolveSlideContext` resolve them in a slide's fields, and `layoutFurniture` in zone images. Anywhere else (a deck watermark, say) no slide background applies and they resolve deck-wide, as on a light background. A reference to an organization without a logo omits the field, as an unfilled optional variable does.
- **Whole fields only.** An inline `{{organization.logo}}` is `variable-unknown-builtin`, as are an unknown shape (`var:organization.logo.banner`) and an unknown organization id. A known organization without a logo is `variable-builtin-missing`.
- **Covers and `design.logo`.** Cover and section slides draw the primary organization's full logo, and picture bullets its icon, with no reference at all. `design.logo` (deck or slide) is only an override: a reference such as `"var:organization.beta.logo"` or `"var:organization.logo.wordmark"` (a named shape wins everywhere the override applies), or `"none"` for no logo. See [design resolution](design-resolution.md#brand-assets-and-layout-hints).
- `listBuiltinVariables` lists every logo and shape with kind `image` and scope `slide` (no `value`; `available` when the organization has a logo).

Header and footer zones carry generated values only as variables in `text`, in the order the author writes them, with `\n` between lines: `"{{organization.name}}"`, `"{{speaker.name}}, {{speaker.role}}"`, `"{{slide.section}}"`, `"{{slide.number}} / {{deck.slideCount}}"`. See [dynamic composition](dynamic-composition.md).

## Templates

A template is an OPF document that is allowed to be incomplete.

- The root `template: true` marks it. Without the marker a deck is a normal deck.
- Validation of a template reports instead of fails. `validate(doc)` returns `valid: true` with `template: true` and `unfilledVariables: ['client', ...]`, and one `opf/variable-unfilled` warning per unfilled variable. A normal deck with an unfilled required variable gets the same finding as an error (category `format`, so `validate(doc, { only: ['format'] })`, `assertValid` and every write command reject it).
- Validation of a normal deck with an unfilled required variable is an error (`required variable 'client' has no value`) at the declaration's path, so a half-filled deck can never be exported by accident.
- Both are checked as the deck they would become: every variable is replaced by its value, its `example`, or a type sample (`Sample text`, `0`, `2000-01-01`, a placeholder image URL, one list entry), and the declarations stay. Errors therefore carry the source's own paths and a template is held to the whole schema: a `number` variable in a text field, a `date` value that is not a date, or a chart cell that resolves to a list are all reported.
- `validate(doc, { template: true | false })` overrides the marker, and `validate(doc, { values })` fills before checking.
- Unused variables warn (`declared but never used`), as do tokens naming undeclared ids.
- A variable with a `value` is a default: filling overrides it, leaving it blank in a data row keeps it.

A template is a normal OPF file for everything else: the editor opens it, `opf validate` and `opf edit` accept it, pagination and bundling work on it, and renderers preview it.

### Placeholder content

"Empty slots the author must fill" are required variables. There is no separate placeholder construct. A slide, block or field that should not exist unless supplied uses an optional variable (`required: false`): its `var:id` field is omitted when the variable is unfilled.

A group (a block with `blocks`, at any depth in a slide) whose content variables are all optional and all unfilled is optional content as a whole (LH-30): it is omitted with everything in it, so a picture, a card or a heading never stays behind without the text it framed. A group that uses no content variable, or any required or filled one, is kept; color variables and built-ins do not count. The resolution reports each omitted group as `variable-group-omitted` (info). Validation fills every variable with its example or a sample, so it cannot see the omission: it reports the same group as `opf/variable-group-omitted` (info) instead, and a template says which groups go when it is filled without them.

```json
{ "blocks": [{ "blocks": [{ "image": "./portrait.jpg" }, { "text": "var:quote" }] }] }
```

With `quote` optional and unfilled the whole group, the portrait included, is omitted; with a value both draw.

## Resolution

```ts
resolveVariables(presentation, values?, options?) => {
  presentation,   // the concrete deck
  diagnostics,    // { code, severity, path, id, message }[]
  unfilled,       // required variable ids with no value
  examplesUsed,   // ids filled from their `example`
  complete,       // unfilled.length === 0
}
```

Pure and deterministic: no clock, locale, time zone, network, file access or randomness, and no model call. The function never invents content. A variable's value comes from `values`, then from the declaration's `value`, and only with `options.examples` from its `example`. The input is never mutated; unchanged parts of it are shared with the result, so treat the result as immutable.

| Option | Effect |
| --- | --- |
| `examples` | Use each unfilled variable's `example` (template previews). |
| `partial` | Allow unfilled required variables (informational). Their tokens and references stay as written and their declarations stay in the output, so a second pass can finish the deck. |
| `template` | Override the root marker: a template treats unfilled variables as informational. |
| `strict` | Throw `OPFVariableError` when any diagnostic has severity `error`. |

The result of a complete pass:

- Content variables are substituted and their declarations removed, so resolving the result again changes nothing (no double expansion, no re-interpreted `\{{`).
- Color variables keep their declarations and their `var:` references (the renderers and the exporter resolve them as before), with values from `values` or `example` written in.
- The root `template` marker is removed.
- The result validates as an ordinary deck.

Values are coerced per kind, so data files work as they are: number accepts a finite number or a strict decimal string (`"1250000"`, not `"1,250,000"`); date accepts `YYYY-MM-DD` or an ISO date-time (the date part is kept, no zone conversion); list accepts an array, or a string split on newlines; text accepts a string, a number, a boolean or runs; image accepts a string or `{src}`; url accepts http, https, mailto and tel; color accepts hex. `null`, `undefined` and, for every kind but text, a blank string mean "not provided". A rejected value is an `error` diagnostic (`variable-invalid-value`) and falls back to the declaration. A value for an undeclared variable is a `variable-unknown-value` warning.

Diagnostic codes: `variable-overflow` (warning: a value past its `maxLength` or `maxItems`), `variable-unfilled` (error in a deck, info in a template or partial fill), `variable-invalid-value`, `variable-format` (an unusable number or date pattern), `variable-unknown` (undeclared token), `variable-unknown-builtin`, `variable-builtin-missing`, `variable-unknown-value`, `variable-unused`, `variable-example-used`, `variable-rich-flattened`, `variable-group-omitted` (info: a group of only unfilled optional variables, omitted whole).

`listVariables(presentation, values?)` returns each declaration with `filled` and every place it is used (`uses: [{ path, form: 'token' | 'reference' }]`). Fill forms, agents and the editor read it.

## Previews and export

The renderer, the PPTX exporter and the editor call `resolveVariables` at their entry points, so preview and export agree on text, numbers, dates, images and lists:

- `toSvg`, `resolvePresentation` and `toPptx` accept `variables` (the values) and resolve the deck first when it uses content variables or is a template. A deck without them is untouched, byte for byte.
- A template is previewed and exported with each unfilled variable's `example`, and reports `variable-example-used` through `onDiagnostic` (PPTX) so the sample content is never silent. A variable with no example keeps its `{{id}}` text visible; nothing is made up.
- A normal deck with an unfilled required variable is refused: `OPFRenderError` or `OPFPptxError` with code `unfilled-variables`.
- `variables: false` draws the document as authored, tokens and `var:` references visible (the editor canvas's view of a template).
- A core older than this feature (no `resolveVariables`) leaves variable-free decks working and rejects a deck that uses content variables at validation, as any unknown schema construct is rejected.

The PPTX file contains the resolved text. The template form is not stored in the package, so importing the PPTX returns the filled deck, not the template (see [Follow-ups](#follow-ups)).

## Decks from data: `opf fill`

```
opf fill <template|-> <data|-> [output|pattern] [--data-format csv|tsv|json]
         [--delimiter <c>] [--no-header] [--row-key <column>] [--flatten] [--combine]
         [--partial] [--examples] [--from <format>] [--to <format>] [--force] [--fail-on <level>]
```

- **What the deck keeps.** A filled deck keeps its tokens and variables, with the values written in, and `madeFrom` names its template, its data and its row, so [`opf refresh`](filled-decks.md) can bring in new numbers later. `--flatten` writes the values into the slides and drops the variables; `--combine` always does.
- **Records.** A JSON object is one record. A JSON array of objects, a CSV or TSV file, `{columns, rows}` and a row matrix give one record per row; CSV and TSV columns are matched to variable ids by header name. JSON keeps rich values (text runs, lists, Asset objects); CSV and TSV cells are strings that coerce per kind. A blank cell keeps the declared value.
- **Outputs.** One record gives one deck (the output, default stdout). Several records need a file name pattern as the output (one file per record; `{n}` is the zero-padded index and `{column}` a slug of that column's value, so `decks/qbr-{client}.opf.md`; a repeated name gets `-2`, `-3`) or `--combine` (one deck whose slides are the filled slides of every record in order, with repeated slide ids suffixed by the record index; deck-level fields come from the first record).
- **Translations.** A record's value for a variable that has [translations](#translations) removes them (reported in the summary as `translationsRemoved`; a date's formats stay). A record may give the translations itself: an object whose keys are exactly `value` and/or `translations` (with `translations` alone the template's value stays), for example `{ "cta": { "value": "Join us", "translations": { "de": { "value": "Mach mit" } } } }` in a JSON record.
- **Failure.** An unfilled required variable, a value of the wrong kind or an unusable format fails with exit code 1 and the offending record and variable, before any file is written. `--partial` allows unfilled variables and keeps their declarations; `--examples` fills them from their example.
- **Overlap with `ingest`.** `ingest` turns tabular data into a table or chart *content* payload and shares the same CSV/TSV/JSON parser. `fill` maps rows onto *variables* of a deck the author designed. They compose: a chart whose rows come from a data file stays `ingest`; a chart cell that varies per client is a `var:` reference.
- Relative image paths in data are written as given, so they resolve against the OPF file's final location. Prefer HTTPS URLs, data URIs, `asset:` ids or absolute paths in data files, or write decks next to their images.

## Editor

The editor package exposes the fill model (`@openpresentation/opf-editor/templates`) and a **Fill template** panel (`/template-panel`, mounted by the playground): variables listed with typed inputs (text, multi-line text, number, date, color, URL, list, and an image source with file upload or `asset:` pick), required and filled state, where each is used, a live preview that re-resolves on every change, and a count of unfilled variables. Inserting a variable token into a text field (declaring a new variable in the same edit when asked) is an edit through the session, so it validates and undoes like any other. Filling is one undoable edit that keeps the variables with their values, so the panel can change them later or take new values from a data file (`refresh`). The canvas draws a template with its tokens (renderer option `variables: false`) and a filled deck with its values; the text being edited shows its tokens, so an inline edit never overwrites one. See the editor README.

## Decisions

Each is vetoable; the alternative says what changing it would cost.

1. **Token syntax `{{id}}` with ids matching the existing variable id pattern.** Familiar from Mustache, Handlebars and Jinja, readable in JSON, and not a valid identifier in prose. Alternatives: `${id}` (collides with template literals in code), `[[id]]`, dotted paths such as `{{client.name}}` for user variables (no nesting exists in the variable model; nested records are a follow-up). Dotted names are reserved for the [built-in variables](#built-in-variables), which is why a user id can never contain a dot.
2. **Escape `\{{`.** One rule with one sequence. `{{{{` doubling was rejected because it is ambiguous next to a real token.
3. **Whole-field `var:id` carries typed values; inline `{{id}}` always makes text.** One reason each: a chart cell needs a number, a title needs a string. `var:` already existed for colors.
4. **No `{ "var": "id" }` TextRun form.** Tokens inside a run's `text` give the same styling (`{ "text": "{{client}}", "bold": true }`) without a schema change to `TextRun`, and rich values travel through `var:id`. A second form would double the surface every consumer must handle.
5. **Kinds: color, text, number, date, image, url, list.** `boolean` and nested record or table kinds are not included: no field consumes a boolean, and per-row structure belongs to `ingest` and the follow-up `repeat` construct.
6. **A root `template: true` marker plus a `validate` option**, not an implied notion ("has unfilled variables"). An explicit marker keeps the strictness for normal decks (an unfilled variable cannot slip through) and survives in the file for editors and the gallery.
7. **`value` is both the default and the current value; `example` is only illustration.** A third `default` field was rejected as redundant. `required` defaults to `true`.
8. **Undeclared tokens stay literal.** Existing decks with `{{` in text, or code samples, are never altered.
9. **Content declarations are consumed by resolution; color declarations stay.** Idempotence and backward compatibility respectively.
10. **Renderers and the exporter call `resolveVariables`** (rather than require resolved input), so the editor can pass its in-progress values straight to the preview. Templates preview with examples; decks with unfilled required variables are refused at export.
11. **No template provenance in PPTX in this release.** The package stores the resolved deck. Re-import returns the filled deck. Storing the template form needs a provenance part and a re-import path; recorded as a follow-up.
12. **`opf fill`: a deck per record, plus `--combine`; no `repeat` construct yet.** A slide marked `repeat` (one instance per row inside one deck, with shared slides emitted once) is the natural next step but needs a schema addition and a per-record scope; `--combine` covers "one slide group per record" without it.
13. **English number formats only; date names follow the language.** Number separators are fixed so output never depends on host locale; month and weekday names are the language's, from a generated table (FR-10), never the host's. A `locale` field is not needed: a subtag on `language` says it (`de-AT`).
14. **Optional unfilled variables vanish; required ones never do.** The resolver does not guess a replacement for a missing value. A group whose content variables are all optional and unfilled vanishes whole, its static content too (LH-30). Alternative: omit only the fields, which leaves a picture or card with no text.

15. **Built-ins are dotted and read from the document, not declared, and per-slide values are slide-scoped built-ins (FA-31, owner decision 2026-10-09).** A dot can never appear in a user id, so there is no collision rule to learn. The cost is one non-dotted name, `speakers`, which is reserved. `{{slide.number}}`, `{{slide.section}}` and `{{deck.slideCount}}` resolve per output slide at composition time (`resolveSlideVariables`, `layoutFurniture`), and a furniture `{{slide.number}}` keeps the native PPTX field, so headers and footers need no flags and no second template syntax (the 0.16 `organization`, `speaker`, `section`, `slideNumber` and `slideNumberFormat` keys and `{current}`/`{total}` are removed). Alternative: keep per-field booleans, which fix the order of values in a zone and duplicate the built-ins.
16. **A missing built-in source resolves to nothing with a warning (previews of a template keep the token).** An unknown path is an error because it is a typo, not missing data.

## Limits

- A variable's own `value` is taken literally: a token inside a value (`{{other}}`) is not expanded, so variables do not refer to each other.
- Formulas read numbers and text of the same deck. There are no loops, dates or lookups in them. A deck that needs those generates its data upstream.
- A variable cannot change structure beyond splicing a list into an array and omitting an optional field. Which slides exist is the author's choice (or `opf fill`'s per-record decks).
- Variables that point at relative image paths depend on where the filled file is saved.
- Schema support is not fidelity: the renderer and exporter lay out the resolved deck, so a long substituted value can overflow like any long authored value. Declare [limits](#limits-on-a-value) to be told before it does, and check the filled deck with the usual composition diagnostics.

## Follow-ups

- A `repeat` slide construct and per-record scoping for one-deck-many-records fills.
- Template provenance in PPTX export (re-import returns the template), and importing a PowerPoint deck with `{{id}}` tokens as a template.
- Locale-aware number and date formats; conditional visibility of a block.
- pptx.gallery: a template gallery and "use this template" flow; the gallery's examples gain optional variables.
- Image variables backed by a host asset picker in hosts other than the playground.
- A JSON Schema for a template's values file, generated from `listVariables`, for agents and form builders.
