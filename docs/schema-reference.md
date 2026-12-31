# OPF Presentation Schema Reference

This reference documents the author-facing shape of a complete `*.opf.json` presentation document. It summarizes the canonical schema in `spec/schemas/opf.schema.json`; the schema remains the source of truth for validators.

## Document Contract

- Schema id: `https://openpresentation.org/schema/opf/v1`
- Required top-level fields: `slides`
- Additional top-level fields: not allowed

## Top-Level Fields

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | no | `const:"https://openpresentation.org/schema/opf/v1"` | Optional OPF schema version. When omitted, validators and engines should assume the latest supported OPF schema. |
| `opf` | no | `string` | Optional hint: the version of the format the file is written for, as 'major.minor' text. No file needs it, and a tool never adds it on its own; a tool that saves a file with it raises an earlier version to its own and... |
| `id` | no | `string` | Optional identity of the document: an opaque, non-empty string that says 'this is the same deck' across saves, exports, imports and publishes. Core never makes one (it has no clock and no randomness); 'opf create' and... |
| `name` | no | `string` | Display name of the presentation for GUI/TUI lists, library/search indexing, OS-level metadata, and default export filenames. This is deck identity, not slide content. Use slides[].title and slides[].subtitle for text... |
| `description` | no | `string` | Free-form prose describing what this presentation is about. Used by agents and humans as a deck-level summary; complements purpose (the goal) and narrative (the structured storyline). Also the built-in variable 'deck.... |
| `filename` | no | `string` | Optional base filename for exports (without extension). The opf CLI (convert) and the editor strip a trailing .pptx, .pdf, .png, or .svg (case-insensitive) and append the target format's extension. When omitted, they... |
| `organization` | no | `oneOf:ref:Organization / array<ref:Organization>` | Organization associated with the presentation, usually the presenting company. Array form supports hosts, partners, clients, and sponsors. The primary organization (Organization.role 'primary', else the first item) su... |
| `speaker` | no | `oneOf:ref:Speaker / array<ref:Speaker>` | Person presenting the deck. Array form supports panels and multi-speaker decks. The first speaker is the primary speaker: the built-in variables 'speaker.<field>' read it, 'speakers' lists every name, and 'speaker.<id... |
| `author` | no | `oneOf:string / array<string>` | Optional credit for the person who authored or contributed to the deck, distinct from speaker. Array form supports multiple contributors. Also the built-in variable 'deck.author' (an array joined with ', '). |
| `audience` | no | `oneOf:string / ref:Audience / array<oneOf:string / ref:Audience>` | Intended audiences for the presentation. Accepts any of: - A single string: an audiences reference ('executive', or 'acme:board' for a record of the catalogs.acme group), or free-form text ('Series B investors'). A st... |
| `purpose` | no | `oneOf:string / ref:Purpose` | Primary goal of the presentation. Accepts either: - A string: a purposes reference ('decide', or 'acme:fundraise' for a record of the catalogs.acme group), or a free-form goal ('Raise a Series B round of $30M'). A str... |
| `language` | no | `oneOf:ref:LanguageTag / ref:Language` | Language of the presentation content, an engine vocabulary: a BCP-47 language tag, validated directly with no catalog lookup. Accepts either: - A BCP-47 tag ('en-US', 'en-GB', 'ja', 'zh-Hans', 'ar-SA'). - An inline La... |
| `tone` | no | `oneOf:ref:CatalogReference / ref:Tone` | Desired tone for the presentation. Accepts either: - A tones reference: a bare id ('formal') or 'name:id' for a record of a named catalogs group. - An inline Tone object for custom tone metadata or overrides on a refe... |
| `takeaway` | no | `oneOf:string / array<string>` | Audience-facing takeaway the presentation should leave behind. Array form supports multiple takeaways. Deck-level intent used by AI to seed and pressure-test slide content. |
| `duration` | no | `integer` | Target presentation duration, as an integer number of minutes. The opf-render presenter view counts the elapsed time against it, and core validate warns when it lies outside the resolved narrative's 'duration' range.... |
| `keywords` | no | `array<string>` | Search words of the deck, for categorization, search and filtering (never drawn; the words over a slide's title are its tag). Lowercase kebab-case is recommended for consistency across a deck library. |
| `design` | no | `ref:Design` | Optional design system covering theme, color scheme, font scheme, dimensions, background, logo, watermark, header, and footer applied to the deck. When omitted, engines use their default design configuration. |
| `variables` | no | `ref:Variables` | Optional named variables: deck colors referenced as 'var:<id>' (the original use), and typed content variables (text, number, date, image, url, list) referenced inline as '{{<id>}}' or whole as 'var:<id>'. Variables a... |
| `template` | no | `boolean` | Marks this document as a template: an incomplete OPF file. A template declares variables (top-level 'variables') and references them from content, and may leave required variables unfilled; validation then reports the... |
| `version` | no | `integer` | A number raised with every change to this deck. On a template it lets a tool say that a deck was filled from version 3 and the template is now at 4: a filled deck records it as 'madeFrom.templateVersion' and does not... |
| `madeFrom` | no | `ref:MadeFrom` |  |
| `locked` | no | `ref:Locked` | Locks the whole deck: see Locked. Variables can still be filled in, and a slide opens itself again with 'locked': false. Slides cannot be added, deleted or moved in a locked deck. |
| `narrative` | no | `ref:CatalogReference` | The deck's narrative plan, by reference: a bare narratives id ('classic-story') or 'name:id' for a record of a named catalogs group ('acme:founder-pitch'). The deck holds only this pointer; the plan (the arc, its beat... |
| `slides` | yes | `array<ref:Slide>` | Ordered array of slides that make up the presentation. |
| `references` | no | `array<ref:Reference>` | Sources that text runs cite with 'cite'. Ids are unique. A cited reference is listed in the footnote area of every slide that cites it, with a marker number assigned per deck in order of first use; a reference no run... |
| `comments` | no | `array<ref:Comment>` | Review comments on the deck, a slide or a block, with their replies. Comments are never drawn: no picture, PDF, video or web page shows them, and a PPTX carries them only when the export asks for them ('comments: true... |
| `datasets` | no | `ref:Datasets` | Optional shared data tables, keyed by id. A chart ('chart.data': { "dataset": "<id>" }) or a table ('table': { "dataset": "<id>" }) references one instead of holding its own copy; engines inline the reference before c... |
| `datasources` | no | `ref:DataSources` | Optional data sources, keyed by id: the places data comes from (a warehouse, a workbook, an API), described once. A dataset or inline chart data names one with 'datasource': "<id>" and records what it took, when and b... |
| `icons` | no | `ref:Icons` | Optional deck-local icons, keyed by name: an author's or an LLM's own SVG, written once and named by any `icon` of the deck. See docs/icons.md. |
| `catalogs` | no | `ref:Catalogs` | The catalog records this document embeds, grouped by the catalog they came from: 'default' (the catalog bare ids come from), 'custom' (records the document defines itself) and any number of named catalogs ('acme', ref... |
| `extensions` | no | `object` | Custom data passthrough for agent workflows; ignored by the engine but preserved across read/write round-trips. |
| `assets` | no | `ref:Assets` | Optional reusable asset registry for images, data files, videos, documents, fonts, and other resources referenced elsewhere in the deck via 'asset:<id>' strings. Write it as the last key of the file, so the slides sta... |

## Object And Type Reference

### Assets

- Type: `object`
- Required fields: none
- Purpose: Reusable asset registry for resources used by slides, charts, metadata, and design. Keys are stable asset ids referenced elsewhere as 'asset:<id>'. Each asset can be a source string or an object with src plus optional metadata.

_No named properties._


### Asset

- Type: `oneOf:string / object`
- Required fields: none
- Purpose: Reusable or inline resource. A string is shorthand for { "src": value }. Source strings accept 'asset:<id>' references, pictures of a library ('<library>:<picture>', such as 'opf-maps:us-states'), HTTPS URLs, data URIs, relative paths resolved against the OPF file location, or local filesystem paths. Use object form when metadata such as alt text, title or mediaType matters.

_No named properties._


### ImagePayload

- Type: `oneOf:string / ref:Picture`
- Required fields: none
- Purpose: A picture: its source, or an object with the source and its settings (Picture).

_No named properties._


### ImageCallout

- Type: `object`
- Required fields: `text`, `x`, `y`, `width`, `height`

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `text` | yes | `string` | Plain editable text. Native edits preserve current words; an empty string is retained. |
| `x` | yes | `ref:FiniteNumber` | Signed fraction of the visible image frame width from its physical left edge. A callout points at pixels, and a picture never mirrors, so this coordinate is physical in every language. Negative values or values greate... |
| `y` | yes | `ref:FiniteNumber` | Signed fraction of the visible image frame height from its physical top edge. Negative values or values greater than 1 position the panel outside the image; its text is not clipped to the image. The slide crops what l... |
| `width` | yes | `number` | Positive fraction of the visible image frame width, at most 1. The signed x origin controls placement outside the frame. |
| `height` | yes | `number` | Positive fraction of the visible image frame height, at most 1. The signed y origin controls placement outside the frame. |


### Audience

- Type: `object`
- Required fields: none
- Purpose: Inline audience metadata for the presentation. Use 'id' to reference an audiences record (a bare id or 'name:id') and override selected fields, or use 'name' for a custom inline audience.
- Conditional requirement: `id` or `name`

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | no | `ref:CatalogReference` | Optional audiences reference (a bare id or 'name:id') resolved before applying the inline overrides. |
| `name` | no | `string` | Human-readable audience name shown in pickers. |
| `summary` | no | `string` | One-sentence positioning of the audience. |
| `description` | no | `string` | Longer prose describing the audience and how to address them. |
| `seniority` | no | `enum:ic \| manager \| director \| vp \| c-suite \| mixed` | Typical seniority level of the audience. |
| `technicalFluency` | no | `enum:low \| medium \| high \| mixed` | Typical technical fluency of the audience. |
| `decisionPower` | no | `enum:informational \| advisory \| decision-maker` | Whether the audience is expected to be informed, advise, or decide. |
| `attentionBudgetMinutes` | no | `number` | Realistic upper bound on focused attention for a single presentation, in minutes. |
| `recommendedNarratives` | no | `array<string>` | Soft cross-link: narrative ids that work well for this audience, for picker UIs. Never resolved, embedded or validated as references. |
| `recommendedTones` | no | `array<string>` | Soft cross-link: tone ids that work well for this audience, for picker UIs. Never resolved, embedded or validated as references. |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |


### Purpose

- Type: `object`
- Required fields: none
- Purpose: Inline purpose metadata for the presentation. Use 'id' to reference a purposes record (a bare id or 'name:id') and override selected fields, or use 'name' for a custom inline purpose.
- Conditional requirement: `id` or `name`

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | no | `ref:CatalogReference` | Optional purposes reference (a bare id or 'name:id') resolved before applying the inline overrides. |
| `name` | no | `string` | Human-readable purpose name shown in pickers. |
| `summary` | no | `string` | One-sentence positioning of the purpose. |
| `description` | no | `string` | Longer prose describing when to use this purpose and how it should shape a deck. |
| `outcome` | no | `string` | Desired audience outcome after the presentation. |
| `successCriteria` | no | `array<string>` | Observable signals that the deck accomplished this purpose. |
| `recommendedNarratives` | no | `array<string>` | Soft cross-link: narrative ids that work well for this purpose, for picker UIs. Never resolved, embedded or validated as references. |
| `recommendedTones` | no | `array<string>` | Soft cross-link: tone ids that work well for this purpose, for picker UIs. Never resolved, embedded or validated as references. |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |


### Language

- Type: `object`
- Required fields: `bcp47`
- Purpose: Inline language metadata for the presentation: a BCP-47 'bcp47' tag plus overrides of what engines know about it. Languages are an engine vocabulary, not catalog records, so there is no 'id'.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `name` | no | `string` | Human-readable language name. |
| `bcp47` | yes | `ref:LanguageTag` | BCP-47 language tag used for locale-aware rendering, proofing, and accessibility metadata. Use 'en-GB' for UK English; 'en-UK' is not a valid BCP-47 region form. |
| `ooxmlLang` | no | `string` | Culture tag for OOXML text-run language attributes (a:rPr/@lang, a:endParaRPr/@lang), in the language-[Script-]REGION form Office recognizes (e.g. 'ja-JP', 'ar-SA', 'ms-MY', 'nb-NO', 'fil-PH', 'zh-CN'). Without it, en... |
| `code` | no | `string` | ISO 639-3 or 639-2 language code carried for engines that prefer ISO codes. |
| `direction` | no | `enum:ltr \| rtl` | Base text direction for the language. When omitted, engines derive it from the script: Arabic (Arab), Hebrew (Hebr), Syriac (Syrc), Thaana (Thaa), N'Ko (Nkoo), Adlam (Adlm), Samaritan (Samr), Mandaic (Mand) and Hanifi... |
| `script` | no | `string` | ISO 15924 script code of the language's writing system. The script selects the OOXML font slot the language's text uses: East Asian scripts (Hans, Hant, Hani, Jpan, Kore, Hang, Hira, Kana, Bopo, Yiii) use the eastAsia... |
| `fontScheme` | no | `ref:CatalogReference` | Font-scheme reference (a bare id or 'name:id') for this language's script slot when targeting PowerPoint output. Its heading and body families fill the language's script slot (eastAsian or complexScript, chosen by 'sc... |
| `googleFontScheme` | no | `ref:CatalogReference` | Font-scheme reference (a bare id or 'name:id') used in place of 'fontScheme' when resolving script fonts for Google Slides output. |
| `summary` | no | `string` | One-sentence note about coverage or font defaults. |
| `description` | no | `string` | Longer prose describing the language record and any font-pairing rationale. |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |


### Tone

- Type: `object`
- Required fields: none
- Purpose: Inline tone metadata for the presentation. Use 'id' to reference a tones record (a bare id or 'name:id') and override selected fields, or use 'name' for a custom inline tone.
- Conditional requirement: `id` or `name`

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | no | `ref:CatalogReference` | Optional tones reference (a bare id or 'name:id') resolved before applying the inline overrides. |
| `name` | no | `string` | Human-readable tone name shown in pickers. |
| `summary` | no | `string` | One-sentence positioning of the tone. |
| `description` | no | `string` | Longer prose describing the tone and the kinds of decks it suits. |
| `voiceCues` | no | `array<string>` | Short directives that shape AI generation toward this tone. |
| `avoid` | no | `array<string>` | Anti-patterns that AI generation should not produce when this tone is active. |
| `samplePhrases` | no | `array<string>` | Short example phrases that exemplify this tone. |
| `recommendedNarratives` | no | `array<string>` | Soft cross-link: narrative ids this tone pairs well with, for picker UIs. Never resolved, embedded or validated as references. |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |


### Organization

- Type: `object`
- Required fields: `id`, `name`
- Purpose: An organization associated with the presentation, typically the presenting company, but also hosts, partners, clients, or sponsors. The primary organization (role 'primary', else the first one) supplies the cover and section logo (unless design.logo overrides it) and the 'socials' header/footer field (its socials). Every field is also a built-in variable ('{{organization.name}}', 'organization.<id>.<field>'), and every logo a slide-scoped image ('var:organization.logo.icon', 'var:organization...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | `string` | Stable identifier for the organization, used to reference it from Speaker.organization and to address it in built-in variables as 'organization.<id>.<field>'. Must be unique among organizations (a duplicate is a valid... |
| `name` | yes | `string` | Display name. The built-in variable 'organization.name' (primary organization) or 'organization.<id>.name' carries it into any string, such as a header or footer text of '{{organization.name}}'. |
| `legalName` | no | `string` | Optional legal entity name when it differs from the display name. Never drawn automatically; available as the built-in variable 'organization.legalName'. |
| `logo` | no | `oneOf:ref:Asset / ref:OrganizationLogo` | The organization's logo. A path, URL or Asset is one logo for every shape; an object gives up to four shapes (full, stacked, icon, wordmark), each a path or Asset, or { onLight, onDark } for the two backgrounds. A pat... |
| `domain` | no | `string` | Bare internet domain for the organization. Never drawn automatically and not used to look up assets; available as the built-in variable 'organization.domain'. |
| `email` | no | `string` | General contact email for the organization. Never drawn automatically; available as the built-in variable 'organization.email'. |
| `phone` | no | `string` | Main contact phone number for the organization. E.164 format is recommended. Never drawn automatically; available as the built-in variable 'organization.phone'. |
| `tagline` | no | `string` | Short tagline. Never drawn automatically (cover slides do not show it); available as the built-in variable 'organization.tagline', for example in a footer 'text' of '{{organization.tagline}}'. |
| `role` | no | `enum:primary \| partner \| client \| sponsor \| host` | Role of the organization relative to the presentation. Only 'primary' has behavior: it selects the primary organization (cover and section logo, the 'socials' header/footer field, and the 'organization.<field>' built-... |
| `socials` | no | `ref:Socials` | Optional social media handles or URLs for the organization. The primary organization's socials render in header/footer zones that set socials: true; otherwise they are authoring metadata. |


### Speaker

- Type: `object`
- Required fields: `id`, `name`
- Purpose: A person presenting the deck. A speaker is drawn only through built-in variables ('{{speaker.name}}' inside any string, a header or footer text included, and 'var:speaker.photo' as a whole image field). No layout, cover or bio slide places a speaker on its own. See docs/templates-and-variables.md.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | `string` | Stable identifier for the speaker. Must be unique among speakers (a duplicate is a validation error). Addresses this speaker in built-in variables as 'speaker.<id>.<field>', such as '{{speaker.alice.role}}'. |
| `name` | yes | `string` | Display name. Built-in variable 'speaker.name' (first speaker) or 'speaker.<id>.name'; every name is listed by 'speakers'. |
| `role` | no | `string` | Job title or role. Built-in variable 'speaker.role' (or 'speaker.<id>.role'), for example in a footer text of '{{speaker.name}}, {{speaker.role}}'. |
| `photo` | no | `ref:Asset` | Source for the speaker's headshot image. Accepts an HTTPS URL, data URI, relative path (resolved against the OPF file location), local path, or 'asset:<id>' reference. Common formats are JPG or PNG; SVG is not appropr... |
| `email` | no | `string` | Contact email. Never drawn automatically; available as the built-in variable 'speaker.email'. |
| `phone` | no | `string` | Contact phone number for the speaker. E.164 format is recommended. Never drawn automatically; available as the built-in variable 'speaker.phone'. |
| `bio` | no | `string` | Short biographical paragraph. Never drawn automatically; available as the built-in variable 'speaker.bio', for a bio or 'about the speaker' slide you write. |
| `organization` | no | `string` | Reference to an Organization.id in organization; it must name an existing organization (a validation error otherwise). Attribution metadata for hosts: no engine draws it or changes which organization is primary becaus... |
| `socials` | no | `ref:Socials` | Optional social media handles or URLs for the speaker. Authoring metadata only: nothing draws speaker socials and there is no built-in variable for them (the 'socials' header/footer field draws the primary organizatio... |


### Socials

- Type: `object`
- Required fields: none
- Purpose: Social media handles or URLs, keyed by platform. The keys are an engine vocabulary validated directly (no catalog lookup): engines link a handle with the platform's URL pattern and handle prefix (spec/reference/engine-vocabularies.json). Each value is a string, either a full URL or a platform handle (e.g., '@acme'). Brand colors and icons are catalog display metadata for authoring UIs; engines render the profile URL, not icons or brand colors. Used both for organization and speaker records.

_No named properties._


### Design

- Type: `object`
- Required fields: none
- Purpose: Visual design system applied to the presentation; individual slides may override fields via Slide.design.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `theme` | no | `ref:CatalogReference` | Theme for the deck: a themes reference, a bare id ('studio') or 'name:id' ('acme:brand'). The theme supplies the default color scheme, font scheme, background and dimensions; design.colorScheme, design.fontScheme, des... |
| `colorScheme` | no | `oneOf:string / ref:ColorScheme` | Color scheme for the presentation. Accepts two forms: - A colorSchemes reference: a bare id ('cool-horizon') or 'name:id' ('acme:ocean'). - Object form: a ColorScheme with an optional 'id' reference as the base plus s... |
| `fontScheme` | no | `oneOf:string / ref:FontScheme` | Font scheme for heading, body, accent, and code text. Accepts two forms: - A fontSchemes reference: a bare id ('aptos') or 'name:id' ('acme:inter'). - Object form: a FontScheme with an optional 'id' reference as the b... |
| `dimensions` | no | `oneOf:ref:DimensionPreset / ref:Dimensions` | Slide dimensions and aspect ratio. String shorthand such as 'widescreen' is equivalent to { preset: 'widescreen' }. |
| `background` | no | `anyOf:ref:BackgroundShortcut / ref:Background` | Default slide background applied across the deck unless overridden on a slide (slides.N.design.background); the resolved theme's background is the fallback. A slide that holds only a message draws on the accent surfac... |
| `variant` | no | `oneOf:ref:ColorVariantSlot / ref:ColorVariant` | Optional color variant, as a background slot ('light1', 'light2', 'dark1', 'dark2', or an accent 'accent1' to 'accent6'; the same as { background: slot }) or the object form, which is needed only for an accent order:... |
| `logo` | no | `oneOf:string / const:"none"` | Which logo covers, section dividers and picture bullets draw. Logos live on the organization (Organization.logo); without this field covers and sections draw the primary organization's full logo and picture bullets it... |
| `watermark` | no | `oneOf:const:"none" / ref:Asset / ref:Watermark` | Optional decorative watermark applied across slides: an image or a text stamp, in the fixed frame and at the opacity described on Watermark. Use 'none' to suppress an inherited watermark in slide-level design; a strin... |
| `decoration` | no | `array<ref:DecorationShape>` | Shapes and pictures drawn behind every slide, on its background and below its content, in array order (later entries on top): a band along an edge, a line under the title, a mark in a corner. They never move content.... |
| `header` | no | `oneOf:const:"none" / ref:HeaderFooter` | Repeated header furniture rendered outside the main slide content: its zones (start, center, end) and the look of its text (fontSize, fontWeight, color, letterSpacing, caps). Use 'none' to suppress an inherited header... |
| `footer` | no | `oneOf:const:"none" / ref:HeaderFooter` | Repeated footer furniture rendered outside the main slide content: its zones (start, center, end) and the look of its text (fontSize, fontWeight, color, letterSpacing, caps). Use 'none' to suppress an inherited footer... |
| `title` | no | `ref:TitleStyle` | The title of every slide: its size, weight, color, letter spacing, capitals, alignment, position, width, whether it is hidden, and rule, in one object. Each field is resolved on its own, nearest first: the slide's des... |
| `titleSlide` | no | `ref:TitleSlideStyle` | The title and subtitle of a title slide: a slide whose title is its message, such as a cover, a section or a closing. A slide is a title slide when its layout record's type is title or section (the gallery's covers an... |
| `subtitle` | no | `ref:SubtitleStyle` | The subtitle of every slide: the keys of design.title without position, width and hidden (the subtitle follows the title, or sits in its layout's subtitle region). Each field is resolved on its own, nearest first: the... |
| `align` | no | `enum:start \| center \| end` | Default horizontal alignment of the body text: text blocks, quotes and metrics (not the title, which follows design.title.align). The nearest 'align' wins: a run's (for its paragraph), then the block's, then its group... |
| `surface` | no | `enum:card \| none` | The surface the body blocks are drawn on: 'card' draws each body block on a card (the card design.card describes, else the scheme's card neutral with its border and a small corner radius), its content inset from the c... |
| `card` | no | `ref:CardStyle` | What a card looks like: its fill, border, corner radius, shadow and the room inside it, set once for every card of the slide or deck. It styles every card: the automatic card of design.surface 'card', a block's, group... |
| `image` | no | `ref:DesignImage` | How the pictures of image blocks are drawn: fit, the default fit of a picture that sets none. Each field resolves on its own: the slide's design, then the slide's layout record's design, then the deck's design, then t... |
| `table` | no | `ref:TableStyle` | How the tables are drawn: 'lines', 'banded', 'grid', 'plain', or an object with header and body colors. Each field resolves on its own: the table's own style, then the slide's design, then the slide's layout record's... |
| `advance` | no | `ref:Advance` |  |
| `transition` | no | `ref:Transition` |  |
| `list` | no | `ref:DesignList` | How the lists are drawn: bullet, the marker of list and bullets entries, and style, how the entries are arranged. Each field resolves on its own: the slide's design, then the slide's layout record's design, then the d... |
| `timeline` | no | `ref:DesignTimeline` | How the timelines are drawn: style, marker and bleed. Each field resolves on its own: the slide's design, then the slide's layout record's design, then the deck's design, then the theme's; a timeline's own field comes... |
| `icon` | no | `ref:DesignIcon` | The default look of every list entry, metric and group icon of the slide or deck: its color, size and chip. Effective value, field by field and the chip's fields one by one: the slide's design, then the layout record'... |
| `mirror` | no | `boolean` | Draw the slide's template layout mirrored: each row's cells and the column sizes reversed, so a 'beside' layout puts its picture, chart or table at the end. Logical: a right-to-left deck mirrors on top. Binding and re... |
| `tag` | no | `ref:TagStyle` | The look of the slide tag (the eyebrow over the title): fontSize, fontWeight, color, letterSpacing and caps, a run's keys in a run's units, the type keys of design.title and design.subtitle. Each field is resolved on... |


### ColorScheme

- Type: `object`
- Required fields: none
- Purpose: Color palette used by the design system, in two groups: - The 12 slots of a PowerPoint theme (accent1-accent6, dark1, dark2, light1, light2, hyperlink, followedHyperlink), which PPTX export writes one to one. - Six named colors (positive, negative, neutral, highlight, related, muted) that say what a color means rather than where it sits. One the scheme leaves out takes its default, described on each key. PowerPoint has no named colors: PPTX export writes the color each one resolves to, a them...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `name` | no | `string` | Name of this palette. It names the palette only: it is not a reference and resolves nothing. |
| `id` | no | `ref:CatalogReference` | Color-scheme reference (a bare id or 'name:id') resolved as the base; slot and named-color overrides on the surrounding ColorScheme object take precedence over the resolved scheme. |
| `accent1` | no | `ref:HexColor` | Accent 1 color (hex). |
| `accent2` | no | `ref:HexColor` | Accent 2 color (hex). |
| `accent3` | no | `ref:HexColor` | Accent 3 color (hex). |
| `accent4` | no | `ref:HexColor` | Accent 4 color (hex). |
| `accent5` | no | `ref:HexColor` | Accent 5 color (hex). |
| `accent6` | no | `ref:HexColor` | Accent 6 color (hex). |
| `dark1` | no | `ref:HexColor` | Dark 1 color (hex). Typically the deepest neutral; OOXML dark1. |
| `dark2` | no | `ref:HexColor` | Dark 2 color (hex). Secondary dark; OOXML dark2. |
| `light1` | no | `ref:HexColor` | Light 1 color (hex). Typically the slide canvas; OOXML lt1. |
| `light2` | no | `ref:HexColor` | Light 2 color (hex). Secondary light surface; OOXML lt2. |
| `hyperlink` | no | `ref:HexColor` | Hyperlink color (hex). Link runs with no color of their own are drawn underlined in it, in the preview and in PowerPoint, unless it has under 4.5:1 contrast against the slide background, then in the slide text color. |
| `followedHyperlink` | no | `ref:HexColor` | Followed-hyperlink color (hex). |
| `positive` | no | `ref:NamedColorValue` | Named color for good news (a gain, a target met), whatever the sign of the number: a hex color, or the slot or role it takes. A positive metric sentiment draws in it. Default: the engine's green, the color a positive... |
| `negative` | no | `ref:NamedColorValue` | Named color for bad news (a loss, a missed target, a risk), whatever the sign of the number: a hex color, or the slot or role it takes. A negative metric sentiment draws in it. Default: the engine's red, the color a n... |
| `neutral` | no | `ref:NamedColorValue` | Named color for a value that is neither good nor bad, such as an unchanged metric or a baseline series: a hex color, or the slot or role it takes. Default: textSecondary, the secondary text color, which is legible as... |
| `highlight` | no | `ref:NamedColorValue` | Named color for the one thing to look at (a callout, a word to stress): a hex color, or the slot or role it takes. Default: primary, the slide's primary color (accent1 unless the slide's variant reorders the accents).... |
| `related` | no | `ref:NamedColorValue` | Named color for the things that belong with the highlight (the peers of a highlighted bar): a hex color, or the slot or role it takes. Default: derived, the highlight color mixed halfway towards the slide background,... |
| `muted` | no | `ref:NamedColorValue` | Named color for context that steps back, as a fill (the bars around a highlighted one, a quiet band): a hex color, or the slot or role it takes. Default: a gray made from the slide, light on a light slide and dim on a... |


### NamedColorValue

- Type: `anyOf:ref:HexColor / ref:SlotOrRoleName`
- Required fields: none
- Purpose: The value of a named color (ColorScheme.positive, negative, neutral, highlight, related, muted): a hex color, or the name of a color-scheme slot or role it takes (SlotOrRoleName). A slot or role resolves through the same scheme and color map as a ColorRef that names it; another named color and a 'var:' reference are not allowed, so a named color resolves in one step.

_No named properties._


### SlotOrRoleName

- Type: `enum:accent1 | accent2 | accent3 | accent4 | accent5 | accent6 | dark1 | dark2 | light1 | light2 | hyperlink | followedHyperlink | primary | secondary | accent | background | surface | surfaceAlt | text | textSecondary`
- Required fields: none
- Purpose: A color of the effective color scheme by its place: an OOXML slot (accent1-accent6, dark1, dark2, light1, light2, hyperlink, followedHyperlink) or a role (primary, secondary, accent, background, surface, surfaceAlt, text, textSecondary). ColorRef, NamedColorValue and SchemeColorName take these names.

_No named properties._


### NamedColorName

- Type: `enum:positive | negative | neutral | highlight | related | muted`
- Required fields: none
- Purpose: One of the color scheme's six named colors, which say what a color means (ColorScheme.positive, negative, neutral, highlight, related and muted). No named color is all hex digits, so none can be read as a hex color written without '#'; a name added later must keep that.

_No named properties._


### FontScheme

- Type: `object`
- Required fields: none
- Purpose: The fonts of a design. Four roles, each a font family name: heading, body, accent and code. Weight, style and letter spacing come from the text styles. In design.fontScheme, 'id' takes a fontSchemes record as the base, and every other field on the same object takes precedence over it. The string form of design.fontScheme is the same as setting only 'id'. A catalog record (font-scheme.schema.json, https://openpresentation.org/schema/opf-font-scheme/v1) has the same fields, so a record and an i...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | no | `ref:CatalogReference` | Font-scheme reference (a bare id or 'name:id') resolved as the base; field overrides on the surrounding FontScheme object take precedence over the resolved scheme. |
| `heading` | no | `string` | Font family of titles and headings: the heading font of a PowerPoint theme (majorFont). |
| `body` | no | `string` | Font family of body text: the body font of a PowerPoint theme (minorFont). |
| `eastAsian` | no | `object` | East Asian script fonts. When set, they fill the eastAsian slot for every language; when omitted, the slot comes from this scheme's own heading and body families when scriptGroup is 'eastAsian' and the scheme's langua... |
| `complexScript` | no | `object` | Complex-script fonts (for example Arabic, Hebrew, Indic and Thai). When set, they fill the complexScript slot for every language; when omitted, the slot comes from this scheme's own heading and body families when scri... |
| `type` | no | `enum:sans-serif \| serif \| monospace` | High-level typographic class of the scheme. |
| `app` | no | `enum:powerpoint \| google-slides` | Target application this font pairing is intended for. Metadata for pickers and catalog filters: no engine changes its output by it. |
| `scriptGroup` | no | `enum:latin \| eastAsian \| complexScript` | The script group this scheme is intended for: 'latin' for Latin-script content and every script outside the other two groups (Cyrillic and Greek too), 'eastAsian' for East Asian scripts, 'complexScript' for Complex Sc... |
| `accent` | no | `string` | Font family of accent text. When set, the slide tag (eyebrow) and the quote body use this family instead of the body and heading families; nothing else changes. resolveFontFamilies() returns it as accent only when the... |
| `code` | no | `string` | Monospaced font family of code blocks and inline code runs (TextRun.code). Resolution: this override, then the resolved font-scheme record's 'code' (for example Consolas for the consolas scheme), then the engine fallb... |


### SlideDesign

- Type: `allOf:ref:Design + schema`
- Required fields: none
- Purpose: A slide's design: every Design field except dimensions. A PPTX has one slide size, so the size is set once, on the deck's design.dimensions (or its theme), and a slide's design cannot set it. A slide-level theme whose resolved dimensions differ from the deck's is a validate warning (opf/slide-theme-dimensions); exporting such a deck to PPTX fails with mixed-slide-dimensions.

_No named properties._


### DimensionPreset

- Type: `enum:16:9 | 4:3 | 16:10 | 1:1 | 4:5 | 9:16 | letter | a4 | widescreen | standard`
- Required fields: none
- Purpose: Named preset; sets aspect ratio and physical size. 16:9 ('widescreen'): 13.333 x 7.5 in, PowerPoint's Widescreen. 4:3 ('standard'): 10 x 7.5 in. 16:10: 10 x 6.25 in. letter (11 x 8.5 in) and a4 (11.69 x 8.27 in) are paper sizes, not PowerPoint's Letter Paper or A4 Paper. 1:1, 4:5 and 9:16 are 7.5 in on the short edge.

_No named properties._


### Dimensions

- Type: `object`
- Required fields: none
- Purpose: Slide dimensions: a preset, or custom inches that override it. PowerPoint's Letter Paper (10 x 7.5 in), A4 Paper (10.8333 x 7.5 in) and On-screen Show (16:9) (10 x 5.625 in) are not OPF presets; use widthInches and heightInches. docs/slide-sizes.md compares every preset.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `preset` | no | `ref:DimensionPreset` |  |
| `widthInches` | no | `number` | Custom slide width in inches; overrides the preset width when provided. |
| `heightInches` | no | `number` | Custom slide height in inches; overrides the preset height when provided. |


### ColorVariantSlot

- Type: `enum:light1 | light2 | dark1 | dark2 | accent1 | accent2 | accent3 | accent4 | accent5 | accent6`
- Required fields: none
- Purpose: The scheme slot a color variant puts behind the slide (bg1): a light or dark slot, or an accent. On an accent the text side is the light family (tx1 = light1, tx2 = light2) or the dark family (tx1 = dark1, tx2 = dark2), whichever text slot has the higher contrast on that accent; tx2 falls back to tx1's slot where it is under 4.5:1 on the accent, and bg2 is the accent itself.

_No named properties._


### ThemeBackgroundSlot

- Type: `enum:light1 | light2 | dark1 | dark2`
- Required fields: none
- Purpose: PowerPoint theme-controlled slide background slot from the active color scheme. These are slots, not assumptions about actual colors: light1 is usually white and dark1 is usually black by convention, but the color scheme controls the real values.

_No named properties._


### HexColor

- Type: `string`
- Required fields: none
- Purpose: Hex color shorthand accepted by selected string fields.

_No named properties._


### ColorRef

- Type: `anyOf:ref:HexColor / ref:SlotOrRoleName / ref:NamedColorName / string / ref:ColorTransform`
- Required fields: none
- Purpose: A color value or reference, enforced on shape fills and strokes, image strokes, styled table cell fill and text colors, cell border colors, solid background colors, gradient stop colors and pattern foreground and background colors. Five forms: - Literal hex: '#RGB', '#RRGGBB', or '#RRGGBBAA'. A hex color always starts with '#'. - Slot or role name (SlotOrRoleName), resolved through the effective color scheme after design resolution: an OOXML slot ('accent1'-'accent6', 'dark1', 'dark2', 'light...

_No named properties._


### ColorTransform

- Type: `oneOf:schema / schema`
- Required fields: `color`
- Purpose: A ColorRef made lighter or darker, as PowerPoint's theme color tints and shades: 'lighten' moves the color's HSL luminance that share of the way to white (lumMod 1 - lighten, lumOff lighten), 'darken' that share of the way to black (lumMod 1 - darken). Exactly one of the two.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `color` | yes | `ref:ColorRef` | The base color: any ColorRef. |
| `lighten` | no | `number` | Share of the way to white, 0 to 1. 0.4 is PowerPoint's "Lighter 40%". |
| `darken` | no | `number` | Share of the way to black, 0 to 1. 0.25 is PowerPoint's "Darker 25%". |


### Locked

- Type: `enum:true | design | false`
- Required fields: none
- Purpose: What a tool lets people change. true: nothing but the values of the deck's variables. 'design': the words and numbers, but not the look, the kind of content or its place. false: everything, inside a part that is locked. The nearest setting counts: block, group, slide, deck. A tool that changes files refuses a change to a locked part and says why. Anyone can still take the setting out of the file, so a host that needs real protection checks edits on its own side.

_No named properties._


### RevealEffect

- Type: `enum:fade | appear | wipe`
- Required fields: none
- Purpose: How a part arrives. Absent: 'fade'. A viewer who asks for less motion sees it appear with no effect.

_No named properties._


### SlideReveal

- Type: `oneOf:ref:RevealBy / object`
- Required fields: none
- Purpose: Shows the slide a part at a time while it is presented, one click for each part. 'items' shows the points of its lists and the events of its timelines, a point together with the points nested under it; 'blocks' shows each block in turn; 'series' and 'categories' build its charts. Everything else, the title included, is there from the start. A string is shorthand for { "by": value }. PDFs, pictures, thumbnails and printed pages show the finished slide. On a slide that moves on by itself (desig...

_No named properties._


### RevealBy

- Type: `enum:items | blocks | series | categories`
- Required fields: none
- Purpose: What appears with each click: the points of lists and timelines, blocks, or a chart's series or categories. Column, bar, line, area, radar, scatter and combo charts can appear by series; column, bar, pie and doughnut charts by category. Another chart appears as a whole.

_No named properties._


### BlockReveal

- Type: `oneOf:ref:RevealBy / object`
- Required fields: none
- Purpose: When this block appears while its slide is presented, and whether it appears in parts. Without 'by' the block appears as a whole. Without 'step' it takes the next click in the order the slide is written. A string is shorthand for { "by": value }. See SlideReveal.

_No named properties._


### MadeFrom

- Type: `object`
- Required fields: none
- Purpose: Where a filled deck came from: its template and its line of the data. With it a tool can bring in new numbers, or a newer version of the template, while every edit of the slides stays. The values themselves are in 'variables'. No tool refreshes a deck by itself.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `template` | no | `string` | The template's file, relative to this deck, or its web address. |
| `templateVersion` | no | `integer` | The template's 'version' when this deck was filled. |
| `data` | no | `string` | The data file the values came from, relative to this deck, or its web address. |
| `row` | no | `oneOf:object / integer` | Which line of the data file belongs to this deck: the value of a column that differs in every line, such as { "client": "Globex" }, or the line's position from 1 when no column tells the lines apart. |


### Variables

- Type: `object`
- Required fields: none
- Purpose: Named variables, keyed by stable kebab-case id. A variable is a typed, named value the deck declares once and uses in many places: a color ('var:<id>' in color fields, the original use), or content that fills a template (text, number, date, image, url, list). Content is referenced inline as '{{<id>}}' inside any string, or whole as 'var:<id>' in a field of the matching type; '\{{' writes a literal '{{'. A hex string is shorthand for a color variable. A variable with no 'value' is unfilled: ex...

_No named properties._


### Variable

- Type: `oneOf:ref:HexColor / ref:ColorVariable / ref:TextVariable / ref:NumberVariable / ref:DateVariable / ref:ImageVariable / ref:UrlVariable / ref:ListVariable`
- Required fields: none
- Purpose: A single named variable: a hex string (shorthand for a color variable) or an object whose 'type' is color, text, number, date, image, url or list. 'value' is the current value and is optional: a variable with no value is unfilled, which a template allows and a normal deck does not. 'example' only illustrates the slot (fill forms, template previews) and never reaches output.

_No named properties._


### ColorVariable

- Type: `object`
- Required fields: `type`
- Purpose: A named color. Content color fields reference it as 'var:<id>'. Colors resolve at render time through the ordinary color-reference path, so a color variable keeps working as before.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `type` | yes | `const:"color"` | Variable kind. One of color, text, number, date, image, url or list. |
| `value` | no | `ref:HexColor` | Hex color this variable resolves to. |
| `required` | no | `boolean` | Whether the variable must be filled. Defaults to true: a variable with no 'value' is unfilled, and an unfilled required variable is an error in a normal deck and expected in a template. Set false for an optional slot:... |
| `keep` | no | `boolean` | true protects a value somebody typed by hand: a refresh of a filled deck leaves it as it is and reports the new value it did not use. |
| `label` | no | `string` | Optional short human label for forms and fill panels. |
| `description` | no | `string` | Optional prose describing what the variable is for, surfaced by pickers, fill forms and agents. |
| `example` | no | `ref:HexColor` | Illustrative color shown in fill forms and used when a template is previewed with examples. Never written to output. |


### TextVariable

- Type: `object`
- Required fields: `type`
- Purpose: Text content. Plain string or rich TextRun[]. Insert it inline as '{{<id>}}' inside any string (rich text is flattened to plain text there), or reference it whole as 'var:<id>' in a field that accepts string or TextRun[] (the rich runs are kept).

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `type` | yes | `const:"text"` | Variable kind. One of color, text, number, date, image, url or list. |
| `value` | no | `oneOf:string / array<ref:TextRun>` | Text this variable resolves to: a plain string, or TextRun[] for rich text. |
| `formula` | no | `string` | The words this variable shows, chosen by a comparison, in place of 'value', so that they follow the numbers. It may use numbers, 'words' in single quotes, '{{<id>}}' for another variable, + - * / and brackets, the com... |
| `required` | no | `boolean` | Whether the variable must be filled. Defaults to true: a variable with no 'value' is unfilled, and an unfilled required variable is an error in a normal deck and expected in a template. Set false for an optional slot:... |
| `keep` | no | `boolean` | true protects a value somebody typed by hand: a refresh of a filled deck leaves it as it is and reports the new value it did not use. |
| `label` | no | `string` | Optional short human label for forms and fill panels. |
| `description` | no | `string` | Optional prose describing what the variable is for, surfaced by pickers, fill forms and agents. |
| `example` | no | `oneOf:string / array<ref:TextRun>` | Illustrative text shown in fill forms and used when a template is previewed with examples. Never written to output. |
| `maxLength` | no | `integer` | The most characters the value may have, counted as a reader sees them (an accented letter or an emoji counts once, however it is encoded). Checked on the declared value and on a value given to a fill; a longer value i... |
| `maxLines` | no | `integer` | The most lines the value may take where it is drawn. Checked by composition at each place the variable is drawn (a title, a subtitle, a text block or a list entry), because the line count depends on the width of the b... |
| `translations` | no | `object` | The text in other languages, keyed by language tag, each entry a 'value' in the same form as the variable's own (a string or TextRun[]). Where the variable is drawn, the slide's declared language (else the deck's) sel... |


### NumberVariable

- Type: `object`
- Required fields: `type`
- Purpose: A number. '{{<id>}}' inserts it as text using 'format'; 'var:<id>' as a whole field supplies the number itself (chart values, font sizes).

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `type` | yes | `const:"number"` | Variable kind. One of color, text, number, date, image, url or list. |
| `value` | no | `number` | Number this variable resolves to. |
| `formula` | no | `string` | How this number is worked out, in place of 'value': it follows whenever a value it reads changes. It may use numbers, 'words' in single quotes, '{{<id>}}' for another variable, + - * / and brackets, the comparisons <... |
| `required` | no | `boolean` | Whether the variable must be filled. Defaults to true: a variable with no 'value' is unfilled, and an unfilled required variable is an error in a normal deck and expected in a template. Set false for an optional slot:... |
| `keep` | no | `boolean` | true protects a value somebody typed by hand: a refresh of a filled deck leaves it as it is and reports the new value it did not use. |
| `label` | no | `string` | Optional short human label for forms and fill panels. |
| `description` | no | `string` | Optional prose describing what the variable is for, surfaced by pickers, fill forms and agents. |
| `example` | no | `number` | Illustrative number shown in fill forms and used when a template is previewed with examples. Never written to output. |
| `format` | no | `ref:NumberFormat` | Display pattern used by '{{<id>}}' (the shared NumberFormat syntax). A literal prefix, a numeric part of '#', '0', ',' and '.', and a literal suffix. '0' pads digits, '#' is optional, ',' groups thousands, digits afte... |


### NumberFormat

- Type: `string`
- Required fields: none
- Purpose: Number display pattern, shared by NumberVariable.format, data column formats (DataColumn.format) and table cell formats (StyledTableCell.format). An optional literal prefix, a numeric part of '#', '0', ',' and '.', and an optional literal suffix. '0' pads digits, '#' is optional, ',' groups thousands, digits after '.' fix the decimals ('0' required, '#' optional), and a '%' in the prefix or suffix multiplies the value by 100. Literal text may be quoted, as in Excel: text inside double quotes...

_No named properties._


### DateVariable

- Type: `object`
- Required fields: `type`
- Purpose: A calendar date as an ISO YYYY-MM-DD string. No time zone and no clock are involved. '{{<id>}}' inserts it formatted with 'format'.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `type` | yes | `const:"date"` | Variable kind. One of color, text, number, date, image, url or list. |
| `value` | no | `string` | ISO calendar date (YYYY-MM-DD) this variable resolves to. |
| `required` | no | `boolean` | Whether the variable must be filled. Defaults to true: a variable with no 'value' is unfilled, and an unfilled required variable is an error in a normal deck and expected in a template. Set false for an optional slot:... |
| `keep` | no | `boolean` | true protects a value somebody typed by hand: a refresh of a filled deck leaves it as it is and reports the new value it did not use. |
| `label` | no | `string` | Optional short human label for forms and fill panels. |
| `description` | no | `string` | Optional prose describing what the variable is for, surfaced by pickers, fill forms and agents. |
| `example` | no | `string` | Illustrative ISO date shown in fill forms and used when a template is previewed with examples. Never written to output. |
| `format` | no | `string` | Date display pattern, the same tokens as a header or footer zone's date.format: yyyy, yy, MMMM, MMM, MM, M, dd, d, EEEE, EEE and quoted literals. The month and weekday names are those of the language where the date is... |
| `translations` | no | `object` | How the date is written in other languages, keyed by language tag, each entry a 'format': the date is the same in every language, its pattern is not. Where the variable is drawn, the slide's declared language (else th... |


### ImageVariable

- Type: `object`
- Required fields: `type`
- Purpose: An image source: any Asset (an 'asset:<id>' reference, HTTPS URL, data URI, relative or local path, or an object with src, alt and metadata). Reference it whole as 'var:<id>' in an image, asset or src field; '{{<id>}}' inserts the source string.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `type` | yes | `const:"image"` | Variable kind. One of color, text, number, date, image, url or list. |
| `value` | no | `ref:Asset` | Image source this variable resolves to. |
| `required` | no | `boolean` | Whether the variable must be filled. Defaults to true: a variable with no 'value' is unfilled, and an unfilled required variable is an error in a normal deck and expected in a template. Set false for an optional slot:... |
| `keep` | no | `boolean` | true protects a value somebody typed by hand: a refresh of a filled deck leaves it as it is and reports the new value it did not use. |
| `label` | no | `string` | Optional short human label for forms and fill panels. |
| `description` | no | `string` | Optional prose describing what the variable is for, surfaced by pickers, fill forms and agents. |
| `example` | no | `ref:Asset` | Illustrative image source shown in fill forms and used when a template is previewed with examples. Never written to output. |
| `translations` | no | `object` | An image source per language (a localized screenshot), keyed by language tag, each entry a 'value'. Where the variable is drawn, the slide's declared language (else the deck's) selects an entry: the exact tag, then th... |


### UrlVariable

- Type: `object`
- Required fields: `type`
- Purpose: A link target (http, https, mailto or tel). Use it as '{{<id>}}' inside a link string or reference it whole as 'var:<id>' in a link field.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `type` | yes | `const:"url"` | Variable kind. One of color, text, number, date, image, url or list. |
| `value` | no | `string` | Link target this variable resolves to. |
| `required` | no | `boolean` | Whether the variable must be filled. Defaults to true: a variable with no 'value' is unfilled, and an unfilled required variable is an error in a normal deck and expected in a template. Set false for an optional slot:... |
| `keep` | no | `boolean` | true protects a value somebody typed by hand: a refresh of a filled deck leaves it as it is and reports the new value it did not use. |
| `label` | no | `string` | Optional short human label for forms and fill panels. |
| `description` | no | `string` | Optional prose describing what the variable is for, surfaced by pickers, fill forms and agents. |
| `example` | no | `string` | Illustrative link shown in fill forms and used when a template is previewed with examples. Never written to output. |
| `translations` | no | `object` | A link target per language (a localized landing page), keyed by language tag, each entry a 'value'. Where the variable is drawn, the slide's declared language (else the deck's) selects an entry: the exact tag, then th... |


### ListVariable

- Type: `object`
- Required fields: `type`
- Purpose: A list of strings, for bullets and list items. A whole-string array element 'var:<id>' splices every entry into the array in place; a whole field 'var:<id>' becomes the array; '{{<id>}}' joins the entries with ', ' (or the separator after a pipe: '{{<id>|; }}').

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `type` | yes | `const:"list"` | Variable kind. One of color, text, number, date, image, url or list. |
| `value` | no | `array<string>` | Entries this variable resolves to. |
| `required` | no | `boolean` | Whether the variable must be filled. Defaults to true: a variable with no 'value' is unfilled, and an unfilled required variable is an error in a normal deck and expected in a template. Set false for an optional slot:... |
| `keep` | no | `boolean` | true protects a value somebody typed by hand: a refresh of a filled deck leaves it as it is and reports the new value it did not use. |
| `label` | no | `string` | Optional short human label for forms and fill panels. |
| `description` | no | `string` | Optional prose describing what the variable is for, surfaced by pickers, fill forms and agents. |
| `example` | no | `array<string>` | Illustrative entries shown in fill forms and used when a template is previewed with examples. Never written to output. |
| `maxItems` | no | `integer` | The most entries the list may have. Checked on the declared value and on a value given to a fill; a longer list is the warning opf/variable-overflow. Fill forms and models read it before writing. |
| `translations` | no | `object` | The entries in other languages, keyed by language tag, each entry a 'value' list. Where the variable is drawn, the slide's declared language (else the deck's) selects an entry: the exact tag, then the tag with its las... |


### BackgroundShortcut

- Type: `anyOf:ref:HexColor / ref:SlotOrRoleName / ref:NamedColorName / string / ref:ImageSource`
- Required fields: none
- Purpose: A background written as one string: a color (a hex color, a color name such as 'accent1' or 'dark2', or a 'var:<id>' reference), or an image source (an 'asset:' reference, an HTTPS URL, a data URI, a file path or a library's picture), which is a cover picture. Any other string is invalid.

_No named properties._


### ImageSource

- Type: `string`
- Required fields: none
- Purpose: An image source in a string shorthand: an 'asset:<id>' reference, an HTTPS URL, a data URI, a file path (relative to the OPF file, or absolute), or a picture of a library, '<library>:<picture>' ('opf-backgrounds:dune').

_No named properties._


### EmbedUrl

- Type: `string`
- Required fields: none
- Purpose: An https URL. Any other scheme (http, data, javascript, a relative path) is a schema error.

_No named properties._


### EmbedPayload

- Type: `oneOf:ref:EmbedUrl / object`
- Required fields: none
- Purpose: A live web page, shown in a web presenter when its host allows and as a linked picture everywhere else (PDF, PNG, PowerPoint, print, thumbnails). A string is shorthand for { "src": value }. Engines never load 'src': whether and from which sites a page is shown live is the host's decision (the presenter's 'embeds' option), not the deck's, so a deck holds no sandbox policy.

_No named properties._


### ModelPayload

- Type: `oneOf:string / object`
- Required fields: none
- Purpose: A 3D model from a GLB file. A string is shorthand for { "src": value }. In a web presenter whose host shows models live, a viewer turns it by dragging; PowerPoint gets a real 3D model, and PDF, PNG and thumbnails a still picture from the same side. When two slides in a row show the same 'src' from different views, the camera moves from one to the other. A part is a named object of the file: part names are matched without regard to case, and an ending 'part' or 'bone' in the file's name may be...

_No named properties._


### ModelView

- Type: `object`
- Required fields: none
- Purpose: Where the camera stands. The whole model fits its frame from every side at zoom 1.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `turn` | no | `number` | Degrees the camera goes around the model, to its own right: 0 is the front (the file's +Z side), 90 its right side (+X). Absent: 30. |
| `tilt` | no | `number` | Degrees the camera stands above the model; a negative number looks from below. Absent: 15. |
| `zoom` | no | `number` | How close the camera is: 2 shows the model twice as large. Absent: 1. |
| `at` | no | `string` | The part the camera looks at, by its name in the file. Absent: the middle of the model. |


### VideoPayload

- Type: `oneOf:string / object`
- Required fields: none
- Purpose: A recorded clip. A string is shorthand for { "src": value }. A web presenter plays it; PDF, PNG and thumbnails draw 'preview', or the media placeholder without one. 'src' is a file: a path relative to the OPF file, an https address or an 'asset:<id>' reference. The address of a video page (YouTube, Vimeo) is not a file and stays a linked picture. Times are in seconds.

_No named properties._


### VideoTrim

- Type: `object`
- Required fields: none
- Purpose: The part of the clip that plays, in seconds of the original clip, before 'speed' applies. 'to' is after 'from'.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `from` | no | `number` | Where playback starts. Absent: the start of the clip. |
| `to` | no | `number` | Where playback stops. Absent: the end of the clip. |


### Views

- Type: `array<ref:View>`
- Required fields: none
- Purpose: Two or more views that share one frame: a viewer switches between them while the slide's title and text stay where they are. The first view is the default: it opens first and is the one PDF, PNG and PowerPoint show. Labels are unique within the list.

_No named properties._


### View

- Type: `oneOf:schema / schema / schema`
- Required fields: `label`
- Purpose: One view of 'views': a label and one image, video or diagram.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `label` | yes | `string` | The name on the view switch, and how an export selects this view. |
| `image` | no | `ref:PlainImage` | A still picture. |
| `video` | no | `ref:VideoPayload` | A recorded clip: a moving 3D or 2D view. |
| `diagram` | no | `oneOf:string / ref:Diagram` | A diagram, as a block's 'diagram'. |


### ColorVariant

- Type: `object`
- Required fields: `background`
- Purpose: A variant of the deck's single color scheme, as a mapping over its twelve slots (PowerPoint's clrMap): 'background' is the slot the slide background and the role bg1 take, and with it the other roles: light1 maps bg1 = light1, tx1 = dark1, bg2 = light2, tx2 = dark2; dark1 maps bg1 = dark1, tx1 = light1, bg2 = dark2, tx2 = light2; light2 maps bg1 = light2, tx1 = dark1, bg2 = light1, tx2 = dark2, so cards are light1 on the light2 slide; dark2 makes that slot both the background and the alternat...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `background` | yes | `ref:ColorVariantSlot` | The scheme slot that is the background (bg1) of the variant. |
| `accents` | no | `array<enum:accent1 \| accent2 \| accent3 \| accent4 \| accent5 \| accent6>` | Optional accent order: a permutation of accent1 to accent6. Entry i is the scheme slot drawn as accent i + 1, so primary, secondary and accent (the first three) and the chart series colors follow it. Default: the sche... |


### Background

- Type: `anyOf:ref:ColorTransform / ref:ColorBackground / ref:GradientBackground / ref:PatternBackground / ref:ImageBackground`
- Required fields: none
- Purpose: A slide's background, written as a shape's fill is: a color, a gradient, a pattern or a picture. A theme slot (light1, light2, dark1, dark2) follows the deck's color scheme and is PowerPoint's own background choice; every other background is a fill of its own.

_No named properties._


### GradientBackground

- Type: `object`
- Required fields: `gradient`
- Purpose: A gradient background, the same gradient as a shape's fill.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `gradient` | yes | `ref:Gradient` |  |
| `opacity` | no | `number` | Background opacity from 0 (fully transparent) to 1 (fully opaque). Default 1. |
| `appearance` | no | `enum:dark \| light` | Whether the background is dark or light, which picks the color map (dark1 or light1) so text, lines and neutrals read on it. Without an appearance a gradient takes the one its colors imply (dark when light text reads... |


### ImageBackground

- Type: `object`
- Required fields: `image`
- Purpose: A picture background: the picture fills the whole canvas behind everything and never moves content (to push content aside, use an image block with a placement). A source alone may stand for it: "background": "asset:x" is a cover picture. Paint order: the color scheme's default slide background, the picture, then the overlay, then furniture and content.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `image` | yes | `ref:BackgroundImage` |  |
| `appearance` | no | `enum:dark \| light` | Whether the background is dark or light, which picks the color map (dark1 or light1) so text, lines and neutrals read on it. Without an appearance a picture takes the appearance its recolor, opacity and overlay imply... |
| `textPlacement` | no | `enum:top-start \| top-center \| middle-start \| middle-center \| bottom-start \| bottom-center \| panel` | Where a cover's or section's heading group goes on this picture: the top, middle or bottom of its area, start-aligned or centered, or 'panel' (a start-side column on the background color; needs no overlay key). Absent... |


### ImageFocus

- Type: `object`
- Required fields: `x`, `y`
- Purpose: A point of a picture as fractions of its width and height, from the top-left corner. A cover fit centers this point in the frame as far as the picture still covers the frame, so it always stays in view: { x: 0.5, y: 0.5 } (the default) is a center crop, { x: 0, y: 0 } keeps the top-left corner.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `x` | yes | `number` | Horizontal position, 0 (left edge) to 1 (right edge). |
| `y` | yes | `number` | Vertical position, 0 (top edge) to 1 (bottom edge). |


### Overlay

- Type: `object`
- Required fields: `color`, `opacity`
- Purpose: Solid scrim over a picture: the whole frame in the frame's shape, or a band along one edge. Shared by image backgrounds and image blocks. Drawn directly above its picture and beneath headings and content.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `color` | yes | `ref:ColorRef` | Overlay fill color: a hex color (eight-digit hex keeps its alpha), a color-scheme slot or role name, or a 'var:<id>' variable reference. |
| `opacity` | yes | `number` | Overlay fill opacity. |
| `edge` | no | `enum:top \| bottom \| start \| end` | Cover only a band along this edge of the frame, for example a caption strip. Backgrounds and rectangle image frames only; on another shape the overlay is not drawn and composition reports unsupported-image-treatment.... |
| `size` | no | `number` | Band share of the frame for an edge overlay. Default 0.3. Ignored without edge. |


### ImagePlacement

- Type: `object`
- Required fields: `edge`
- Purpose: Bleeds an image block to one edge of the slide: the image takes a band along that edge, edge to edge, and the headings and other content compose in the rest of the slide at the normal padding. Only top-level blocks (slides.N.blocks.I) can be placed, at most one per edge. Template layout regions do not supply image placement; set it on the image block itself. Bands are taken in block order, each spanning the free area left by earlier ones. Placement is the only mechanism that moves content asi...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `edge` | yes | `enum:start \| end \| top \| bottom` | The slide edge the image bleeds to. |
| `size` | no | `number` | Share of the slide width (start, end) or height (top, bottom) given to the band. Default 0.5. |
| `inset` | no | `ref:Padding` | Draw the frame inside the band, like a card, instead of edge to edge: the room in reference pixels at a 720-pixel short edge, one number for every side or { top, bottom, start, end }. Default 0. |


### Stroke

- Type: `anyOf:const:"none" / object`
- Required fields: none
- Purpose: A line along an outline: a shape block's outline or a picture's frame. 'none' removes the line.

_No named properties._


### Arrowhead

- Type: `object`
- Required fields: none
- Purpose: An arrowhead at one end of an open path or a line preset (DrawingML a:headEnd at the start, a:tailEnd at the end). Closed outlines have no ends, so arrowheads draw only on open paths such as arc, line or a custom path that is not closed.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `type` | no | `enum:none \| triangle \| stealth \| diamond \| oval \| arrow` | Arrowhead kind, DrawingML's ST_LineEndType. Default 'triangle' when the object is given. |
| `width` | no | `enum:small \| medium \| large` | Arrowhead width relative to the stroke width (2, 3 or 5 stroke widths). Default medium. |
| `length` | no | `enum:small \| medium \| large` | Arrowhead length relative to the stroke width (2, 3 or 5 stroke widths). Default medium. |


### Gradient

- Type: `object`
- Required fields: `stops`
- Purpose: A gradient fill of a shape, a line or a background. On a shape the gradient rotates with it.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `type` | no | `enum:linear \| radial \| rectangle \| shape` | linear runs along 'angle'; radial spreads from the center as a circle, rectangle as a rectangle and shape along the shape's own outline (a:path circle, rectangle, shape). Default linear. |
| `angle` | no | `number` | Linear gradients only: angle in degrees (0 = left to right, 90 = top to bottom). Default 90. |
| `stops` | yes | `array<object>` | Ordered color stops; at least two. A radial, rectangle or shape gradient runs from the center (position 0) to the outline (position 1). |


### Pattern

- Type: `object`
- Required fields: `preset`
- Purpose: A two-color pattern fill, DrawingML a:pattFill.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `preset` | yes | `string` | DrawingML pattern preset (ECMA-376 ST_PresetPatternVal), for example pct5, ltHorz, wdUpDiag, smGrid or dotDmnd. |
| `foregroundColor` | no | `ref:ColorRef` | Pattern color. Default the shape style's fill color, or the text color on a background. |
| `backgroundColor` | no | `ref:ColorRef` | Color behind the pattern. Default the slide background. |


### ShapeFill

- Type: `anyOf:const:"none" / ref:ColorRef / object / object`
- Required fields: none
- Purpose: A shape block's fill: 'none', a ColorRef, { gradient } or { pattern }. Without a fill a shape takes its style's fill (the theme's accent1 for the default style). Fills rotate with the shape (rotWithShape).
- Conditional requirement: `gradient` or `pattern`

_No named properties._


### ShapePreset

- Type: `enum:line | lineInverse | triangle | rightTriangle | rectangle | diamond | parallelogram | trapezoid | unevenTrapezoid | pentagon | hexagon | heptagon | octagon | decagon | dodecagon | star4 | star5 | star6 | star7 | star8 | star10 | star12 | star16 | star24 | star32 | roundedRectangle | roundedOneCorner | roundedSameSide | roundedDiagonal | snippedAndRounded | snippedOneCorner | snippedSameSide | snippedDiagonal | plaque | ellipse | teardrop | pentagonArrow | chevron | pieWedge | pie | blockArc | donut | prohibited | rightArrow | leftArrow | upArrow | downArrow | stripedRightArrow | notchedRightArrow | bentUpArrow | leftRightArrow | upDownArrow | leftUpArrow | leftRightUpArrow | quadArrow | leftArrowCallout | rightArrowCallout | upArrowCallout | downArrowCallout | leftRightArrowCallout | upDownArrowCallout | quadArrowCallout | bentArrow | uTurnArrow | circularArrow | leftCircularArrow | leftRightCircularArrow | curvedRightArrow | curvedLeftArrow | curvedUpArrow | curvedDownArrow | swooshArrow | cube | cylinder | lightningBolt | heart | sun | moon | smileyFace | explosion1 | explosion2 | foldedCorner | bevel | frame | halfFrame | lShape | diagonalStripe | chord | arc | leftBracket | rightBracket | leftBrace | rightBrace | bracketPair | bracePair | straightConnector | bentConnector2 | bentConnector3 | bentConnector4 | bentConnector5 | curvedConnector2 | curvedConnector3 | curvedConnector4 | curvedConnector5 | callout1 | callout2 | callout3 | accentCallout1 | accentCallout2 | accentCallout3 | borderCallout1 | borderCallout2 | borderCallout3 | accentBorderCallout1 | accentBorderCallout2 | accentBorderCallout3 | rectangleCallout | roundedRectangleCallout | ellipseCallout | cloudCallout | cloud | ribbonDown | ribbonUp | curvedRibbonDown | curvedRibbonUp | leftRightRibbon | verticalScroll | horizontalScroll | wave | doubleWave | plus | flowChartProcess | flowChartDecision | flowChartInputOutput | flowChartPredefinedProcess | flowChartInternalStorage | flowChartDocument | flowChartMultidocument | flowChartTerminator | flowChartPreparation | flowChartManualInput | flowChartManualOperation | flowChartConnector | flowChartPunchedCard | flowChartPunchedTape | flowChartSummingJunction | flowChartOr | flowChartCollate | flowChartSort | flowChartExtract | flowChartMerge | flowChartOfflineStorage | flowChartOnlineStorage | flowChartMagneticTape | flowChartMagneticDisk | flowChartMagneticDrum | flowChartDisplay | flowChartDelay | flowChartAlternateProcess | flowChartOffpageConnector | actionButtonBlank | actionButtonHome | actionButtonHelp | actionButtonInformation | actionButtonForwardNext | actionButtonBackPrevious | actionButtonEnd | actionButtonBeginning | actionButtonReturn | actionButtonDocument | actionButtonSound | actionButtonMovie | gear6 | gear9 | funnel | mathPlus | mathMinus | mathMultiply | mathDivide | mathEqual | mathNotEqual | cornerTabs | squareTabs | plaqueTabs | chartX | chartStar | chartPlus`
- Required fields: none
- Purpose: A DrawingML preset geometry (ECMA-376 ST_ShapeType, all 187), with PowerPoint's own names: rectangle, roundedRectangle, ellipse, triangle, rightArrow, chevron, rectangleCallout, flowChartDecision and the rest. docs/shapes.md lists them with their default frames and adjust values.

_No named properties._


### FrameShape

- Type: `anyOf:ref:ShapePreset / object`
- Required fields: none
- Purpose: The outline of a frame, such as a picture's or a card's: a shape name, or { name, adjust }.
- Conditional requirement: `name`

_No named properties._


### ShapePath

- Type: `anyOf:string / object`
- Required fields: none
- Purpose: Custom geometry: SVG path data (M, L, H, V, C, S, Q, T, A and Z, absolute or relative) instead of a preset. A subpath that ends without Z is open: arrowheads draw at its ends (its fill closes it, as in PowerPoint).
- Conditional requirement: `d` and `viewBox`

_No named properties._


### Surface

- Type: `anyOf:enum:card | emphasis | none / ref:SurfaceStyle`
- Required fields: none
- Purpose: The surface a block, a group or a layout region is drawn on: a preset ('card', 'emphasis', 'none') or a SurfaceStyle. The surface fills the block's cell behind its content, with two exceptions: a lone block that fills under half its cell gets a surface that hugs its grown, centered text (also the one block with a surface beside blocks without one, on a slide without a layout), and a block placed and sized in its cell gets a surface that hugs the block. Cards in a row are equal and full height...

_No named properties._


### SurfaceStyle

- Type: `object`
- Required fields: none
- Purpose: A surface of the author's, from its preset or from nothing: its frame in the shape block's vocabulary (shape, fill, stroke, opacity, shadow) and a corner radius in pixels (radius), the room between its edges and the content (padding), the color variant its text follows (variant) and a picture to fill it (image). Without a fill the surface takes its preset's or its variant's fill, else none, so a surface with only a stroke or a shadow draws just that; with neither fill, variant, preset nor ima...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `preset` | no | `enum:card` | The surface this one starts from: 'card' is the card design.surface 'card' draws, as design.card describes it (else the engine's card: the card neutral's fill, its border, the card's corner radius and inset); every ot... |
| `shape` | no | `ref:FrameShape` | The outline of the surface: a shape name, or { name, adjust }. An adjust is a fraction of the frame's shorter side, so it draws larger corners on a larger surface; for one corner size on every surface write radius ins... |
| `radius` | no | `ref:SurfaceRadius` | The corner radius of the rounded box (shape roundedRectangle, the default), in reference pixels at a 720-pixel short edge: the same corner on a surface of any size. Not with adjust, nor with another shape, in the same... |
| `fill` | no | `ref:ShapeFill` | 'none', a ColorRef, { gradient } or { pattern }. Default: with a variant, the variant's background color; else the preset's fill (the card neutral, or design.card's fill); else none. |
| `stroke` | no | `ref:Stroke` | A line along the surface's outline. Default none. |
| `opacity` | no | `number` | The fill's opacity (a:alpha), as on a shape block. Default 1. Text colors and the contrast check read a translucent fill blended over what is behind it: the fill of the surface it lies on (a block's surface in a group... |
| `shadow` | no | `ref:SurfaceShadow` | Outer shadow of the surface, or 'none' for no shadow (to remove the shadow design.card gives a card that starts from the preset). |
| `bar` | no | `ref:SurfaceBar` | A colored bar along one edge of the surface, inside its frame, or 'none' for no bar (where design.card gives a card one). Only on a rounded or square box (shape roundedRectangle or rectangle). An object merges with de... |
| `padding` | no | `ref:Padding` | The room between the surface's edges and the content; on a shape that is not a box, between the shape's text rectangle and the content. Default design.card's padding, else the card's inset (24 px at most, less in a sm... |
| `variant` | no | `oneOf:ref:ColorVariantSlot / ref:ColorVariant` | The color variant of the deck's scheme the content on the surface is drawn in, as a slide's design.variant: a slot ('accent1', 'dark1', ...) or the ColorVariant object. The surface's fill defaults to the variant's bac... |
| `image` | no | `ref:SurfaceImage` | A picture that fills the surface behind the content (a picture tile), clipped to the surface's shape and drawn above its fill: a source, or { src, alt, fit, focus, overlay }. Text on it follows the overlay's color (a... |


### CardStyle

- Type: `object`
- Required fields: none
- Purpose: What a card looks like (design.card): the frame fields of a surface object (SurfaceStyle) with the same names and units, without preset (this is the preset) and without a picture (image: a picture belongs to one tile). A field left out keeps the engine's card: a fill that follows the slide (the scheme's card neutral), a 1 px border in the card's border neutral, the rounded box with 8 px corners, the inset of 24 px at most (less in a small cell), no shadow. Each field is resolved on its own ac...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `shape` | no | `ref:FrameShape` | The outline of every card: a shape name, or { name, adjust }. An adjust is a fraction of the card's shorter side, so cards of different sizes get different corners; for the same corner everywhere write radius. Default... |
| `radius` | no | `ref:SurfaceRadius` | The corner radius of every card in reference pixels at a 720-pixel short edge, the same on a tall card and a short one. Only for the rounded box (shape roundedRectangle, the default); not with adjust, nor with another... |
| `fill` | no | `ref:ShapeFill` | 'none', a ColorRef, { gradient } or { pattern }. Default the scheme's card neutral, which follows the slide (lighter or darker than it). A hex color is drawn as written on every slide. |
| `stroke` | no | `ref:Stroke` | The card's border, or 'none'. Default 1 px in the card's border neutral. An object merges with a farther level's object, and with that default, field by field: { "width": 2 } keeps the border's color. |
| `opacity` | no | `number` | The fill's opacity (a:alpha). Default 1. Text colors and the contrast check read a translucent fill blended over the slide. |
| `shadow` | no | `ref:SurfaceShadow` | The card's outer shadow, or 'none' (to turn off a farther level's shadow). Default none. |
| `bar` | no | `ref:SurfaceBar` | A colored bar along one edge of every card, inside its frame, or 'none' (to turn off a farther level's bar). Default none. An object merges with a farther level's object field by field. Only on a rounded or square car... |
| `padding` | no | `ref:Padding` | The room between the card's edges and its content: one number, or per side (a side left out keeps the inset of the level below, else the card's). Default the card's inset: 24 px at most, a sixteenth of the shorter sid... |
| `variant` | no | `oneOf:ref:ColorVariantSlot / ref:ColorVariant` | The color variant the content on a card is drawn in, as a surface object's variant. Without a fill in design.card (or on the surface object), the card's fill is the variant's background; with one, the card keeps that... |


### SurfaceRadius

- Type: `number`
- Required fields: none
- Purpose: A corner radius in reference pixels at a 720-pixel short edge (the unit of padding). A radius larger than half the surface's shorter side draws a pill. The engines draw it as the rounded box's corner (PPTX: roundRect with adj computed from each surface's size).

_No named properties._


### SurfaceRadiusRule

- Type: `object`
- Required fields: none
- Purpose: radius sets the corner of the rounded box: an object that writes it names no other shape and gives that one no adjust.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `shape` | no | `anyOf:const:"roundedRectangle" / object` |  |


### SurfaceBar

- Type: `anyOf:const:"none" / object`
- Required fields: none
- Purpose: A colored bar along one edge of a surface or a card. It follows the rounded corners of the box, covers its border on that edge, and the content keeps its padding from the bar.

_No named properties._


### SurfaceBarRule

- Type: `object`
- Required fields: none
- Purpose: bar belongs to the rounded or square box: an object that writes it writes no other shape.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `shape` | no | `anyOf:enum:rectangle \| roundedRectangle / object` |  |


### SurfaceShadow

- Type: `anyOf:const:"none" / ref:Shadow`
- Required fields: none
- Purpose: A surface's or a card's outer shadow (Shadow), or 'none'.

_No named properties._


### Padding

- Type: `anyOf:number / object`
- Required fields: none
- Purpose: The room between a box's edges and its content, in reference pixels at a 720-pixel short edge (unlike composition.padding, a fraction of the container's short edge): one number for every side, or { top, bottom, start, end } with logical sides that mirror in a right-to-left deck. A surface, a shape's text insets and a table cell's text insets take it.

_No named properties._


### ShapeAdjust

- Type: `object`
- Required fields: none
- Purpose: A preset's adjust handles (a:avLst), named as DrawingML's guides (adj, adj1, adj2 ... and hexagon's vf): fractions of the shape's shorter side or of its size as the preset defines them, degrees for an angle, never DrawingML's 100000ths or 60000ths. An unknown name or a value out of the preset's range is a validation finding (opf/shape-adjust-unknown, opf/shape-adjust-range) and the preset's default is drawn.

_No named properties._


### Shadow

- Type: `anyOf:enum:soft | hard | perspective / object`
- Required fields: none
- Purpose: Outer shadow (a:outerShdw): a preset name (soft, hard, perspective) or { color, opacity, blur, distance, angle, size }.

_No named properties._


### InnerShadow

- Type: `object`
- Required fields: none
- Purpose: Inner shadow (a:innerShdw).

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `color` | no | `ref:ColorRef` | Shadow color. Default black. |
| `opacity` | no | `number` | Shadow opacity. |
| `blur` | no | `number` | Blur radius in reference pixels at a 720-pixel short edge. |
| `distance` | no | `number` | Offset in reference pixels at a 720-pixel short edge. |
| `angle` | no | `number` | Direction of the offset in degrees (0 = right, 90 = down). |


### Glow

- Type: `object`
- Required fields: none
- Purpose: Glow around the outline (a:glow).

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `color` | no | `ref:ColorRef` | Glow color. Default accent. |
| `opacity` | no | `number` | Glow opacity. |
| `radius` | no | `number` | Glow size in reference pixels at a 720-pixel short edge. |


### Reflection

- Type: `object`
- Required fields: none
- Purpose: Reflection below the shape (a:reflection).

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `opacity` | no | `number` | Opacity where the reflection starts. |
| `size` | no | `number` | Share of the shape's height reflected. |
| `distance` | no | `number` | Gap between the shape and its reflection in reference pixels at a 720-pixel short edge. |
| `blur` | no | `number` | Blur radius in reference pixels at a 720-pixel short edge. |


### ImageRecolor

- Type: `oneOf:const:"grayscale" / object`
- Required fields: none
- Purpose: Color treatment for the image pixels. Luminance uses Rec. 601 weights (0.299, 0.587, 0.114) on sRGB values.

_No named properties._


### PatternBackground

- Type: `object`
- Required fields: `pattern`
- Purpose: A pattern background, the same pattern as a shape's fill.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `pattern` | yes | `ref:Pattern` |  |
| `opacity` | no | `number` | Background opacity from 0 (fully transparent) to 1 (fully opaque). Default 1. |


### OrganizationLogo

- Type: `object`
- Required fields: none
- Purpose: An organization's logo in up to four shapes. Each shape is a path or Asset, or { onLight, onDark } for the two backgrounds. A missing shape falls back to full, and full to the first defined of wordmark, stacked and icon; within a shape a missing onLight or onDark uses the other. Shapes are placed with slide-scoped references such as 'var:organization.logo.icon'.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `full` | no | `ref:LogoSource` | The full logo (lockup): mark and name side by side. Drawn on cover and section slides, and placed by 'var:organization.logo'. |
| `stacked` | no | `ref:LogoSource` | The stacked lockup: mark above the name, for portrait or square slots. Placed by 'var:organization.logo.stacked'. |
| `icon` | no | `ref:LogoSource` | The mark or symbol without the name, for tight spaces such as header and footer zones and picture bullets. Placed by 'var:organization.logo.icon'. |
| `wordmark` | no | `ref:LogoSource` | The name set in the brand's lettering, without the mark. Placed by 'var:organization.logo.wordmark'. |


### LogoSource

- Type: `oneOf:ref:Asset / object`
- Required fields: none
- Purpose: One logo shape: a path or Asset for every background, or { onLight, onDark }. onLight is drawn on light backgrounds (usually dark artwork) and onDark on dark backgrounds (usually light artwork), by each slide's background; a missing one uses the other.

_No named properties._


### Watermark

- Type: `oneOf:schema / schema`
- Required fields: `opacity`
- Purpose: Decorative watermark: an image ('src') or a text stamp ('text'), exactly one of the two, with its opacity. An image is drawn once per slide, contained and centered in a fixed frame (the middle 40% of the slide width and height, from 30% to 70% on each axis). A text watermark is one line of text in the heading font and the theme text color at the given opacity, centered on the slide and rotated 30 degrees counterclockwise (rising to the right), sized to span at most 70% of the slide width and...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `src` | no | `string` | Source for the watermark image: an 'asset:<id>' reference, HTTPS URL, data URI, relative path or local path, as for Asset.src. Exactly one of src and text is set. |
| `text` | no | `string` | Text for a text watermark, such as DRAFT or CONFIDENTIAL; line breaks are drawn as spaces. Exactly one of src and text is set. |
| `opacity` | yes | `number` | Watermark opacity from 0 (fully transparent) to 1 (fully opaque). |


### HeaderFooter

- Type: `object`
- Required fields: none
- Purpose: Repeated header or footer content split into start, center, and end zones, and the look of its text. The zones follow the deck's direction: 'start' is at the left of a left-to-right deck and at the right of a right-to-left one; the zones are the alignment, so there is no align. Header/footer content is slide furniture, separate from the main slide content payloads. The text fields (fontSize, fontWeight, color, letterSpacing, caps) are HeaderFooterStyle's: one style for every zone of this head...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `fontSize` | no | `ref:fontSize` |  |
| `fontWeight` | no | `ref:fontWeight` |  |
| `color` | no | `ref:color` |  |
| `letterSpacing` | no | `ref:letterSpacing` |  |
| `caps` | no | `ref:caps` |  |
| `start` | no | `ref:HeaderFooterItem` | Content at the start edge, aligned to it. |
| `center` | no | `ref:HeaderFooterItem` | Centered header/footer content. |
| `end` | no | `ref:HeaderFooterItem` | Content at the end edge, aligned to it. |


### HeaderFooterItem

- Type: `object`
- Required fields: none
- Purpose: One header/footer zone. Every configured field renders, side by side in one row in the order image, text, socials, date (mirrored in a right-to-left deck), aligned to the zone's edge (the start edge, the center or the end edge) and vertically centered on each other; a line break inside text or socials ('\n') stacks lines within that part. When the parts are wider than the zone their text wraps, and a row that cannot fit even so is reported as overflow. Generated values such as the slide numbe...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `text` | no | `string` | Text rendered in this zone. Variables resolve inside it like any string: deck-wide ones ('{{organization.name}}', '{{speaker.name}}, {{speaker.role}}', '{{customer}}') before composition, and the slide-scoped built-in... |
| `image` | no | `ref:Asset` | Image rendered first in this zone's row, such as a logo, partner mark, certification badge, or icon: a path, URL or Asset, or an organization logo reference ('var:organization.logo.icon', 'var:organization.<id>.logo.w... |
| `date` | no | `oneOf:boolean / string / object` | true renders the current date: the renderer or exporter must be given an explicit ISO date by its host (core never reads a clock). A string is a fixed date written as it is shown. { format } is the current date in tha... |
| `socials` | no | `boolean` | Whether to render the primary organization's social profiles from organization.socials, one line per platform in key order. A handle is formatted through the platform's socialPlatforms record (companyUrlPattern, else... |


### OverlayShape

- Type: `object`
- Required fields: none
- Purpose: An entry of slide 'shapes', drawn over the composed slide above the content and the furniture, later entries on top; it never moves content. An entry holds one of 'shape', 'image' and 'connector', with its settings inside; an entry with none of them is a rectangle. 'image' makes it a picture placed freely, such as a logo or a photo behind the text: it takes no text. 'connector' makes it a connector between two blocks or overlay shapes: beside it stand only 'id', 'hidden', 'group' and 'extensi...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | no | `string` | Optional stable identifier, unique among slide, payload and overlay ids in the document. A connector names it in 'from' or 'to'. |
| `x` | no | `ref:FiniteNumber` | The shape's start edge as a signed fraction of the slide width, measured from the slide's start edge: the left edge in a left-to-right deck, the right edge in a right-to-left one. A shape sits over the layout, and the... |
| `y` | no | `ref:FiniteNumber` | Top edge as a signed fraction of the slide height, from the top edge. Negative values or values greater than 1 place the shape partly or wholly outside the slide. |
| `width` | no | `number` | Width as a fraction of the slide width, from 0 (a vertical line) up to 8. Above 1 the shape is wider than the slide, for a circle or band that bleeds off it; the slide crops what lies outside. |
| `height` | no | `number` | Height as a fraction of the slide height, from 0 (a horizontal line) up to 8. Above 1 the shape is taller than the slide. |
| `at` | no | `ref:OverlayAnchor` |  |
| `layer` | no | `enum:front \| back` | Overlay shapes only. front (the default) draws the shape over the slide: above the content and the furniture. back draws it behind the slide: above the background and the watermark, below the content and the furniture... |
| `connector` | no | `ref:Connector` | Makes the entry a connector: what it joins, how it runs and its line. |
| `image` | no | `ref:OverlayImage` | Makes the entry a picture: the image drawn in the placed frame, with its settings inside (OverlayImage). For a picture that belongs to the content use an image block. |
| `shape` | no | `ref:ShapePayload` | The shape: its name, or an object with the name and every setting of the shape (Shape). Default rectangle. |
| `text` | no | `ref:text` | Text inside the shape's text rectangle (a string or TextRun[]), fitted by OPF's measured fonts from the body size down to the readability floor and never below it. |
| `fontWeight` | no | `ref:FontWeight` | The weight of the shape's text; a run's own fontWeight or bold wins. |
| `letterSpacing` | no | `ref:LetterSpacing` | Letter spacing of the shape's text in em; a run's own letterSpacing wins. |
| `caps` | no | `ref:TextCaps` | Capitals for the shape's text; a run's own caps wins. |
| `lineHeight` | no | `ref:LineHeight` | Line spacing of the shape's text, as a multiple of the size. |
| `paragraphSpacing` | no | `ref:ParagraphSpacing` | Extra space before each paragraph of the shape's text after the first, as a multiple of the size. |
| `icon` | no | `ref:ShapeIcon` | An icon drawn inside the shape, the shape's fill its ground (no chip): centered in the text rectangle without text; with text, before it, the glyph and the text aligned as one group as the text is aligned (centered te... |
| `align` | no | `enum:start \| center \| end` | Horizontal alignment of the text in the text rectangle less the padding (a:pPr algn). Logical: 'start' is the edge a paragraph starts on (the left for left-to-right text, the right for right-to-left text) and 'end' is... |
| `hidden` | no | `boolean` | Keep the shape in the file but do not draw it (p:cNvPr hidden). A link on a hidden shape is a validation finding (opf/shape-link-hidden). |
| `group` | no | `string` | The name of a group: the entries of one slide with the same name are drawn together, at the place of the last of them. Shapes, pictures and connectors can be members. An entry with 'layer' 'back' groups only with othe... |
| `extensions` | no | `object` | Custom data passthrough for agent workflows; ignored by the engine but preserved across read/write round-trips. |


### DecorationShape

- Type: `allOf:ref:OverlayShape + schema`
- Required fields: none
- Purpose: An entry of design.decoration: an overlay shape or a picture placed by x, y, width and height, as in a slide's shapes. It takes no connector, at, layer or id, which only mean something on one slide.

_No named properties._


### OverlayAnchor

- Type: `allOf:schema + schema + schema + schema`
- Required fields: `block`, `edge`
- Purpose: Places an overlay shape against a composed block's box, so the shape follows the block wherever composition puts it. 'edge' puts the shape outside that edge, centered along it ('start' and 'end' follow the deck's direction: left and right in a left-to-right deck, right and left in a right-to-left one); 'center' puts it on the block's center. A block id that is not on the slide is a finding (opf/shape-anchor-missing) and the shape is not drawn. With point, block must carry a supported classic...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `block` | yes | `string` | The id of a block on this slide (a content payload or a group, at any depth). |
| `edge` | yes | `enum:top \| bottom \| start \| end \| center \| top-start \| top-end \| bottom-start \| bottom-end` | The edge of the block the shape sits outside of, its center, or a corner that carries the shape's center ('top-end' is the top right corner in a left-to-right deck). |
| `offset` | no | `number` | The gap between the block's edge and the shape, in reference pixels at a 720-pixel short edge; a negative offset overlaps the block. At a corner it moves the shape's center that far away from the block along both axes... |
| `width` | no | `number` | The shape's width as a fraction of its target's width: the block's box, or with 'point' the chart mark's bounds. 1 is the target's own width and 1.08 a frame 8% wider, up to 8. For a size in pixels use 'widthPx'; not... |
| `height` | no | `number` | The shape's height as a fraction of its target's height, up to 8. For a size in pixels use 'heightPx'; not both. Default as for width. |
| `widthPx` | no | `number` | The shape's width in reference pixels at a 720-pixel short edge, whatever size its target has: a badge or a ring of a fixed size. Instead of 'width'. |
| `heightPx` | no | `number` | The shape's height in reference pixels at a 720-pixel short edge. Instead of 'height'. |
| `point` | no | `oneOf:string / integer` | Exact unique category label or zero-based data row index of the chart. Numeric strings name labels; numbers index rows. Empty/duplicate labels can be selected by index. Requires a supported classic chart block. |
| `series` | no | `oneOf:string / integer` | Exact unique plotted value-column name or zero-based plotted-series index; omission selects the first plotted series. Requires point. Scatter X is not a value series. |
| `column` | no | `oneOf:string / integer` | Of a table block: the column the shape follows, by the exact text of its header or counted from 0. Alone it is the whole column with its header; with 'row' it is the one cell. The shape is placed and sized against tha... |
| `row` | no | `oneOf:string / integer` | Of a table block: the row the shape follows, by the exact text of its first cell or counted from 0 after the header. Alone it is the whole row; with 'column' it is the one cell. |
| `clip` | no | `boolean` | Cut the shape along the edges of the block (of the whole block, also with 'column', 'row' or 'point'), as a ribbon across a picture's corner. The cut edge has no line. Default false. |


### Connector

- Type: `object`
- Required fields: `from`, `to`
- Purpose: What a connector joins, how it runs and its line. Each end attaches to a connection site of its shape: a preset's own sites (turned and flipped with the shape), or the four edge midpoints of a block that is not a shape (DrawingML's rectangle: 0 top, 1 left, 2 bottom, 3 right). Without a 'site' at an end core chooses the pair of sites that face each other with the shortest route.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `from` | yes | `ref:ConnectorEnd` | The id of the block or overlay shape on this slide the connector starts at, or { id, site } to attach to one of its connection sites. An id that is not on the slide is a finding (opf/connector-end-missing) and the con... |
| `to` | yes | `ref:ConnectorEnd` | The id of the block or overlay shape on this slide the connector ends at, or { id, site }. |
| `route` | no | `enum:straight \| elbow \| curved` | straight is one segment (straightConnector); elbow runs horizontally and vertically (bentConnector3, bentConnector2 between perpendicular sites); curved is PowerPoint's curved connector (curvedConnector3, curvedConnec... |
| `adjust` | no | `ref:ShapeAdjust` | The adjust values of the connector's own preset (adj1 of an elbow or a curve between sites on one axis, a fraction of the frame's width), which replace the automatic route's, so a route made in PowerPoint is kept exac... |
| `stroke` | no | `ref:Stroke` | The line: color, width, dash, compound, sketch and arrowheads ('start' at 'from', 'end' at 'to'). Default a 2-pixel line in the slide's text color with no arrowheads. |
| `alt` | no | `string` | Alternative text for screen readers (p:cNvPr descr). |
| `decorative` | no | `boolean` | Mark the connector decorative: screen readers skip it and the accessibility checker does not ask for alt text. |


### ConnectorEnd

- Type: `oneOf:string / object`
- Required fields: none
- Purpose: One end of a connector: the id of what it joins, or { id, site } to attach to a connection site.

_No named properties._


### Slide

- Type: `object`
- Required fields: none
- Purpose: A single slide. Content is a full-slide root payload or a list of blocks. On a slide without a layout, blocks may name cells of a 3 x 3 grid with their 'region' ('start', 'center+end', 'top:start'): see ContentPayload.region. The columns of that grid are logical: 'start' is the left column in a left-to-right deck and the right column in a right-to-left one. A key on the slide that names a cell is not OPF: validate reports it (opf/schema) with the safe fix that moves its content into a block w...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | no | `string` | Optional stable identifier for the slide within the document. Use when another system needs to reference a slide across edits, comments, generation state, exports, or narrative tooling. Slide order is defined by the s... |
| `language` | no | `oneOf:ref:LanguageTag / ref:Language` | Language of this slide, overriding the presentation language. Accepts the same BCP-47 tag or inline Language object as the presentation. Omission inherits the deck language. Direction, script fonts, quotation marks, l... |
| `type` | no | `enum:text \| list \| image \| chart \| table \| video \| views \| embed \| model \| code \| metric \| quote \| timeline \| diagram \| math` | Optional full-slide content kind. When omitted, engines infer the kind from root payload fields. |
| `beat` | no | `oneOf:string / array<string>` | Optional reference to one or more beats of the deck's narrative (each value is the id of a beat in the narrative record that the root 'narrative' resolves to). A single string declares the slide's primary beat; an arr... |
| `layout` | no | `ref:CatalogReference` | Optional layout: a layouts reference, a bare id ('pillars') or 'name:id' ('acme:hero'). When omitted, the slide is composed with no layout record: engines arrange title, subtitle, tag and content automatically, a slid... |
| `title` | no | `oneOf:string / array<ref:TextRun>` | Slide-level title content. A v2 layout renders this in its title heading area, or an implicit heading row when that area is absent. Use a string for plain text or TextRun[] for inline rich text (a colored word, bold,... |
| `subtitle` | no | `oneOf:string / array<ref:TextRun>` | Slide-level subtitle or supporting line. A v2 layout renders this in its subtitle area when present, otherwise in the title heading group. Use a string for plain text or TextRun[] for inline rich text (a colored word,... |
| `tag` | no | `oneOf:string / array<ref:TextRun>` | Small slide-level label or badge. A v2 layout renders this before the title in its title heading group; tag is not a separate layout area. Engines draw it as an eyebrow: 22 reference pixels, bold, in the primary color... |
| `icon` | no | `ref:MarkIcon` | A mark at the top of the heading group, before the tag or title: an icon, an SVG, or the organization's logo ('var:organization.logo.icon'), or a MarkIcon object that also sets its color, size and chip ({ name, color,... |
| `text` | no | `oneOf:string / array<ref:TextRun>` | Full-slide text payload. Use a string for plain text or TextRun[] for inline rich text. TextRun items may be plain strings or formatted run objects. |
| `list` | no | `array<ref:ListItem>` | Full-slide structured list payload. Presence of this field infers type 'list'. Entries are strings, TextRun[] or objects with `text`, optional `description` (supporting detail under the entry), `level` and `start`. Us... |
| `bullets` | no | `array<ref:BulletItem>` | Full-slide prose bullet payload: short talking points, each standing alone. Presence of this field infers type 'text', so it may sit beside `text` in one payload. Entries are strings, TextRun[] or objects with `text`,... |
| `numbering` | no | `ref:NumberingSpec` | Number the full-slide `list` or `bullets` instead of bulleting them. A style name (numbers, roman-upper, roman-lower, alpha-upper, alpha-lower) or a Numbering object applies to every list level; an array gives one ent... |
| `image` | no | `allOf:ref:ImagePayload + schema` | Shorthand for one image block: the picture composes as body content, like { type: 'image', image: value }, with its settings inside (Picture) and the effective design.image.fit. A layout binds it to a compatible body... |
| `video` | no | `ref:VideoPayload` | Full-slide clip. Presence of this field infers type 'video'. Where it is not played, engines draw its 'preview', or a placeholder (a play badge with the clip's title or source as its caption) without one. See VideoPay... |
| `views` | no | `ref:Views` | Views that share this frame, such as a moving 3D view and a diagram; the viewer switches between them. Presence of this field infers type 'views'. See Views. |
| `embed` | no | `ref:EmbedPayload` | Full-slide embed: a live web page. Presence of this field infers type 'embed'. A web presenter whose host allows the page shows it live; every other output (PDF, PNG, PowerPoint, print, thumbnails) shows a picture of... |
| `model` | no | `ref:ModelPayload` | Full-slide 3D model. Presence of this field infers type 'model'. Where it is not shown live, engines draw a still picture of it. See ModelPayload. |
| `chart` | no | `ref:Chart` | Full-slide chart payload. Presence of this field infers type 'chart'. |
| `table` | no | `ref:Table` | Full-slide table payload. Presence of this field infers type 'table'. |
| `code` | no | `oneOf:string / ref:Code` | Full-slide code payload. A string is shorthand for { "source": value }; object form carries optional syntax language and filename metadata. |
| `metric` | no | `oneOf:string / number / ref:Metric` | Full-slide metric payload. A string or number is shorthand for { "value": value }; object form carries optional label, description, unit, delta, trend, and sentiment metadata. Numeric values remain numbers; renderers... |
| `quote` | no | `oneOf:string / ref:Quote` | Full-slide quote payload. A string is shorthand for { "text": value }; object form carries optional attribution and source metadata. Presence of this field infers type 'quote'. |
| `timeline` | no | `ref:Timeline` | Full-slide timeline payload. An array is shorthand for { "events": value }; object form carries optional name and description metadata. Presence of this field infers type 'timeline'. |
| `diagram` | no | `oneOf:string / ref:Diagram` | Full-slide diagram payload: Mermaid, Graphviz DOT or PlantUML source drawn in the deck's fonts and colors. A string is shorthand for { "source": value }; object form carries the source syntax and a text alternative. P... |
| `math` | no | `ref:Equation` | Full-slide equation, written in LaTeX. Presence of this field infers type 'math'. |
| `caption` | no | `ref:Caption` | Caption for the slide's root image, chart, table, video, views, embed, model or diagram payload. Valid only when the slide root holds exactly one of those payloads. |
| `blocks` | no | `array<ref:ContentPayload>` | Layout-agnostic content blocks rendered together as a composed payload when exact placement is unspecified. At slide root, multiple content payload kinds with no explicit type, blocks, or regions are accepted as short... |
| `shapes` | no | `array<ref:OverlayShape>` | Shapes and connectors drawn over the composed slide, above its content and furniture, in array order (later entries on top). They never move content. An entry with connector is a connector between two blocks or overla... |
| `design` | no | `ref:SlideDesign` | Slide-level design applied on top of the deck-wide design. |
| `notes` | no | `string` | Speaker notes shown in presenter view. |
| `section` | no | `string` | PowerPoint-style slide section label. Consecutive slides with the same value belong to the same section in presenter view, outlines, and PowerPoint section-aware exports. Also the slide-scoped built-in variable '{{sli... |
| `hidden` | no | `boolean` | Whether the slide is hidden from the presented sequence. The player skips it, and per-slide image and PDF output skips it unless the caller asks to include hidden slides. A slide named explicitly (opf convert --slides... |
| `locked` | no | `ref:Locked` | Locks this slide: see Locked. A locked slide cannot be deleted or moved. false opens the slide inside a locked deck. |
| `reveal` | no | `ref:SlideReveal` |  |
| `composition` | no | `ref:Composition` |  |
| `extensions` | no | `object` | Custom data passthrough for agent workflows at slide scope; ignored by the engine but preserved across read/write round-trips. Use for review state, generation provenance, or authoring conventions such as { "authoring... |


### ImageOrShapeBlockOption

- Type: `anyOf:schema / schema`
- Required fields: none
- Purpose: An option of picture blocks and shape blocks (size): the block must hold an 'image' or a 'shape'.
- Conditional requirement: `image` or `shape`

_No named properties._


### TextBlockOption

- Type: `anyOf:schema / schema / schema`
- Required fields: none
- Purpose: A typography default of blocks that hold text (fontWeight, letterSpacing, caps): the block must hold 'text', 'bullets' or 'list' (a text block, a list or a shape block with text).
- Conditional requirement: `text` or `bullets` or `list`

_No named properties._


### TextSpacingOption

- Type: `schema`
- Required fields: `text`
- Purpose: A paragraph spacing of blocks that hold 'text' (lineHeight, paragraphSpacing): a text block or a shape block with text. A list keeps its own spacing.

_No named properties._


### TextAlignBlockOption

- Type: `anyOf:schema / schema / schema / schema / schema / ref:ShapeBlockOption`
- Required fields: none
- Purpose: An option of text, quote, metric, shape and group blocks (align): the block must hold 'text', an equation ('math'), a 'quote', a 'metric' or 'blocks' (a group), or be a shape block. A list and a block of bullets keep their bullets at the start edge, so they take no 'align'; a picture, chart, table, code block, video, embed or diagram has no text of its own to align.
- Conditional requirement: `text` or `math` or `quote` or `metric` or `blocks`

_No named properties._


### ShapeBlockOption

- Type: `schema`
- Required fields: `shape`
- Purpose: An option of shape blocks only (hidden): the block must hold a 'shape'.

_No named properties._


### IconLookBlockOption

- Type: `anyOf:schema / schema / schema / schema`
- Required fields: none
- Purpose: An icon with no name (the look of the icons inside the block) belongs to a block with icons: the block holds `list`, `bullets`, a `metric` or `blocks` (a group).
- Conditional requirement: `list` or `bullets` or `metric` or `blocks`

_No named properties._


### BlockSize

- Type: `allOf:schema + schema`
- Required fields: none
- Purpose: The size of an image or shape block in its cell, when it should be smaller than the cell. Give each side one way: 'width' and 'height' are fractions of the cell (inside any card inset and caption band); 'widthPx' and 'heightPx' are reference pixels at a 720-pixel short edge. Both sides: the box is the block's frame, unless the block sets aspectRatio. One side: the other follows the block's proportions (its aspectRatio, a round picture's, a shape preset's, or a contained picture's own when its...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `width` | no | `number` | The block's width as a fraction of its cell's width, up to 1. For a width in pixels use 'widthPx'; not both. |
| `height` | no | `number` | The block's height as a fraction of its cell's height, up to 1. For a height in pixels use 'heightPx'; not both. |
| `widthPx` | no | `number` | The block's width in reference pixels at a 720-pixel short edge, whatever size its cell has. Instead of 'width'. |
| `heightPx` | no | `number` | The block's height in reference pixels at a 720-pixel short edge. Instead of 'height'. |


### ContentPayload

- Type: `allOf:schema + schema + schema + schema + schema + schema + schema + schema + schema + schema + schema + schema + schema + schema + schema + schema + schema + schema + schema + schema + schema`
- Required fields: none
- Purpose: A content leaf or recursively composed group. A group contains blocks and optional composition; it cannot mix blocks with leaf payload fields. Groups may nest up to 32 levels.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | no | `string` | Optional stable identifier for this payload, unique among slide and payload ids in the document. Use when another system needs to address the payload across edits patch-style agent edits, comments, review state, or ge... |
| `extensions` | no | `object` | Custom data passthrough for agent workflows at payload scope; ignored by the engine but preserved across read/write round-trips. |
| `region` | no | `string` | Where a root block (slides.N.blocks.I) goes. On a slide with a layout: a region of that layout, by name. The block goes to that region when the region exists, accepts the block's kind and has room; otherwise the pin i... |
| `type` | no | `enum:text \| list \| image \| chart \| table \| video \| views \| embed \| model \| code \| metric \| quote \| timeline \| diagram \| math \| shape \| group` | Optional content kind. When omitted, engines infer the kind from the fields present: a block with 'shape' is a shape block. |
| `text` | no | `oneOf:string / array<ref:TextRun>` | Text payload. Use a string for plain text or TextRun[] for inline rich text. TextRun items may be plain strings or formatted run objects. |
| `list` | no | `array<ref:ListItem>` | Structured list payload (type 'list'). Each item is either a plain string, a TextRun[] rich text sequence, or a ListItem object with optional `description`. List nesting uses item.level rather than nested content payl... |
| `bullets` | no | `array<ref:BulletItem>` | Prose bullet payload: short talking points, each standing alone. Presence of this field infers type 'text', so it may sit beside `text` in one payload. Entries have no `description`; use `list` for entries with suppor... |
| `numbering` | no | `ref:NumberingSpec` | Number the payload's `list` or `bullets` instead of bulleting them. A style name (numbers, roman-upper, roman-lower, alpha-upper, alpha-lower) or a Numbering object applies to every list level; an array gives one entr... |
| `columns` | no | `oneOf:const:"auto" / integer` | Lay the payload's `list` or `bullets` out in columns. 'auto' tries 1, 2 then 3 equal columns at the starting text size and uses the first count at which the list fits, as long as a column stays at least a quarter of t... |
| `image` | no | `ref:ImagePayload` | Makes the block a picture: its source, or an object with the source and every setting of the picture (Picture). |
| `size` | no | `ref:BlockSize` | Shape and picture blocks. The block's size in its cell, as fractions of the cell or reference pixels, when it should be smaller than the cell. Without it the block takes the frame its cell gives it. See BlockSize. |
| `shape` | no | `ref:ShapePayload` | Makes the block a shape: its name, or an object with the name and every setting of the shape (Shape). It is drawn at the block's own fitted size with the block's text inside. The outline of a picture goes in the pictu... |
| `align` | no | `enum:start \| center \| end` | Text, quote, metric, shape and group blocks only. Horizontal alignment of this block's text. Logical: 'start' is the edge a paragraph starts on (the left for left-to-right text, the right for right-to-left text) and '... |
| `anchor` | no | `ref:Anchor` | Where this block sits in its space. With top, middle or bottom the block takes the height it needs and sits there (a card hugs it). x moves a picture or a shape that is narrower than its space; text always fills the w... |
| `hidden` | no | `boolean` | Shape blocks only. Keep the shape in the file but do not draw it (p:cNvPr hidden). Composition still gives it its room. A link on a hidden shape cannot be clicked and is a validation finding (opf/shape-link-hidden). |
| `locked` | no | `ref:Locked` | Locks this block, or a group with everything in it: see Locked. A locked block cannot be deleted or moved. false opens the block inside a locked slide or group. |
| `reveal` | no | `ref:BlockReveal` |  |
| `video` | no | `ref:VideoPayload` | Clip of a video item. Presence of this field infers type 'video'. Where it is not played, engines draw its 'preview', or a placeholder (a play badge with the clip's title or source as its caption) without one. See Vid... |
| `views` | no | `ref:Views` | Views that share this frame, such as a moving 3D view and a diagram; the viewer switches between them. Presence of this field infers type 'views'. See Views. |
| `embed` | no | `ref:EmbedPayload` | Embed payload: a live web page. Presence of this field infers type 'embed'. Takes a caption and none of the image options (fit, focus, aspectRatio, recolor, ...): the frame's proportions are EmbedPayload.aspectRatio.... |
| `model` | no | `ref:ModelPayload` | A 3D model. Presence of this field infers type 'model'. Where it is not shown live, engines draw a still picture of it. Takes a caption and none of the image options. See ModelPayload. |
| `chart` | no | `ref:Chart` | Chart payload. Presence of this field infers type 'chart'. |
| `table` | no | `ref:Table` | Table payload. Presence of this field infers type 'table'. |
| `code` | no | `oneOf:string / ref:Code` | Code payload. A string is shorthand for { "source": value }; object form carries optional syntax language and filename metadata. |
| `metric` | no | `oneOf:string / number / ref:Metric` | Metric payload. A string or number is shorthand for { "value": value }; object form carries optional label, description, unit, delta, trend, and sentiment metadata. Numeric values remain numbers; renderers format them... |
| `quote` | no | `oneOf:string / ref:Quote` | Quote payload. A string is shorthand for { "text": value }; object form carries optional attribution, role, photo and source metadata. |
| `timeline` | no | `ref:Timeline` | Timeline payload ordered by narrative or chronology. |
| `diagram` | no | `oneOf:string / ref:Diagram` | Diagram payload: Mermaid source (flowchart, sequence, state, class, ER, mindmap, timeline, journey, C4, architecture and the other built-in Mermaid families), or Graphviz DOT or PlantUML source with 'syntax', drawn in... |
| `math` | no | `ref:Equation` |  |
| `caption` | no | `ref:Caption` | Caption for an image, chart, table, video, views, embed, model or diagram payload, composed inside the block's region (below the media by default). Invalid on other payload kinds and on groups. |
| `blocks` | no | `array<ref:ContentPayload>` | Ordered children of a group. Each child is a leaf or another group. |
| `composition` | no | `ref:Composition` | Arrangement within this group. Only minFontSize, maxFontSize and overflow inherit from the parent; strict overflow cannot be weakened. |
| `fontWeight` | no | `ref:FontWeight` | Blocks that hold text (text, bullets, list, a shape block's text). The weight of the block's text, 100 to 900: every run that sets no fontWeight or bold of its own takes it. Without it the engine's weight for the bloc... |
| `letterSpacing` | no | `ref:LetterSpacing` | Blocks that hold text. Letter spacing of the block's text in em; a run's own letterSpacing wins. |
| `caps` | no | `ref:TextCaps` | Blocks that hold text. Capitals for the block's text ('all', 'small' or 'none'); a run's own caps wins. |
| `lineHeight` | no | `ref:LineHeight` | Blocks with 'text' (a text block or a shape block's text). Distance from one baseline to the next as a multiple of the size; without it the engine's pitch applies (1.22 for body text). A list keeps its own. |
| `paragraphSpacing` | no | `ref:ParagraphSpacing` | Blocks with 'text'. Extra space before each paragraph after the first, as a multiple of the size; without it none. |
| `surface` | no | `ref:Surface` | The surface this block or group is drawn on, in its cell and behind its content, which is inset by the surface's padding: 'card', 'emphasis', 'none' or a SurfaceStyle. It replaces the design's surface (design.surface)... |
| `icon` | no | `ref:Icon` | On a group: an icon drawn on a chip at the top of the group, before its heading, as a card of features or topics draws one; its look (color, size, chip) is also the default of the icons inside the group. On a list or... |
| `rule` | no | `ref:BlockRule` | A rule in the gap before ('above') or after ('below') this block or group, as wide as the block's cell, or 'between' the blocks of this group: a separator between stacked blocks, such as notes or sections. On a block... |


### Shape

- Type: `object`
- Required fields: none
- Purpose: A shape and everything about it: its outline (name with adjust, or path), its paint, its effects, how it is turned, where its text sits and what a screen reader says. Without a name or a path it is a rectangle. The block or overlay shape that holds it keeps what is not the shape's: its text and the text's type, its place and its size.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `name` | no | `ref:ShapePreset` | The outline, by name. Default rectangle. |
| `path` | no | `ref:ShapePath` | A custom outline instead of a name (PPTX export: a:custGeom): SVG path data in a 0 to 1 box, or { d, viewBox }. |
| `adjust` | no | `ref:ShapeAdjust` | The preset's adjust handles (a:avLst), named as DrawingML's guides (adj, adj1, adj2 ... and hexagon's vf): fractions of the shape's shorter side or of its size as the preset defines them, degrees for an angle, never D... |
| `aspectRatio` | no | `number` | Width-to-height ratio of a shape block's frame: the frame becomes the largest box with this ratio inside the block's cell. Default the outline's usual proportions. An overlay shape takes its proportions from its width... |
| `fill` | no | `ref:ShapeFill` | 'none', a ColorRef, { gradient } or { pattern }. Default the style's fill. |
| `stroke` | no | `ref:Stroke` | The line along the outline. Without it a shape takes its style's line. |
| `opacity` | no | `number` | The fill's opacity (a:alpha on the fill color, multiplied with an eight-digit hex alpha); the stroke and the text keep theirs. Default 1. |
| `style` | no | `enum:none \| subtle \| moderate \| intense` | The theme shape style, as PowerPoint's shape styles (p:style with a:lnRef, a:fillRef, a:effectRef and a:fontRef): subtle is a light tint of accent1 with an accent1 line and dark text, moderate (the default) a solid ac... |
| `rotate` | no | `number` | Rotation in degrees, clockwise, about the shape's center (a:xfrm rot). Composition keeps the unrotated box; the rotated outline may reach past it. |
| `flip` | no | `enum:horizontal \| vertical \| both` | Mirror the geometry (a:xfrm flipH, flipV). The text is not mirrored. |
| `verticalAlign` | no | `enum:top \| middle \| bottom` | Where the text sits up and down in the shape's text rectangle: top, middle or bottom (a:bodyPr anchor t, ctr, b). Default 'middle'. align lines up its lines side to side; anchor places the shape itself in its cell. |
| `padding` | no | `ref:Padding` | Text insets inside the text rectangle (a:bodyPr lIns, tIns, rIns, bIns), in reference pixels at a 720-pixel short edge: one number for every side or { top, bottom, start, end }. Default 9.6 at the start and end, 4.8 a... |
| `textDirection` | no | `enum:horizontal \| vertical \| vertical270 \| stacked` | Text direction (a:bodyPr vert horz, vert, vert270, wordArtVert): vertical turns the text 90 degrees clockwise, vertical270 270, stacked stacks the letters top to bottom. Default horizontal. |
| `textCurve` | no | `enum:circle \| arch-up \| arch-down \| wave` | Run the text along a curve inside the shape's frame, as one line: around a 'circle' (centered text has its middle at the top), over an arch ('arch-up'), under one ('arch-down') or along a 'wave'. The text takes the la... |
| `alt` | no | `string` | Alternative text for screen readers (p:cNvPr descr). Without it a shape's text is what is read. |
| `decorative` | no | `boolean` | Mark the shape decorative (a16:decorative): screen readers skip it and the accessibility checker does not ask for alt text. |
| `link` | no | `string` | Link followed when the shape is clicked in a slide show (a:hlinkClick): an http(s) URL, a 'mailto:' address, a 'tel:' number or 'slide:<id>', a jump to the slide of this deck with that id (ppaction://hlinksldjump). An... |
| `shadow` | no | `ref:Shadow` | Outer shadow. |
| `innerShadow` | no | `ref:InnerShadow` | Inner shadow. |
| `glow` | no | `ref:Glow` | Glow. |
| `softEdge` | no | `number` | Soft edges (a:softEdge): the radius over which the outline fades, in reference pixels at a 720-pixel short edge. |
| `reflection` | no | `ref:Reflection` | Reflection. |
| `blur` | no | `number` | Blur of the whole shape (a:blur), radius in reference pixels at a 720-pixel short edge. |


### ShapePayload

- Type: `anyOf:ref:ShapePreset / ref:Shape`
- Required fields: none
- Purpose: A shape: its name, or an object with the name and its settings.

_No named properties._


### Picture

- Type: `object`
- Required fields: `src`
- Purpose: A picture and everything about it: its source and alternative text, how it fills its frame, the outline, line, tint and scrim of the frame, and callouts over it.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `src` | yes | `string` | Image source. Accepts an 'asset:<id>' reference, a picture of a library ('<library>:<picture>', such as 'opf-maps:us-states'), HTTPS URL, data URI, relative path resolved against the OPF file location, or local filesy... |
| `alt` | no | `string` | Alternative text for the image. |
| `title` | no | `string` | Human-readable asset title for editors and asset pickers. |
| `description` | no | `string` | Optional notes about the asset's contents, provenance, or intended use. |
| `mediaType` | no | `string` | Optional MIME media type when it cannot be inferred from src. |
| `callouts` | no | `array<ref:ImageCallout>` | Editable text panels over this image. Coordinates are fractions of its visible frame, measured from the physical top-left even in RTL. Panels are drawn above masks and overlays; overflowing text is reported, never cli... |
| `fit` | no | `enum:cover \| contain \| stretch \| auto` | How the picture fills its frame: 'cover' fills it and crops what overflows around focus; 'contain' shows the whole picture, in a frame of its own proportions placed at the region's anchor (top by default); 'stretch' s... |
| `focus` | no | `ref:ImageFocus` | Point of the picture to keep in view when 'cover' crops it. Ignored by the other fits. Without a focus a portrait picture (taller than wide) cropped into a wider frame keeps y 0.3 so heads stay in frame; every other c... |
| `aspectRatio` | no | `number` | Width-to-height ratio of the frame: the frame becomes the largest box with this ratio inside the block's region, centered across it and, beside other blocks, at the region's anchor (top by default) down it, for exampl... |
| `shape` | no | `ref:FrameShape` | The outline the picture is cut to, exported as the picture's native preset geometry (a:prstGeom): a shape name, or { name, adjust }. 'ellipse' makes the frame square. Default rectangle. |
| `stroke` | no | `ref:Stroke` | The line along the frame's outline. Default none. |
| `opacity` | no | `number` | The picture's opacity, exported as a native alphaModFix; the stroke and the overlay keep their own. Default 1. |
| `shadow` | no | `ref:Shadow` | The picture's shadow, along the outline of its mask: 'soft', 'hard' or its own values, as a shape's. |
| `recolor` | no | `ref:ImageRecolor` | Grayscale or duotone treatment of the picture's pixels. |
| `overlay` | no | `ref:Overlay` | Scrim over the picture in the frame's shape, or a band along one edge of a rectangle frame. |
| `placement` | no | `ref:ImagePlacement` | Only on a top-level block (slides.N.blocks.I), at most one per edge. Bleeds the image to one slide edge; the headings and the other blocks compose in the rest of the slide. To move a block within its cell, use anchor. |
| `portrait` | no | `enum:avatar \| side \| top` | How a person's picture is drawn in a team. A person is a group of a picture followed by a name (a list of one entry, whose description holds the role and a line, or a short text); a slide whose body is only people is... |


### PlainImage

- Type: `oneOf:string / object`
- Required fields: none
- Purpose: A picture with no settings of its own: its source, or an object with the source, alternative text and callouts.

_No named properties._


### OverlayImage

- Type: `oneOf:string / object`
- Required fields: none
- Purpose: A picture placed freely on a slide: its source, or an object with the source and its settings.

_No named properties._


### SurfaceImage

- Type: `oneOf:string / object`
- Required fields: none
- Purpose: A picture that fills a surface: its source, or an object with the source and its settings.

_No named properties._


### BackgroundImage

- Type: `oneOf:string / object`
- Required fields: none
- Purpose: The picture of a background: its source, or an object with the source and its settings.

_No named properties._


### ColorBackground

- Type: `object`
- Required fields: `color`
- Purpose: A color as a fill of its own, with an optional opacity.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `color` | yes | `ref:ColorRef` | The color. A background slot written here (light2) is a fill of that color, which a variant does not replace; its name alone, as a string, is the theme's own background. |
| `opacity` | no | `number` | Background opacity from 0 (fully transparent) to 1 (fully opaque). Default 1. |


### Quote

- Type: `object`
- Required fields: `text`
- Purpose: Quote content with optional attribution metadata. Use 'text' for the quoted text, 'attribution' for the credited person or organization, 'role' for that person's title and organization, 'photo' for their headshot, 'logo' for their organization's logo, 'source' for a citation or URL, 'marks' for the quotation marks and 'order' to put the credit first. A string value in a quote field is shorthand for { "text": value }.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `text` | yes | `oneOf:string / array<ref:TextRun>` | Quoted text: a string, or TextRun[] for inline rich text (a colored phrase, bold, a link, or a citation or footnote marker). The engine draws the quotation marks (see 'marks'). |
| `attribution` | no | `oneOf:string / array<ref:TextRun>` | Person or organization credited for the quote: a string, or TextRun[] for inline rich text (a bold name, a link). Drawn after the quote text, in the secondary text color (textSecondary) unless a run sets its own. |
| `role` | no | `oneOf:string / array<ref:TextRun>` | Title and organization of the attributed person: a string, or TextRun[] for inline rich text. Drawn on its own line under the attribution; without an attribution it stands alone. It does not replace the attribution, s... |
| `photo` | no | `ref:Asset` | Headshot of the attributed person, drawn as a circle beside the attribution and role lines (on the logical start side: left in a left-to-right deck, right in a right-to-left deck), or as a tall portrait beside the quo... |
| `portrait` | no | `enum:avatar \| side` | How the `photo` is drawn. 'side' draws it as a tall picture at the start of the quote (about a quarter of its width, rounded, cropped around the upper third), the quote text beside it and centered against it; 'avatar'... |
| `source` | no | `oneOf:string / array<ref:TextRun>` | Optional quote source, citation, or URL: a string, or TextRun[] for inline rich text (a link, an italic title). Follows the attribution and role after ' - '. |
| `logo` | no | `ref:Asset` | Logo of the attributed organization, drawn whole, never cropped, over the attribution. It is up to twice the attribution's size high and no wider than a third of the quote. Give it alt text (validate's opf/missing-alt... |
| `marks` | no | `enum:inline \| none \| large` | The quotation marks. 'inline' draws the pair of the deck's language around the text, 'none' draws no marks, and 'large' draws one large opening mark in the primary color over the text and no others. Without it the eng... |
| `order` | no | `enum:quote-first \| credit-first` | Whether the quote or its credit (the logo, photo, attribution, role and source) comes first. 'credit-first' draws the credit above the quote. |


### Code

- Type: `object`
- Required fields: `source`
- Purpose: Code content with optional rendering metadata. Use 'source' for the code text, 'language' for syntax highlighting, 'filename' when the rendered block should show a file label, and 'highlight' to emphasize lines. A string value in a code field is shorthand for { "source": value }.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `source` | yes | `string` | Source code text to display. |
| `language` | no | `string` | Language identifier used for syntax highlighting. |
| `filename` | no | `string` | Optional file label shown with the code block. |
| `highlight` | no | `object` | Source lines to emphasize: lines is a list of line numbers and inclusive [start, end] ranges, 1-based, so { lines: [3, [5, 7]] } marks lines 3 and 5 to 7. Lines are counted by line break in 'source', so a line that wr... |


### Metric

- Type: `object`
- Required fields: `value`
- Purpose: Metric content with optional display metadata. Use 'value' for the primary value, 'label' for the metric name, 'description' for supporting context, 'unit' for a suffix/currency marker, 'delta' for change, 'trend' for direction, and 'sentiment' for whether the change is good news, 'format' for how a number value is written, 'better' for which direction of change is good news, 'data' to compute the value and the change from a dataset of this deck, 'gauge' to draw the value on an arc, a ring, a...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `value` | yes | `oneOf:string / number` | Primary metric value. |
| `label` | no | `oneOf:string / array<ref:TextRun>` | Metric label: a string, or TextRun[] for inline rich text (a bold word, a color, a footnote marker). |
| `description` | no | `oneOf:string / array<ref:TextRun>` | Optional supporting context for the metric: a string, or TextRun[] for inline rich text (a bold word, a link, a citation). |
| `unit` | no | `string` | Metric unit, suffix, or currency marker. |
| `delta` | no | `oneOf:string / number` | Metric change value. |
| `trend` | no | `enum:up \| down \| flat` | Metric trend direction. The preview and the PowerPoint export draw it as an arrow that always points the way the trend does (up, down or flat), before the delta on its line (or before the label without a delta), and c... |
| `sentiment` | no | `enum:positive \| negative \| neutral` | Whether the change is good news. Positive draws the trend arrow and the trend and delta text in green, negative in red and neutral in the neutral text color, each kept at 4.5:1 contrast or more against the slide backg... |
| `icon` | no | `ref:NamedIcon` | An icon drawn on a chip above the metric: "<set>:<name>" ("lucide:users"), a name from the deck's icons, or an SVG source, or { name, color, size, chip }; each field of its look left out comes from the metric's block,... |
| `format` | no | `ref:NumberFormat` | How a number 'value' is written, the same pattern language as a number variable, a dataset column and a table cell ('0.0%', '$#,##0'), or 'short' in place of the digits to write a big number with K, M or B: 1250000 is... |
| `data` | no | `ref:MetricData` | Computes the value and, optionally, the change from a dataset of this deck. While it resolves, engines draw the computed numbers; 'value' and 'delta' are then the last computed numbers, kept for readers that do not co... |
| `better` | no | `enum:up \| down` | Which direction of change is good news. Without 'sentiment', an up trend is positive and a down trend negative when 'better' is "up" (the default), and the reverse when it is "down"; a flat trend is neutral. An explic... |
| `gauge` | no | `ref:MetricGauge` | Draws the metric as a gauge: its value on a half-circle arc from 'min' (left) to 'max' (right), or on a ring, a bar or a row of icons ('style'), over optional bands, with an optional target tick, and the metric's text... |
| `color` | no | `ref:ColorRef` | The color of the number, its unit beside it and the filled part of its gauge. Default: the primary color, or the text color where the primary is too faint on the slide. A named color such as 'negative' follows the theme. |
| `order` | no | `enum:value-first \| label-first` | Whether the value or the label comes first. 'label-first' draws the label above the value, or above its gauge. A layout that draws its metrics as tiles puts the label first either way. |


### Diagram

- Type: `object`
- Required fields: `source`
- Purpose: A diagram written as text (Mermaid, Graphviz DOT or PlantUML), laid out with the deck's measured fonts and resolved colors at the largest type size that fits. The diagrams: "picture" option always uses that picture form. A string diagram is shorthand for { "source": value }.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `source` | yes | `string` | The diagram source. With syntax 'mermaid' (the default) it is Mermaid 12.1 text whose first line names the diagram type (flowchart, sequenceDiagram, classDiagram, stateDiagram-v2, erDiagram, gantt, pie, mindmap, timel... |
| `syntax` | no | `enum:mermaid \| dot \| plantuml` | The language of 'source': 'mermaid' (Mermaid 12.1, the default), 'dot' (Graphviz DOT, drawn with the layered layout) or 'plantuml' (PlantUML, drawn as the Mermaid family of the same kind). OPF reads all three itself;... |
| `alt` | no | `string` | Text alternative that says what the diagram shows. Exported as the description of the native shape group or picture. Without it, engines derive one from the diagram's labels. |
| `highlight` | no | `ref:DiagramHighlight` | Optional emphasis, the diagram form of chart.highlight: the nodes, links and sets that carry the message are drawn in the highlight color and every other node, link and set in the muted color, so the story stands out... |


### DiagramHighlight

- Type: `object`
- Required fields: none
- Purpose: Which nodes, links and sets a diagram emphasizes, and optionally in which colors. A highlighted node takes the highlight color as its fill and outline, a highlighted connector or flow band as its line or fill; every other node, connector, band and set takes the muted color. Node labels keep 4.5:1 on their fill (the slide's text color, else the scheme's light or dark text). Mermaid style and classDef fill and stroke colors give way to the highlight. Group boxes (subgraphs, clusters) and connec...
- Conditional requirement: `nodes` or `links`

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `nodes` | no | `array<string>` | Nodes to highlight, each by its id (the Mermaid id, the DOT node name, the sankey node name, the venn set id, the chord group, circle, arc node or tile name) or by its label text as drawn (every node with that label).... |
| `links` | no | `array<anyOf:string / object>` | Links to highlight: a flowchart's or graph's connectors, a sankey's flow bands, a chord diagram's ribbons and an arc diagram's arcs, each as { "from", "to" } or the string "from->to". Every link between the two nodes... |
| `color` | no | `ref:ColorRef` | The color of the highlighted parts, drawn as written, alpha included. Absent, or a value that cannot be resolved: the scheme's 'highlight' named color (the primary color unless the scheme names another), kept at 3:1 a... |
| `mutedColor` | no | `ref:ColorRef` | The color of every part that is not highlighted, drawn as written, alpha included. Absent, or a value that cannot be resolved: the scheme's own 'muted' named color when it sets one, else a neutral: what the diagram st... |


### Timeline

- Type: `oneOf:array<ref:TimelineEvent> / object`
- Required fields: none
- Purpose: Timeline content. An array is shorthand for { "events": value }; object form carries optional name and description metadata and the look of the timeline (style, marker, bleed, columns).

_No named properties._


### TimelineStyle

- Type: `enum:line | stems | gantt`
- Required fields: none
- Purpose: 'line' draws markers on a line with the labels above and under it (events with a `duration` as one bar of consecutive periods), 'stems' stands the labels away from the line, in turn above and under it, each on a thin stem, and 'gantt' gives every event a row with a bar from its `start` over its `duration`, so events may overlap.

_No named properties._


### TimelineMarker

- Type: `enum:dot | ring | badge`
- Required fields: none
- Purpose: 'dot' is a filled circle, 'ring' a circle with a thick outline and no fill, and 'badge' a larger filled circle with the event's icon, or its number in the order of the events. An event's `status` keeps its own mark on each of them: a second ring around the current event and a thin outline for a planned one.

_No named properties._


### TimelineEvent

- Type: `object`
- Required fields: `what`
- Purpose: A single event inside a timeline content payload.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | no | `string` | Optional stable identifier for this timeline event, unique among every slide, payload, overlay, item, bullet, event and table-row id in the document (one namespace). An opaque string: readers never parse it. Use it wh... |
| `when` | no | `string` | Event time, date, or sequence label. Use ISO-like values when possible, but human labels are allowed for quarters, eras, and relative milestones. |
| `duration` | no | `number` | Relative length of this consecutive event period. Use the same unit for every event (for example 1 for Week 1 and 4 for Weeks 2 5). Omitted means one unit. When any event supplies duration, both engines draw the timel... |
| `what` | yes | `oneOf:string / array<ref:TextRun>` | Short event label: a string, or TextRun[] for inline rich text (a bold word, a color, a link). |
| `description` | no | `oneOf:string / array<ref:TextRun>` | Optional event detail: a string, or TextRun[] for inline rich text (a bold word, a link, a citation). |
| `start` | no | `number` | The column where the event's bar starts in a 'gantt' timeline, counted from 1 (1.5 is the middle of the first column). Without it the bar starts where the previous event ends. The other styles ignore it. |
| `phase` | no | `string` | The phase the event belongs to: neighboring events with the same phase share one bar with its name over them (over their rows in a 'gantt' and in a timeline drawn down the slide). |
| `icon` | no | `ref:ShapeIcon` | An icon drawn on the event's 'badge' marker in place of its number, or before its name in a 'gantt': "<set>:<name>" ("lucide:rocket"), a name from the deck's icons, or an SVG source, or { name, color }. The 'dot' and... |
| `color` | no | `ref:ColorRef` | The color of the event's marker, stem, period or bar in place of the primary, and of its name, darkened or lightened where it would not read on the slide. |
| `status` | no | `enum:done \| current \| planned` | Progress of the event, drawn from the deck's own colors. Absent means no status and the event is drawn as a plain filled marker with normal text, which is also how 'done' looks. 'done' is a filled marker in the primar... |


### ListItem

- Type: `oneOf:string / array<ref:TextRun> / object`
- Required fields: none
- Purpose: A flat item inside a list. Strings cover the common case, TextRun[] supports inline rich text without an object wrapper, and object form adds description and nesting depth without creating nested slide content payloads.

_No named properties._


### BulletItem

- Type: `oneOf:string / array<ref:TextRun> / object`
- Required fields: none
- Purpose: A flat bullet item. Strings cover the common case, TextRun[] supports inline rich text without an object wrapper, and object form adds nesting depth without list-item descriptions.

_No named properties._


### NumberingStyle

- Type: `enum:numbers | roman-upper | roman-lower | alpha-upper | alpha-lower`
- Required fields: none
- Purpose: A list number style: 1, 2, 3; I, II, III; i, ii, iii; A, B, C; a, b, c. Alphabetic numbering past 26 repeats the letter as PowerPoint does (aa, bb, cc). Roman numerals stop at 3999; larger values are drawn as numbers with a numbering-adapted diagnostic.

_No named properties._


### Numbering

- Type: `object`
- Required fields: none
- Purpose: Numbering of one list level.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `style` | no | `ref:NumberingStyle` | Number style. Default numbers. |
| `start` | no | `integer` | First number counted at this level. Default 1. Native PowerPoint accepts 1 to 32767. |
| `suffix` | no | `enum:period \| paren \| paren-both \| none` | Text after the number: period (1.), paren (1)), paren-both ((1)) or none (1, the bare number, as on a badge). Default period, or none for `numbers` on a `chip`. Only `numbers` has a form without one: 'none' on a roman... |
| `color` | no | `ref:ColorRef` | The number's color at this level, and the default color of the number on its `chip`, drawn as written. Default: the entry's text color. |
| `chip` | no | `ref:Chip` | A chip behind the number (a badge), centered on a preset shape in the marker column, its default colors soft and matched to the card or slide behind it: a pale tint of the primary with the number in the primary on a l... |


### NumberingSpec

- Type: `oneOf:ref:NumberingStyle / ref:Numbering / array<oneOf:ref:NumberingStyle / ref:Numbering / const:"none">`
- Required fields: none
- Purpose: A numbering value: a style name or Numbering object for every level, or an array with one entry per level (at most 9). In the array, 'none' leaves a level unnumbered, drawing the list's bullets (design.list.bullet) under a numbered level. At least one level is numbered. A level past the array's end takes its last entry.

_No named properties._


### TextRun

- Type: `oneOf:string / object / object`
- Required fields: none
- Purpose: A contiguous run of text. Strings cover unformatted spans; object form adds character formatting, or holds an equation ('math') in the line.

_No named properties._


### Equation

- Type: `string`
- Required fields: none
- Purpose: An equation in LaTeX, without the $ signs around it: fractions, roots, powers, sums, integrals, Greek letters, functions, brackets, accents, matrices, cases and aligned lines. Validation names the place of anything else. In JSON each backslash is written twice. A block or slide with it holds the equation alone; { "math": "..." } among the runs of a text sets it in the line.

_No named properties._


### FontWeight

- Type: `integer`
- Required fields: none
- Purpose: A font weight as CSS numbers it: 100 (thin) to 900 (black) in steps of 100; 400 is regular and 700 bold. Engines draw the family's face of that weight where the fonts they have hold one, else the nearest face they have (the preview reports a face it replaced once per family and weight, as the font-weight-substituted diagnostic). Import reads a named face back as the family and its weight.

_No named properties._


### LetterSpacing

- Type: `number`
- Required fields: none
- Purpose: Letter spacing in em: the space added between every two characters, as a share of the font size (0.08 is the slide tag's default, -0.02 a tight display line). Negative values tighten. Not after the last character, so a centered or end-aligned line ends on its last letter.

_No named properties._


### TextCaps

- Type: `enum:all | small | none`
- Required fields: none
- Purpose: Capitals: 'all' draws every letter as a capital, 'small' draws lower-case letters as capitals at 0.8 of the size (synthesized small capitals, as PowerPoint draws them; capitals stay full size), 'none' draws the letters as authored. The text itself is never changed, and a letter whose capital is more than one character (the German sharp s) is drawn as authored.

_No named properties._


### LineHeight

- Type: `number`
- Required fields: none
- Purpose: Line spacing as a multiple of the font size: the distance from one baseline to the next within a paragraph (1.22 is the engine's body text, 1 a display line, 1.3 or 1.5 airy body copy). 1 is not PowerPoint's single spacing, which is about 1.2 of the size: lines at 1 nearly touch. A text fitted to its box measures its height with it.

_No named properties._


### ParagraphSpacing

- Type: `number`
- Required fields: none
- Purpose: Extra space before each paragraph after the first, as a multiple of the font size (0.6 adds three fifths of the size between paragraphs). A paragraph is the text after a line break the author wrote. A text fitted to its box measures its height with it.

_No named properties._


### TitleStyle

- Type: `object`
- Required fields: none
- Purpose: The look and place of a slide title (design.title). Every field is optional and resolved on its own (see design.title). Its type keys are a run's keys in a run's units, as design.tag's and design.subtitle's: the objects share one shape, and only design.title adds position, width and hidden.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `fontSize` | no | `oneOf:enum:auto / number` | The title's size in points, as a run's fontSize, or 'auto' (the default): the engine's size: the role size, a content title stepped down to keep one line, a title that stands alone (a title slide's, or any slide's wit... |
| `fontWeight` | no | `ref:FontWeight` | The title's weight (engine default 700). |
| `color` | no | `ref:ColorRef` | The title's color, drawn as given (engine default: the slide's text color). On a title slide the deck's and the theme's design.title.color are not used: the title keeps the text color of the title slide's ground (a da... |
| `letterSpacing` | no | `ref:LetterSpacing` | The title's letter spacing in em (engine default: the engine's own, none for most text). |
| `caps` | no | `ref:TextCaps` | The title's capitals (engine default 'none'). |
| `align` | no | `enum:start \| center \| end` | Horizontal alignment of the title. Logical: 'start' is the edge a paragraph starts on (the left for left-to-right text, the right for right-to-left text) and 'end' the opposite edge. The tag follows it, and so does th... |
| `position` | no | `ref:TitlePosition` | Arranges the heading group (tag, title and subtitle) beside the body ('start'), under it ('bottom') or above it ('top', the default) on a slide with body content; for text alignment use align. It moves the whole group... |
| `width` | no | `number` | The share of the content width a title beside the body takes, from 0.15 to 0.6 (engine default 0.4, two fifths). The body takes the rest, a gap apart. It applies only where position is 'start' and changes nothing wher... |
| `hidden` | no | `boolean` | True draws no heading group (tag, title and subtitle), so the content takes the whole slide. The title still names the slide in the outline, in navigation, in links and for assistive technology. Set false to show a ti... |
| `rule` | no | `ref:TitleRule` | A short bar drawn with the title: 'above' or 'below' it, 'none' (removes a rule a farther level asks for), or the object form with its measures. A rule above never draws over a tag, which stands in its place. A layout... |


### TitleSlideTitleStyle

- Type: `object`
- Required fields: none
- Purpose: The look of a title slide's title (design.titleSlide.title): design.title's keys without position, width and hidden. Every field is optional and resolved on its own (see design.titleSlide).

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `fontSize` | no | `oneOf:enum:auto / number` | A title slide title's size in points, as a run's fontSize, or 'auto' (the default): the engine's title slide size, grown by the type scale while it keeps its line count. The deck's and the theme's design.title.fontSiz... |
| `fontWeight` | no | `ref:FontWeight` | A title slide title's weight (engine default 700). |
| `color` | no | `ref:ColorRef` | A title slide title's color, drawn as given (engine default: the text color of the title slide's ground). The deck's and the theme's design.title.color do not reach a title slide. A slide's own design.title.color (and... |
| `letterSpacing` | no | `ref:LetterSpacing` | A title slide title's letter spacing in em (engine default: the engine's own, none for most text). |
| `caps` | no | `ref:TextCaps` | A title slide title's capitals (engine default 'none'). |
| `align` | no | `enum:start \| center \| end` | Horizontal alignment of a title slide's title; default design.title.align, then 'start'. Logical: 'start' is the edge a paragraph starts on (the left for left-to-right text, the right for right-to-left text) and 'end'... |
| `rule` | no | `ref:TitleRule` | A short bar drawn with a title slide's title (default design.title.rule): 'above' or 'below' it, 'none' (removes a rule a farther level asks for), or the object form with its measures. A rule above never draws over a... |


### TitlePosition

- Type: `enum:top | start | bottom`
- Required fields: none
- Purpose: Arranges a slide's heading group beside the body ('start', on the reading side), under it ('bottom') or above it ('top'); for text alignment use align.

_No named properties._


### TitleSlideStyle

- Type: `object`
- Required fields: none
- Purpose: The title and subtitle of a title slide (design.titleSlide). Each takes design.title's keys without position, which a title slide does not take: it arranges no body beside its headings. Each field resolves on its own over the slide, the layout record, the deck and the theme, nearest first, and on each level design.titleSlide's field comes before design.title's (design.subtitle's). For fontSize and color the deck and the theme are read from design.titleSlide alone (their design.title and desig...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `title` | no | `ref:TitleSlideTitleStyle` | A title slide's title: fontSize, fontWeight, color, letterSpacing, caps, align and rule. Its size defaults to 'auto' (the title slide's grown size) and its color to the text color of its ground: the deck's and the the... |
| `subtitle` | no | `ref:SubtitleStyle` | A title slide's subtitle: the fields of design.subtitle. Its size defaults to 'auto' (grown with the title) and its color to the secondary text color of its ground: the deck's and the theme's design.subtitle set neith... |


### SubtitleStyle

- Type: `object`
- Required fields: none
- Purpose: The look of a slide subtitle (design.subtitle, and a title slide's design.titleSlide.subtitle): design.title's keys without position, width and hidden. Every field is optional and resolved on its own (see design.subtitle and design.titleSlide).

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `fontSize` | no | `oneOf:enum:auto / number` | The subtitle's size in points, as a run's fontSize, or 'auto' (the default): the engine's size, the body's role size, grown with the title on a title slide. A requested size is honored: the heading box grows to hold i... |
| `fontWeight` | no | `ref:FontWeight` | The subtitle's weight (engine default 400). |
| `color` | no | `ref:ColorRef` | The subtitle's color, drawn as given (engine default: the slide's secondary text color). On a title slide the deck's and the theme's design.subtitle.color are not used: the subtitle keeps the secondary text color of t... |
| `letterSpacing` | no | `ref:LetterSpacing` | The subtitle's letter spacing in em (engine default: the engine's own, none for most text). |
| `caps` | no | `ref:TextCaps` | The subtitle's capitals (engine default 'none'). |
| `align` | no | `enum:start \| center \| end` | Horizontal alignment of the subtitle. Logical: 'start' is the edge a paragraph starts on (the left for left-to-right text, the right for right-to-left text) and 'end' the opposite edge. Default: the title's alignment... |
| `rule` | no | `ref:TitleRule` | A short bar drawn with the subtitle: 'above' or 'below' it, 'none' (removes a rule a farther level asks for), or the object form with its measures. A rule above never draws over a tag, which stands in its place. A lay... |


### TitleRule

- Type: `oneOf:enum:above | below | none / object`
- Required fields: none
- Purpose: A short bar drawn with a title or subtitle: 'above' or 'below' the text, 'none' to remove a rule a farther level asks for, or the object form. The default bar is 80 by 5 reference pixels (at a 720 px short edge), half a gap from the text, at its start edge, in the tag's color (the primary, or the text color where the primary is under 4.5:1 on the slide). Each field is resolved on its own, from the nearest level that sets it (the short forms 'above' and 'below' are { position }); 'none' switch...

_No named properties._


### BlockRule

- Type: `oneOf:enum:above | below | between / object`
- Required fields: none
- Purpose: A rule (a 1-pixel hairline by default) drawn with a block: 'above' draws it in the gap before the block, 'below' in the gap after it, centered in the space composition leaves between the block and its neighbor, as wide as the block's cell. It takes no room of its own, so it has no length (it is always the cell's width) and no gap (it is always centered in the gap that is there). With no neighbor on that side it draws half a gap from the block; when the rule below one block and the rule above...

_No named properties._


### HeaderFooterStyle

- Type: `object`
- Required fields: none
- Purpose: The look of header or footer text (design.header, design.footer): one style for every zone of that header or footer, the slide number and the date inside a zone included. Its fields are a run's keys in a run's units, as design.tag's and design.title's, and each is resolved on its own: the slide's design.footer (design.header), then the layout record's, then the deck's, then the theme's, then the engine default. A layout record and a theme set only these fields; the zones are the slide's or th...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `fontSize` | no | `number` | The size of the header or footer text in points, as a run's fontSize and with its bounds (engine default 9.75, which is 13 reference pixels). A size under the readability floor (composition.minFontSize, 12 points by d... |
| `fontWeight` | no | `ref:FontWeight` | The weight of the header or footer text (engine default 400). |
| `color` | no | `ref:ColorRef` | The color of the header or footer text, drawn as given (engine default: the slide's muted text color, textSecondary). |
| `letterSpacing` | no | `ref:LetterSpacing` | The letter spacing of the header or footer text in em (engine default none). |
| `caps` | no | `ref:TextCaps` | The capitals of the header or footer text (engine default 'none'). |


### TagStyle

- Type: `object`
- Required fields: none
- Purpose: The look of the slide tag (the eyebrow over the title). Effective value, per field: the slide's design.tag, then the layout record's design.tag, then the deck's design.tag, then the theme's design.tag, then the engine default: 16.5 points, weight 700, the primary color (the slide's text color where the primary reads under 4.5:1 on the slide), capitals with 0.08 em letterSpacing where the tag's script has case. A run of the tag that sets its own color, fontSize, fontWeight, bold, letterSpacing...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `fontSize` | no | `number` | The tag's size in points, as a run's fontSize and with its bounds (engine default 16.5, which is 22 reference pixels). A size under the readability floor (composition.minFontSize, 12 points by default) is drawn at the... |
| `fontWeight` | no | `ref:FontWeight` | The tag's weight (engine default 700). |
| `color` | no | `ref:ColorRef` | The tag's color, drawn as given (engine default: the primary, or the slide's text color where the primary reads under 4.5:1 on the slide). |
| `letterSpacing` | no | `ref:LetterSpacing` | The tag's letter spacing in em (engine default 0.08 where it is drawn in capitals, else 0). |
| `caps` | no | `ref:TextCaps` | The tag's capitals (engine default 'all' where its script has case, else as authored). 'none' draws it as authored: a sentence-case eyebrow. |
| `chip` | no | `ref:Chip` | A chip behind the tag: a filled shape around its text, as wide as the text and its inset, at the side the tag is aligned to (the tag's text moves in by the inset, so the chip's edge, not the text, lines up with the ti... |


### Caption

- Type: `oneOf:string / array<ref:TextRun> / object`
- Required fields: none
- Purpose: A caption for an image, chart, table, video, views, embed, model or diagram payload. A string or TextRun[] is the caption text placed below the media; object form adds the position and alignment.

_No named properties._


### Reference

- Type: `object`
- Required fields: `id`, `text`
- Purpose: A source that runs cite with 'cite'. Cited references are listed in the footnote area of the slides that cite them, numbered per deck in order of first use; referencesSlide() builds an ordinary list slide of them.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | `string` | Identifier runs cite. Unique within the references list. |
| `text` | yes | `oneOf:string / array<ref:TextRun>` | The reference as it is listed: a string or TextRun[] for inline rich text. |
| `link` | no | `string` | Optional link for the reference: an http(s) URL, a 'mailto:' address or a 'tel:' number. A references slide links its entry to it. |


### Comment

- Type: `object`
- Required fields: `author`, `text`
- Purpose: A review comment. 'block' or 'slide' says what it is about, never both; with neither it is about the whole deck. When the block is removed, moveComments (core) moves the comment to its slide. A target no slide or block has is the warning opf/comment-target-unknown.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | no | `string` | Optional stable identifier, unique among the comments and replies of the document. It lets an edit name the comment when others add or delete comments at the same moment: '/comments/@c1/resolved'. |
| `block` | no | `string` | The id of the block, nested group or overlay shape the comment is about. |
| `slide` | no | `string` | The id of the slide the comment is about. |
| `author` | yes | `string` | Name of the person who wrote the comment, as it is shown. |
| `email` | no | `string` | Optional email address of the author. It travels with the deck, so everyone who has the file can read it. No engine fills it in. |
| `created` | no | `string` | When the comment was written: an ISO 8601 date-time. Never read from a clock by an engine. |
| `text` | yes | `string` | The comment, as plain text. Line breaks are kept. |
| `replies` | no | `array<ref:CommentReply>` | The answers, oldest first. |
| `resolved` | no | `boolean` | Whether the comment is settled. A resolved comment stays in the file until someone deletes it. |


### CommentReply

- Type: `object`
- Required fields: `author`, `text`
- Purpose: An answer to a comment.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | no | `string` | Optional stable identifier, unique among the comments and replies of the document. It lets an edit name the reply when others add or delete comments at the same moment: '/comments/@c1/replies/@r1/text'. |
| `author` | yes | `string` | Name of the person who wrote the reply, as it is shown. |
| `email` | no | `string` | Optional email address of the author. It travels with the deck, so everyone who has the file can read it. No engine fills it in. |
| `created` | no | `string` | When the reply was written: an ISO 8601 date-time. Never read from a clock by an engine. |
| `text` | yes | `string` | The reply, as plain text. Line breaks are kept. |


### FiniteNumber

- Type: `number`
- Required fields: none
- Purpose: A finite number. JSON text such as 1e999 reads as Infinity in JavaScript and YAML has .inf and .nan; these bounds reject them.

_No named properties._


### Line

- Type: `anyOf:const:"none" / object`
- Required fields: none
- Purpose: A plain line: its color, width and dash, or 'none' for no line. Shared by table cell borders and chart reference lines. A shape's outline is a Stroke, which adds what only an outline has (gradient, caps, joins, compound lines, arrowheads, sketch). Every part is optional and falls back to the default of the place the line is used.

_No named properties._


### ChartLineStroke

- Type: `anyOf:const:"none" / object`
- Required fields: none
- Purpose: The stroke of a chart line (a reference line, error bars): its color, width and dash, or 'none' for no line. The dash takes the preset names a shape outline's Stroke.dash takes (a:prstDash); a custom dash array is not available on a chart line. Every part is optional and falls back to the default of the place the stroke is used (ChartReferenceLine.stroke, ChartErrorBars.stroke).

_No named properties._


### ChartReferenceLine

- Type: `object`
- Required fields: `value`
- Purpose: One explicit reference on the chart's numeric value axis. Labels and titles never select its value, units or placement. A reference at a category is not expressible yet; 'axis' is reserved for it. Ranges of the value axis are the chart's 'bands'.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `value` | yes | `ref:FiniteNumber` | Finite value in the associated data-axis units. With format 0%, 0.25 means 25%; 25 means 2500%. On a stacked chart it is a total of the stack; on a 100% stacked chart a share as a fraction, so 0.5 is the 50% line. Eve... |
| `axis` | no | `enum:value \| secondary` | Secondary requires a combo chart with an actual secondary line series. |
| `label` | no | `oneOf:string / object` | Optional label: nonblank plain text shown verbatim at the line's end, or { text, position } to put it at the start. Omission draws no label. |
| `span` | no | `enum:categories \| plot` | How far the line reaches on a vertical chart with two or more categories: from the middle of the first category to the middle of the last (the default), or across the whole plot. Bar charts and charts with one categor... |
| `stroke` | no | `ref:ChartLineStroke` | The line's color, width and dash, or 'none' to draw only the label. Defaults: the chart-text neutral, 4/3 reference pixels (1 point) and 'dash'. The value expands the axis bounds whether or not the line is drawn. |


### ChartBand

- Type: `object`
- Required fields: `to`
- Purpose: One range of a chart's value axis, shaded behind the data (see Chart.bands).

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `to` | yes | `ref:FiniteNumber` | The band's upper end, in the value axis's units (with format 0%, 0.8 is 80%). Bands expand automatic axis bounds to the last 'to', as reference lines do. |
| `label` | no | `string` | The band's name, such as 'Poor' or 'On target': its legend entry and its text alternative. Absent: the band has no legend entry. |
| `color` | no | `ref:SchemeColorName` | A scheme color instead of the neutral, for ranges that mean good or bad. Drawn as a tint of that color (25% of it over the chart's surface, more where that would be under 1.5:1 against a dark surface or 1.15:1 against... |


### Chart

- Type: `object`
- Required fields: `type`, `data`
- Purpose: Chart content. The chart object keeps chart-specific fields together so slides and regions do not expose loose chart fields. OPF charts are `{ type, data }` where `data` is `{ columns, rows }`: the first column holds the category labels and every further column is one series. There are no `categories`, `series`, `labels` or `datasets` keys (the Chart.js and ECharts shape); write them as columns and rows. Example: `{ "type": "column", "data": { "columns": ["Quarter", "Decks"], "rows": [["Q1",...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `type` | yes | `enum:100pct-stacked-area \| 100pct-stacked-bar \| 100pct-stacked-column \| 100pct-stacked-line \| 100pct-stacked-line-with-markers \| area \| bar \| box-and-whisker \| bubble \| bullet \| column \| combo \| doughnut \| filled-radar \| funnel \| histogram \| line \| line-with-markers \| pareto \| pictogram \| pie \| radar \| radar-with-markers \| radial-bar \| scatter \| scatter-straight-lines \| scatter-straight-lines-with-markers \| stacked-area \| stacked-bar \| stacked-column \| stacked-line \| stacked-line-with-markers \| stock \| sunburst \| treemap \| waterfall \| world` | Chart type, an engine vocabulary validated directly (no catalog lookup); each engine maps a type to its own chart model, and labels and picker groups are catalog display metadata. Category charts (column, bar, line, a... |
| `data` | yes | `oneOf:ref:ChartData / ref:DatasetRef` | Chart data. Inline data uses a tabular columns/rows shape; renderers convert rows to chart series internally. A DatasetRef ({ "dataset": "<id>" }) plots a top-level dataset instead. Data from a spreadsheet or file is... |
| `mapping` | no | `ref:ChartMapping` | Optional column mapping by name: which column is the category, which is the X column of an XY chart, which columns are plotted, in order, and the columns some types read besides their series (a bubble's size, a bullet... |
| `series` | no | `array<ref:ChartSeries>` | How single series are drawn, one entry per series that needs one: as columns or a line in a combo chart, and their line, fill, markers, forecast part and labels; a series without an entry keeps the chart type's own lo... |
| `referenceLines` | no | `array<ref:ChartReferenceLine>` | Explicit numeric references on the chart's value axis, supported on the chart types with one value axis for every series: column, bar, line, area (and their stacked and 100% stacked forms) and combo. A non-empty list... |
| `quadrants` | no | `ref:ChartQuadrants` | Two lines that divide a scatter or bubble chart into four named fields. On any other type it is ignored with a 'chart-option-adapted' warning. |
| `comparisons` | no | `array<ref:ChartComparison>` | Brackets above the chart that state how much the value changed from one category to another. For column, stacked column, line, area and stacked area charts; on any other type they are ignored with a 'chart-option-adap... |
| `bands` | no | `array<ref:ChartBand>` | Ranges of the value axis shaded behind the data, in increasing order: each band runs from the previous band's 'to' (the first from the axis minimum) to its own 'to'. Colors come from the scheme's neutrals, darkest fir... |
| `axes` | no | `ref:ChartAxes` | The axes of the chart, one entry per axis: its title, its gridlines, labels and line, and, on an axis of numbers, where it starts and ends and the step between its numbers. Absent: no titles, ends and steps chosen fro... |
| `legend` | no | `enum:none \| top \| bottom \| left \| right` | Optional legend position. 'none' hides the legend. Absent leaves it to the engines: a line chart of two to four series names its series at the line ends and a pie or one-series doughnut names its slices, with no legen... |
| `dataLabels` | no | `oneOf:enum:none \| all \| highlighted \| related / ref:ChartDataLabels` | Optional data labels. "all" shows value labels on every mark at each type's default position (the same as { marks: "all" }), "highlighted" on the highlighted marks only (the same as { marks: "highlighted" }), "related... |
| `alt` | no | `string` | Text alternative for the chart: what the data shows (the point and the key numbers), not 'a chart' or 'bar chart'. Every output carries it as the chart's accessible name. An empty string marks the chart decorative, wi... |
| `colors` | no | `array<ref:ColorRef>` | Optional series colors, by position: entry i replaces palette color i, the color of series i (the i-th plotted value column), of slice or category i on a pie, doughnut, treemap or funnel chart, of top-level branch i o... |
| `bars` | no | `ref:ChartBars` | The form of a column or bar chart's bars: how wide they are, rounded ends, and a combo's columns stacked. Absent keeps square bars of the default width. A part the type cannot draw is ignored with a 'chart-option-adap... |
| `slices` | no | `ref:ChartSlices` | The form of a pie's or doughnut's slices: the size of the hole, where the first slice starts, and slices pulled out. On any other type it is ignored with a 'chart-option-adapted' warning. |
| `pictogram` | no | `ref:ChartPictogram` | The icons of a 'pictogram' chart: which icon a row repeats, what one icon stands for, and how many a full row holds. On any other type it is ignored with a 'chart-option-adapted' warning. |
| `colorBy` | no | `enum:series \| category` | What one color stands for. 'series' (the default for every type that has series): each series takes one color, every mark of it alike. 'category': a column or bar chart of one series colors each category's bar with it... |
| `colorContrast` | no | `enum:as-written \| adjust` | What the engines do with an authored color ('colors', 'highlight.color') that has under 3:1 contrast against what the chart stands on: the card it sits in, else its block, group or region surface, else the slide backg... |
| `highlight` | no | `ref:ChartHighlight` | Optional emphasis: the series and/or categories that carry the message. The engines draw the highlighted marks in the deck's primary (accent) color and every other mark in a muted neutral derived from the theme (a lig... |
| `errorBars` | no | `array<ref:ChartErrorBars>` | Optional error bars: a line from each point of a series to an amount above and below it (or, along an XY chart's X axis, to its left and right), drawn under the series' marks. Use them for a margin of error or a range... |


### ChartBars

- Type: `object`
- Required fields: none
- Purpose: How a chart draws its bars and columns (see Chart.bars).

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `width` | no | `number` | The share of a category's space its bars fill together, 1 leaving no gap. Absent: a stacked bar fills two thirds, a lone bar five ninths, two bars side by side five sevenths. Supported on the column, bar, stacked, 100... |
| `radius` | no | `number` | Radius of the corners at the bars' value end, in reference pixels; at most half a bar's thickness is drawn. Absent or 0: square. Supported on bars that stand side by side (column, bar, and a combo's unstacked columns). |
| `arrange` | no | `enum:side-by-side \| stacked` | Combo charts only: whether the column series stand side by side or on one another. Every other type says it by its name ('column', 'stacked-column'). |


### ChartSlices

- Type: `object`
- Required fields: none
- Purpose: How a pie or doughnut chart draws its slices (see Chart.slices).

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `hole` | no | `number` | The hole of a doughnut as a share of its width, drawn to a whole percent. On a pie it is ignored with a 'chart-option-adapted' warning. |
| `startAngle` | no | `number` | Where the first slice starts, in degrees clockwise from the top, drawn to a whole degree. The slices follow clockwise in data order. |
| `pulled` | no | `array<string>` | The slices drawn a little apart from the others, by category label as text, as 'highlight.categories' names them. The chart shrinks a little to keep them in its place. A name no row has is a 'chart-highlight-unknown-n... |


### ChartQuadrants

- Type: `object`
- Required fields: none
- Purpose: The four fields of a scatter or bubble chart (see Chart.quadrants). An empty object draws the two lines in the middle of the axes.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `x` | no | `number` | Where the upright line stands on the horizontal axis, which grows to hold it. Default: the middle of the axis. |
| `y` | no | `number` | Where the level line stands on the value axis, which grows to hold it. Default: the middle of the axis. |
| `names` | no | `array<string>` | The names of the fields in reading order: top left, top right, bottom left, bottom right. Each stands in the outer corner of its field; an empty string leaves one without a name. |


### ChartComparison

- Type: `object`
- Required fields: `from`, `to`
- Purpose: The change between two categories of a chart, drawn as a bracket with a label (see Chart.comparisons).

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `from` | yes | `string` | The category the change starts at, matched exactly. |
| `to` | yes | `string` | The category it ends at, where the arrow points. |
| `series` | no | `string` | The series whose values are compared. Default: the first series, or the whole stack of a stacked chart. |
| `as` | no | `enum:percentage \| difference` | What the label states: the change in percent of the first value (+63%), or the difference in the units of the data (+20). A change from zero or from a negative value has no percentage and is stated as a difference. |
| `label` | no | `string` | Text of your own in place of the computed change. It does not follow the data. |


### ChartPictogram

- Type: `object`
- Required fields: none
- Purpose: The icons of a pictogram chart (see Chart.pictogram). A value between two whole icons draws part of the last one.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `icon` | no | `ref:IconReference` | The icon every row repeats, such as "lucide:user". Default: a filled circle. A multicolor icon cannot take the colors of the chart, so the icon must have one color; any other is drawn as filled circles. |
| `per` | no | `number` | What one icon stands for, in the units of the data: 1000 draws 4,500 as four and a half icons. Absent: 1 while no row needs more than 20 icons, else the round number that keeps the longest row within 20. A number that... |
| `total` | no | `integer` | The icons a full row holds. Each row is filled up to its value and the rest are gray, so the reader sees the share. A row whose value needs more icons makes every row longer. Absent: each row ends at its value. |


### ChartErrorBars

- Type: `object`
- Required fields: none
- Purpose: The error bars of one series: how far each bar reaches on its plus side (up, or right along an XY chart's X axis) and its minus side, and how it is drawn. At least one of 'plus' and 'minus' is given, and an absent side takes the other side's amount: { "plus": 2 } and { "minus": 2 } both draw two units either way. A one-sided bar sets the other side to 0, always explicitly: { "plus": 2, "minus": 0 }. A 0 with the other side absent draws nothing: { "plus": 0 } alone takes 0 for the minus side too.
- Conditional requirement: `plus` or `minus`

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `series` | no | `string` | The plotted series (value column, by name) the bars belong to. Default: the first plotted series. A name that is not a column is a 'chart-mapping-unknown-column' error; a column that is not plotted as a series draws n... |
| `axis` | no | `enum:value \| x` | The axis the bars run along. 'value' (the default): the value axis (up and down on a column, line or XY chart, left and right on a bar chart). 'x': on an XY chart (scatter, scatter-straight-lines, scatter-straight-lin... |
| `plus` | no | `ref:ChartErrorAmount` | How far each bar reaches on the plus side. Absent: the 'minus' amount (symmetric bars). 0 draws no plus side. A column that does not exist is a 'chart-mapping-unknown-column' error, and one that is the category or X c... |
| `minus` | no | `ref:ChartErrorAmount` | How far each bar reaches on the minus side. Absent: the 'plus' amount (symmetric bars). 0 draws no minus side. A column that does not exist is a 'chart-mapping-unknown-column' error, and one that is the category or X... |
| `endCap` | no | `boolean` | True draws a short cap across each end of a bar (the classic error bar); false draws the bare line (a lollipop's stick). Both engines draw either, so it is never adapted (no warning). |
| `stroke` | no | `ref:ChartLineStroke` | The line of the bars: its color, its width in reference pixels at a 720-pixel short edge (the unit of every chart line width) and its dash, or 'none' to draw no bars. Defaults: the color is the chart's muted gray (on... |


### ChartErrorAmount

- Type: `oneOf:number / object / object`
- Required fields: none
- Purpose: How far an error bar reaches from its point: a fixed amount in the axis' units, a percent of each point's value (10 is ten percent; of its X value for a bar along the X axis), or each row's amount from a data column. The column named in { "column": ... } is not plotted as a series (it is left out of the default series; naming it in 'mapping.series' drops it there with a 'chart-mapping-adapted' warning). A name that is not a column is a 'chart-mapping-unknown-column' error; a cell that is not...

_No named properties._


### ChartAxes

- Type: `object`
- Required fields: none
- Purpose: The axes of a chart. 'category' is the axis that carries the row labels (the horizontal axis of a column or line chart, the vertical axis of a bar chart, the X axis of an XY chart); 'value' is the other axis; 'secondary' is the second value axis of a combo chart.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `category` | no | `ref:ChartAxis` | The category (X) axis. It takes 'min' and 'max' on the XY types only (scatter, scatter-straight-lines, scatter-straight-lines-with-markers and bubble), where it is an axis of numbers. |
| `value` | no | `ref:ChartAxis` | The value (Y) axis. On a combo chart, the value axis at the start of the plot. |
| `secondary` | no | `ref:ChartAxis` | Combo charts only: the second value axis, at the end of the plot (the right; the left in a right-to-left deck). It is drawn when a line series has 'axis' "secondary"; without one, its settings are ignored with a 'char... |


### ChartAxis

- Type: `object`
- Required fields: none
- Purpose: One axis of a chart.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `title` | no | `string` | The title of the axis. Supported on the chart types that have a category/value (or X/Y) axis pair: column, bar, line, area, stock, the XY types, and the histogram, pareto, waterfall and box-and-whisker constructs; the... |
| `min` | no | `number` | The number the axis starts at, in the data's own unit (0.2 for 20%). Absent: chosen from the data. For the value axes of column, bar, line, area (and their stacked forms), stock, bullet, combo and XY charts, and the c... |
| `max` | no | `number` | The number the axis ends at, for the same axes and in the same unit as 'min'. Absent: chosen from the data. A 'max' below the highest plotted value is not used, and neither end is when 'min' is not the smaller; each i... |
| `scale` | no | `enum:linear \| log` | How the numbers of the axis count. "log" counts in powers of ten (1, 10, 100), so equal steps show equal growth and small values stay visible beside large ones. For the value axis of column, bar and line charts (not s... |
| `gridlines` | no | `anyOf:enum:none \| solid \| dot \| dash \| longDash \| dashDot \| longDashDot \| longDashDotDot \| sysDot \| sysDash \| sysDashDot \| sysDashDotDot / ref:ChartLineStroke` | The lines across the plot at the axis's numbers (between its categories on a category axis). "none" draws none; a dash name such as "dot" is { "dash": "dot" }. Default: thin solid lines on the value axis, none on the... |
| `labels` | no | `anyOf:const:"none" / object` | The numbers or names along the axis. "none" leaves them out and gives their room to the plot. Default: the chart text size and its quiet text color. |
| `step` | no | `number` | The distance between two numbers on the axis, in the data's own unit; on a 100% stacked chart in percent. The axis then starts and ends on such a number, unless 'min' or 'max' fixes that end; the numbers count from th... |
| `line` | no | `ref:ChartLineStroke` | The line of the axis itself, or 'none'. Default: a thin line, 4/3 reference pixels (1 point). |


### ChartSeries

- Type: `object`
- Required fields: `name`
- Purpose: How one series of a chart is drawn.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `name` | yes | `string` | The series: the name of its data column, matched exactly. |
| `draw` | no | `enum:column \| line` | Combo charts only (type 'combo'): whether the series is drawn as clustered columns or as a line with markers. Absent on every series: the last plotted series is the line (the last one that is not 'column') and the oth... |
| `axis` | no | `enum:value \| secondary` | Combo charts only: the value axis a line series is plotted against. 'secondary' is a second axis at the end of the plot (the right; the left in a right-to-left deck) with its own scale; its tick labels use the number... |
| `stroke` | no | `ref:ChartLineStroke` | The line of a line series, or the outline of its bars, area or bubbles. A color here is the color of a line series in the legend too. Default on a line: the series color, 8/3 reference pixels (2 points), solid; defaul... |
| `forecastFrom` | no | `string` | The category from which on the values are a forecast. A line is dashed from the point before it, and a column or bar from there on is drawn as an outline. For line and bar series over categories. |
| `curve` | no | `enum:straight \| smooth` | How a line series, or the line of a scatter series, joins its points. A smooth curve can rise or fall past the values between two points. |
| `trendline` | no | `anyOf:enum:linear \| exponential \| logarithmic \| polynomial \| power \| moving-average / object` | A line fitted to the series' values, which shows where they are heading: the name of its type, which is { "type": }, or an object. For series of column, bar, line, area, combo, scatter and bubble charts, not of stacke... |
| `marker` | no | `anyOf:enum:none \| circle \| square \| diamond / object` | The mark at each point of a line or scatter series: a shape name, which is { "shape": }, or an object. Default: what the chart type draws. |
| `fill` | no | `anyOf:const:"none" / ref:ColorRef` | The color of the series' bars, area, bubbles or points, over the chart's 'colors'; "none" leaves bars, an area or bubbles as outlines. A line takes its color from 'stroke'. |
| `opacity` | no | `number` | How solid the series is drawn, from 0 (invisible) to 1. |
| `dataLabels` | no | `object` | The look of this series' data labels, over the chart's own 'dataLabels'. In a chart that states no data labels, or 'none', it labels this series alone. |


### ChartHighlight

- Type: `object`
- Required fields: none
- Purpose: Which series and categories a chart emphasizes, and optionally in which colors. Present, it is the only source of emphasis: engines then derive none from the slide's texts. Empty lists (for example { "categories": [] }) highlight nothing, which switches derived emphasis off as table.highlight { "rows": [] } does. Names are matched exactly: series by data column name (after any 'fields' selection; a series is a plotted value column), categories by row label (the first column, or mapping.catego...
- Conditional requirement: `series` or `categories`

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `series` | no | `array<string>` | Series (value columns) to highlight: all marks of each named series. A name that is not a column is a 'chart-highlight-unknown-name' error; a column that is not plotted as a series (the category or X column, or one ma... |
| `categories` | no | `array<string>` | Categories (row labels) to highlight: the marks of each named category (a column or bar of every series, a line's points, an XY chart's point or bubble, a pie or doughnut slice, and on a sunburst a segment at any ring... |
| `color` | no | `ref:ColorRef` | The color of the highlighted marks, drawn as written (see the chart's 'colorContrast'), alpha included. Absent, or a value that cannot be resolved (opf/chart-color-unresolved): the color scheme's 'highlight' named col... |
| `mutedColor` | no | `ref:ColorRef` | The color of every mark that is not highlighted, drawn as written, alpha included; under 1.6:1 against what the chart stands on, the validator reports it as info (opf/chart-color-contrast). Absent, or a value that can... |
| `related` | no | `array<string>` | Series and categories that belong with the highlight, the second tier of the story (the peers of the highlighted mark): their marks take the related color, between the highlight color and the muted color. A name is a... |
| `relatedColor` | no | `ref:ColorRef` | The color of the marks 'related' names, drawn as written, alpha included. Absent, or a value that cannot be resolved (opf/chart-color-unresolved): the color scheme's own 'related' named color when it sets one, else th... |


### ChartDataLabels

- Type: `object`
- Required fields: none
- Purpose: Data label settings. A label shows the selected content parts in the fixed order category, value, percent, joined by the separator.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `content` | no | `oneOf:enum:value \| percent \| category / array<enum:value \| percent \| category>` | Which parts a label shows. Defaults to ['value']. 'percent' is the share of the total and exists only on pie and doughnut charts. 'category' is the row's category: its name on most types; the X value on a plain scatte... |
| `position` | no | `enum:auto \| center \| inside-end \| inside-base \| outside-end \| above \| below \| left \| right` | Where a label sits relative to its mark. 'auto' (the default) is the type's default: outside-end for clustered columns and bars (inside-base when the chart has 'errorBars', so the bars do not cross the labels), pie sl... |
| `separator` | no | `string` | Text between the parts of a label that shows more than one. Defaults to ', '. |
| `fontSize` | no | `number` | Size of the labels in points. Absent: the chart text size, which follows the chart's size. On the types drawn by PowerPoint's newer chart engine (histogram, pareto, waterfall, funnel, treemap, sunburst, box-and-whiske... |
| `color` | no | `ref:ColorRef` | Text color of the labels, drawn as written. Absent: the engines choose the color that reads on what each label stands on. |
| `chip` | no | `ref:ColorRef` | Color of a rounded box behind each label. Absent: no box. Without a 'color' the text takes the color that reads on the box. |
| `marks` | no | `oneOf:enum:all \| highlighted \| related / object` | Which marks carry a label: a tier of the chart's 'highlight', or the tier plus marks named here. A label never changes a mark's color: 'highlight' says what the story is about, 'marks' says which numbers the reader ne... |


### Table

- Type: `object`
- Required fields: none
- Purpose: Table content, inline or dataset-backed. An inline table has 'rows' (required) and optional 'columns'. A dataset-backed table has 'data' ({ "dataset", "fields" }) and no 'rows' or 'columns': it takes its headers, rows and column formats from the dataset (per-cell styles need an inline table).
- Conditional requirement: `data`, or otherwise `rows`

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `columns` | no | `array<oneOf:string / array<ref:TextRun> / ref:StyledTableCell / ref:DataColumn / null>` | Optional column labels. Labels may be strings, rich runs, styled cell objects or DataColumn objects ({ "name", "format" }). A header's 'format' (DataColumn or StyledTableCell) is the column's number format; a body cel... |
| `rows` | no | `array<ref:TableRow>` | Two-dimensional table row data; each row aligns by index with columns when columns are supplied. A row is an array of cells, or an object { "id", "cells" } when it needs an id; both forms may mix in one table. `tableR... |
| `data` | no | `ref:DatasetRef` | The top-level dataset that supplies this table's headers, rows and column formats, and optionally the columns to show ('fields', by name and in order). Excludes 'rows' and 'columns'. An unknown id is a 'dataset-unknow... |
| `alt` | no | `string` | Text alternative for the table: what it shows (the point and the key numbers), not 'a table'. Every output carries it as the table's accessible name; the cells stay readable. An empty string hides a purely decorative... |
| `rowHeight` | no | `number` | Height of every row in reference pixels. A row whose text needs more is taller. |
| `columnWidth` | no | `oneOf:number / array<oneOf:number / null>` | Column width in reference pixels: one number for every column, or one entry per column (null: sized from content). When every column has a width the table is as wide as their total. |
| `style` | no | `ref:TableStyle` | How this table is drawn: 'lines', 'banded', 'grid', 'plain', or an object with header and body colors. Each field it leaves out comes from design.table (slide, layout record, deck, theme), then from 'lines'. |
| `gap` | no | `number` | Room between the cells in reference pixels: each cell becomes a tile, no lines are drawn, body cells without a fill take a light one, and an empty first header cell stays blank. Columns after the first center their te... |
| `highlight` | no | `object` | Optional emphasis: the body rows, the columns or both that carry the message. A row is named by its first-column (key) text exactly as 'chart.highlight' names categories, as text; a key shared by several rows highligh... |
| `colorScale` | no | `ref:TableColorScale` | Shades the number cells of the named columns by value, between scheme colors. Engines compute each cell's fill; the text color follows it for contrast. |


### TableColorScale

- Type: `object`
- Required fields: `columns`
- Purpose: A color scale over the number cells of one or more columns. One scale is shared by all named columns, so equal numbers get equal colors. Only cells whose value is a finite number are shaded; a cell with its own style.fill keeps it. Two colors make a sequential scale: the lowest value is the first color, the highest the second. Three colors make a diverging scale: 'center' is drawn in the middle color, lower values towards the first and higher values towards the last. A diverging scale with no...
- Conditional requirement: `colors` when `center` is present

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `columns` | yes | `array<string>` | The columns to shade, by header text (an inline table) or by dataset column name after 'fields' (a dataset-backed table). A name no column has is a 'table-color-scale-unknown-column' error. |
| `colors` | no | `array<ref:SchemeColorName>` | The colors of the scale, low to high, as scheme color names. Two colors make a sequential scale (the lowest value in the first, the highest in the second); three make a diverging scale (the middle color is drawn at 'c... |
| `center` | no | `number` | The value drawn in the middle color. Only with three 'colors' (a 'center' with two colors, or with no 'colors', is a schema error). Absent: 0 when the values span both signs, else the middle of the range. With no 'min... |
| `min` | no | `number` | The value drawn in the first color; lower values draw in it too. Absent: the lowest number in the named columns (a diverging scale with neither 'min' nor 'max' is symmetric around 'center': it runs from center minus d... |
| `max` | no | `number` | The value drawn in the last color; higher values draw in it too. Absent: the highest number in the named columns (see 'min' for a diverging scale). |


### SchemeColorName

- Type: `anyOf:ref:SlotOrRoleName / ref:NamedColorName`
- Required fields: none
- Purpose: A color of the effective color scheme, by slot or role (SlotOrRoleName, without the two hyperlink slots) or named color (NamedColorName), resolved as ColorRef resolves the same names. No hex and no variable: what names it follows the deck's colors.

_No named properties._


### ChartData

- Type: `object`
- Required fields: `columns`, `rows`
- Purpose: Inline tabular data driving a chart, written as `{ "columns": ["Quarter", "Decks"], "rows": [["Q1", 3], ["Q2", 8]] }`: one column of labels plus one column per series, not separate `categories` and `series` lists. The first column usually supplies category/x-axis labels; subsequent columns are plotted measures unless 'chart.mapping' or a chart type maps them differently. Value cells are numbers; a string is read only in strict decimal syntax ('12', '-3.5', '1e6'), and anything else ('12%', '$...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `columns` | yes | `array<oneOf:string / ref:DatasetColumn>` | Ordered column labels for the chart data table. A label is a string or a DatasetColumn ({ "name", "format", "type", "role", "unit" }) whose number format the data labels, value axis and exported workbook use, and whic... |
| `rows` | yes | `array<array<ref:ChartDataCell>>` | Tabular chart rows. Each row aligns by index with columns. |
| `datasource` | no | `ref:DataSourceChoice` |  |
| `query` | no | `ref:DataQuery` |  |
| `retrieved` | no | `ref:DataRetrieved` |  |
| `version` | no | `ref:DataVersion` |  |
| `sha256` | no | `ref:DataSha256` |  |
| `generator` | no | `ref:DataGenerator` |  |


### DataColumn

- Type: `object`
- Required fields: `name`
- Purpose: A named data column with an optional number format. Anywhere a chart or dataset column is a string it may be a DataColumn; the string form is { "name": value } with no format. A table column header may also be a DataColumn.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `name` | yes | `string` | Column label, used as the series name, the table header and the name 'fields' and 'chart.mapping' address. |
| `format` | no | `ref:NumberFormat` | Number format of the column's number values (data labels, value axis, table cells, exported workbook). Absent: the General form. |


### DatasetColumn

- Type: `object`
- Required fields: `name`
- Purpose: A named data column: a dataset column or an inline chart data column. Adds to DataColumn what its cells hold (type), what it is for (role) and a unit label. The string form is { "name": value } with nothing declared. A table column header keeps DataColumn.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `name` | yes | `string` | Column label, used as the series name, the table header and the name 'fields', 'chart.mapping' and data links address. |
| `format` | no | `ref:NumberFormat` | Number format of the column's number values (data labels, value axis, table cells, exported workbook). Absent: the General form. |
| `type` | no | `enum:text \| number \| date \| boolean` | What the column's cells hold. text: strings. number: finite numbers (a string such as "12" is not one). date: time labels (a year, a period, a month, a week or a date, as the time-order rule reads them, and an ISO 860... |
| `role` | no | `enum:dimension \| measure` | What the column is for. dimension: it labels or groups rows (a region, a product, a month). measure: its values are measured and can be aggregated (revenue, count, rate). Time is type 'date' with role 'dimension'. Abs... |
| `unit` | no | `string` | The unit of the column's values, as a label for tools: 'USD', 'ms', 'people'. Engines never print it; 'format' alone decides how a number is drawn. |


### DataSourceId

- Type: `string`
- Required fields: none
- Purpose: Id of an entry in the top-level datasources map (the datasets id pattern). A string 'datasource' is only ever such an id; a file or a URL is written as an inline data source object, { "src": "./revenue.csv" }.

_No named properties._


### DataSource

- Type: `object`
- Required fields: none
- Purpose: A place data comes from: what it is and on what terms, not what was taken from it or when (that is the dataset's). Engines never read, fetch or refresh it; they keep it through editing, export and re-import. It never holds credentials: no password, token or key in 'src' or anywhere else (opf/datasource-credentials warns about a user and password in 'src' and a key or token in its query string); a host keeps secrets in its own store and names the connection in 'kind' or 'extensions'.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `title` | no | `string` | Human name of the data source, shown by editors. |
| `description` | no | `string` | Free-form note about the data source. |
| `kind` | no | `string` | The kind of data source, in the host's or the author's words: a name a tool recognizes, such as 'csv', 'xlsx', 'postgres', 'bigquery' or 'rest'. Engines do not interpret it. It also says what language a dataset's 'que... |
| `src` | no | `string` | Where the data is: an 'asset:<id>' reference, a URL, or a relative or local path. A URL carries no credentials. |
| `license` | no | `string` | The terms the data is under: an SPDX license identifier or a short statement. It travels with the data. |
| `refreshEvery` | no | `string` | How often the data is meant to be taken again, as an ISO 8601 duration. No engine acts on it. A validator given a date warns when a dataset's 'retrieved' is older than this (opf/dataset-stale). |
| `extensions` | no | `object` | Custom data passthrough, for example the connection settings a host owns; ignored by the engine but preserved across read/write round-trips. Never credentials. |


### DataSources

- Type: `object`
- Required fields: none
- Purpose: Data sources keyed by id (the datasets id pattern). A dataset or inline chart data names one with 'datasource': "<id>".

_No named properties._


### DataSourceChoice

- Type: `oneOf:ref:DataSourceId / ref:DataSource`
- Required fields: none
- Purpose: Where the data came from: the id of an entry in the top-level datasources map (a string, always an id), or a data source written inline, { "src": "./revenue.csv" }. An unknown id is a 'datasource-unknown' error. Engines never read, fetch or refresh it.

_No named properties._


### DataQuery

- Type: `string`
- Required fields: none
- Purpose: What was taken from the data source, in the data source's own language: a spreadsheet range with its sheet ('FY26!A1:C13'; a sheet name with a space is quoted as spreadsheets do, "'Q3 plan'!A1:B9"), a SQL statement, a path into a document. Engines never run or parse it.

_No named properties._


### DataRetrieved

- Type: `anyOf:string / string`
- Required fields: none
- Purpose: When the data was taken from its source: an ISO 8601 date or date-time. Never read from a clock by an engine.

_No named properties._


### DataVersion

- Type: `string`
- Required fields: none
- Purpose: A free string the source system gives the snapshot that was taken: a revision, an etag, a commit.

_No named properties._


### DataSha256

- Type: `string`
- Required fields: none
- Purpose: The SHA-256 of the source file's bytes as retrieved, as 64 lowercase hexadecimal digits. It answers 'has the file changed since'. Engines never compute or check it.

_No named properties._


### DataGenerator

- Type: `object`
- Required fields: `type`, `name`
- Purpose: Who produced the data: a person or a model, and which. A reviewer of a generated deck can see that a table came from a model, and from which one.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `type` | yes | `enum:human \| model` | 'human' for a person, 'model' for a language model or another generating program. |
| `name` | yes | `string` | The person, model or tool, as its owner names it. |


### DatasetId

- Type: `string`
- Required fields: none
- Purpose: Id of an entry in the top-level datasets map (the assets id pattern).

_No named properties._


### DatasetFields

- Type: `array<string>`
- Required fields: none
- Purpose: Dataset column names to use, in order, each at most once. Selects and orders the dataset's columns; an unknown name is a 'dataset-field-unknown' error.

_No named properties._


### Datasets

- Type: `object`
- Required fields: none
- Purpose: Shared data tables keyed by id (the assets id pattern). Charts reference one with 'chart.data': { "dataset": "<id>" } and tables with 'table': { "dataset": "<id>" }.

_No named properties._


### Dataset

- Type: `object`
- Required fields: `columns`, `rows`
- Purpose: One shared data table: named columns (strings or DatasetColumn objects with a number format, a type, a role and a unit) and rows of scalar cells. Column names are unique ('data-column-duplicate' error). Rich text and styling belong in an inline table.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `title` | no | `string` | Human name of the dataset, shown by editors. |
| `description` | no | `string` | What the dataset holds. |
| `columns` | yes | `array<oneOf:string / ref:DatasetColumn>` | Ordered, uniquely named columns. A column may declare what its cells hold (type), what it is for (role) and a unit label; a string column declares nothing. |
| `rows` | yes | `array<array<ref:ChartDataCell>>` | Rows of scalar cells (string, number, boolean, null); each row aligns by index with columns. |
| `datasource` | no | `ref:DataSourceChoice` |  |
| `query` | no | `ref:DataQuery` |  |
| `retrieved` | no | `ref:DataRetrieved` |  |
| `version` | no | `ref:DataVersion` |  |
| `sha256` | no | `ref:DataSha256` |  |
| `generator` | no | `ref:DataGenerator` |  |


### DatasetRef

- Type: `object`
- Required fields: `dataset`
- Purpose: A chart's or table's data taken from a top-level dataset. Engines inline it before drawing; 'chart.mapping' and 'table.colorScale' name columns after the 'fields' selection.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `dataset` | yes | `ref:DatasetId` | Id of the dataset. An unknown id is a 'dataset-unknown' error. |
| `fields` | no | `ref:DatasetFields` | The dataset columns to use, by name and in order. Absent uses every column. |


### DataCondition

- Type: `object`
- Required fields: `field`, `op`, `value`
- Purpose: One condition on a row: the row's cell in 'field' compared with 'value'. Nothing is parsed or evaluated. '=' and '!=' compare the same JSON value (null equals only null, 1 does not equal "1"); '<', '<=', '>' and '>=' compare two numbers as numbers, or two strings by the time order of a 'date' column ("2026-03" before "2026-11", "Q1 2026" before "Q3 2026") and else by code point, and any other pair does not meet the condition; 'in' is equal to one of the listed values.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `field` | yes | `string` | A column name of the linked dataset. An unknown name is a 'dataset-field-unknown' error. |
| `op` | yes | `enum:= \| != \| < \| <= \| > \| >= \| in` | How the row's cell is compared with 'value'. |
| `value` | yes | `oneOf:ref:ChartDataCell / array<ref:ChartDataCell>` | The value to compare with. For 'in', a list of values. |


### DataFilter

- Type: `array<ref:DataCondition>`
- Required fields: none
- Purpose: Conditions a row must all meet (AND). No OR and no expressions: a host that needs more writes a column that holds it.

_No named properties._


### DataLink

- Type: `object`
- Required fields: `dataset`, `field`, `aggregate`
- Purpose: A number computed from a dataset of this deck: 'aggregate' over the cells of 'field' in the rows that meet 'filter'. Engines compute it from the embedded rows and never fetch. The shape every content that can be linked to data shares; MetricData is this shape plus a change.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `dataset` | yes | `ref:DatasetId` | Id of the dataset. An unknown id is a 'dataset-unknown' error. |
| `field` | yes | `string` | The column whose cells are aggregated. An unknown name is a 'dataset-field-unknown' error. |
| `aggregate` | yes | `enum:sum \| mean \| min \| max \| count \| first \| last` | How the cells are combined: 'count' is the number of rows kept (cells included whatever they hold); 'sum' and 'mean' read numbers (in a column with no declared type also strings in strict decimal syntax); 'min' and 'm... |
| `filter` | no | `ref:DataFilter` | Only the rows that meet every condition are used. Absent: every row. |


### MetricGauge

- Type: `object`
- Required fields: `max`
- Purpose: A metric's gauge (see Metric.gauge): the range its value is drawn against and how it is drawn ('style'), with optional bands and a target.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `style` | no | `enum:arc \| ring \| bar \| icons` | How the gauge is drawn. 'arc': a half circle with the value in its bowl. 'ring': a full circle filled clockwise from the top, the value in its middle. 'bar': a straight bar filled from the start, under the value. 'ico... |
| `icon` | no | `ref:IconReference` | The icon the 'icons' style repeats, such as "lucide:user". Default: a filled circle. The other styles draw no icon. A multicolor icon cannot be drawn gray, so the icon must have one color; any other is drawn as filled... |
| `min` | no | `ref:FiniteNumber` | The value at the gauge's start: the left end of an arc, the top of a ring, the start of a bar. |
| `max` | yes | `ref:FiniteNumber` | The value at the gauge's end: the right end of an arc, a full turn of a ring, the end of a bar. Must be greater than 'min' ('metric-gauge-range' warning otherwise, and no gauge is drawn). |
| `bands` | no | `array<ref:ChartBand>` | Ranges of the gauge shaded along it, as a chart's bands: each from the previous 'to' (the first from 'min') to its own 'to'. A band without a color is a neutral; a band with one is a light tint of it, and the value ta... |
| `target` | no | `ref:FiniteNumber` | A value marked by a tick across the gauge (the 'icons' style draws none). A target outside 'min' to 'max' is not drawn ('metric-gauge-range' warning). |


### MetricData

- Type: `object`
- Required fields: `dataset`, `field`, `aggregate`
- Purpose: A DataLink for a metric, with an optional change. The DataLink properties, repeated because both definitions are closed, plus 'delta'.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `dataset` | yes | `ref:DatasetId` | Id of the dataset. An unknown id is a 'dataset-unknown' error. |
| `field` | yes | `string` | The column whose cells are aggregated. An unknown name is a 'dataset-field-unknown' error. |
| `aggregate` | yes | `enum:sum \| mean \| min \| max \| count \| first \| last` | How the cells are combined; see DataLink. |
| `filter` | no | `ref:DataFilter` | Only the rows that meet every condition are used. Absent: every row. |
| `delta` | no | `ref:MetricDelta` | How the metric's change is computed. Absent: no change is computed, and a typed 'delta' on the metric is drawn as written. |


### MetricDelta

- Type: `oneOf:schema / schema`
- Required fields: none
- Purpose: How a metric's change is computed: against the previous row ('compare': "previous", the same aggregate without the last kept row), against a baseline ('compare': { filter }, the same aggregate over the rows that meet this filter instead of the metric's own), against a fixed number ('compare': { value }), or read from a column that already holds it ('field'). Exactly one of 'compare' and 'field'. 'previous' compares row sets, not periods: with several rows per period, filter to one series firs...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `compare` | no | `oneOf:const:"previous" / object / object` | What the value is compared with. |
| `field` | no | `string` | A column that holds the change. The change is the metric's aggregate over the same rows of this column. An unknown name is a 'dataset-field-unknown' error. |
| `as` | no | `enum:difference \| percent` | With 'compare': the change as a difference (value minus base) or as a ratio ((value minus base) over the absolute base; 0.12 is 12%). With 'field': what the column holds, which only picks the default format. |
| `format` | no | `ref:NumberFormat` | How the change is drawn, usually with sign sections ('+0.0;-0.0;0', '+0%;-0%;0%'). Absent: the value column's format with sign sections built from it ('+#,##0.##;-#,##0.##;0' without one), and '+0%;-0%;0%' for a perce... |


### ChartMapping

- Type: `object`
- Required fields: none
- Purpose: Column mapping by name (after any 'fields' selection). Mapping selects and orders the plotted columns and names the columns a type reads besides them ('size', 'target', 'offset', 'levels'); each key states its default. A chart type that plots one series (treemap, funnel, waterfall and the like) still plots the first and names the others in a 'chart-series-dropped' warning, and a pie or doughnut of several series draws nested rings. An unknown name is a 'chart-mapping-unknown-column' error; a...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `category` | no | `string` | The label (category) column. Default: the first column. |
| `x` | no | `string` | The X column of an XY chart (scatter, scatter-straight-lines, scatter-straight-lines-with-markers, bubble). Default: the second column (the first, when the category is the second column), and only when there are three... |
| `series` | no | `array<string>` | The plotted columns, in order. Default: every column that is not the category or the X column, nor a column another key takes: a bullet's target, a bubble's size (see 'size': its default applies only when 'series' is... |
| `target` | no | `string` | Bullet charts: the column that holds each category's target, drawn as a tick across the bar. An unknown name is a 'chart-mapping-unknown-column' error. On other chart types it is ignored with a 'chart-mapping-adapted'... |
| `size` | no | `string` | Bubble charts: the column that holds each point's size, drawn as the bubble's area; it is never plotted as a series. Default: the last column, when the data has four or more columns and neither 'size' nor 'series' is... |
| `offset` | no | `string` | Stacked area, stacked column and stacked bar charts: the column that lifts the stack. It is the first layer of the stack and is drawn invisible (no fill, no line, no label, no legend entry, no highlight, and it takes... |
| `levels` | no | `array<string>` | Sunburst charts only (a treemap has no levels): the hierarchy columns below the category column, in order from the inner rings outwards. The category column is the innermost ring and each level one ring further out; a... |


### ChartDataCell

- Type: `oneOf:string / number / boolean / null`
- Required fields: none
- Purpose: A cell in inline chart data.

_No named properties._


### TableRow

- Type: `oneOf:array<ref:TableCell> / object`
- Required fields: none
- Purpose: One body row of an inline table: an array of cells, or an object that adds an optional id. Position (the cell's index in 'cells' or in the array) is its column either way.

_No named properties._


### TableCell

- Type: `oneOf:ref:TableCellValue / ref:StyledTableCell`
- Required fields: none
- Purpose: A scalar, rich-run array, or styled/spanning cell object. Existing scalar and rich forms remain valid.

_No named properties._


### TableCellValue

- Type: `oneOf:string / number / boolean / null / array<ref:TextRun>`
- Required fields: none
- Purpose: A scalar table value or canonical rich text runs, without cell decoration or geometry.

_No named properties._


### StyledTableCell

- Type: `object`
- Required fields: none
- Purpose: A cell with an icon, several paragraphs, an explicit visual style or merged geometry. It holds a 'value', an 'icon' (with or without a 'value') or 'paragraphs'. Its position remains its array column index; use null placeholders for every covered grid position.
- Conditional requirement: `alt` when `icon` is present
- Conditional requirement: `value` or `icon` or `paragraphs`

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `value` | no | `ref:TableCellValue` | Editable cell content; styling and spans do not change its scalar type or rich runs. |
| `icon` | no | `ref:TableCellIcon` | An icon in the cell: alone, or before the text of 'value'. |
| `alt` | no | `string` | What the icon says, in a word or two: 'Yes', 'No', 'Included'. Required when the cell has no 'value', because the icon is then all the cell says. Text formats show it in the icon's place, and it is the icon's alternat... |
| `paragraphs` | no | `array<ref:TextRun>` | Several lines, each with its own look, instead of 'value': every entry is a paragraph of its own, a string or a run object with 'fontSize' in points, 'align', 'color' and the other run keys. In a header cell the first... |
| `style` | no | `ref:TableCellStyle` |  |
| `colSpan` | no | `integer` | Number of grid columns covered, starting at this cell. Covered positions must contain null. Default 1. |
| `rowSpan` | no | `integer` | Number of grid rows covered, starting at this cell. Covered positions must contain null. Header cells cannot span into body rows. Default 1. |
| `format` | no | `ref:NumberFormat` | Number format. On a body cell it formats that cell's number value (and wins over the column's format); on a header cell (in 'columns') it is the column's format, the same as a DataColumn header. Strings, booleans, nul... |


### TableCellIcon

- Type: `anyOf:ref:IconReference / object`
- Required fields: none
- Purpose: The icon of a table cell: an IconReference, or { name, color, size }. It has no chip. 'color' is the glyph's color; default: the primary color where it reads on the cell, except that an icon named minus, dash, x, cross or close is drawn in a gray of the text color, so a column of checks and dashes reads at a glance. A multicolor icon keeps its own colors. 'size' is its height in reference pixels; default: a little larger than the table's text.
- Conditional requirement: `name`

_No named properties._


### TableStyle

- Type: `anyOf:ref:TableStylePreset / object`
- Required fields: none
- Purpose: How a table is drawn: one of four looks, or an object that starts from a look and sets its own header and body colors. The string is short for the object with 'preset': "banded" is { "preset": "banded" }.

_No named properties._


### TableStylePreset

- Type: `enum:lines | banded | grid | plain`
- Required fields: none
- Purpose: A named table look. 'lines': a soft gray header and a thin line under every row. 'banded': a header in the primary color, every other row shaded from the first, no lines. 'grid': a soft gray header and a thin line around every cell. 'plain': no fills, one darker line under the header.

_No named properties._


### TableSectionStyle

- Type: `object`
- Required fields: none
- Purpose: The colors of a table's header or body cells. A cell's own 'style' wins.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `fill` | no | `anyOf:ref:ColorRef / const:"none"` | Cell background, or 'none' for no fill. |
| `color` | no | `ref:ColorRef` | Text color. Default: the color that reads on the fill. |


### TableCellStyle

- Type: `object`
- Required fields: none
- Purpose: Cell appearance. Sizes use reference pixels at a 720-pixel canvas short edge and scale with the slide.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `fill` | no | `ref:ColorRef` | Cell background: a hex color, a color-scheme slot or role name, or a 'var:<id>' variable reference. Eight-digit hex colors include alpha; #00000000 is transparent. |
| `color` | no | `ref:ColorRef` | Default text color, overridden by individual rich run colors. Accepts a hex color, a color-scheme slot or role name, or a 'var:<id>' variable reference. |
| `bold` | no | `boolean` | Bold cell text. A header cell is bold by default; false makes it regular. Runs that set their own bold keep it, and a bold number cell still uses the cell's or column's number format. |
| `align` | no | `enum:start \| center \| end` | Horizontal text alignment inside the cell. Logical: 'start' is the edge a paragraph starts on (the left for left-to-right text, the right for right-to-left text) and 'end' is the opposite edge. |
| `verticalAlign` | no | `enum:top \| middle \| bottom` | Where the text sits up and down in the padded cell box: top, middle or bottom (a:tcPr anchor t, ctr, b). Default 'middle'. The cell's align lines up its lines side to side. |
| `padding` | no | `ref:Padding` | Text insets in reference pixels. Defaults: top 8, bottom 4, start and end 10. |
| `borders` | no | `object` | Independent cell edges, with logical sides that mirror in a right-to-left deck. An omitted edge keeps the table's default rule: a line under every row (and over the first row), none between columns. Width 0 removes an... |


### CompositionPadding

- Type: `object`
- Required fields: none
- Purpose: One inset per side, as a fraction of the container short edge (Padding, on a surface, a shape and a table cell, is reference pixels). The sides are logical: start and end follow the deck's direction, as a layout's regions and columns do. A side left out keeps the inset it would have without this key: the layout record's, else the default (0.08 on a slide, 0 in a group). In a group the sides inset its blocks. A side at 0 is a choice: the blocks run to that edge, and opf/tight-spacing does not...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `top` | no | `number` | The inset above. On a slide it places the headings, and half of it sets where the header band sits. |
| `bottom` | no | `number` | The inset below. On a slide it ends the body, and half of it sets where the footer band sits. |
| `start` | no | `number` | The inset on the side the deck starts on: the left in a left-to-right deck, the right in a right-to-left one. On a slide it bounds the headings, the body and the header and footer zones. |
| `end` | no | `number` | The inset on the side the deck ends on: the right in a left-to-right deck, the left in a right-to-left one. |


### TableCellBorder

- Type: `ref:Line`
- Required fields: none
- Purpose: One explicit cell border: a Line, or 'none' to remove this edge. Defaults: the table's rule color (the scheme's border neutral), 1 reference pixel and 'solid'.

_No named properties._


### Catalogs

- Type: `object`
- Required fields: none
- Purpose: The catalog records a document embeds, grouped by the catalog they came from. Each property is a group; inside a group, records are keyed by kind and then by id. - 'default': the catalog bare ids come from. It needs a 'source' when it holds records. Omitted: bare ids fall back to the host's default catalog. false: no catalog fallback, so every bare id must be embedded (under 'custom' or 'default'). - 'custom': the records the document defines itself. It has no source. - any other name ('acme'...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `default` | no | `oneOf:allOf:ref:CatalogGroup + schema / const:"none"` | The catalog bare ids come from: its source and the records of it this document embeds. "none" turns off the catalog fallback for bare ids. |
| `custom` | no | `allOf:ref:CatalogGroup + schema` | Records the document defines itself, referenced by bare id. Checked first for every bare id. Forking a catalog record copies it here under a new id, so the change of ownership is visible. |


### CatalogGroup

- Type: `object`
- Required fields: none
- Purpose: One catalog group: the catalog's source and the records of it the document embeds, by kind and then by id.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `source` | no | `ref:CatalogSource` |  |
| `layouts` | no | `ref:CatalogRecords` | Layout records keyed by id, each with the fields of https://openpresentation.org/schema/opf-layout/v1. Referenced from Slide.layout. |
| `themes` | no | `ref:CatalogRecords` | Theme records keyed by id, each with the fields of https://openpresentation.org/schema/opf-theme/v1. Referenced from design.theme. |
| `colorSchemes` | no | `ref:CatalogRecords` | Color-scheme records keyed by id, each with the fields of https://openpresentation.org/schema/opf-color-scheme/v1. Referenced from design.colorScheme and a theme's colorScheme. |
| `fontSchemes` | no | `ref:CatalogRecords` | Font-scheme records keyed by id, each with the fields of https://openpresentation.org/schema/opf-font-scheme/v1. Referenced from design.fontScheme, a theme's fontScheme and a language's font schemes. |
| `narratives` | no | `ref:CatalogRecords` | Narrative records keyed by id, each with the fields of https://openpresentation.org/schema/opf-narrative/v1. Referenced from narrative. |
| `audiences` | no | `ref:CatalogRecords` | Audience records keyed by id, each with the fields of https://openpresentation.org/schema/opf-audience/v1. Referenced from audience. |
| `purposes` | no | `ref:CatalogRecords` | Purpose records keyed by id, each with the fields of https://openpresentation.org/schema/opf-purpose/v1. Referenced from purpose. |
| `tones` | no | `ref:CatalogRecords` | Tone records keyed by id, each with the fields of https://openpresentation.org/schema/opf-tone/v1. Referenced from tone. |
| `iconSets` | no | `ref:CatalogRecords` | Icon-set records keyed by set id, each with the fields of https://openpresentation.org/schema/opf-icon-set/v1, holding only the icons the document uses (no licenseText or tags). Referenced from an icon as "<set>:<name... |


### IconReference

- Type: `string`
- Required fields: none
- Purpose: An icon: "<set>:<name>" names an icon of a set ("lucide:truck", "tabler:rocket"; the gallery bundles Lucide, Tabler outline, Phosphor, Material Symbols and Health Icons), a bare name names one of the deck's `icons`, and an SVG source ("asset:<id>", "./icon.svg", an HTTPS URL, a data:image/svg+xml URI or a file path) names an SVG file, as pictures accept; a picture of a registered library ("<library>:<picture>") works here too when its file is an SVG. A one-color icon draws in the primary colo...

_No named properties._


### IconStyle

- Type: `object`
- Required fields: none
- Purpose: The object form of an icon: which icon and how it is drawn, its color, size and chip. The string form "lucide:truck" is short for { "name": "lucide:truck" }. Each field of the look is found on its own, nearest first: the icon's own, then the `icon` of its list or block and of the groups around it, then design.icon (slide, layout record, deck, theme), then the default. At one level the icon's `color` wins over its chip's `color`.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `name` | no | `ref:IconReference` | Which icon: "<set>:<name>", a name from the deck's icons, or an SVG source. |
| `color` | no | `ref:ColorRef` | The glyph's color, drawn as written. A multicolor icon keeps its own colors. |
| `size` | no | `number` | How large the icon is drawn, in reference pixels at a 720-pixel short edge: the side of its chip, or the glyph alone where it has no chip. Default: 1.75 times the size of the text it accompanies, or a line of that tex... |
| `chip` | no | `ref:Chip` | The filled shape behind the glyph: "none" (the glyph alone) or { shape, fill, color }, each field found as the icon's look is (a nearer chip draws one again under a farther "none" only by setting `shape`). Its `color`... |


### Icon

- Type: `anyOf:ref:IconReference / ref:IconStyle`
- Required fields: none
- Purpose: An icon on a group, or the look of the icons inside a list, a metric block or a group: an IconReference, or an IconStyle. With no `name` it draws nothing itself: it sets the color, size and chip of the icons under it, field by field below their own.

_No named properties._


### NamedIcon

- Type: `anyOf:ref:IconReference / ref:IconStyle`
- Required fields: none
- Purpose: The icon of a list entry or a metric: an IconReference, or an IconStyle with its `name`.
- Conditional requirement: `name`

_No named properties._


### DesignIcon

- Type: `object`
- Required fields: none
- Purpose: design.icon: the default color, size and chip of the icons of list entries, metrics and groups, an IconStyle without a name. Put a glyph color meant for a chip in `chip.color`: `color` here reaches every icon, the ones drawn without a chip too.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `color` | no | `ref:color` |  |
| `size` | no | `ref:size` |  |
| `chip` | no | `ref:chip` |  |


### ShapeIcon

- Type: `anyOf:ref:IconReference / object`
- Required fields: none
- Purpose: The icon of a shape block or an overlay shape: an IconReference, or { name, color }. The shape's fill is its ground, so it has no chip. `color` is the glyph's color; default: the shape's text color (the style's, or the slide's text or background color where that does not read on the fill).
- Conditional requirement: `name`

_No named properties._


### MarkReference

- Type: `anyOf:ref:IconReference / string`
- Required fields: none
- Purpose: The name of a slide's mark: an IconReference, or an organization's SVG logo, its onLight or onDark file chosen for the slide's background ('var:organization.logo.icon', 'var:organization.<id>.logo.icon').

_No named properties._


### MarkIcon

- Type: `anyOf:ref:MarkReference / object`
- Required fields: none
- Purpose: A slide's mark: a MarkReference, or { name, color, size, chip }. `color` is the glyph's color (default: the primary where it reads 3:1 on the slide, else the text color); `size` its height in reference pixels, 48 by default, or the side of its chip. The mark has no chip unless its `chip` sets a `shape`; then a one-color mark draws on that chip and the fields its look leaves out come from design.icon, field by field. Without a chip nothing comes from design.icon. A multicolor mark draws withou...
- Conditional requirement: `name`

_No named properties._


### Chip

- Type: `oneOf:const:"none" / ref:ChipStyle`
- Required fields: none
- Purpose: A filled shape behind an icon's glyph (icon.chip), a list number (numbering[].chip) or the slide tag (design.tag.chip): "none" (no chip) or { shape, fill, color }, each field optional ({} is the default chip). Where levels merge (an icon's look, design.tag), each field comes from the nearest level that sets it; "none" switches the chip off, and a nearer level draws one again only by setting `shape`. An icon chip's size is its icon's `size`; a number chip is 1.5 times the entry's text size acr...

_No named properties._


### ChipStyle

- Type: `object`
- Required fields: none
- Purpose: The object form of a Chip: shape, fill and color, each optional.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `shape` | no | `ref:ShapePreset` | The chip's preset geometry at its default adjustments: roundedRectangle, rectangle, hexagon or any other preset. Default: ellipse behind an icon or a list number, roundedRectangle behind the tag. |
| `fill` | no | `ref:ColorRef` | The chip's fill, a solid color, kept as written. Default behind an icon: a light tint of the primary on a light slide, the primary on the emphasis surface, and on a dark slide and on an icon card the primary where it... |
| `color` | no | `ref:ColorRef` | The color of what the chip carries, drawn as given: an icon's glyph, a list number, the tag's text. Default for a glyph: the primary where it reads 3:1 against the fill (4.5:1 on a solid chip measured against its grou... |


### ListBullet

- Type: `oneOf:enum:character | image | none / ref:ListBulletStyle`
- Required fields: none
- Purpose: A list's marker: 'character', 'image' or 'none' (see design.list.bullet), or a ListBulletStyle. Numbers take their color from `numbering`.

_No named properties._


### DesignList

- Type: `object`
- Required fields: none
- Purpose: How the lists of a slide are drawn (design.list): the marker (bullet), the arrangement of the entries (style) and the fill of a diagram's nodes (nodeStyle). Each field resolves on its own, nearest first: the slide's design, then the slide's layout record's design, then the deck's design, then the theme's design.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `bullet` | no | `ref:ListBullet` | Marker style for list and bullets entries: a type, or an object that also sets the bullet's character, color and size. Effective value: the slide's design, then the slide's layout record's design, then the deck's desi... |
| `style` | no | `enum:stack \| rows` | How list entries are arranged. 'stack' draws each entry's text with its description under it, the entries close together, as before. 'rows' draws ruled rows: a hairline between two first-level entries (the scheme's bo... |
| `nodeStyle` | no | `enum:filled \| pale \| outline \| tints` | How a diagram drawn from a list (a layout such as process, chevrons, cycle, pyramid or hub) fills its nodes: 'filled' in the full color, 'pale' in a light tint of it, 'outline' as an outline without a fill, 'tints' fr... |


### DesignTimeline

- Type: `object`
- Required fields: none
- Purpose: How the timelines of a slide are drawn (design.timeline). A field of the timeline itself comes first; then each field resolves on its own, nearest first: the slide's design, then the slide's layout record's design, then the deck's design, then the theme's design.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `style` | no | `ref:TimelineStyle` | The style of a timeline that sets none: 'line' (the default), 'stems' or 'gantt'. Events with a `duration` keep their bar of periods under a design of 'stems', and a timeline with `columns` or an event `start` is a 'g... |
| `marker` | no | `ref:TimelineMarker` | The marker of a timeline that sets none: 'dot' (the default), 'ring' or 'badge'. |
| `bleed` | no | `boolean` | Whether the line of a timeline that does not say so runs on to both edges of the slide. Default: false. |


### DesignImage

- Type: `object`
- Required fields: none
- Purpose: How the pictures of a slide's image blocks are drawn (design.image): the default fit (fit) and the corner radius (radius). Each field resolves on its own, nearest first: the slide's design, then the slide's layout record's design, then the deck's design, then the theme's design.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `fit` | no | `enum:cover \| contain \| stretch \| auto` | Default fit of image blocks (and Slide.image) that set no fit of their own: 'cover' fills the frame and crops what overflows around the block's focus, 'contain' shows the whole picture in a frame of its own proportion... |
| `radius` | no | `ref:SurfaceRadius` | The corner radius, in reference pixels at a 720-pixel short edge, of the picture of an image block that sets no shape of its own. 0 is a square corner, the default. A corner on the slide's edge stays square, and so do... |


### Advance

- Type: `oneOf:enum:click | time | click-or-time / object`
- Required fields: none
- Purpose: When a slide moves on. A string is shorthand for { "on": value }. Each field resolves on its own: the slide's design, then the slide's layout record's design, then the deck's design, then the theme's.

_No named properties._


### Transition

- Type: `oneOf:enum:none | fade | push | wipe | cover | morph / object`
- Required fields: none
- Purpose: How a slide arrives. A string is shorthand for { "type": value }. Each field resolves on its own: the slide's design, then the slide's layout record's design, then the deck's design, then the theme's. The first slide has none. 'morph' moves what both slides show (the same content, or the title, chart or table of each) from its old place to its new one and fades the rest; PowerPoint 2019 and later play it as their Morph, older versions and other apps as a fade. A viewer who asks for reduced mo...

_No named properties._


### ListBulletStyle

- Type: `object`
- Required fields: none
- Purpose: The character bullet of every level: its character, color and size.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `character` | no | `string` | The bullet character of every level, one character (" ", " ", " ", " "). Default: the level's own bullet ( at the first level, at the second, alternating). It is drawn in the list's font: choose a character the deck's... |
| `color` | no | `ref:ColorRef` | The bullet's color. Default: the entry's text color. |
| `size` | no | `number` | The bullet's size as a multiple of its entry's text size. Default 1. A character or size widens the hanging indent where the bullet needs it (to the bullet's width plus 0.3 em, 1.1 em at least). |


### Icons

- Type: `object`
- Required fields: none
- Purpose: Deck-local icons, keyed by name: SVG text ("<svg >") or an SVG source ("asset:<id>", "./icon.svg", an HTTPS URL or a data URI). An `icon` names one by its bare name. The SVG is read, never run: a script, an event handler, an external reference or a raster makes it opf/icon-invalid. One paint (or currentColor) makes it a recolorable glyph; several make it a picture with its own colors.

_No named properties._


### CatalogSource

- Type: `string`
- Required fields: none
- Purpose: Identity of a catalog: an HTTPS URL ('https://www.pptx.gallery') or a package reference ('pkg:@acme/opf-catalog'). It names the catalog; engines never fetch or install it. A host registers the catalog's records under this exact string, and copying slides between documents matches groups by it.

_No named properties._


### CatalogRecords

- Type: `object`
- Required fields: none
- Purpose: Embedded records of one kind, keyed by id. The key is the record's id; an embedded record carries no '$schema', 'id', origin or digest. Catalog display metadata ('x-*' members) is stripped when a record is embedded.

_No named properties._


### CatalogReference

- Type: `string`
- Required fields: none
- Purpose: A content reference: a bare id ('two-column') or 'name:id' ('acme:hero'), where the prefix names a group of 'catalogs'. URLs and 'pkg:' strings are not references; a named catalog group replaces them. See Catalogs for the resolution order.

_No named properties._


### LanguageTag

- Type: `string`
- Required fields: none
- Purpose: A BCP-47 language tag ('en-US', 'ja', 'zh-Hans', 'sr-Latn-ME'), an engine vocabulary. Use 'en-GB' for UK English; 'en-UK' is not a valid region. Numbers the engines generate (metric values, chart labels and ticks, table numbers, list numerals, slide numbers) are drawn in the numbering system of the language, the locale's own (Arabic-Indic digits for 'ar-SA', Latin for 'ar-AE', Persian for 'fa-IR'); the Unicode extension '-u-nu-<system>' chooses another ('ar-SA-u-nu-latn' draws Latin digits).

_No named properties._


### Composition

- Type: `object`
- Required fields: none
- Purpose: Automatic slide and content-group arrangement. Nested content groups arrange their children independently, inheriting only minFontSize, maxFontSize and overflow (not mode, columns, weights, anchor, distribute or tracks). Blocks placed in cells (ContentPayload.region on a slide without a layout) retain their positions. A layout defines its grid as one ordered list of regions; its composition supports gap, padding, headingGap, minFontSize, maxFontSize and overflow rather than mode, columns, wei...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `mode` | no | `enum:auto \| grid \| row \| column` | auto chooses a grid from available space and content; grid uses columns; row and column use one horizontal or vertical track. A group drawn on a surface or a card stacks its blocks ('column') unless it writes mode, co... |
| `columns` | no | `integer` | Column count for grid. In auto mode this caps the number of columns. |
| `gap` | no | `number` | Space between cells as a fraction of the container short edge (canvas at slide root). Default 0.03333333333333333. |
| `padding` | no | `anyOf:number / ref:CompositionPadding` | Inset as a fraction of the container short edge: one number for every side, or { top, bottom, start, end } (CompositionPadding). Default 0.08 on a slide, 0 inside a group. |
| `headingGap` | no | `number` | The space between the heading group (tag, title, subtitle) and the body under it, as a fraction of the canvas short edge, from 0 (the body directly under the headings) to 0.2. Default: the slide's gap. It applies on a... |
| `weights` | no | `array<number>` | Relative track sizes: columns for row/grid/auto, rows for column. Omitted tracks have weight 1; extra weights are ignored. |
| `minFontSize` | no | `number` | Smallest text size in points, as every font size, on a slide 7.5 inches (720 reference pixels) on its short edge. Default 12. Overflow is diagnosed when text cannot fit at this size. |
| `maxFontSize` | no | `number` | Largest body text size in points on a slide 7.5 inches (720 reference pixels) on its short edge: paragraphs, lists, quotes, metrics and timelines are never set larger, their growth included (headings, tables, code and... |
| `overflow` | no | `enum:warn \| error` | warn returns diagnostics for content that does not fit; error rejects layout. Content is never silently removed. Default warn. |
| `anchor` | no | `ref:Anchor` | Where the blocks of this slide or group sit. They go toward that side: up and down, a column's blocks move together and a row's each move in their own space; side to side it is the other way round. A block's own ancho... |
| `distribute` | no | `ref:BlockDistribute` | between: the room the blocks of this container do not need along the direction they follow one another (down a column, across a single row) goes equally between them, added to the container's gap, which stays the mini... |
| `tracks` | no | `ref:BlockTracks` | How the groups of this container that sit side by side in one row line up their blocks. shared: each group's n-th block starts at the same height (the tallest n-th block sets the track); needs groups (blocks that hold... |


### Anchor

- Type: `object`
- Required fields: none
- Purpose: Where blocks sit, in two directions that never change: x side to side (start, center, end), y up and down (top, middle, bottom); stretch fills. Written on a block, it places that block in its space. Written in a composition, or on a layout record, a split or a region, it places the blocks inside. It never moves words: those go by align and verticalAlign.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `x` | no | `enum:start \| center \| end \| stretch` | Side to side. start and end are logical: the edge a line of the deck starts on and the opposite edge (mirrored right to left). stretch fills the room. Omitted: the automatic place. |
| `y` | no | `enum:top \| middle \| bottom \| stretch` | Up and down: top, middle or bottom of the room, or stretch to fill it. Omitted: the automatic place. |


### BlockDistribute

- Type: `enum:between`
- Required fields: none
- Purpose: between: the room the blocks of a container do not need along the direction they follow one another goes equally between them, added to the container's gap, which stays the minimum.

_No named properties._


### BlockTracks

- Type: `enum:shared | none`
- Required fields: none
- Purpose: How groups side by side in one row line up their blocks: shared lines up their n-th blocks across the row; none turns that off, also for a row of cards.

_No named properties._
