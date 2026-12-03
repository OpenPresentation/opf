# E044 s-10 (marketing plan, Gantt): notes

Files: `E044.opf.json` (built by `tools2/rc/g2/e044.py`), `render/s.png`, `compare/s-10.png`, `E044.pptx`, `draft.json`, `probe/mermaid-gantt.png` (Mermaid route).

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Title, ticks, durations | Montserrat Light / Regular | Montserrat Regular (Light is not bundled), title bold:false |

Colors: white background, beige bars #D6D0C4, coral #EC8664, blue #2A7FB8, gridlines #E6E6E6, caption #666.

## Routes tried

1. Mermaid `gantt` (intended): section label column, ticks every two days, task names inside bars, crit/active styling; look fixed by the engine.
2. `stacked-bar` with a transparent offset series: `#FFFFFF00` is drawn gray (alpha ignored, color forced to 3:1); the value axis prints `Jan 0` (format `Jan 0` works) with 10-day ticks.
3. Drawn (kept): 41 overlays at hand-computed coordinates (day width 36.44 px). Close to the original, but not a chart and not data.

## Gaps

- G36 (F, essential): no Gantt construct; chart series cannot have no fill.
- G24 (R): the offset series color is adjusted for contrast even when meant to be invisible.
- G15 (F): Lucide path data pasted into overlay paths for the icons.
- G45 (R): 12 pt duration labels report `opf/text-overflow` and sit low.
- G08 (F): light weight.

## Techniques worth reusing

Gantt from overlays with a script: one roundRect per task, a white ellipse chip with an icon path, a 1.5 px line divider and a padding-0 text box; tick labels as fill-none text boxes (centered text is right for ticks).
