# OPF defaults against a designed standard

Report 2 of 2 · existing assets and the upgrade plan · 2026-11-27 · OPF 0.37.0 as published on npm

## The answer

**The engine is close to the standard. The defaults are far from it, and most of that distance can be closed without changing the format.**

- **What already matches (measured):** title size (40.5 pt against 37.5 pt), words per slide (36 against 34.5), two font families and three faces, bold share, left margin. OPF composes slides at the same basic scale as the designed decks.
- **What does not (measured, 17 dataset decks against 202 OPF decks rendered at 0.37.0):**

| | Designed dataset | OPF gallery examples | OPF layout samples |
| --- | ---: | ---: | ---: |
| Slides with a picture | 60% | 17% | 0% |
| Decks with photographs | 16 of 17 | 0 of 101 | 0 of 38 |
| Background tones per deck | 3 | 1 | n/a |
| Dark/light switches per deck | 5 | 0 | n/a |
| Body text contrast | 9.2 : 1 | 16.3 : 1 | 18.4 : 1 |
| Body size (at 540 pt height) | 15 pt | 16 pt | 28 pt |
| Title to body ratio | 2.5 | 2.5 | 1.45 |
| Page number on every slide | 1 deck of 17 | every deck | n/a |
| Rounded shapes per deck | 21 | 0 | 0 |
| Empty slide area | 49% | 65% | 68% |

- **Why:** the three default themes set a palette, a font and a background, and nothing else. All 14 color schemes use pure black and pure white. 100 of the 101 gallery example decks come from one generated skeleton. No example contains a photograph. A deck with no design choices is a white title on navy, and that is what `opf create` and the MCP viewer hand to a new user.
- **The proof (measured):** the same eight slides built three ways show that a designed theme, color scheme, font pairing and existing layouts alone move a deck most of the way: background rhythm from 0 to 4 dark/light switches, contrast from 14 : 1 to 12.5 : 1, pictures from 25% to 38% of slides. What that could not move (body size, title position, letterspaced labels) is hard-coded in the composition engine.

**The first three steps:**

1. **Decide** three things: whether defaults may ship photographs (recommended: about 80 public-domain or CC0 photographs with a license manifest, in a separate package), whether the default theme changes (recommended: yes, a light designed theme; navy stays as a named choice), and how many themes to design first (recommended: four complete ones).
2. **Build the new default** as a complete design system: tinted neutrals and one accent, a serif-over-sans pairing from bundled faces, tone by slide role, and a starter deck of six to eight slides for `opf create` and the MCP viewer.
3. **Build a showcase** of 8 to 10 decks on original subjects that meet measured targets, list them first everywhere a newcomer looks, and guard them with a metrics check in CI.

[[toc]]

## The direction, shown: one deck three ways

A proof deck with original content (an invented dark-sky reserve's season review; nothing from the dataset), rendered with the published 0.37.0 packages. No photographs: the artwork is generated.

![Variant 0: OPF's untouched defaults. Navy on every slide, body text almost as large as the title, no change of rhythm.](~/opf-work/opf-decks-study/proof/compare/overview-0.png)

![Variant A: intended means only. A designed theme, color scheme, font pairing and catalog layouts. No hand-placed shapes, no format change.](~/opf-work/opf-decks-study/proof/compare/overview-A.png)

![Variant B: best today. The same deck pushed as far as 0.37.0 allows with hand-placed overlays: display-weight titles, a full-accent number slide, thin rings and glows, accent bars on cards, styled table cells.](~/opf-work/opf-decks-study/proof/compare/overview-B.png)

| Measure (540 pt slide height) | Dataset median | 0 defaults | A theme only | B best today |
| --- | ---: | ---: | ---: | ---: |
| Body text | 15 pt | 28 pt | 21 pt | 21 pt |
| Title to body ratio | 2.5 | 1.45 | 1.93 | 1.9 |
| Dark/light switches | 5 | 0 | 4 | 6 |
| Background luminance spread (SD) | 0.33 | 0.004 | 0.40 | 0.40 |
| Body contrast | 9.2 : 1 | 14.0 : 1 | 12.5 : 1 | 11.5 : 1 |
| Slides with a picture | 60% | 25% | 38% | 62% |
| Empty slide area | 49% | 64% | 59% | 51% |
| Objects per slide | 18 | 10.5 | 12.5 | 16.5 |

All three validate with no errors or warnings, and A and B export to PowerPoint with every object native (measured from the XML; not opened in PowerPoint).

**What stopped variant A, fixable with better records and defaults alone (D):**

1. Default themes with tinted neutrals plus one accent, in light and dark variants.
2. Font schemes that pair a serif heading with a sans body from bundled faces (the catalog has none).
3. A body default near 15 to 17 pt, not grown to 21 to 28 pt.
4. Picture layouts that bleed and crop to fill by default.
5. A number-beside layout, and a chart layout whose takeaway is a big number beside the chart.
6. Color schemes whose accent is safe for text on light slides, with a brighter accent for dark slides.
7. Card grids with the icon inside the card, height set by content, four in a row when they fit.
8. Quiet table defaults: no solid accent header, hairline rows, the table filling its region, a real minus sign.
9. Display-size cover and closing titles; a readable label under a hero number.
10. Examples with art-directed pictures in one consistent treatment.

**What needed the format (F):** a type scale and heading weight in the theme; card and surface style with text color that follows the surface; decoration set once in the theme, not copied to each slide; metric value color and typeface; small annotation text below 12 pt.

**Renderer problems found on the way (R):** a title size is capped when the title wraps (66 pt asked, 55 pt drawn); on an accent-colored slide the metric value is drawn in the accent itself and disappears (contrast 1 : 1); the table does not center in its region; `composition.columns: 4` was ignored on the card grid; in the vector PDF, transparent glows are drawn opaque.

**Still short of the dataset after B:** body text is 21 pt, not 15; the card grid and the timeline stay plain; title position never moves; and there is no photography.
