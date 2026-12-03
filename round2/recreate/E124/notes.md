# E124 (product launch plan): recreation notes, round 2

Slides: s-02 (half picture, statement on indigo), s-05 (Gantt). Deck `E124.opf.yaml`, renders `render/s-1.png`, `render/s-2.png`, compares in `compare/`, PPTX `E124.pptx`, probes `scratch/gantt.opf.yaml` (Mermaid gantt and timeline with duration). Self-grades: s-02 close-minor, s-05 close-drawn.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| All text | Montserrat SemiBold (s-02 title), Medium (bar names), Regular (s-05 title, subtitle) | Montserrat (bundled): bold for semibold; `bold: false` for the regular s-05 title |

Colors (sampled): indigo #1E1259, lilac #C2C0E4, pink #EE4266, text #2A2921, white.

## What OPF made easy

- s-02 is nearly the intended path: image block `placement: {edge: start, size: 0.5}`, solid indigo slide background, title and subtitle centered vertically in the free half.
- s-05: overlay `roundRect` bars with `adjust.adj` corners, divider hairlines and text boxes at pixel coordinates (`tools2/rc/g1/e124_gantt.py`, spliced in by `splice.py`); title `bold: false` with `fontSize` 32.

## Gaps

- s-02: a subtitle run at 14.4 pt keeps the subtitle role's line spacing (lines ~29 px apart vs 20 px) (new, R: line height should follow the run size). Bold for semibold (G08). Text inset from the picture edge 58 vs 115 px (new: padding).
- s-05: Mermaid gantt draws native bars but in one color, with centered names, a section column and a month axis (G36); a timeline with `duration` draws labels only. Drawn instead. The 9.6 pt durations are drawn at the 12 pt floor in the preview but written sz 960 in the PPTX (G45). The wrapped two-line name is centered with ~1.8x line spacing and overflows its bar (G10, R). Names start-aligned only by sizing boxes to text (G10).

## Techniques worth reusing

- Gantt by overlays: one roundRect per task, a 1.5 px rect divider, two text boxes (name, duration) sized from measured text; two hairline rects for the period guides.
