# E088 s-06: recreation notes

Files: `E088.opf.json` (built by `tools2/rc/g5/build_E088.py`), `render/`, `compare/`, `E088.pptx`, `validate.json`, `render-convert.json`, `pptx-convert.json`, `draft.json`. Validation: `opf validate` exit 0; PPTX export prints only `pptx/typeface-not-office-safe` (info).

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Type | Apercu Pro Bold / Medium | Figtree Bold / Regular |
| Colors | black, purple axis #A258FF, orange rings #F2552C, gray stems #4C4C4C, white and light gray text | same |

## What OPF made easy

- Lines (`shape: line` with width 0 or height 0), ring markers (ellipse, black fill, orange stroke) and end ticks are exact and native.
- The intended `timeline` block (render `probe/timeline-block-route.png`) gives a clean five-event timeline in one line of data, just in another style.

## Gaps

- G40 (s-06): stems, alternation above/below, end caps with Start/End labels and ring markers are not timeline options; drawn as 31 overlays.
- G10: start-aligned labels need text boxes sized to the text.
- G45: 13 pt text in a 30 px box warns `opf/text-overflow` and draws smaller; 40 px boxes fixed it.
- new: heading cannot move up.

## Techniques worth reusing

- Build drawn figures from a script in slide pixels (1280 x 720) and divide by the slide size; text boxes need about 2.3 x the font size in px as height to avoid the overflow warning.
