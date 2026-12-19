---
type: added
packages: [opf, editor]
native: none
native-reason: No document that exported before changes; a record with a fourth level of regions was refused before and now exports through its slide layout's placeholders like any other record.
---
LH-200: a layout record's regions nest four levels deep (the record's own list is level 1, so three splits inside one another), one more than before, for boards of cards that split a column inside a row inside a column. A fifth level stays the finding `opf/layout-template`, and composition refuses such a record with `OPFLayoutTemplateError`. The layout schema's description, the rule texts, `docs/layout-templates.md` and the `opf-layout` skill say four, and the editor's layout editor splits, wraps and moves regions down to the fourth level (`LAYOUT_MAX_DEPTH` is 4). The layout editor now also refuses a new region size (the size field, or a pair resized by dragging, equalizing or nudging) that would move a cut off the others and compile the layout to more than 12 rows or columns, as it already refused such a split or direction.
