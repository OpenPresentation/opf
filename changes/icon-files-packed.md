---
type: changed
packages: [gallery, opf, cli]
---
The gallery's icon data is packed 32 icons to a file (`dist/icons/<set>/part-<n>.json`) instead of one file per icon. With the new icon libraries that would have been about 20,000 files; it is now 662, so installing OPF writes fewer files than 0.38 did. `galleryIconSets()` and `fetchIcons` read the new files, and a host that serves the set-level files needs no change. A host that copies all of `dist/icons/` copies the folder again with the update, and code that imports one icon's file (`@openpresentation/gallery/icons/lucide/truck.json`) reads `lucide.icons.json` instead.
