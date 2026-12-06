---
type: fixed
packages: [opf, render, pptx]
native: [coverage-regions#27]
---
E9, engine defects 3 (opf#1591). A custom layout record that lists a media region before its `title` region in a column (a picture above the title) keeps that region to its own size: the lone picture no longer reaches the foot of the content box over the title area below it, so both engines draw the picture in its share of the height with the title below it instead of across the whole body with the title under it. A title above the region, and either order in a row, draw as before.
