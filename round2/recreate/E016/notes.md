# E016 (yearly goals and results): round 2 recreation, s-12 and s-17

Files: `E016.opf.json` (2 slides), `render/s-1.png`, `render/s-2.png`, `compare/s-12.png`, `compare/s-17.png`, `E016.pptx`, `pptx.json`, `validate.json`, `draft.json`. Validate: 0 errors, 2 warnings (`opf/chart-colors-adjusted` for the pale olive and the coral), 2 info.

## Fonts and colors
- Original: Source Sans Pro Regular, SemiBold, Black. Used: Source Sans 3 (bundled, the renamed family; 400/700 only, so semibold titles are bold).
- Colors (seen): navy #0E0F3F ground, cream #E5E0B8 icon, gray text #B9BBD0 on s-12; white ground, pale olive #DEDBA8, indigo #2E3192, coral #F0936B on s-17. Inline color scheme; `variant: dark2` for s-12.

## What OPF made easy
- A row composition of an empty decorative shape block plus a text block put the text exactly where the original has it (half way across); the large glyph is an overlay anchored to the empty block's center (`at.edge: center`, `widthPx`).
- The chart is one combo block with `lineSeries` and a bottom legend: native c:barChart + c:lineChart in PPTX.
- The source note is a footer end item.

## Gaps
- s-12: G13 (chipless large glyph needs an overlay), G10 (a centered tip line on a start-aligned slide needs an overlay text box; footer text takes no runs), G08 (semibold).
- s-17: new (a combo chart cannot stack its column series: clustered bars instead of stacked), G24 (pale series darkened to 3:1, also in the PPTX), new R (a wrapped paragraph in a text block takes the line height of a 110 pt run in the paragraph before it; split into two blocks), G13, G28 (legend marker shape, axis maximum).

## Techniques worth reusing
- Empty decorative shape block as an anchor cell for an overlay glyph.
- Overlay `path: {d, viewBox}` with Lucide path data from `@openpresentation/gallery/dist/icons/lucide/<name>.json` gives an icon of any size and color.
