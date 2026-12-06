---
type: added
packages: [opf]
---
DD-27: three info findings on a deck's rhythm, measured against the design-defaults study of 200 designed decks; they never
change what is drawn and never make a deck invalid. `opf/background-monotony` (layout): 8 or more visible slides in a row on
one background tone (the composed ground after the theme, the deck, the layout record's variant and a message slide's accent
surface; within a CIE76 difference of 5 of the run's first slide; a picture covering half the slide or more is a ground of its
own), one finding per run. `opf/title-monotony` (layout): the title starts in the same place (its composed box's top-left
corner, snapped to 8 px of the reference slide) on more than half of the content slides of a deck with at least six (cover,
section, closing, quote and statement slides are not content slides), one finding per deck. `opf/many-words` (content): more
than 40 visible words on a slide (headings, body, lists, table cells, quotes, metrics, timelines and callouts; never the
speaker notes), one finding per slide. Each hint suggests the role layouts (cover, section, statement, quote) and the second
treatments (`list-beside`, `metrics-beside`, `cover-split`, `section-picture`, `agenda-beside`, `numbers`) or a dark or tint
variant; `explain` and `describeFinding` cover all three, and the editor's Review panel lists them like every finding.
