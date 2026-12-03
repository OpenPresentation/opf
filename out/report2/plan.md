# Upgrade plan: defaults, samples, examples and docs at the dataset's look-and-feel standard

Scope: what OPF ships and shows (catalog records, engine defaults, example decks, starter decks, layout previews, docs,
skills, the MCP starter, pptx.gallery and openpresentation.org). The standard is the set of measured ranges in
`standard.md`; the gaps are `gaps.md` (G01-G18). Nothing from the dataset goes into REPO: not its wording, pictures,
palettes, decoration or slide compositions; only numeric targets and general principles. Sizes: S (days), M (one to two
weeks), L (several weeks). Marks: targets are **measured** ranges from `out/metrics/comparison.md`; effects are
**inferred** unless a proof number is cited (`proof/metrics.md`, in progress).

How much D alone buys (measured on the in-progress proof, eight slides): with only a designed theme, color and font
scheme and catalog layouts (`deck-A`), background luminance SD went from 0.004 to 0.40, dark/light switches from 0 to 4,
body contrast from 14:1 to 12.5:1, pictures from 25% to 38% of slides, empty area from 64% to 59%. What it did not move:
title position SD (0), body size (21 pt), caps tracking (+0.08 em): those are engine rules (E). So Phase 1 is worth doing
first, and Phase 2 is still needed.

---

## Phase 0: decisions for the owner

| # | Decision | Recommendation | Why |
| --- | --- | --- | --- |
| 0.1 | May the default catalog and examples ship photographs? From which source? | **Yes, a curated set of about 80 photographs**, each with a verified license that allows redistribution inside an npm package and commercial use: public domain or CC0 only (for example government and space-agency archives, CC0 items of public collections), or photographs commissioned with a written assignment. Record each file like a bundled font: source URL, author, license, date checked, in a manifest with a check that fails on a missing record. Do not use stock sites whose license forbids redistributing the photos as a collection (to verify per source before use). Ship them in a separate package (`@openpresentation/gallery-photos`, inferred size 15-25 MB at 1600 px JPEG) so the gallery stays small (opf#933 size gate). | Pictures are the largest measured difference (G01: 60% vs 17% of slides). Abstract artwork alone does not reach the documentary look. |
| 0.1b | If photography is declined | Generated original artwork in families (textures, gradients of the theme's palette, simple geometric scenes, grayscale and duotone treatments) from in-repo scripts, MIT, as today, but per theme and with more variety than the one landscape. | Keeps G01's area and rhythm targets reachable; the look stays more abstract than the dataset. |
| 0.2 | Does the engine default theme change? | **Yes.** Replace `minimal`-on-navy as the default with a light, warm, designed theme (Phase 1.1); keep the navy theme as a named choice. Pre-v1, so no migration (owner rule); decks that embed their records are not restyled. | The first thing every user and every model sees is a title on navy (G03). |
| 0.3 | How many themes to design? | **Four complete design systems now** (the new default plus three), each with its own palette, font pairing, variant roles, picture treatment and eyebrow choice; grow to six to eight later (opf#1285 asks for five on open fonts). | Four is enough for real variety in the showcase and on pptx.gallery; more dilutes quality. |
| 0.4 | Body size of the designed defaults | **Body 16-18 pt at 540 pt height (21-24 px at 1280 x 720), title/body at least 2.3**; keep today's larger sizes as a "talk" density for rooms. Update `docs/slide-design-principles.md` (it recommends 24-28 pt body today). | The dataset sets body at 15 pt (designed for screens and sharing); OPF's layout samples at 28 pt look flat (G09). 16-18 pt is a safe middle for projection. |
| 0.5 | Furniture by default | **Off**: no footer, page number, logo tile or watermark in the defaults, starters and showcase; one technical example keeps them. | G05 and G13: 100% page-number recurrence vs 8%. |
| 0.6 | Where the showcase lives and what is first | `examples/showcase/` in REPO, listed first by `opf catalog examples`, MCP `list_examples` and `docs/examples.md`; a "Decks" section on pptx.gallery's home before themes; first on openpresentation.org `/examples`. The 100 generated decks stay as a coverage corpus, listed after the showcase. | G06: the generated skeleton is what newcomers meet first. |
| 0.7 | Which program carries this | **A new program, "Design defaults" (branches `codex/dd-<nn>-<slug>`, PR titles `DD-<nn>: `)**, for the D and C items (themes, schemes, pictures, showcase, starter, previews, docs, skills, sites, the metrics check). Engine items (E) as new LH items; format items (F) as format requests for 0.38. | Layout harvest is a composition-engine program measured against one tool's output on generated content; none of its items covers theme, palette, pairing, pictures or rhythm (inventory section 5). |

---

## Phase 1: the biggest visible improvement with no format change (D, plus C for pictures)

| # | What to build | Where it shows | Done when (checkable) | Program | Size | Depends on |
| --- | --- | --- | --- | --- | --- | --- |
| 1.1 | **New default theme as a complete design system**: a light warm ground (not `#FFFFFF`), soft near-black text, one accent, two tints; variants assigned by role (cover and closing dark or picture, section on accent, content light, emphasis on a tint); a serif or display heading over a sans body from bundled faces; `design` defaults set (`titlePosition`, `contentBox`, `listStyle`, `imageFit`). Becomes `spec/reference/engine-defaults.json`. | gallery themes, every deck without `design`, `opf create`, MCP starter, pptx.gallery themes | A 10-slide showcase deck that names only this theme measures: body contrast 7:1-12:1 and no run under 4.5:1; at least 3 background tones and 3 dark/light switches; background luminance SD at least 0.25; 2 families, 3 faces. | DD (new) | M | 0.2, 0.3, 1.3, 1.4 |
| 1.2 | **Three more themes**, each a full system with its own identity, chosen not to resemble any dataset deck: for example an editorial serif on paper tones, a deep-ground technical theme with one bright accent, a bright color-field theme with white cards. | gallery themes, pptx.gallery themes page, showcase | Same measured targets as 1.1 for each theme's showcase deck; no two themes share a ground or accent hue within 30 degrees (inferred threshold); `check:` palette discipline (LH-36) passes. | DD | M each | 1.1 |
| 1.3 | **Color schemes rebuilt as ground + tints + accent**: `light1`/`light2` off-white and a tint, `dark1`/`dark2` soft near-black and a deep ground, accent1 the one accent, accents 2-6 a chart and category set with lightness steps. Rework the 14 (pre-v1) or add new and retire the duplicate black-and-white/slate-gray pair. | gallery color schemes, every chart, pptx.gallery colors | No scheme has `dark1 #000000` or `light1 #FFFFFF`; derived body text on `light1` and on `dark2` is between 7:1 and 12:1; chart series pass the existing lightness-step rule (`color.ts`); a showcase deck has 4-7 raster colors and 8-14 fill colors (dataset 6 and 12). | DD | M | 0.2 |
| 1.4 | **Font pairings** from bundled OFL faces: four to six Latin schemes pairing a display face (EB Garamond, Playfair Display, Lora, PT Serif, Libre Caslon Text, Red Hat Display) with a text sans (Figtree, Work Sans, Source Sans 3, Red Hat Text); each drawn as itself, never by look-alike. Closes opf#1422 (pairing part), opf#934. | gallery font schemes, themes, PPTX font names | Each scheme renders with no font substitution in a bare install with the vendored pack (add the faces to the vendored set if needed); `pnpm check:font-hotlinks` passes; every face has its recorded OFL license. | DD (with Font fidelity for the vendoring) | S-M | none |
| 1.5 | **Picture set** per decision 0.1: about 80 photographs (or artwork families) in subject groups (places, work, nature, objects, people at a distance), each in landscape, portrait and square crops with a focus point; a license manifest and a check. | showcase decks, layout previews, starters, pptx.gallery | Every file has source, author, license and date in the manifest; the check fails on a missing or non-allowed license; total size within the budget decided in 0.1. | DD | L | 0.1 |
| 1.6 | **Showcase set**: 8-10 decks of 10-14 slides at 16:9, each with its own invented subject, organization, palette (from 1.1-1.3) and picture subject; slide kinds mixed (cover, section, statement, numbers, chart, table, timeline, cards, picture-text, team or quote, closing); each deck uses at least 8 catalog layouts and per-slide variants as a rhythm. | `examples/showcase/`, `opf catalog examples` (first), MCP `list_examples`, pptx.gallery home, openpresentation.org, README picture strip (`docs/images/`) | Per deck, measured by the metrics check (1.12): pictures on at least 40% of slides (dataset median 60%) and mean picture area at least 20%; at least 3 background tones, at least 3 dark/light switches; body 15-19 pt and title/body at least 2.3; at least 8 size steps; empty area 40-60%; 14-27 objects per slide (median); body contrast 7-12:1, 0% under WCAG; title y SD at least 30 pt; page number on at most 25% of slides; one card radius; `opf validate` with no warnings; PPTX export all native (no picture fallbacks except photos); reviewed slide by slide on the review sheet (1.13). | DD | L | 1.1-1.5, 1.7 |
| 1.7 | **Picture-led and side-title layout records**: quote beside a picture, statement over a picture, split photo cover, half hero, title in a start column beside body (opf#1284, opf#1282), and a "numbers" record with one display numeral. Structures, not copies of any dataset slide. | gallery layouts and previews, showcase | Each record has a preview, passes the composition goldens and the layout-harvest test matrix (1-6 blocks, short and long content); used by at least two showcase decks. | DD (records), LH test method | M | 1.5 |
| 1.8 | **Starter deck**: `opf create` writes a 6-8 slide starter on the new default theme (cover with picture, section, text, numbers, chart, picture-text, closing) with placeholder words that say what goes where; the MCP `open_editor` starter and `docs/first-deck/` follow it. | CLI, MCP viewer, docs | The starter measures the 1.6 targets that apply to 6-8 slides (tones, contrast, pictures on at least 3 slides, body size, no page numbers); its first slide is not a lone title on a flat ground. | DD | S | 1.1, 1.5 |
| 1.9 | **Layout previews** regenerated from showcase-quality content on the new default theme (`packages/gallery/scripts/editorial-previews.mjs`), with real pictures in picture layouts and richer content (groups, icons, metrics) in text layouts. | gallery previews, pptx.gallery `/layouts`, `layout-sampler` | All 38+ previews: empty area at most 60%; body/title within targets; picture layouts show a licensed photo or theme artwork; `check:previews` updated through the workflow. | DD (with LH for sampler) | M | 1.1, 1.5 |
| 1.10 | **Design rules for authors and models**: a `design-standard` reference in `skills/opf-author/references/` (the principles in `standard.md` with their numbers), deck rhythm (opener, sections, emphasis, closing; tone by role; vary layouts), pictures (when, how big, bleed, one treatment, licensed sources), palette and pairing; the MCP `author_deck` prompt and `start_here` point to it and suggest the new themes and the showcase. Update `docs/slide-design-principles.md` per 0.4. | skills, MCP prompts, docs | A model run (the existing skill eval method) writing three decks from short briefs, with the new prompt, produces decks that meet at least 8 of the 12 showcase targets in 1.6 (measured with 1.12). | DD | S-M | 0.4, 1.1 |
| 1.11 | **Gallery generator and examples clean-up**: turn off furniture defaults, use the new themes, vary variants and layouts per deck, use the picture set; keep the generated decks as the coverage corpus after the showcase. | `examples/gallery/`, `scripts/gallery-artwork.mjs` | Gallery corpus medians move toward targets: page-number recurrence at most 25%; background luminance SD at least 0.2; pictures on at least 30% of slides; 16:9 for all decks except deliberate paper sizes. | DD | M | 1.1-1.5 |
| 1.12 | **Metrics check**: port `tools/metrics.py` (study folder, Python + PyMuPDF over PDF renders) into REPO as `pnpm check:showcase-metrics`, measuring the showcase and starter renders against a targets file (`scripts/showcase-targets.json`) with the ranges above; Node, working on the composed slide model and the PNG raster for empty area and contrast. | CI (runs when examples, gallery or engine change), nightly | The check reports each target per deck and fails on a showcase deck out of range; it reproduces the study's numbers on the same decks within 5% (measured once against the study run). | DD | M | 1.6 |
| 1.13 | **Slide-by-slide review sheet** for every showcase deck, as layout harvest does: each slide's render beside a written description of the principle it shows, the measured numbers, and the reviewer's verdict; sheets attached to the PR (evidence stays out of main). | PRs of the DD program | Every showcase slide has a reviewed row before merge; the owner signs off the first deck's sheet. | DD | S per deck | 1.6 |
| 1.14 | **Sites**: pptx.gallery home shows the showcase decks and real rendered theme cards (replacing the drawn mocks); openpresentation.org `/examples` leads with the showcase; README shows a strip of showcase slides. | pptx.gallery, openpresentation.org, README | The first screen of each site shows at least one rendered showcase slide with a picture; sites bumped by `bump-sites.yml` after the release that ships 1.1-1.6. | DD (site repos) | M | 1.6, release |

Order inside Phase 1: decisions → 1.3, 1.4, 1.5 in parallel → 1.1 → 1.2, 1.7, 1.8, 1.10 → 1.6, 1.9, 1.11 → 1.12, 1.13
throughout → 1.14 after the release. 1.1 + 1.3 + 1.4 + 1.8 alone change what every new user sees (inferred: the largest
visible step for the least work).

---

## Phase 2: engine items (E)

Each is a new LH item unless noted (highest existing number is LH-199; numbers are left to the program).

| # | What to build | Where it shows | Done when | Program | Size | Depends on |
| --- | --- | --- | --- | --- | --- | --- |
| 2.1 | **Theme-driven type scale**: role sizes (prose, list, lead, table, caption, eyebrow) read from the theme instead of the constants in `composition.ts:1824-1828`, with today's values as the "talk" density; designed themes use 16-18 pt body. Needs a theme key (format side: opf#1422 asks for theme-level type). | every slide | Layout samples on a designed theme: body 15-19 pt, title/body at least 2.3, at least 6 size steps (today 28 pt, 1.45, 3). | new LH item + FR (theme key) | L | 0.4 |
| 2.2 | **Eyebrow style choice**: sentence case or caps, muted or accent, tracking 0 or +8%, from the theme (today fixed: `composition.ts:186-202`, LH-32, LH-189). | covers, sections, tags | A theme can produce an untracked, muted eyebrow; caps tracking on the showcase at most 0.02 em when the theme says so. | new LH item (with LH-189) | S | 2.1 |
| 2.3 | **Edges without furniture**: when no header/footer is set, the title moves up to the top margin and the bottom band is not reserved (LH-38 follow-up). | every slide | Showcase: top text margin 30-45 pt, title y at most 45 pt, main bottom margin 60-100 pt (dataset 36, 35, 80). | new LH item | S | 0.5 |
| 2.4 | **Composition rhythm helpers**: an info finding and an editor suggestion when a deck repeats the same title box on most slides or never changes variant (extends LH-19); automatic ground rotation as a theme option (opf#1287). | validator, editor, themes | The finding fires on the current generated gallery decks and not on the showcase; a theme with rotation gives background SD at least 0.2 with no per-slide variants. | new LH item; opf#1287 | M | 1.1 |
| 2.5 | **Chart defaults**: series contrast checked against the card or panel the chart sits on, not the slide; `highlight` mutes the other values to a scheme tone instead of a fixed gray; lighter default furniture (no axis title when the categories say it, fewer gridlines). | charts everywhere | Recreated chart slides keep authored colors on panels (no `opf/chart-colors-adjusted` where contrast against the card passes); the `chart` preview has no axis titles by default. | new LH item (R items of Report 1) | M | 1.3 |
| 2.6 | **Tables that fill and stay light**: rows stretch to the region when the table is the main block; a lighter derived header (tint) and hairline rows as the default look. | tables everywhere | The `table` sample covers at least 60% of the body height with 2-5 rows; header contrast passes; no per-cell styling needed for the showcase tables. | new LH item | M | 1.3 |
| 2.7 | **Display growth**: finish LH-188 (one-message slides grow by length) and LH-101 (lone metric grows). | statement, quote, numbers, covers | A lone numeral of up to 4 characters spans at least 50% of the slide width; cover titles of up to 4 words reach at least 10% of the slide height. | LH-188, LH-101 | M | none |
| 2.8 | **Contrast check sees back-layer panels** (text on a panel drawn behind it is checked against the panel), so designed decks validate clean. | validator | No false `opf/text-contrast` warnings on the showcase (the D06 recreation drew 16 such false warnings). | new LH item (R in Report 1) | S | none |

---

## Phase 3: format items (F), from Report 1

Referenced only; Report 1 gives the keys, the schema places and the export mapping. Each is a format request for the next
format release (0.38), in the format-requests program (new FR items after FR-11) or format audit where it renames
existing keys.

| # | Format item (Report 1) | Gaps it closes here | Program |
| --- | --- | --- | --- |
| 3.1 | Per-card surface style (fill, stroke, radius, more than one emphasis per slide) and a theme-level card style | G11, G10 | FR (new) |
| 3.2 | Free picture placement (pictures as overlays, partial bleed, layering over cards) | G01, G15 | FR (new) |
| 3.3 | Text alignment in shapes and overlay text (start, center, end) | G10, G11 | FR (new) |
| 3.4 | Chart point colors, highlight color, progress ring and donut center label | G14 | FR (new); chart follow-ups opf#1306 |
| 3.5 | Larger display type: an author's display size that wins over the fit | G16 | FR (new), with LH-188 |
| 3.6 | Theme-level picture corner and matte; theme-level type options | G15, G09 | opf#1288, opf#1422 |

---

## Keeping the standard from eroding

- **The check** (1.12) runs in CI whenever `examples/showcase/`, `packages/gallery/` or the engine changes, and nightly
  on the full corpus with a trend table; a showcase deck out of range fails `verify` (a new leg in `scripts/ci-scope.mjs`,
  as the repository's CI contract requires). Targets live in one JSON file; changing a target needs the owner's approval
  in the PR.
- **The review sheet** (1.13) is the human half, the same method as the layout-harvest comparisons: each new or changed
  showcase slide is reviewed beside its principle and numbers before merge. Sheets are evidence and stay out of `main`.
- **Goldens**: showcase decks join the render goldens (regenerated only through `golden.yml`), so an engine change that
  moves them shows up as a diff.
- **Model-written decks**: a small fixed set of briefs is authored by a model through the MCP prompt each release and
  measured with the same check; the pass rate is reported in the release readiness note.
- **Re-measuring the standard itself**: the dataset stays in the study folder; only the numeric ranges enter REPO.

## Original content only

- **Subjects**: each showcase deck gets an invented organization and topic outside the 17 dataset topics (for example a
  public library renovation, a coastal research station's season, a regional rail timetable change, a craft bakery
  opening a second site, a school robotics league, a museum's lending program, a city tree census, a small design
  studio's portfolio). Words, numbers and names are written for OPF.
- **Palettes and identities**: each theme's hues are chosen for OPF and checked against the dataset's measured palettes
  (`out/D*` color notes in the recreations) so that no theme's ground and accent pair is within a small color distance
  (CIE76 under 15, inferred threshold) of any dataset deck's pair.
- **Decoration**: none of the signature devices listed in `standard.md` ("must not be taken"); decoration in the showcase
  is limited to the system (rules, tints, radius, picture treatment) unless an OPF theme defines its own motif.
- **Pictures**: only from the licensed set of 1.5 (or generated artwork); no picture, portrait or icon from the decks;
  licenses verified and recorded per file before merge.
- **Review**: the 1.13 sheet has a column "resembles a dataset slide?" answered by the reviewer; a yes blocks the merge.

## Dependencies in one line

0.1-0.7 → 1.3, 1.4, 1.5 → 1.1 → 1.2, 1.7, 1.8, 1.10 → 1.6, 1.9, 1.11 (+1.12, 1.13) → release → 1.14; Phase 2 can start
with 2.3, 2.7, 2.8 at once and 2.1 after 0.4; Phase 3 follows Report 1's schedule.
