---
type: added
packages: [gallery, opf, mcp]
---
[Material Symbols](https://fonts.google.com/icons) and [Health Icons](https://healthicons.org) join the icon libraries: `material-symbols:rocket-launch` (Google's outlined icons, 3,949, Apache-2.0) and `health-icons:stethoscope` (medicine and public health, 775, CC0), each also as solid shapes under the same names in `material-symbols-fill` and `health-icons-fill`. They take the deck's colors and export as editable PowerPoint shapes like the other sets. `galleryIconSets()` registers all four, and `search_icons` and the editor's icon picker find them; Material Symbols has no keywords, so a search finds its icons by name. A host that serves the set-level icon files itself (`/opf-icons/`) copies 24 files now.
