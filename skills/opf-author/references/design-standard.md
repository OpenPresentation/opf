# Design standard: what a designed deck measures

Use this when you write a deck from a brief, after the titles are outlined ([storyline guide](storyline.md)) and before you fill the slides. The numbers come from measuring 200 professionally designed decks; sizes are points on a slide 540 pt high. They are ranges to land in, not content to copy.<!-- plugin:omit --> `pnpm check:defaults-metrics` in the OPF repository measures a deck against them.<!-- /plugin:omit -->

The short version: **name a theme, give every slide a layout, write few words, and set nothing else about design unless the brief asks.** No colors, no font sizes, no `design.variant`, no header or footer. The theme and the layout records draw the look. The one design key you write is `mirror`, to move a picture and its title to the other side (see Pictures).

```json
{ "name": "Harbor ferry: winter timetable", "design": { "theme": "studio" }, "slides": [
  { "layout": "cover-middle", "title": "Winter ferry timetable" }
] }
```

## When the brief names a look

What the user asks for wins over every rule on this page. Write the colors, fonts and logo they name, and leave the rest to the theme.

| The brief says | Theme |
| --- | --- |
| professional | `studio`; `boardroom` for finance, law and boards |
| corporate | `boardroom`, or `sidebar` for a working paper |
| modern | `signal`, or `studio` |
| clean | `signal`, or `swiss` with no cards |
| simple | `studio` |
| minimal | `swiss` on a light ground, `minimal` on a dark one |

| The brief says | `design.colorScheme` |
| --- | --- |
| white | `{ "id": "slate-gray", "light1": "#FFFFFF" }` with theme `swiss`, which keeps the cover white too |
| blue | `cobalt` |
| navy, or navy and gold | `navy-brass` |
| green | `forest-green` |
| red | `bold-red` |
| black | `night` |
| gold, yellow | `golden-yellow` |
| orange | `burnt-orange` |

Name a font pair in `design.fontScheme` (`inter`, `montserrat`, `poppins`, `roboto`, `lato`, `arial`, `calibri`, `century-gothic`), or write the font itself: `{ "heading": "Futura", "body": "Futura" }`. Write a brand's exact colors over a scheme's slots. When the brief names two colors, give the second one a place where people see it, such as the title rule. "White background, navy and gold, Montserrat, clean and modern" is:

```json
{ "design": { "theme": "swiss", "fontScheme": "montserrat",
  "colorScheme": { "id": "navy-brass", "light1": "#FFFFFF" },
  "title": { "rule": { "color": "accent2" } } },
  "slides": [{ "layout": "cover", "title": "Harbor plan" }] }
```

A logo goes on the organization, and a header or footer zone draws it: see the format card. Long words, as in German, need wide columns: use three cards instead of four, or a list.

## Ten principles, each with its number

1. **One idea and one structure per slide, in few words.** 15 to 36 words on a slide (designed decks: about 25), 4 to 10 pieces of text, 45% to 75% of the slide empty.
2. **Clean edges and one small mark.** A page number repeats on 7% of designed slides and a fixed label on 8%. Write no `header`, `footer`, logo row or slide number; the theme names its one mark.
3. **A small type system.** Title 34 to 41 pt, body 16 to 18 pt, title about twice the body (1.9 to 2.6). The engine sets every size: never write one. No capitals for emphasis.
4. **Cover, dividers, statements and quotes leave the content ground.** Designed decks change between a dark and a light ground 4 times (at least 3) and use 3 to 5 background colors. You get this by using the role layouts, not by coloring slides.
5. **One accent per slide.** A deck uses 3 to 5 text colors and at most 2 on one slide. Never write a color; a second accent needs a job of its own (a status, a second series).
6. **The composition changes from slide to slide; sizes, margins and the accent do not.** In designed decks the same title box sits on only a quarter of the slides, and yet the typical content title starts within 50 pt of the top edge. Do not use one layout twice in a row; keep most titles at the top.
7. **Pictures are architecture.** A picture on at least 4 slides in 10 (designed decks: 5), as a half, a band or a full ground; at least 2 slides where the picture runs to the slide's edge.
8. **One surface style and one icon style.** Use one icon set, and cards from the layout (`pillars`), not boxes you draw. A designed deck shows 6 to 10 fill colors, all from one ramp: they come from the structures you choose, never from colors you write.
9. **Data says one thing.** One chart, one highlighted series or bar, the takeaway in a sentence beside it (`chart-beside`).
10. **Title slides, dividers, statements and closings are their own slides.** A cover title of four words or fewer and a lone number draw very large; give them the room.

## The themes

| Theme | What it draws | Use it for |
| --- | --- | --- |
| `studio` (the default) | Warm off-white content slides, a deep ink cover and closing, a sea-green divider, a sand statement; one sans family | Any subject: reviews, plans, product and team updates. Choose it when the brief names no look |
| `night` | Charcoal slides with off-white text, a lighter panel for cover, statement, quote and closing, one citron accent; the divider is the one bright slide | Talks in a dim room, technical and product subjects, data shown on screens |
| `gazette` | Paper-cream slides, a deep moss cover and closing, a brick divider; serif headings over a sans body | Reports, essays, annual and field reports, anything that should read like print |

| `boardroom` | Ivory slides, navy and brass, serif titles over a fine rule, square cards | Board papers, investor updates, annual reviews |
| `sidebar` | The title in a tinted column at the side, the content beside it; petrol and amber | Working papers, analysis, consulting decks |
| `keynote` | Near-black slides, large light type, thin outlined cards, rounded pictures | Launches and talks on a big screen |
| `swiss` | Near-white, black and one red; tight bold type under a heavy rule, no cards | Strategy decks, design-led teams |
| `atelier` | Everything centered; a fine serif, wide capital labels, solid dark cards in oxblood | Brands, hospitality, property, culture |
| `signal` | Cobalt covers, white raised cards on cool gray, rounded pictures | Product updates, roadmaps, software teams |

The gallery also keeps its earlier themes `minimal` (a dark ground, Aptos), `classic` (a light ground, Tenorite) and `bold` (burnt orange, Impact headings). They were made before this standard, have no showcase deck and are not measured against it: name one when the brief asks for that look.

A deck that names no theme draws as `studio`. Themes are catalog records: check the ids with `search_catalog { kind: "themes" }` before you write one. `studio`, `night` and `gazette` each have a showcase deck of 14 slides in the OPF repository, `examples/showcase/<theme>/<theme>.opf.json`, which names only the theme and a layout per slide; copy its shapes.

## What a deck of N slides looks like

The ground follows the slide's role, and the role is the layout:

| Role | Layouts | Ground it takes |
| --- | --- | --- |
| Title slide | `cover-split` (with a picture), `cover` | the theme's deep ground |
| Divider | `section-picture` (with a picture), `section` | the accent |
| One message | `statement`, `quote` | a tint one step off the content ground |
| Content | every other layout | the content ground |
| Last slide | `closing` | the theme's deep ground |

Rules for the count:

- **Deep or accent grounds on a quarter to a third of the slides:** the cover, the closing and one divider in a deck of 9 to 12 slides, two dividers from 13. On `night` the divider is the one bright slide: one is enough up to 14 slides.
- **At most four slides in ten start below the top edge.** Those are the role slides (cover, divider, statement or quote, closing) and the two layouts that set the heading in the middle of a column (`list-beside`, `metrics-beside`). Every other slide carries its title at the top. An `image` slide with only a title counts as a role slide too.
- **At least six slides in ten are content slides** with a real structure (numbers, a chart, a list, cards, a table, a timeline). Role slides carry one or two pieces of text; a deck of them reads as empty.
- **Never more than four content slides in a row** without a divider, a statement or a picture between them.
- **One statement or one quote per deck,** not both under 13 slides: the sentence the audience should repeat, 8 to 16 words.
- **At least three kinds of drawn structure, where the content has them:** a chart that compares two series (this year against last, plan against actual), a sequence (`process`, `timeline` or a small `diagram`) and a row of cards with icons (`pillars`). They bring the theme's ramp into the deck; a deck of lists and bare numbers shows three colors.

A ten-slide deck that meets the standard:

| # | Layout | Carries |
| --- | --- | --- |
| 1 | `cover-split` | title of 2 to 5 words, a subtitle, a picture |
| 2 | `agenda-beside` | 3 or 4 parts, a picture at the start side (`mirror`) |
| 3 | `statement` | the one message |
| 4 | `numbers` | three figures |
| 5 | `chart-beside` | one chart with two series and its takeaway |
| 6 | `section-picture` | the second part, a picture |
| 7 | `timeline`, `process` or `table` | dates, steps or a small comparison |
| 8 | `hero` | one figure, one sentence, a picture at the start side (`mirror`) |
| 9 | `pillars` | three parallel entries with icons |
| 10 | `closing` | the ask and a contact line |

For 12 to 14 slides add an `image-beside`, a `list-beside` or `metrics-beside`, and a `table` or a second chart; from 13 a second divider. For 8 or 9, drop the agenda or one content slide and keep the divider.

## The second treatments, and when to use each

Each kind of slide has a plain layout and a second treatment. The picture treatments (`cover-split`, `section-picture`, `agenda-beside`) are the default whenever you have a picture. The two heading-beside treatments (`list-beside`, `metrics-beside`) move the heading off the top: use one of them in a deck of 12 slides or more, or in place of the statement in a shorter deck, not on every list.

| Layout | Instead of | Use it when |
| --- | --- | --- |
| `cover-split` | `cover` | there is a picture for the title slide: picture on one half, title in the middle of the other |
| `section-picture` | `section` | a divider with a picture; give it a title of 2 to 5 words and a one-line subtitle |
| `agenda-beside` | `agenda` | 3 to 5 parts and a picture; with more parts or no picture use `agenda` |
| `list-beside` | `list` | 3 to 5 parallel points, each a short label with one line of description, under a short heading |
| `metrics-beside` | `metrics` | 2 to 4 figures that need a heading and a sentence of context beside them |
| `numbers` | `metrics` | 3 or 4 bare figures in one row that speak for themselves |

The blocks name their regions (`get_catalog_record` shows each layout's):

```json
{ "slides": [
  { "layout": "cover-split", "title": "Slow water", "subtitle": "Canal freight, year one",
    "blocks": [{ "region": "media", "image": { "src": "./photos/lock-gate.jpg", "alt": "A wooden lock gate half open." } }] }
] }
```

```json
{ "slides": [
  { "layout": "list-beside", "title": "What crews asked for", "subtitle": "From 60 logbook notes.",
    "blocks": [{ "region": "body", "list": [
      { "text": "Night moorings", "description": "Two more lit berths below the weir." },
      { "text": "One radio channel", "description": "Locks and depots still use three." },
      { "text": "Earlier tide tables", "description": "A week ahead, not a day." }
    ] }] }
] }
```

```json
{ "slides": [
  { "layout": "numbers", "title": "Year one in three numbers",
    "blocks": [
      { "region": "body", "metric": { "value": "[__]", "label": "Barges a week", "description": "Up from [__]" } },
      { "region": "body", "metric": { "value": "[__]", "label": "Tons of freight moved" } },
      { "region": "body", "metric": { "value": "[__]%", "label": "On-time arrivals" } }
    ] }
] }
```

A metric's `value` is the figure alone, with at most a symbol (`64`, `91%`, `$2`, `1,284`): a unit word belongs in the `label` (`"value": "71", "label": "Minutes to reach the casualty"`), so the figure draws as a numeral. `metrics-beside` takes the same metric blocks with a `subtitle`; `agenda-beside` takes one `list` list of plain strings in `body` and an image in `media`; `section-picture` takes a `subtitle` and an image in `media`.

## One accent per slide

- Write no color, fill or `design.variant`. The theme gives the slide its one accent: the big figures, the rule, the highlighted bar.
- In a chart, say in the title or the note which bar or series matters ("Spring is when the town builds"); the engine emphasizes it and quiets the rest. Two series is the usual chart: the one that matters and the one it is compared with.
- Icons: one set, on one kind of slide (the `pillars` row), not on every list.
- A status color (good, poor) is a second accent with a job; use it only where the slide is about status.

## Pictures

- Plan the pictures with the outline: at least 4 slides in 10, on `cover-split`, `agenda-beside`, `section-picture`, `hero`, `image-beside` and one `image` slide where the picture is the content. A half picture and a full `image` slide both run to the edge.
- Use only pictures the user gave you or that exist beside the deck. If there are none, ask; never invent a URL. A picture that is still missing is a placeholder you list back to the user.
- A picture shows the subject or its setting. No picture of a chart, no decoration on a data slide. One picture per slide.
- Move the title with the picture. `agenda-beside`, `hero` and `image-beside` keep their title in the top-start corner, where every plain content slide has it. Write `"design": { "mirror": true }` on them: the picture comes to the start side and the title crosses to the other half, so the same title box sits on at most half of the slides. Leave `section-picture` as it is; its picture stays on the end side.
- Every picture has an `alt` that says what it shows. Use each picture once.

## Word budget

Count every word the slide draws: title, subtitle, labels, descriptions, the note beside a chart.

- **15 to 36 words on a content slide, 25 as the aim.** A first draft usually runs past 36: cut it before you validate.
- Title: 3 to 8 words. Item label: 2 to 4 words. Description: one line, 6 to 10 words. The note beside a chart: one or two sentences, at most 25 words.
- Three or four entries in a list, cards or numbers row; five is the ceiling. A sixth entry is a second slide.
- What you cut goes to the speaker notes (`notes`) or to another slide, not into smaller type.

## What not to do

- **No furniture the brief does not ask for.** No `header`, `footer`, logo strip, slide number or section label on every slide.
- **No lone title on a flat ground as the first slide.** Open with `cover-split` or `cover` and a picture, a short title and a subtitle.
- **No centered body text.** Lists, descriptions and paragraphs start at the start edge; only a statement or a lone figure stands alone.
- **No identical layouts in a row,** and not the same layout more than twice in ten slides (dividers aside).
- **No hand-set look beyond what the brief asks for:** no hex colors, font sizes, bold runs for emphasis, capitals, or per-slide `design` to imitate a theme.
- **No wall of text.** A slide over 36 words is two slides, or a slide and its notes.
- **No slide made only of bullets where a structure exists:** figures are `numbers`, a comparison over time is a chart, steps are `process` or `timeline`.

## Check before you validate

1. Theme named; every slide has a layout; no design keys except `mirror`.
2. Cover, one divider (two from 13 slides), one statement or quote, closing; no five content slides in a row.
3. No layout twice in a row; at least six slides in ten carry the title at the top; a two-series chart, a sequence and a `pillars` row are in the deck where the content has them.
4. Pictures on at least 4 slides in 10, each with an `alt`.
5. Every content slide counts 15 to 36 words; every metric `value` is a bare figure.
6. No colors, sizes, capitals, header or footer anywhere, unless the brief asked for them. The language, slide count, order, colors and fonts of the brief are all kept.

The principles behind these numbers, for reviewing a rendered slide, are in the OPF repository's `docs/slide-design-principles.md`.
