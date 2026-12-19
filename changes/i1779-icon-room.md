---
type: fixed
packages: [opf]
---
#1779: an icon card whose body grows to fill the slide keeps its icon where the card has room for it. A row of three cards with an `icon` each lost every chip, with `opf/icon-dropped` saying the slide had no room, although each card had about 300 px empty under its text: the larger body was composed again without the guarded rules, which an author's icons never fire, so they were not tried on top of it. The icons are now tried there on their own, on the floor, compact and full chips, and kept only when no text is set smaller; a card its text fills still drops its icon with the same finding. The preview and the PowerPoint export draw the icons core composes, so both draw them.
