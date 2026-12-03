# E185 s-05: recreation notes

Files: `E185.opf.json` (built by `tools2/rc/g5/build_E185.py`), `render/`, `compare/`, `E185.pptx`, `validate.json`, `render-convert.json`, `pptx-convert.json`, `draft.json`. Validation: `opf validate` exit 0; PPTX export prints only `pptx/typeface-not-office-safe` (info).

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Type | Sora ExtraBold / Bold | Montserrat Bold |
| Colors | plum gradient #24162C to #6A2478, glow #D037E3, pink value #F29AF8, white label | same |

## What OPF made easy

- Layout `statement` with one text block of two sized runs centers a 228 pt score and its label like the original (a lone `metric` block was tried first: value about 85%, label small and regular).
- Linear gradient background plus a back-layer radial-gradient ellipse gives the corner glow; both native.

## Gaps

- G22: no radial background; the glow ellipse's gradient circle extends past the ellipse (r = half the larger side), so the stops must reach alpha 0 by about 0.62 or the edge shows.
- G05: metric styling fixed (label size and weight).
- G49: no title.
