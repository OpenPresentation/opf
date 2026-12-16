---
type: changed
packages: [opf]
---
DD-45b: check tiles grow with the list. When a lone list that check tiles draw grows (LH-102), its tiles take the grown size while their text takes no more lines in total than at the list display size, so three medium entries on a dark slide stack as full-width rows at 56 px in three lines (six at 37 px), and a list that would take more lines at the larger size (four long entries) keeps its tiles at the display size and the same grid. The list's own growth stops where the tiles' stops, so the slide without the tiles is sized as the slide with them.
