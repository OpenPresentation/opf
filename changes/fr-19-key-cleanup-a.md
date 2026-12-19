---
type: changed
packages: [opf, render, pptx, editor]
---
FR-19 cleanup A: the keys new in 0.38 follow docs/schema-style.md (new). None was released, so there is nothing to migrate and no `opf fix` rewrite.
    - A shape's `iconColor` is `icon.color` (`icon: { "name", "color" }`).
    - A slide's mark sets its look on its icon: `icon: { "name", "color", "size", "chip" }`; the slide's `chip` is gone.
    - `chip` on a list entry, a metric, a list or a group is `icon.chip`, and `chip.size` is `icon.size`; `design.chip` is `design.icon` (`{ color, size, chip }`). An `icon` with no `name` on a list, a metric block or a group sets the look of the icons inside it.
    - One `Chip` (`"none"` or `{ shape, fill, color }`) replaces IconChip, IconChipStyle, NumberChip and TagChip for `icon.chip`, `numbering[].chip` and `design.tag.chip`; `"none"` switches the tag's chip off and draws no number chip.
    - A title or block rule's `thickness` is `width`.
    - A title rule's `gap` is in reference pixels (0 to 144), as its length and width are.
    - A title or subtitle rule and the tag's chip resolve field by field over slide, layout record, deck and theme. The short forms expand first, `"none"` switches the part off (a nearer level draws it again only by setting `position` or `shape`), and a rule object no longer needs `position`.
