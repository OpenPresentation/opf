---
type: changed
packages: [opf, render, pptx]
native: [duration-timeline#1, coverage-composition#8]
---
A timeline whose events have a `duration` is drawn as one bar of blocks instead of dots over a thin band (output-changing, [#1304](https://github.com/OpenPresentation/opf/issues/1304)):
- Each block is as long as its period and has the event's name on it; the date, the status word and the description stand at the block's start. A name too long for its block stands under it.
- A `done` block is solid, the `current` one is thicker and a `planned` one is an outline. In a narrow or tall cell the bar runs down the slide.
- In the layout, `ranges` are the blocks with their `status`, `markers` is empty, and `connector` is absent (it is optional now); `timelineBlockShape` gives a block's fill, outline and text color. PowerPoint gets the same native rectangles, and files saved by earlier versions import as before.
- Timelines without a `duration` do not change.
