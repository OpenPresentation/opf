---
type: fixed
packages: [opf]
---
opf#1694 (output-changing for some grids of low, wide cards): a row of cards is no longer a line taller than its text needs. Rows whose cards have the same number of lines are equally tall again. Before, the row's height was measured with wider side insets than a low card is drawn with, so a text that only just fit its card counted a line too many.
