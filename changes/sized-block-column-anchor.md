---
type: fixed
packages: [opf]
native: none
native-reason: No example deck or gallery preview draws differently (byte-identical renders against the previous commit); it changes only a short column that holds a sized picture or shape under a written composition.anchor y.
---
A sized picture or shape block in a short column now follows the column's `composition.anchor` `y` (#1761): a 140 px badge over a line of text drew in the same place for `top`, `middle` and `bottom`. The column's anchor places its blocks together at the heights they need, and a sized block was measured by its proportions across the whole column width (a star asked for more height than the column had), so the anchor gave up and the blocks kept the automatic middle. A block whose `size` fixes its height is now measured at that height. Across, the badge keeps the start edge of the start-aligned text it is stacked with.
