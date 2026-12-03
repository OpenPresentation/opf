# D05 (clinical results, 10 slides): recreation notes

Deck: `D05.opf.json` (built by `tools/d456_build_D05.py`), renders in `render/`, side-by-sides in `compare/`, PPTX `D05.pptx`, grades in `grades.json`.
Recreated: s-01, s-04, s-05, s-07, s-08, s-10 (6 of 10). All **close**; none exact, none not possible.

## Fonts and colors

| | Original (measured, `out/D05.fonts`) | Used |
| --- | --- | --- |
| Headings and body | LT Superior Regular/Medium/SemiBold/Bold (geometric grotesque, Type 3 embedded) | Figtree 400/700 (closest bundled geometric sans; no medium/semibold weight) |
| Eyebrow (s-02, s-08) | LT Superior Mono | Figtree: OPF bundles no monospace family, so the code font has nothing to fall back to in the renderer |

Colors (measured): navy #03152C, card navy #082243, gradient end #131C70, blue #5061FD, teal #71CBDC, lavender #A8ADF7, pale blue #DFEAFB. Written as one scheme plus the `surface` role (#082243), which gave the dashboard cards the right color with `contentBox` (seen). Gradient backgrounds via `design.background` `{type: gradient}` (exported as native p:bg gradFill, measured).

## What worked well

- Gradient slide background and `surface` role: cards on s-04 match the original color without hand-picking (seen).
- `contentBox` plus groups reproduces the bento dashboard (s-04) with a native bar chart inside a card.
- Back-layer overlays attached with `at` follow their block: the blue findings card (s-05), outlined subgroup cards and their badges straddling the card edge (s-07). This is a strong lever: it keeps the content in the flow and only adds paint.
- Chart point overlay ring at week 24 (s-05); `axisTitles`, `legend: top|right|bottom` and caption `position: above` cover the chart furniture.
- `emphasis` gives the dark significance card with a big value (s-05).
- PPTX: all native (3 charts on s-08, presets homePlate/chevron, gradient background); one export warning on s-05 ("content cell too small") (measured).

## Gaps (slide that showed each)

1. **Display title size** (R): title run `fontSize: 110` not honored; two-line huge title became one line at ~80 px (s-01).
2. **Per-point chart color** (F): two bars of one series in two colors (s-04, s-08) need the stacked workaround.
3. **Chart value axis** (R): the small column chart on s-08 runs its axis to 80 for data that peak at 17, apparently sharing the line chart's scale; no key to set an axis range (F).
4. **Block card fill** (F): only one emphasis card per slide; the second colored card and the title band are overlays (s-05).
5. **Shape text size** (R): single-word chevron text grows past its siblings although every run sets `fontSize` (s-10); `maxFontSizePx` does not cap shape text but does cap metric values (s-04).
6. **Vertical placement** (F): no way to move a body row lower under the title; number badges collide with the subtitle (s-10).
7. **Metric tile order** (F): label above / value centered / caption at the foot is not an option (s-04).
8. **Layout nesting** (F): layout records allow 3 levels, so the s-04 board could not be a layout record.
9. **Monospace family** (F): none bundled (s-08 eyebrow).

## Predicted grades for slides not recreated

- s-02 (pale slide: mono eyebrow, four-line title, bullets with bold lead-ins; two stacked rounded photos right): **close**: mono eyebrow missing (gap 9); stacked photos via a column region.
- s-03 (gradient; title at the left, list of headed items with grey sub-lines at the right): **exact** expected: `titlePosition: start` + `items` with descriptions on the gradient background.
- s-06 (portrait photo in a light frame at the left, title + three headed bullet groups with sub-bullets): **close**: image-beside layout; frame color around the photo via an `at` overlay; nested bullet sizes differ.
- s-09 (pale left with big title and a small framed photo; dark right card with three sections split by rules): **close**: dark card is an overlay or emphasis; rules via `listStyle: rows`.

## Validation

`opf validate D05.opf.json`: 0 errors, 1 warning (`opf/text-contrast` on the s-05 title: a false positive, the title sits on a back-layer navy band the validator does not see), 2 info. PPTX export warning: "content cell too small" on the s-05 findings heading.
