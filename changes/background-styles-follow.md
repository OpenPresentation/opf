---
type: fixed
packages: [pptx]
native: [technical/gauges#3, technical/surfaces#1, technical/chart-highlight#2, technical/table-and-code#1, technical/stock-and-sunburst#3]
---
An exported slide follows PowerPoint's four background styles (Design > Variants > Background Styles) as a whole. Grays, gridlines, table rules and bands, muted chart marks, gauge tracks, error bars and a metric's green or red are theme colors that turn with the text and background and look the same as before when the file is opened. Text on a fill that stays, such as an accent, a picture or a color of its own, keeps its color; color scales, pie slices and sunburst tiles keep their colors too. A slide that only repeats the deck's background leaves it to the slide master, so a style applied to the whole deck shows on every slide. `fromPptx` reads these colors, and reads a new background set on the master.
