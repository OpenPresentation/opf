# Existing assets: defaults, samples, examples and docs in OPF 0.37.0

Condensed from `out/assets-inventory.md` (all counts **measured** there with the named scripts and commands) and from
the 0.37.0 renders in `opf-defaults/png/` and their contact sheets `out/sheets-opf/` (quality phrases **seen**). REPO is
the checkout at the 0.37.0 release commit. "First seen" = what a newcomer meets first in that family.

## Catalog (`packages/gallery/catalog/`, released as `@openpresentation/gallery`)

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| Layouts (`catalog/layouts/<id>.json`) with one SVG preview each (`previews/layouts/`) | 38 | Sound composition engine work (199 layout-harvest items); previews all use one fictional "pilot" story, white ground, one blue, generated landscape artwork; tidy but plain, half or more of each slide empty (`layouts-01.png`) | pptx.gallery `/layouts` previews |
| Themes (`catalog/themes/`) | 3: minimal (engine default, navy ground), classic (white), bold (white, orange) | A theme is a background slot + color scheme id + font scheme id + four variants; none sets `design`; no type, radius, card, picture or rhythm choices. Reads as three palettes, not three design systems | `minimal`: every deck with no `design` is white text on `#011842` |
| Color schemes | 14 | Office-style six-accent sets; every one has `dark1 #000000` and `light1 #FFFFFF`; two share the same six accents (black-and-white, slate-gray); saturated accents used in order for chart series | `cool-horizon` (engine default) |
| Font schemes | 93 (29 Latin, 48 complex script, 16 East Asian) | Broad script coverage; 30 draw as themselves, 63 through an open look-alike; no Latin serif-heading/sans-body pair; 64 named by no example | `aptos` (drawn as Intos) |
| Narratives / audiences / purposes / tones | 50 / 16 / 9 / 7 | Intent vocabulary, no visual effect | not shown in renders |
| Icon sets | 2 (lucide, tabler) | Usable; examples rarely put icons on slides (seen on contact sheets) | none |
| Engine defaults that decide the look | `spec/reference/engine-defaults.json`; sizes, radii, card style, eyebrow, rule in `packages/javascript/src/composition.ts:186-202, 1824-1842, 2170-2338`, neutrals in `color.ts` | Not themeable: type scale, card radius/style, tag style, title accent rule (80 x 5 px), metric sizes | invisible, but every slide shows them |

## Examples (`examples/`)

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| Gallery examples (`examples/gallery/<category>/*.opf.json`) | 101 decks, 736 slides; 7 categories | 100 generated from one skeleton (cover, "why this matters" text, chart, list, table, timeline...; same sentence template), the same furniture on every slide (section label, logo tile, footer, page number, faint tile watermark), one background per deck, mixed page sizes (29 of 101 are 16:9); 80 draw Aptos only; no photographs (`ex-gallery-01..11.png`). One hand-made deck (`design-and-media/data-story-academy-corporate-programs`, 16 slides) is the best-looking example | `opf catalog examples` lists `compliance-readiness-review` first |
| Technical examples (`examples/technical/`) | 60 decks (59 rendered; `multilingual-slides` needs optional script fonts) | Feature demonstrations; most on dark navy (median deck 100% dark), large body text (30 pt at 540 height), 3 size steps; useful as tests, not as showpieces (`ex-technical-01..06.png`) | README and `examples/technical/README.md` point to `full-feature-tour` (11 slides) and `layout-sampler` (52 slides) |
| Markdown examples (`examples/markdown/`) | 3 | Small, plain | linked from docs |
| Pictures in examples | 34 of 161 decks put a picture in slide content; 0 photographs | All artwork generated in-repo (`scripts/gallery-artwork.mjs`, `scripts/generate-technical-example-assets.mjs`), MIT: abstract landscapes, brand marks, watermarks | the green-wave landscape on cover, hero, image samples |

## Docs and skills guidance

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| `README.md` | 212 lines | No slide picture at all (badges only) | the repository front page |
| Slide pictures in `docs/` | 17 diagram SVGs, 1 first-deck SVG, 4 brand SVGs, 5 PNGs of a historical partner demo | No document shows a rendered example deck | `docs/examples.md` |
| `docs/first-deck/` | 6 slides (fictional coffee roaster), theme classic, Roboto, one drawn SVG | The friendliest starter; plain white template look | the runnable first deck |
| `docs/slide-design-principles.md` | one page | Good review loop; its starting values (title 36-44 pt, body 24-28 pt, one family, neutral ground + one accent) describe a room-readable talk, not the denser designed look of the dataset (body 15 pt, two families) | read by authors who look for design rules |
| Skills (`skills/opf-*`) | 6 skills, 1,579 lines; 2 starter assets (decision-brief 2 slides, roadmap-status 1 slide) | Strong on structure, density and fitting; nothing on choosing or sourcing pictures, deck rhythm (opener, sections, closing, tone alternation), mixing layouts, palettes, type pairing or brand | `opf-author/SKILL.md` |

## MCP starter (`packages/mcp`)

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| `start_here` | 8 steps | Orientation only; suggests themes minimal and classic and the technical examples | the first tool a model calls |
| Prompts | 4 (`learn_opf`, `author_deck`, `fix_validation_findings`, `choose_layout`) | `author_deck` carries the format card and the opf-author skill; no type, color, picture or rhythm rules | what a model writes from |
| `open_editor` starter | 2 slides ("Untitled deck") | Same default theme as `opf create` | the viewer in Claude and other MCP App hosts |
| `list_examples` | 161 in REPO (149 in the server connected during the inventory, an older build) | Gallery first, alphabetical: generated decks lead | |

## Sites (local checkouts at 0.34.1; live sites not fetched)

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| pptx.gallery (`~/Source/pptx-gallery`) | 40 layouts, 3 themes, 14 color schemes, 89 font schemes, plus overlay kinds (6 backgrounds, 32 content blocks, 10 headers-footers, 15 image treatments, 78 how-to articles) | Catalog browser; previews are the package's SVGs and the site's own 40 layout example documents ("all people and figures are illustrative"); theme cards on the home page are drawn mocks; no gallery of finished decks, no photographs | home: hero, then themes, color schemes, type, layouts |
| openpresentation.org (`~/Source/openpresentation-site`) | `/examples` (starts with the 3-slide `minimal` fixture), `public/showcase` (1 deck), `homepage-details` demo decks | Technical, fixture-first | the examples page |
| pptx.dev | not read beyond its folder list | not determined | |

## Fonts (`packages/render/fonts`, `BUNDLED_FONT_MANIFEST`)

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| Bundled families / faces | 66 packages, 197 faces, all OFL-1.1; 22 vendored (28 MB), the rest optional `@expo-google-fonts/*` peers | Enough for good pairings today: serifs EB Garamond, Lora, PT Serif, Playfair Display, Libre Caslon Text, Bitter; sans Figtree, Work Sans, Source Sans 3, Red Hat Display/Text, Montserrat, Poppins, Barlow; mono Cousine, Roboto Mono. A bare install cannot draw PNG until the optional packages are added (measured in this study); Roboto, the first deck's font, is one of them | Aptos drawn as Intos in almost every render |
| Font tracker | 169 families (as of 2026-10-02) | 67 open families drawn as themselves; 9 metric-compatible stand-ins (Aptos, Arial, Calibri, ...); the rest look-alikes that can reflow in PowerPoint | |

## Layout harvest program (`docs/programs/layout-harvest/`)

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| Items | 199 rows (LH-01 to LH-199); 171 catalog rows done; open or in progress: LH-10, 16, 34, 41, 101, 106, 110, 121, 144, 159, 167, 177, 178, 183, 188-192 | A composition-engine program: it compares OPF slides with one external design tool on generated content, slide by slide; almost none of its items is about theme, palette, font pairing, pictures or deck rhythm (exceptions LH-01, LH-02, LH-24, LH-188, LH-189) | not visible to users; its effect is in every layout |
| Method assets | `layout-sampler` (52 slides), a 1,035-slide generated corpus in 22 batches, composition goldens (30 layouts x 1-6 blocks), review sheets | The right machinery to keep a standard from eroding; it has no look-and-feel target yet | |

## What a newcomer sees first, in order (seen)

1. `opf create`: one slide, an untitled title in white on navy (`gaps/G03-opf.png`).
2. The first example in catalog order: a generated 10-slide report deck with furniture on every slide.
3. pptx.gallery: drawn theme mocks and layout previews on the "pilot" story.
4. The README: no slide picture.
