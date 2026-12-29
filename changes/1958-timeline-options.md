---
type: added
packages: [opf, render, pptx, editor]
native: [technical/timeline-options#1, technical/timeline-options#2, technical/timeline-options#3, technical/timeline-options#4, technical/timeline-options#5, technical/timeline-options#6, technical/timeline-options#7, technical/timeline-options#8]
---
**Timelines with stems, badges, phases and Gantt bars.** A timeline's object form takes `style` (`line`, `stems`, `gantt`), `marker` (`dot`, `ring`, `badge`), `bleed: true` for a line to the slide's edges, and `columns`, the heads of a Gantt chart. An event takes a `phase`, a `color`, an `icon` and, in a Gantt chart, a `start` column beside its `duration`. `design.timeline` sets the look for a deck, a layout or a theme. PowerPoint gets native, editable shapes; the import gives the timeline back with all of it, and a bar moved in PowerPoint comes back as a new `start` and `duration`. The editor has a control for each. Styled words inside an event keep their style in every look. A timeline without these keys draws as before. (#1958)
